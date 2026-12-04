import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runCli, type CliDeps } from "../../src/cli/main.js";
import { loadLegacyDiagnostics, loadLegacyModel } from "../helpers.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { parseDiagnostics } from "../../src/model/diagnostics.js";
import { createOpentpClient } from "../../src/opentp/run.js";
import { runGenerate } from "../../src/opentp/generate.js";
import { runValidate } from "../../src/opentp/validate.js";
import { loadViewerScript } from "../../src/render/load-viewer.js";

/**
 * Legacy integration tests run only with a real 0.7.4–0.9.x binary:
 *   OPENTP_LEGACY_BIN=/path/to/opentp-0.7.4 npm test
 * They are skipped in ordinary CI runs.
 */
const detected = process.env.OPENTP_LEGACY_BIN;
const bin = detected === undefined || detected === "" ? null : resolve(detected);
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function planRoot(): string {
  return resolve("test/fixtures/legacy/plan");
}

describe.skipIf(bin === null)("real opentp 0.7.4 integration", () => {
  it("produces the committed legacy golden model and diagnostics", async () => {
    const client = createOpentpClient({ bin: bin ?? undefined, commandTimeoutMs: 30_000 });
    const generated = await runGenerate(planRoot(), client);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    expect(generated.model).toEqual(parsePlanModel(loadLegacyModel()));

    const validated = await runValidate(planRoot(), client);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(validated.report).toEqual(parseDiagnostics(loadLegacyDiagnostics()));
  }, 30_000);

  it("runs the CLI and embeds a legacy site", async () => {
    const root = mkdtempSync(join(tmpdir(), "otp-visualizer-legacy-"));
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
    expect(await runCli([planRoot(), "--out", "site"], deps)).toBe(0);
    const html = readFileSync(join(root, "site/index.html"), "utf8");
    expect(html).toContain("Payload (as written)");
    const match = /<script id="otp-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    expect(match).not.toBeNull();
    const data = JSON.parse(match?.[1] ?? "") as {
      kind: string;
      legacy: boolean;
      model: { opentp: string; events: unknown[]; catalog: Record<string, unknown> };
      diagnostics: { warnings: unknown[] };
    };
    expect(data.kind).toBe("loaded");
    expect(data.legacy).toBe(true);
    expect(data.model.opentp).toBe("2026-01");
    expect(data.model.catalog).toEqual({});
    expect(data.model.events).toHaveLength(4);
    expect(data.diagnostics.warnings).toEqual([]);
    expect(stdout.join("\n")).toContain("4 events");
    expect(stderr.join("\n")).not.toContain("✗");
  }, 30_000);
});
