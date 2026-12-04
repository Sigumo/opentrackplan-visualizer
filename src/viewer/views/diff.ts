import type { ChangeStatus, DiffCounts, PlanDiff } from "../../model/diff.js";
import { summarizePlanDiff } from "../../model/diff.js";
import type { SiteData } from "../../model/site.js";
import { formatValue, jsonPretty, plural } from "../format.js";
import { code, dataTable, details, h, link, pageHeader, section, text, type HtmlChild } from "../html.js";
import { diffBadge } from "../components/badges.js";
import { statsGrid } from "../components/stats.js";
import { tr } from "../i18n.js";
import { hrefCatalogField, hrefCheck, hrefDictionary, hrefEvent, hrefTarget } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";

function countsText(counts: DiffCounts): string {
  return tr("+{added} −{removed} ~{modified}", {
    added: counts.added,
    removed: counts.removed,
    modified: counts.modified,
  });
}

function entityLink(href: string | undefined, label: HtmlChild): HtmlChild {
  return href === undefined ? label : link(href, label);
}

function valuesList(values: unknown[]): string {
  return values.map((value) => formatValue(value)).join(", ");
}

function eventChangeDetails(change: PlanDiff["events"][number]): string {
  if (change.status === "added") return tr("Added in the current branch.");
  if (change.status === "removed") return tr("Removed in the current branch.");
  const labels: string[] = [];
  if (change.taxonomy.length > 0) labels.push(tr("taxonomy"));
  if (change.lifecycle !== undefined) labels.push(tr("lifecycle"));
  if (change.payload !== undefined) labels.push(tr("payload"));
  if (change.effectivePayload.length > 0) labels.push(tr("effectivePayload"));
  if (change.aliases !== undefined) labels.push(tr("aliases"));
  if (change.ignore !== undefined) labels.push(tr("ignore entries"));
  if (change.path !== undefined) labels.push(tr("path"));
  return labels.length === 0
    ? tr("Modified")
    : tr("Changed: {sections}", { sections: labels.join(", ") });
}

function fieldChangesDetails(changes: PlanDiff["catalog"]): string {
  if (changes.length === 0) return "—";
  return tr("{fields}: {names}", {
    fields: plural(changes.length, "field"),
    names: changes.map((change) => `${change.name} (${tr(change.status)})`).join(", "),
  });
}

function dictionaryDetails(change: PlanDiff["dictionaries"][number]): string {
  const parts: string[] = [];
  if (change.addedValues.length > 0) {
    parts.push(tr("Added values: {values}", { values: valuesList(change.addedValues) }));
  }
  if (change.removedValues.length > 0) {
    parts.push(tr("Removed values: {values}", { values: valuesList(change.removedValues) }));
  }
  return parts.length === 0 ? tr("Reordered values") : parts.join(" · ");
}

function checkDetails(change: PlanDiff["checks"][number]): HtmlChild {
  if (change.status !== "modified") return tr(change.status);
  return details(
    tr("Before / after"),
    h(
      "div",
      { class: "diff-json" },
      h("h3", null, text(tr("Before"))),
      h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.before ?? {}))),
      h("h3", null, text(tr("After"))),
      h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.after ?? {}))),
    ),
  );
}

function statusCell(status: ChangeStatus): HtmlChild {
  return diffBadge(status);
}

export function diffView(data: SiteData, _route: Route) {
  if (data.kind !== "loaded" || data.compare === undefined) return notFoundView(_route);
  const diff = data.compare.diff;
  const summary = summarizePlanDiff(diff);
  const notes: HtmlChild[] = [];
  if (diff.formatChanged || !diff.comparable.catalog) {
    notes.push(
      h(
        "div",
        { class: "notice notice--info" },
        h(
          "p",
          null,
          text(
            tr(
              "The legacy 2026-01 export does not include catalog, targets, checks or effectivePayload; only events and dictionaries are compared.",
            ),
          ),
        ),
        diff.formatChanged
          ? h(
              "p",
              null,
              text(tr("Format changed: {base} → {head}.", { base: diff.baseFormat, head: diff.headFormat })),
            )
          : null,
      ),
    );
  }

  return h(
    "div",
    { class: "view view--diff" },
    pageHeader(
      tr("Diff"),
      tr("Structural diff of the exported models: HEAD vs {branch}.", { branch: diff.branch }),
    ),
    h(
      "div",
      { class: "meta-row" },
      h("span", { class: "small muted" }, text(tr("HEAD"))),
      h("code", null, text(diff.headCommit.slice(0, 12))),
      h("span", { class: "small muted" }, text(diff.branch)),
      h("code", null, text(diff.baseCommit.slice(0, 12))),
      h("span", { class: "small muted" }, text(tr("Only committed snapshots are compared; the working tree is ignored."))),
    ),
    ...notes,
    statsGrid([
      { label: tr("Events"), value: countsText(summary.events), note: tr("added / removed / modified") },
      {
        label: tr("Dictionaries"),
        value: countsText(summary.dictionaries),
        note: tr("added / removed / modified"),
      },
      {
        label: tr("Catalog fields"),
        value: diff.comparable.catalog ? countsText(summary.catalog) : "—",
        note: diff.comparable.catalog
          ? tr("added / removed / modified")
          : tr("not compared in the legacy 2026-01 export"),
      },
      {
        label: tr("Targets"),
        value: diff.comparable.targets ? countsText(summary.targets) : "—",
        note: diff.comparable.targets
          ? tr("added / removed / modified")
          : tr("not compared in the legacy 2026-01 export"),
      },
      {
        label: tr("Checks"),
        value: diff.comparable.checks ? countsText(summary.checks) : "—",
        note: diff.comparable.checks
          ? tr("added / removed / modified")
          : tr("not compared in the legacy 2026-01 export"),
      },
    ]),
    h(
      "p",
      { class: "small muted" },
      text(
        tr(
          "Only changes visible in opentp generate json are compared; comments and YAML line ordering are ignored.",
        ),
      ),
    ),
    section(
      tr("Events"),
      diff.events.length === 0
        ? h("p", { class: "muted" }, text(tr("No event changes.")))
        : dataTable({
            caption: tr("Event changes"),
            headers: [tr("Key"), tr("Status"), tr("Details"), tr("Open current view")],
            rows: diff.events.map((change) => [
              h("code", null, text(change.key)),
              statusCell(change.status),
              text(eventChangeDetails(change)),
              entityLink(
                change.after === undefined ? undefined : hrefEvent(change.key),
                text(change.after === undefined ? "—" : tr("Open")),
              ),
            ]),
          }),
    ),
    section(
      tr("Dictionaries"),
      diff.dictionaries.length === 0
        ? h("p", { class: "muted" }, text(tr("No dictionary changes.")))
        : dataTable({
            caption: tr("Dictionary changes"),
            headers: [tr("Dictionary"), tr("Status"), tr("Details"), tr("Open current view")],
            rows: diff.dictionaries.map((change) => [
              h("code", null, text(change.name)),
              statusCell(change.status),
              text(dictionaryDetails(change)),
              entityLink(
                change.status === "removed" ? undefined : hrefDictionary(change.name),
                text(change.status === "removed" ? "—" : tr("Open")),
              ),
            ]),
          }),
    ),
    diff.comparable.catalog
      ? section(
          tr("Catalog fields"),
          diff.catalog.length === 0
            ? h("p", { class: "muted" }, text(tr("No catalog changes.")))
            : dataTable({
                caption: tr("Catalog field changes"),
                headers: [tr("Field"), tr("Status"), tr("Details"), tr("Open current view")],
                rows: diff.catalog.map((change) => [
                  h("code", null, text(change.name)),
                  statusCell(change.status),
                  text(
                    change.status === "removed"
                      ? tr("Removed in the current branch.")
                      : change.status === "added"
                        ? tr("Added in the current branch.")
                        : fieldChangesDetails([change]),
                  ),
                  entityLink(
                    change.status === "removed" ? undefined : hrefCatalogField(change.name),
                    text(change.status === "removed" ? "—" : tr("Open")),
                  ),
                ]),
              }),
        )
      : null,
    diff.comparable.targets
      ? section(
          tr("Targets"),
          diff.targets.length === 0
            ? h("p", { class: "muted" }, text(tr("No target changes.")))
            : dataTable({
                caption: tr("Target changes"),
                headers: [tr("Target"), tr("Status"), tr("Details"), tr("Open current view")],
                rows: diff.targets.map((change) => [
                  h("code", null, text(change.target)),
                  statusCell(change.status),
                  text(fieldChangesDetails(change.fields)),
                  entityLink(
                    change.status === "removed" ? undefined : hrefTarget(change.target),
                    text(change.status === "removed" ? "—" : tr("Open")),
                  ),
                ]),
              }),
        )
      : null,
    diff.comparable.checks
      ? section(
          tr("Checks"),
          diff.checks.length === 0
            ? h("p", { class: "muted" }, text(tr("No check changes.")))
            : dataTable({
                caption: tr("Check changes"),
                headers: [tr("Check"), tr("Status"), tr("Details"), tr("Open current view")],
                rows: diff.checks.map((change) => [
                  h("code", null, text(change.name)),
                  statusCell(change.status),
                  checkDetails(change),
                  entityLink(
                    change.status === "removed" ? undefined : hrefCheck(change.name),
                    text(change.status === "removed" ? "—" : tr("Open")),
                  ),
                ]),
              }),
        )
      : null,
  );
}
