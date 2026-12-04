import type { DiagnosticEntry } from "../../model/diagnostics.js";
import type { SiteData } from "../../model/site.js";
import { compareStrings, plural } from "../format.js";
import { tr } from "../i18n.js";
import { badge, h, link, text, type HtmlChild } from "../html.js";
import { hrefDictionary, hrefEvent } from "../router.js";
import { getOwn } from "../../model/objects.js";
import { severityBadge } from "./badges.js";

export interface DiagnosticLink {
  href: string;
  label: string;
}

function dictionaryFromLabel(label: string): string | null {
  const prefix = "dictionaries/";
  if (!label.startsWith(prefix)) return null;
  const file = label.slice(prefix.length);
  return file.replace(/\.ya?ml$/i, "");
}

/** A link to the entity a diagnostic label points at, when the export makes that possible. */
export function diagnosticLink(data: SiteData, label: string): DiagnosticLink | null {
  if (data.kind === "loaded") {
    const event = data.model.events.find(
      (candidate) => candidate.key === label || (candidate.path !== undefined && candidate.path === label),
    );
    if (event !== undefined) {
      return { href: hrefEvent(event.key), label: tr("Open {key}", { key: event.key }) };
    }
  }
  const dictionary = dictionaryFromLabel(label);
  if (dictionary !== null && data.kind === "loaded" && getOwn(data.model.dictionaries, dictionary) !== undefined) {
    return { href: hrefDictionary(dictionary), label: tr("Open {key}", { key: dictionary }) };
  }
  return null;
}

export interface DiagnosticGroup {
  label: string;
  entries: DiagnosticEntry[];
  link: DiagnosticLink | null;
}

/** Groups diagnostics by their file label, preserving the report order. */
export function groupDiagnostics(data: SiteData, entries: DiagnosticEntry[]): DiagnosticGroup[] {
  const groups = new Map<string, DiagnosticEntry[]>();
  for (const entry of entries) {
    const list = groups.get(entry.event) ?? [];
    list.push(entry);
    groups.set(entry.event, list);
  }
  return [...groups.entries()].map(([label, groupEntries]) => ({
    label,
    entries: groupEntries,
    link: diagnosticLink(data, label),
  }));
}

export function diagnosticKey(entry: DiagnosticEntry): string {
  return [entry.severity, entry.event, entry.path, entry.rule ?? "", entry.message].join("\u0000");
}

export interface DiagnosticsTableOptions {
  /** Current-branch diagnostics that are absent on the baseline get a "new" marker. */
  newKeys?: ReadonlySet<string>;
  /** Baseline diagnostics are not linked to the current model. */
  links?: boolean;
}

function entryRow(
  data: SiteData,
  entry: DiagnosticEntry,
  options: DiagnosticsTableOptions,
): HtmlChild[] {
  const linkInfo = options.links === false ? null : diagnosticLink(data, entry.event);
  const isNew = options.newKeys?.has(diagnosticKey(entry)) === true;
  return [
    h(
      "td",
      isNew ? { class: "problem-row--new" } : null,
      severityBadge(entry.severity),
      isNew ? text(" ") : null,
      isNew ? badge(tr("new"), "warning") : null,
    ),
    h("td", null, entry.path === "" ? text("—") : h("code", null, text(entry.path))),
    h("td", null, text(entry.message)),
    h("td", null, entry.rule === undefined ? text("—") : h("code", null, text(entry.rule))),
    h("td", null, linkInfo === null ? text(entry.event) : link(linkInfo.href, text(tr("Open entity")))),
  ];
}

/** A flat table of diagnostics, used by the Problems view and the not-loaded page. */
export function diagnosticsTable(
  data: SiteData,
  entries: DiagnosticEntry[],
  options: DiagnosticsTableOptions = {},
): HtmlChild {
  const groups = groupDiagnostics(data, entries);
  if (groups.length === 0) return h("p", { class: "muted" }, text(tr("No problems.")));
  return h(
    "div",
    { class: "problem-groups" },
    groups.map((group) =>
      h(
        "section",
        { class: "problem-group" },
        h(
          "header",
          { class: "problem-group__header" },
          h("h3", null, h("code", null, text(group.label))),
          h("span", { class: "muted small" }, text(plural(group.entries.length, "problem"))),
          group.link === null ? null : link(group.link.href, text(group.link.label), { class: "small" }),
        ),
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                h("th", { scope: "col" }, text(tr("Severity"))),
                h("th", { scope: "col" }, text(tr("Path"))),
                h("th", { scope: "col" }, text(tr("Message"))),
                h("th", { scope: "col" }, text(tr("Rule"))),
                h("th", { scope: "col" }, text(tr("Link"))),
              ),
            ),
            h(
              "tbody",
              null,
              group.entries.map((entry) => h("tr", null, entryRow(data, entry, options))),
            ),
          ),
        ),
      ),
    ),
  );
}

/** Summary badges for a list of diagnostics. */
export function diagnosticCounts(entries: DiagnosticEntry[]): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const entry of entries) {
    if (entry.severity === "error") errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}

/** Sorted file labels of diagnostics (for compact summaries). */
export function diagnosticLabels(entries: DiagnosticEntry[]): string[] {
  return [...new Set(entries.map((entry) => entry.event))].sort(compareStrings);
}
