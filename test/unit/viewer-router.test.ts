import { describe, expect, it } from "vitest";
import {
  activeNav,
  hrefCatalogField,
  hrefCheck,
  hrefDictionaries,
  hrefDictionary,
  hrefEvent,
  hrefEvents,
  hrefProblems,
  hrefTarget,
  hrefTaxonomyField,
  parseHash,
  routeTitle,
} from "../../src/viewer/router.js";

describe("hash router", () => {
  it.each([
    ["", "overview", undefined],
    ["#/", "overview", undefined],
    ["#/events", "events", undefined],
    ["#/dictionaries", "dictionaries", undefined],
    ["#/dictionaries/data/application_id", "dictionary", "data/application_id"],
    ["#/targets", "targets", undefined],
    ["#/targets/web", "target", "web"],
    ["#/catalog", "catalog", undefined],
    ["#/catalog/user_id", "catalog-field", "user_id"],
    ["#/taxonomy", "taxonomy", undefined],
    ["#/taxonomy/area", "taxonomy-field", "area"],
    ["#/checks", "checks", undefined],
    ["#/checks/jira-key", "check", "jira-key"],
    ["#/problems", "problems", undefined],
  ])("parses %s", (hash, name, id) => {
    const route = parseHash(hash);
    expect(route.name).toBe(name);
    expect(route.id).toBe(id);
  });

  it("decodes entity ids and survives malformed escapes", () => {
    const event = parseHash("#/events/auth%3A%3Alogin%3A%3Aclick");
    expect(event.name).toBe("event");
    expect(event.id).toBe("auth::login::click");

    const malformed = parseHash("#/events/%E0%A4%A");
    expect(malformed.name).toBe("event");
    expect(malformed.id).toBe("%E0%A4%A");
  });

  it("preserves slashes in dictionary names and event keys", () => {
    expect(parseHash("#/dictionaries/data/application_id").id).toBe("data/application_id");
    expect(parseHash("#/events/a%2Fb").id).toBe("a/b");
    expect(parseHash("#/events/a/b").id).toBe("a/b");
  });

  it("parses filter queries", () => {
    const route = parseHash("#/events?q=login&status=active&target=ios&area=auth");
    expect(route.name).toBe("events");
    expect(route.query.get("q")).toBe("login");
    expect(route.query.get("status")).toBe("active");
    expect(route.query.get("target")).toBe("ios");
    expect(route.query.get("area")).toBe("auth");
  });

  it("ignores plain fragments such as the skip-link target", () => {
    expect(parseHash("#main").name).toBe("ignore");
    expect(parseHash("#app").name).toBe("ignore");
  });

  it("reports unknown routes", () => {
    const route = parseHash("#/nope");
    expect(route.name).toBe("not-found");
    expect(route.path).toBe("/nope");
  });

  it("builds encoded hrefs and round-trips them", () => {
    const key = "auth::login click";
    expect(parseHash(hrefEvent(key)).id).toBe(key);
    expect(parseHash(hrefDictionary("data/application_id")).id).toBe("data/application_id");
    expect(parseHash(hrefTarget("android")).id).toBe("android");
    expect(parseHash(hrefCatalogField("user_id")).id).toBe("user_id");
    expect(parseHash(hrefTaxonomyField("area")).id).toBe("area");
    expect(parseHash(hrefCheck("acme.no-pii")).id).toBe("acme.no-pii");
    expect(hrefEvents({ q: "a b", status: "active" })).toBe("#/events?q=a+b&status=active");
    expect(hrefEvents()).toBe("#/events");
    expect(hrefDictionaries()).toBe("#/dictionaries");
    expect(hrefProblems()).toBe("#/problems");
  });

  it("marks section nav active for entity routes", () => {
    expect(activeNav(parseHash("#/"))).toBe("overview");
    expect(activeNav(parseHash("#/events/auth%3A%3Ax"))).toBe("events");
    expect(activeNav(parseHash("#/dictionaries/data/x"))).toBe("dictionaries");
    expect(activeNav(parseHash("#/targets/web"))).toBe("targets");
    expect(activeNav(parseHash("#/catalog/user_id"))).toBe("catalog");
    expect(activeNav(parseHash("#/taxonomy/area"))).toBe("taxonomy");
    expect(activeNav(parseHash("#/checks/x"))).toBe("checks");
    expect(activeNav(parseHash("#/problems"))).toBe("problems");
    expect(activeNav(parseHash("#/nope"))).toBeNull();
  });

  it("has a title for every route", () => {
    expect(routeTitle(parseHash("#/events/auth%3A%3Ax"))).toContain("auth::x");
    expect(routeTitle(parseHash("#/nope"))).toBe("Not found");
    expect(routeTitle(parseHash("#/"))).toBe("Overview");
  });
});
