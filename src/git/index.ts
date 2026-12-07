/**
 * Local git access for `--compare` (architecture.md ADR-013).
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
import type { FileChangeStatus, FileDiff } from "../model/file-diff.js";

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
  /** Common ancestor of HEAD and <branch>; this is the baseline snapshot. */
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

  const branchTip = await git.run(
    ["rev-parse", "--verify", "--quiet", "--end-of-options", `${branch}^{commit}`],
    planRoot,
  );
  if (!branchTip.ok) {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `could not inspect git branch '${branch}'`,
        stderr: branchTip.failure.message,
      },
    };
  }
  if (branchTip.result.exitCode !== 0 || branchTip.result.stdout.trim() === "") {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `git branch '${branch}' was not found`,
        stderr: branchTip.result.stderr,
      },
    };
  }

  // Baseline is the common ancestor (three-dot/PR semantics), not the branch tip. Using hashes
  // already verified above also avoids passing an untrusted branch name to merge-base.
  const headCommit = head.result.stdout.trim();
  const mergeBase = await git.run(["merge-base", branchTip.result.stdout.trim(), headCommit], planRoot);
  if (!mergeBase.ok) {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `could not compute merge-base of HEAD and '${branch}'`,
        stderr: mergeBase.failure.message,
      },
    };
  }
  if (mergeBase.result.exitCode !== 0 || mergeBase.result.stdout.trim() === "") {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `no common merge-base between HEAD and '${branch}' (unrelated histories?)`,
        stderr: mergeBase.result.stderr,
      },
    };
  }

  return {
    ok: true,
    context: {
      repoRoot,
      planRelPath: planRelPath === "" ? "." : planRelPath,
      headCommit,
      baseCommit: mergeBase.result.stdout.trim(),
      branch,
    },
  };
}

function planRelative(repoPath: string, planRelPath: string): string {
  if (planRelPath === ".") return repoPath;
  const prefix = planRelPath.endsWith("/") ? planRelPath : `${planRelPath}/`;
  return repoPath.startsWith(prefix) ? repoPath.slice(prefix.length) : repoPath;
}

function fileStatus(token: string): FileChangeStatus {
  switch (token.charAt(0)) {
    case "A":
      return "added";
    case "D":
      return "deleted";
    case "R":
      return "renamed";
    case "C":
      // Copies do not have a dedicated display status in the current UI; the new path is added.
      return "added";
    default:
      return "modified";
  }
}

function comparePaths(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type FileDiffResult = { ok: true; files: FileDiff[] } | { ok: false; failure: GitFailure };

/**
 * Reads `git diff <merge-base> <HEAD>` limited to the plan subtree. The merge-base and HEAD
 * arguments are commit hashes verified by {@link resolveGitContext}, so no user-controlled branch
 * name is passed to git at this point.
 */
export async function readFileDiff(git: GitClient, context: GitContext): Promise<FileDiffResult> {
  const scope = context.planRelPath;
  const baseArgs = [
    "--no-pager",
    "diff",
    "--find-renames",
    "--no-color",
    "--no-ext-diff",
    "--unified=3",
  ];
  const names = await git.run(
    [
      ...baseArgs,
      "--name-status",
      "-z",
      context.baseCommit,
      context.headCommit,
      "--",
      scope,
    ],
    context.repoRoot,
  );
  if (!names.ok) {
    return {
      ok: false,
      failure: {
        code: 1,
        message: "could not read the file diff from git",
        stderr: names.failure.message,
      },
    };
  }
  if (names.result.exitCode !== 0) {
    return {
      ok: false,
      failure: {
        code: 1,
        message: `git diff --name-status exited with code ${names.result.exitCode}`,
        stderr: names.result.stderr,
      },
    };
  }

  const tokens = names.result.stdout.split("\0");
  const files: FileDiff[] = [];
  let index = 0;
  while (index < tokens.length) {
    const statusToken = tokens[index];
    index += 1;
    if (statusToken === undefined || statusToken === "") continue;
    const status = fileStatus(statusToken);
    let oldPath: string | undefined;
    let currentPath: string | undefined;
    if (statusToken.startsWith("R") || statusToken.startsWith("C")) {
      oldPath = tokens[index];
      currentPath = tokens[index + 1];
      index += 2;
    } else {
      currentPath = tokens[index];
      index += 1;
    }
    if (currentPath === undefined || currentPath === "") continue;

    const paths = oldPath === undefined ? [currentPath] : [oldPath, currentPath];
    const patch = await git.run(
      [
        ...baseArgs,
        context.baseCommit,
        context.headCommit,
        "--",
        ...paths,
      ],
      context.repoRoot,
    );
    if (!patch.ok) {
      return {
        ok: false,
        failure: {
          code: 1,
          message: `could not read the diff for ${currentPath}`,
          stderr: patch.failure.message,
        },
      };
    }
    if (patch.result.exitCode !== 0) {
      return {
        ok: false,
        failure: {
          code: 1,
          message: `git diff exited with code ${patch.result.exitCode} for ${currentPath}`,
          stderr: patch.result.stderr,
        },
      };
    }
    files.push({
      status,
      path: planRelative(currentPath, scope),
      ...(oldPath === undefined ? {} : { oldPath: planRelative(oldPath, scope) }),
      patch: patch.result.stdout,
    });
  }

  files.sort((a, b) => comparePaths(a.path, b.path) || comparePaths(a.oldPath ?? "", b.oldPath ?? ""));
  return { ok: true, files };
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
