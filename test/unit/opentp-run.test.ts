import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createOpentpClient,
  findExecutable,
  resolveOpentp,
  runProcess,
  type CommandOutcome,
  type CommandRunner,
} from "../../src/opentp/run.js";
import { runGenerate } from "../../src/opentp/generate.js";
import { runValidate } from "../../src/opentp/validate.js";
import type { OpentpClient } from "../../src/opentp/run.js";
import { loadDiagnostics, loadModel } from "../helpers.js";

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "otp-visualizer-test-"));
  tempDirs.push(dir);
  return dir;
}

function executable(path: string): void {
  chmodSync(path, 0o755);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function success(stdout: string, stderr = "", exitCode = 0): CommandOutcome {
  return { ok: true, result: { exitCode, stdout, stderr } };
}

function fakeClient(outcome: CommandOutcome): OpentpClient {
  return {
    generate: async () => outcome,
    validate: async () => outcome,
    resolved: async () => ({
      command: "opentp",
      prefixArgs: [],
      source: "explicit",
      version: "0.10.0",
    }),
  };
}

describe("runProcess", () => {
  it("captures stdout, stderr and the exit code separately", async () => {
    const outcome = await runProcess(process.execPath, [
      "-e",
      "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)",
    ]);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error("unreachable");
    expect(outcome.result.exitCode).toBe(3);
    expect(outcome.result.stdout).toBe("out");
    expect(outcome.result.stderr).toBe("err");
  });

  it("returns a structured not-found failure", async () => {
    const outcome = await runProcess("opentp-definitely-not-installed-xyz", []);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) throw new Error("unreachable");
    expect(outcome.failure.kind).toBe("not-found");
  });

  it("kills a process after the timeout", async () => {
    const started = Date.now();
    const outcome = await runProcess(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], {
      timeoutMs: 150,
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) throw new Error("unreachable");
    expect(outcome.failure.kind).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(5000);
  });
});

describe("findExecutable", () => {
  it("finds an executable on PATH", () => {
    const dir = tempDir();
    const bin = join(dir, "opentp");
    writeFileSync(bin, "#!/bin/sh\nexit 0\n");
    executable(bin);
    expect(findExecutable("opentp", { PATH: dir }, process.platform)).toBe(bin);
  });

  it("ignores a non-executable file and missing names", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "opentp"), "not executable");
    expect(findExecutable("opentp", { PATH: dir }, process.platform)).toBeNull();
    expect(findExecutable("missing", { PATH: dir }, process.platform)).toBeNull();
  });
});

describe("resolveOpentp", () => {
  it("uses an explicit binary and reads its version", async () => {
    const runner: CommandRunner = async () => success("opentp v0.10.0 (spec 2026-09)\n");
    const result = await resolveOpentp({ bin: "my-opentp", runner });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.resolved).toMatchObject({
      command: "my-opentp",
      prefixArgs: [],
      source: "explicit",
      version: "0.10.0",
    });
  });

  it("accepts legacy opentp 0.7.4–0.9.x", async () => {
    const legacy: CommandRunner = async () => success("opentp v0.7.4 (spec 2026-01)\n");
    const legacyResult = await resolveOpentp({ bin: "legacy-opentp", runner: legacy });
    expect(legacyResult.ok).toBe(true);
    if (!legacyResult.ok) throw new Error("unreachable");
    expect(legacyResult.resolved.version).toBe("0.7.4");

    const old091: CommandRunner = async () => success("opentp v0.9.1 (spec 2026-01)\n");
    expect((await resolveOpentp({ bin: "opentp-091", runner: old091 })).ok).toBe(true);
  });

  it("rejects opentp older than 0.7.4 with a clear message", async () => {
    const runner: CommandRunner = async () => success("opentp v0.7.3 (spec 2026-01)\n");
    const result = await resolveOpentp({ bin: "old-opentp", runner });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.kind).toBe("unsupported-version");
    expect(result.failure.message).toContain(">= 0.7.4");
  });

  it("reads the version from the full OpenTrackPlan CLI banner", async () => {
    const runner: CommandRunner = async () => success("OpenTrackPlan CLI v0.10.0 (spec 2026-09)\n");
    const result = await resolveOpentp({ bin: "opentp", runner });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.resolved.version).toBe("0.10.0");
  });

  it("fails for an explicit binary that cannot be started", async () => {
    const runner: CommandRunner = async () => ({
      ok: false,
      failure: { kind: "not-found", message: "ENOENT", stderr: "" },
    });
    const result = await resolveOpentp({ bin: "/missing/opentp", runner });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.kind).toBe("not-found");
    expect(result.failure.message).toContain("/missing/opentp");
  });

  it("falls back to opentp on PATH", async () => {
    const dir = tempDir();
    const bin = join(dir, "opentp");
    writeFileSync(bin, "#!/bin/sh\nexit 0\n");
    executable(bin);
    const calls: string[] = [];
    const runner: CommandRunner = async (command, args) => {
      calls.push([command, ...args].join(" "));
      return success("opentp v0.10.0 (spec 2026-09)\n");
    };
    const result = await resolveOpentp({ env: { PATH: dir }, runner });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.resolved.command).toBe(bin);
    expect(result.resolved.source).toBe("path");
    expect(calls[0]).toBe(`${bin} --version`);
  });

  it("falls back to npx --no-install when opentp is not on PATH", async () => {
    const dir = tempDir();
    const npx = join(dir, "npx");
    writeFileSync(npx, "#!/bin/sh\nexit 0\n");
    executable(npx);
    const calls: string[] = [];
    const runner: CommandRunner = async (command, args) => {
      calls.push([command, ...args].join(" "));
      return success("opentp v0.10.0 (spec 2026-09)\n");
    };
    const result = await resolveOpentp({ env: { PATH: dir }, runner });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.resolved.command).toBe(npx);
    expect(result.resolved.prefixArgs).toEqual(["--no-install", "opentp"]);
    expect(result.resolved.source).toBe("npx");
    expect(calls[0]).toBe(`${npx} --no-install opentp --version`);
  });

  it("reports a helpful failure when neither opentp nor npx exists", async () => {
    const dir = tempDir();
    const runner: CommandRunner = async () => success("");
    const result = await resolveOpentp({ env: { PATH: dir }, runner });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.kind).toBe("not-found");
    expect(result.failure.message).toContain("Install opentp");
  });
});

describe("createOpentpClient", () => {
  it("passes --output for a file-based generate", async () => {
    const calls: string[][] = [];
    const runner: CommandRunner = async (_command, args) => {
      calls.push(args);
      if (args.includes("--version")) return success("opentp v0.10.0\n");
      return success("");
    };
    const client = createOpentpClient({ bin: "opentp", runner });
    await client.generate("plan-root", { outputPath: "/tmp/model.json" });
    expect(calls[1]).toEqual([
      "generate",
      "json",
      "--output",
      "/tmp/model.json",
      "--root",
      "plan-root",
    ]);
  });

  it("passes --root and the correct subcommands", async () => {
    const calls: string[][] = [];
    const runner: CommandRunner = async (_command, args) => {
      calls.push(args);
      if (args.includes("--version")) return success("opentp v0.10.0\n");
      return success('{"ok":true}');
    };
    const client = createOpentpClient({ bin: "opentp", runner });
    const generated = await client.generate("plan-root");
    const validated = await client.validate("plan-root");
    expect(generated.ok && generated.result.exitCode).toBe(0);
    expect(validated.ok).toBe(true);
    expect(calls[1]).toEqual(["generate", "json", "--root", "plan-root"]);
    expect(calls[2]).toEqual(["validate", "--json", "--root", "plan-root"]);
  });

  it("returns the resolution failure without running the command", async () => {
    const calls: string[][] = [];
    const runner: CommandRunner = async (_command, args) => {
      calls.push(args);
      return { ok: false, failure: { kind: "not-found", message: "ENOENT", stderr: "" } };
    };
    const client = createOpentpClient({ bin: "/missing/opentp", runner });
    const outcome = await client.generate("plan-root");
    expect(outcome.ok).toBe(false);
    if (outcome.ok) throw new Error("unreachable");
    expect(outcome.failure.kind).toBe("not-found");
    expect(calls).toHaveLength(1);
  });

  it("logs commands in verbose mode", async () => {
    const lines: string[] = [];
    const runner: CommandRunner = async (_command, args) =>
      args.includes("--version")
        ? success("opentp v0.10.0\n")
        : success("{}", "a log line\n", 1);
    const client = createOpentpClient({
      bin: "opentp",
      runner,
      verbose: true,
      log: (line) => lines.push(line),
    });
    await client.generate("plan-root");
    expect(lines.some((line) => line.includes("generate json --root plan-root"))).toBe(true);
    expect(lines).toContain("opentp stderr: a log line");
  });
});

describe("runGenerate", () => {
  const model = loadModel();

  it("parses a successful export", async () => {
    const result = await runGenerate("plan", fakeClient(success(JSON.stringify(model), "log")));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.model.info.title).toBe(model.info.title);
    expect(result.stderr).toBe("log");
  });

  it("turns a refusing generate into a structured error without JSON", async () => {
    const result = await runGenerate(
      "plan",
      fakeClient(success("", "Invalid YAML at line 1\n", 1)),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("refused");
    expect(result.error.exitCode).toBe(1);
    expect(result.error.stderr).toContain("Invalid YAML");
  });

  it("reports empty stdout", async () => {
    const result = await runGenerate("plan", fakeClient(success("   ", "")));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("empty-output");
  });

  it("reports invalid JSON", async () => {
    const result = await runGenerate("plan", fakeClient(success("{not json", "")));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("invalid-json");
  });

  it("prefers the completed --output file over truncated stdout", async () => {
    let generatedPath: string | undefined;
    const client: OpentpClient = {
      generate: async (_root, options) => {
        generatedPath = options?.outputPath;
        if (generatedPath === undefined) throw new Error("outputPath was not passed");
        writeFileSync(generatedPath, JSON.stringify(model), "utf8");
        // Older opentp versions piped large JSON through stdout and truncated it on exit.
        return success('{"opentp":"2026-09","events":[', "Generated file\n");
      },
      validate: async () => success("{}"),
      resolved: async () => ({
        command: "opentp",
        prefixArgs: [],
        source: "explicit",
        version: "0.7.4",
      }),
    };
    const result = await runGenerate("plan", client);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.model.info.title).toBe(model.info.title);
    expect(result.stderr).toContain("Generated file");
    expect(generatedPath).toBeDefined();
    expect(existsSync(generatedPath ?? "")).toBe(false);
  });

  it("reports a contract violation", async () => {
    const result = await runGenerate("plan", fakeClient(success("{}", "")));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("invalid-model");
  });

  it("propagates process failures", async () => {
    const result = await runGenerate("plan", {
      generate: async () => ({
        ok: false,
        failure: { kind: "timeout", message: "timed out", stderr: "" },
      }),
      validate: async () => success("{}"),
      resolved: async () => ({
        command: "opentp",
        prefixArgs: [],
        source: "explicit",
        version: null,
      }),
    });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("timeout");
  });
});

describe("runValidate", () => {
  const report = loadDiagnostics();

  it("keeps the report for exit code 1", async () => {
    const result = await runValidate("plan", fakeClient(success(JSON.stringify(report), "", 1)));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.exitCode).toBe(1);
    expect(result.report.errors).toHaveLength(1);
  });

  it("reports exit code 2 as no report", async () => {
    const result = await runValidate("plan", fakeClient(success("", "not started", 2)));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("no-report");
    expect(result.error.stderr).toBe("not started");
  });

  it("reports empty stdout and invalid JSON", async () => {
    const empty = await runValidate("plan", fakeClient(success("", "", 1)));
    expect(empty.ok).toBe(false);
    if (empty.ok) throw new Error("unreachable");
    expect(empty.error.kind).toBe("empty-output");

    const invalid = await runValidate("plan", fakeClient(success("{", "", 0)));
    expect(invalid.ok).toBe(false);
    if (invalid.ok) throw new Error("unreachable");
    expect(invalid.error.kind).toBe("invalid-json");
  });

  it("reports an unexpected contract violation", async () => {
    const result = await runValidate("plan", fakeClient(success('{"success":true}', "", 0)));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.kind).toBe("invalid-report");
  });
});
