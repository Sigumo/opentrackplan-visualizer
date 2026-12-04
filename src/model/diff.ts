/**
 * Structural diff of two exported PlanModels (ADR-011).
 *
 * The only input is `opentp generate json`; neither side is parsed from YAML and no merge or
 * validation semantics are reimplemented. Object maps are key-sorted and arrays retain their
 * exported order, so the same models always produce the same diff. For legacy 2026-01 models,
 * catalog/targets/checks/effectivePayload are not exported and therefore are not compared.
 */

import {
  isLegacyPlan,
  type DictionaryValue,
  type EffectivePayload,
  type EffectiveTargetPayload,
  type EffectiveVersion,
  type EventAlias,
  type EventLifecycle,
  type EventPayload,
  type Field,
  type FieldMap,
  type IgnoreCheck,
  type PlanEvent,
  type PlanModel,
  type PortableCheck,
  type TargetConfig,
} from "./contract.js";

export type ChangeStatus = "added" | "removed" | "modified";

export interface ValueChange<T> {
  status: ChangeStatus;
  before?: T;
  after?: T;
}

export interface NamedValueChange<T = unknown> extends ValueChange<T> {
  name: string;
}

export interface FieldChange {
  name: string;
  status: ChangeStatus;
  before?: Field;
  after?: Field;
}

export interface EffectiveVersionDiff {
  version: string;
  status: ChangeStatus;
  before?: EffectiveVersion;
  after?: EffectiveVersion;
  fields: FieldChange[];
  deprecated?: ValueChange<boolean | undefined>;
}

export interface EffectiveTargetDiff {
  target: string;
  status: ChangeStatus;
  before?: EffectiveTargetPayload;
  after?: EffectiveTargetPayload;
  fields: FieldChange[];
  current?: ValueChange<string | undefined>;
  aliases?: ValueChange<Record<string, string> | undefined>;
  versions: EffectiveVersionDiff[];
}

export interface EventDiff {
  key: string;
  status: ChangeStatus;
  before?: PlanEvent;
  after?: PlanEvent;
  taxonomy: NamedValueChange[];
  lifecycle?: ValueChange<EventLifecycle | undefined>;
  payload?: ValueChange<EventPayload | undefined>;
  effectivePayload: EffectiveTargetDiff[];
  aliases?: ValueChange<EventAlias[] | undefined>;
  ignore?: ValueChange<IgnoreCheck[] | undefined>;
  path?: ValueChange<string | undefined>;
}

export interface DictionaryDiff {
  name: string;
  status: ChangeStatus;
  addedValues: DictionaryValue[];
  removedValues: DictionaryValue[];
}

export interface TargetDiff {
  target: string;
  status: ChangeStatus;
  before?: TargetConfig;
  after?: TargetConfig;
  fields: FieldChange[];
}

export interface CheckDiff extends NamedValueChange<PortableCheck> {
  name: string;
}

export interface CompareSections {
  catalog: boolean;
  targets: boolean;
  checks: boolean;
}

export interface PlanDiff {
  branch: string;
  headCommit: string;
  baseCommit: string;
  headFormat: string;
  baseFormat: string;
  headLegacy: boolean;
  baseLegacy: boolean;
  formatChanged: boolean;
  comparable: CompareSections;
  events: EventDiff[];
  dictionaries: DictionaryDiff[];
  catalog: FieldChange[];
  targets: TargetDiff[];
  checks: CheckDiff[];
}

export interface DiffCounts {
  added: number;
  removed: number;
  modified: number;
}

export interface PlanDiffSummary {
  events: DiffCounts;
  dictionaries: DiffCounts;
  catalog: DiffCounts;
  targets: DiffCounts;
  checks: DiffCounts;
}

export interface BuildPlanDiffInput {
  base: PlanModel;
  head: PlanModel;
  branch: string;
  headCommit: string;
  baseCommit: string;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => normalize(item));
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort(compareStrings)) {
      const item = source[key];
      if (item !== undefined) out[key] = normalize(item);
    }
    return out;
  }
  return value;
}

/** Stable JSON used only for equality checks. */
export function canonicalValue(value: unknown): string {
  return JSON.stringify(normalize(value)) ?? "undefined";
}

function same(before: unknown, after: unknown): boolean {
  return canonicalValue(before) === canonicalValue(after);
}

function change<T>(before: T | undefined, after: T | undefined): ValueChange<T> | null {
  if (same(before, after)) return null;
  if (before === undefined) return { status: "added", after: after as T };
  if (after === undefined) return { status: "removed", before };
  return { status: "modified", before, after };
}

function sortedUnion(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort(compareStrings);
}

function diffFieldMap(before: FieldMap, after: FieldMap): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const name of sortedUnion(before, after)) {
    const oldField = hasOwn(before, name) ? before[name] : undefined;
    const newField = hasOwn(after, name) ? after[name] : undefined;
    if (oldField === undefined && newField !== undefined) {
      changes.push({ name, status: "added", after: newField });
    } else if (oldField !== undefined && newField === undefined) {
      changes.push({ name, status: "removed", before: oldField });
    } else if (oldField !== undefined && newField !== undefined && !same(oldField, newField)) {
      changes.push({ name, status: "modified", before: oldField, after: newField });
    }
  }
  return changes;
}

function diffTaxonomy(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): NamedValueChange[] {
  const changes: NamedValueChange[] = [];
  for (const name of sortedUnion(before, after)) {
    const oldValue = hasOwn(before, name) ? before[name] : undefined;
    const newValue = hasOwn(after, name) ? after[name] : undefined;
    const delta = change(oldValue, newValue);
    if (delta !== null) changes.push({ name, ...delta });
  }
  return changes;
}

function diffEffectiveTargets(
  before: EffectivePayload,
  after: EffectivePayload,
): EffectiveTargetDiff[] {
  const targets: EffectiveTargetDiff[] = [];
  for (const target of sortedUnion(before, after)) {
    const oldTarget = hasOwn(before, target) ? before[target] : undefined;
    const newTarget = hasOwn(after, target) ? after[target] : undefined;
    if (oldTarget === undefined && newTarget === undefined) continue;
    if (oldTarget === undefined) {
      targets.push({
        target,
        status: "added",
        after: newTarget as EffectiveTargetPayload,
        fields: diffFieldMap({}, newTarget?.fields ?? {}),
        versions: diffEffectiveVersions(undefined, newTarget),
      });
      continue;
    }
    if (newTarget === undefined) {
      targets.push({
        target,
        status: "removed",
        before: oldTarget,
        fields: diffFieldMap(oldTarget.fields, {}),
        versions: diffEffectiveVersions(oldTarget, undefined),
      });
      continue;
    }

    const fields = diffFieldMap(oldTarget.fields, newTarget.fields);
    const current = change(oldTarget.current, newTarget.current) ?? undefined;
    const aliases = change(oldTarget.aliases, newTarget.aliases) ?? undefined;
    const versions = diffEffectiveVersions(oldTarget, newTarget);
    if (
      fields.length === 0 &&
      current === undefined &&
      aliases === undefined &&
      versions.length === 0 &&
      same(oldTarget, newTarget)
    ) {
      continue;
    }
    if (fields.length === 0 && current === undefined && aliases === undefined && versions.length === 0) {
      // The target changed in a way not represented by the detailed fields (defensive fallback).
      targets.push({ target, status: "modified", before: oldTarget, after: newTarget, fields, versions });
      continue;
    }
    targets.push({
      target,
      status: "modified",
      before: oldTarget,
      after: newTarget,
      fields,
      ...(current === undefined ? {} : { current }),
      ...(aliases === undefined ? {} : { aliases }),
      versions,
    });
  }
  return targets;
}

function diffEffectiveVersions(
  before: EffectiveTargetPayload | undefined,
  after: EffectiveTargetPayload | undefined,
): EffectiveVersionDiff[] {
  const oldVersions = before?.versions ?? {};
  const newVersions = after?.versions ?? {};
  const changes: EffectiveVersionDiff[] = [];
  for (const version of sortedUnion(oldVersions, newVersions)) {
    const oldVersion = hasOwn(oldVersions, version) ? oldVersions[version] : undefined;
    const newVersion = hasOwn(newVersions, version) ? newVersions[version] : undefined;
    if (oldVersion === undefined && newVersion === undefined) continue;
    if (oldVersion === undefined) {
      changes.push({
        version,
        status: "added",
        after: newVersion as EffectiveVersion,
        fields: diffFieldMap({}, newVersion?.fields ?? {}),
      });
      continue;
    }
    if (newVersion === undefined) {
      changes.push({
        version,
        status: "removed",
        before: oldVersion,
        fields: diffFieldMap(oldVersion.fields, {}),
      });
      continue;
    }
    const fields = diffFieldMap(oldVersion.fields, newVersion.fields);
    const deprecated = change(oldVersion.deprecated, newVersion.deprecated) ?? undefined;
    if (fields.length === 0 && deprecated === undefined && same(oldVersion, newVersion)) continue;
    changes.push({
      version,
      status: "modified",
      before: oldVersion,
      after: newVersion,
      fields,
      ...(deprecated === undefined ? {} : { deprecated }),
    });
  }
  return changes;
}

function diffEventDetails(before: PlanEvent, after: PlanEvent): Omit<EventDiff, "key" | "status"> {
  const lifecycle = change(before.lifecycle, after.lifecycle) ?? undefined;
  const payload = change(before.payload, after.payload) ?? undefined;
  const aliases = change(before.aliases, after.aliases) ?? undefined;
  const ignore = change(before.ignore, after.ignore) ?? undefined;
  const path = change(before.path, after.path) ?? undefined;
  return {
    taxonomy: diffTaxonomy(before.taxonomy, after.taxonomy),
    ...(lifecycle === undefined ? {} : { lifecycle }),
    ...(payload === undefined ? {} : { payload }),
    effectivePayload: diffEffectiveTargets(before.effectivePayload ?? {}, after.effectivePayload ?? {}),
    ...(aliases === undefined ? {} : { aliases }),
    ...(ignore === undefined ? {} : { ignore }),
    ...(path === undefined ? {} : { path }),
  };
}

function diffEvents(before: PlanEvent[], after: PlanEvent[]): EventDiff[] {
  const oldEvents = new Map(before.map((event) => [event.key, event]));
  const newEvents = new Map(after.map((event) => [event.key, event]));
  const keys = [...new Set([...oldEvents.keys(), ...newEvents.keys()])].sort(compareStrings);
  const changes: EventDiff[] = [];
  for (const key of keys) {
    const oldEvent = oldEvents.get(key);
    const newEvent = newEvents.get(key);
    if (oldEvent === undefined && newEvent !== undefined) {
      changes.push({
        key,
        status: "added",
        after: newEvent,
        taxonomy: [],
        effectivePayload: [],
      });
      continue;
    }
    if (oldEvent !== undefined && newEvent === undefined) {
      changes.push({
        key,
        status: "removed",
        before: oldEvent,
        taxonomy: [],
        effectivePayload: [],
      });
      continue;
    }
    if (oldEvent === undefined || newEvent === undefined) continue;
    if (same(oldEvent, newEvent)) continue;
    changes.push({
      key,
      status: "modified",
      before: oldEvent,
      after: newEvent,
      ...diffEventDetails(oldEvent, newEvent),
    });
  }
  return changes;
}

function sortValues(values: DictionaryValue[]): DictionaryValue[] {
  return [...values].sort(
    (a, b) => compareStrings(String(a), String(b)) || compareStrings(canonicalValue(a), canonicalValue(b)),
  );
}

function diffDictionaries(
  before: Record<string, DictionaryValue[]>,
  after: Record<string, DictionaryValue[]>,
): DictionaryDiff[] {
  const changes: DictionaryDiff[] = [];
  for (const name of sortedUnion(before, after)) {
    const oldValues = hasOwn(before, name) ? before[name] : undefined;
    const newValues = hasOwn(after, name) ? after[name] : undefined;
    if (oldValues === undefined && newValues === undefined) continue;
    if (oldValues === undefined) {
      changes.push({ name, status: "added", addedValues: sortValues(newValues ?? []), removedValues: [] });
      continue;
    }
    if (newValues === undefined) {
      changes.push({ name, status: "removed", addedValues: [], removedValues: sortValues(oldValues) });
      continue;
    }
    const oldKeys = new Set(oldValues.map((value) => canonicalValue(value)));
    const newKeys = new Set(newValues.map((value) => canonicalValue(value)));
    const addedValues = sortValues(newValues.filter((value) => !oldKeys.has(canonicalValue(value))));
    const removedValues = sortValues(oldValues.filter((value) => !newKeys.has(canonicalValue(value))));
    if (addedValues.length === 0 && removedValues.length === 0) continue;
    changes.push({ name, status: "modified", addedValues, removedValues });
  }
  return changes;
}

function diffTargets(
  before: Record<string, TargetConfig>,
  after: Record<string, TargetConfig>,
): TargetDiff[] {
  const changes: TargetDiff[] = [];
  for (const target of sortedUnion(before, after)) {
    const oldTarget = hasOwn(before, target) ? before[target] : undefined;
    const newTarget = hasOwn(after, target) ? after[target] : undefined;
    if (oldTarget === undefined && newTarget !== undefined) {
      changes.push({
        target,
        status: "added",
        after: newTarget,
        fields: diffFieldMap({}, newTarget.schema ?? {}),
      });
      continue;
    }
    if (oldTarget !== undefined && newTarget === undefined) {
      changes.push({
        target,
        status: "removed",
        before: oldTarget,
        fields: diffFieldMap(oldTarget.schema ?? {}, {}),
      });
      continue;
    }
    if (oldTarget === undefined || newTarget === undefined) continue;
    const fields = diffFieldMap(oldTarget.schema ?? {}, newTarget.schema ?? {});
    if (fields.length === 0 && same(oldTarget, newTarget)) continue;
    changes.push({ target, status: "modified", before: oldTarget, after: newTarget, fields });
  }
  return changes;
}

function diffChecks(
  before: Record<string, PortableCheck>,
  after: Record<string, PortableCheck>,
): CheckDiff[] {
  const changes: CheckDiff[] = [];
  for (const name of sortedUnion(before, after)) {
    const oldCheck = hasOwn(before, name) ? before[name] : undefined;
    const newCheck = hasOwn(after, name) ? after[name] : undefined;
    if (oldCheck === undefined && newCheck !== undefined) {
      changes.push({ name, status: "added", after: newCheck });
    } else if (oldCheck !== undefined && newCheck === undefined) {
      changes.push({ name, status: "removed", before: oldCheck });
    } else if (oldCheck !== undefined && newCheck !== undefined && !same(oldCheck, newCheck)) {
      changes.push({ name, status: "modified", before: oldCheck, after: newCheck });
    }
  }
  return changes;
}

export function summarizePlanDiff(diff: PlanDiff): PlanDiffSummary {
  const count = (items: Array<{ status: ChangeStatus }>): DiffCounts => {
    const out: DiffCounts = { added: 0, removed: 0, modified: 0 };
    for (const item of items) out[item.status] += 1;
    return out;
  };
  return {
    events: count(diff.events),
    dictionaries: count(diff.dictionaries),
    catalog: count(diff.catalog),
    targets: count(diff.targets),
    checks: count(diff.checks),
  };
}

/** Builds a deterministic structural diff: `base` is <branch>, `head` is the current HEAD. */
export function buildPlanDiff(input: BuildPlanDiffInput): PlanDiff {
  const headLegacy = isLegacyPlan(input.head);
  const baseLegacy = isLegacyPlan(input.base);
  const comparable = !headLegacy && !baseLegacy;
  return {
    branch: input.branch,
    headCommit: input.headCommit,
    baseCommit: input.baseCommit,
    headFormat: input.head.opentp,
    baseFormat: input.base.opentp,
    headLegacy,
    baseLegacy,
    formatChanged: input.head.opentp !== input.base.opentp,
    comparable: {
      catalog: comparable,
      targets: comparable,
      checks: comparable,
    },
    events: diffEvents(input.base.events, input.head.events),
    dictionaries: diffDictionaries(input.base.dictionaries, input.head.dictionaries),
    catalog: comparable ? diffFieldMap(input.base.catalog, input.head.catalog) : [],
    targets: comparable ? diffTargets(input.base.targets, input.head.targets) : [],
    checks: comparable ? diffChecks(input.base.checks, input.head.checks) : [],
  };
}
