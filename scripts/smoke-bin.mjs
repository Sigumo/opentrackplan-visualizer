#!/usr/bin/env node
/**
 * Smoke-tests the native SEA artifact:
 *   - --version and --help;
 *   - when OPENTP_BIN is set (or a real `opentp` is on PATH), generate a site from the fixture plan.
 *
 * The binary itself does not need Node.js; this harness does (it is a developer/CI helper).
 * Run with a minimal environment to prove the runtime independence, for example:
 *   env -i HOME="$PWD/.tmp-home" PATH=/usr/bin:/bin \
 *     OPENTP_BIN=/path/to/opentp node scripts/smoke-bin.mjs
 * (the OPENTP_BIN path is external by design; opentp is not embedded).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const artifact = join(
  root,
  "dist",
  `opentrackplan-visualizer-${process.platform}-${process.arch}${process.platform === "win32" ? ".exe" : ""}`,
);
if (!existsSync(artifact)) {
  throw new Error(`SEA artifact not found: ${artifact}. Run "npm run build:bin" first.`);
}

function run(args, options = {}) {
  const output = execFileSync(artifact, args, { encoding: "utf8", ...options });
  return typeof output === "string" ? output.trim() : "";
}

console.log(`artifact: ${artifact}`);
console.log(`--version: ${run(["--version"])}`);
run(["--help"], { stdio: "ignore" });

const opentpBin = process.env.OPENTP_BIN;
if (opentpBin === undefined || opentpBin === "") {
  console.log("site generation: skipped (set OPENTP_BIN=/path/to/opentp to run it)");
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), "otp-seabin-"));
try {
  const outDir = join(work, "site");
  console.log(`generating site with external opentp: ${opentpBin}`);
  execFileSync(
    artifact,
    [join(root, "test", "fixtures", "plan"), "--out", outDir, "--opentp", resolve(opentpBin)],
    { stdio: "inherit", cwd: work },
  );
  const html = readFileSync(join(outDir, "index.html"), "utf8");
  if (!html.includes('id="otp-data"') || !html.includes("opentrackplan-visualizer")) {
    throw new Error("generated index.html does not look like a visualizer page");
  }
  console.log(`site: ok (${html.length} bytes, ${outDir}/index.html)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
