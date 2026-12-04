import type { SiteDataNotLoaded } from "../../model/site.js";
import { diagnosticsTable } from "../components/diagnostics.js";
import { details, h, pageHeader, text } from "../html.js";
import { tr } from "../i18n.js";

/** The "plan not loaded" state: every subprocess failure is shown, never hidden. */
export function notLoadedView(data: SiteDataNotLoaded) {
  const diagnostics = data.diagnostics;
  return h(
    "div",
    { class: "view view--not-loaded" },
    pageHeader(tr("Plan not loaded"), tr("The visualizer could not obtain a plan model to render.")),
    h(
      "div",
      { class: "notice notice--error" },
      h("p", null, text(tr("The site was still generated so the diagnostics and subprocess output below are available."))),
      h("p", null, text(tr("Fix the plan or the opentp installation, then run the visualizer again."))),
    ),
    data.errors.map((error) =>
      h(
        "section",
        { class: "panel" },
        h("h2", null, text(tr(error.title))),
        h("p", null, text(error.message)),
        error.stderr === undefined || error.stderr.trim() === ""
          ? h("p", { class: "muted small" }, text(tr("No stderr output.")))
          : details(
              tr("Show stderr from the subprocess"),
              h("pre", { class: "output", tabindex: "0" }, text(error.stderr)),
            ),
      ),
    ),
    diagnostics === null
      ? h(
          "section",
          { class: "panel" },
          h("h2", null, text(tr("Validation diagnostics"))),
          h("p", { class: "muted" }, text(tr("No validation report is available."))),
        )
      : h(
          "section",
          { class: "panel" },
          h("h2", null, text(tr("Validation diagnostics"))),
          h(
            "p",
            { class: "muted" },
            text(
              tr("{errors} error(s), {warnings} warning(s) from opentp validate --json.", {
                errors: diagnostics.errors.length,
                warnings: diagnostics.warnings.length,
              }),
            ),
          ),
          diagnosticsTable(data, [...diagnostics.errors, ...diagnostics.warnings]),
        ),
  );
}
