import type { SiteData } from "../../model/site.js";
import { plural } from "../format.js";
import { tr } from "../i18n.js";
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
    h("strong", null, text(tr("{problems} in opentp.yaml / opentp.cli.yaml", { problems: plural(problems.length, "plan-level problem") }))),
    h(
      "p",
      { class: "small" },
      text(
        tr(
          "{errors} and {warnings}. These problems concern the base layers; open Problems for the full report.",
          {
            errors: plural(errors, "error"),
            warnings: plural(problems.length - errors, "warning"),
          },
        ),
      ),
      " ",
      link(hrefProblems(), text(tr("Open Problems"))),
    ),
  );
}
