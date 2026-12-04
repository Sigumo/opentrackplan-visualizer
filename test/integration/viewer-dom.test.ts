import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";
import { buildSiteData, type SiteData } from "../../src/model/site.js";
import {
  loadCompareDiagnostics,
  loadCompareModel,
  loadDiagnostics,
  loadLegacyModel,
  loadModel,
} from "../helpers.js";
import { buildPlanDiff } from "../../src/model/diff.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { renderSite } from "../../src/render/index.js";
import { loadViewerScript } from "../../src/render/load-viewer.js";

/**
 * Executes the real viewer bundle against the real generated HTML in a DOM implementation.
 * This covers the boot path, hash router, view dispatch, active navigation and filters — things a
 * string-only test cannot prove.
 */
function loadedData(): SiteData {
  return buildSiteData({
    model: loadModel(),
    diagnostics: loadDiagnostics(),
    title: "Coverage Fixture (Valid)",
    generator: "opentrackplan-visualizer test",
  });
}

function legacyData(): SiteData {
  return buildSiteData({
    model: parsePlanModel(loadLegacyModel()),
    diagnostics: null,
    title: "Legacy Coverage Fixture",
    generator: "opentrackplan-visualizer test",
  });
}

function compareData(): SiteData {
  const base = parsePlanModel(loadCompareModel("base"));
  const head = parsePlanModel(loadCompareModel("head"));
  const headDiagnostics = loadCompareDiagnostics("head");
  return buildSiteData({
    model: head,
    diagnostics: headDiagnostics,
    title: "Compare Fixture",
    generator: "opentrackplan-visualizer test",
    compare: {
      branch: "base",
      headCommit: "a".repeat(40),
      baseCommit: "b".repeat(40),
      baseline: base,
      baselineDiagnostics: loadCompareDiagnostics("base"),
      diff: buildPlanDiff({
        base,
        head,
        branch: "base",
        headCommit: "a".repeat(40),
        baseCommit: "b".repeat(40),
      }),
    },
  });
}

function notLoadedData(): SiteData {
  return buildSiteData({
    model: null,
    diagnostics: loadDiagnostics(),
    title: "Coverage Fixture (Valid)",
    generator: "opentrackplan-visualizer test",
    errors: [
      {
        title: "opentp generate json failed",
        message: "opentp generate json exited with code 1",
        stderr: "Invalid YAML at line 5, column 1",
      },
    ],
  });
}

function open(html: string): Window {
  const window = new Window({ url: "file:///site/index.html" });
  window.document.write(html);
  const viewer = [...window.document.querySelectorAll("script")].find(
    (script) => script.type !== "application/json",
  );
  if (viewer === undefined) throw new Error("viewer script not found");
  (window as unknown as { eval(code: string): void }).eval(viewer.textContent ?? "");
  return window;
}

function navigate(window: Window, hash: string): void {
  window.location.hash = hash;
  window.dispatchEvent(new window.Event("hashchange"));
}

function h1(window: Window): string | null {
  return window.document.querySelector("h1")?.textContent ?? null;
}

function activeNav(window: Window): string | null {
  return window.document.querySelector("nav a[aria-current='page']")?.textContent ?? null;
}

const viewerScript = loadViewerScript();

describe("viewer in a DOM", () => {
  it("boots on the overview and renders navigation", () => {
    const window = open(renderSite({ data: loadedData(), viewerScript }));
    expect(h1(window)).toBe("Coverage Fixture (Valid)");
    expect(window.document.title).toBe("Overview · Coverage Fixture (Valid)");
    expect(window.document.querySelectorAll("nav a")).toHaveLength(8);
    expect(activeNav(window)).toBe("Overview");
    expect(window.document.querySelector("#main")?.textContent).toContain("Validation errors");
  });

  it("navigates to every view via the hash router", () => {
    const window = open(renderSite({ data: loadedData(), viewerScript }));

    navigate(window, "#/events");
    expect(h1(window)).toBe("Events");
    expect(activeNav(window)).toBe("Events");
    expect(window.document.querySelectorAll("tbody tr")).toHaveLength(4);

    navigate(window, "#/events/auth%3A%3Alogin_button_click%3A%3Aclick%3A%3Alogin_button%3A%3Ap2%3A%3Ainternal-false");
    expect(h1(window)).toContain("login_button_click");
    expect(window.document.querySelector("#main")?.textContent).toContain("Effective payload");
    expect(activeNav(window)).toBe("Events");

    navigate(window, "#/dictionaries/data%2Fapplication_id");
    expect(h1(window)).toBe("data/application_id");
    expect(window.document.querySelector("#main")?.textContent).toContain("web-app");

    navigate(window, "#/targets/all");
    expect(h1(window)).toBe("all");
    expect(window.document.querySelector("#main")?.textContent).toContain("application_id");

    navigate(window, "#/catalog/user_id");
    expect(h1(window)).toBe("user_id");
    expect(window.document.querySelector("#main")?.textContent).toContain("Used by events");

    navigate(window, "#/taxonomy/area");
    expect(h1(window)).toBe("area");
    expect(window.document.querySelector("#main")?.textContent).toContain("onboarding");

    navigate(window, "#/checks/acme.no-pii");
    expect(h1(window)).toBe("acme.no-pii");
    expect(window.document.querySelector("#main")?.textContent).toContain("not defined in spec.checks");

    navigate(window, "#/problems");
    expect(h1(window)).toBe("Problems");
    expect(window.document.querySelectorAll(".problem-group")).toHaveLength(2);
    expect(activeNav(window)).toBe("Problems");

    navigate(window, "#/nope");
    expect(h1(window)).toBe("View not found");
  });

  it("applies the events search filter from the form", () => {
    const window = open(renderSite({ data: loadedData(), viewerScript }));
    navigate(window, "#/events");
    const form = window.document.querySelector("#events-filter");
    if (form === null) throw new Error("filter form not found");
    const input = window.document.querySelector("input[name='q']");
    if (input === null) throw new Error("search input not found");
    (input as unknown as { value: string }).value = "onboarding";
    form.dispatchEvent(new window.Event("submit", { cancelable: true, bubbles: true }));
    expect(window.location.hash).toBe("#/events?q=onboarding");
    window.dispatchEvent(new window.Event("hashchange"));
    expect(window.document.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(window.document.querySelector("[aria-live='polite']")?.textContent).toBe("1 event of 4");
  });

  it("boots and navigates the legacy 2026-01 site", () => {
    const window = open(renderSite({ data: legacyData(), viewerScript }));
    expect(h1(window)).toBe("Coverage Fixture (Valid)");
    expect(window.document.querySelector("#main")?.textContent).toContain("reduced legacy export");
    navigate(window, "#/events");
    expect(window.document.querySelector("#main")?.textContent).toContain("Payload keys");
    navigate(window, "#/events/auth%3A%3Aignored_application_id_dict%3A%3Aview%3A%3Alegacy_app%3A%3Ap2%3A%3Ainternal-false");
    expect(window.document.querySelector("#main")?.textContent).toContain("Payload (as written)");
    expect(window.document.querySelector("#main")?.textContent).toContain("This export has no effectivePayload");
    navigate(window, "#/catalog");
    expect(window.document.querySelector("#main")?.textContent).toContain("not part of the opentp 0.7.4");
    navigate(window, "#/targets");
    expect(window.document.querySelector("#main")?.textContent).toContain("Targets and selector groups are not part");
  });

  it("opens the compare diff by default and exposes diff annotations", () => {
    const window = open(renderSite({ data: compareData(), viewerScript }));
    expect(window.location.hash).toBe("#/diff");
    expect(h1(window)).toBe("Diff");
    expect(activeNav(window)).toBe("Diff");
    expect(window.document.querySelectorAll("nav a")).toHaveLength(9);
    expect(window.document.querySelector("#main")?.textContent).toContain("Event changes");
    expect(window.document.querySelector("#main")?.textContent).toContain("added");
    expect(window.document.querySelector("#main")?.textContent).toContain("removed");

    navigate(window, "#/events");
    expect(h1(window)).toBe("Events");
    expect(window.document.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(window.document.querySelector("#main")?.textContent).toContain("Diff");
    expect(window.document.querySelectorAll(".badge--ok").length).toBeGreaterThan(0);

    navigate(
      window,
      "#/events/checkout%3A%3Apurchase%3A%3Acomplete%3A%3Apurchase%3A%3Ap1%3A%3Ainternal-false",
    );
    expect(window.document.querySelector("#main")?.textContent).toContain("Changes in this branch");
    expect(window.document.querySelector("#main")?.textContent).toContain("Taxonomy changes");
    expect(window.document.querySelectorAll(".diff-marker--added").length).toBeGreaterThan(0);
    expect(window.document.querySelectorAll(".diff-marker--removed").length).toBeGreaterThan(0);

    navigate(window, "#/problems");
    expect(window.document.querySelector("#main")?.textContent).toContain("Current branch");
    expect(window.document.querySelector("#main")?.textContent).toContain("Baseline branch (base)");
    expect(window.document.querySelectorAll(".problem-row--new")).toHaveLength(2);

    navigate(window, "#/diff");
    expect(h1(window)).toBe("Diff");

    const locale = window.document.querySelector("#locale-select");
    if (locale === null) throw new Error("locale selector not found");
    (locale as unknown as { value: string }).value = "ru";
    locale.dispatchEvent(new window.Event("change", { bubbles: true }));
    expect(h1(window)).toBe("Изменения");
    expect(window.document.querySelector("nav a[data-nav='diff']")?.textContent).toBe("Изменения");
    expect(window.document.querySelector("#main")?.textContent).toContain("Изменения событий");
  });

  it("switches between English and Russian and persists the choice", () => {
    const window = open(renderSite({ data: loadedData(), viewerScript }));
    expect(window.document.documentElement.lang).toBe("en");

    const englishSelect = window.document.querySelector("#locale-select");
    if (englishSelect === null) throw new Error("locale selector not found");
    (englishSelect as unknown as { value: string }).value = "ru";
    englishSelect.dispatchEvent(new window.Event("change", { bubbles: true }));

    expect(window.document.documentElement.lang).toBe("ru");
    expect(window.document.querySelector("nav a[data-nav='overview']")?.textContent).toBe("Обзор");
    expect(window.document.querySelector("nav a[data-nav='events']")?.textContent).toBe("События");
    expect(window.document.querySelector("#main")?.textContent).toContain("Ошибки валидации");
    expect(window.localStorage.getItem("opentrackplan-visualizer.locale")).toBe("ru");

    const russianSelect = window.document.querySelector("#locale-select");
    if (russianSelect === null) throw new Error("locale selector not found after switch");
    (russianSelect as unknown as { value: string }).value = "en";
    russianSelect.dispatchEvent(new window.Event("change", { bubbles: true }));

    expect(window.document.documentElement.lang).toBe("en");
    expect(window.document.querySelector("nav a[data-nav='overview']")?.textContent).toBe("Overview");
    expect(window.document.querySelector("#main")?.textContent).toContain("Validation errors");
    expect(window.localStorage.getItem("opentrackplan-visualizer.locale")).toBe("en");
  });

  it("renders the not-loaded state and still exposes Problems", () => {
    const window = open(renderSite({ data: notLoadedData(), viewerScript }));
    expect(h1(window)).toBe("Plan not loaded");
    expect(window.document.querySelector("#main")?.textContent).toContain("Invalid YAML at line 5");
    navigate(window, "#/problems");
    expect(h1(window)).toBe("Problems");
    expect(window.document.querySelector("#main")?.textContent).toContain("Key mismatch");
    navigate(window, "#/events");
    expect(h1(window)).toBe("Plan not loaded");
  });

  it("does not request anything over the network", async () => {
    // The CSP forbids connections; this is a guard against accidental external references.
    const html = renderSite({ data: loadedData(), viewerScript });
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toMatch(/(?:src|href)=["']https?:/);
    expect(html).not.toContain("fetch(");
    expect(html).not.toContain("XMLHttpRequest");
  });
});
