import type { SiteData } from "../../model/site.js";
import { fieldTable } from "../components/field-table.js";
import { globalProblemsNotice } from "../components/notices.js";
import { legacyNotice } from "../components/legacy-notice.js";
import { plural } from "../format.js";
import { diffBadge } from "../components/badges.js";
import { targetDiff } from "../compare.js";
import { dataTable, h, link, pageHeader, section, text } from "../html.js";
import { isLoaded, targetIds } from "../lookup.js";
import { getOwn } from "../../model/objects.js";
import { tr } from "../i18n.js";
import { hrefEvent, hrefTarget, hrefTargets } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

export function targetsView(data: SiteData, _route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  const ids = targetIds(data);
  const allFields = getOwn(data.model.targets, "all")?.schema ?? {};
  const table = dataTable({
    caption: tr("Targets"),
    headers: [
      tr("Target"),
      tr("Title"),
      tr("Common fields"),
      tr("Events"),
      ...(data.compare === undefined ? [] : [tr("Diff")]),
    ],
    rows: [
      [
        link(hrefTarget("all"), h("code", null, text("all"))),
        text(tr("Every target (shared layer)")),
        text(Object.keys(allFields).length),
        text(data.model.events.length),
        ...(data.compare === undefined
          ? []
          : [(() => {
              const change = targetDiff(data, "all");
              return change === undefined ? text("—") : diffBadge(change.status);
            })()]),
      ],
      ...ids.map((id) => {
        const config = getOwn(data.model.targets, id);
        return [
          link(hrefTarget(id), h("code", null, text(id))),
          text(config?.title ?? "—"),
          text(Object.keys(config?.schema ?? {}).length),
          text(getOwn(data.indexes.targetEvents, id)?.length ?? 0),
          ...(data.compare === undefined
            ? []
            : [(() => {
                const change = targetDiff(data, id);
                return change === undefined ? text("—") : diffBadge(change.status);
              })()]),
        ];
      }),
    ],
  });

  return h(
    "div",
    { class: "view view--targets" },
    pageHeader(tr("Targets"), tr("Common fields and settings per target, plus the events that cover each target.")),
    globalProblemsNotice(data),
    legacyNotice(
      data,
      tr("Targets and selector groups are not part of the opentp 0.7.4–0.9.x export. Raw payload keys are shown as written on each event; target coverage and shared fields are unavailable."),
    ),
    data.legacy
      ? null
      : h(
          "div",
          { class: "notice notice--info" },
          h(
            "p",
            null,
            text(
              tr("Target ids are observed in effectivePayload and spec.targets. Selector groups are not part of the generate json export."),
            ),
          ),
        ),
    data.legacy ? null : table,
    data.legacy
      ? null
      : h(
          "p",
          { class: "small muted" },
          text(tr("The all layer applies to every target; a target without a spec.targets entry can still be covered by events.")),
        ),
  );
}

export function targetDetailView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const id = route.id;
  if (data.legacy) {
    return h(
      "div",
      { class: "view view--target" },
      pageHeader(h("code", null, text(id)), tr("Target detail")),
      h("div", { class: "meta-row" }, link(hrefTargets(), text(tr("← All targets")))),
      legacyNotice(data, tr("Targets are not part of the opentp 0.7.4–0.9.x export; this page has no target settings or common fields to show.")),
    );
  }
  const config = getOwn(data.model.targets, id);
  const observed = id === "all" || targetIds(data).includes(id);
  if (config === undefined && !observed) return notFoundView(route);

  const fields = config?.schema ?? {};
  const change = data.compare === undefined ? undefined : targetDiff(data, id);
  const events =
    id === "all" ? data.model.events.map((event) => event.key) : getOwn(data.indexes.targetEvents, id) ?? [];

  return h(
    "div",
    { class: "view view--target" },
    pageHeader(h("code", null, text(id)), id === "all" ? tr("Shared common fields") : tr("Target detail")),
    h(
      "div",
      { class: "meta-row" },
      link(hrefTargets(), text(tr("← All targets"))),
      h("span", { class: "muted small" }, text(plural(events.length, "event"))),
      change === undefined ? null : diffBadge(change.status),
    ),
    globalProblemsNotice(data),
    config?.title === undefined ? null : h("p", { class: "lead" }, text(config.title)),
    config?.description === undefined ? null : h("p", null, text(config.description)),
    config === undefined
      ? h(
          "div",
          { class: "notice notice--warning" },
          h("p", null, text(tr("The export has no spec.targets entry for '{id}', but events cover this target.", { id }))),
        )
      : null,
    section(
      id === "all" ? tr("Common fields for every target") : tr("Common fields"),
      h("p", { class: "small muted" }, text(tr("As exported in spec.targets; catalog inheritance is not re-merged here."))),
      fieldTable(data, fields, {
        target: id === "all" ? "all" : id,
        sort: true,
        ...(change === undefined
          ? {}
          : { diff: { changes: change.fields, ...(change.before?.schema === undefined ? {} : { before: change.before.schema }) } }),
      }),
    ),
    section(
      id === "all" ? tr("Events using the all layer") : tr("Events covering this target"),
      events.length === 0
        ? h("p", { class: "muted" }, text(tr("No events.")))
        : h(
            "ul",
            { class: "ref-list" },
            events.map((key) => h("li", null, link(hrefEvent(key), h("code", null, text(key))))),
          ),
    ),
  );
}
