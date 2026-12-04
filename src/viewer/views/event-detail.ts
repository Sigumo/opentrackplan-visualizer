import type { SiteData } from "../../model/site.js";
import { diffBadge, lifecycleBadge } from "../components/badges.js";
import { diagnosticsTable } from "../components/diagnostics.js";
import { fieldTable } from "../components/field-table.js";
import { rawPayloadView } from "../components/raw-payload.js";
import { formatValue, jsonPretty, plural } from "../format.js";
import { badge, dataTable, details, h, link, pageHeader, section, text, type HtmlChild, type HtmlInput } from "../html.js";
import { eventProblems, eventTargets, findEvent, isLoaded } from "../lookup.js";
import { describeRawPayload } from "../../model/raw-payload.js";
import { getOwn } from "../../model/objects.js";
import { tr } from "../i18n.js";
import { eventDiff } from "../compare.js";
import type { EventDiff } from "../../model/diff.js";
import { hrefEvent, hrefEvents, hrefTaxonomyField } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

function renderChangeValue(value: unknown): HtmlChild {
  return value === undefined ? text("—") : text(formatValue(value));
}

function eventCompareDetails(change: EventDiff): HtmlChild {
  const parts: HtmlChild[] = [];
  if (change.taxonomy.length > 0) {
    parts.push(
      h("h3", null, text(tr("Taxonomy changes"))),
      dataTable({
        caption: tr("Taxonomy changes"),
        headers: [tr("Field"), tr("Status"), tr("Before"), tr("After")],
        rows: change.taxonomy.map((entry) => [
          h("code", null, text(entry.name)),
          diffBadge(entry.status),
          renderChangeValue(entry.before),
          renderChangeValue(entry.after),
        ]),
      }),
    );
  }
  if (change.lifecycle !== undefined) {
    parts.push(
      h("h3", null, text(tr("Lifecycle changes"))),
      details(
        tr("Before / after"),
        h(
          "div",
          { class: "diff-json" },
          h("h3", null, text(tr("Before"))),
          h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.lifecycle.before ?? {}))),
          h("h3", null, text(tr("After"))),
          h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.lifecycle.after ?? {}))),
        ),
      ),
    );
  }
  if (change.payload !== undefined) {
    parts.push(
      h("h3", null, text(tr("Payload changes"))),
      details(
        tr("Before / after"),
        h(
          "div",
          { class: "diff-json" },
          h("h3", null, text(tr("Before"))),
          h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.payload.before ?? {}))),
          h("h3", null, text(tr("After"))),
          h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(change.payload.after ?? {}))),
        ),
      ),
    );
  }
  if (change.effectivePayload.length > 0) {
    parts.push(
      h(
        "p",
        { class: "small muted" },
        text(
          tr("Effective payload changes: {count}.", {
            count: plural(change.effectivePayload.length, "target"),
          }),
        ),
      ),
    );
  }
  if (parts.length === 0) parts.push(h("p", { class: "muted" }, text(tr("Modified"))));
  return h("div", null, parts);
}

export function eventDetailView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const event = findEvent(data, route.id);
  if (event === undefined) return notFoundView(route);
  const change = data.compare === undefined ? undefined : eventDiff(data, event.key);

  const parts: HtmlChild[] = [
    pageHeader(h("code", null, text(event.key)), tr("Event detail")),
    h(
      "div",
      { class: "meta-row" },
      lifecycleBadge(event.lifecycle?.status),
      change === undefined ? null : diffBadge(change.status),
      data.legacy
        ? badge(tr("legacy export {format}", { format: data.model.opentp }), "warning")
        : h(
            "span",
            { class: "muted small" },
            text(tr("{targets}: {list}", { targets: plural(eventTargets(event).length, "target"), list: eventTargets(event).join(", ") })),
          ),
      link(hrefEvents(), text(tr("← All events"))),
    ),
  ];
  if (change !== undefined && change.status === "modified") {
    parts.push(section(tr("Changes in this branch"), eventCompareDetails(change)));
  }

  if (data.legacy) {
    parts.push(
      h(
        "div",
        { class: "notice notice--info" },
        h(
          "p",
          null,
          text(
            tr(
              "The legacy 2026-01 export contains the event payload as written, not the merged effectivePayload. This page shows the raw event layer; catalog/common merging, target coverage and aliases/ignore are unavailable in this export.",
            ),
          ),
        ),
      ),
    );
  }

  const lifecycle = event.lifecycle;
  if (lifecycle !== undefined) {
    const entries: HtmlChild[] = [];
    if (lifecycle.deprecatedAt !== undefined) entries.push(h("p", null, text(tr("Deprecated at: {date}", { date: lifecycle.deprecatedAt }))));
    if (lifecycle.deprecatedReason !== undefined) entries.push(h("p", null, text(lifecycle.deprecatedReason)));
    if (lifecycle.replacedBy !== undefined) {
      const replacement = findEvent(data, lifecycle.replacedBy);
      entries.push(
        h(
          "p",
          null,
          text(tr("Replaced by: ")),
          replacement === undefined
            ? h("code", null, text(lifecycle.replacedBy))
            : link(hrefEvent(replacement.key), h("code", null, text(lifecycle.replacedBy))),
        ),
      );
    }
    if (entries.length > 0) parts.push(section(tr("Lifecycle"), entries));
  }

  if (event.aliases !== undefined && event.aliases.length > 0) {
    parts.push(
      section(
        tr("Aliases"),
        dataTable({
          caption: tr("Event aliases"),
          headers: [tr("Alias key"), tr("Deprecated"), tr("Reason / date")],
          rows: event.aliases.map((alias) => [
            h("code", null, text(alias.key)),
            alias.deprecated === undefined ? text("—") : text(tr("yes")),
            alias.deprecated === undefined
              ? text("—")
              : text(
                  [alias.deprecated.reason, alias.deprecated.date].filter((value) => value !== undefined).join(" · "),
                ),
          ]),
        }),
      ),
    );
  }

  if (event.ignore !== undefined && event.ignore.length > 0) {
    parts.push(
      section(
        tr("Ignore entries"),
        dataTable({
          caption: tr("Ignored checks"),
          headers: [tr("Path"), tr("Reason")],
          rows: event.ignore.map((entry) => [
            h("code", null, text(entry.path)),
            entry.reason === undefined ? text("—") : text(entry.reason),
          ]),
        }),
      ),
    );
  }

  const problems = eventProblems(data, event);
  if (problems.length > 0) {
    parts.push(
      section(
        tr("Problems ({count})", { count: problems.length }),
        h("p", { class: "small muted" }, text(tr("Diagnostics whose label matches this event."))),
        diagnosticsTable(data, problems),
      ),
    );
  }

  const taxonomyEntries = Object.entries(event.taxonomy);
  parts.push(
    section(
      tr("Taxonomy"),
      taxonomyEntries.length === 0
        ? h("p", { class: "muted" }, text(tr("No taxonomy values.")))
        : dataTable({
            caption: tr("Resolved taxonomy values"),
            headers: [tr("Field"), tr("Value")],
            rows: taxonomyEntries.map(([name, value]) => [
              link(hrefTaxonomyField(name), h("code", null, text(name))),
              text(formatValue(value)),
            ]),
          }),
    ),
  );

  parts.push(
    section(
      tr("Payload (as written)"),
      data.legacy
        ? rawPayloadView(data, describeRawPayload(event.payload))
        : h(
            "p",
            { class: "small muted" },
            text(tr("Shown verbatim from the export; selectors, aliases and $ref are not resolved here.")),
          ),
      details(
        tr("Show raw payload JSON"),
        h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(event.payload))),
      ),
    ),
  );

  const targets = Object.entries(event.effectivePayload);
  if (targets.length === 0) {
    parts.push(
      section(
        tr("Effective payload"),
        h(
          "div",
          { class: "notice notice--warning" },
          h(
            "p",
            null,
            text(
              tr(
                "This export has no effectivePayload. Merged per-target/per-version fields are not available; the structured payload above is the event layer exactly as written.",
              ),
            ),
          ),
        ),
      ),
    );
    return h("div", { class: "view view--event" }, parts);
  }
  parts.push(
    section(
      tr("Effective payload"),
      h(
        "p",
        { class: "small muted" },
        text(tr("Merged fields per target and version, exactly as exported in effectivePayload.")),
      ),
      targets.length === 0
        ? h("p", { class: "muted" }, text(tr("No targets.")))
        : targets.map(([target, payload]) => {
            const targetConfig = getOwn(data.model.targets, target);
            const targetTitle =
              targetConfig?.title === undefined ? target : `${target} — ${targetConfig.title}`;
            const body: HtmlInput[] = [];
            const targetChange = change?.effectivePayload.find((entry) => entry.target === target);
            if (payload.versions === undefined) {
              body.push(
                fieldTable(data, payload.fields, {
                  target,
                  ...(targetChange === undefined
                    ? {}
                    : {
                        diff: {
                          changes: targetChange.fields,
                          ...(targetChange.before === undefined ? {} : { before: targetChange.before.fields }),
                        },
                      }),
                }),
              );
            } else {
              body.push(
                h(
                  "div",
                  { class: "meta-row" },
                  h("span", null, text(tr("Current: ")), h("code", null, text(payload.current ?? "—"))),
                  payload.aliases === undefined || Object.keys(payload.aliases).length === 0
                    ? null
                    : h(
                        "span",
                        { class: "small" },
                        text(
                          tr("Aliases: {list}", {
                            list: Object.entries(payload.aliases)
                              .map(([alias, version]) => `${alias} → ${version}`)
                              .join(", "),
                          }),
                        ),
                      ),
                ),
              );
              body.push(
                Object.entries(payload.versions).map(([version, definition]) =>
                  details(
                    h(
                      "span",
                      null,
                      text(tr("Version ")),
                      h("code", null, text(version)),
                      definition.deprecated === true ? text(" ") : null,
                      definition.deprecated === true ? lifecycleBadge("deprecated") : null,
                      text(tr(" — {fields}", { fields: plural(Object.keys(definition.fields).length, "field") })),
                    ),
                    fieldTable(data, definition.fields, {
                      target,
                      ...(targetChange === undefined
                        ? {}
                        : (() => {
                            const versionChange = targetChange.versions.find(
                              (entry) => entry.version === version,
                            );
                            return versionChange === undefined
                              ? {}
                              : {
                                  diff: {
                                    changes: versionChange.fields,
                                    ...(versionChange.before === undefined
                                      ? {}
                                      : { before: versionChange.before.fields }),
                                  },
                                };
                          })()),
                    }),
                    version === payload.current,
                  ),
                ),
              );
            }
            return h(
              "section",
              { class: "target-block" },
              h("h3", null, text(tr("Target {name}", { name: targetTitle }))),
              body,
            );
          }),
    ),
  );

  return h("div", { class: "view view--event" }, parts);
}
