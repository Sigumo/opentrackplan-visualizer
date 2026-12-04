import { describe, expect, it } from "vitest";
import { buildSiteData, type SiteDataLoaded } from "../../src/model/site.js";
import type { Field } from "../../src/model/contract.js";
import { buildIndexes } from "../../src/model/index.js";
import { emptyRecord, getOwn, hasOwn, setOwn } from "../../src/model/objects.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { loadModel } from "../helpers.js";
import { parseHash } from "../../src/viewer/router.js";
import { catalogFieldView } from "../../src/viewer/views/catalog.js";
import { dictionaryDetailView } from "../../src/viewer/views/dictionaries.js";
import { checkDetailView } from "../../src/viewer/views/checks.js";
import { targetDetailView } from "../../src/viewer/views/targets.js";

function defineOwn<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

describe("own-property helpers", () => {
  it("never resolves prototype members as plan entries", () => {
    const record = emptyRecord<number>();
    expect(getOwn(record, "toString")).toBeUndefined();
    setOwn(record, "__proto__", 1);
    setOwn(record, "toString", 2);
    expect(hasOwn(record, "__proto__")).toBe(true);
    expect(hasOwn(record, "toString")).toBe(true);
    expect(getOwn(record, "__proto__")).toBe(1);
    expect(getOwn(record, "toString")).toBe(2);
    expect(hasOwn(record, "constructor")).toBe(false);
  });
});

describe("hostile-but-legal plan names", () => {
  it("survives __proto__ and toString keys through parsing, indexes, JSON and views", () => {
    const model = structuredClone(loadModel());
    defineOwn<Field>(model.catalog, "__proto__", { type: "string" });
    defineOwn(model.dictionaries, "toString", ["x", "y"]);
    defineOwn(model.targets, "__proto__", { title: "Proto target", schema: {} });
    defineOwn(model.checks, "toString", { pattern: "^x" });

    const event = model.events[1];
    if (event === undefined) throw new Error("fixture event missing");
    const web = event.effectivePayload["web"];
    if (web === undefined) throw new Error("fixture web payload missing");
    defineOwn<Field>(web.fields, "__proto__", { type: "string" });
    const first = model.events[0];
    if (first === undefined) throw new Error("fixture event missing");
    defineOwn(first.effectivePayload, "__proto__", { fields: {} });

    const parsed = parsePlanModel(model);
    expect(hasOwn(parsed.catalog, "__proto__")).toBe(true);
    expect(parsed.catalog["__proto__"]?.type).toBe("string");
    expect(hasOwn(parsed.dictionaries, "toString")).toBe(true);
    expect(hasOwn(parsed.targets, "__proto__")).toBe(true);
    expect(hasOwn(parsed.checks, "toString")).toBe(true);

    const indexes = buildIndexes(parsed);
    expect(hasOwn(indexes.fieldEvents, "__proto__")).toBe(true);
    expect(hasOwn(indexes.dictionaryUsage, "toString")).toBe(true);
    expect(hasOwn(indexes.checkUsage, "toString")).toBe(true);
    expect(hasOwn(indexes.targetEvents, "__proto__")).toBe(true);

    const data = buildSiteData({
      model: parsed,
      diagnostics: null,
      title: "Hostile",
      generator: "test",
    });
    expect(data.kind).toBe("loaded");
    if (data.kind !== "loaded") throw new Error("unreachable");

    // Simulate the JSON script boundary: null-prototype maps become plain own properties.
    const roundTripped = JSON.parse(JSON.stringify(data)) as SiteDataLoaded;
    expect(hasOwn(roundTripped.model.catalog, "__proto__")).toBe(true);

    expect(catalogFieldView(roundTripped, parseHash("#/catalog/__proto__")).toString()).toContain("__proto__");
    expect(dictionaryDetailView(roundTripped, parseHash("#/dictionaries/toString")).toString()).toContain("toString");
    expect(checkDetailView(roundTripped, parseHash("#/checks/toString")).toString()).toContain("toString");
    expect(targetDetailView(roundTripped, parseHash("#/targets/__proto__")).toString()).toContain("Proto target");
  });
});
