import { describe, expect, it } from "vitest";
import { buildSiteData, type SiteData } from "../../src/model/site.js";
import { loadDiagnostics, loadLegacyModel, loadModel } from "../helpers.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { renderSite } from "../../src/render/index.js";
import { parseHash } from "../../src/viewer/router.js";
import { overviewView } from "../../src/viewer/views/overview.js";
import { eventDetailView } from "../../src/viewer/views/event-detail.js";
import { eventsView } from "../../src/viewer/views/events.js";
import { problemsView } from "../../src/viewer/views/problems.js";

const viewerScript = "/* viewer bundle (snapshot stub) */";

function loadedData(): SiteData {
  return buildSiteData({
    model: loadModel(),
    diagnostics: loadDiagnostics(),
    title: "Coverage Fixture (Valid)",
    generator: "opentrackplan-visualizer 0.3.2",
  });
}

function legacyData(): SiteData {
  return buildSiteData({
    model: parsePlanModel(loadLegacyModel()),
    diagnostics: null,
    title: "Legacy Coverage Fixture",
    generator: "opentrackplan-visualizer 0.3.2",
  });
}

function notLoadedData(): SiteData {
  return buildSiteData({
    model: null,
    diagnostics: loadDiagnostics(),
    title: "Coverage Fixture (Valid)",
    generator: "opentrackplan-visualizer 0.3.2",
    errors: [
      {
        title: "opentp generate json failed",
        message: "opentp generate json exited with code 1",
        stderr: "Invalid YAML at line 5, column 1",
      },
    ],
  });
}

describe("snapshots", () => {
  it("renders the full loaded index.html", () => {
    const html = renderSite({ data: loadedData(), viewerScript });
    expect(html).toMatchSnapshot();
  });

  it("renders the full legacy 2026-01 index.html", () => {
    expect(renderSite({ data: legacyData(), viewerScript })).toMatchSnapshot();
  });

  it("renders a legacy event detail from raw payload", () => {
    const data = legacyData();
    const key = "auth::ignored_application_id_dict::view::legacy_app::p2::internal-false";
    expect(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(key)}`)).toString()).toMatchSnapshot();
  });

  it("renders the legacy overview", () => {
    expect(overviewView(legacyData()).toString()).toMatchSnapshot();
  });

  it("renders the full not-loaded index.html", () => {
    const html = renderSite({ data: notLoadedData(), viewerScript });
    expect(html).toMatchSnapshot();
  });

  it("renders the overview view", () => {
    expect(overviewView(loadedData()).toString()).toMatchSnapshot();
  });

  it("renders an event detail with versions", () => {
    const data = loadedData();
    const key = "onboarding::onboarding_step_complete::complete::onboarding_step::p1::internal-true";
    expect(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(key)}`)).toString()).toMatchSnapshot();
  });

  it("renders the events list with a filter", () => {
    const data = loadedData();
    expect(eventsView(data, parseHash("#/events?status=active")).toString()).toMatchSnapshot();
  });

  it("renders the Problems view", () => {
    expect(problemsView(loadedData(), parseHash("#/problems")).toString()).toMatchSnapshot();
  });
});
