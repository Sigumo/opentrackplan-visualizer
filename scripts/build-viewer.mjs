// Builds the browser viewer into a single IIFE that the renderer inlines into index.html.
// No network, no runtime dependencies: esbuild is a devDependency only.
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outfile = resolve(root, "dist/viewer/viewer.js");

await mkdir(dirname(outfile), { recursive: true });

const result = await build({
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
  logLevel: "warning",
  metafile: true,
});

const bytes = Object.values(result.metafile.outputs).reduce((sum, output) => sum + output.bytes, 0);
console.log(`viewer bundle: ${outfile} (${bytes} bytes)`);
