import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runCli, type CliDeps } from "../../src/cli/main.js";
import { loadDiagnostics, loadModel, fixturePath } from "../helpers.js";
import { createOpentpClient, findExecutable } from "../../src/opentp/run.js";
import { runGenerate } from "../../src/opentp/generate.js";
import { runValidate } from "../../src/opentp/validate.js";
import { loadViewerScript } from "../../src/render/load-viewer.js";

/**
 * Integration tests run only when a real opentp is available:
 *   OPENTP_BIN=/path/to/opentp npm test
 * They are skipped in ordinary CI runs, which need neither the CLI nor the network.
 */
const detected = process.env.OPENTP_BIN ?? findExecutable("opentp");
const bin = detected === null ? null : resolve(detected);
const modern = (() => {
  if (bin === null) return false;
  try {
    const output = execFileSync(bin, ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (/2026-09/.test(output)) return true;
    const match = /v(\d+)\.(\d+)\.(\d+)/.exec(output);
    if (match === null) return false;
    return Number(match[1] ?? 0) > 0 || Number(match[2] ?? 0) >= 10;
  } catch {
    return false;
  }
})();
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(bin === null || !modern)("real opentp integration", () => {
  const planRoot = fixturePath("plan");

  it("produces the committed golden model and diagnostics", async () => {
    const client = createOpentpClient({ bin: bin ?? undefined, commandTimeoutMs: 30_000 });
    const generated = await runGenerate(planRoot, client);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    expect(generated.model).toEqual(loadModel());

    const validated = await runValidate(planRoot, client);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(validated.report).toEqual(loadDiagnostics());
  }, 30_000);

  it("runs the CLI and embeds the real model", async () => {
    const root = mkdtempSync(join(tmpdir(), "otp-visualizer-real-"));
    tempDirs.push(root);
    const stdout: string[] = [];
    const stderr: string[] = [];
    const deps: CliDeps = {
      createClient: (options) => createOpentpClient({ ...options, bin: bin ?? undefined }),
      loadViewerScript: () => loadViewerScript(),
      writeFile: async (file, content) => {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content, "utf8");
      },
      cwd: root,
      stdout: (line) => stdout.push(line),
      stderr: (line) => stderr.push(line),
    };
    const code = await runCli([planRoot, "--out", "site"], deps);
    expect(code).toBe(0);
    const html = readFileSync(join(root, "site/index.html"), "utf8");
    const match = /<script id="otp-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    expect(match).not.toBeNull();
    const data = JSON.parse(match?.[1] ?? "") as { kind: string; model: { events: unknown[] }; diagnostics: { errors: unknown[] } };
    expect(data.kind).toBe("loaded");
    expect(data.model.events).toHaveLength(4);
    expect(data.diagnostics.errors).toHaveLength(1);
    expect(stdout.join("\n")).toContain("Wrote site/index.html");

    const strictCode = await runCli([planRoot, "--out", "strict-site", "--strict"], deps);
    expect(strictCode).toBe(1);
  }, 30_000);

  it("writes the not-loaded page for a plan generate refuses", async () => {
    const root = mkdtempSync(join(tmpdir(), "otp-visualizer-broken-"));
    tempDirs.push(root);
    const broken = join(root, "plan");
    cpSync(planRoot, broken, { recursive: true });
    writeFileSync(
      join(broken, "events/auth/2/false/login_button_click.yaml"),
      "opentp: 2026-09\nevent:\n  key: broken\n  taxonomy:\n    action: [unclosed\n",
      "utf8",
    );
    const stderr: string[] = [];
    const deps: CliDeps = {
      createClient: (options) => createOpentpClient({ ...options, bin: bin ?? undefined }),
      loadViewerScript: () => loadViewerScript(),
      writeFile: async (file, content) => {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content, "utf8");
      },
      cwd: root,
      stdout: () => {},
      stderr: (line) => stderr.push(line),
    };
    const code = await runCli([broken, "--out", "site"], deps);
    expect(code).toBe(1);
    const html = readFileSync(join(root, "site/index.html"), "utf8");
    expect(html).toContain("Plan not loaded");
    expect(html).toContain("Invalid YAML");
    expect(stderr.join("\n")).toContain("Could not load the plan");
  }, 30_000);
});
