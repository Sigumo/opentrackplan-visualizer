import { describe, expect, it } from "vitest";
import type { PlanModel } from "../../src/model/contract.js";
import { buildPlanDiff, canonicalValue, summarizePlanDiff } from "../../src/model/diff.js";
import {
  loadCompareModel,
  loadLegacyModel,
  loadModel,
} from "../helpers.js";

const base = loadCompareModel("base");
const head = loadCompareModel("head");

function diff() {
  return buildPlanDiff({
    base,
    head,
    branch: "base",
    headCommit: "1111111111111111111111111111111111111111",
    baseCommit: "2222222222222222222222222222222222222222",
  });
}

describe("structural PlanModel diff", () => {
  it("reports event added, removed and modified with details", () => {
    const result = diff();
    expect(result.events.map((event) => [event.key, event.status])).toEqual([
      ["checkout::purchase::complete::purchase::p1::internal-false", "modified"],
      ["checkout::subscription::complete::subscription::p1::internal-false", "added"],
      ["legacy::removed_event::view::legacy::p2::internal-false", "removed"],
    ]);

    const modified = result.events[0];
    if (modified === undefined) throw new Error("modified event missing");
    expect(modified.taxonomy.map((entry) => [entry.name, entry.status])).toEqual([
      ["channel", "added"],
      ["priority_level", "modified"],
    ]);
    expect(modified.lifecycle?.status).toBe("modified");
    expect(modified.payload?.status).toBe("modified");
    expect(modified.effectivePayload.map((target) => [target.target, target.status])).toEqual([
      ["mobile", "modified"],
      ["web", "modified"],
    ]);

    const mobile = modified.effectivePayload.find((target) => target.target === "mobile");
    if (mobile === undefined) throw new Error("mobile target missing");
    expect(mobile.current).toEqual({ status: "modified", before: "1.0.0", after: "1.1.0" });
    expect(mobile.aliases?.status).toBe("modified");
    expect(mobile.versions.map((version) => [version.version, version.status])).toEqual([
      ["1.0.0", "modified"],
      ["1.1.0", "added"],
    ]);
    expect(mobile.versions[0]?.deprecated).toEqual({
      status: "added",
      after: true,
    });
    expect(mobile.versions[1]?.fields.map((field) => [field.name, field.status])).toEqual([
      ["app_id", "added"],
      ["device", "added"],
    ]);
  });

  it("reports dictionary, catalog, target and check changes", () => {
    const result = diff();
    expect(result.dictionaries.map((entry) => [entry.name, entry.status])).toEqual([
      ["legacy_values", "removed"],
      ["new_values", "added"],
      ["platforms", "modified"],
    ]);
    expect(result.dictionaries.find((entry) => entry.name === "platforms")).toEqual({
      name: "platforms",
      status: "modified",
      addedValues: ["android"],
      removedValues: ["ios"],
    });

    expect(result.catalog.map((entry) => [entry.name, entry.status])).toEqual([
      ["app_id", "modified"],
      ["new_field", "added"],
      ["old_field", "removed"],
    ]);
    expect(result.targets.map((entry) => [entry.target, entry.status])).toEqual([
      ["all", "modified"],
      ["ios", "removed"],
      ["web", "added"],
    ]);
    expect(result.checks.map((entry) => [entry.name, entry.status])).toEqual([
      ["nonempty", "modified"],
      ["pattern", "added"],
    ]);
    expect(result.comparable).toEqual({ catalog: true, targets: true, checks: true });
    expect(result.formatChanged).toBe(false);
  });

  it("summarizes counts deterministically", () => {
    expect(summarizePlanDiff(diff())).toEqual({
      events: { added: 1, removed: 1, modified: 1 },
      dictionaries: { added: 1, removed: 1, modified: 1 },
      catalog: { added: 1, removed: 1, modified: 1 },
      targets: { added: 1, removed: 1, modified: 1 },
      checks: { added: 1, removed: 0, modified: 1 },
    });
    expect(canonicalValue(diff())).toBe(canonicalValue(diff()));
  });

  it("does not compare unavailable sections for legacy models", () => {
    const legacy = loadLegacyModel();
    const changed = structuredClone(legacy) as PlanModel;
    changed.events = changed.events.slice(0, 1);
    if (Object.keys(changed.dictionaries).length > 0) {
      const first = Object.keys(changed.dictionaries)[0];
      if (first !== undefined) changed.dictionaries[first] = ["changed"];
    }
    const result = buildPlanDiff({
      base: legacy,
      head: changed,
      branch: "legacy-base",
      headCommit: "a".repeat(40),
      baseCommit: "b".repeat(40),
    });
    expect(result.baseLegacy).toBe(true);
    expect(result.headLegacy).toBe(true);
    expect(result.comparable).toEqual({ catalog: false, targets: false, checks: false });
    expect(result.catalog).toEqual([]);
    expect(result.targets).toEqual([]);
    expect(result.checks).toEqual([]);
    expect(result.events.some((event) => event.status === "removed")).toBe(true);
    expect(result.dictionaries.some((entry) => entry.status === "modified")).toBe(true);
  });

  it("marks a format change and compares only events/dictionaries", () => {
    const modern = loadModel();
    const result = buildPlanDiff({
      base: loadLegacyModel(),
      head: modern,
      branch: "legacy",
      headCommit: "a".repeat(40),
      baseCommit: "b".repeat(40),
    });
    expect(result.formatChanged).toBe(true);
    expect(result.baseLegacy).toBe(true);
    expect(result.headLegacy).toBe(false);
    expect(result.comparable).toEqual({ catalog: false, targets: false, checks: false });
    expect(result.events.length).toBeGreaterThan(0);
  });
});
