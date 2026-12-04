/**
 * A structural view of an event's *raw* `payload` (as written), for legacy exports.
 *
 * This is not payload resolution and not the 2026-09 merge: it only walks the documented shape
 * (implicit `schema`/`current`, or a map of target/selector keys) and shows the event-layer field
 * definitions. opentp 0.7.4–0.9.x do not export `effectivePayload`, so this is the most faithful
 * view possible without re-implementing merge semantics (ADR-004/ADR-007).
 */

import type { Field, FieldMap } from "./contract.js";
import { emptyRecord, getOwn, setOwn } from "./objects.js";

export interface RawVersion {
  key: string;
  fields: FieldMap;
  /** True when this key is the payload's `current`. */
  current: boolean;
  /** True when the version has `meta.deprecated`. */
  deprecated: boolean;
}

export interface RawVersionedPayload {
  /** `current` as written (may name an alias). */
  current?: string;
  aliases: Record<string, string>;
  versions: RawVersion[];
}

export interface RawPayloadSection {
  /** A raw selector/target key, or a label for the implicit form. */
  label: string;
  implicit: boolean;
  /** Unversioned payload fields. */
  fields?: FieldMap;
  /** Versioned payload. */
  versioned?: RawVersionedPayload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fieldMap(value: unknown): FieldMap | null {
  if (!isRecord(value)) return null;
  const out = emptyRecord<Field>();
  for (const [name, definition] of Object.entries(value)) {
    if (!isRecord(definition)) continue;
    setOwn(out, name, definition as Field);
  }
  return out;
}

function isVersionObject(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && isRecord(getOwn(value, "schema"));
}

function isVersionedPayload(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && typeof getOwn(value, "current") === "string";
}

function readVersioned(value: Record<string, unknown>): RawVersionedPayload {
  const currentValue = getOwn(value, "current");
  const versioned: RawVersionedPayload = {
    aliases: emptyRecord<string>(),
    versions: [],
  };
  if (typeof currentValue === "string") versioned.current = currentValue;

  for (const [key, entry] of Object.entries(value)) {
    if (key === "current") continue;
    if (typeof entry === "string") {
      setOwn(versioned.aliases, key, entry);
      continue;
    }
    if (!isVersionObject(entry)) continue;
    const fields = fieldMap(getOwn(entry, "schema"));
    if (fields === null) continue;
    const meta = getOwn(entry, "meta");
    versioned.versions.push({
      key,
      fields,
      current: key === versioned.current,
      deprecated: isRecord(meta) && getOwn(meta, "deprecated") !== undefined,
    });
  }
  return versioned;
}

/**
 * Describes a raw payload. Unknown shapes yield an empty list; the caller can still show raw JSON.
 * Keys are labels exactly as written (a map key may be a selector group, not a resolved target).
 */
export function describeRawPayload(payload: Record<string, unknown>): RawPayloadSection[] {
  const implicitFields = fieldMap(getOwn(payload, "schema"));
  if (implicitFields !== null) {
    return [{ label: "Implicit payload (all targets)", implicit: true, fields: implicitFields }];
  }
  if (isVersionedPayload(payload)) {
    return [
      { label: "Implicit payload (all targets)", implicit: true, versioned: readVersioned(payload) },
    ];
  }

  const sections: RawPayloadSection[] = [];
  for (const [key, value] of Object.entries(payload)) {
    if (isVersionedPayload(value)) {
      sections.push({ label: key, implicit: false, versioned: readVersioned(value) });
      continue;
    }
    const fields = fieldMap(getOwn(isRecord(value) ? value : {}, "schema"));
    if (fields !== null) sections.push({ label: key, implicit: false, fields });
  }
  return sections;
}

/** Raw field names across all sections/versions (for search and indexes). */
export function rawFieldNames(payload: Record<string, unknown>): string[] {
  const names = new Set<string>();
  for (const section of describeRawPayload(payload)) {
    if (section.fields !== undefined) {
      for (const name of Object.keys(section.fields)) names.add(name);
    }
    for (const version of section.versioned?.versions ?? []) {
      for (const name of Object.keys(version.fields)) names.add(name);
    }
  }
  return [...names];
}

/** Raw payload keys as written (selector/target/implicit labels). */
export function rawPayloadLabels(payload: Record<string, unknown>): string[] {
  return describeRawPayload(payload).map((section) => section.label);
}
