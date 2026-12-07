import { describe, expect, it } from "vitest";
import type { FileDiff } from "../../src/model/file-diff.js";
import { buildSiteData } from "../../src/model/site.js";
import { parseHash } from "../../src/viewer/router.js";
import { diffView } from "../../src/viewer/views/diff.js";
import { loadDiagnostics, loadModel } from "../helpers.js";

function fixture() {
  const files: FileDiff[] = [
    {
      status: "modified",
      path: "events/keep.yaml",
      patch: [
        "diff --git a/events/keep.yaml b/events/keep.yaml",
        "index 1111111..2222222 100644",
        "--- a/events/keep.yaml",
        "+++ b/events/keep.yaml",
        "@@ -1,2 +1,2 @@",
        " event: keep",
        "-old: value",
        "+new: value",
        "",
      ].join("\n"),
    },
    {
      status: "added",
      path: "events/added.yaml",
      patch: [
        "diff --git a/events/added.yaml b/events/added.yaml",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/events/added.yaml",
        "@@ -0,0 +1 @@",
        "+event: added",
        "",
      ].join("\n"),
    },
    {
      status: "deleted",
      path: "events/deleted.yaml",
      patch: [
        "diff --git a/events/deleted.yaml b/events/deleted.yaml",
        "deleted file mode 100644",
        "--- a/events/deleted.yaml",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-event: deleted",
        "",
      ].join("\n"),
    },
    {
      status: "renamed",
      path: "events/renamed.yaml",
      oldPath: "events/old.yaml",
      patch: [
        "diff --git a/events/old.yaml b/events/renamed.yaml",
        "similarity index 90%",
        "rename from events/old.yaml",
        "rename to events/renamed.yaml",
        "",
      ].join("\n"),
    },
  ];
  return buildSiteData({
    model: loadModel(),
    diagnostics: loadDiagnostics(),
    title: "File Diff Fixture",
    generator: "opentrackplan-visualizer 0.3.2",
    compare: {
      branch: "base",
      headCommit: "1111111111111111111111111111111111111111",
      baseCommit: "2222222222222222222222222222222222222222",
      files,
    },
  });
}

describe("file diff snapshots", () => {
  it("keeps the literal file diff data deterministic", () => {
    const data = fixture();
    expect(data.kind).toBe("loaded");
    if (data.kind !== "loaded") return;
    expect(data.compare?.files).toMatchSnapshot();
  });

  it("renders the file-oriented Diff view", () => {
    expect(diffView(fixture(), parseHash("#/diff")).toString()).toMatchSnapshot();
  });
});
