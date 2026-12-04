#!/usr/bin/env node
/**
 * Builds a self-contained Node.js SEA binary:
 *   esbuild CLI bundle (single CJS file) -> SEA (embedded viewer asset) -> native executable.
 *
 * Toolchains:
 *   Node >= 26: `node --build-sea=<config>` (built-in injection)
 *   Node 20-24: `node --experimental-sea-config` + postject injection
 *
 * Native-only by design: a Node executable is platform/arch specific. The release workflow runs
 * this on a native matrix. Set OTP_SEA_FORCE_POSTJECT=1 to exercise the legacy path on Node >= 26.
 */
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const seaDir = join(dist, "sea");
const viewerPath = join(dist, "viewer", "viewer.js");
const bundlePath = join(seaDir, "cli.cjs");
const configPath = join(seaDir, "sea-config.json");
const blobPath = join(seaDir, "sea-prep.blob");
const isWindows = process.platform === "win32";
const artifactName = `opentrackplan-visualizer-${process.platform}-${process.arch}${isWindows ? ".exe" : ""}`;
const artifactPath = join(dist, artifactName);
const [nodeMajor = 0, nodeMinor = 0] = process.versions.node.split(".").map(Number);
const forcePostject = process.env.OTP_SEA_FORCE_POSTJECT === "1";
const useBuildSea = nodeMajor >= 26 && !forcePostject;
const FUSE = "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2";

function run(command, args, options = {}) {
  execFileSync(command, args, { cwd: root, stdio: "inherit", ...options });
}

function makeExecutable(file) {
  if (!isWindows) chmodSync(file, 0o755);
}

function signMacIfNeeded(file) {
  if (process.platform !== "darwin") return;
  // SEA binaries are unsigned after injection/building; macOS arm64 kills unsigned binaries.
  run("codesign", ["--sign", "-", "--force", file]);
}

function removeMacSignatureIfPossible(file) {
  if (process.platform !== "darwin") return;
  try {
    run("codesign", ["--remove-signature", file], { stdio: "ignore" });
  } catch {
    // The stock Node binary may be signed differently (or not at all); injection still works.
  }
}

if (nodeMajor < 20 || (nodeMajor === 20 && nodeMinor < 19)) {
  throw new Error(`Node >= 20.19 is required to build SEA binaries (current: ${process.versions.node})`);
}

mkdirSync(seaDir, { recursive: true });

// The viewer bundle is an embedded SEA asset, not a runtime file.
run(process.execPath, [join(root, "scripts", "build-viewer.mjs")]);
if (!existsSync(viewerPath)) throw new Error(`viewer bundle missing: ${viewerPath}`);

// Replace load-viewer with a SEA-only implementation: the bundled binary must not read assets
// from the filesystem. The dev/test fallback stays in the normal TypeScript build.
const seaViewerPlugin = {
  name: "sea-viewer-asset",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /(^|\/)load-viewer\.js$/ }, () => ({
      path: "sea-viewer",
      namespace: "otp-sea",
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "otp-sea" }, () => ({
      contents:
        'import { getAsset } from "node:sea";\n' +
        'export function loadViewerScript() { return getAsset("viewer.js", "utf8"); }\n',
      loader: "js",
    }));
  },
};

await build({
  entryPoints: [join(root, "src", "cli", "entry.ts")],
  outfile: bundlePath,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  charset: "utf8",
  logLevel: "warning",
  plugins: [seaViewerPlugin],
});

const seaConfig = {
  main: bundlePath,
  output: useBuildSea ? artifactPath : blobPath,
  disableExperimentalSEAWarning: true,
  assets: { "viewer.js": viewerPath },
};
writeFileSync(configPath, `${JSON.stringify(seaConfig, null, 2)}\n`, "utf8");

rmSync(artifactPath, { force: true });
rmSync(blobPath, { force: true });

if (useBuildSea) {
  console.log(`SEA: node --build-sea (Node ${process.versions.node})`);
  run(process.execPath, [`--build-sea=${configPath}`]);
  makeExecutable(artifactPath);
  signMacIfNeeded(artifactPath);
} else {
  console.log(`SEA: --experimental-sea-config + postject (Node ${process.versions.node})`);
  run(process.execPath, ["--experimental-sea-config", configPath]);
  if (!existsSync(blobPath)) throw new Error(`SEA blob was not created: ${blobPath}`);
  copyFileSync(process.execPath, artifactPath);
  makeExecutable(artifactPath);
  removeMacSignatureIfPossible(artifactPath);

  const postjectCli = join(root, "node_modules", "postject", "dist", "cli.js");
  if (!existsSync(postjectCli)) {
    throw new Error(`postject CLI not found: ${postjectCli}. Run "npm ci" first.`);
  }
  const postjectArgs = [artifactPath, "NODE_SEA_BLOB", blobPath, "--sentinel-fuse", FUSE];
  if (process.platform === "darwin") {
    postjectArgs.push("--macho-segment-name", "NODE_SEA");
  }
  run(process.execPath, [postjectCli, ...postjectArgs]);
  makeExecutable(artifactPath);
  signMacIfNeeded(artifactPath);
}

if (!existsSync(artifactPath)) throw new Error(`SEA artifact was not created: ${artifactPath}`);

// Smoke-test the actual executable, not just the bundle.
const versionOutput = execFileSync(artifactPath, ["--version"], { encoding: "utf8" }).trim();
if (!versionOutput.includes("opentrackplan-visualizer")) {
  throw new Error(`unexpected --version output from SEA binary: ${versionOutput}`);
}
execFileSync(artifactPath, ["--help"], { stdio: "ignore" });

const digest = createHash("sha256").update(readFileSync(artifactPath)).digest("hex");
const size = statSync(artifactPath).size;
console.log(`artifact: ${artifactPath}`);
console.log(`size: ${(size / 1024 / 1024).toFixed(1)} MiB`);
console.log(`sha256: ${digest}`);
console.log(`version: ${versionOutput}`);
