/**
 * Cross-reference indexes over the exported plan (architecture.md §5).
 *
 * Everything here is derived only from `opentp generate json`; no plan files are read. Building is
 * deterministic: object maps are key-sorted, event lists keep the export order (events are sorted
 * by file path by opentp), and field references are sorted by a stable tuple.
 */

import type { Field, PlanEvent, PlanModel } from "./contract.js";
import { emptyRecord, getOwn, setOwn } from "./objects.js";
import { describeRawPayload } from "./raw-payload.js";

export type FieldRefKind = "catalog" | "target" | "event";

/** A place where a field is defined or effectively present. */
export interface FieldRef {
  kind: FieldRefKind;
  name: string;
  /** For target refs. */
  target?: string;
  /** For event refs. */
  eventKey?: string;
}

export interface UsageRef {
  fields: FieldRef[];
  events: string[];
}

export interface PlanIndexes {
  /** Field name -> events whose effective payload contains it (export order). */
  fieldEvents: Record<string, string[]>;
  /** Dictionary name -> fields that reference it and events that use it. */
  dictionaryUsage: Record<string, UsageRef>;
  /** Check id -> fields that apply it and events whose fields apply it. */
  checkUsage: Record<string, UsageRef>;
  /** Target id -> events covering it (export order). */
  targetEvents: Record<string, string[]>;
  /** Lifecycle group (`active`, `deprecated`, `draft`, `unspecified`) -> events (export order). */
  lifecycleEvents: Record<string, string[]>;
  /** Target ids observed in the export, in first-seen order (`all` excluded). */
  targetIds: string[];
}

const LIFECYCLE_GROUPS = ["active", "deprecated", "draft", "unspecified"] as const;
type LifecycleGroup = (typeof LIFECYCLE_GROUPS)[number];

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedRecord<T>(source: Record<string, T>): Record<string, T> {
  const out = emptyRecord<T>();
  for (const key of Object.keys(source).sort(compareStrings)) setOwn(out, key, source[key] as T);
  return out;
}

function addUnique<T>(list: T[], value: T): void {
  if (!list.includes(value)) list.push(value);
}

function addEvent(record: Record<string, string[]>, key: string, eventKey: string): void {
  const list = record[key] ?? (record[key] = []);
  addUnique(list, eventKey);
}

function refKey(ref: FieldRef): string {
  return [ref.kind, ref.name, ref.target ?? "", ref.eventKey ?? ""].join("\u0000");
}

function compareRefs(a: FieldRef, b: FieldRef): number {
  return (
    compareStrings(a.kind, b.kind) ||
    compareStrings(a.name, b.name) ||
    compareStrings(a.target ?? "", b.target ?? "") ||
    compareStrings(a.eventKey ?? "", b.eventKey ?? "")
  );
}

function addUsage(
  usage: Record<string, UsageRef>,
  id: string,
  ref: FieldRef | null,
  eventKey: string | null,
): void {
  const entry = usage[id] ?? (usage[id] = { fields: [], events: [] });
  if (ref !== null && !entry.fields.some((candidate) => refKey(candidate) === refKey(ref))) {
    entry.fields.push(ref);
  }
  if (eventKey !== null) addUnique(entry.events, eventKey);
}

function fieldDictionaries(field: Field | undefined): string[] {
  if (field === undefined) return [];
  const dictionaries: string[] = [];
  if (typeof field.dict === "string") dictionaries.push(field.dict);
  const itemDict = field.items?.dict;
  if (typeof itemDict === "string") dictionaries.push(itemDict);
  return dictionaries;
}

/**
 * All dictionaries that apply to an effective field on a target.
 *
 * A merged field that pins a `value` drops `enum`/`dict` from the effective definition, but the
 * dictionary still constrains the value and is still part of the plan. We therefore look at the
 * effective field and the layers that can define it. This is inference over exported definitions,
 * not a re-implementation of the merge.
 */
function dictionariesForEventField(
  model: PlanModel,
  target: string,
  name: string,
  effective: Field,
): string[] {
  const found = new Set<string>(fieldDictionaries(effective));
  for (const field of [
    getOwn(model.catalog, name),
    getOwn(getOwn(model.targets, "all")?.schema, name),
    target === "all" ? undefined : getOwn(getOwn(model.targets, target)?.schema, name),
  ]) {
    for (const dictionary of fieldDictionaries(field)) found.add(dictionary);
  }
  return [...found];
}

function fieldChecks(field: Field): string[] {
  const checks: string[] = [];
  for (const id of Object.keys(field.checks ?? {})) checks.push(id);
  for (const id of Object.keys(field.items?.checks ?? {})) checks.push(id);
  // 2026-01 tooling checks live under x-opentp.checks.
  for (const id of Object.keys(field["x-opentp"]?.checks ?? {})) checks.push(id);
  return checks;
}

function lifecycleGroup(event: PlanEvent): LifecycleGroup {
  const status = event.lifecycle?.status;
  if (status === "active" || status === "deprecated" || status === "draft") return status;
  return "unspecified";
}

interface EffectiveFieldMap {
  target: string;
  fields: Record<string, Field>;
}

/** All effective field maps of an event: every target and every version (or the only version). */
function effectiveFieldMaps(event: PlanEvent): EffectiveFieldMap[] {
  const maps: EffectiveFieldMap[] = [];
  for (const [target, payload] of Object.entries(event.effectivePayload)) {
    if (payload.versions !== undefined) {
      for (const version of Object.values(payload.versions)) maps.push({ target, fields: version.fields });
    } else {
      maps.push({ target, fields: payload.fields });
    }
  }
  return maps;
}

/**
 * Builds all indexes in one place. The same model always produces deeply equal indexes.
 */
export function buildIndexes(model: PlanModel): PlanIndexes {
  const fieldEvents = emptyRecord<string[]>();
  const dictionaryUsage = emptyRecord<UsageRef>();
  const checkUsage = emptyRecord<UsageRef>();
  const targetEvents = emptyRecord<string[]>();
  const lifecycleEvents = emptyRecord<string[]>();
  for (const group of LIFECYCLE_GROUPS) lifecycleEvents[group] = [];
  const targetIds: string[] = [];

  // Every dictionary and check known to the plan is listed, even without users.
  for (const name of Object.keys(model.dictionaries)) {
    setOwn(dictionaryUsage, name, { fields: [], events: [] });
  }
  for (const id of Object.keys(model.checks)) {
    setOwn(checkUsage, id, { fields: [], events: [] });
  }

  // Definition sites: catalog.
  for (const [name, field] of Object.entries(model.catalog)) {
    for (const dictionary of fieldDictionaries(field)) {
      addUsage(dictionaryUsage, dictionary, { kind: "catalog", name }, null);
    }
    for (const check of fieldChecks(field)) {
      addUsage(checkUsage, check, { kind: "catalog", name }, null);
    }
  }

  // Definition sites: common fields (`all` is a layer, not a target id).
  for (const [target, config] of Object.entries(model.targets)) {
    for (const [name, field] of Object.entries(config.schema ?? {})) {
      for (const dictionary of fieldDictionaries(field)) {
        addUsage(dictionaryUsage, dictionary, { kind: "target", name, target }, null);
      }
      for (const check of fieldChecks(field)) {
        addUsage(checkUsage, check, { kind: "target", name, target }, null);
      }
    }
  }

  // Events, their targets and their effective fields.
  for (const event of model.events) {
    addEvent(lifecycleEvents, lifecycleGroup(event), event.key);

    for (const target of Object.keys(event.effectivePayload)) {
      if (target !== "all") addUnique(targetIds, target);
      addEvent(targetEvents, target, event.key);
    }

    const seenFields = new Set<string>();
    const effectiveMaps = effectiveFieldMaps(event);
    if (effectiveMaps.length > 0) {
      for (const { target, fields } of effectiveMaps) {
        for (const [name, field] of Object.entries(fields)) {
          if (!seenFields.has(name)) {
            seenFields.add(name);
            addEvent(fieldEvents, name, event.key);
          }
          for (const dictionary of dictionariesForEventField(model, target, name, field)) {
            addUsage(dictionaryUsage, dictionary, { kind: "event", name, eventKey: event.key }, event.key);
          }
          for (const check of fieldChecks(field)) {
            addUsage(checkUsage, check, { kind: "event", name, eventKey: event.key }, event.key);
          }
        }
      }
    } else {
      // Legacy 0.7.4–0.9.x: no effectivePayload. Index the event-layer fields as written so
      // dictionaries/checks/field reverse links still work; no merge is attempted.
      const rawMaps: Array<Record<string, Field>> = [];
      for (const section of describeRawPayload(event.payload)) {
        if (section.fields !== undefined) rawMaps.push(section.fields);
        for (const version of section.versioned?.versions ?? []) rawMaps.push(version.fields);
      }
      for (const fields of rawMaps) {
        for (const [name, field] of Object.entries(fields)) {
          if (!seenFields.has(name)) {
            seenFields.add(name);
            addEvent(fieldEvents, name, event.key);
          }
          for (const dictionary of fieldDictionaries(field)) {
            addUsage(dictionaryUsage, dictionary, { kind: "event", name, eventKey: event.key }, event.key);
          }
          for (const check of fieldChecks(field)) {
            addUsage(checkUsage, check, { kind: "event", name, eventKey: event.key }, event.key);
          }
        }
      }
    }
  }

  // Targets with settings but no events still belong in the target list.
  for (const target of Object.keys(model.targets)) {
    if (target !== "all") addUnique(targetIds, target);
  }

  for (const usage of Object.values(dictionaryUsage)) usage.fields.sort(compareRefs);
  for (const usage of Object.values(checkUsage)) usage.fields.sort(compareRefs);

  return {
    fieldEvents: sortedRecord(fieldEvents),
    dictionaryUsage: sortedRecord(dictionaryUsage),
    checkUsage: sortedRecord(checkUsage),
    targetEvents: sortedRecord(targetEvents),
    lifecycleEvents,
    targetIds,
  };
}
