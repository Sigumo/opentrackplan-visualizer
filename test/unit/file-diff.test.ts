import { describe, expect, it } from "vitest";
import type { FileDiff } from "../../src/model/file-diff.js";
import { summarizeFileDiff } from "../../src/model/file-diff.js";
import { parseUnifiedPatch, sideBySide } from "../../src/viewer/line-diff.js";

const patch = [
  "diff --git a/events/a.yaml b/events/a.yaml",
  "--- a/events/a.yaml",
  "+++ b/events/a.yaml",
  "@@ -1,2 +1,2 @@",
  " event: a",
  "-old: value",
  "+new: value",
  "",
].join("\n");

describe("file diff model/render", () => {
  it("summarizes A/M/D/R statuses", () => {
    const files: FileDiff[] = [
      { status: "added", path: "a", patch: "" },
      { status: "modified", path: "b", patch: "" },
      { status: "deleted", path: "c", patch: "" },
      { status: "renamed", path: "d", oldPath: "e", patch: "" },
    ];
    expect(summarizeFileDiff(files)).toEqual({ added: 1, modified: 1, deleted: 1, renamed: 1 });
  });

  it("parses headers as context and +/- lines as changes", () => {
    const lines = parseUnifiedPatch(patch);
    expect(lines.map((line) => [line.kind, line.text])).toEqual([
      ["equal", "diff --git a/events/a.yaml b/events/a.yaml"],
      ["equal", "--- a/events/a.yaml"],
      ["equal", "+++ b/events/a.yaml"],
      ["equal", "@@ -1,2 +1,2 @@"],
      ["equal", "event: a"],
      ["removed", "old: value"],
      ["added", "new: value"],
    ]);
  });

  it("aligns file diff changes side-by-side", () => {
    const rows = sideBySide(parseUnifiedPatch(patch));
    expect(rows.some((row) => row.base?.text === "old: value" && row.current?.text === "new: value")).toBe(true);
  });
});
