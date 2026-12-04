import type { PlanEvent } from "../../model/contract.js";
import type { SiteData, SiteDataLoaded } from "../../model/site.js";
import { diffBadge, lifecycleBadge } from "../components/badges.js";
import {
  eventProblemCount,
  eventTargets,
  fieldNamesOfEvent,
  isLoaded,
} from "../lookup.js";
import { compareStrings, formatValue, plural } from "../format.js";
import { dataTable, emptyState, h, link, pageHeader, text, type HtmlChild } from "../html.js";
import { hrefEvent, hrefEvents, type EventsQuery, type Route } from "../router.js";
import { hasOwn } from "../../model/objects.js";
import { tr } from "../i18n.js";
import { eventDiff } from "../compare.js";
import { rawPayloadLabels } from "../../model/raw-payload.js";
import { notLoadedView } from "./not-loaded.js";

export function readEventsQuery(route: Route): EventsQuery {
  const query: EventsQuery = {};
  const q = route.query.get("q");
  const status = route.query.get("status");
  const target = route.query.get("target");
  const area = route.query.get("area");
  if (q !== null && q !== "") query.q = q;
  if (status !== null && status !== "") query.status = status;
  if (target !== null && target !== "") query.target = target;
  if (area !== null && area !== "") query.area = area;
  return query;
}

function searchText(event: PlanEvent): string {
  const parts: string[] = [event.key];
  if (event.lifecycle?.status !== undefined) parts.push(event.lifecycle.status);
  for (const value of Object.values(event.taxonomy)) parts.push(formatValue(value));
  parts.push(...Object.keys(event.effectivePayload));
  parts.push(...fieldNamesOfEvent(event));
  return parts.join("\n").toLowerCase();
}

export function filterEvents(data: SiteDataLoaded, query: EventsQuery): PlanEvent[] {
  const needle = query.q?.trim().toLowerCase() ?? "";
  return data.model.events.filter((event) => {
    if (needle !== "" && !searchText(event).includes(needle)) return false;
    if (query.status !== undefined) {
      const status = event.lifecycle?.status ?? "unspecified";
      if (status !== query.status) return false;
    }
    if (query.target !== undefined && !hasOwn(event.effectivePayload, query.target)) return false;
    if (query.area !== undefined && formatValue(event.taxonomy["area"]) !== query.area) return false;
    return true;
  });
}

function areaOptions(data: SiteDataLoaded): string[] {
  const field = data.taxonomy.find((entry) => entry.name === "area");
  if (field === undefined) return [];
  return field.values.map((value) => value.display).sort(compareStrings);
}

function option(value: string, label: string, selected: boolean): HtmlChild {
  return h("option", { value, selected }, text(label));
}

function select(name: string, label: string, options: Array<[string, string]>, current: string | undefined): HtmlChild {
  return h(
    "label",
    { class: "field" },
    h("span", null, text(label)),
    h(
      "select",
      { name },
      option("", tr("All"), current === undefined || current === ""),
      options.map(([value, optionLabel]) => option(value, optionLabel, current === value)),
    ),
  );
}

function eventRow(data: SiteDataLoaded, event: PlanEvent): HtmlChild[] {
  const problems = eventProblemCount(data, event);
  const change = data.compare === undefined ? undefined : eventDiff(data, event.key);
  return [
    link(hrefEvent(event.key), h("code", null, text(event.key))),
    lifecycleBadge(event.lifecycle?.status),
    text(formatValue(event.taxonomy["area"])),
    data.legacy
      ? text(rawPayloadLabels(event.payload).map((label) => (label === "Implicit payload (all targets)" ? tr(label) : label)).join(", "))
      : text(eventTargets(event).join(", ")),
    problems === 0
      ? h("span", { class: "muted" }, text("—"))
      : h("span", { class: "badge badge--warning" }, text(plural(problems, "problem"))),
    data.compare === undefined ? null : change === undefined ? text("—") : diffBadge(change.status),
  ];
}

function results(data: SiteDataLoaded, query: EventsQuery): HtmlChild {
  const events = filterEvents(data, query);
  if (events.length === 0) {
    return emptyState(tr("No events match these filters."), link(hrefEvents(), text(tr("Clear filters"))));
  }
  return h(
    "div",
    null,
    h(
      "p",
      { class: "muted", "aria-live": "polite" },
      text(tr("{events} of {total}", { events: plural(events.length, "event"), total: data.model.events.length })),
    ),
    dataTable({
      caption: tr("Events"),
      headers: [
        tr("Key"),
        tr("Lifecycle"),
        tr("Area"),
        data.legacy ? tr("Payload keys") : tr("Targets"),
        tr("Problems"),
        ...(data.compare === undefined ? [] : [tr("Diff")]),
      ],
      rows: events.map((event) => eventRow(data, event)),
    }),
  );
}

export function eventsView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const query = readEventsQuery(route);
  const targets = data.indexes.targetIds;
  return h(
    "div",
    { class: "view view--events" },
    pageHeader(tr("Events"), tr("Search across keys, taxonomy values and effective fields; filter by lifecycle, area and target.")),
    h(
      "form",
      { id: "events-filter", class: "filter-form", "aria-label": tr("Filter events") },
      h(
        "label",
        { class: "field field--grow" },
        h("span", null, text(tr("Search"))),
        h("input", {
          type: "search",
          name: "q",
          value: query.q ?? "",
          placeholder: tr("key, taxonomy value or field name"),
          autocomplete: "off",
        }),
      ),
      select("status", tr("Lifecycle"), [
        ["active", "active"],
        ["deprecated", "deprecated"],
        ["draft", "draft"],
        ["unspecified", tr("unspecified")],
      ], query.status),
      data.legacy
        ? null
        : select("target", tr("Target"), targets.map((target) => [target, target]), query.target),
      areaOptions(data).length === 0
        ? null
        : select("area", tr("Area"), areaOptions(data).map((area) => [area, area]), query.area),
      h(
        "div",
        { class: "filter-actions" },
        h("button", { type: "submit" }, text(tr("Apply"))),
        link(hrefEvents(), text(tr("Clear"))),
      ),
    ),
    data.legacy
      ? h(
          "div",
          { class: "notice notice--info" },
          h(
            "p",
            null,
            text(
              tr(
                "Payload keys are shown as written. Target coverage requires effectivePayload, which the legacy 2026-01 export does not include; the target filter is therefore unavailable.",
              ),
            ),
          ),
        )
      : null,
    results(data, query),
  );
}
