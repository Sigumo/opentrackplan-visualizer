/**
 * `opentp validate --json` -> typed diagnostics.
 *
 * Exit codes (architecture.md §3.3):
 * - 0: valid, JSON report present;
 * - 1: validation errors, JSON report still present;
 * - 2: the command could not start, stdout is empty.
 *
 * Validation errors never block rendering (ADR-006); only a missing/unreadable report does.
 */

import { ContractError, parseDiagnostics, type DiagnosticsReport } from "../model/diagnostics.js";
import type { OpentpClient } from "./run.js";

export type ValidateFailureKind =
  | "not-found"
  | "unsupported-version"
  | "timeout"
  | "spawn-error"
  | "no-report"
  | "empty-output"
  | "invalid-json"
  | "invalid-report";

export interface ValidateFailure {
  kind: ValidateFailureKind;
  message: string;
  stderr: string;
  exitCode?: number;
}

export type ValidateResult =
  | { ok: true; report: DiagnosticsReport; stderr: string; exitCode: number }
  | { ok: false; error: ValidateFailure };

export async function runValidate(root: string, client: OpentpClient): Promise<ValidateResult> {
  const outcome = await client.validate(root);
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
  if (exitCode === 2) {
    return {
      ok: false,
      error: {
        kind: "no-report",
        message: "opentp validate could not start (exit code 2); no JSON report",
        stderr,
        exitCode,
      },
    };
  }
  if (exitCode !== 0 && exitCode !== 1) {
    return {
      ok: false,
      error: {
        kind: "spawn-error",
        message: `opentp validate exited with unexpected code ${exitCode}`,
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
        message: `opentp validate exited with code ${exitCode} but wrote no JSON to stdout`,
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
        message: `opentp validate returned invalid JSON: ${
          error instanceof Error ? error.message : String(error)
        }`,
        stderr,
        exitCode,
      },
    };
  }

  let report: DiagnosticsReport;
  try {
    report = parseDiagnostics(decoded);
  } catch (error) {
    return {
      ok: false,
      error: {
        kind: "invalid-report",
        message:
          error instanceof ContractError
            ? `opentp validate returned an unexpected report: ${error.message}`
            : `could not read the validation report: ${
                error instanceof Error ? error.message : String(error)
              }`,
        stderr,
        exitCode,
      },
    };
  }

  return { ok: true, report, stderr, exitCode };
}
