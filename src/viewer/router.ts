/**
 * Hash router. The site is a single static file, so every view is addressed by `#/...`:
 *
 *   #/                         overview
 *   #/diff                     compare diff (only with --compare)
 *   #/events[?q=&status=&target=&area=]
 *   #/events/<key>             event detail
 *   #/dictionaries[/<name>]
 *   #/targets[/<id>]
 *   #/catalog[/<field>]
 *   #/taxonomy[/<field>]
 *   #/checks[/<id>]
 *   #/problems
 */

import { tr } from "./i18n.js";

export type RouteName =
  | "overview"
  | "diff"
  | "events"
  | "event"
  | "dictionaries"
  | "dictionary"
  | "targets"
  | "target"
  | "catalog"
  | "catalog-field"
  | "taxonomy"
  | "taxonomy-field"
  | "checks"
  | "check"
  | "problems"
  | "not-found"
  | "ignore";

export interface Route {
  name: RouteName;
  /** Decoded entity id, when the route has one. */
  id?: string;
  /** Query string parameters (also used by the Events filters). */
  query: URLSearchParams;
  /** Original path for the not-found view. */
  path?: string;
}

export interface EventsQuery {
  q?: string;
  status?: string;
  target?: string;
  area?: string;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function splitPath(path: string): string[] {
  return path.split("/").filter((segment) => segment !== "");
}

/** Parses `window.location.hash` (or a hash without `#`). */
export function parseHash(hash: string): Route {
  let raw = hash;
  if (raw.startsWith("#")) raw = raw.slice(1);
  const queryIndex = raw.indexOf("?");
  const pathPart = queryIndex === -1 ? raw : raw.slice(0, queryIndex);
  const queryPart = queryIndex === -1 ? "" : raw.slice(queryIndex + 1);
  const query = new URLSearchParams(queryPart);

  if (pathPart === "" || pathPart === "/") return { name: "overview", query };
  // A plain fragment such as `#main` is a skip-link target, not a route.
  if (!pathPart.startsWith("/")) return { name: "ignore", query, path: pathPart };

  const segments = splitPath(pathPart).map(decode);
  const [first, ...rest] = segments;
  switch (first) {
    case undefined:
      return { name: "overview", query };
    case "diff":
      return { name: "diff", query };
    case "events":
      return rest.length === 0
        ? { name: "events", query }
        : { name: "event", id: rest.join("/"), query };
    case "dictionaries":
      return rest.length === 0
        ? { name: "dictionaries", query }
        : { name: "dictionary", id: rest.join("/"), query };
    case "targets":
      return rest.length === 0 ? { name: "targets", query } : { name: "target", id: rest.join("/"), query };
    case "catalog":
      return rest.length === 0
        ? { name: "catalog", query }
        : { name: "catalog-field", id: rest.join("/"), query };
    case "taxonomy":
      return rest.length === 0
        ? { name: "taxonomy", query }
        : { name: "taxonomy-field", id: rest.join("/"), query };
    case "checks":
      return rest.length === 0 ? { name: "checks", query } : { name: "check", id: rest.join("/"), query };
    case "problems":
      return { name: "problems", query };
    default:
      return { name: "not-found", query, path: pathPart };
  }
}

function encodeId(id: string): string {
  return encodeURIComponent(id);
}

function queryString(query: EventsQuery | undefined): string {
  if (query === undefined) return "";
  const params = new URLSearchParams();
  for (const key of ["q", "status", "target", "area"] as const) {
    const value = query[key];
    if (value !== undefined && value !== "") params.set(key, value);
  }
  const value = params.toString();
  return value === "" ? "" : `?${value}`;
}

export function hrefOverview(): string {
  return "#/";
}

export function hrefDiff(): string {
  return "#/diff";
}

export function hrefEvents(query?: EventsQuery): string {
  return `#/events${queryString(query)}`;
}

export function hrefEvent(key: string): string {
  return `#/events/${encodeId(key)}`;
}

export function hrefDictionaries(): string {
  return "#/dictionaries";
}

export function hrefDictionary(name: string): string {
  return `#/dictionaries/${encodeId(name)}`;
}

export function hrefTargets(): string {
  return "#/targets";
}

export function hrefTarget(id: string): string {
  return `#/targets/${encodeId(id)}`;
}

export function hrefCatalog(): string {
  return "#/catalog";
}

export function hrefCatalogField(name: string): string {
  return `#/catalog/${encodeId(name)}`;
}

export function hrefTaxonomy(): string {
  return "#/taxonomy";
}

export function hrefTaxonomyField(name: string): string {
  return `#/taxonomy/${encodeId(name)}`;
}

export function hrefChecks(): string {
  return "#/checks";
}

export function hrefCheck(id: string): string {
  return `#/checks/${encodeId(id)}`;
}

export function hrefProblems(): string {
  return "#/problems";
}

export interface NavItem {
  label: string;
  href: string;
  route: RouteName;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: hrefOverview(), route: "overview" },
  { label: "Events", href: hrefEvents(), route: "events" },
  { label: "Dictionaries", href: hrefDictionaries(), route: "dictionaries" },
  { label: "Targets", href: hrefTargets(), route: "targets" },
  { label: "Catalog", href: hrefCatalog(), route: "catalog" },
  { label: "Taxonomy", href: hrefTaxonomy(), route: "taxonomy" },
  { label: "Checks", href: hrefChecks(), route: "checks" },
  { label: "Problems", href: hrefProblems(), route: "problems" },
];

/** Which nav item is active for a route (entity views keep their section active). */
export function activeNav(route: Route): RouteName | null {
  switch (route.name) {
    case "overview":
      return "overview";
    case "diff":
      return "diff";
    case "events":
    case "event":
      return "events";
    case "dictionaries":
    case "dictionary":
      return "dictionaries";
    case "targets":
    case "target":
      return "targets";
    case "catalog":
    case "catalog-field":
      return "catalog";
    case "taxonomy":
    case "taxonomy-field":
      return "taxonomy";
    case "checks":
    case "check":
      return "checks";
    case "problems":
      return "problems";
    default:
      return null;
  }
}

export function routeTitle(route: Route): string {
  switch (route.name) {
    case "overview":
      return tr("Overview");
    case "diff":
      return tr("Diff");
    case "events":
      return tr("Events");
    case "event":
      return route.id === undefined ? tr("Event") : tr("Event {key}", { key: route.id });
    case "dictionaries":
      return tr("Dictionaries");
    case "dictionary":
      return route.id === undefined ? tr("Dictionary") : tr("Dictionary {name}", { name: route.id });
    case "targets":
      return tr("Targets");
    case "target":
      return route.id === undefined ? tr("Target") : tr("Target {id}", { id: route.id });
    case "catalog":
      return tr("Catalog");
    case "catalog-field":
      return route.id === undefined ? tr("Field") : tr("Field {name}", { name: route.id });
    case "taxonomy":
      return tr("Taxonomy");
    case "taxonomy-field":
      return route.id === undefined
        ? tr("Taxonomy field")
        : tr("Taxonomy field {name}", { name: route.id });
    case "checks":
      return tr("Checks");
    case "check":
      return route.id === undefined ? tr("Check") : tr("Check {id}", { id: route.id });
    case "problems":
      return tr("Problems");
    case "not-found":
      return tr("Not found");
    default:
      return "";
  }
}
