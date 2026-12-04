/**
 * The contract of `opentp validate --json` (OpenTrackPlan 2026-09).
 *
 * Source of truth: architecture.md §3.2 and the reference CLI's JSON report:
 * `{ success, events, errors[], warnings[] }`, each entry
 * `{ event, path, message, severity, rule? }`.
 *
 * `event` is a display label, not necessarily a path: event problems use the path relative to the
 * events root, plan problems use `opentp.yaml` / `opentp.cli.yaml`, and dictionary problems use
 * `dictionaries/<file>` (see opentp docs "validate — JSON").
 */

export { ContractError } from "./parse-model.js";
import { ContractError } from "./parse-model.js";

export type DiagnosticSeverity = "error" | "warning";

/** Tool rules currently emitted by opentp: `overlap` and `unknownCheck`. */
export type DiagnosticRule = string;

export interface DiagnosticEntry {
  /** Display label of the file the problem belongs to (empty for a whole-file issue). */
  event: string;
  /** Path inside the file; an empty string for a whole-file problem. */
  path: string;
  message: string;
  severity: DiagnosticSeverity;
  /** Present for tool rules (for example `overlap`, `unknownCheck`). */
  rule?: DiagnosticRule;
}

export interface DiagnosticsReport {
  /** True when there are no errors (warnings are allowed). */
  success: boolean;
  /** Number of loaded event files. */
  events: number;
  errors: DiagnosticEntry[];
  warnings: DiagnosticEntry[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ContractError("expected an object", path);
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") throw new ContractError("expected a string", path);
  return value;
}

function parseEntry(value: unknown, path: string, expected: DiagnosticSeverity): DiagnosticEntry {
  const source = record(value, path);
  const severity = string(source["severity"], `${path}.severity`);
  if (severity !== "error" && severity !== "warning") {
    throw new ContractError(`unknown severity '${severity}'`, `${path}.severity`);
  }
  if (severity !== expected) {
    throw new ContractError(`expected severity '${expected}', got '${severity}'`, `${path}.severity`);
  }
  const entry: DiagnosticEntry = {
    event: string(source["event"], `${path}.event`),
    path: string(source["path"], `${path}.path`),
    message: string(source["message"], `${path}.message`),
    severity,
  };
  if (source["rule"] !== undefined) {
    entry.rule = string(source["rule"], `${path}.rule`);
  }
  return entry;
}

/** Validates and narrows a decoded `opentp validate --json` document. */
export function parseDiagnostics(value: unknown): DiagnosticsReport {
  const source = record(value, "$");
  const success = source["success"];
  if (typeof success !== "boolean") throw new ContractError("expected a boolean", "$.success");
  const events = source["events"];
  if (typeof events !== "number" || !Number.isInteger(events) || events < 0) {
    throw new ContractError("expected a non-negative integer", "$.events");
  }
  if (!Array.isArray(source["errors"])) throw new ContractError("expected an array", "$.errors");
  // opentp 0.7.4–0.9.x reports errors only: no `warnings` key at all.
  if (source["warnings"] !== undefined && !Array.isArray(source["warnings"])) {
    throw new ContractError("expected an array", "$.warnings");
  }
  const warnings = source["warnings"] === undefined ? [] : source["warnings"];
  return {
    success,
    events,
    errors: source["errors"].map((entry, index) =>
      parseEntry(entry, `$.errors[${index}]`, "error"),
    ),
    warnings: warnings.map((entry, index) =>
      parseEntry(entry, `$.warnings[${index}]`, "warning"),
    ),
  };
}

/** Convenience for an empty report (for example when validation could not run). */
export function emptyDiagnostics(): DiagnosticsReport {
  return { success: true, events: 0, errors: [], warnings: [] };
}
