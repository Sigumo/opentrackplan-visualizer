import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PlanModel } from "../src/model/contract.js";
import type { DiagnosticsReport } from "../src/model/diagnostics.js";

export function fixturePath(name: string): string {
  return fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
}

export function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(fixturePath(name), "utf8")) as T;
}

export function loadModel(): PlanModel {
  return readFixture<PlanModel>("model.json");
}

export function loadDiagnostics(): DiagnosticsReport {
  return readFixture<DiagnosticsReport>("diagnostics.json");
}

export function loadLegacyModel(): PlanModel {
  return readFixture<PlanModel>("legacy/model.json");
}

export function loadLegacyDiagnostics(): DiagnosticsReport {
  return readFixture<DiagnosticsReport>("legacy/diagnostics.json");
}

export function loadCompareModel(side: "base" | "head"): PlanModel {
  return readFixture<PlanModel>(`compare/${side}/model.json`);
}

export function loadCompareDiagnostics(side: "base" | "head"): DiagnosticsReport {
  return readFixture<DiagnosticsReport>(`compare/${side}/diagnostics.json`);
}

export function eventKeys(model: PlanModel): string[] {
  return model.events.map((event) => event.key);
}
