import type { LifecycleStatus } from "../../model/contract.js";
import type { DiagnosticSeverity } from "../../model/diagnostics.js";
import type { FileChangeStatus } from "../../model/file-diff.js";
import { lifecycleLabel, lifecycleTone, severityLabel } from "../format.js";
import { badge } from "../html.js";
import { tr } from "../i18n.js";

export function lifecycleBadge(status: LifecycleStatus | undefined) {
  return badge(lifecycleLabel(status), lifecycleTone(status));
}

export function severityBadge(severity: DiagnosticSeverity) {
  return badge(severityLabel(severity), severity === "error" ? "error" : "warning");
}

export function fileChangeBadge(status: FileChangeStatus) {
  const tone =
    status === "added"
      ? "ok"
      : status === "deleted"
        ? "error"
        : status === "renamed"
          ? "info"
          : "warning";
  return badge(tr(status), tone);
}
