import type { SiteData } from "../../model/site.js";
import { diagnosticsTable } from "../components/diagnostics.js";
import { fieldRefList } from "../components/field-ref.js";
import { formatValue, plural } from "../format.js";
import { dataTable, emptyState, h, link, pageHeader, section, text } from "../html.js";
import { dictionaryNames, dictionaryProblems, isLoaded } from "../lookup.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { getOwn } from "../../model/objects.js";
import { tr } from "../i18n.js";
import { hrefDictionary, hrefDictionaries, hrefEvent } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

export function dictionariesView(data: SiteData, _route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const names = dictionaryNames(data);
  return h(
    "div",
    { class: "view view--dictionaries" },
    pageHeader(tr("Dictionaries"), tr("Reusable value lists and the exported fields and events that reference them.")),
    legacyNotice(
      data,
      tr("Reverse usage for this legacy export is derived from raw event payload fields as written. Catalog and common-field definitions are not exported, so they cannot contribute references."),
    ),
    names.length === 0
      ? emptyState(tr("No dictionaries in this plan."))
      : dataTable({
          caption: tr("Dictionaries"),
          headers: [tr("Dictionary"), tr("Values"), tr("Field references"), tr("Events"), tr("Problems")],
          rows: names.map((name) => {
            const usage = getOwn(data.indexes.dictionaryUsage, name);
            const problems = dictionaryProblems(data, name);
            return [
              link(hrefDictionary(name), h("code", null, text(name))),
              text(getOwn(data.model.dictionaries, name)?.length ?? 0),
              text(usage?.fields.length ?? 0),
              text(usage?.events.length ?? 0),
              problems.length === 0
                ? h("span", { class: "muted" }, text("—"))
                : text(plural(problems.length, "problem")),
            ];
          }),
        }),
    h(
      "p",
      { class: "small muted" },
      text(
        tr("Usage is derived from exported field definitions. Taxonomy field definitions are not part of generate json, so dictionary usage by taxonomy cannot be shown."),
      ),
    ),
  );
}

export function dictionaryDetailView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const name = route.id;
  const values = getOwn(data.model.dictionaries, name);
  if (values === undefined) return notFoundView(route);
  const usage = getOwn(data.indexes.dictionaryUsage, name) ?? { fields: [], events: [] };
  const problems = dictionaryProblems(data, name);

  return h(
    "div",
    { class: "view view--dictionary" },
    pageHeader(h("code", null, text(name)), tr("Dictionary")),
    h(
      "div",
      { class: "meta-row" },
      link(hrefDictionaries(), text(tr("← All dictionaries"))),
      h("span", { class: "muted small" }, text(plural(values.length, "value"))),
    ),
    legacyNotice(data, tr("References come from raw event payload fields; catalog/common definitions are not part of the legacy export.")),
    section(
      tr("Values"),
      values.length === 0
        ? h("p", { class: "muted" }, text(tr("This dictionary has no values.")))
        : dataTable({
            caption: tr("Values of {name}", { name }),
            headers: [tr("Index"), tr("Value"), tr("Type")],
            rows: values.map((value, index) => [
              text(index),
              h("code", null, text(formatValue(value))),
              text(typeof value),
            ]),
          }),
    ),
    section(
      tr("Used by fields"),
      h(
        "p",
        { class: "small muted" },
        text(tr("Catalog/common definitions and event fields that reference this dictionary.")),
      ),
      fieldRefList(usage.fields),
    ),
    section(
      tr("Used by events"),
      usage.events.length === 0
        ? h("p", { class: "muted" }, text(tr("No exported event uses this dictionary.")))
        : h(
            "ul",
            { class: "ref-list" },
            usage.events.map((key) => h("li", null, link(hrefEvent(key), h("code", null, text(key))))),
          ),
    ),
    problems.length === 0
      ? null
      : section(tr("Problems ({count})", { count: problems.length }), diagnosticsTable(data, problems)),
  );
}
