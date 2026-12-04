import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Make the real viewer bundle available to integration/snapshot tests without requiring
// `npm run build` first. Uses the same settings as scripts/build-viewer.mjs.
export default async function setup(): Promise<void> {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const outfile = resolve(root, "dist/viewer/viewer.js");
  await mkdir(dirname(outfile), { recursive: true });
  await build({
    entryPoints: [resolve(root, "src/viewer/index.ts")],
    outfile,
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    sourcemap: false,
    legalComments: "none",
    charset: "utf8",
    logLevel: "silent",
  });
}
