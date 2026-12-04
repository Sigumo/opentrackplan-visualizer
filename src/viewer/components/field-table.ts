import type { Field } from "../../model/contract.js";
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
import { hasCatalogField } from "../lookup.js";
import { hrefCatalogField, hrefCheck, hrefDictionary, hrefTarget } from "../router.js";

function inlineList(items: HtmlChild[]): HtmlChild {
  if (items.length === 0) return text("—");
  return h(
    "ul",
    { class: "inline-list" },
    items.map((item) => h("li", null, item)),
  );
}

function fieldNameCell(data: SiteDataLoaded, target: string | undefined, name: string): HtmlChild {
  if (hasCatalogField(data, name)) {
    return link(hrefCatalogField(name), code(name), { title: "Open the catalog field" });
  }
  if (target !== undefined) {
    return link(hrefTarget(target), code(name), { title: `Defined in the common fields of ${target}` });
  }
  return code(name);
}

function valueCell(data: SiteDataLoaded, field: Field): HtmlChild {
  const parts: HtmlChild[] = [];
  if (field.value !== undefined) parts.push(h("span", null, text("value: "), code(formatFieldValue(field.value))));
  if (field.enum !== undefined) {
    parts.push(h("span", null, text("enum: "), text(field.enum.map((value) => String(value)).join(", "))));
  }
  if (field.dict !== undefined) {
    parts.push(h("span", null, text("dict: "), link(hrefDictionary(field.dict), code(field.dict))));
  }
  if (field.items?.enum !== undefined) {
    parts.push(
      h("span", null, text("items enum: "), text(field.items.enum.map((value) => String(value)).join(", "))),
    );
  }
  if (field.items?.dict !== undefined) {
    parts.push(
      h("span", null, text("items dict: "), link(hrefDictionary(field.items.dict), code(field.items.dict))),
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
    if (pii.kind !== undefined) bits.push(`kind: ${pii.kind}`);
    if (pii.masker !== undefined) bits.push(`masker: ${pii.masker}`);
    for (const [key, value] of pii.extra) bits.push(`${key}: ${value}`);
    parts.push(h("div", { class: "small" }, text(`PII — ${bits.join(", ")}`)));
  }
  if (parts.length === 0) return text("—");
  return html(parts);
}

function notesCell(field: Field): HtmlChild {
  const parts: HtmlChild[] = [];
  if (field.title !== undefined) parts.push(h("div", { class: "field-title" }, text(field.title)));
  if (field.name !== undefined) parts.push(h("div", { class: "small muted" }, text(`code name: ${field.name}`)));
  const role = fieldRole(field);
  if (role !== undefined) parts.push(h("div", { class: "small muted" }, text(`role: ${role}`)));
  if (field.description !== undefined) parts.push(h("div", { class: "small" }, text(field.description)));
  if (field.example !== undefined) {
    parts.push(h("div", { class: "small" }, text("example: "), code(formatFieldValue(field.example))));
  }
  if (parts.length === 0) return text("—");
  return html(parts);
}

export interface FieldTableOptions {
  /** Target id, used to link common-only fields. */
  target?: string;
  /** Sorted field names are easier to scan in catalog/target lists; effective payloads keep order. */
  sort?: boolean;
}

/** A table of field definitions (effective or common fields). */
export function fieldTable(
  data: SiteDataLoaded,
  fields: Record<string, Field>,
  options: FieldTableOptions = {},
): HtmlChild {
  const entries = Object.entries(fields);
  if (options.sort === true) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.length === 0) return h("p", { class: "muted" }, text("No fields."));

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
          h("th", { scope: "col" }, text("Field")),
          h("th", { scope: "col" }, text("Type")),
          h("th", { scope: "col" }, text("Presence / policy")),
          h("th", { scope: "col" }, text("Values")),
          h("th", { scope: "col" }, text("Constraints")),
          h("th", { scope: "col" }, text("Checks / PII")),
          h("th", { scope: "col" }, text("Notes")),
        ),
      ),
      h(
        "tbody",
        null,
        entries.map(([name, field]) =>
          h(
            "tr",
            null,
            h("td", null, fieldNameCell(data, options.target, name)),
            h("td", null, code(fieldType(field)), field.format === undefined ? null : h("div", { class: "small muted" }, text(`format: ${field.format}`))),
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
  if (entry.startsWith("policy: fixed")) return badge("fixed policy", "error");
  if (entry.startsWith("policy: restricted")) return badge("restricted policy", "warning");
  if (entry.startsWith("policy: specified")) return badge("specified policy", "info");
  return null;
}
