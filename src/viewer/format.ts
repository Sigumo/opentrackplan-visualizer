/** Human-readable formatting for exported plan data. Pure functions; unit-tested. */

import type {
  ChecksMap,
  Field,
  FieldPolicy,
  FieldValue,
  LifecycleStatus,
  ScalarValue,
} from "../model/contract.js";
import { pluralUnit, tr } from "./i18n.js";

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function formatValue(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => formatValue(item)).join(", ");
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatFieldValue(value: FieldValue | undefined): string {
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.map((item) => formatValue(item)).join(", ");
  return formatValue(value);
}

export function jsonPretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The effective type, including array element type. */
export function fieldType(field: Field): string {
  const type = field.type ?? tr("unknown");
  if (type === "array" && field.items?.type !== undefined) return `array<${field.items.type}>`;
  return type;
}

export function arrayItemConstraints(field: Field): string[] {
  const items = field.items;
  if (items === undefined) return [];
  const out: string[] = [];
  if (items.enum !== undefined) out.push(`items enum: ${items.enum.map((value) => formatValue(value)).join(", ")}`);
  if (items.dict !== undefined) out.push(`items dict: ${items.dict}`);
  for (const [key, value] of Object.entries({
    minLength: items.minLength,
    maxLength: items.maxLength,
    pattern: items.pattern,
    format: items.format,
    minimum: items.minimum,
    maximum: items.maximum,
    exclusiveMinimum: items.exclusiveMinimum,
    exclusiveMaximum: items.exclusiveMaximum,
    multipleOf: items.multipleOf,
  })) {
    if (value !== undefined) out.push(`items.${key}: ${String(value)}`);
  }
  for (const id of Object.keys(items.checks ?? {})) out.push(`items check: ${id}`);
  return out;
}

/** Constraints and array keywords, in a stable human-readable order. */
export function fieldConstraints(field: Field): string[] {
  const out: string[] = [];
  const ordered: Array<[string, string | number | boolean | undefined]> = [
    ["minLength", field.minLength],
    ["maxLength", field.maxLength],
    ["pattern", field.pattern],
    ["format", field.format],
    ["minimum", field.minimum],
    ["maximum", field.maximum],
    ["exclusiveMinimum", field.exclusiveMinimum],
    ["exclusiveMaximum", field.exclusiveMaximum],
    ["multipleOf", field.multipleOf],
    ["minItems", field.minItems],
    ["maxItems", field.maxItems],
    ["uniqueItems", field.uniqueItems],
  ];
  for (const [name, value] of ordered) {
    if (value !== undefined) out.push(`${name}: ${String(value)}`);
  }
  out.push(...arrayItemConstraints(field));
  return out;
}

export function fieldPresence(field: Field): string[] {
  const out: string[] = [];
  if (field.value !== undefined) {
    out.push(tr("value: {value}", { value: formatFieldValue(field.value) }));
  }
  if (field.required === true) out.push(tr("required: true"));
  if (field.required === false) out.push(tr("required: false"));
  if (field.valueRequired === true) out.push(tr("valueRequired: true"));
  if (field.policy !== undefined) out.push(tr("policy: {policy}", { policy: field.policy }));
  return out;
}

export function policyLabel(policy: FieldPolicy | undefined): string {
  return policy === undefined ? "—" : policy;
}

/** Modern field checks plus the 2026-01 tooling checks under `x-opentp.checks`. */
export function mergedFieldChecks(field: Field): ChecksMap {
  return { ...(field["x-opentp"]?.checks ?? {}), ...(field.checks ?? {}) };
}

export function fieldRole(field: Field): string | undefined {
  const role = field["x-opentp"]?.role;
  return typeof role === "string" ? role : undefined;
}

export function checksLabel(checks: ChecksMap | undefined): string[] {
  if (checks === undefined) return [];
  return Object.entries(checks).map(([id, params]) => {
    if (params === true) return id;
    if (params === false) return `${id}: false`;
    return `${id}: ${formatValue(params)}`;
  });
}

export interface PiiSummary {
  kind?: string;
  masker?: string;
  extra: Array<[string, string]>;
}

export function piiSummary(field: Field): PiiSummary | null {
  const pii = field.pii;
  if (pii === undefined) return null;
  const extra: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(pii)) {
    if (key === "kind" || key === "masker") continue;
    extra.push([key, formatValue(value)]);
  }
  const summary: PiiSummary = { extra };
  if (typeof pii.kind === "string") summary.kind = pii.kind;
  if (typeof pii.masker === "string") summary.masker = pii.masker;
  return summary;
}

export function lifecycleLabel(status: LifecycleStatus | undefined): string {
  return status ?? tr("unspecified");
}

export type Tone = "neutral" | "ok" | "warning" | "error" | "info";

export function lifecycleTone(status: LifecycleStatus | undefined): Tone {
  switch (status) {
    case "active":
      return "ok";
    case "deprecated":
      return "warning";
    case "draft":
      return "info";
    default:
      return "neutral";
  }
}

export function severityLabel(severity: "error" | "warning"): string {
  return severity === "error" ? tr("Error") : tr("Warning");
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return pluralUnit(count, singular, pluralForm);
}

export function scalarList(values: ScalarValue[] | undefined): string {
  return values === undefined ? "" : values.map((value) => formatValue(value)).join(", ");
}

/** Sorts object entries by key without relying on locale. */
export function sortedEntries<T>(record: Record<string, T>): Array<[string, T]> {
  return Object.entries(record).sort(([a], [b]) => compareStrings(a, b));
}

export function quoteCode(value: unknown): string {
  return `\`${formatValue(value)}\``;
}
