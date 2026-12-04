/** Read-only lookups and diagnostic-to-entity matching. Pure functions over `SiteData`. */

import type { DiagnosticEntry } from "../model/diagnostics.js";
import type { Field, PlanEvent } from "../model/contract.js";
import type { SiteData, SiteDataLoaded } from "../model/site.js";
import { getOwn, hasOwn } from "../model/objects.js";
import { rawFieldNames } from "../model/raw-payload.js";
import { compareStrings } from "./format.js";

export function isLoaded(data: SiteData): data is SiteDataLoaded {
  return data.kind === "loaded";
}

export function diagnosticsOf(data: SiteData): DiagnosticEntry[] {
  return [...(data.diagnostics?.errors ?? []), ...(data.diagnostics?.warnings ?? [])];
}

export function findEvent(data: SiteDataLoaded, key: string): PlanEvent | undefined {
  return data.model.events.find((event) => event.key === key);
}

export function dictionaryNames(data: SiteDataLoaded): string[] {
  return Object.keys(data.model.dictionaries).sort(compareStrings);
}

export function catalogNames(data: SiteDataLoaded): string[] {
  return Object.keys(data.model.catalog).sort(compareStrings);
}

export function checkIds(data: SiteDataLoaded): string[] {
  return [...new Set([...Object.keys(data.model.checks), ...Object.keys(data.indexes.checkUsage)])].sort(
    compareStrings,
  );
}

export function targetIds(data: SiteDataLoaded): string[] {
  return data.indexes.targetIds;
}

export interface FieldDefinitionRef {
  kind: "catalog" | "target";
  name: string;
  target?: string;
  field: Field;
}

/** Every exported definition of a field: the catalog and the common-field layers. */
export function fieldDefinitions(data: SiteDataLoaded, name: string): FieldDefinitionRef[] {
  const out: FieldDefinitionRef[] = [];
  const catalogField = getOwn(data.model.catalog, name);
  if (catalogField !== undefined) out.push({ kind: "catalog", name, field: catalogField });
  for (const [target, config] of Object.entries(data.model.targets)) {
    const field = getOwn(config.schema, name);
    if (field !== undefined) out.push({ kind: "target", name, target, field });
  }
  return out;
}

export function hasCatalogField(data: SiteDataLoaded, name: string): boolean {
  return hasOwn(data.model.catalog, name);
}

function eventMatchesEntry(event: PlanEvent, entry: DiagnosticEntry): boolean {
  if (entry.event === event.key) return true;
  if (event.path !== undefined && entry.event === event.path) return true;
  return false;
}

/** Diagnostics attributed to an event (key match, or an optional exported path). */
export function eventProblems(data: SiteData, event: PlanEvent): DiagnosticEntry[] {
  return diagnosticsOf(data).filter((entry) => eventMatchesEntry(event, entry));
}

export function eventProblemCount(data: SiteData, event: PlanEvent): number {
  return eventProblems(data, event).length;
}

function dictionaryLabel(name: string): string[] {
  return [`dictionaries/${name}.yaml`, `dictionaries/${name}.yml`];
}

export function dictionaryProblems(data: SiteData, name: string): DiagnosticEntry[] {
  const labels = new Set(dictionaryLabel(name));
  return diagnosticsOf(data).filter((entry) => labels.has(entry.event));
}

export function checkProblems(data: SiteData, id: string): DiagnosticEntry[] {
  return diagnosticsOf(data).filter(
    (entry) => entry.path === id || entry.path.endsWith(`.${id}`) || entry.path.includes(`.checks.${id}`),
  );
}

export function globalProblems(data: SiteData): DiagnosticEntry[] {
  return diagnosticsOf(data).filter(
    (entry) => entry.event === "opentp.yaml" || entry.event === "opentp.cli.yaml",
  );
}

/**
 * Diagnostics that cannot be linked to an exported entity. Event problems are labelled by file
 * path, which `generate json` does not export; they remain here unless the model carries a path.
 */
export function unmappedProblems(data: SiteData): DiagnosticEntry[] {
  if (data.kind !== "loaded") return [];
  const eventKeys = new Set<string>();
  const paths = new Set<string>();
  for (const event of data.model.events) {
    eventKeys.add(event.key);
    if (event.path !== undefined) paths.add(event.path);
  }
  const dictionaryLabels = new Set(
    Object.keys(data.model.dictionaries).flatMap((name) => dictionaryLabel(name)),
  );
  return diagnosticsOf(data).filter(
    (entry) =>
      entry.event !== "opentp.yaml" &&
      entry.event !== "opentp.cli.yaml" &&
      !eventKeys.has(entry.event) &&
      !paths.has(entry.event) &&
      !dictionaryLabels.has(entry.event),
  );
}

export function anyErrors(data: SiteData): number {
  return data.diagnostics?.errors.length ?? 0;
}

export function anyWarnings(data: SiteData): number {
  return data.diagnostics?.warnings.length ?? 0;
}

/** Targets covered by an event, in export order (`all` is not a target id). */
export function eventTargets(event: PlanEvent): string[] {
  return Object.keys(event.effectivePayload).filter((target) => target !== "all");
}

/** Names of all effective fields of an event, across targets and versions. */
export function fieldNamesOfEvent(event: PlanEvent): string[] {
  if (Object.keys(event.effectivePayload).length === 0) return rawFieldNames(event.payload);
  const names = new Set<string>();
  for (const payload of Object.values(event.effectivePayload)) {
    if (payload.versions !== undefined) {
      for (const version of Object.values(payload.versions)) {
        for (const name of Object.keys(version.fields)) names.add(name);
      }
    } else {
      for (const name of Object.keys(payload.fields)) names.add(name);
    }
  }
  return [...names];
}
