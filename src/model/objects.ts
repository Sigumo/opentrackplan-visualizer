/**
 * Helpers for maps keyed by user-chosen plan names (field, target, dictionary, check ids).
 * Names such as `__proto__` or `toString` must remain ordinary own keys, never touch a prototype.
 */

export function emptyRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

export function hasOwn<T>(record: Record<string, T>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function getOwn<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  if (record === undefined || !hasOwn(record, key)) return undefined;
  return record[key];
}

export function setOwn<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}
