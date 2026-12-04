import { describe, expect, it } from "vitest";
import { ContractError, parsePlanModel } from "../../src/model/parse-model.js";
import { parseDiagnostics } from "../../src/model/diagnostics.js";
import { loadDiagnostics, loadLegacyDiagnostics, loadLegacyModel, loadModel, readFixture } from "../helpers.js";

describe("plan model contract", () => {
  it("parses the real golden model without throwing", () => {
    const model = loadModel();
    expect(model.opentp).toBe("2026-09");
    expect(model.info.title).toBe("Coverage Fixture (Valid)");
    expect(model.events).toHaveLength(4);
    expect(Object.keys(model.dictionaries)).toContain("data/application_id");
    expect(Object.keys(model.targets)).toEqual(["all", "ios"]);
    expect(Object.keys(model.checks)).toEqual(["jira-key"]);
  });

  it("preserves open x-* extension keys from the export", () => {
    const model = loadModel();
    expect(model.targets["ios"]?.["x-acme-team"]).toBe("mobile");
    const withExtensions = {
      ...model,
      info: { ...model.info, "x-owner": "analytics" },
      events: [
        {
          ...model.events[0],
          lifecycle: { ...model.events[0]?.lifecycle, "x-migrated": true },
          aliases: [{ key: "old::key", "x-note": "alias", deprecated: { reason: "r", "x-date": "d" } }],
          ignore: [{ path: "payload.x", "x-note": "ignore" }],
        },
      ],
    };
    const parsed = parsePlanModel(withExtensions);
    expect(parsed.info["x-owner"]).toBe("analytics");
    expect(parsed.events[0]?.lifecycle?.["x-migrated"]).toBe(true);
    expect(parsed.events[0]?.aliases?.[0]?.["x-note"]).toBe("alias");
    expect(parsed.events[0]?.aliases?.[0]?.deprecated?.["x-date"]).toBe("d");
    expect(parsed.events[0]?.ignore?.[0]?.["x-note"]).toBe("ignore");
  });

  it("keeps lifecycle and both payload layers", () => {
    const model = loadModel();
    const statuses = model.events.map((event) => event.lifecycle?.status);
    expect(statuses).toEqual(["deprecated", "active", "draft", "active"]);

    const event = model.events[1];
    expect(event).toBeDefined();
    expect(event?.payload).toHaveProperty("schema");
    const web = event?.effectivePayload["web"];
    expect(web).toBeDefined();
    expect(web?.fields["event_name"]?.value).toBe("login_button_click");
    expect(web?.fields["user_id"]?.type).toBe("string");

    const versioned = model.events[3]?.effectivePayload["ios"];
    expect(versioned?.current).toBe("ios-1");
    expect(versioned?.aliases).toEqual({ "ios-stable": "ios-1" });
    expect(Object.keys(versioned?.versions ?? {})).toEqual(["ios-1"]);
    expect(versioned?.versions?.["ios-1"]?.fields["device_model"]?.required).toBe(true);
  });

  it("marks deprecated versions", () => {
    const model = loadModel();
    const web = model.events[3]?.effectivePayload["web"];
    expect(web?.versions?.["1.0.0"]?.deprecated).toBe(true);
    expect(web?.versions?.["1.1.0"]?.deprecated).toBeUndefined();
  });

  it("is tolerant of documented forward-compatible optional event fields", () => {
    const model = loadModel();
    const event = model.events[0];
    expect(event).toBeDefined();
    const withExtras = {
      ...model,
      events: [
        {
          ...event,
          path: "auth/2/false/ignored_application_id_dict.yaml",
          aliases: [{ key: "old::key", deprecated: { reason: "renamed", date: "2026-01-01" } }],
          ignore: [{ path: "payload.device_model", reason: "legacy" }],
        },
      ],
    };
    const parsed = parsePlanModel(withExtras);
    expect(parsed.events[0]?.path).toBe("auth/2/false/ignored_application_id_dict.yaml");
    expect(parsed.events[0]?.aliases?.[0]?.key).toBe("old::key");
    expect(parsed.events[0]?.ignore?.[0]?.path).toBe("payload.device_model");
  });

  it("rejects a wrong format version", () => {
    const model = loadModel();
    expect(() => parsePlanModel({ ...model, opentp: "2025-01" })).toThrow(/unsupported OpenTrackPlan format/);
  });

  it.each([
    ["null", null],
    ["an array", []],
    ["a missing event list", { ...loadModel(), events: undefined }],
    ["a missing info title", { ...loadModel(), info: { version: "1.0.0" } }],
    ["a non-object catalog field", { ...loadModel(), catalog: { user_id: null } }],
    ["a non-object event", { ...loadModel(), events: [42] }],
    ["an event without effectivePayload", { ...loadModel(), events: [{ ...loadModel().events[0], effectivePayload: undefined }] }],
    ["a versioned payload without versions", {
      ...loadModel(),
      events: [
        {
          ...loadModel().events[0],
          effectivePayload: { web: { fields: {}, current: "1.0.0" } },
        },
      ],
    }],
    ["an unknown lifecycle status", {
      ...loadModel(),
      events: [{ ...loadModel().events[0], lifecycle: { status: "archived" } }],
    }],
    ["non-scalar dictionary values", {
      ...loadModel(),
      dictionaries: { broken: [{ nested: true }] },
    }],
  ])("rejects %s", (_label, value) => {
    expect(() => parsePlanModel(value)).toThrow(ContractError);
  });

  it("reports the JSON path of a violation", () => {
    try {
      parsePlanModel({ ...loadModel(), events: [{ key: 1 }] });
      throw new Error("expected parsePlanModel to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ContractError);
      expect((error as ContractError).path).toBe("$.events[0].key");
    }
  });

  it("accepts the committed fixture through a fresh JSON decode", () => {
    const raw = readFixture<unknown>("model.json");
    expect(() => parsePlanModel(raw)).not.toThrow();
  });
});

describe("legacy 2026-01 model contract", () => {
  it("parses the real 0.7.4 export shape", () => {
    const model = parsePlanModel(loadLegacyModel());
    expect(model.opentp).toBe("2026-01");
    expect(model.info.title).toBe("Coverage Fixture (Valid)");
    expect(model.catalog).toEqual({});
    expect(model.targets).toEqual({});
    expect(model.checks).toEqual({});
    expect(model.events).toHaveLength(4);
    expect(model.events.map((event) => event.lifecycle?.status)).toEqual([
      "draft",
      "deprecated",
      "active",
      "active",
    ]);
    for (const event of model.events) {
      expect(event.effectivePayload).toEqual({});
      expect(typeof event.payload).toBe("object");
    }
    expect(Object.keys(model.dictionaries)).toContain("data/application_id");
  });

  it("keeps raw payload fields and x-opentp checks", () => {
    const model = parsePlanModel(loadLegacyModel());
    const button = model.events.find((event) => event.key.includes("login_button_click"));
    expect(button).toBeDefined();
    const payload = button?.payload as { schema?: Record<string, { "x-opentp"?: { checks?: Record<string, unknown> } }> };
    expect(payload.schema?.["user_id"]?.["x-opentp"]?.checks).toEqual({ "starts-with": "uid_" });
  });

  it("accepts a minimal legacy document without modern keys", () => {
    const parsed = parsePlanModel({
      opentp: "2026-01",
      info: { title: "Legacy", version: "0.0.1" },
      events: [
        {
          key: "a::b",
          taxonomy: { area: "a" },
          payload: { schema: { event_name: { value: "b" } } },
        },
      ],
      dictionaries: {},
    });
    expect(parsed.catalog).toEqual({});
    expect(parsed.events[0]?.effectivePayload).toEqual({});
  });

  it("still rejects unknown formats", () => {
    expect(() => parsePlanModel({ ...loadLegacyModel(), opentp: "2025-12" })).toThrow(
      /supported formats: 2026-09, 2026-01/,
    );
  });
});

describe("diagnostics contract", () => {
  it("parses the real golden validation report", () => {
    const report = loadDiagnostics();
    expect(report.success).toBe(false);
    expect(report.events).toBe(4);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0]?.path).toBe("event.key");
    expect(report.warnings).toHaveLength(1);
    expect(report.warnings[0]?.rule).toBe("unknownCheck");
    expect(report.warnings[0]?.severity).toBe("warning");
  });

  it("accepts a successful report with no entries", () => {
    const report = parseDiagnostics({ success: true, events: 0, errors: [], warnings: [] });
    expect(report.success).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("accepts the legacy 0.7.4 report without a warnings key", () => {
    const report = parseDiagnostics(loadLegacyDiagnostics());
    expect(report.success).toBe(true);
    expect(report.warnings).toEqual([]);
    expect(report.events).toBe(4);
  });

  it("accepts a legacy error-only report", () => {
    const report = parseDiagnostics({
      success: false,
      events: 1,
      errors: [
        {
          event: "auth/login.yaml",
          path: "event.key",
          message: "Key mismatch",
          severity: "error",
        },
      ],
    });
    expect(report.success).toBe(false);
    expect(report.errors).toHaveLength(1);
    expect(report.warnings).toEqual([]);
  });

  it.each([
    ["a missing success", { events: 0, errors: [], warnings: [] }],
    ["a negative event count", { success: true, events: -1, errors: [], warnings: [] }],
    ["a non-array errors", { success: false, events: 1, errors: {}, warnings: [] }],
    ["an unknown severity", {
      success: false,
      events: 1,
      errors: [{ event: "e", path: "", message: "m", severity: "fatal" }],
      warnings: [],
    }],
    ["an error entry in warnings", {
      success: true,
      events: 1,
      errors: [],
      warnings: [{ event: "e", path: "", message: "m", severity: "error" }],
    }],
    ["a non-string rule", {
      success: true,
      events: 1,
      errors: [],
      warnings: [{ event: "e", path: "", message: "m", severity: "warning", rule: 3 }],
    }],
  ])("rejects %s", (_label, value) => {
    expect(() => parseDiagnostics(value)).toThrow(ContractError);
  });
});
