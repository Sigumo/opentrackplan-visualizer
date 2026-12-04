import type { SiteData } from "../../model/site.js";
import { lifecycleBadge } from "../components/badges.js";
import { diagnosticsTable } from "../components/diagnostics.js";
import { fieldTable } from "../components/field-table.js";
import { rawPayloadView } from "../components/raw-payload.js";
import { formatValue, jsonPretty, plural } from "../format.js";
import { badge, dataTable, details, h, link, pageHeader, section, text, type HtmlChild, type HtmlInput } from "../html.js";
import { eventProblems, eventTargets, findEvent, isLoaded } from "../lookup.js";
import { describeRawPayload } from "../../model/raw-payload.js";
import { getOwn } from "../../model/objects.js";
import { hrefEvent, hrefEvents, hrefTaxonomyField } from "../router.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";
import { notLoadedView } from "./not-loaded.js";

export function eventDetailView(data: SiteData, route: Route) {
  if (!isLoaded(data)) return notLoadedView(data);
  if (route.id === undefined) return notFoundView(route);
  const event = findEvent(data, route.id);
  if (event === undefined) return notFoundView(route);

  const parts: HtmlChild[] = [
    pageHeader(h("code", null, text(event.key)), "Event detail"),
    h(
      "div",
      { class: "meta-row" },
      lifecycleBadge(event.lifecycle?.status),
      data.legacy
        ? badge(`legacy export ${data.model.opentp}`, "warning")
        : h(
            "span",
            { class: "muted small" },
            text(`${plural(eventTargets(event).length, "target")}: ${eventTargets(event).join(", ")}`),
          ),
      link(hrefEvents(), text("← All events")),
    ),
  ];
  if (data.legacy) {
    parts.push(
      h(
        "div",
        { class: "notice notice--info" },
        h(
          "p",
          null,
          text(
            "The legacy 2026-01 export contains the event payload as written, not the merged effectivePayload. This page shows the raw event layer; catalog/common merging, target coverage and aliases/ignore are unavailable in this export.",
          ),
        ),
      ),
    );
  }

  const lifecycle = event.lifecycle;
  if (lifecycle !== undefined) {
    const entries: HtmlChild[] = [];
    if (lifecycle.deprecatedAt !== undefined) entries.push(h("p", null, text(`Deprecated at: ${lifecycle.deprecatedAt}`)));
    if (lifecycle.deprecatedReason !== undefined) entries.push(h("p", null, text(lifecycle.deprecatedReason)));
    if (lifecycle.replacedBy !== undefined) {
      const replacement = findEvent(data, lifecycle.replacedBy);
      entries.push(
        h(
          "p",
          null,
          text("Replaced by: "),
          replacement === undefined
            ? h("code", null, text(lifecycle.replacedBy))
            : link(hrefEvent(replacement.key), h("code", null, text(lifecycle.replacedBy))),
        ),
      );
    }
    if (entries.length > 0) parts.push(section("Lifecycle", entries));
  }

  if (event.aliases !== undefined && event.aliases.length > 0) {
    parts.push(
      section(
        "Aliases",
        dataTable({
          caption: "Event aliases",
          headers: ["Alias key", "Deprecated", "Reason / date"],
          rows: event.aliases.map((alias) => [
            h("code", null, text(alias.key)),
            alias.deprecated === undefined ? text("—") : text("yes"),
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
        "Ignore entries",
        dataTable({
          caption: "Ignored checks",
          headers: ["Path", "Reason"],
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
        `Problems (${problems.length})`,
        h("p", { class: "small muted" }, text("Diagnostics whose label matches this event.")),
        diagnosticsTable(data, problems),
      ),
    );
  }

  const taxonomyEntries = Object.entries(event.taxonomy);
  parts.push(
    section(
      "Taxonomy",
      taxonomyEntries.length === 0
        ? h("p", { class: "muted" }, text("No taxonomy values."))
        : dataTable({
            caption: "Resolved taxonomy values",
            headers: ["Field", "Value"],
            rows: taxonomyEntries.map(([name, value]) => [
              link(hrefTaxonomyField(name), h("code", null, text(name))),
              text(formatValue(value)),
            ]),
          }),
    ),
  );

  parts.push(
    section(
      "Payload (as written)",
      data.legacy
        ? rawPayloadView(data, describeRawPayload(event.payload))
        : h("p", { class: "small muted" }, text("Shown verbatim from the export; selectors, aliases and $ref are not resolved here.")),
      details("Show raw payload JSON", h("pre", { class: "output", tabindex: "0" }, text(jsonPretty(event.payload)))),
    ),
  );

  const targets = Object.entries(event.effectivePayload);
  if (targets.length === 0) {
    parts.push(
      section(
        "Effective payload",
        h(
          "div",
          { class: "notice notice--warning" },
          h(
            "p",
            null,
            text(
              "This export has no effectivePayload. Merged per-target/per-version fields are not available; the structured payload above is the event layer exactly as written.",
            ),
          ),
        ),
      ),
    );
    return h("div", { class: "view view--event" }, parts);
  }
  parts.push(
    section(
      "Effective payload",
      h(
        "p",
        { class: "small muted" },
        text("Merged fields per target and version, exactly as exported in effectivePayload."),
      ),
      targets.length === 0
        ? h("p", { class: "muted" }, text("No targets."))
        : targets.map(([target, payload]) => {
            const targetConfig = getOwn(data.model.targets, target);
            const targetTitle =
              targetConfig?.title === undefined ? target : `${target} — ${targetConfig.title}`;
            const body: HtmlInput[] = [];
            if (payload.versions === undefined) {
              body.push(fieldTable(data, payload.fields, { target }));
            } else {
              body.push(
                h(
                  "div",
                  { class: "meta-row" },
                  h("span", null, text("Current: "), h("code", null, text(payload.current ?? "—"))),
                  payload.aliases === undefined || Object.keys(payload.aliases).length === 0
                    ? null
                    : h(
                        "span",
                        { class: "small" },
                        text(
                          `Aliases: ${Object.entries(payload.aliases)
                            .map(([alias, version]) => `${alias} → ${version}`)
                            .join(", ")}`,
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
                      text("Version "),
                      h("code", null, text(version)),
                      definition.deprecated === true ? text(" ") : null,
                      definition.deprecated === true ? lifecycleBadge("deprecated") : null,
                      text(` — ${plural(Object.keys(definition.fields).length, "field")}`),
                    ),
                    fieldTable(data, definition.fields, { target }),
                    version === payload.current,
                  ),
                ),
              );
            }
            return h(
              "section",
              { class: "target-block" },
              h("h3", null, text(`Target ${targetTitle}`)),
              body,
            );
          }),
    ),
  );

  return h("div", { class: "view view--event" }, parts);
}
