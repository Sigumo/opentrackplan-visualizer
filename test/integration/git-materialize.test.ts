import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  addWorktree,
  createGitClient,
  removeWorktree,
  resolveGitContext,
} from "../../src/git/index.js";

const hasGit = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const tempDirs: string[] = [];

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(!hasGit)("git branch materialization", () => {
  it("checks out the plan root from HEAD and from a branch without the working tree", async () => {
    const root = mkdtempSync(join(tmpdir(), "otp-visualizer-worktree-"));
    tempDirs.push(root);
    const repo = join(root, "repo");
    const plan = join(repo, "plan");
    mkdirSync(plan, { recursive: true });
    writeFileSync(join(plan, "opentp.yaml"), "version: base\n");

    git(repo, ["init", "-q"]);
    git(repo, ["config", "user.email", "test@example.com"]);
    git(repo, ["config", "user.name", "Test"]);
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "base"]);
    git(repo, ["branch", "base"]);

    writeFileSync(join(plan, "opentp.yaml"), "version: head\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-q", "-m", "head"]);

    const client = createGitClient();
    const resolved = await resolveGitContext(plan, "base", client);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error(resolved.failure.message);

    const worktrees = join(root, "worktrees");
    mkdirSync(worktrees);
    const head = await addWorktree(client, resolved.context, resolved.context.headCommit, join(worktrees, "head"));
    const base = await addWorktree(client, resolved.context, resolved.context.baseCommit, join(worktrees, "base"));
    try {
      expect(readFileSync(join(head.planRoot, "opentp.yaml"), "utf8")).toBe("version: head\n");
      expect(readFileSync(join(base.planRoot, "opentp.yaml"), "utf8")).toBe("version: base\n");
      expect(resolved.context.planRelPath).toBe("plan");
    } finally {
      await removeWorktree(client, resolved.context, head.worktree);
      await removeWorktree(client, resolved.context, base.worktree);
    }
    expect(existsSync(head.worktree)).toBe(false);
    expect(existsSync(base.worktree)).toBe(false);
  });
});
