import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const entry = fileURLToPath(new URL("../../src/cli/entry.ts", import.meta.url));

describe("SEA bundling prerequisites", () => {
  it("bundles the CLI into one CJS file without non-builtin externals or warnings", async () => {
    const result = await build({
      entryPoints: [entry],
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node20",
      write: false,
      metafile: true,
      logLevel: "silent",
    });

    expect(result.warnings).toEqual([]);
    expect(result.outputFiles).toHaveLength(1);
    const output = result.outputFiles?.[0]?.text ?? "";
    expect(output).not.toContain("import.meta");

    const outputs = Object.values(result.metafile?.outputs ?? {});
    const external = outputs.flatMap((meta) =>
      meta.imports.filter((entryImport) => entryImport.external && !entryImport.path.startsWith("node:")),
    );
    expect(external).toEqual([]);
  }, 30_000);
});
