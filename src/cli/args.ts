import { parseArgs } from "node:util";

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export interface CliOptions {
  planRoot: string;
  out: string;
  opentp?: string;
  title?: string;
  compare?: string;
  strict: boolean;
  verbose: boolean;
  help: boolean;
  version: boolean;
}

export const USAGE = `Usage: opentrackplan-visualizer [options] <plan-root>

Generate a self-contained static HTML site from an OpenTrackPlan tracking plan.
The plan model comes from \`opentp generate json\`; diagnostics from \`opentp validate --json\`.

Options:
  --out <dir>       output directory (default: ./out)
  --opentp <bin>    opentp binary (default: opentp from PATH, then npx --no-install opentp)
  --title <str>     site title (default: info.title from the plan)
  --compare <branch>  compare HEAD against <branch> and render a structural diff
  --strict          exit 1 when validation reports errors (for CI)
  --verbose         log subprocess commands and stderr
  -h, --help        show this help
  -V, --version     show the version

Exit codes:
  0  site written, no strict failure
  1  strict validation errors, a compare branch is missing, the plan model could not be loaded,
     or an I/O failure
  2  usage error, git is missing/plan root is not a repository, or opentp is missing/too old
`;

function asString(value: string | boolean | undefined, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new UsageError(`${name} requires a value`);
  if (value === "") throw new UsageError(`${name} requires a non-empty value`);
  return value;
}

/** Parses argv without touching the filesystem. Throws {@link UsageError} on invalid input. */
export function parseCliArgs(argv: string[]): CliOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        out: { type: "string" },
        opentp: { type: "string" },
        title: { type: "string" },
        compare: { type: "string" },
        strict: { type: "boolean", default: false },
        verbose: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "V", default: false },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }

  const help = parsed.values.help === true;
  const version = parsed.values.version === true;
  const positionals = parsed.positionals;
  if (!help && !version) {
    if (positionals.length === 0) throw new UsageError("missing <plan-root>");
    if (positionals.length > 1) {
      throw new UsageError(`expected one <plan-root>, got ${positionals.length}: ${positionals.join(" ")}`);
    }
  }

  const options: CliOptions = {
    planRoot: positionals[0] ?? "",
    out: asString(parsed.values.out, "--out") ?? "out",
    strict: parsed.values.strict === true,
    verbose: parsed.values.verbose === true,
    help,
    version,
  };
  const opentp = asString(parsed.values.opentp, "--opentp");
  if (opentp !== undefined) options.opentp = opentp;
  const title = asString(parsed.values.title, "--title");
  if (title !== undefined) options.title = title;
  const compare = asString(parsed.values.compare, "--compare");
  if (compare !== undefined) options.compare = compare;
  return options;
}
