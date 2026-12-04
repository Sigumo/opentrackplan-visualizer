import type { SiteData } from "../../model/site.js";
import { diagnosticCounts, diagnosticKey, diagnosticsTable } from "../components/diagnostics.js";
import { statsGrid } from "../components/stats.js";
import { details, h, pageHeader, section, text } from "../html.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { diagnosticsOf, unmappedProblems } from "../lookup.js";
import { plural } from "../format.js";
import type { Route } from "../router.js";
import { tr } from "../i18n.js";

export function problemsView(data: SiteData, _route: Route) {
  const diagnostics = data.diagnostics;
  const entries = diagnosticsOf(data);
  const counts = diagnosticCounts(entries);
  const unmapped = data.kind === "loaded" ? unmappedProblems(data) : [];
  const diagnosticsError = data.kind === "loaded" ? data.diagnosticsError : undefined;
  const compare = data.kind === "loaded" ? data.compare : undefined;
  const baselineDiagnostics = compare?.baselineDiagnostics ?? null;
  const baselineEntries =
    baselineDiagnostics === null ? [] : [...baselineDiagnostics.errors, ...baselineDiagnostics.warnings];
  const newKeys =
    baselineDiagnostics === null
      ? new Set<string>()
      : new Set(
          entries
            .map((entry) => diagnosticKey(entry))
            .filter((key) => !baselineEntries.some((entry) => diagnosticKey(entry) === key)),
        );

  return h(
    "div",
    { class: "view view--problems" },
    pageHeader(tr("Problems"), tr("Errors and warnings from opentp validate --json, grouped by file.")),
    legacyNotice(
      data,
      tr("The legacy 2026-01 validation report (opentp 0.7.4–0.9.x) contains errors only: it has no warnings array, so warnings are always zero for this plan."),
    ),
    diagnostics === null
      ? h(
          "div",
          { class: "notice notice--error" },
          h("p", null, text(tr("No validation report is available. The model may still render; open Overview for details."))),
        )
      : statsGrid([
          { label: tr("Errors"), value: counts.errors, note: tr("validation errors") },
          { label: tr("Warnings"), value: counts.warnings, note: tr("warnings never block rendering") },
          { label: tr("Validated events"), value: diagnostics.events, note: tr("loaded event files") },
          {
            label: tr("Unmapped problems"),
            value: unmapped.length,
            note: tr("labels not linkable to exported entities"),
          },
        ]),
    diagnosticsError === undefined
      ? null
      : h(
          "div",
          { class: "notice notice--warning" },
          h("h2", null, text(tr("Validation report unavailable"))),
          h("p", null, text(diagnosticsError.message)),
          diagnosticsError.stderr === undefined || diagnosticsError.stderr.trim() === ""
            ? null
            : details(tr("Show stderr"), h("pre", { class: "output", tabindex: "0" }, text(diagnosticsError.stderr))),
        ),
    compare !== undefined
      ? h(
          "div",
          null,
          section(
            tr("Current branch"),
            h(
              "p",
              { class: "small muted" },
              text(tr("Problems in HEAD; new problems are highlighted.")),
            ),
            diagnostics === null
              ? h("p", { class: "muted" }, text(tr("No validation report is available.")))
              : entries.length === 0
                ? h(
                    "p",
                    null,
                    text(
                      tr("No errors or warnings. {events} validated; success={success}.", {
                        events: plural(diagnostics.events, "event file"),
                        success: String(diagnostics.success),
                      }),
                    ),
                  )
                : diagnosticsTable(data, entries, { newKeys }),
          ),
          section(
            tr("Baseline branch ({branch})", { branch: compare.branch }),
            baselineDiagnostics === null
              ? h("p", { class: "muted" }, text(tr("No validation report is available.")))
              : baselineEntries.length === 0
                ? h(
                    "p",
                    null,
                    text(
                      tr("No errors or warnings. {events} validated; success={success}.", {
                        events: plural(baselineDiagnostics.events, "event file"),
                        success: String(baselineDiagnostics.success),
                      }),
                    ),
                  )
                : diagnosticsTable(data, baselineEntries, { links: false }),
          ),
        )
      : diagnostics === null
        ? null
        : entries.length === 0
          ? section(
              tr("Report"),
              h(
                "p",
                null,
                text(
                  tr("No errors or warnings. {events} validated; success={success}.", {
                    events: plural(diagnostics.events, "event file"),
                    success: String(diagnostics.success),
                  }),
                ),
              ),
            )
          : section(
              tr("Report"),
              h(
                "p",
                { class: "small muted" },
                text(
                  tr("Problems are labelled by the file opentp checked. Dictionary problems and future exports with an event path are linked to entities; event-file labels cannot be linked when the model has no event path."),
                ),
              ),
              diagnosticsTable(data, entries),
            ),
  );
}
