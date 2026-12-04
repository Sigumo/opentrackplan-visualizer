import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getAsset, isSea } from "node:sea";

/**
 * Returns the viewer bundle.
 *
 * In a Node SEA binary the bundle is an embedded asset (`viewer.js`) and is read through
 * `node:sea`, never from the filesystem. The filesystem fallback exists only for development and
 * tests (`tsc` output or vitest), where the bundle is built into `dist/viewer/viewer.js`.
 */
export function loadViewerScript(explicitPath?: string): string {
  if (explicitPath === undefined && isSea()) {
    try {
      return getAsset("viewer.js", "utf8");
    } catch (error) {
      throw new Error(
        `embedded viewer asset is missing from this SEA binary: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  const candidates: string[] = [];
  if (explicitPath !== undefined) candidates.push(resolve(explicitPath));
  // Development fallback only. A SEA binary never reaches this branch.
  candidates.push(resolve(process.cwd(), "dist/viewer/viewer.js"));

  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    const script = readFileSync(candidate, "utf8");
    if (script.trim() === "") throw new Error(`viewer bundle is empty: ${candidate}`);
    return script;
  }
  throw new Error(
    `viewer bundle not found (looked for ${candidates.join(", ")}). Run "npm run build:viewer" first.`,
  );
}
