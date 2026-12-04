import type { SiteData } from "../../model/site.js";
import { diagnosticCounts, diagnosticsTable } from "../components/diagnostics.js";
import { statsGrid } from "../components/stats.js";
import { lifecycleTone, plural } from "../format.js";
import { badge, details, h, link, pageHeader, section, text } from "../html.js";
import { isLoaded } from "../lookup.js";
import { getOwn } from "../../model/objects.js";
import {
  hrefCatalog,
  hrefChecks,
  hrefDictionaries,
  hrefEvents,
  hrefProblems,
  hrefTargets,
  hrefTaxonomy,
} from "../router.js";
import { notLoadedView } from "./not-loaded.js";

export function overviewView(data: SiteData) {
  if (!isLoaded(data)) return notLoadedView(data);
  const { model, diagnostics, indexes } = data;
  const lifecycle = indexes.lifecycleEvents;
  const problemEntries = diagnostics === null ? [] : [...diagnostics.errors, ...diagnostics.warnings];
  const counts = diagnosticCounts(problemEntries);

  const infoLines = [
    h(
      "div",
      { class: "meta-row" },
      badge(`format ${model.opentp}`, "info"),
      badge(`plan version ${model.info.version}`, "neutral"),
      h("span", { class: "muted small" }, text(`Generated from opentp generate json`)),
    ),
  ];
  if (model.info.description !== undefined) {
    infoLines.push(h("p", { class: "lead" }, text(model.info.description)));
  }
  if (model.info.contact !== undefined && model.info.contact.length > 0) {
    infoLines.push(
      h(
        "p",
        { class: "small muted" },
        text("Contact: "),
        text(model.info.contact.join(" · ")),
      ),
    );
  }
  if (data.legacy) {
    infoLines.push(
      h(
        "div",
        { class: "notice notice--info" },
        h(
          "p",
          null,
          text(
            "This is a reduced legacy export (opentp 0.7.4–0.9.x / OpenTrackPlan 2026-01): catalog, targets, checks and effectivePayload are not exported. Events show payload as written; the other views explain their limits.",
          ),
        ),
      ),
    );
  }

  return h(
    "div",
    { class: "view view--overview" },
    pageHeader(model.info.title, "An offline, cross-linked view of this OpenTrackPlan tracking plan."),
    infoLines,
    statsGrid([
      {
        label: "Events",
        value: model.events.length,
        href: hrefEvents(),
        note: `${getOwn(lifecycle, "active")?.length ?? 0} active · ${getOwn(lifecycle, "deprecated")?.length ?? 0} deprecated · ${getOwn(lifecycle, "draft")?.length ?? 0} draft`,
      },
      {
        label: "Validation errors",
        value: counts.errors,
        href: hrefProblems(),
        note: diagnostics === null ? "validation report unavailable" : "from opentp validate --json",
      },
      {
        label: "Validation warnings",
        value: counts.warnings,
        href: hrefProblems(),
        note: data.legacy
          ? "not in the 2026-01 report"
          : diagnostics === null
            ? "validation report unavailable"
            : "warnings never block rendering",
      },
      {
        label: "Targets",
        value: data.legacy ? "—" : indexes.targetIds.length,
        href: hrefTargets(),
        note: data.legacy ? "not in the 2026-01 export" : "covered targets in effectivePayload",
      },
      {
        label: "Dictionaries",
        value: Object.keys(model.dictionaries).length,
        href: hrefDictionaries(),
        note: "value lists",
      },
      {
        label: "Catalog fields",
        value: data.legacy ? "—" : Object.keys(model.catalog).length,
        href: hrefCatalog(),
        note: data.legacy ? "not in the 2026-01 export" : "spec.events.payload.schema",
      },
      {
        label: "Checks",
        value: data.legacy ? Object.keys(indexes.checkUsage).length : Object.keys(model.checks).length,
        href: hrefChecks(),
        note: data.legacy ? "referenced tool checks" : "portable checks",
      },
    ]),
    data.diagnosticsError === undefined
      ? null
      : h(
          "div",
          { class: "notice notice--warning" },
          h("h2", null, text("Validation report unavailable")),
          h("p", null, text(data.diagnosticsError.message)),
          data.diagnosticsError.stderr === undefined || data.diagnosticsError.stderr.trim() === ""
            ? null
            : details("Show stderr", h("pre", { class: "output", tabindex: "0" }, text(data.diagnosticsError.stderr))),
        ),
    section(
      "Lifecycle",
      h(
        "div",
        { class: "meta-row" },
        ["active", "deprecated", "draft", "unspecified"].map((status) => {
          const count = getOwn(lifecycle, status)?.length ?? 0;
          return link(
            hrefEvents({ status }),
            badge(`${status}: ${count}`, lifecycleTone(status === "unspecified" ? undefined : (status as "active" | "deprecated" | "draft"))),
          );
        }),
      ),
    ),
    section(
      "Validation",
      diagnostics === null
        ? h("p", { class: "muted" }, text("No validation report is available."))
        : problemEntries.length === 0
          ? h("p", { class: "muted" }, text(`No problems. ${plural(diagnostics.events, "event")} validated.`))
          : h(
              "div",
              null,
              h(
                "p",
                null,
                text(
                  `${plural(diagnostics.errors.length, "error")} and ${plural(diagnostics.warnings.length, "warning")} across ${diagnostics.events} loaded event files.`,
                ),
                " ",
                link(hrefProblems(), text("Open Problems")),
              ),
              diagnosticsTable(data, problemEntries.slice(0, 6)),
              problemEntries.length > 6
                ? h("p", { class: "small muted" }, text(`Showing the first 6 of ${problemEntries.length}; open Problems for all.`))
                : null,
            ),
    ),
    section(
      "Browse",
      h(
        "div",
        { class: "cards" },
        [
          ["Events", hrefEvents(), "Search and filter events, then open payloads per target and version."],
          ["Dictionaries", hrefDictionaries(), "Value lists with reverse links to fields and events."],
          ["Targets", hrefTargets(), "Common fields of all and of each exported target."],
          ["Catalog", hrefCatalog(), "Field catalog and the events that use each field."],
          ["Taxonomy", hrefTaxonomy(), "Observed taxonomy values per field."],
          ["Checks", hrefChecks(), "Portable checks and where they are applied."],
        ].map(([label, href, description]) =>
          h(
            "div",
            { class: "card" },
            h("h3", null, link(href ?? "", text(label ?? ""))),
            h("p", { class: "small muted" }, text(description)),
          ),
        ),
      ),
    ),
    section(
      "Data source and display limits",
      h(
        "p",
        null,
        text(
          "The model is read only from opentp generate json; diagnostics only from opentp validate --json. " +
            "The visualizer does not parse opentp.yaml, event files or dictionaries and does not re-implement merge or validation semantics.",
        ),
      ),
      details(
        data.legacy
          ? "What the legacy 2026-01 export does not contain"
          : "What the 2026-09 export does not contain",
        h(
          "ul",
          null,
          h("li", null, text("Event file paths, aliases and ignore entries are not part of generate json; they are shown only if a future export provides them.")),
          h("li", null, text("Taxonomy field definitions are not exported; the Taxonomy view shows the values observed on events.")),
          h("li", null, text("Target selector groups are not exported; the Targets view lists targets observed in effectivePayload plus spec.targets settings.")),
          h("li", null, text("Validation problems are labelled by file; event problems can be deep-linked only when a diagnostic label matches an event key or an exported path.")),
          data.legacy
            ? h("li", null, text("For 2026-01, opentp 0.7.4 exports only opentp/info/events/dictionaries: there is no catalog, targets, checks or effectivePayload, and validate reports errors only (no warnings)."))
            : null,
        ),
      ),
    ),
  );
}
