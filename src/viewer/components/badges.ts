import type { LifecycleStatus } from "../../model/contract.js";
import type { DiagnosticSeverity } from "../../model/diagnostics.js";
import { lifecycleLabel, lifecycleTone } from "../format.js";
import { badge } from "../html.js";

export function lifecycleBadge(status: LifecycleStatus | undefined) {
  return badge(lifecycleLabel(status), lifecycleTone(status));
}

export function severityBadge(severity: DiagnosticSeverity) {
  return badge(severity === "error" ? "Error" : "Warning", severity === "error" ? "error" : "warning");
}
