import { describe, expect, it } from "vitest";
import {
  describeRawPayload,
  rawFieldNames,
  rawPayloadLabels,
} from "../../src/model/raw-payload.js";

describe("raw payload structural view", () => {
  it("reads an implicit unversioned payload", () => {
    const sections = describeRawPayload({
      schema: { event_name: { value: "login" }, user_id: { type: "string" } },
    });
    expect(sections).toHaveLength(1);
    expect(sections[0]?.implicit).toBe(true);
    expect(sections[0]?.fields?.["event_name"]?.value).toBe("login");
    expect(rawFieldNames({ schema: { a: {}, b: {} } })).toEqual(["a", "b"]);
  });

  it("reads an implicit versioned payload, aliases and deprecated versions", () => {
    const payload = {
      current: "stable",
      stable: "1.1.0",
      "1.0.0": {
        meta: { deprecated: { reason: "old" } },
        schema: { event_name: { value: "login" } },
      },
      "1.1.0": {
        $ref: "1.0.0",
        meta: { changes: "added" },
        schema: { tags: { value: ["x"] } },
      },
    };
    const sections = describeRawPayload(payload);
    expect(sections[0]?.label).toBe("Implicit payload (all targets)");
    const versioned = sections[0]?.versioned;
    expect(versioned?.current).toBe("stable");
    expect(versioned?.aliases).toEqual({ stable: "1.1.0" });
    expect(versioned?.versions.map((version) => version.key)).toEqual(["1.0.0", "1.1.0"]);
    expect(versioned?.versions[0]?.deprecated).toBe(true);
    expect(versioned?.versions[1]?.deprecated).toBe(false);
    // $ref is not resolved: the raw event layer of 1.1.0 has only `tags`.
    expect(Object.keys(versioned?.versions[1]?.fields ?? {})).toEqual(["tags"]);
    expect(rawFieldNames(payload)).toEqual(["event_name", "tags"]);
  });

  it("reads the map form and keeps raw keys", () => {
    const payload = {
      web: { schema: { event_name: { value: "web" } } },
      mobile: {
        current: "1.0.0",
        "1.0.0": { schema: { device_model: { required: true } } },
      },
      broken: "not a payload",
    };
    const sections = describeRawPayload(payload);
    expect(sections.map((section) => section.label)).toEqual(["web", "mobile"]);
    expect(rawPayloadLabels(payload)).toEqual(["web", "mobile"]);
    expect(sections[0]?.implicit).toBe(false);
    expect(sections[1]?.versioned?.versions[0]?.fields["device_model"]?.required).toBe(true);
  });

  it("returns no sections for empty or unknown shapes", () => {
    expect(describeRawPayload({})).toEqual([]);
    expect(describeRawPayload({ current: "1.0.0" })).toEqual([
      {
        label: "Implicit payload (all targets)",
        implicit: true,
        versioned: { current: "1.0.0", aliases: {}, versions: [] },
      },
    ]);
    expect(describeRawPayload({ random: 42 })).toEqual([]);
  });

  it("does not resolve numeric-like version keys specially", () => {
    const sections = describeRawPayload({
      current: "2",
      "2": { schema: { a: {} } },
      "1": { schema: { b: {} } },
    });
    // Object key order is JavaScript's; we preserve what JSON.parse gives us.
    expect(sections[0]?.versioned?.versions.map((version) => version.key)).toEqual(["1", "2"]);
  });
});
