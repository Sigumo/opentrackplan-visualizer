import type { Field } from "../../model/contract.js";
import type { FieldChange } from "../../model/diff.js";
import type { SiteDataLoaded } from "../../model/site.js";
import {
  checksLabel,
  fieldConstraints,
  fieldPresence,
  fieldRole,
  fieldType,
  formatFieldValue,
  mergedFieldChecks,
  piiSummary,
} from "../format.js";
import { badge, code, h, html, link, text, type HtmlChild } from "../html.js";
import { diffMarker } from "./badges.js";
import { hasCatalogField } from "../lookup.js";
import { tr } from "../i18n.js";
import { hrefCatalogField, hrefCheck, hrefDictionary, hrefTarget } from "../router.js";

function inlineList(items: HtmlChild[]): HtmlChild {
  if (items.length === 0) return text("—");
  return h(
    "ul",
    { class: "inline-list" },
    items.map((item) => h("li", null, item)),
  );
}

function fieldNameCell(
  data: SiteDataLoaded,
  target: string | undefined,
  name: string,
  status?: FieldChange["status"],
): HtmlChild {
  const label = code(name);
  const linked = (() => {
    if (hasCatalogField(data, name)) {
      return link(hrefCatalogField(name), label, { title: tr("Open the catalog field") });
    }
    if (target !== undefined) {
      return link(hrefTarget(target), label, {
        title: tr("Defined in the common fields of {target}", { target }),
      });
    }
    return label;
  })();
  return status === undefined ? linked : html([diffMarker(status), " ", linked]);
}

function valueCell(data: SiteDataLoaded, field: Field): HtmlChild {
  const parts: HtmlChild[] = [];
  if (field.value !== undefined) parts.push(h("span", null, text(tr("value: ")), code(formatFieldValue(field.value))));
  if (field.enum !== undefined) {
    parts.push(h("span", null, text(tr("enum: ")), text(field.enum.map((value) => String(value)).join(", "))));
  }
  if (field.dict !== undefined) {
    parts.push(h("span", null, text(tr("dict: ")), link(hrefDictionary(field.dict), code(field.dict))));
  }
  if (field.items?.enum !== undefined) {
    parts.push(
      h("span", null, text(tr("items enum: ")), text(field.items.enum.map((value) => String(value)).join(", "))),
    );
  }
  if (field.items?.dict !== undefined) {
    parts.push(
      h("span", null, text(tr("items dict: ")), link(hrefDictionary(field.items.dict), code(field.items.dict))),
    );
  }
  return inlineList(parts);
}

function checksCell(data: SiteDataLoaded, field: Field): HtmlChild {
  const parts: HtmlChild[] = [];
  const checks = checksLabel(mergedFieldChecks(field));
  if (checks.length > 0) {
    parts.push(
      h(
        "ul",
        { class: "inline-list" },
        checks.map((entry) => {
          const id = entry.split(":")[0] ?? entry;
          return h("li", null, link(hrefCheck(id), code(entry)));
        }),
      ),
    );
  }
  const pii = piiSummary(field);
  if (pii !== null) {
    const bits: string[] = [];
    if (pii.kind !== undefined) bits.push(tr("kind: {value}", { value: pii.kind }));
    if (pii.masker !== undefined) bits.push(tr("masker: {value}", { value: pii.masker }));
    for (const [key, value] of pii.extra) bits.push(`${key}: ${value}`);
    parts.push(h("div", { class: "small" }, text(tr("PII — {details}", { details: bits.join(", ") }))));
  }
  if (parts.length === 0) return text("—");
  return html(parts);
}

function notesCell(field: Field): HtmlChild {
  const parts: HtmlChild[] = [];
  if (field.title !== undefined) parts.push(h("div", { class: "field-title" }, text(field.title)));
  if (field.name !== undefined) parts.push(h("div", { class: "small muted" }, text(tr("code name: {name}", { name: field.name }))));
  const role = fieldRole(field);
  if (role !== undefined) parts.push(h("div", { class: "small muted" }, text(tr("role: {role}", { role }))));
  if (field.description !== undefined) parts.push(h("div", { class: "small" }, text(field.description)));
  if (field.example !== undefined) {
    parts.push(h("div", { class: "small" }, text(tr("example: ")), code(formatFieldValue(field.example))));
  }
  if (parts.length === 0) return text("—");
  return html(parts);
}

export interface FieldTableDiff {
  changes: FieldChange[];
  /** Removed fields are absent from the current map; this map supplies their old definitions. */
  before?: Record<string, Field>;
}

export interface FieldTableOptions {
  /** Target id, used to link common-only fields. */
  target?: string;
  /** Sorted field names are easier to scan in catalog/target lists; effective payloads keep order. */
  sort?: boolean;
  /** Compare-mode field markers; removed fields are appended from `before`. */
  diff?: FieldTableDiff;
}

/** A table of field definitions (effective or common fields). */
export function fieldTable(
  data: SiteDataLoaded,
  fields: Record<string, Field>,
  options: FieldTableOptions = {},
): HtmlChild {
  const changes = new Map((options.diff?.changes ?? []).map((change) => [change.name, change]));
  const entries = Object.entries(fields);
  if (options.diff !== undefined) {
    for (const change of options.diff.changes) {
      if (change.status !== "removed" || entries.some(([name]) => name === change.name)) continue;
      const oldField = options.diff.before?.[change.name] ?? change.before;
      if (oldField !== undefined) entries.push([change.name, oldField]);
    }
  }
  if (options.sort === true) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.length === 0) return h("p", { class: "muted" }, text(tr("No fields.")));

  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: "data-table field-table" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          h("th", { scope: "col" }, text(tr("Field"))),
          h("th", { scope: "col" }, text(tr("Type"))),
          h("th", { scope: "col" }, text(tr("Presence / policy"))),
          h("th", { scope: "col" }, text(tr("Values"))),
          h("th", { scope: "col" }, text(tr("Constraints"))),
          h("th", { scope: "col" }, text(tr("Checks / PII"))),
          h("th", { scope: "col" }, text(tr("Notes"))),
        ),
      ),
      h(
        "tbody",
        null,
        entries.map(([name, field]) =>
          h(
            "tr",
            null,
            h("td", null, fieldNameCell(data, options.target, name, changes.get(name)?.status)),
            h("td", null, code(fieldType(field)), field.format === undefined ? null : h("div", { class: "small muted" }, text(tr("format: {format}", { format: field.format })))),
            h(
              "td",
              null,
              inlineList(fieldPresence(field).map((entry) => h("span", { class: "small" }, text(entry), badgeIf(entry)))),
            ),
            h("td", null, valueCell(data, field)),
            h("td", null, inlineList(fieldConstraints(field).map((entry) => code(entry)))),
            h("td", null, checksCell(data, field)),
            h("td", null, notesCell(field)),
          ),
        ),
      ),
    ),
  );
}

function badgeIf(entry: string): HtmlChild {
  if (entry.startsWith("policy: fixed")) return badge(tr("fixed policy"), "error");
  if (entry.startsWith("policy: restricted")) return badge(tr("restricted policy"), "warning");
  if (entry.startsWith("policy: specified")) return badge(tr("specified policy"), "info");
  return null;
}
