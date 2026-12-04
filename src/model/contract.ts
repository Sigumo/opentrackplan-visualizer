/**
 * The contract of `opentp generate json` (OpenTrackPlan 2026-09).
 *
 * Source of truth: architecture.md §3.1 and the reference CLI's export data
 * (`buildExportData` in opentp-cli 0.10.0). The visualizer only displays this data; it never
 * re-implements payload resolution or validation (ADR-004).
 *
 * A note on optional fields: opentp 0.10 exports `key`, `taxonomy`, `lifecycle?`, `payload` and
 * `effectivePayload`. It does not export an event's source path, `aliases` or `ignore`. Those are
 * modelled as optional, forward-compatible fields: the renderer shows them when a future export
 * provides them and never reads plan files to fill them in.
 */

/** Modern OpenTrackPlan format (opentp >= 0.10). */
export const PLAN_FORMAT_VERSION = "2026-09" as const;
/** Legacy OpenTrackPlan format (opentp 0.7.4–0.9.x). */
export const LEGACY_PLAN_FORMAT_VERSION = "2026-01" as const;
/** Formats whose exported model this visualizer can read. */
export const SUPPORTED_PLAN_FORMATS = [PLAN_FORMAT_VERSION, LEGACY_PLAN_FORMAT_VERSION] as const;
export type PlanFormat = (typeof SUPPORTED_PLAN_FORMATS)[number];

/** True for the reduced 2026-01 export (no catalog/targets/checks/effectivePayload). */
export function isLegacyPlan(model: PlanModel): boolean {
  return model.opentp === LEGACY_PLAN_FORMAT_VERSION;
}

export type ScalarValue = string | number | boolean;
export type FieldValue = ScalarValue | ScalarValue[];

export type FieldType = "string" | "number" | "integer" | "boolean" | "array";
export type StringFormat = "date" | "date-time" | "email" | "uuid" | "uri" | "ipv4" | "ipv6";
export type FieldPolicy = "specified" | "restricted" | "fixed";
export type LifecycleStatus = "active" | "deprecated" | "draft";

/** Open `x-*` extension keys are ignored by tools; they are preserved as data. */
export type Extensions = { [key: `x-${string}`]: unknown };

/** Check id -> params (`true` enables, `false` disables; other params are tool-defined). */
export type ChecksMap = Record<string, unknown>;

export interface ArrayItems extends Extensions {
  type?: FieldType;
  enum?: ScalarValue[];
  dict?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: StringFormat;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  checks?: ChecksMap;
}

/** A field definition, as it appears in the catalog, common fields or a payload version. */
export interface Field extends Extensions {
  name?: string;
  title?: string;
  description?: string;
  example?: FieldValue;
  pii?: Record<string, unknown> & {
    kind?: string;
    masker?: string;
  };
  type?: FieldType;
  enum?: ScalarValue[];
  dict?: string;
  required?: boolean;
  /** 2026-01 keyword: the field must carry a fixed value when present. */
  valueRequired?: boolean;
  /** Catalog and common fields only (2026-09 opentp.yaml). */
  policy?: FieldPolicy;
  /** 2026-01 tooling extension (checks, role). */
  "x-opentp"?: {
    role?: string;
    checks?: ChecksMap;
    [key: string]: unknown;
  };
  value?: FieldValue;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: StringFormat;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  items?: ArrayItems;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  checks?: ChecksMap;
}

export type FieldMap = Record<string, Field>;
export type DictionaryValue = ScalarValue;

/** `spec.targets.<id>`: common fields and target settings. `all` is the shared layer. */
export interface TargetConfig extends Extensions {
  title?: string;
  description?: string;
  schema?: FieldMap;
}

/** `spec.checks.<id>`: a portable named check. */
export interface PortableCheck extends Extensions {
  title?: string;
  description?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: StringFormat;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
}

export interface PlanInfo extends Extensions {
  title: string;
  version: string;
  description?: string;
  contact?: string[];
}

export interface EventLifecycle extends Extensions {
  status?: LifecycleStatus;
  deprecatedAt?: string;
  deprecatedReason?: string;
  replacedBy?: string;
}

export interface EventAlias extends Extensions {
  key: string;
  deprecated?: Extensions & {
    reason?: string;
    date?: string;
  };
}

export interface IgnoreCheck extends Extensions {
  path: string;
  reason?: string;
}

/**
 * The payload exactly as written in the event file. It is displayed verbatim: the visualizer does
 * not resolve selectors, versions or `$ref` itself; `effectivePayload` already did that.
 */
export type EventPayload = Record<string, unknown>;

/** Effective fields of one payload version on one target. */
export interface EffectiveVersion {
  fields: FieldMap;
  /** The version has `meta.deprecated`. */
  deprecated?: true;
}

/**
 * Effective payload on one target. Unversioned: `{ fields }`.
 * Versioned: `{ fields, current, aliases, versions }`.
 */
export interface EffectiveTargetPayload {
  fields: FieldMap;
  current?: string;
  aliases?: Record<string, string>;
  versions?: Record<string, EffectiveVersion>;
}

export type EffectivePayload = Record<string, EffectiveTargetPayload>;

export interface PlanEvent {
  key: string;
  taxonomy: Record<string, unknown>;
  lifecycle?: EventLifecycle;
  payload: EventPayload;
  effectivePayload: EffectivePayload;
  /**
   * Forward-compatible: opentp 0.10 does not export the source path. When present, it enables
   * mapping validation diagnostics (which are file-labelled) back to this event.
   */
  path?: string;
  /** Forward-compatible: opentp 0.10 does not export aliases. */
  aliases?: EventAlias[];
  /** Forward-compatible: opentp 0.10 does not export ignore entries. */
  ignore?: IgnoreCheck[];
}

/** The complete `opentp generate json` document. */
export interface PlanModel {
  opentp: string;
  info: PlanInfo;
  catalog: FieldMap;
  targets: Record<string, TargetConfig>;
  checks: Record<string, PortableCheck>;
  events: PlanEvent[];
  /** Dictionary name -> values. */
  dictionaries: Record<string, DictionaryValue[]>;
}
