import type { Route } from "../router.js";
import { hrefOverview } from "../router.js";
import { emptyState, h, link, pageHeader, text } from "../html.js";
import { tr } from "../i18n.js";

export function notFoundView(route: Route) {
  return h(
    "div",
    { class: "view" },
    pageHeader(tr("View not found"), tr("This hash does not address a view of the visualizer.")),
    emptyState(
      route.path === undefined ? tr("Unknown route.") : tr("Unknown route: {path}", { path: route.path }),
      link(hrefOverview(), text(tr("Back to overview"))),
    ),
  );
}
