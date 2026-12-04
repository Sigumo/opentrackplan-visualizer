/**
 * `opentp generate json` -> typed plan model.
 *
 * Failure modes (architecture.md §4):
 * - the binary cannot be started / is too old -> `not-found` / `unsupported-version`;
 * - the command refuses an incompletely loadable plan (exit 1) and writes no JSON -> `refused`;
 * - stdout is empty or is not the documented JSON document -> `empty-output` / `invalid-json`;
 * - the JSON does not match the contract -> `invalid-model`.
 *
 * A refused generate is not an exception: the CLI renders the "plan not loaded" state with the
 * stderr diagnostics. The structured result lets it do that without losing detail.
 */

import type { PlanModel } from "../model/contract.js";
import { ContractError, parsePlanModel } from "../model/parse-model.js";
import type { OpentpClient } from "./run.js";

export type GenerateFailureKind =
  | "not-found"
  | "unsupported-version"
  | "timeout"
  | "spawn-error"
  | "refused"
  | "empty-output"
  | "invalid-json"
  | "invalid-model";

export interface GenerateFailure {
  kind: GenerateFailureKind;
  message: string;
  /** Raw stderr from `opentp` (may be empty). */
  stderr: string;
  exitCode?: number;
}

export type GenerateResult =
  | { ok: true; model: PlanModel; stderr: string; exitCode: number }
  | { ok: false; error: GenerateFailure };

export async function runGenerate(root: string, client: OpentpClient): Promise<GenerateResult> {
  const outcome = await client.generate(root);
  if (!outcome.ok) {
    return {
      ok: false,
      error: {
        kind: outcome.failure.kind,
        message: outcome.failure.message,
        stderr: outcome.failure.stderr,
      },
    };
  }

  const { exitCode, stdout, stderr } = outcome.result;
  if (exitCode !== 0) {
    return {
      ok: false,
      error: {
        kind: "refused",
        message: `opentp generate json exited with code ${exitCode}`,
        stderr,
        exitCode,
      },
    };
  }

  if (stdout.trim() === "") {
    return {
      ok: false,
      error: {
        kind: "empty-output",
        message: "opentp generate json wrote no JSON to stdout",
        stderr,
        exitCode,
      },
    };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(stdout) as unknown;
  } catch (error) {
    return {
      ok: false,
      error: {
        kind: "invalid-json",
        message: `opentp generate json returned invalid JSON: ${
          error instanceof Error ? error.message : String(error)
        }`,
        stderr,
        exitCode,
      },
    };
  }

  let model: PlanModel;
  try {
    model = parsePlanModel(decoded);
  } catch (error) {
    return {
      ok: false,
      error: {
        kind: "invalid-model",
        message:
          error instanceof ContractError
            ? `opentp generate json returned an unexpected model: ${error.message}`
            : `could not read the model: ${error instanceof Error ? error.message : String(error)}`,
        stderr,
        exitCode,
      },
    };
  }

  return { ok: true, model, stderr, exitCode };
}
