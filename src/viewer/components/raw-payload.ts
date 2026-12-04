import type { SiteDataLoaded } from "../../model/site.js";
import type { RawPayloadSection } from "../../model/raw-payload.js";
import { plural } from "../format.js";
import { badge, h, text, type HtmlChild } from "../html.js";
import { lifecycleBadge } from "./badges.js";
import { fieldTable } from "./field-table.js";

function versionedView(data: SiteDataLoaded, section: RawPayloadSection): HtmlChild {
  const versioned = section.versioned;
  if (versioned === undefined) return null;
  const aliases = Object.entries(versioned.aliases);
  return h(
    "div",
    null,
    h(
      "div",
      { class: "meta-row" },
      h("span", null, text("Current: "), h("code", null, text(versioned.current ?? "—"))),
      aliases.length === 0
        ? null
        : h(
            "span",
            { class: "small" },
            text(`Aliases: ${aliases.map(([alias, version]) => `${alias} → ${version}`).join(", ")}`),
          ),
    ),
    versioned.versions.length === 0
      ? h("p", { class: "muted" }, text("No version objects in this payload section."))
      : versioned.versions.map((version) =>
          h(
            "details",
            version.current ? { open: true } : null,
            h(
              "summary",
              null,
              text("Version "),
              h("code", null, text(version.key)),
              version.deprecated ? text(" ") : null,
              version.deprecated ? lifecycleBadge("deprecated") : null,
              text(` — ${plural(Object.keys(version.fields).length, "field")}`),
            ),
            fieldTable(data, version.fields, { sort: true }),
          ),
        ),
  );
}

/**
 * Renders the raw payload of a legacy event as structured sections. This is the event layer only:
 * opentp 0.7.4 does not export the merged `effectivePayload`.
 */
export function rawPayloadView(data: SiteDataLoaded, sections: RawPayloadSection[]): HtmlChild {
  if (sections.length === 0) {
    return h("p", { class: "muted" }, text("No payload sections could be read from the export."));
  }
  return h(
    "div",
    null,
    h(
      "p",
      { class: "small muted" },
      text(
        "Fields are shown exactly as written in the event layer. They are not merged with the catalog or common fields; that merged view requires effectivePayload, which this opentp version does not export.",
      ),
    ),
    sections.map((section) =>
      h(
        "section",
        { class: "target-block" },
        h(
          "h3",
          null,
          text(section.label),
          section.implicit ? text(" ") : null,
          section.implicit ? badge("implicit", "info") : null,
        ),
        section.fields === undefined
          ? versionedView(data, section)
          : fieldTable(data, section.fields, { sort: true }),
      ),
    ),
  );
}
