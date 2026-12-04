import type { SiteData } from "../../model/site.js";
import { globalProblemsNotice } from "../components/notices.js";
import { formatValue, plural } from "../format.js";
import { dataTable, emptyState, h, link, pageHeader, section, text } from "../html.js";
import { isLoaded } from "../lookup.js";
import { tr } from "../i18n.js";
import { hrefEvent, hrefTaxonomy, hrefTaxonomyField } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

export function taxonomyView(data: SiteData, _route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const fields = data.taxonomy;
  return h(
    "div",
    { class: "view view--taxonomy" },
    pageHeader(tr("Taxonomy"), tr("Taxonomy values observed on events, per field.")),
    globalProblemsNotice(data),
    h(
      "div",
      { class: "notice notice--info" },
      h(
        "p",
        null,
        text(
          data.legacy
            ? tr("The legacy 2026-01 export contains resolved taxonomy values, not the taxonomy field definitions from opentp.yaml. This view therefore shows observed values and their events; titles, types and constraints are not re-derived.")
            : tr("The 2026-09 generate json export contains resolved taxonomy values, not the taxonomy field definitions from opentp.yaml. This view therefore shows observed values and their events; titles, types and constraints are not re-derived."),
        ),
      ),
    ),
    fields.length === 0
      ? emptyState(tr("No taxonomy values were exported."))
      : dataTable({
          caption: tr("Observed taxonomy fields"),
          headers: [tr("Field"), tr("Distinct values"), tr("Events"), tr("Values")],
          rows: fields.map((field) => [
            link(hrefTaxonomyField(field.name), h("code", null, text(field.name))),
            text(field.values.length),
            text(field.events.length),
            h(
              "span",
              null,
              text(field.values.slice(0, 5).map((value) => value.display).join(", ")),
              field.values.length > 5 ? text(" …") : null,
            ),
          ]),
        }),
  );
}

export function taxonomyFieldView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const field = data.taxonomy.find((entry) => entry.name === route.id);
  if (field === undefined) return notFoundView(route);

  return h(
    "div",
    { class: "view view--taxonomy-field" },
    pageHeader(h("code", null, text(field.name)), tr("Taxonomy field (observed values)")),
    h(
      "div",
      { class: "meta-row" },
      link(hrefTaxonomy(), text(tr("← Taxonomy"))),
      h("span", { class: "muted small" }, text(tr("{values} on {events}", { values: plural(field.values.length, "value"), events: plural(field.events.length, "event") }))),
    ),
    globalProblemsNotice(data),
    section(
      tr("Values"),
      dataTable({
        caption: tr("Observed values of {name}", { name: field.name }),
        headers: [tr("Value"), tr("Events")],
        rows: field.values.map((value) => [
          h("code", null, text(formatValue(value.value))),
          h(
            "ul",
            { class: "ref-list" },
            value.events.map((key) => h("li", null, link(hrefEvent(key), h("code", null, text(key))))),
          ),
        ]),
      }),
    ),
  );
}
