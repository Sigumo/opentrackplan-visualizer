import type { PortableCheck } from "../../model/contract.js";
import type { SiteData } from "../../model/site.js";
import { diagnosticsTable } from "../components/diagnostics.js";
import { fieldRefList } from "../components/field-ref.js";
import { globalProblemsNotice } from "../components/notices.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { jsonPretty } from "../format.js";
import { dataTable, details, h, link, pageHeader, section, text } from "../html.js";
import { checkIds, checkProblems, isLoaded } from "../lookup.js";
import { getOwn } from "../../model/objects.js";
import { diffBadge } from "../components/badges.js";
import { checkDiff } from "../compare.js";
import { tr } from "../i18n.js";
import { hrefCheck, hrefChecks, hrefEvent } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

function checkConstraints(check: PortableCheck): string[] {
  const out: string[] = [];
  const entries: Array<[string, string | number | undefined]> = [
    ["minLength", check.minLength],
    ["maxLength", check.maxLength],
    ["pattern", check.pattern],
    ["format", check.format],
    ["minimum", check.minimum],
    ["maximum", check.maximum],
    ["exclusiveMinimum", check.exclusiveMinimum],
    ["exclusiveMaximum", check.exclusiveMaximum],
    ["multipleOf", check.multipleOf],
  ];
  for (const [name, value] of entries) {
    if (value !== undefined) out.push(`${name}: ${String(value)}`);
  }
  return out;
}

export function checksView(data: SiteData, _route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const ids = checkIds(data);
  return h(
    "div",
    { class: "view view--checks" },
    pageHeader(tr("Checks"), tr("Portable checks from spec.checks and every check id referenced by exported fields.")),
    globalProblemsNotice(data),
    legacyNotice(
      data,
      tr("opentp 0.7.4–0.9.x has no portable spec.checks in this export; tool checks declared under x-opentp.checks on fields are listed as referenced-only ids."),
    ),
    ids.length === 0
      ? h("p", { class: "muted" }, text(tr("No checks are defined or referenced.")))
      : dataTable({
          caption: tr("Checks"),
          headers: [
            tr("Check"),
            tr("Defined"),
            tr("Constraints"),
            tr("Fields"),
            tr("Events"),
            ...(data.compare === undefined ? [] : [tr("Diff")]),
          ],
          rows: ids.map((id) => {
            const check = getOwn(data.model.checks, id);
            const usage = getOwn(data.indexes.checkUsage, id);
            return [
              link(hrefCheck(id), h("code", null, text(id))),
              check === undefined ? h("span", { class: "muted" }, text(tr("referenced only"))) : text(tr("portable")),
              text(check === undefined ? "—" : checkConstraints(check).join(", ")),
              text(usage?.fields.length ?? 0),
              text(usage?.events.length ?? 0),
              ...(data.compare === undefined
                ? []
                : [(() => {
                    const change = checkDiff(data, id);
                    return change === undefined ? text("—") : diffBadge(change.status);
                  })()]),
            ];
          }),
        }),
    h(
      "p",
      { class: "small muted" },
      text(
        tr("A referenced id that is not in spec.checks may be a tool-defined check (for example a binding in opentp.cli.yaml) or an unknown id reported by validate as unknownCheck."),
      ),
    ),
  );
}

export function checkDetailView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const id = route.id;
  const check = getOwn(data.model.checks, id);
  const usage = getOwn(data.indexes.checkUsage, id);
  if (check === undefined && usage === undefined) return notFoundView(route);
  const problems = checkProblems(data, id);
  const change = data.compare === undefined ? undefined : checkDiff(data, id);

  return h(
    "div",
    { class: "view view--check" },
    pageHeader(h("code", null, text(id)), tr("Check detail")),
    h(
      "div",
      { class: "meta-row" },
      link(hrefChecks(), text(tr("← Checks"))),
      h("span", { class: "muted small" }, text(check === undefined ? tr("referenced only") : tr("portable check"))),
      change === undefined ? null : diffBadge(change.status),
    ),
    globalProblemsNotice(data),
    legacyNotice(data, tr("This legacy export declares tool checks under x-opentp.checks; no portable check definition is exported.")),
    check === undefined
      ? h(
          "div",
          { class: "notice notice--warning" },
          h(
            "p",
            null,
            text(
              tr("This id is referenced by exported fields but is not defined in spec.checks. It may be tool-defined or unknown."),
            ),
          ),
        )
      : section(
          tr("Definition"),
          check.title === undefined ? null : h("p", { class: "lead" }, text(check.title)),
          check.description === undefined ? null : h("p", null, text(check.description)),
          checkConstraints(check).length === 0
            ? h("p", { class: "muted" }, text(tr("No constraint keywords.")))
            : h(
                "ul",
                { class: "constraint-list" },
                checkConstraints(check).map((entry) => h("li", null, h("code", null, text(entry)))),
              ),
          details(tr("Show definition JSON"), h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(check)))),
          change?.status === "modified"
            ? details(
                tr("Before / after"),
                h(
                  "div",
                  { class: "diff-json" },
                  h("h3", null, text(tr("Before"))),
                  h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.before ?? {}))),
                  h("h3", null, text(tr("After"))),
                  h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.after ?? {}))),
                ),
              )
            : null,
        ),
    section(
      tr("Applied to fields"),
      fieldRefList(usage?.fields ?? []),
    ),
    section(
      tr("Applied in events"),
      usage === undefined || usage.events.length === 0
        ? h("p", { class: "muted" }, text(tr("No exported event uses this check.")))
        : h(
            "ul",
            { class: "ref-list" },
            usage.events.map((key) => h("li", null, link(hrefEvent(key), h("code", null, text(key))))),
          ),
    ),
    problems.length === 0 ? null : section(tr("Problems ({count})", { count: problems.length }), diagnosticsTable(data, problems)),
  );
}
