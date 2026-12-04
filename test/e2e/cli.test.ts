import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli, type CliDeps } from "../../src/cli/main.js";
import type { CommandOutcome, OpentpClient, ResolvedOpentp } from "../../src/opentp/run.js";
import type { GenerateResult } from "../../src/opentp/generate.js";
import type { ValidateResult } from "../../src/opentp/validate.js";
import {
  loadCompareDiagnostics,
  loadCompareModel,
  loadDiagnostics,
  loadLegacyDiagnostics,
  loadLegacyModel,
  loadModel,
} from "../helpers.js";

const model = loadModel();
const diagnostics = loadDiagnostics();
const hasGit = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();
const tempDirs: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "otp-visualizer-cli-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, "plan"), { recursive: true });
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function command(stdout: string, stderr = "", exitCode = 0): CommandOutcome {
  return { ok: true, result: { exitCode, stdout, stderr } };
}

function failureOutcome(kind: string, message: string, stderr: string, exitCode?: number): CommandOutcome {
  if (kind === "not-found" || kind === "unsupported-version" || kind === "timeout" || kind === "spawn-error") {
    return { ok: false, failure: { kind, message, stderr } };
  }
  return command("", stderr, exitCode ?? 1);
}

function fakeClient(
  generate: () => Promise<GenerateResult>,
  validate: () => Promise<ValidateResult>,
  onGenerate?: () => void,
): OpentpClient {
  return {
    generate: async () => {
      onGenerate?.();
      const result = await generate();
      if (!result.ok) {
        return failureOutcome(result.error.kind, result.error.message, result.error.stderr, result.error.exitCode);
      }
      return command(JSON.stringify(result.model), result.stderr, result.exitCode);
    },
    validate: async () => {
      const result = await validate();
      if (!result.ok) {
        return failureOutcome(result.error.kind, result.error.message, result.error.stderr, result.error.exitCode);
      }
      return command(JSON.stringify(result.report), result.stderr, result.exitCode);
    },
    resolved: async (): Promise<ResolvedOpentp> => ({
      command: "opentp",
      prefixArgs: [],
      source: "explicit",
      version: "0.10.0",
    }),
  };
}

function deps(root: string, overrides: Partial<CliDeps> = {}): {
  deps: CliDeps;
  stdout: string[];
  stderr: string[];
} {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const base: CliDeps = {
    createClient: () => fakeClient(async () => ({ ok: true, model, stderr: "gen", exitCode: 0 }), async () => ({ ok: true, report: diagnostics, stderr: "val", exitCode: 1 })),
    loadViewerScript: () => "/*viewer*/",
    writeFile: async (file, content) => {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content, "utf8");
    },
    cwd: root,
    stdout: (line) => stdout.push(line),
    stderr: (line) => stderr.push(line),
  };
  return { deps: { ...base, ...overrides }, stdout, stderr };
}

function readSiteData(html: string): unknown {
  const match = /<script id="otp-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (match === null) throw new Error("embedded site data not found");
  return JSON.parse(match[1] ?? "") as unknown;
}

describe("CLI end-to-end (fake opentp)", () => {
  it("writes the loaded site with the model and diagnostics", async () => {
    const root = tempRoot();
    const { deps: d, stdout, stderr } = deps(root);
    const code = await runCli(["plan", "--out", "site", "--title", "My site"], d);
    expect(code).toBe(0);
    expect(stderr).toEqual([]);
    expect(stdout.join("\n")).toContain("Wrote site/index.html");
    expect(stdout.join("\n")).toContain("4 events");
    expect(stdout.join("\n")).toContain("1 error(s), 1 warning(s)");

    const file = join(root, "site/index.html");
    expect(existsSync(file)).toBe(true);
    const html = readFileSync(file, "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<title>My site</title>");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toMatch(/(?:src|href)=["']https?:/);
    expect(html).toContain("/*viewer*/");

    const data = readSiteData(html) as { kind: string; title: string; model: { events: unknown[] }; diagnostics: unknown };
    expect(data.kind).toBe("loaded");
    expect(data.title).toBe("My site");
    expect(data.model.events).toHaveLength(4);
    expect(data.diagnostics).toEqual(diagnostics);
  });

  it("writes a loaded site for a legacy 0.7.4 export", async () => {
    const root = tempRoot();
    const legacyModel = loadLegacyModel();
    const legacyDiagnostics = loadLegacyDiagnostics();
    const { deps: d, stdout } = deps(root, {
      // Return the raw 0.7.4-shaped documents so the legacy parser path is exercised.
      createClient: () => ({
        generate: async () => command(JSON.stringify(legacyModel), "", 0),
        validate: async () => command(JSON.stringify(legacyDiagnostics), "", 0),
        resolved: async () => ({
          command: "opentp",
          prefixArgs: [],
          source: "explicit",
          version: "0.7.4",
        }),
      }),
    });
    expect(await runCli(["plan"], d)).toBe(0);
    expect(stdout.join("\n")).toContain("4 events");
    const html = readFileSync(join(root, "out/index.html"), "utf8");
    const data = readSiteData(html) as {
      kind: string;
      legacy: boolean;
      model: { opentp: string; catalog: Record<string, unknown>; events: unknown[] };
      diagnostics: { warnings: unknown[] };
    };
    expect(data.kind).toBe("loaded");
    expect(data.legacy).toBe(true);
    expect(data.model.opentp).toBe("2026-01");
    expect(data.model.catalog).toEqual({});
    expect(data.model.events).toHaveLength(4);
    expect(data.diagnostics.warnings).toEqual([]);
  });

  it("defaults the title to info.title and the output to ./out", async () => {
    const root = tempRoot();
    const { deps: d } = deps(root);
    expect(await runCli(["plan"], d)).toBe(0);
    const html = readFileSync(join(root, "out/index.html"), "utf8");
    expect(html).toContain("<title>Coverage Fixture (Valid)</title>");
  });

  it("exits 1 under --strict but still writes the site", async () => {
    const root = tempRoot();
    const { deps: d, stderr } = deps(root);
    expect(await runCli(["plan", "--strict"], d)).toBe(1);
    expect(existsSync(join(root, "out/index.html"))).toBe(true);
    expect(stderr.join("\n")).toContain("--strict: 1 validation error");
  });

  it("writes the not-loaded state when generate refuses, and exits 1", async () => {
    const root = tempRoot();
    const { deps: d, stdout, stderr } = deps(root, {
      createClient: () =>
        fakeClient(
          async () => ({
            ok: false,
            error: { kind: "refused", message: "opentp generate json exited with code 1", stderr: "Invalid YAML at line 5", exitCode: 1 },
          }),
          async () => ({ ok: true, report: diagnostics, stderr: "", exitCode: 1 }),
        ),
    });
    expect(await runCli(["plan"], d)).toBe(1);
    expect(stdout.join("\n")).toContain("Plan not loaded");
    expect(stderr.join("\n")).toContain("Invalid YAML at line 5");
    const html = readFileSync(join(root, "out/index.html"), "utf8");
    expect(html).toContain("Plan not loaded");
    expect(html).toContain("Invalid YAML at line 5");
    expect(html).toContain("Key mismatch");
    const data = readSiteData(html) as { kind: string; errors: Array<{ stderr?: string }> };
    expect(data.kind).toBe("not-loaded");
    expect(data.errors[0]?.stderr).toContain("Invalid YAML");
  });

  it("keeps the model when only validation cannot run", async () => {
    const root = tempRoot();
    const { deps: d, stderr } = deps(root, {
      createClient: () =>
        fakeClient(
          async () => ({ ok: true, model, stderr: "", exitCode: 0 }),
          async () => ({
            ok: false,
            error: { kind: "no-report", message: "validate could not start", stderr: "opentp.yaml: bad", exitCode: 2 },
          }),
        ),
    });
    expect(await runCli(["plan"], d)).toBe(0);
    expect(stderr.join("\n")).toContain("validate failed");
    const html = readFileSync(join(root, "out/index.html"), "utf8");
    const data = readSiteData(html) as { kind: string; diagnosticsError?: { message: string } };
    expect(data.kind).toBe("loaded");
    expect(data.diagnosticsError?.message).toContain("validate could not start");

    // --strict cannot pass when there is no report to check.
    expect(await runCli(["plan", "--strict", "--out", "strict"], d)).toBe(1);
    expect(stderr.join("\n")).toContain("validation report is unavailable");
  });

  it("exits 2 when the opentp binary is unavailable and writes nothing", async () => {
    const root = tempRoot();
    const { deps: d, stderr } = deps(root, {
      createClient: () =>
        fakeClient(
          async () => ({ ok: true, model, stderr: "", exitCode: 0 }),
          async () => ({
            ok: false,
            error: { kind: "not-found", message: "opentp CLI not found. Install opentp.", stderr: "" },
          }),
        ),
    });
    expect(await runCli(["plan"], d)).toBe(2);
    expect(existsSync(join(root, "out/index.html"))).toBe(false);
    expect(stderr.join("\n")).toContain("Install opentp");
  });

  it("does not run generate when validate cannot resolve the binary", async () => {
    const root = tempRoot();
    let generated = false;
    const { deps: d } = deps(root, {
      createClient: () =>
        fakeClient(
          async () => {
            generated = true;
            return { ok: true, model, stderr: "", exitCode: 0 };
          },
          async () => ({
            ok: false,
            error: { kind: "not-found", message: "missing", stderr: "" },
          }),
        ),
    });
    expect(await runCli(["plan"], d)).toBe(2);
    expect(generated).toBe(false);
  });

  it("handles usage errors, missing roots and help/version", async () => {
    const root = tempRoot();
    const { deps: d, stdout, stderr } = deps(root);
    expect(await runCli([], d)).toBe(2);
    expect(stderr.join("\n")).toContain("missing <plan-root>");

    expect(await runCli(["missing"], d)).toBe(2);
    expect(stderr.join("\n")).toContain("plan root not found");

    expect(await runCli(["--help"], d)).toBe(0);
    expect(stdout.join("\n")).toContain("Usage: opentrackplan-visualizer");

    expect(await runCli(["--version"], d)).toBe(0);
    expect(stdout.join("\n")).toContain("opentrackplan-visualizer 0.3.0");
  });

  describe("--compare fail-closed", () => {
    it("exits 2 without calling opentp when git is unavailable", async () => {
      const root = tempRoot();
      let created = false;
      const { deps: d, stderr } = deps(root, {
        createClient: () => {
          created = true;
          return fakeClient(
            async () => ({ ok: true, model, stderr: "", exitCode: 0 }),
            async () => ({ ok: true, report: diagnostics, stderr: "", exitCode: 0 }),
          );
        },
        git: {
          run: async (): Promise<CommandOutcome> => ({
            ok: false,
            failure: { kind: "not-found", message: "spawn git ENOENT", stderr: "" },
          }),
        },
      });
      expect(await runCli(["plan", "--compare", "base"], d)).toBe(2);
      expect(created).toBe(false);
      expect(stderr.join("\n")).toContain("git is required");
      expect(existsSync(join(root, "out/index.html"))).toBe(false);
    });

    it("exits 2 when the plan root is not a git repository", async () => {
      const root = tempRoot();
      const { deps: d, stderr } = deps(root, {
        git: {
          run: async (args: string[]): Promise<CommandOutcome> =>
            args[0] === "--version"
              ? command("git version 2.43\n")
              : command("", "not a git repository", 128),
        },
      });
      expect(await runCli(["plan", "--compare", "base"], d)).toBe(2);
      expect(stderr.join("\n")).toContain("not inside a git repository");
      expect(existsSync(join(root, "out/index.html"))).toBe(false);
    });
  });

  describe.skipIf(!hasGit)("--compare", () => {
    function git(cwd: string, args: string[]): void {
      execFileSync("git", args, { cwd, stdio: ["ignore", "ignore", "ignore"] });
    }

    function compareRepo(): string {
      const root = tempRoot();
      const plan = join(root, "plan");
      writeFileSync(join(plan, "marker.txt"), "head\n");
      git(root, ["init", "-q"]);
      git(root, ["config", "user.email", "test@example.com"]);
      git(root, ["config", "user.name", "Test"]);
      writeFileSync(join(plan, "marker.txt"), "base\n");
      git(root, ["add", "."]);
      git(root, ["commit", "-q", "-m", "base"]);
      git(root, ["branch", "base"]);
      writeFileSync(join(plan, "marker.txt"), "head\n");
      git(root, ["add", "."]);
      git(root, ["commit", "-q", "-m", "head"]);
      return root;
    }

    function compareDeps(root: string): ReturnType<typeof deps> {
      return deps(root, {
        createClient: () => ({
          generate: async (planRoot) => {
            const marker = readFileSync(join(planRoot, "marker.txt"), "utf8").trim();
            return command(JSON.stringify(marker === "head" ? loadCompareModel("head") : loadCompareModel("base")));
          },
          validate: async (planRoot) => {
            const marker = readFileSync(join(planRoot, "marker.txt"), "utf8").trim();
            return command(
              JSON.stringify(marker === "head" ? loadCompareDiagnostics("head") : loadCompareDiagnostics("base")),
              "",
              marker === "head" ? 1 : 0,
            );
          },
          resolved: async () => ({
            command: "opentp",
            prefixArgs: [],
            source: "explicit",
            version: "0.10.0",
          }),
        }),
      });
    }

    it("compares HEAD with a branch and embeds the structural diff", async () => {
      const root = compareRepo();
      const { deps: d, stdout, stderr } = compareDeps(root);
      expect(await runCli(["plan", "--compare", "base", "--out", "site"], d)).toBe(0);
      expect(stderr).toEqual([]);
      expect(stdout.join("\n")).toContain("HEAD");
      expect(stdout.join("\n")).toContain("1 event(s) added");
      const html = readFileSync(join(root, "site/index.html"), "utf8");
      const data = readSiteData(html) as {
        kind: string;
        compare: {
          diff: {
            events: Array<{ key: string; status: string }>;
            dictionaries: Array<{ name: string; status: string }>;
          };
        };
      };
      expect(data.kind).toBe("loaded");
      expect(data.compare.diff.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ status: "added" }),
          expect.objectContaining({ status: "removed" }),
          expect.objectContaining({ status: "modified" }),
        ]),
      );
      expect(data.compare.diff.dictionaries.length).toBeGreaterThan(0);
      expect(html).toContain("/*viewer*/");
    });

    it("fails closed for a missing branch without writing the site", async () => {
      const root = compareRepo();
      const { deps: d, stderr } = compareDeps(root);
      expect(await runCli(["plan", "--compare", "missing-branch"], d)).toBe(1);
      expect(stderr.join("\n")).toContain("was not found");
      expect(existsSync(join(root, "out/index.html"))).toBe(false);
    });

    it("applies --strict to the current branch and still writes the diff site", async () => {
      const root = compareRepo();
      const { deps: d, stderr } = compareDeps(root);
      expect(await runCli(["plan", "--compare", "base", "--strict", "--out", "strict"], d)).toBe(1);
      expect(existsSync(join(root, "strict/index.html"))).toBe(true);
      expect(stderr.join("\n")).toContain("--strict: 2 validation error(s)");
    });
  });

  it("exits 1 when the viewer bundle or the output cannot be loaded", async () => {
    const root = tempRoot();
    const failingViewer = deps(root, {
      loadViewerScript: () => {
        throw new Error("bundle missing");
      },
    });
    expect(await runCli(["plan"], failingViewer.deps)).toBe(1);
    expect(failingViewer.stderr.join("\n")).toContain("bundle missing");

    const failingWrite = deps(root, {
      writeFile: async () => {
        throw new Error("disk full");
      },
    });
    expect(await runCli(["plan"], failingWrite.deps)).toBe(1);
    expect(failingWrite.stderr.join("\n")).toContain("disk full");
  });
});
