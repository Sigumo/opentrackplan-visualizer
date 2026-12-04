import { describe, expect, it } from "vitest";
import {
  checksLabel,
  fieldConstraints,
  fieldRole,
  fieldPresence,
  fieldType,
  formatValue,
  jsonPretty,
  lifecycleLabel,
  lifecycleTone,
  mergedFieldChecks,
  piiSummary,
  plural,
  policyLabel,
  severityLabel,
  sortedEntries,
} from "../../src/viewer/format.js";

describe("viewer formatting", () => {
  it("formats scalars, arrays and objects", () => {
    expect(formatValue("x")).toBe("x");
    expect(formatValue(3)).toBe("3");
    expect(formatValue(true)).toBe("true");
    expect(formatValue(null)).toBe("null");
    expect(formatValue(["a", 1])).toBe("a, 1");
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
    expect(jsonPretty({ a: 1 })).toContain('"a": 1');
  });

  it("describes types and array items", () => {
    expect(fieldType({})).toBe("unknown");
    expect(fieldType({ type: "string" })).toBe("string");
    expect(fieldType({ type: "array", items: { type: "string" } })).toBe("array<string>");
    expect(fieldType({ type: "array" })).toBe("array");
  });

  it("lists constraints in a stable order", () => {
    const constraints = fieldConstraints({
      type: "string",
      minLength: 1,
      maxLength: 5,
      pattern: "^a",
      format: "email",
    });
    expect(constraints).toEqual(["minLength: 1", "maxLength: 5", "pattern: ^a", "format: email"]);
    expect(
      fieldConstraints({ type: "array", uniqueItems: true, minItems: 1, items: { type: "string", minLength: 2 } }),
    ).toEqual(["minItems: 1", "uniqueItems: true", "items.minLength: 2"]);
  });

  it("summarizes presence and policy without inventing semantics", () => {
    expect(fieldPresence({ value: "login", required: true, policy: "fixed" })).toEqual([
      "value: login",
      "required: true",
      "policy: fixed",
    ]);
    expect(fieldPresence({ required: false })).toEqual(["required: false"]);
    expect(fieldPresence({ valueRequired: true })).toEqual(["valueRequired: true"]);
    expect(policyLabel(undefined)).toBe("—");
    expect(policyLabel("restricted")).toBe("restricted");
  });

  it("summarizes checks and PII", () => {
    expect(checksLabel({ a: true, b: false, c: { x: 1 } })).toEqual(["a", "b: false", 'c: {"x":1}']);
    expect(
      mergedFieldChecks({
        "x-opentp": { checks: { legacy: "uid_" }, role: "attribute" },
        checks: { modern: true },
      }),
    ).toEqual({ legacy: "uid_", modern: true });
    expect(fieldRole({ "x-opentp": { role: "attribute" } })).toBe("attribute");
    const pii = piiSummary({ pii: { kind: "user_id", masker: "star", owner: "analytics" } });
    expect(pii).toEqual({ kind: "user_id", masker: "star", extra: [["owner", "analytics"]] });
    expect(piiSummary({})).toBeNull();
  });

  it("labels lifecycle, severity and counts", () => {
    expect(lifecycleLabel(undefined)).toBe("unspecified");
    expect(lifecycleTone("active")).toBe("ok");
    expect(lifecycleTone("deprecated")).toBe("warning");
    expect(lifecycleTone("draft")).toBe("info");
    expect(lifecycleTone(undefined)).toBe("neutral");
    expect(severityLabel("error")).toBe("Error");
    expect(severityLabel("warning")).toBe("Warning");
    expect(plural(0, "event")).toBe("0 events");
    expect(plural(1, "event")).toBe("1 event");
    expect(plural(2, "entry", "entries")).toBe("2 entries");
  });

  it("sorts entries without locale dependence", () => {
    expect(sortedEntries({ b: 1, A: 2, a: 3 })).toEqual([
      ["A", 2],
      ["a", 3],
      ["b", 1],
    ]);
  });
});
