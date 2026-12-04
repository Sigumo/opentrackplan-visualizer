/**
 * CLI orchestration (architecture.md §4, §7).
 *
 * Pipeline: validate (diagnostics) -> generate (model) -> indexes -> render index.html.
 * A refused generate still writes the "plan not loaded" page with diagnostics and stderr.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { DiagnosticsReport } from "../model/diagnostics.js";
import { buildSiteData, type SiteData, type SiteError } from "../model/site.js";
import { createOpentpClient, type OpentpClient, type OpentpClientOptions } from "../opentp/run.js";
import { runGenerate } from "../opentp/generate.js";
import { runValidate } from "../opentp/validate.js";
import { loadViewerScript } from "../render/load-viewer.js";
import { renderSite } from "../render/index.js";
import { GENERATOR, VERSION } from "../version.js";
import { parseCliArgs, USAGE, UsageError, type CliOptions } from "./args.js";

export interface CliDeps {
  createClient(options: OpentpClientOptions): OpentpClient;
  loadViewerScript(): string;
  writeFile(file: string, content: string): Promise<void>;
  cwd: string;
  stdout(line: string): void;
  stderr(line: string): void;
}

function defaultDeps(): CliDeps {
  return {
    createClient: (options) => createOpentpClient(options),
    loadViewerScript: () => loadViewerScript(),
    writeFile: async (file, content) => {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content, "utf8");
    },
    cwd: process.cwd(),
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`),
  };
}

function displayPath(cwd: string, file: string): string {
  const candidate = relative(cwd, file);
  return candidate === "" || candidate.startsWith("..") ? file : candidate;
}

function printFailure(deps: CliDeps, label: string, message: string, stderr: string): void {
  deps.stderr(`✗ ${label}: ${message}`);
  for (const line of stderr.split(/\r?\n/)) {
    if (line !== "") deps.stderr(`  ${line}`);
  }
}

function isBinaryFailure(kind: string): boolean {
  return kind === "not-found" || kind === "unsupported-version";
}

export async function runCli(argv: string[], overrides: Partial<CliDeps> = {}): Promise<number> {
  const deps: CliDeps = { ...defaultDeps(), ...overrides };

  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    deps.stderr(`✗ ${error instanceof UsageError ? error.message : String(error)}`);
    deps.stderr("Try `opentrackplan-visualizer --help`.");
    return 2;
  }

  if (options.help) {
    deps.stdout(USAGE.trimEnd());
    return 0;
  }
  if (options.version) {
    deps.stdout(`opentrackplan-visualizer ${VERSION}`);
    return 0;
  }

  const planRoot = resolve(deps.cwd, options.planRoot);
  try {
    if (!statSync(planRoot).isDirectory()) {
      deps.stderr(`✗ plan root is not a directory: ${planRoot}`);
      return 2;
    }
  } catch {
    deps.stderr(`✗ plan root not found: ${planRoot}`);
    return 2;
  }

  const outFile = join(resolve(deps.cwd, options.out), "index.html");
  const client = deps.createClient({
    ...(options.opentp === undefined ? {} : { bin: options.opentp }),
    verbose: options.verbose,
    log: deps.stderr,
    cwd: deps.cwd,
  });

  // Step 2: validate first, as defined by architecture.md §4.
  const validation = await runValidate(planRoot, client);
  if (!validation.ok && isBinaryFailure(validation.error.kind)) {
    printFailure(deps, "opentp is unavailable", validation.error.message, validation.error.stderr);
    return 2;
  }

  // Step 3: generate the model.
  const generation = await runGenerate(planRoot, client);
  if (!generation.ok && isBinaryFailure(generation.error.kind)) {
    printFailure(deps, "opentp is unavailable", generation.error.message, generation.error.stderr);
    return 2;
  }

  const diagnostics: DiagnosticsReport | null = validation.ok ? validation.report : null;
  const title =
    options.title ??
    (generation.ok ? generation.model.info.title : null) ??
    "OpenTrackPlan Visualizer";

  let exitCode = 0;
  let data: SiteData;
  if (generation.ok) {
    if (!validation.ok) {
      deps.stderr(`⚠ opentp validate failed: ${validation.error.message}`);
      if (validation.error.stderr.trim() !== "") {
        for (const line of validation.error.stderr.split(/\r?\n/)) {
          if (line !== "") deps.stderr(`  ${line}`);
        }
      }
    }
    data = buildSiteData({
      model: generation.model,
      diagnostics,
      title,
      generator: GENERATOR,
      ...(validation.ok
        ? {}
        : {
            diagnosticsError: {
              title: "validate --json failed",
              message: validation.error.message,
              stderr: validation.error.stderr,
            } satisfies SiteError,
          }),
    });
  } else {
    exitCode = 1;
    printFailure(deps, "Could not load the plan", generation.error.message, generation.error.stderr);
    const errors: SiteError[] = [
      {
        title: "opentp generate json failed",
        message: generation.error.message,
        stderr: generation.error.stderr,
      },
    ];
    if (!validation.ok) {
      errors.push({
        title: "opentp validate --json failed",
        message: validation.error.message,
        stderr: validation.error.stderr,
      });
    }
    data = buildSiteData({
      model: null,
      diagnostics,
      title,
      generator: GENERATOR,
      errors,
    });
  }

  let viewerScript: string;
  try {
    viewerScript = deps.loadViewerScript();
  } catch (error) {
    deps.stderr(
      `✗ could not load the viewer bundle: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }

  const html = renderSite({ data, viewerScript });
  try {
    await deps.writeFile(outFile, html);
  } catch (error) {
    deps.stderr(`✗ could not write ${outFile}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }

  if (generation.ok) {
    const errors = diagnostics?.errors.length ?? 0;
    const warnings = diagnostics?.warnings.length ?? 0;
    const report =
      diagnostics === null
        ? "validation report unavailable"
        : `${errors} error(s), ${warnings} warning(s)`;
    deps.stdout(
      `✓ Wrote ${displayPath(deps.cwd, outFile)} (${generation.model.events.length} events, ${report})`,
    );
  } else {
    deps.stdout(`⚠ Plan not loaded; wrote ${displayPath(deps.cwd, outFile)} with diagnostics and stderr`);
  }

  if (options.strict) {
    if (diagnostics === null) {
      deps.stderr("✗ --strict: the validation report is unavailable");
      return 1;
    }
    if (diagnostics.errors.length > 0) {
      deps.stderr(`✗ --strict: ${diagnostics.errors.length} validation error(s)`);
      return 1;
    }
  }
  return exitCode;
}
