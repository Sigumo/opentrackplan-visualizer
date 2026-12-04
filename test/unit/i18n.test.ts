import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fieldPresence, fieldType, lifecycleLabel, plural, severityLabel } from "../../src/viewer/format.js";
import {
  getLocale,
  initLocale,
  LOCALE_STORAGE_KEY,
  persistLocale,
  RU_TRANSLATIONS,
  setLocale,
  tr,
} from "../../src/viewer/i18n.js";
import { NAV_ITEMS } from "../../src/viewer/router.js";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (entry.name.endsWith(".ts")) files.push(path);
  }
  return files;
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "").sort();
}

afterEach(() => {
  setLocale("en");
  vi.unstubAllGlobals();
});

describe("viewer i18n", () => {
  it("defaults to English and translates Russian UI strings", () => {
    expect(getLocale()).toBe("en");
    expect(tr("Overview")).toBe("Overview");
    setLocale("ru");
    expect(tr("Overview")).toBe("Обзор");
    expect(tr("Open {key}", { key: "auth::login" })).toBe("Открыть auth::login");
    expect(tr("Contact: {contacts}", { contacts: "a@b" })).toBe("Контакты: a@b");
    expect(tr("Language")).toBe("Язык");
  });

  it("uses Russian plural rules", () => {
    setLocale("ru");
    expect(plural(1, "event")).toBe("1 событие");
    expect(plural(2, "event")).toBe("2 события");
    expect(plural(5, "event")).toBe("5 событий");
    expect(plural(11, "event")).toBe("11 событий");
    expect(plural(21, "event")).toBe("21 событие");
    expect(plural(1, "field")).toBe("1 поле");
    expect(plural(3, "field")).toBe("3 поля");
    expect(plural(5, "field")).toBe("5 полей");
  });

  it("localizes field and status labels", () => {
    setLocale("ru");
    expect(lifecycleLabel(undefined)).toBe("не указан");
    expect(severityLabel("error")).toBe("Ошибка");
    expect(severityLabel("warning")).toBe("Предупреждение");
    expect(fieldType({})).toBe("неизвестно");
    expect(fieldPresence({ value: "x", required: true, policy: "fixed" })).toEqual([
      "значение: x",
      "обязательное: true",
      "policy: fixed",
    ]);
  });

  it("has translations for all navigation labels", () => {
    setLocale("ru");
    for (const item of NAV_ITEMS) {
      expect(tr(item.label)).not.toBe(item.label);
    }
  });

  it("keeps English plural forms stable", () => {
    expect(plural(1, "event")).toBe("1 event");
    expect(plural(2, "event")).toBe("2 events");
    expect(plural(1, "entry", "entries")).toBe("1 entry");
    expect(plural(2, "entry", "entries")).toBe("2 entries");
  });

  it("has a Russian translation for every tr() literal, with matching placeholders", () => {
    const source = sourceFiles(join(root, "src/viewer"));
    const missing: string[] = [];
    const placeholderMismatch: string[] = [];
    let checked = 0;
    for (const file of source) {
      if (file.endsWith("/i18n.ts")) continue;
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/\btr\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        const key = JSON.parse(`"${match[1] ?? ""}"`) as string;
        if (!Object.prototype.hasOwnProperty.call(RU_TRANSLATIONS, key)) {
          missing.push(`${key} (${file.slice(root.length + 1)})`);
          continue;
        }
        checked += 1;
        const translated = RU_TRANSLATIONS[key] ?? "";
        if (placeholders(key).join(",") !== placeholders(translated).join(",")) {
          placeholderMismatch.push(key);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(missing).toEqual([]);
    expect(placeholderMismatch).toEqual([]);
  });

  it("persists the locale and prefers a stored choice over the browser language", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    vi.stubGlobal("navigator", { language: "ru-RU" });

    expect(initLocale()).toBe("ru");
    setLocale("en");
    persistLocale("en");
    expect(storage.get(LOCALE_STORAGE_KEY)).toBe("en");
    expect(initLocale()).toBe("en");
  });
});
