/**
 * Local git access for `--compare` (architecture.md ADR-011).
 *
 * The compare mode is fail-closed: missing git, a plan root outside a repository, or an unknown
 * branch aborts before any opentp process or site write. Only committed snapshots are compared;
 * the working tree is never read.
 *
 * Materialization uses `git worktree add --detach`, so it needs no system `tar` and works on the
 * platforms supported by git. The caller owns the temporary parent directory and must remove the
 * worktrees (best effort) before deleting it.
 */

import { realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import type { CommandOutcome, CommandRunner } from "../opentp/run.js";
import { runProcess } from "../opentp/run.js";

export interface GitClient {
  run(args: string[], cwd: string): Promise<CommandOutcome>;
}

export interface GitClientOptions {
  bin?: string;
  runner?: CommandRunner;
}

export function createGitClient(options: GitClientOptions = {}): GitClient {
  const bin = options.bin ?? "git";
  const runner = options.runner ?? runProcess;
  return {
    run: (args, cwd) => runner(bin, args, { cwd }),
  };
}

export interface GitContext {
  /** Absolute repository top-level. */
  repoRoot: string;
  /** Plan root relative to the repository root; "." when the plan is at the root. */
  planRelPath: string;
  /** Commit selected by HEAD (the current branch tip). */
  headCommit: string;
  /** Commit selected by <branch>. */
  baseCommit: string;
  branch: string;
}

export type GitFailureCode = 1 | 2;

export interface GitFailure {
  code: GitFailureCode;
  message: string;
  stderr: string;
}

export type GitContextResult =
  | { ok: true; context: GitContext }
  | { ok: false; failure: GitFailure };

export class GitOperationError extends Error {
  readonly stderr: string;

  constructor(message: string, stderr = "") {
    super(message);
    this.name = "GitOperationError";
    this.stderr = stderr;
  }
}

function commandFailed(outcome: CommandOutcome): string {
  return outcome.ok
    ? `git exited with code ${outcome.result.exitCode}`
    : outcome.failure.message;
}

function stderrOf(outcome: CommandOutcome): string {
  return outcome.ok ? outcome.result.stderr : outcome.failure.stderr;
}

/**
 * Resolves and verifies all git preconditions. Failure codes are the public CLI contract:
 * 2 = git unavailable or plan root not inside a repository; 1 = branch not found.
 */
export async function resolveGitContext(
  planRoot: string,
  branch: string,
  git: GitClient,
): Promise<GitContextResult> {
  const version = await git.run(["--version"], planRoot);
  if (!version.ok) {
    return {
      ok: false,
      failure: {
        code: 2,
        message:
          "git is required for --compare but could not be started; install git and make it available on PATH",
        stderr: version.failure.message,
      },
    };
  }
  if (version.result.exitCode !== 0) {
    return {
      ok: false,
      failure: {
        code: 2,
        message: `git is required for --compare: ${commandFailed(version)}`,
        stderr: version.result.stderr,
      },
    };
  }

  const topLevel = await git.run(["rev-parse", "--show-toplevel"], planRoot);
  if (!topLevel.ok) {
    return {
      ok: false,
      failure: {
        code: 2,
        message: "could not inspect the git repository for --compare",
        stderr: topLevel.failure.message,
      },
    };
  }
  if (topLevel.result.exitCode !== 0) {
    return {
      ok: false,
      failure: {
        code: 2,
        message: `plan root is not inside a git repository: ${planRoot}`,
        stderr: topLevel.result.stderr,
      },
    };
  }

  const discoveredRoot = topLevel.result.stdout.trim();
  if (discoveredRoot === "") {
    return {
      ok: false,
      failure: { code: 2, message: `git returned an empty repository root for ${planRoot}`, stderr: "" },
    };
  }

  let repoRoot: string;
  let resolvedPlanRoot: string;
  try {
    repoRoot = await realpath(discoveredRoot);
    resolvedPlanRoot = await realpath(planRoot);
  } catch (error) {
    return {
      ok: false,
      failure: {
        code: 2,
        message: `could not resolve the repository/plan path: ${
          error instanceof Error ? error.message : String(error)
        }`,
        stderr: "",
      },
    };
  }

  const planRelPath = relative(repoRoot, resolvedPlanRoot);
  if (planRelPath.startsWith("..") || isAbsolute(planRelPath)) {
    return {
      ok: false,
      failure: {
        code: 2,
        message: `plan root is not inside the repository root ${repoRoot}: ${resolvedPlanRoot}`,
        stderr: "",
      },
    };
  }

  const head = await git.run(["rev-parse", "--verify", "--quiet", "--end-of-options", "HEAD^{commit}"], planRoot);
  if (!head.ok || head.result.exitCode !== 0 || head.result.stdout.trim() === "") {
    return {
      ok: false,
      failure: {
        code: 2,
        message: `the git repository has no HEAD commit to compare: ${repoRoot}`,
        stderr: stderrOf(head),
      },
    };
  }

  const base = await git.run(
    ["rev-parse", "--verify", "--quiet", "--end-of-options", `${branch}^{commit}`],
    planRoot,
  );
  if (!base.ok) {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `could not inspect git branch '${branch}'`,
        stderr: base.failure.message,
      },
    };
  }
  if (base.result.exitCode !== 0 || base.result.stdout.trim() === "") {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `git branch '${branch}' was not found`,
        stderr: base.result.stderr,
      },
    };
  }

  return {
    ok: true,
    context: {
      repoRoot,
      planRelPath: planRelPath === "" ? "." : planRelPath,
      headCommit: head.result.stdout.trim(),
      baseCommit: base.result.stdout.trim(),
      branch,
    },
  };
}

export interface MaterializedSide {
  /** Worktree root. */
  worktree: string;
  /** Plan root inside the worktree. */
  planRoot: string;
}

/**
 * Adds a detached worktree for one commit and returns the plan root inside it.
 * Throws {@link GitOperationError} with git's stderr on failure.
 */
export async function addWorktree(
  git: GitClient,
  context: GitContext,
  commit: string,
  worktree: string,
): Promise<MaterializedSide> {
  const outcome = await git.run(
    ["worktree", "add", "--detach", worktree, commit],
    context.repoRoot,
  );
  if (!outcome.ok) {
    throw new GitOperationError(`could not create a git worktree: ${outcome.failure.message}`, outcome.failure.stderr);
  }
  if (outcome.result.exitCode !== 0) {
    throw new GitOperationError(
      `git worktree add exited with code ${outcome.result.exitCode}`,
      outcome.result.stderr,
    );
  }
  return {
    worktree,
    planRoot: context.planRelPath === "." ? worktree : join(worktree, context.planRelPath),
  };
}

/** Best-effort removal; cleanup failures must not hide a successfully written site. */
export async function removeWorktree(
  git: GitClient,
  context: GitContext,
  worktree: string,
): Promise<void> {
  try {
    await git.run(["worktree", "remove", "--force", worktree], context.repoRoot);
  } catch {
    // Fall through to prune; the caller also removes the temporary parent.
  }
  try {
    await git.run(["worktree", "prune"], context.repoRoot);
  } catch {
    // Best effort only.
  }
}
