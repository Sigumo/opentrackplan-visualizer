import type { SiteData } from "../../model/site.js";
import { fieldTable } from "../components/field-table.js";
import { globalProblemsNotice } from "../components/notices.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { fieldType, formatFieldValue, jsonPretty, plural } from "../format.js";
import { dataTable, details, h, link, pageHeader, section, text } from "../html.js";
import { catalogNames, fieldDefinitions, isLoaded } from "../lookup.js";
import { getOwn } from "../../model/objects.js";
import { hrefCatalog, hrefCatalogField, hrefDictionary, hrefEvent } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

export function catalogView(data: SiteData, _route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const names = catalogNames(data);
  return h(
    "div",
    { class: "view view--catalog" },
    pageHeader("Catalog", "The field catalog (spec.events.payload.schema) and the events that use each field."),
    globalProblemsNotice(data),
    legacyNotice(
      data,
      "The catalog (spec.events.payload.schema) is not part of the opentp 0.7.4–0.9.x export. Fields are shown as written inside event payloads; no catalog reverse links are available.",
    ),
    data.legacy
      ? null
      : names.length === 0
      ? h("p", { class: "muted" }, text("The plan has no catalog fields."))
      : dataTable({
          caption: "Catalog fields",
          headers: ["Field", "Type", "Policy", "Required", "Dictionary", "Events"],
          rows: names.map((name) => {
            const field = getOwn(data.model.catalog, name);
            return [
              link(hrefCatalogField(name), h("code", null, text(name))),
              text(field === undefined ? "—" : fieldType(field)),
              text(field?.policy ?? "—"),
              field?.required === true ? text("yes") : field?.required === false ? text("no") : text("—"),
              field?.dict === undefined ? text("—") : link(hrefDictionary(field.dict), h("code", null, text(field.dict))),
              text(getOwn(data.indexes.fieldEvents, name)?.length ?? 0),
            ];
          }),
        }),
    data.legacy
      ? null
      : h("p", { class: "small muted" }, text("Being in the catalog does not put a field into an event; events list the fields they use.")),
  );
}

export function catalogFieldView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const name = route.id;
  const definitions = fieldDefinitions(data, name);
  if (definitions.length === 0) return notFoundView(route);
  const events = getOwn(data.indexes.fieldEvents, name) ?? [];

  return h(
    "div",
    { class: "view view--catalog-field" },
    pageHeader(h("code", null, text(name)), "Field detail"),
    h(
      "div",
      { class: "meta-row" },
      link(hrefCatalog(), text("← Catalog")),
      h("span", { class: "muted small" }, text(plural(events.length, "event"))),
    ),
    globalProblemsNotice(data),
    definitions.map((definition) =>
      section(
        definition.kind === "catalog" ? "Catalog definition" : `Common field in target ${definition.target ?? ""}`,
        fieldTable(data, { [name]: definition.field }),
        details("Show definition JSON", h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(definition.field)))),
      ),
    ),
    section(
      "Used by events",
      events.length === 0
        ? h("p", { class: "muted" }, text("No exported event uses this field."))
        : h(
            "ul",
            { class: "ref-list" },
            events.map((key) => h("li", null, link(hrefEvent(key), h("code", null, text(key))))),
          ),
    ),
    definitions.some((definition) => definition.field.value !== undefined)
      ? h(
          "p",
          { class: "small muted" },
          text(
            `Fixed value: ${formatFieldValue(
              definitions.find((definition) => definition.field.value !== undefined)?.field.value,
            )}`,
          ),
        )
      : null,
  );
}
