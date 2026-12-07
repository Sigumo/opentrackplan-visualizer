import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { CommandOutcome } from "../../src/opentp/run.js";
import { resolveGitContext, type GitClient } from "../../src/git/index.js";

const tempDirs: string[] = [];

function tempPlan(): { root: string; plan: string } {
  const root = mkdtempSync(join(tmpdir(), "otp-visualizer-git-"));
  tempDirs.push(root);
  const plan = join(root, "plan");
  mkdirSync(plan, { recursive: true });
  return { root, plan };
}

function success(stdout = "", stderr = ""): CommandOutcome {
  return { ok: true, result: { exitCode: 0, stdout, stderr } };
}

function exit(code: number, stdout = "", stderr = ""): CommandOutcome {
  return { ok: true, result: { exitCode: code, stdout, stderr } };
}

function missing(): CommandOutcome {
  return { ok: false, failure: { kind: "not-found", message: "spawn git ENOENT", stderr: "" } };
}

function gitWith(handler: (args: string[]) => CommandOutcome): GitClient {
  return { run: async (args) => handler(args) };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("--compare git preconditions", () => {
  it("fails with exit code 2 when git is not installed", async () => {
    const { plan } = tempPlan();
    const result = await resolveGitContext(plan, "main", gitWith(() => missing()));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.code).toBe(2);
    expect(result.failure.message).toContain("git is required");
  });

  it("fails with exit code 2 when the plan root is not in a repository", async () => {
    const { plan } = tempPlan();
    const result = await resolveGitContext(
      plan,
      "main",
      gitWith((args) => {
        if (args[0] === "--version") return success("git version 2.43\n");
        if (args[0] === "rev-parse" && args.includes("--show-toplevel")) {
          return exit(128, "", "not a git repository");
        }
        return success("");
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.code).toBe(2);
    expect(result.failure.message).toContain("not inside a git repository");
    expect(result.failure.stderr).toContain("not a git repository");
  });

  it("fails with exit code 1 when the branch does not exist", async () => {
    const { plan } = tempPlan();
    const result = await resolveGitContext(
      plan,
      "missing-branch",
      gitWith((args) => {
        if (args[0] === "--version") return success("git version 2.43\n");
        if (args.includes("--show-toplevel")) return success(`${plan}\n`);
        if (args.includes("HEAD^{commit}")) return success(`${"a".repeat(40)}\n`);
        return exit(1, "", "unknown revision");
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.code).toBe(1);
    expect(result.failure.message).toContain("was not found");
  });

  it("fails with exit code 1 when HEAD and the branch have no merge-base", async () => {
    const { plan } = tempPlan();
    const result = await resolveGitContext(
      plan,
      "unrelated",
      gitWith((args) => {
        if (args[0] === "--version") return success("git version 2.43\n");
        if (args.includes("--show-toplevel")) return success(`${plan}\n`);
        if (args.includes("HEAD^{commit}")) return success(`${"a".repeat(40)}\n`);
        if (args[0] === "merge-base") return exit(1, "", "fatal: no merge base");
        return success(`${"b".repeat(40)}\n`);
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.failure.code).toBe(1);
    expect(result.failure.message).toContain("no common merge-base");
  });

  it("returns the repo root, relative plan path, HEAD and merge-base", async () => {
    const { root, plan } = tempPlan();
    const result = await resolveGitContext(
      plan,
      "base",
      gitWith((args) => {
        if (args[0] === "--version") return success("git version 2.43\n");
        if (args.includes("--show-toplevel")) return success(`${root}\n`);
        if (args.includes("HEAD^{commit}")) return success(`${"a".repeat(40)}\n`);
        if (args[0] === "merge-base") return success(`${"c".repeat(40)}\n`);
        return success(`${"b".repeat(40)}\n`);
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.context.repoRoot).toBe(realpathSync(root));
    expect(result.context.planRelPath).toBe("plan");
    expect(result.context.headCommit).toBe("a".repeat(40));
    expect(result.context.baseCommit).toBe("c".repeat(40));
  });
});
