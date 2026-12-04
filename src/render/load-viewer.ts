import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

/**
 * Locates the built viewer bundle. When running from dist/render, the sibling is
 * dist/viewer/viewer.js; when running the TypeScript sources (tests/dev), the repository
 * dist/viewer/viewer.js is used.
 */
export function loadViewerScript(explicitPath?: string): string {
  const candidates: string[] = [];
  if (explicitPath !== undefined) candidates.push(resolve(explicitPath));
  candidates.push(
    fileURLToPath(new URL("../viewer/viewer.js", import.meta.url)),
    fileURLToPath(new URL("../../dist/viewer/viewer.js", import.meta.url)),
    resolve(process.cwd(), "dist/viewer/viewer.js"),
  );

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
