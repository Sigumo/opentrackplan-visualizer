import type { SiteData } from "../../model/site.js";
import { summarizeFileDiff } from "../../model/file-diff.js";
import { fileChangeBadge } from "../components/badges.js";
import { patchBlock } from "../components/line-diff.js";
import { statsGrid } from "../components/stats.js";
import { code, h, pageHeader, section, text, type HtmlChild } from "../html.js";
import { tr } from "../i18n.js";
import type { Route } from "../router.js";
import { notFoundView } from "./not-found.js";

export function diffView(data: SiteData, _route: Route) {
  if (data.kind !== "loaded" || data.compare === undefined) return notFoundView(_route);
  const compare = data.compare;
  const counts = summarizeFileDiff(compare.files);
  const notes: HtmlChild[] = [
    h(
      "p",
      { class: "small muted" },
      text(
        tr(
          "Literal git diff of files inside the plan directory. Uncommitted working-tree changes are ignored; no YAML or model semantics are interpreted.",
        ),
      ),
    ),
  ];

  return h(
    "div",
    { class: "view view--diff", "data-diff-view": true },
    pageHeader(
      tr("Diff"),
      tr("File diff: HEAD vs merge-base with {branch}.", { branch: compare.branch }),
    ),
    h(
      "div",
      { class: "meta-row" },
      h("span", { class: "small muted" }, text(tr("HEAD"))),
      h("code", null, text(compare.headCommit.slice(0, 12))),
      h("span", { class: "small muted" }, text(tr("merge-base with {branch}", { branch: compare.branch }))),
      h("code", null, text(compare.baseCommit.slice(0, 12))),
    ),
    ...notes,
    statsGrid([
      { label: tr("Added"), value: counts.added, note: tr("files") },
      { label: tr("Modified"), value: counts.modified, note: tr("files") },
      { label: tr("Deleted"), value: counts.deleted, note: tr("files") },
      { label: tr("Renamed"), value: counts.renamed, note: tr("files") },
    ]),
    h(
      "div",
      { class: "diff-toolbar" },
      h(
        "p",
        { class: "small muted" },
        text(tr("Changed files: {count}.", { count: compare.files.length })),
      ),
      h(
        "button",
        { type: "button", "data-diff-mode-toggle": true, "aria-pressed": "false" },
        text(tr("Side-by-side")),
      ),
    ),
    section(
      tr("Changed files"),
      compare.files.length === 0
        ? h("p", { class: "muted" }, text(tr("No file changes.")))
        : compare.files.map((file) =>
            h(
              "article",
              { class: "diff-entry" },
              h(
                "header",
                { class: "diff-entry__header" },
                h("h3", null, code(file.path)),
                fileChangeBadge(file.status),
                file.oldPath === undefined
                  ? null
                  : h(
                      "span",
                      { class: "small muted" },
                      text(`${file.oldPath} → ${file.path}`),
                    ),
              ),
              patchBlock(file.patch),
            ),
          ),
    ),
  );
}
