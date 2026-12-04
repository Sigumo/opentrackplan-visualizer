import type { SiteData } from "../../model/site.js";
import { plural } from "../format.js";
import { h, link, text, type HtmlChild } from "../html.js";
import { globalProblems } from "../lookup.js";
import { hrefProblems } from "../router.js";

/** A plan-level validation notice for views over catalog/common definitions. */
export function globalProblemsNotice(data: SiteData): HtmlChild {
  const problems = globalProblems(data);
  if (problems.length === 0) return null;
  const errors = problems.filter((entry) => entry.severity === "error").length;
  return h(
    "div",
    { class: errors > 0 ? "notice notice--error" : "notice notice--warning" },
    h("strong", null, text(`${plural(problems.length, "plan-level problem")} in opentp.yaml / opentp.cli.yaml`)),
    h(
      "p",
      { class: "small" },
      text(
        `${errors} error(s), ${problems.length - errors} warning(s). These problems concern the base layers; open Problems for the full report.`,
      ),
      " ",
      link(hrefProblems(), text("Open Problems")),
    ),
  );
}
