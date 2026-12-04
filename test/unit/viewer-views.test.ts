import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PlanModel } from "../../src/model/contract.js";
import { buildSiteData, type SiteData, type SiteDataLoaded, type SiteDataNotLoaded } from "../../src/model/site.js";
import { loadDiagnostics, loadLegacyModel, loadModel } from "../helpers.js";
import { parsePlanModel } from "../../src/model/parse-model.js";
import { parseHash } from "../../src/viewer/router.js";
import { setLocale } from "../../src/viewer/i18n.js";
import { overviewView } from "../../src/viewer/views/overview.js";
import { eventsView } from "../../src/viewer/views/events.js";
import { eventDetailView } from "../../src/viewer/views/event-detail.js";
import { dictionariesView, dictionaryDetailView } from "../../src/viewer/views/dictionaries.js";
import { targetsView, targetDetailView } from "../../src/viewer/views/targets.js";
import { catalogView, catalogFieldView } from "../../src/viewer/views/catalog.js";
import { taxonomyView, taxonomyFieldView } from "../../src/viewer/views/taxonomy.js";
import { checksView, checkDetailView } from "../../src/viewer/views/checks.js";
import { problemsView } from "../../src/viewer/views/problems.js";
import { notLoadedView } from "../../src/viewer/views/not-loaded.js";
import { notFoundView } from "../../src/viewer/views/not-found.js";

const diagnostics = loadDiagnostics();

function legacyLoaded(): SiteDataLoaded {
  const data = buildSiteData({
    model: parsePlanModel(loadLegacyModel()),
    diagnostics: null,
    title: "Legacy site",
    generator: "opentrackplan-visualizer test",
  });
  if (data.kind !== "loaded") throw new Error("expected loaded data");
  if (!data.legacy) throw new Error("expected legacy data");
  return data;
}

function loaded(model: PlanModel = loadModel()): SiteDataLoaded {
  const data = buildSiteData({
    model,
    diagnostics,
    title: "Fixture site",
    generator: "opentrackplan-visualizer test",
  });
  if (data.kind !== "loaded") throw new Error("expected loaded data");
  return data;
}

function notLoaded(): SiteDataNotLoaded {
  const data = buildSiteData({
    model: null,
    diagnostics,
    title: "Fixture site",
    generator: "opentrackplan-visualizer test",
    errors: [{ title: "opentrack generate json failed", message: "refused", stderr: "Invalid YAML at line 1" }],
  });
  if (data.kind !== "not-loaded") throw new Error("expected not-loaded data");
  return data;
}

function render(node: { toString(): string }): string {
  return node.toString();
}

const deprecatedKey = "auth::legacy_app_view::view::legacy_app::p2::internal-false";
const buttonKey = "auth::login_button_click::click::login_button::p2::internal-false";
const taxonomyKey = "onboarding::onboarding_step_complete::complete::onboarding_step::p1::internal-true";

describe("viewer views", () => {
  it("renders the overview with counts and source notes", () => {
    const html = render(overviewView(loaded()));
    expect(html).toContain("Coverage Fixture (Valid)");
    expect(html).toContain("Validation errors");
    expect(html).toContain("Lifecycle");
    expect(html).toContain("Data source and display limits");
    expect(html).toContain("What the 2026-09 export does not contain");
  });

  it("renders and filters the events list", () => {
    const data = loaded();
    const all = render(eventsView(data, parseHash("#/events")));
    expect(all).toContain("events-filter");
    expect(all).toContain(deprecatedKey);
    expect(all).toContain("deprecated");

    const filtered = render(eventsView(data, parseHash("#/events?status=draft")));
    expect(filtered).toContain("auth::login_experiment::experiment::login::p3::internal-false");
    expect(filtered).not.toContain(deprecatedKey);
    expect(filtered).toContain("1 event of 4");

    const searched = render(eventsView(data, parseHash("#/events?q=onboarding")));
    expect(searched).toContain(taxonomyKey);
    expect(searched).not.toContain(buttonKey);

    const auth = render(eventsView(data, parseHash("#/events?area=auth")));
    expect(auth).toContain(buttonKey);
    expect(auth).not.toContain(taxonomyKey);

    const empty = render(eventsView(data, parseHash("#/events?q=zzzz")));
    expect(empty).toContain("No events match these filters.");
  });

  it("renders event detail with both payload layers, versions and problems", () => {
    const data = loaded();
    const versioned = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(taxonomyKey)}`)));
    expect(versioned).toContain("Payload (as written)");
    expect(versioned).toContain("Effective payload");
    expect(versioned).toContain("Version <code>1.0.0</code>");
    expect(versioned).toContain("deprecated");
    expect(versioned).toContain("Aliases:");

    const button = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(buttonKey)}`)));
    expect(button).toContain("PII — kind: user_id");
    expect(button).toContain("acme.no-pii");
    // `generate json` 0.10 does not export the event path, so this diagnostic cannot be
    // attached to the event. It is still shown in Problems.
    expect(button).not.toContain("Problems (");

    const deprecated = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(deprecatedKey)}`)));
    expect(deprecated).toContain("Deprecated at");
    expect(deprecated).toContain("Replaced by");
    expect(deprecated).not.toContain("Key mismatch");
  });

  it("renders the dictionaries list and a dictionary detail", () => {
    const data = loaded();
    const list = render(dictionariesView(data, parseHash("#/dictionaries")));
    expect(list).toContain("data/application_id");
    expect(list).toContain("Dictionaries");

    const detail = render(dictionaryDetailView(data, parseHash(`#/dictionaries/${encodeURIComponent("data/application_id")}`)));
    expect(detail).toContain("web-app");
    expect(detail).toContain("Used by fields");
    expect(detail).toContain("Used by events");
    expect(detail).toContain(buttonKey);
  });

  it("renders targets and their common fields", () => {
    const data = loaded();
    const list = render(targetsView(data, parseHash("#/targets")));
    expect(list).toContain("all");
    expect(list).toContain("web");
    expect(list).toContain("ios");
    expect(list).toContain("android");

    const all = render(targetDetailView(data, parseHash("#/targets/all")));
    expect(all).toContain("Common fields for every target");
    expect(all).toContain("application_id");

    const ios = render(targetDetailView(data, parseHash("#/targets/ios")));
    expect(ios).toContain("device_model");
    expect(ios).toContain("Events covering this target");
  });

  it("renders the catalog and a field detail with reverse links", () => {
    const data = loaded();
    const list = render(catalogView(data, parseHash("#/catalog")));
    expect(list).toContain("user_id");
    expect(list).toContain("dimension_1");

    const detail = render(catalogFieldView(data, parseHash("#/catalog/user_id")));
    expect(detail).toContain("Catalog definition");
    expect(detail).toContain("Used by events");
    expect(detail).toContain(buttonKey);
    expect(detail).toContain("Show definition JSON");
  });

  it("renders observed taxonomy values", () => {
    const data = loaded();
    const list = render(taxonomyView(data, parseHash("#/taxonomy")));
    expect(list).toContain("area");
    expect(list).toContain("observed values");
    expect(list).toContain("not the taxonomy field definitions");

    const detail = render(taxonomyFieldView(data, parseHash("#/taxonomy/area")));
    expect(detail).toContain("auth");
    expect(detail).toContain("onboarding");
    expect(detail).toContain(taxonomyKey);
  });

  it("renders checks, including referenced-only ids and their usage", () => {
    const data = loaded();
    const list = render(checksView(data, parseHash("#/checks")));
    expect(list).toContain("jira-key");
    expect(list).toContain("acme.no-pii");
    expect(list).toContain("referenced only");

    const defined = render(checkDetailView(data, parseHash("#/checks/jira-key")));
    expect(defined).toContain("portable check");
    expect(defined).toContain("pattern");

    const referenced = render(checkDetailView(data, parseHash("#/checks/acme.no-pii")));
    expect(referenced).toContain("not defined in spec.checks");
    expect(referenced).toContain("user_id");
    expect(referenced).toContain(buttonKey);
  });

  it("renders Problems with errors, warnings and file labels", () => {
    const data = loaded();
    const html = render(problemsView(data, parseHash("#/problems")));
    expect(html).toContain("Key mismatch");
    expect(html).toContain("Unknown check");
    expect(html).toContain("Error");
    expect(html).toContain("Warning");
    expect(html).toContain("auth/2/false/ignored_application_id_dict.yaml");
    expect(html).toContain("Unmapped problems");
  });

  it("renders the not-loaded state with stderr and diagnostics", () => {
    const html = render(notLoadedView(notLoaded()));
    expect(html).toContain("Plan not loaded");
    expect(html).toContain("Invalid YAML at line 1");
    expect(html).toContain("Key mismatch");
    expect(html).toContain("Show stderr");
  });

  it("shows aliases, ignore entries and mapped problems when a future export provides them", () => {
    const model = structuredClone(loadModel());
    const button = model.events.find((event) => event.key === buttonKey);
    if (button === undefined) throw new Error("fixture event missing");
    button.path = "auth/2/false/login_button_click.yaml";
    button.aliases = [{ key: "auth::login_click::old", deprecated: { reason: "renamed" } }];
    button.ignore = [{ path: "payload.device_model", reason: "legacy" }];
    const data = loaded(model);
    const html = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(buttonKey)}`)));
    expect(html).toContain("Aliases");
    expect(html).toContain("auth::login_click::old");
    expect(html).toContain("Ignore entries");
    expect(html).toContain("legacy");
    expect(html).toContain("Problems (1)");
    expect(html).toContain("Unknown check");
  });

  it("renders the legacy 2026-01 overview with reduced-data notes", () => {
    const html = render(overviewView(legacyLoaded()));
    expect(html).toContain("format 2026-01");
    expect(html).toContain("reduced legacy export");
    expect(html).toContain("not in the 2026-01 export");
    expect(html).toContain("not in the 2026-01 report");
  });

  it("renders legacy events and event detail from raw payload as written", () => {
    const data = legacyLoaded();
    const list = render(eventsView(data, parseHash("#/events")));
    expect(list).toContain("Payload keys");
    expect(list).toContain("Payload keys are shown as written");
    expect(list).not.toContain('name="target"');

    const key = "auth::ignored_application_id_dict::view::legacy_app::p2::internal-false";
    const detail = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(key)}`)));
    expect(detail).toContain("legacy export 2026-01");
    expect(detail).toContain("Payload (as written)");
    expect(detail).toContain("Fields are shown exactly as written");
    expect(detail).toContain("Version <code>1.0.0</code>");
    expect(detail).toContain("Effective payload");
    expect(detail).toContain("This export has no effectivePayload");

    const buttonKey = "auth::login_button_click::click::login_button::p2::internal-false";
    const button = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(buttonKey)}`)));
    expect(button).toContain("user_id");
    expect(button).toContain("PII — kind: user_id");
    expect(button).toContain("starts-with");
  });

  it("renders the reduced legacy catalog, targets, checks and problems views", () => {
    const data = legacyLoaded();
    expect(render(catalogView(data, parseHash("#/catalog")))).toContain(
      "not part of the opentp 0.7.4–0.9.x export",
    );
    expect(render(targetsView(data, parseHash("#/targets")))).toContain(
      "Targets and selector groups are not part",
    );
    const checks = render(checksView(data, parseHash("#/checks")));
    expect(checks).toContain("starts-with");
    expect(checks).toContain("referenced only");
    expect(checks).toContain("x-opentp.checks");
    const checkDetail = render(checkDetailView(data, parseHash("#/checks/starts-with")));
    expect(checkDetail).toContain("not defined in spec.checks");
    expect(checkDetail).toContain("user_id");
    const problems = render(problemsView(data, parseHash("#/problems")));
    expect(problems).toContain("contains errors only");
    const dictionaries = render(dictionariesView(data, parseHash("#/dictionaries")));
    expect(dictionaries).toContain("raw event payload fields");
    const taxonomy = render(taxonomyView(data, parseHash("#/taxonomy")));
    expect(taxonomy).toContain("legacy 2026-01 export");
  });

  it("renders a not-found page", () => {
    expect(render(notFoundView(parseHash("#/nope")))).toContain("View not found");
  });

  it("renders an empty plan without throwing", () => {
    const model = loadModel();
    const empty = {
      ...model,
      catalog: {},
      targets: {},
      checks: {},
      events: [],
      dictionaries: {},
    };
    const data = loaded(empty);
    expect(render(overviewView(data))).toContain("0");
    expect(render(eventsView(data, parseHash("#/events")))).toContain("No events match these filters.");
    expect(render(taxonomyView(data, parseHash("#/taxonomy")))).toContain("No taxonomy values");
  });

  describe("Russian UI", () => {
    beforeEach(() => setLocale("ru"));
    afterEach(() => setLocale("en"));

    it("renders the overview, events and event detail in Russian", () => {
      const data = loaded();
      const overview = render(overviewView(data));
      expect(overview).toContain("События");
      expect(overview).toContain("Ошибки валидации");
      expect(overview).toContain("Источник данных и ограничения отображения");
      expect(overview).toContain("версия плана 1.0.0");
      expect(overview).not.toContain("Validation errors");

      const events = render(eventsView(data, parseHash("#/events")));
      expect(events).toContain("Поиск");
      expect(events).toContain("Применить");
      expect(events).toContain("Сбросить");
      expect(events).toContain("4 события из 4");
      expect(events).toContain("Ключ");

      const detail = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(taxonomyKey)}`)));
      expect(detail).toContain("Детали события");
      expect(detail).toContain("Таксономия");
      expect(detail).toContain("Payload (как записано)");
      expect(detail).toContain("Эффективный payload");
      expect(detail).toContain("Версия");
      expect(detail).toContain("1.0.0");
    });

    it("renders the remaining views in Russian", () => {
      const data = loaded();
      expect(render(dictionariesView(data, parseHash("#/dictionaries")))).toContain("Словари");
      expect(
        render(dictionaryDetailView(data, parseHash("#/dictionaries/data%2Fapplication_id"))),
      ).toContain("Используется полями");
      expect(render(targetsView(data, parseHash("#/targets")))).toContain("Таргеты");
      expect(render(catalogView(data, parseHash("#/catalog")))).toContain("Поля каталога");
      expect(render(taxonomyView(data, parseHash("#/taxonomy")))).toContain("Наблюдаемые поля таксономии");
      expect(render(checksView(data, parseHash("#/checks")))).toContain("Определена");
      expect(render(problemsView(data, parseHash("#/problems")))).toContain("Предупреждения");
      expect(render(notFoundView(parseHash("#/nope")))).toContain("Представление не найдено");
      expect(render(notLoadedView(notLoaded()))).toContain("План не загружен");
      expect(render(notLoadedView(notLoaded()))).toContain("Показать stderr подпроцесса");
    });

    it("localizes the legacy event detail", () => {
      const html = render(
        eventDetailView(
          legacyLoaded(),
          parseHash("#/events/auth%3A%3Aignored_application_id_dict%3A%3Aview%3A%3Alegacy_app%3A%3Ap2%3A%3Ainternal-false"),
        ),
      );
      expect(html).toContain("legacy-экспорт 2026-01");
      expect(html).toContain("Payload (как записано)");
      expect(html).toContain("В этом экспорте нет effectivePayload");
    });
  });

  it("escapes hostile plan data instead of injecting markup", () => {
    const model = structuredClone(loadModel());
    const hostile = '<script>alert("x")</script><img src=x onerror=alert(1)>';
    model.info.title = hostile;
    const event = model.events[0];
    if (event === undefined) throw new Error("fixture has no events");
    event.key = hostile;
    event.taxonomy["area"] = hostile;

    const data = loaded(model);
    const overview = render(overviewView(data));
    expect(overview).not.toContain("<script>alert");
    expect(overview).toContain("&lt;script&gt;");

    const detail = render(eventDetailView(data, parseHash(`#/events/${encodeURIComponent(hostile)}`)));
    expect(detail).not.toContain("<script>alert");
    expect(detail).not.toContain("<img src=x");
    expect(detail).toContain("&lt;script&gt;");
  });
});
