import type { SiteData } from "../../model/site.js";
import { diagnosticCounts, diagnosticsTable } from "../components/diagnostics.js";
import { statsGrid } from "../components/stats.js";
import { lifecycleTone, plural } from "../format.js";
import { badge, details, h, link, pageHeader, section, text } from "../html.js";
import { isLoaded } from "../lookup.js";
import { tr } from "../i18n.js";
import { getOwn } from "../../model/objects.js";
import {
  hrefCatalog,
  hrefChecks,
  hrefDictionaries,
  hrefDiff,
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
  const active = getOwn(lifecycle, "active")?.length ?? 0;
  const deprecated = getOwn(lifecycle, "deprecated")?.length ?? 0;
  const draft = getOwn(lifecycle, "draft")?.length ?? 0;

  const infoLines = [
    h(
      "div",
      { class: "meta-row" },
      badge(tr("format {format}", { format: model.opentp }), "info"),
      badge(tr("plan version {version}", { version: model.info.version }), "neutral"),
      h("span", { class: "muted small" }, text(tr("Generated from opentp generate json"))),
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
        text(tr("Contact: {contacts}", { contacts: model.info.contact.join(" · ") })),
      ),
    );
  }
  if (data.compare !== undefined) {
    infoLines.push(
      h(
        "div",
        { class: "notice notice--info" },
        h(
          "p",
          null,
          text(
            tr("Compare mode: HEAD against {branch}. Open the Diff view for the structural changes.", {
              branch: data.compare.branch,
            }),
          ),
          " ",
          link(hrefDiff(), text(tr("Open Diff"))),
        ),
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
            tr(
              "This is a reduced legacy export (opentp 0.7.4–0.9.x / OpenTrackPlan 2026-01): catalog, targets, checks and effectivePayload are not exported. Events show payload as written; the other views explain their limits.",
            ),
          ),
        ),
      ),
    );
  }

  const browse: Array<[string, string, string]> = [
    [
      tr("Events"),
      hrefEvents(),
      tr("Search and filter events, then open payloads per target and version."),
    ],
    [
      tr("Dictionaries"),
      hrefDictionaries(),
      tr("Value lists with reverse links to fields and events."),
    ],
    [
      tr("Targets"),
      hrefTargets(),
      tr("Common fields of all and of each exported target."),
    ],
    [
      tr("Catalog"),
      hrefCatalog(),
      tr("Field catalog and the events that use each field."),
    ],
    [
      tr("Taxonomy"),
      hrefTaxonomy(),
      tr("Observed taxonomy values per field."),
    ],
    [
      tr("Checks"),
      hrefChecks(),
      tr("Portable checks and where they are applied."),
    ],
  ];

  return h(
    "div",
    { class: "view view--overview" },
    pageHeader(
      model.info.title,
      tr("An offline, cross-linked view of this OpenTrackPlan tracking plan."),
    ),
    infoLines,
    statsGrid([
      {
        label: tr("Events"),
        value: model.events.length,
        href: hrefEvents(),
        note: tr("{active} active · {deprecated} deprecated · {draft} draft", {
          active,
          deprecated,
          draft,
        }),
      },
      {
        label: tr("Validation errors"),
        value: counts.errors,
        href: hrefProblems(),
        note:
          diagnostics === null
            ? tr("validation report unavailable")
            : tr("from opentp validate --json"),
      },
      {
        label: tr("Validation warnings"),
        value: counts.warnings,
        href: hrefProblems(),
        note: data.legacy
          ? tr("not in the 2026-01 report")
          : diagnostics === null
            ? tr("validation report unavailable")
            : tr("warnings never block rendering"),
      },
      {
        label: tr("Targets"),
        value: data.legacy ? "—" : indexes.targetIds.length,
        href: hrefTargets(),
        note: data.legacy
          ? tr("not in the 2026-01 export")
          : tr("covered targets in effectivePayload"),
      },
      {
        label: tr("Dictionaries"),
        value: Object.keys(model.dictionaries).length,
        href: hrefDictionaries(),
        note: tr("value lists"),
      },
      {
        label: tr("Catalog fields"),
        value: data.legacy ? "—" : Object.keys(model.catalog).length,
        href: hrefCatalog(),
        note: data.legacy
          ? tr("not in the 2026-01 export")
          : "spec.events.payload.schema",
      },
      {
        label: tr("Checks"),
        value: data.legacy ? Object.keys(indexes.checkUsage).length : Object.keys(model.checks).length,
        href: hrefChecks(),
        note: data.legacy ? tr("referenced tool checks") : tr("portable checks"),
      },
    ]),
    data.diagnosticsError === undefined
      ? null
      : h(
          "div",
          { class: "notice notice--warning" },
          h("h2", null, text(tr("Validation report unavailable"))),
          h("p", null, text(data.diagnosticsError.message)),
          data.diagnosticsError.stderr === undefined || data.diagnosticsError.stderr.trim() === ""
            ? null
            : details(
                tr("Show stderr"),
                h("pre", { class: "output", tabindex: "0" }, text(data.diagnosticsError.stderr)),
              ),
        ),
    section(
      tr("Lifecycle"),
      h(
        "div",
        { class: "meta-row" },
        ["active", "deprecated", "draft", "unspecified"].map((status) => {
          const count = getOwn(lifecycle, status)?.length ?? 0;
          const label = status === "unspecified" ? tr("unspecified") : status;
          return link(
            hrefEvents({ status }),
            badge(
              tr("{label}: {count}", { label, count }),
              lifecycleTone(
                status === "unspecified" ? undefined : (status as "active" | "deprecated" | "draft"),
              ),
            ),
          );
        }),
      ),
    ),
    section(
      tr("Validation"),
      diagnostics === null
        ? h("p", { class: "muted" }, text(tr("No validation report is available.")))
        : problemEntries.length === 0
          ? h(
              "p",
              { class: "muted" },
              text(
                tr("No problems. {events} validated.", {
                  events: plural(diagnostics.events, "event"),
                }),
              ),
            )
          : h(
              "div",
              null,
              h(
                "p",
                null,
                text(
                  tr("{errors} and {warnings} across {files}.", {
                    errors: plural(diagnostics.errors.length, "error"),
                    warnings: plural(diagnostics.warnings.length, "warning"),
                    files: plural(diagnostics.events, "event file"),
                  }),
                ),
                " ",
                link(hrefProblems(), text(tr("Open Problems"))),
              ),
              diagnosticsTable(data, problemEntries.slice(0, 6)),
              problemEntries.length > 6
                ? h(
                    "p",
                    { class: "small muted" },
                    text(
                      tr("Showing the first 6 of {count}; open Problems for all.", {
                        count: problemEntries.length,
                      }),
                    ),
                  )
                : null,
            ),
    ),
    section(
      tr("Browse"),
      h(
        "div",
        { class: "cards" },
        browse.map(([label, href, description]) =>
          h(
            "div",
            { class: "card" },
            h("h3", null, link(href, text(label))),
            h("p", { class: "small muted" }, text(description)),
          ),
        ),
      ),
    ),
    section(
      tr("Data source and display limits"),
      h(
        "p",
        null,
        text(
          tr(
            "The model is read only from opentp generate json; diagnostics only from opentp validate --json. The visualizer does not parse opentp.yaml, event files or dictionaries and does not re-implement merge or validation semantics.",
          ),
        ),
      ),
      details(
        data.legacy
          ? tr("What the legacy 2026-01 export does not contain")
          : tr("What the 2026-09 export does not contain"),
        h(
          "ul",
          null,
          h(
            "li",
            null,
            text(
              tr(
                "Event file paths, aliases and ignore entries are not part of generate json; they are shown only if a future export provides them.",
              ),
            ),
          ),
          h(
            "li",
            null,
            text(
              tr(
                "Taxonomy field definitions are not exported; the Taxonomy view shows the values observed on events.",
              ),
            ),
          ),
          h(
            "li",
            null,
            text(
              tr(
                "Target selector groups are not exported; the Targets view lists targets observed in effectivePayload plus spec.targets settings.",
              ),
            ),
          ),
          h(
            "li",
            null,
            text(
              tr(
                "Validation problems are labelled by file; event problems can be deep-linked only when a diagnostic label matches an event key or an exported path.",
              ),
            ),
          ),
          data.legacy
            ? h(
                "li",
                null,
                text(
                  tr(
                    "For 2026-01, opentp 0.7.4 exports only opentp/info/events/dictionaries: there is no catalog, targets, checks or effectivePayload, and validate reports errors only (no warnings).",
                  ),
                ),
              )
            : null,
        ),
      ),
    ),
  );
}
