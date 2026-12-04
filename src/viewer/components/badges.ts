import type { LifecycleStatus } from "../../model/contract.js";
import type { DiagnosticSeverity } from "../../model/diagnostics.js";
import type { ChangeStatus } from "../../model/diff.js";
import { lifecycleLabel, lifecycleTone, severityLabel } from "../format.js";
import { badge, h, text } from "../html.js";
import { tr } from "../i18n.js";

export function lifecycleBadge(status: LifecycleStatus | undefined) {
  return badge(lifecycleLabel(status), lifecycleTone(status));
}

export function severityBadge(severity: DiagnosticSeverity) {
  return badge(severityLabel(severity), severity === "error" ? "error" : "warning");
}

export function diffBadge(status: ChangeStatus) {
  const tone = status === "added" ? "ok" : status === "removed" ? "error" : "warning";
  return badge(tr(status), tone);
}

/** Compact +/−/~ markers used inside field and value tables. */
export function diffMarker(status: ChangeStatus) {
  const symbol = status === "added" ? "+" : status === "removed" ? "−" : "~";
  const title =
    status === "added"
      ? tr("Added in this branch")
      : status === "removed"
        ? tr("Removed in this branch")
        : tr("Changed in this branch");
  return h(
    "span",
    {
      class: `diff-marker diff-marker--${status}`,
      title,
      "aria-label": title,
    },
    text(symbol),
  );
}
