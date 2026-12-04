import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { GENERATOR, VERSION } from "../../src/version.js";

describe("version metadata", () => {
  it("stays in sync with package.json", () => {
    const path = fileURLToPath(new URL("../../package.json", import.meta.url));
    const pkg = JSON.parse(readFileSync(path, "utf8")) as { version: string };
    expect(VERSION).toBe(pkg.version);
    expect(GENERATOR).toBe(`opentrackplan-visualizer ${pkg.version}`);
  });
});
