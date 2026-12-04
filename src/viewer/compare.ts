/** Read-only compare-mode lookups over SiteData. */

import type { DictionaryDiff, EventDiff, FieldChange, PlanDiff, TargetDiff } from "../model/diff.js";
import type { SiteDataLoaded } from "../model/site.js";

export function compareData(data: SiteDataLoaded): PlanDiff | undefined {
  return data.compare?.diff;
}

export function eventDiff(data: SiteDataLoaded, key: string): EventDiff | undefined {
  return compareData(data)?.events.find((entry) => entry.key === key);
}

export function dictionaryDiff(data: SiteDataLoaded, name: string): DictionaryDiff | undefined {
  return compareData(data)?.dictionaries.find((entry) => entry.name === name);
}

export function catalogFieldDiff(data: SiteDataLoaded, name: string): FieldChange | undefined {
  return compareData(data)?.catalog.find((entry) => entry.name === name);
}

export function targetDiff(data: SiteDataLoaded, target: string): TargetDiff | undefined {
  return compareData(data)?.targets.find((entry) => entry.target === target);
}

export function checkDiff(data: SiteDataLoaded, id: string) {
  return compareData(data)?.checks.find((entry) => entry.name === id);
}

export function fieldChangeMap(changes: FieldChange[]): Map<string, FieldChange> {
  return new Map(changes.map((change) => [change.name, change]));
}

