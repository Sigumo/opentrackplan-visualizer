/**
 * The serializable document embedded in index.html. It contains the export model, the validation
 * report and the deterministic indexes. The browser viewer never receives Node-only objects.
 */

import { isLegacyPlan, type PlanModel } from "./contract.js";
import type { DiagnosticsReport } from "./diagnostics.js";
import type { PlanDiff } from "./diff.js";
import { buildIndexes, type PlanIndexes } from "./index.js";

export interface SiteError {
  title: string;
  message: string;
  /** Raw stderr from the failed subprocess, when there is any. */
  stderr?: string;
}

export interface TaxonomyValueSummary {
  /** The value as exported (usually a scalar). */
  value: unknown;
  /** Human-readable rendering, also used for sorting. */
  display: string;
  /** Events carrying this value (export order). */
  events: string[];
}

/**
 * Taxonomy as it can be observed in the export. `generate json` does not include the taxonomy
 * *definitions* from opentp.yaml, so this is values-per-field, not a schema view.
 */
export interface TaxonomyFieldSummary {
  name: string;
  values: TaxonomyValueSummary[];
  /** Events that carry this taxonomy field (export order). */
  events: string[];
}

export interface CompareSiteData {
  /** The branch passed to --compare. */
  branch: string;
  headCommit: string;
  baseCommit: string;
  /** The full baseline model, used for removed entities and before-values in the viewer. */
  baseline: PlanModel;
  baselineDiagnostics: DiagnosticsReport | null;
  diff: PlanDiff;
}

export interface SiteDataLoaded {
  kind: "loaded";
  title: string;
  generator: string;
  /** True for the reduced 0.7.4–0.9.x / 2026-01 export. */
  legacy: boolean;
  model: PlanModel;
  diagnostics: DiagnosticsReport | null;
  /** Set when the validation subprocess failed; the site still renders the model. */
  diagnosticsError?: SiteError;
  indexes: PlanIndexes;
  taxonomy: TaxonomyFieldSummary[];
  /** Present only in --compare mode. */
  compare?: CompareSiteData;
}

export interface SiteDataNotLoaded {
  kind: "not-loaded";
  title: string;
  generator: string;
  diagnostics: DiagnosticsReport | null;
  errors: SiteError[];
}

export type SiteData = SiteDataLoaded | SiteDataNotLoaded;

function stableValueKey(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) return `[${value.map(stableValueKey).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableValueKey(record[key])}`).join(",")}}`;
  }
  return `${typeof value}:${JSON.stringify(value)}`;
}

function displayValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Observed taxonomy values per field, sorted deterministically. */
export function summarizeTaxonomy(model: PlanModel): TaxonomyFieldSummary[] {
  const fields = new Map<
    string,
    {
      events: string[];
      values: Map<string, { value: unknown; display: string; events: string[] }>;
    }
  >();

  for (const event of model.events) {
    for (const [name, value] of Object.entries(event.taxonomy)) {
      let field = fields.get(name);
      if (field === undefined) {
        field = { events: [], values: new Map() };
        fields.set(name, field);
      }
      if (!field.events.includes(event.key)) field.events.push(event.key);
      const key = stableValueKey(value);
      let entry = field.values.get(key);
      if (entry === undefined) {
        entry = { value, display: displayValue(value), events: [] };
        field.values.set(key, entry);
      }
      if (!entry.events.includes(event.key)) entry.events.push(event.key);
    }
  }

  return [...fields.entries()]
    .map(([name, field]) => ({
      name,
      events: field.events,
      values: [...field.values.values()].sort(
        (a, b) => compareStrings(a.display, b.display) || compareStrings(stableValueKey(a.value), stableValueKey(b.value)),
      ),
    }))
    .sort((a, b) => compareStrings(a.name, b.name));
}

export interface BuildSiteDataInput {
  model: PlanModel | null;
  diagnostics: DiagnosticsReport | null;
  title: string;
  generator: string;
  /** For the not-loaded state; ignored when a model is present. */
  errors?: SiteError[];
  /** For the loaded state, when validation itself failed. */
  diagnosticsError?: SiteError;
  /** Present only in --compare mode, when both models were loaded. */
  compare?: CompareSiteData;
}

export function buildSiteData(input: BuildSiteDataInput): SiteData {
  if (input.model === null) {
    const errors = input.errors ?? [];
    return {
      kind: "not-loaded",
      title: input.title,
      generator: input.generator,
      diagnostics: input.diagnostics,
      errors: errors.length > 0 ? errors : [{ title: "Plan not loaded", message: "No plan model is available." }],
    };
  }

  const loaded: SiteDataLoaded = {
    kind: "loaded",
    title: input.title,
    generator: input.generator,
    legacy: isLegacyPlan(input.model),
    model: input.model,
    diagnostics: input.diagnostics,
    indexes: buildIndexes(input.model),
    taxonomy: summarizeTaxonomy(input.model),
  };
  if (input.diagnosticsError !== undefined) loaded.diagnosticsError = input.diagnosticsError;
  if (input.compare !== undefined) loaded.compare = input.compare;
  return loaded;
}
