import { describe, expect, it } from "vitest";
import { parseCliArgs, UsageError } from "../../src/cli/args.js";

describe("CLI arguments", () => {
  it("parses all options", () => {
    const options = parseCliArgs([
      "plan",
      "--out",
      "site",
      "--opentp=/opt/opentp",
      "--title",
      "My plan",
      "--compare",
      "base",
      "--strict",
      "--verbose",
    ]);
    expect(options).toEqual({
      planRoot: "plan",
      out: "site",
      opentp: "/opt/opentp",
      title: "My plan",
      compare: "base",
      strict: true,
      verbose: true,
      help: false,
      version: false,
    });
  });

  it("uses defaults", () => {
    expect(parseCliArgs(["plan"])).toMatchObject({
      planRoot: "plan",
      out: "out",
      strict: false,
      verbose: false,
    });
  });

  it("supports short help and version", () => {
    expect(parseCliArgs(["-h"]).help).toBe(true);
    expect(parseCliArgs(["-V"]).version).toBe(true);
  });

  it("does not require a plan root for help/version", () => {
    expect(parseCliArgs(["--help"]).planRoot).toBe("");
    expect(parseCliArgs(["--version"]).planRoot).toBe("");
  });

  it("supports -- before a plan root that starts with a dash", () => {
    expect(parseCliArgs(["--", "-weird"]).planRoot).toBe("-weird");
  });

  it.each([
    [[], /missing <plan-root>/],
    [["a", "b"], /expected one <plan-root>/],
    [["plan", "--nope"], /Unknown option|unknown/i],
    [["plan", "--out"], /requires a value|missing/i],
    [["plan", "--out="], /non-empty/],
    [["plan", "--compare"], /requires a value|missing/i],
    [["plan", "--compare="], /non-empty/],
    [["plan", "--strict=maybe"], /argument|boolean/i],
  ])("rejects %j", (argv, message) => {
    expect(() => parseCliArgs(argv)).toThrow(UsageError);
    try {
      parseCliArgs(argv);
    } catch (error) {
      expect((error as Error).message).toMatch(message);
    }
  });
});
