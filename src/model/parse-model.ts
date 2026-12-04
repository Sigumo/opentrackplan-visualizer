/**
 * Runtime checks for the `opentp generate json` contract. TypeScript only describes the shape;
 * the data crosses a process boundary, so the visualizer verifies the essentials before rendering.
 *
 * The checks are deliberately structural: field keywords are passed through (the CLI is the
 * source of truth for their meaning), but every field definition must at least be an object and
 * every event must have the keys the views rely on.
 */

import { emptyRecord, setOwn } from "./objects.js";
import {
  LEGACY_PLAN_FORMAT_VERSION,
  PLAN_FORMAT_VERSION,
  SUPPORTED_PLAN_FORMATS,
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
  type PlanInfo,
  type PlanModel,
  type PortableCheck,
  type ScalarValue,
  type TargetConfig,
} from "./contract.js";

export class ContractError extends Error {
  readonly path: string;

  constructor(message: string, path = "$") {
    super(`${message} (at ${path})`);
    this.name = "ContractError";
    this.path = path;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ContractError("expected an object", path);
  return value;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new ContractError("expected an array", path);
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") throw new ContractError("expected a string", path);
  return value;
}

function optionalString(value: unknown, path: string): string | undefined {
  if (value === undefined) return undefined;
  return string(value, path);
}

/** Copies open `x-*` extension keys without interpreting them. */
function copyExtensions(source: Record<string, unknown>, target: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    if (key.startsWith("x-")) target[key] = value;
  }
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new ContractError("expected a boolean", path);
  return value;
}

function scalar(value: unknown, path: string): ScalarValue {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  throw new ContractError("expected a string, number or boolean", path);
}

function fieldMap(value: unknown, path: string): FieldMap {
  const source = record(value, path);
  const out = emptyRecord<Field>();
  for (const [name, definition] of Object.entries(source)) {
    // Field definitions are mappings. `null` and other scalars are contract violations.
    setOwn(out, name, record(definition, `${path}.${name}`) as Field);
  }
  return out;
}

function parseInfo(value: unknown): PlanInfo {
  const source = record(value, "$.info");
  const info: PlanInfo = {
    title: string(source["title"], "$.info.title"),
    version: string(source["version"], "$.info.version"),
  };
  const description = optionalString(source["description"], "$.info.description");
  if (description !== undefined) info.description = description;
  if (source["contact"] !== undefined) {
    info.contact = array(source["contact"], "$.info.contact").map((item, index) =>
      string(item, `$.info.contact[${index}]`),
    );
  }
  copyExtensions(source, info as unknown as Record<string, unknown>);
  return info;
}

function parseTargets(value: unknown): Record<string, TargetConfig> {
  const source = record(value, "$.targets");
  const out = emptyRecord<TargetConfig>();
  for (const [id, target] of Object.entries(source)) {
    const targetSource = record(target, `$.targets.${id}`);
    const parsed: TargetConfig = {};
    const title = optionalString(targetSource["title"], `$.targets.${id}.title`);
    if (title !== undefined) parsed.title = title;
    const description = optionalString(targetSource["description"], `$.targets.${id}.description`);
    if (description !== undefined) parsed.description = description;
    if (targetSource["schema"] !== undefined) {
      parsed.schema = fieldMap(targetSource["schema"], `$.targets.${id}.schema`);
    }
    copyExtensions(targetSource, parsed as unknown as Record<string, unknown>);
    setOwn(out, id, parsed);
  }
  return out;
}

function parseChecks(value: unknown): Record<string, PortableCheck> {
  const source = record(value, "$.checks");
  const out = emptyRecord<PortableCheck>();
  for (const [id, check] of Object.entries(source)) {
    setOwn(out, id, record(check, `$.checks.${id}`) as PortableCheck);
  }
  return out;
}

function parseDictionaries(value: unknown): Record<string, DictionaryValue[]> {
  const source = record(value, "$.dictionaries");
  const out = emptyRecord<DictionaryValue[]>();
  for (const [name, values] of Object.entries(source)) {
    setOwn(
      out,
      name,
      array(values, `$.dictionaries.${name}`).map((item, index) =>
        scalar(item, `$.dictionaries.${name}[${index}]`),
      ),
    );
  }
  return out;
}

function parseLifecycle(value: unknown, path: string): EventLifecycle {
  const source = record(value, path);
  const lifecycle: EventLifecycle = {};
  if (source["status"] !== undefined) {
    const status = string(source["status"], `${path}.status`);
    if (status !== "active" && status !== "deprecated" && status !== "draft") {
      throw new ContractError(`unknown lifecycle status '${status}'`, `${path}.status`);
    }
    lifecycle.status = status;
  }
  const deprecatedAt = optionalString(source["deprecatedAt"], `${path}.deprecatedAt`);
  if (deprecatedAt !== undefined) lifecycle.deprecatedAt = deprecatedAt;
  const deprecatedReason = optionalString(source["deprecatedReason"], `${path}.deprecatedReason`);
  if (deprecatedReason !== undefined) lifecycle.deprecatedReason = deprecatedReason;
  const replacedBy = optionalString(source["replacedBy"], `${path}.replacedBy`);
  if (replacedBy !== undefined) lifecycle.replacedBy = replacedBy;
  copyExtensions(source, lifecycle as unknown as Record<string, unknown>);
  return lifecycle;
}

function parseAliases(value: unknown, path: string): EventAlias[] {
  return array(value, path).map((item, index) => {
    const source = record(item, `${path}[${index}]`);
    const alias: EventAlias = { key: string(source["key"], `${path}[${index}].key`) };
    copyExtensions(source, alias as unknown as Record<string, unknown>);
    if (source["deprecated"] !== undefined) {
      const deprecated = record(source["deprecated"], `${path}[${index}].deprecated`);
      alias.deprecated = {};
      const reason = optionalString(deprecated["reason"], `${path}[${index}].deprecated.reason`);
      if (reason !== undefined) alias.deprecated.reason = reason;
      const date = optionalString(deprecated["date"], `${path}[${index}].deprecated.date`);
      if (date !== undefined) alias.deprecated.date = date;
      copyExtensions(deprecated, alias.deprecated as unknown as Record<string, unknown>);
    }
    return alias;
  });
}

function parseIgnore(value: unknown, path: string): IgnoreCheck[] {
  return array(value, path).map((item, index) => {
    const source = record(item, `${path}[${index}]`);
    const entry: IgnoreCheck = {
      path: string(source["path"], `${path}[${index}].path`),
    };
    const reason = optionalString(source["reason"], `${path}[${index}].reason`);
    if (reason !== undefined) entry.reason = reason;
    copyExtensions(source, entry as unknown as Record<string, unknown>);
    return entry;
  });
}

function parseEffectiveVersion(value: unknown, path: string): EffectiveVersion {
  const source = record(value, path);
  const version: EffectiveVersion = {
    fields: fieldMap(source["fields"], `${path}.fields`),
  };
  if (source["deprecated"] !== undefined) {
    if (!boolean(source["deprecated"], `${path}.deprecated`)) {
      throw new ContractError("expected true when present", `${path}.deprecated`);
    }
    version.deprecated = true;
  }
  return version;
}

function parseEffectiveTarget(value: unknown, path: string): EffectiveTargetPayload {
  const source = record(value, path);
  const payload: EffectiveTargetPayload = {
    fields: fieldMap(source["fields"], `${path}.fields`),
  };
  const current = optionalString(source["current"], `${path}.current`);
  if (current !== undefined) payload.current = current;
  if (source["aliases"] !== undefined) {
    const aliases = record(source["aliases"], `${path}.aliases`);
    const parsed = emptyRecord<string>();
    for (const [alias, version] of Object.entries(aliases)) {
      setOwn(parsed, alias, string(version, `${path}.aliases.${alias}`));
    }
    payload.aliases = parsed;
  }
  if (source["versions"] !== undefined) {
    const versions = record(source["versions"], `${path}.versions`);
    const parsed = emptyRecord<EffectiveVersion>();
    for (const [version, definition] of Object.entries(versions)) {
      setOwn(parsed, version, parseEffectiveVersion(definition, `${path}.versions.${version}`));
    }
    payload.versions = parsed;
  }
  if (payload.current !== undefined && payload.versions === undefined) {
    throw new ContractError("a versioned payload needs `versions`", path);
  }
  return payload;
}

function parseEffectivePayload(value: unknown, path: string): EffectivePayload {
  const source = record(value, path);
  const out = emptyRecord<EffectiveTargetPayload>();
  for (const [target, payload] of Object.entries(source)) {
    setOwn(out, target, parseEffectiveTarget(payload, `${path}.${target}`));
  }
  return out;
}

interface ParseEventOptions {
  requireEffectivePayload: boolean;
}

function parseEvent(value: unknown, index: number, options: ParseEventOptions): PlanEvent {
  const path = `$.events[${index}]`;
  const source = record(value, path);
  const key = string(source["key"], `${path}.key`);
  const taxonomy = record(source["taxonomy"], `${path}.taxonomy`);
  const payload = record(source["payload"], `${path}.payload`) as EventPayload;
  let effectivePayload: EffectivePayload;
  if (source["effectivePayload"] === undefined) {
    if (options.requireEffectivePayload) {
      throw new ContractError("missing effectivePayload", `${path}.effectivePayload`);
    }
    effectivePayload = emptyRecord<EffectiveTargetPayload>();
  } else {
    effectivePayload = parseEffectivePayload(
      source["effectivePayload"],
      `${path}.effectivePayload`,
    );
  }
  const event: PlanEvent = {
    key,
    taxonomy,
    payload,
    effectivePayload,
  };
  if (source["lifecycle"] !== undefined) {
    event.lifecycle = parseLifecycle(source["lifecycle"], `${path}.lifecycle`);
  }
  const sourcePath = optionalString(source["path"], `${path}.path`);
  if (sourcePath !== undefined) event.path = sourcePath;
  if (source["aliases"] !== undefined) {
    event.aliases = parseAliases(source["aliases"], `${path}.aliases`);
  }
  if (source["ignore"] !== undefined) {
    event.ignore = parseIgnore(source["ignore"], `${path}.ignore`);
  }
  return event;
}

/**
 * Validates and narrows a decoded `opentp generate json` document.
 * Throws {@link ContractError} on any structural violation.
 */
export function parsePlanModel(value: unknown): PlanModel {
  const source = record(value, "$");
  const opentp = string(source["opentp"], "$.opentp");

  if (opentp === PLAN_FORMAT_VERSION) {
    return {
      opentp,
      info: parseInfo(source["info"]),
      catalog: fieldMap(source["catalog"], "$.catalog"),
      targets: parseTargets(source["targets"]),
      checks: parseChecks(source["checks"]),
      events: array(source["events"], "$.events").map((event, index) =>
        parseEvent(event, index, { requireEffectivePayload: true }),
      ),
      dictionaries: parseDictionaries(source["dictionaries"]),
    };
  }

  if (opentp === LEGACY_PLAN_FORMAT_VERSION) {
    // 0.7.4–0.9.x export only opentp/info/events/dictionaries. Catalog, targets, checks and
    // effectivePayload are absent by contract; never invent or merge them.
    return {
      opentp,
      info: parseInfo(source["info"]),
      catalog:
        source["catalog"] === undefined
          ? emptyRecord<Field>()
          : fieldMap(source["catalog"], "$.catalog"),
      targets:
        source["targets"] === undefined
          ? emptyRecord<TargetConfig>()
          : parseTargets(source["targets"]),
      checks:
        source["checks"] === undefined
          ? emptyRecord<PortableCheck>()
          : parseChecks(source["checks"]),
      events: array(source["events"], "$.events").map((event, index) =>
        parseEvent(event, index, { requireEffectivePayload: false }),
      ),
      dictionaries: parseDictionaries(source["dictionaries"]),
    };
  }

  throw new ContractError(
    `unsupported OpenTrackPlan format '${opentp}'; supported formats: ${SUPPORTED_PLAN_FORMATS.join(", ")}`,
    "$.opentp",
  );
}
