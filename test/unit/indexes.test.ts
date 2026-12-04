import { describe, expect, it } from "vitest";
import { buildIndexes } from "../../src/model/index.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { buildSiteData, summarizeTaxonomy } from "../../src/model/site.js";
import { loadDiagnostics, loadLegacyModel, loadModel } from "../helpers.js";

const model = loadModel();
const indexes = buildIndexes(model);

describe("cross-reference indexes", () => {
  it("maps fields to the events that use them, in export order", () => {
    const expected = model.events
      .filter((event) =>
        Object.values(event.effectivePayload).every((payload) =>
          Object.values(payload.versions ?? { "": { fields: payload.fields } }).every(
            (version) => "application_id" in version.fields,
          ),
        ),
      )
      .map((event) => event.key);
    expect(indexes.fieldEvents["application_id"]).toEqual(expected);
    expect(indexes.fieldEvents["application_id"]).toHaveLength(4);
    expect(indexes.fieldEvents["user_id"]).toContain(
      "auth::login_button_click::click::login_button::p2::internal-false",
    );
    expect(indexes.fieldEvents["nonexistent_field"]).toBeUndefined();
    expect(Object.keys(indexes.fieldEvents)).toEqual([...Object.keys(indexes.fieldEvents)].sort());
  });

  it("maps dictionaries to definition sites and events", () => {
    const usage = indexes.dictionaryUsage["data/application_id"];
    expect(usage).toBeDefined();
    expect(usage?.events).toHaveLength(4);
    expect(usage?.fields).toContainEqual({ kind: "target", name: "application_id", target: "all" });
    expect(usage?.fields.some((ref) => ref.kind === "event")).toBe(true);

    // The taxonomy dictionary is known, but taxonomy definitions are not part of generate json.
    expect(indexes.dictionaryUsage["taxonomy/areas"]).toEqual({ fields: [], events: [] });
    expect(indexes.dictionaryUsage["data/social_auth_methods"]?.events).toEqual([
      "onboarding::onboarding_step_complete::complete::onboarding_step::p1::internal-true",
    ]);
    expect(Object.keys(indexes.dictionaryUsage)).toEqual([...Object.keys(indexes.dictionaryUsage)].sort());
  });

  it("maps checks to fields and events, including tool-defined ids", () => {
    const snake = indexes.checkUsage["snake-case-name"];
    expect(snake?.events).toHaveLength(4);
    expect(snake?.fields).toContainEqual({ kind: "target", name: "event_name", target: "all" });

    const unknown = indexes.checkUsage["acme.no-pii"];
    expect(unknown?.events).toEqual([
      "auth::login_button_click::click::login_button::p2::internal-false",
    ]);
    expect(unknown?.fields).toEqual([
      {
        kind: "event",
        name: "user_id",
        eventKey: "auth::login_button_click::click::login_button::p2::internal-false",
      },
    ]);

    // Defined but unused in the exported effective fields: still listed deterministically.
    expect(indexes.checkUsage["jira-key"]).toEqual({ fields: [], events: [] });
  });

  it("maps targets and lifecycle statuses to events", () => {
    expect(indexes.targetIds).toEqual(["web", "ios", "android"]);
    expect(Object.keys(indexes.targetEvents)).toEqual(["android", "ios", "web"]);
    expect(indexes.targetEvents["web"]).toHaveLength(4);
    expect(indexes.lifecycleEvents["active"]).toHaveLength(2);
    expect(indexes.lifecycleEvents["deprecated"]).toEqual([
      "auth::legacy_app_view::view::legacy_app::p2::internal-false",
    ]);
    expect(indexes.lifecycleEvents["draft"]).toEqual([
      "auth::login_experiment::experiment::login::p3::internal-false",
    ]);
    expect(indexes.lifecycleEvents["unspecified"]).toEqual([]);
  });

  it("is deterministic across rebuilds", () => {
    const again = buildIndexes(loadModel());
    expect(again).toEqual(indexes);
    expect(JSON.stringify(again)).toBe(JSON.stringify(indexes));
  });
});

describe("legacy 2026-01 indexes", () => {
  const legacy = parsePlanModel(loadLegacyModel());
  const legacyIndexes = buildIndexes(legacy);

  it("indexes raw event-layer fields without inventing targets or catalog data", () => {
    expect(legacyIndexes.targetIds).toEqual([]);
    expect(legacyIndexes.targetEvents).toEqual({});
    expect(legacyIndexes.fieldEvents["application_id"]).toHaveLength(4);
    expect(legacyIndexes.fieldEvents["user_id"]).toEqual([
      "auth::login_button_click::click::login_button::p2::internal-false",
    ]);
    expect(legacyIndexes.lifecycleEvents["active"]).toHaveLength(2);
    expect(legacyIndexes.lifecycleEvents["deprecated"]).toHaveLength(1);
    expect(legacyIndexes.lifecycleEvents["draft"]).toHaveLength(1);
  });

  it("indexes 2026-01 x-opentp checks as referenced tool checks", () => {
    expect(legacyIndexes.checkUsage["starts-with"]).toEqual({
      fields: [
        {
          kind: "event",
          name: "user_id",
          eventKey: "auth::login_button_click::click::login_button::p2::internal-false",
        },
      ],
      events: ["auth::login_button_click::click::login_button::p2::internal-false"],
    });
  });

  it("is deterministic", () => {
    expect(JSON.stringify(buildIndexes(parsePlanModel(loadLegacyModel())))).toBe(
      JSON.stringify(legacyIndexes),
    );
  });
});

describe("observed taxonomy summary", () => {
  it("collects values and events per field, sorted", () => {
    const summary = summarizeTaxonomy(model);
    const byName = new Map(summary.map((field) => [field.name, field]));
    expect([...byName.keys()]).toEqual([...byName.keys()].sort());

    const area = byName.get("area");
    expect(area?.values.map((value) => value.display)).toEqual(["auth", "onboarding"]);
    expect(area?.values[0]?.events).toHaveLength(3);
    expect(area?.events).toHaveLength(4);

    const custom = byName.get("custom_id");
    expect(custom?.values[0]?.value).toBe("cid_login_button");

    const priority = byName.get("priority_level");
    expect(priority?.values.map((value) => value.display)).toEqual(["1", "2", "3"]);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(summarizeTaxonomy(loadModel()))).toBe(JSON.stringify(summarizeTaxonomy(loadModel())));
  });
});

describe("site data", () => {
  it("builds a loaded document with indexes and diagnostics", () => {
    const diagnostics = loadDiagnostics();
    const data = buildSiteData({
      model,
      diagnostics,
      title: "Fixture",
      generator: "opentrackplan-visualizer test",
    });
    expect(data.kind).toBe("loaded");
    if (data.kind !== "loaded") throw new Error("unreachable");
    expect(data.diagnostics).toEqual(diagnostics);
    expect(data.title).toBe("Fixture");
    expect(data.indexes.targetIds).toEqual(["web", "ios", "android"]);
    expect(data.taxonomy.length).toBeGreaterThan(0);
    expect(data.diagnosticsError).toBeUndefined();
  });

  it("builds a not-loaded document with errors", () => {
    const data = buildSiteData({
      model: null,
      diagnostics: loadDiagnostics(),
      title: "Fixture",
      generator: "opentrackplan-visualizer test",
      errors: [{ title: "generate failed", message: "boom", stderr: "details" }],
    });
    expect(data.kind).toBe("not-loaded");
    if (data.kind !== "not-loaded") throw new Error("unreachable");
    expect(data.errors[0]?.stderr).toBe("details");
    expect(data.diagnostics?.errors).toHaveLength(1);
  });

  it("always provides an error when the model is absent", () => {
    const data = buildSiteData({
      model: null,
      diagnostics: null,
      title: "Fixture",
      generator: "test",
    });
    expect(data.kind).toBe("not-loaded");
    if (data.kind !== "not-loaded") throw new Error("unreachable");
    expect(data.errors).toHaveLength(1);
  });
});
