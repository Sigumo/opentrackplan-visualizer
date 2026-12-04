/**
 * `opentp generate json` -> typed plan model.
 *
 * Failure modes (architecture.md §4):
 * - the binary cannot be started / is too old -> `not-found` / `unsupported-version`;
 * - the command refuses an incompletely loadable plan (exit 1) and writes no JSON -> `refused`;
 * - the JSON is empty or is not the documented document -> `empty-output` / `invalid-json`;
 * - the JSON does not match the contract -> `invalid-model`;
 * - the temporary output file cannot be created/read -> `io`.
 *
 * A refused generate is not an exception: the CLI renders the "plan not loaded" state with the
 * stderr diagnostics. The structured result lets it do that without losing detail.
 *
 * Large exports are written with `opentp generate json --output <tempfile>` and read from disk.
 * Older opentp versions implement stdout with `console.log` + `process.exit`; piping tens of MB
 * through a pipe can therefore deliver truncated JSON. The output file is complete after exit.
 */

import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  | "invalid-model"
  | "io";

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
  let tempDir: string;
  try {
    tempDir = await mkdtemp(join(tmpdir(), "otp-visualizer-generate-"));
  } catch (error) {
    return {
      ok: false,
      error: {
        kind: "io",
        message: `could not create a temporary output directory: ${
          error instanceof Error ? error.message : String(error)
        }`,
        stderr: "",
      },
    };
  }
  const outputPath = join(tempDir, "model.json");

  try {
    const outcome = await client.generate(root, { outputPath });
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

    // Prefer the completed file; fall back to stdout for injected test clients and older
    // combinations that ignore --output.
    let json = stdout;
    if (existsSync(outputPath)) {
      try {
        json = await readFile(outputPath, "utf8");
      } catch (error) {
        return {
          ok: false,
          error: {
            kind: "io",
            message: `could not read the generated JSON file: ${
              error instanceof Error ? error.message : String(error)
            }`,
            stderr,
            exitCode,
          },
        };
      }
    }

    if (json.trim() === "") {
      return {
        ok: false,
        error: {
          kind: "empty-output",
          message: "opentp generate json wrote no JSON to stdout or the output file",
          stderr,
          exitCode,
        },
      };
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(json) as unknown;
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
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
