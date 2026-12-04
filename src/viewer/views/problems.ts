import type { SiteData } from "../../model/site.js";
import { diagnosticCounts, diagnosticsTable } from "../components/diagnostics.js";
import { statsGrid } from "../components/stats.js";
import { details, h, pageHeader, section, text } from "../html.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { diagnosticsOf, unmappedProblems } from "../lookup.js";
import type { Route } from "../router.js";

export function problemsView(data: SiteData, _route: Route) {
  const diagnostics = data.diagnostics;
  const entries = diagnosticsOf(data);
  const counts = diagnosticCounts(entries);
  const unmapped = data.kind === "loaded" ? unmappedProblems(data) : [];
  const diagnosticsError = data.kind === "loaded" ? data.diagnosticsError : undefined;

  return h(
    "div",
    { class: "view view--problems" },
    pageHeader("Problems", "Errors and warnings from opentp validate --json, grouped by file."),
    legacyNotice(
      data,
      "The legacy 2026-01 validation report (opentp 0.7.4–0.9.x) contains errors only: it has no warnings array, so warnings are always zero for this plan.",
    ),
    diagnostics === null
      ? h(
          "div",
          { class: "notice notice--error" },
          h("p", null, text("No validation report is available. The model may still render; open Overview for details.")),
        )
      : statsGrid([
          { label: "Errors", value: counts.errors, note: "validation errors" },
          { label: "Warnings", value: counts.warnings, note: "warnings never block rendering" },
          { label: "Validated events", value: diagnostics.events, note: "loaded event files" },
          {
            label: "Unmapped problems",
            value: unmapped.length,
            note: "labels not linkable to exported entities",
          },
        ]),
    diagnosticsError === undefined
      ? null
      : h(
          "div",
          { class: "notice notice--warning" },
          h("h2", null, text("Validation report unavailable")),
          h("p", null, text(diagnosticsError.message)),
          diagnosticsError.stderr === undefined || diagnosticsError.stderr.trim() === ""
            ? null
            : details("Show stderr", h("pre", { class: "output", tabindex: "0" }, text(diagnosticsError.stderr))),
        ),
    diagnostics === null
      ? null
      : entries.length === 0
        ? section(
            "Report",
            h(
              "p",
              null,
              text(
                `No errors or warnings. ${diagnostics.events} event file(s) validated; success=${String(diagnostics.success)}.`,
              ),
            ),
          )
        : section(
            "Report",
            h(
              "p",
              { class: "small muted" },
              text(
                "Problems are labelled by the file opentp checked. Dictionary problems and future exports with an event path are linked to entities; event-file labels cannot be linked when the model has no event path.",
              ),
            ),
            diagnosticsTable(data, entries),
          ),
  );
}
