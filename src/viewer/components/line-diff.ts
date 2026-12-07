import { h, text, type HtmlChild, type SafeHtml } from "../html.js";
import { tr } from "../i18n.js";
import { parseUnifiedPatch, sideBySide, type DiffLine } from "../line-diff.js";

function lineSign(line: DiffLine): string {
  return line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " ";
}

function unifiedView(lines: DiffLine[]): SafeHtml {
  return h(
    "div",
    { class: "diff-pane diff-pane--unified", "data-diff-pane": "unified" },
    lines.map((line) =>
      h(
        "div",
        { class: `diff-line diff-line--${line.kind}` },
        h("span", { class: "diff-sign", "aria-hidden": "true" }, text(lineSign(line))),
        h("code", null, text(line.text)),
      ),
    ),
  );
}

function sideCell(line: DiffLine | undefined): HtmlChild {
  if (line === undefined) return h("td", { class: "diff-cell diff-cell--empty" }, text(""));
  return h("td", { class: `diff-cell diff-cell--${line.kind}` }, h("code", null, text(line.text)));
}

function sideView(lines: DiffLine[]): SafeHtml {
  return h(
    "div",
    { class: "diff-pane diff-pane--side", "data-diff-pane": "side", hidden: true },
    h(
      "table",
      { class: "diff-side" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          h("th", { scope: "col" }, text(tr("Base"))),
          h("th", { scope: "col" }, text(tr("Current"))),
        ),
      ),
      h(
        "tbody",
        null,
        sideBySide(lines).map((row) =>
          h("tr", null, sideCell(row.base), sideCell(row.current)),
        ),
      ),
    ),
  );
}

/** Unified and side-by-side panes for one literal git patch; app.ts binds the global toggle. */
export function patchBlock(patch: string): SafeHtml {
  const lines = parseUnifiedPatch(patch);
  return h("div", { class: "diff-block" }, unifiedView(lines), sideView(lines));
}
