/**
 * Subprocess wrapper for the opentp CLI.
 *
 * Responsibilities (AGENTS.md §5):
 * - resolve the binary: explicit `--opentp` -> `opentp` in PATH -> `npx --no-install opentp`;
 * - run with `--root`, capturing stdout (the JSON document) and stderr (logs) separately;
 * - enforce a timeout and return a typed result or a structured failure.
 *
 * `npx --no-install` is deliberate: the visualizer must work offline and never download a package
 * at runtime (AGENTS.md §3). `opentp` is distributed as a binary; `npx` is a best-effort fallback
 * for environments that already have the package installed.
 */

import { spawn } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, isAbsolute, join, resolve } from "node:path";

export type BinaryFailureKind = "not-found" | "unsupported-version" | "timeout" | "spawn-error";

export interface CommandSuccess {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface CommandFailure {
  kind: BinaryFailureKind;
  message: string;
  stderr: string;
}

export type CommandOutcome =
  | { ok: true; result: CommandSuccess }
  | { ok: false; failure: CommandFailure };

export interface RunProcessOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  /** Safety cap for captured stdout/stderr; exceeding it kills the process. */
  maxBytes?: number;
}

/** Injectable for tests; production uses {@link runProcess}. */
export type CommandRunner = (
  command: string,
  args: string[],
  options: RunProcessOptions,
) => Promise<CommandOutcome>;

const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;

/** Runs a command without a shell, capturing stdout and stderr separately. */
export function runProcess(
  command: string,
  args: string[],
  options: RunProcessOptions = {},
): Promise<CommandOutcome> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  return new Promise<CommandOutcome>((resolvePromise) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolvePromise({
        ok: false,
        failure: {
          kind: "spawn-error",
          message: error instanceof Error ? error.message : String(error),
          stderr: "",
        },
      });
      return;
    }

    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let overflow = false;

    const finish = (outcome: CommandOutcome): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(outcome);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    const capture = (stream: "stdout" | "stderr", chunk: string): void => {
      if (stream === "stdout") stdout += chunk;
      else stderr += chunk;
      if (stdout.length + stderr.length > maxBytes) {
        overflow = true;
        child.kill("SIGKILL");
      }
    };

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => capture("stdout", chunk));
    child.stderr?.on("data", (chunk: string) => capture("stderr", chunk));

    child.on("error", (error: NodeJS.ErrnoException) => {
      const notFound = error.code === "ENOENT" || error.code === "ENOTDIR";
      finish({
        ok: false,
        failure: {
          kind: notFound ? "not-found" : "spawn-error",
          message: error.message,
          stderr,
        },
      });
    });

    child.on("close", (code, signal) => {
      if (timedOut) {
        finish({
          ok: false,
          failure: {
            kind: "timeout",
            message: `command timed out after ${timeoutMs} ms: ${command}`,
            stderr,
          },
        });
        return;
      }
      if (overflow) {
        finish({
          ok: false,
          failure: {
            kind: "spawn-error",
            message: `command output exceeded ${maxBytes} bytes: ${command}`,
            stderr,
          },
        });
        return;
      }
      if (code === null) {
        finish({
          ok: false,
          failure: {
            kind: "spawn-error",
            message: `command terminated by signal ${signal ?? "unknown"}: ${command}`,
            stderr,
          },
        });
        return;
      }
      finish({ ok: true, result: { exitCode: code, stdout, stderr } });
    });
  });
}

function executableCandidates(name: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  if (platform !== "win32") return [name];
  const extensions = (env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD")
    .split(";")
    .filter(Boolean)
    .map((extension) => extension.toLowerCase());
  const lower = name.toLowerCase();
  if (extensions.some((extension) => lower.endsWith(extension))) return [name];
  return [name, ...extensions.map((extension) => `${name}${extension}`)];
}

/** Finds an executable on PATH (like `which`), without invoking a shell. */
export function findExecutable(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const candidates = executableCandidates(name, env, platform);
  const check = (candidate: string): string | null => {
    try {
      const stat = statSync(candidate);
      if (!stat.isFile()) return null;
      accessSync(candidate, platform === "win32" ? constants.F_OK : constants.X_OK);
      return candidate;
    } catch {
      return null;
    }
  };

  if (isAbsolute(name) || name.includes("/") || name.includes("\\")) {
    return check(resolve(name));
  }

  const pathValue = env["PATH"] ?? "";
  for (const directory of pathValue.split(delimiter)) {
    if (directory === "") continue;
    for (const candidate of candidates) {
      const found = check(join(directory, candidate));
      if (found !== null) return found;
    }
  }
  return null;
}

export interface ResolvedOpentp {
  command: string;
  /** Arguments placed before the opentp subcommand (the npx fallback puts its own here). */
  prefixArgs: string[];
  source: "explicit" | "path" | "npx";
  version: string | null;
}

export type ResolveOutcome =
  | { ok: true; resolved: ResolvedOpentp }
  | { ok: false; failure: CommandFailure };

export interface ResolveOptions {
  /** The `--opentp <bin>` value, when given. */
  bin?: string;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  runner?: CommandRunner;
  timeoutMs?: number;
}

const INSTALL_HINT =
  "Install opentp >= 0.7.4 (0.7.4–0.9.x reads OpenTrackPlan 2026-01, 0.10+ reads 2026-09; " +
  "see https://opentp.dev/docs/cli/) or pass --opentp <path-to-opentp>.";

interface ProbeResult {
  ok: boolean;
  failure?: CommandFailure;
  version: string | null;
}

function parseVersion(output: string): string | null {
  const match =
    /opentp\s+v?(\d+\.\d+\.\d+)/i.exec(output) ??
    /\bv(\d+\.\d+\.\d+)\b/i.exec(output);
  return match?.[1] ?? null;
}

function versionProblem(version: string): string | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (match === null) return null;
  const [major = 0, minor = 0, patch = 0] = match.slice(1).map(Number);
  if (major > 0) return null;
  if (minor > 7) return null;
  if (minor === 7 && patch >= 4) return null;
  return (
    `opentp ${version} is too old; this visualizer supports opentp >= 0.7.4 ` +
    "(0.7.4–0.9.x reads OpenTrackPlan 2026-01, 0.10+ reads 2026-09). " +
    "Upgrade opentp or pass --opentp <path-to-opentp>."
  );
}

async function probe(
  command: string,
  prefixArgs: string[],
  runner: CommandRunner,
  options: ResolveOptions,
): Promise<ProbeResult> {
  const outcome = await runner(command, [...prefixArgs, "--version"], {
    cwd: options.cwd,
    env: options.env,
    timeoutMs: options.timeoutMs ?? 10_000,
  });
  if (!outcome.ok) {
    return { ok: false, failure: outcome.failure, version: null };
  }
  if (outcome.result.exitCode !== 0) {
    return {
      ok: false,
      failure: {
        kind: "not-found",
        message:
          `${command} ${[...prefixArgs, "--version"].join(" ")} exited with code ` +
          `${outcome.result.exitCode}`,
        stderr: outcome.result.stderr,
      },
      version: null,
    };
  }
  const version = parseVersion(outcome.result.stdout + "\n" + outcome.result.stderr);
  if (version !== null) {
    const problem = versionProblem(version);
    if (problem !== null) {
      return {
        ok: false,
        failure: { kind: "unsupported-version", message: problem, stderr: outcome.result.stderr },
        version,
      };
    }
  }
  return { ok: true, version };
}

/**
 * Resolves the opentp binary. Explicit `--opentp` wins; otherwise `opentp` from PATH; otherwise
 * `npx --no-install opentp`. Each candidate is probed with `--version`, which also rejects
 * opentp < 0.10 with a clear message (ADR-005).
 */
export async function resolveOpentp(options: ResolveOptions = {}): Promise<ResolveOutcome> {
  const env = options.env ?? process.env;
  const runner = options.runner ?? runProcess;
  const platform = process.platform;
  const attempts: string[] = [];

  const tryCandidate = async (
    command: string,
    prefixArgs: string[],
    source: ResolvedOpentp["source"],
  ): Promise<ResolveOutcome | null> => {
    const result = await probe(command, prefixArgs, runner, options);
    if (result.ok) {
      return { ok: true, resolved: { command, prefixArgs, source, version: result.version } };
    }
    const failure = result.failure ?? {
      kind: "not-found" as const,
      message: `could not run ${command}`,
      stderr: "",
    };
    attempts.push(`${command}: ${failure.message}`);
    if (source === "explicit" || failure.kind === "timeout" || failure.kind === "spawn-error") {
      return {
        ok: false,
        failure: {
          ...failure,
          message:
            failure.kind === "not-found" && source === "explicit"
              ? `opentp binary not found: ${command}. ${INSTALL_HINT}`
              : failure.message,
        },
      };
    }
    if (failure.kind === "unsupported-version") {
      return { ok: false, failure };
    }
    return null;
  };

  if (options.bin !== undefined && options.bin !== "") {
    return (await tryCandidate(options.bin, [], "explicit")) ?? {
      ok: false,
      failure: { kind: "not-found", message: `opentp binary not found: ${options.bin}. ${INSTALL_HINT}`, stderr: "" },
    };
  }

  const onPath = findExecutable("opentp", env, platform);
  if (onPath !== null) {
    const result = await tryCandidate(onPath, [], "path");
    if (result !== null) return result;
  } else {
    attempts.push("opentp: not found on PATH");
  }

  const npx = findExecutable("npx", env, platform);
  if (npx !== null) {
    const result = await tryCandidate(npx, ["--no-install", "opentp"], "npx");
    if (result !== null) return result;
  } else {
    attempts.push("npx: not found on PATH");
  }

  return {
    ok: false,
    failure: {
      kind: "not-found",
      message: `opentp CLI not found. ${INSTALL_HINT} Tried: ${attempts.join("; ")}`,
      stderr: "",
    },
  };
}

export interface OpentpClientOptions extends ResolveOptions {
  /** Receives verbose diagnostics (the CLI sends these to stderr). */
  log?: (line: string) => void;
  verbose?: boolean;
  /** Extra timeout for generate/validate (probe timeout is separate). */
  commandTimeoutMs?: number;
}

export interface GenerateOptions {
  /** Ask opentp to write the JSON to a file instead of piping it through stdout. */
  outputPath?: string;
}

export interface OpentpClient {
  /** Runs `opentp generate json --root <root>`. Non-zero exits are returned as data. */
  generate(root: string, options?: GenerateOptions): Promise<CommandOutcome>;
  /** Runs `opentp validate --json --root <root>`. Non-zero exits are returned as data. */
  validate(root: string): Promise<CommandOutcome>;
  /** The resolved binary, when resolution succeeded (used for reporting). */
  resolved(): Promise<ResolvedOpentp | CommandFailure>;
}

export function createOpentpClient(options: OpentpClientOptions = {}): OpentpClient {
  const runner = options.runner ?? runProcess;
  const log = options.log ?? (() => {});
  let resolution: Promise<ResolveOutcome> | null = null;

  const resolveBinary = (): Promise<ResolveOutcome> => {
    resolution ??= resolveOpentp({ ...options, runner });
    return resolution;
  };

  const run = async (subcommand: string[], root: string): Promise<CommandOutcome> => {
    const resolved = await resolveBinary();
    if (!resolved.ok) {
      return { ok: false, failure: resolved.failure };
    }
    const args = [...resolved.resolved.prefixArgs, ...subcommand, "--root", root];
    if (options.verbose) {
      log(`opentp: ${resolved.resolved.command} ${args.join(" ")}`);
    }
    const outcome = await runner(resolved.resolved.command, args, {
      cwd: options.cwd,
      env: options.env,
      timeoutMs: options.commandTimeoutMs ?? options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    if (options.verbose) {
      if (outcome.ok) {
        log(`opentp: exit=${outcome.result.exitCode} stdout=${outcome.result.stdout.length}B stderr=${outcome.result.stderr.length}B`);
        for (const line of outcome.result.stderr.split(/\r?\n/)) {
          if (line !== "") log(`opentp stderr: ${line}`);
        }
      } else {
        log(`opentp: ${outcome.failure.kind}: ${outcome.failure.message}`);
      }
    }
    return outcome;
  };

  return {
    generate: (root, options) => {
      const args = ["generate", "json"];
      if (options?.outputPath !== undefined) args.push("--output", options.outputPath);
      return run(args, root);
    },
    validate: (root) => run(["validate", "--json"], root),
    resolved: async () => {
      const resolved = await resolveBinary();
      return resolved.ok ? resolved.resolved : resolved.failure;
    },
  };
}
