import type { Route } from "../router.js";
import { hrefOverview } from "../router.js";
import { emptyState, h, link, pageHeader, text } from "../html.js";

export function notFoundView(route: Route) {
  return h(
    "div",
    { class: "view" },
    pageHeader("View not found", "This hash does not address a view of the visualizer."),
    emptyState(
      route.path === undefined ? "Unknown route." : `Unknown route: ${route.path}`,
      link(hrefOverview(), text("Back to overview")),
    ),
  );
}
