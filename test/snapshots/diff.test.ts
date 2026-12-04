import { describe, expect, it } from "vitest";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { buildPlanDiff } from "../../src/model/diff.js";
import { buildSiteData } from "../../src/model/site.js";
import { parseHash } from "../../src/viewer/router.js";
import { diffView } from "../../src/viewer/views/diff.js";
import { loadCompareDiagnostics, loadCompareModel } from "../helpers.js";

function fixture() {
  const base = parsePlanModel(loadCompareModel("base"));
  const head = parsePlanModel(loadCompareModel("head"));
  const diff = buildPlanDiff({
    base,
    head,
    branch: "base",
    headCommit: "1111111111111111111111111111111111111111",
    baseCommit: "2222222222222222222222222222222222222222",
  });
  const data = buildSiteData({
    model: head,
    diagnostics: loadCompareDiagnostics("head"),
    title: "Compare Fixture",
    generator: "opentrackplan-visualizer 0.3.0",
    compare: {
      branch: "base",
      headCommit: diff.headCommit,
      baseCommit: diff.baseCommit,
      baseline: base,
      baselineDiagnostics: loadCompareDiagnostics("base"),
      diff,
    },
  });
  return { diff, data };
}

describe("compare snapshots", () => {
  it("keeps the structural diff deterministic", () => {
    expect(fixture().diff).toMatchSnapshot();
  });

  it("renders the Diff view", () => {
    const { data } = fixture();
    expect(diffView(data, parseHash("#/diff")).toString()).toMatchSnapshot();
  });
});
