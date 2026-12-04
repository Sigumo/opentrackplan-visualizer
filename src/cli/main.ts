/**
 * CLI orchestration (architecture.md §4, §7).
 *
 * Normal pipeline: validate -> generate -> indexes -> render index.html.
 * Compare pipeline (ADR-011): git preconditions -> two detached worktrees (HEAD and <branch>) ->
 * validate/generate each snapshot -> structural PlanModel diff -> render the Diff view.
 *
 * A refused generate still writes the "plan not loaded" page with diagnostics and stderr. Git
 * precondition failures are fail-closed: no opentp call and no site write.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import type { DiagnosticsReport } from "../model/diagnostics.js";
import { buildPlanDiff, summarizePlanDiff, type PlanDiff } from "../model/diff.js";
import { buildSiteData, type CompareSiteData, type SiteData, type SiteError } from "../model/site.js";
import { createOpentpClient, type OpentpClient, type OpentpClientOptions } from "../opentp/run.js";
import { runGenerate, type GenerateResult } from "../opentp/generate.js";
import { runValidate, type ValidateResult } from "../opentp/validate.js";
import {
  addWorktree,
  createGitClient,
  removeWorktree,
  resolveGitContext,
  type GitClient,
  type GitContext,
} from "../git/index.js";
import { loadViewerScript } from "../render/load-viewer.js";
import { renderSite } from "../render/index.js";
import { GENERATOR, VERSION } from "../version.js";
import { parseCliArgs, USAGE, UsageError, type CliOptions } from "./args.js";

export interface CliDeps {
  createClient(options: OpentpClientOptions): OpentpClient;
  loadViewerScript(): string;
  writeFile(file: string, content: string): Promise<void>;
  git?: GitClient;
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
    git: createGitClient(),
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

function printStderrLines(deps: CliDeps, stderr: string): void {
  for (const line of stderr.split(/\r?\n/)) {
    if (line !== "") deps.stderr(`  ${line}`);
  }
}

function isBinaryFailure(kind: string): boolean {
  return kind === "not-found" || kind === "unsupported-version";
}

interface SideLoad {
  validation: ValidateResult;
  generation: GenerateResult;
}

function sideDiagnostics(side: SideLoad): DiagnosticsReport | null {
  return side.validation.ok ? side.validation.report : null;
}

function warnValidation(deps: CliDeps, label: string, validation: ValidateResult): void {
  if (validation.ok) return;
  deps.stderr(`⚠ ${label} validate failed: ${validation.error.message}`);
  printStderrLines(deps, validation.error.stderr);
}

/** Writes the rendered site; returns a process exit code when rendering/writing fails. */
async function renderAndWrite(data: SiteData, deps: CliDeps, outFile: string): Promise<number> {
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
  return 0;
}

function strictFailure(deps: CliDeps, diagnostics: DiagnosticsReport | null): number | null {
  if (diagnostics === null) {
    deps.stderr("✗ --strict: the validation report is unavailable");
    return 1;
  }
  if (diagnostics.errors.length > 0) {
    deps.stderr(`✗ --strict: ${diagnostics.errors.length} validation error(s)`);
    return 1;
  }
  return null;
}

async function runNormal(
  planRoot: string,
  outFile: string,
  options: CliOptions,
  deps: CliDeps,
  client: OpentpClient,
): Promise<number> {
  const validation = await runValidate(planRoot, client);
  if (!validation.ok && isBinaryFailure(validation.error.kind)) {
    printFailure(deps, "opentp is unavailable", validation.error.message, validation.error.stderr);
    return 2;
  }
  const generation = await runGenerate(planRoot, client);
  if (!generation.ok && isBinaryFailure(generation.error.kind)) {
    printFailure(deps, "opentp is unavailable", generation.error.message, generation.error.stderr);
    return 2;
  }
  const side: SideLoad = { validation, generation };

  const diagnostics = sideDiagnostics(side);
  const title =
    options.title ??
    (side.generation.ok ? side.generation.model.info.title : null) ??
    "OpenTrackPlan Visualizer";

  let exitCode = 0;
  let data: SiteData;
  if (side.generation.ok) {
    warnValidation(deps, "opentp", side.validation);
    data = buildSiteData({
      model: side.generation.model,
      diagnostics,
      title,
      generator: GENERATOR,
      ...(side.validation.ok
        ? {}
        : {
            diagnosticsError: {
              title: "validate --json failed",
              message: side.validation.error.message,
              stderr: side.validation.error.stderr,
            } satisfies SiteError,
          }),
    });
  } else {
    exitCode = 1;
    printFailure(
      deps,
      "Could not load the plan",
      side.generation.error.message,
      side.generation.error.stderr,
    );
    const errors: SiteError[] = [
      {
        title: "opentp generate json failed",
        message: side.generation.error.message,
        stderr: side.generation.error.stderr,
      },
    ];
    if (!side.validation.ok) {
      errors.push({
        title: "opentp validate --json failed",
        message: side.validation.error.message,
        stderr: side.validation.error.stderr,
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

  const writeCode = await renderAndWrite(data, deps, outFile);
  if (writeCode !== 0) return writeCode;

  if (side.generation.ok) {
    const errors = diagnostics?.errors.length ?? 0;
    const warnings = diagnostics?.warnings.length ?? 0;
    const report =
      diagnostics === null
        ? "validation report unavailable"
        : `${errors} error(s), ${warnings} warning(s)`;
    deps.stdout(
      `✓ Wrote ${displayPath(deps.cwd, outFile)} (${side.generation.model.events.length} events, ${report})`,
    );
  } else {
    deps.stdout(`⚠ Plan not loaded; wrote ${displayPath(deps.cwd, outFile)} with diagnostics and stderr`);
  }

  if (options.strict) {
    const strict = strictFailure(deps, diagnostics);
    if (strict !== null) return strict;
  }
  return exitCode;
}

function compareErrors(
  head: SideLoad,
  base: SideLoad,
  branch: string,
): SiteError[] {
  const errors: SiteError[] = [];
  if (!head.generation.ok) {
    errors.push({
      title: "HEAD: opentp generate json failed",
      message: head.generation.error.message,
      stderr: head.generation.error.stderr,
    });
  }
  if (!base.generation.ok) {
    errors.push({
      title: `Baseline '${branch}': opentp generate json failed`,
      message: base.generation.error.message,
      stderr: base.generation.error.stderr,
    });
  }
  return errors;
}

function compareTitle(options: CliOptions, head: SideLoad): string {
  return (
    options.title ??
    (head.generation.ok ? head.generation.model.info.title : null) ??
    "OpenTrackPlan Visualizer"
  );
}

function compareReport(diff: PlanDiff): string {
  const summary = summarizePlanDiff(diff);
  return (
    `HEAD ${diff.headCommit.slice(0, 8)} vs ${diff.branch} ${diff.baseCommit.slice(0, 8)}: ` +
    `${summary.events.added} event(s) added, ${summary.events.removed} removed, ` +
    `${summary.events.modified} modified`
  );
}

async function cleanupCompare(
  git: GitClient,
  context: GitContext,
  worktrees: string[],
  tempRoot: string,
): Promise<void> {
  for (const worktree of [...worktrees].reverse()) {
    await removeWorktree(git, context, worktree);
  }
  await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
}

async function runCompare(
  planRoot: string,
  outFile: string,
  options: CliOptions,
  branch: string,
  deps: CliDeps,
  client: OpentpClient,
  context: GitContext,
  git: GitClient,
): Promise<number> {
  let tempRoot: string;
  try {
    tempRoot = await mkdtemp(join(tmpdir(), "otp-visualizer-compare-"));
  } catch (error) {
    deps.stderr(
      `✗ --compare: could not create a temporary directory: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return 1;
  }

  const worktrees: string[] = [];
  try {
    const headSide = await addWorktree(git, context, context.headCommit, join(tempRoot, "head"));
    worktrees.push(headSide.worktree);
    const baseSide = await addWorktree(git, context, context.baseCommit, join(tempRoot, "base"));
    worktrees.push(baseSide.worktree);

    for (const [label, root] of [
      ["HEAD", headSide.planRoot],
      [`branch '${branch}'`, baseSide.planRoot],
    ] as const) {
      try {
        if (!statSync(root).isDirectory()) {
          deps.stderr(`✗ --compare: plan root is not a directory in ${label}: ${context.planRelPath}`);
          return 1;
        }
      } catch {
        deps.stderr(`✗ --compare: plan root '${context.planRelPath}' does not exist in ${label}`);
        return 1;
      }
    }

    const headValidation = await runValidate(headSide.planRoot, client);
    if (!headValidation.ok && isBinaryFailure(headValidation.error.kind)) {
      printFailure(deps, "opentp is unavailable", headValidation.error.message, headValidation.error.stderr);
      return 2;
    }
    const baseValidation = await runValidate(baseSide.planRoot, client);
    if (!baseValidation.ok && isBinaryFailure(baseValidation.error.kind)) {
      printFailure(deps, "opentp is unavailable", baseValidation.error.message, baseValidation.error.stderr);
      return 2;
    }
    const headGeneration = await runGenerate(headSide.planRoot, client);
    if (!headGeneration.ok && isBinaryFailure(headGeneration.error.kind)) {
      printFailure(deps, "opentp is unavailable", headGeneration.error.message, headGeneration.error.stderr);
      return 2;
    }
    const baseGeneration = await runGenerate(baseSide.planRoot, client);
    if (!baseGeneration.ok && isBinaryFailure(baseGeneration.error.kind)) {
      printFailure(deps, "opentp is unavailable", baseGeneration.error.message, baseGeneration.error.stderr);
      return 2;
    }
    const head: SideLoad = { validation: headValidation, generation: headGeneration };
    const base: SideLoad = { validation: baseValidation, generation: baseGeneration };

    const title = compareTitle(options, head);
    let data: SiteData;
    let exitCode = 0;
    let diff: PlanDiff | null = null;
    if (head.generation.ok && base.generation.ok) {
      warnValidation(deps, "HEAD", head.validation);
      warnValidation(deps, `branch '${branch}'`, base.validation);
      diff = buildPlanDiff({
        base: base.generation.model,
        head: head.generation.model,
        branch,
        headCommit: context.headCommit,
        baseCommit: context.baseCommit,
      });
      const compare: CompareSiteData = {
        branch,
        headCommit: context.headCommit,
        baseCommit: context.baseCommit,
        baseline: base.generation.model,
        baselineDiagnostics: sideDiagnostics(base),
        diff,
      };
      data = buildSiteData({
        model: head.generation.model,
        diagnostics: sideDiagnostics(head),
        title,
        generator: GENERATOR,
        compare,
        ...(head.validation.ok
          ? {}
          : {
              diagnosticsError: {
                title: "validate --json failed",
                message: head.validation.error.message,
                stderr: head.validation.error.stderr,
              } satisfies SiteError,
            }),
      });
    } else {
      exitCode = 1;
      if (!head.generation.ok) {
        printFailure(deps, "HEAD: could not load the plan", head.generation.error.message, head.generation.error.stderr);
      }
      if (!base.generation.ok) {
        printFailure(
          deps,
          `branch '${branch}': could not load the plan`,
          base.generation.error.message,
          base.generation.error.stderr,
        );
      }
      const diagnostics = sideDiagnostics(head) ?? sideDiagnostics(base);
      data = buildSiteData({
        model: null,
        diagnostics,
        title,
        generator: GENERATOR,
        errors: compareErrors(head, base, branch),
      });
    }

    const writeCode = await renderAndWrite(data, deps, outFile);
    if (writeCode !== 0) return writeCode;

    if (head.generation.ok && base.generation.ok && diff !== null) {
      deps.stdout(
        `✓ Wrote ${displayPath(deps.cwd, outFile)} (${compareReport(diff)})`,
      );
    } else {
      deps.stdout(`⚠ Compare plan not loaded; wrote ${displayPath(deps.cwd, outFile)} with diagnostics and stderr`);
    }

    if (options.strict) {
      const strict = strictFailure(deps, sideDiagnostics(head));
      if (strict !== null) return strict;
    }
    return exitCode;
  } catch (error) {
    if (error instanceof Error && error.name === "GitOperationError") {
      deps.stderr(`✗ --compare: ${error.message}`);
      const stderr = (error as Error & { stderr?: string }).stderr ?? "";
      printStderrLines(deps, stderr);
    } else {
      deps.stderr(
        `✗ --compare: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return 1;
  } finally {
    await cleanupCompare(git, context, worktrees, tempRoot);
  }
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
  const git = deps.git ?? createGitClient();

  // --compare must fail closed before opentp runs or the output is touched.
  let gitContext: GitContext | null = null;
  if (options.compare !== undefined) {
    const resolved = await resolveGitContext(planRoot, options.compare, git);
    if (!resolved.ok) {
      printFailure(deps, "--compare", resolved.failure.message, resolved.failure.stderr);
      return resolved.failure.code;
    }
    gitContext = resolved.context;
  }

  const client = deps.createClient({
    ...(options.opentp === undefined ? {} : { bin: options.opentp }),
    verbose: options.verbose,
    log: deps.stderr,
    cwd: deps.cwd,
  });

  if (options.compare !== undefined) {
    if (gitContext === null) {
      deps.stderr("✗ --compare: internal git context is missing");
      return 1;
    }
    return runCompare(planRoot, outFile, options, options.compare, deps, client, gitContext, git);
  }

  return runNormal(planRoot, outFile, options, deps, client);
}
