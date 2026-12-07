# opentrackplan-visualizer

[Русская версия](README.md)

[![Latest release](https://img.shields.io/github/v/release/Sigumo/opentrackplan-visualizer)](https://github.com/Sigumo/opentrackplan-visualizer/releases/latest)
[![Built with DeepSeek-V4](https://img.shields.io/badge/built%20with-DeepSeek--V4-4D6BFE)](https://www.deepseek.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Generate a self-contained static HTML site from an [OpenTrackPlan](https://opentp.dev/docs/spec/)
tracking plan. Analysts, developers and QA can browse events, payloads per target and version,
taxonomy, catalog fields, dictionaries, targets, checks and validation problems — offline, from a
single `file://` page.

```bash
opentrackplan-visualizer ./tracking-plan --out ./site
open ./site/index.html
```

The site embeds the plan model, the validation report, the viewer and the styles in one
`index.html`. There is no runtime server, no CDN, and no network request. The interface is
available in **English and Russian**; the language switch is in the header.

> Built with the assistance of **DeepSeek-V4** (AI). The project is human-led — key architecture
> decisions were made by the maintainer — while the AI assisted with research, design,
> documentation and implementation.

## Requirements

- **opentp ≥ 0.7.4**, distributed as a binary, not an npm package; see the
  [CLI documentation](https://opentp.dev/docs/cli/). The visualizer looks for `opentp` on `PATH`,
  then falls back to `npx --no-install opentp` (the `--no-install` keeps the tool offline). Use
  `--opentp <path>` to point at a specific binary.
- **git**, required only for `--compare <branch>` (since 0.3.0): the plan directory must be a git
  repository and `git` must be on `PATH`; otherwise the command exits with an error.

| opentp | OpenTrackPlan | Mode |
| --- | --- | --- |
| 0.10+ | 2026-09 | full export (`catalog`, `targets`, `checks`, `effectivePayload`) |
| 0.7.4–0.9.x | 2026-01 | reduced legacy export (`opentp`, `info`, `events`, `dictionaries`) |

A matching plan version is required: opentp 0.10 refuses 2026-01 plans (and points at
`opentp migrate`), while 0.7.4–0.9.x refuse 2026-09 plans.

```bash
# legacy 2026-01 plan
opentrackplan-visualizer ./legacy-plan --opentp /path/to/opentp-0.7.4 --out ./legacy-site
```

### Compare two branches (since 0.3.0)

`--compare <branch>` renders a **file-level diff** of the plan files: `git diff <branch>...HEAD`
(three-dot, i.e. from the merge-base to `HEAD`) limited to the plan directory. It shows exactly
which files changed (added/modified/deleted/renamed) and their literal diffs — the same thing a PR
shows, with drift in `<branch>` excluded. Uncommitted working-tree changes are ignored. The current
plan (`HEAD`) is still visualized normally; the **Diff** view shows the file changes.

```bash
opentrackplan-visualizer ./tracking-plan --compare main --out ./diff-site
open ./diff-site/index.html          # opens #/diff by default
```

`git` is required; the plan directory must be inside a git repository and `<branch>` must exist.
The command exits `2` when git is unavailable or the plan is not in a repository, and `1` when the
branch is missing or there is no merge-base. In both cases no site is written. The file diff comes
from `git diff`; `opentp` is invoked only for the current `HEAD` plan (no baseline model).
`--strict` checks validation errors on the current `HEAD` plan.

The generated site opens the **Diff** view by default: a list of changed plan files, each with a
unified git-diff-style block (removed lines in red with `−`, added lines in green with `+`,
unchanged context plain) and a side-by-side toggle. The rest of the site shows the current `HEAD`
plan as usual. Deep-link it with `#/diff`.

## Install from binaries

Download the artifact for your platform from
[GitHub Releases](https://github.com/Sigumo/opentrackplan-visualizer/releases/latest). The binaries
are self-contained: **Node.js is included**, so you do not need Node.js on the target machine.
`opentp` remains an external requirement (see above).

| Platform | Artifact |
| --- | --- |
| Linux x64 | `opentrackplan-visualizer-linux-x64` |
| Linux arm64 | `opentrackplan-visualizer-linux-arm64` |
| macOS Apple Silicon | `opentrackplan-visualizer-darwin-arm64` |
| Windows x64 | `opentrackplan-visualizer-win32-x64.exe` |

Every release attaches `SHA256SUMS.txt`. Verify the downloaded file before running it:

```bash
# Linux
sha256sum -c SHA256SUMS.txt --ignore-missing

# macOS
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

On Windows, compare `Get-FileHash .\opentrackplan-visualizer-win32-x64.exe -Algorithm SHA256`
with the matching line in `SHA256SUMS.txt`.

```bash
chmod +x opentrackplan-visualizer-linux-x64
./opentrackplan-visualizer-linux-x64 ./tracking-plan --out ./site --opentp /path/to/opentp
```

Release notes repeat the required external dependency: **opentp ≥ 0.7.4**, with **0.10+** for
2026-09 plans and **0.7.4–0.9.x** for legacy 2026-01 plans.

Pushing a `v*` tag automatically builds the platform matrix in Actions and publishes the GitHub
Release. You can also trigger it manually: **Actions → Release binaries → Run workflow** and pass
the existing tag (for example `v0.3.2`). CI builds Linux and Windows; the macOS (Apple Silicon)
binary is uploaded manually after the release, via `./scripts/release-macos.sh <tag>`. Intel (x64)
macOS is not supported.

## Build from source

Building requires **Node.js ≥ 20.19** (the SEA integration uses `node:sea`; binary users do not
need Node.js).

```bash
npm ci
npm run build          # builds dist/viewer/viewer.js and the TypeScript CLI in dist/
node dist/cli/entry.js --help

# native self-contained binary: dist/opentrackplan-visualizer-<os>-<arch>[.exe]
npm run build:bin

# optional: make the TypeScript CLI available as `opentrackplan-visualizer`
npm link
```

`npm test` builds the viewer bundle for tests automatically; it needs neither the network nor an
installed `opentp`.

`npm run build:bin` uses `node --build-sea` on Node ≥ 26 and `--experimental-sea-config` + postject
on Node 20.19–24. The viewer bundle is embedded as a SEA asset. The binary still requires an
external `opentp` (it is deliberately not embedded). Smoke-test the binary (including site
generation when an external opentp is available):

```bash
OPENTP_BIN=/path/to/opentp npm run smoke:bin
```

## CLI

```
opentrackplan-visualizer [options] <plan-root>

  --out <dir>       output directory (default: ./out)
  --opentp <bin>    opentp binary (default: opentp on PATH, then npx --no-install opentp)
  --title <str>     site title (default: info.title from the plan)
  --compare <branch>  file diff of the plan vs <branch> (git diff three-dot; requires git)
  --strict          exit 1 when validation reports errors (for CI)
  --verbose         log subprocess commands and stderr
  -h, --help        show help
  -V, --version     show version
```

Exit codes:

| Code | Meaning |
| --- | --- |
| `0` | site written; no strict failure |
| `1` | `--strict` and validation errors, a `--compare` branch is missing or has no common merge-base with HEAD, the plan model could not be loaded (the not-loaded page is still written), or an I/O/build failure |
| `2` | usage error, missing plan root, git is unavailable/plan root is not a repository, or the `opentp` CLI is missing/too old |

## What the site contains

- **Overview** — plan info, lifecycle counts, validation summary, and an explicit statement of the
  export’s display limits.
- **Events** — search across keys, taxonomy values and effective fields; filters for lifecycle,
  area and target; every filter is bookmarkable (`#/events?status=active&target=ios`).
- **Event detail** — resolved taxonomy, `payload` exactly as written, and `effectivePayload` per
  target and version (2026-09). Current versions and aliases are shown; deprecated versions are
  marked. Fields show type, presence/policy, fixed values/enums/dictionaries, constraints, checks
  and PII. In **legacy 2026-01 mode** the raw payload is rendered as structured sections (implicit
  or per payload key, versions included), because that export has no `effectivePayload`; the page
  says so explicitly.
- **Dictionaries** — values plus reverse links to the exported fields and events that use them.
- **Targets** — the shared `all` layer, per-target common fields, and the events covering each
  target.
- **Catalog** — `spec.events.payload.schema` fields with reverse links to events.
- **Taxonomy** — observed taxonomy values per field, with links to the events carrying each value.
- **Checks** — portable checks from `spec.checks`, plus every check id referenced by exported
  fields (tool-defined or unknown ids are labelled as such).
- **Diff** (only `--compare`) — a file-level `git diff` of the plan: changed files
  (added/modified/deleted/renamed) and their literal diffs as unified git-diff blocks with a
  side-by-side toggle; opens by default in compare mode.
- **Problems** — all `opentp validate --json` errors and warnings, grouped by file, with severity,
  path, message and rule. Dictionary problems link to the dictionary; plan-level problems are
  highlighted on the base-layer views. Legacy 0.7.4 reports errors only; the page states that.
  In compare mode Problems shows the current `HEAD` plan only.
- **Plan not loaded** — when `opentp generate json` refuses a plan, the page renders the validation
  report and the raw stderr instead of an empty site.

Deep links use the hash router, for example `#/diff`, `#/events/<key>`, `#/dictionaries/<name>`,
`#/targets/<id>`, `#/catalog/<field>`, `#/taxonomy/<field>`, `#/checks/<id>` and `#/problems`.

## Interface language

The generated site has an **English / Русский** switch in the header. Only interface chrome is
translated; plan data (titles, descriptions, field names/values, diagnostics messages) is always
shown verbatim. The initial language follows the browser language, the choice is stored in
`localStorage`, and switching re-renders the current deep-linked view without changing the URL.

## Data contract (and verified limits)

The visualizer follows ADR-004: the model comes only from `opentp generate json`; diagnostics come
only from `opentp validate --json`. It does **not** parse `opentp.yaml`, event files or dictionaries
and does not re-implement merge or validation semantics.

opentp **0.10** exports this per event:

```json
{ "key": "...", "taxonomy": {}, "lifecycle": {}, "payload": {}, "effectivePayload": {} }
```

opentp **0.7.4–0.9.x** (2026-01) exports only:

```json
{ "opentp": "2026-01", "info": {}, "events": [{ "key": "...", "taxonomy": {}, "lifecycle": {}, "payload": {} }], "dictionaries": {} }
```

Neither export includes event file paths, `aliases`, `ignore`, taxonomy field *definitions*, or
target selector groups. The 2026-01 export also has no `catalog`, `targets`, `checks` or
`effectivePayload`, and its validation report has no `warnings` key. The visualizer does not invent
them:

- aliases, ignore entries and an event path are rendered if a future export provides them
  (modelled as optional fields, covered by tests);
- **Taxonomy** shows observed values, not titles/types/constraints;
- **Targets** lists ids observed in `effectivePayload` plus `spec.targets` settings; selector groups
  are unavailable. In legacy mode the Targets and Catalog views explain that those sections are
  not exported;
- **Dictionaries** and **Checks** in legacy mode use raw event-layer field references only
  (`dict`, `items.dict`, `x-opentp.checks`); there is no catalog/common merge to contribute links;
- **Problems** are file-labelled. Event problems are deep-linked only when a diagnostic label
  matches an event key or an exported event path; otherwise the file label is shown and counted
  under “unmapped problems”. Dictionary labels (`dictionaries/<file>`) are mapped to dictionaries.

These limits are also stated inside the generated site under **Overview → Data source and display
limits**, and recorded in `architecture.md`.

## How it works

```
plan-root
  ├─ 1. resolve opentp (--opentp → PATH → npx --no-install, version >= 0.7.4)
  ├─ 2. opentp validate --json      → diagnostics (warnings optional for legacy)
  ├─ 3. opentp generate json        → model (2026-09 full or 2026-01 reduced)
  ├─ 4. deterministic indexes       → field/dictionary/target/lifecycle/check cross-links
  └─ 5. render index.html           → inline data + inline viewer + inline styles
```

Both subprocesses capture stdout and stderr separately, pass `--root`, have a timeout, and never
run through a shell. `generate json` writes to a temporary file via `--output` and the visualizer
reads that completed file; this avoids truncation of large JSON on a pipe in older opentp versions
(0.7.4 stops at 65 536 bytes when piped). The renderer is deterministic: the same model produces
byte-identical HTML, with no timestamps.

## Development

```bash
npm test        # unit, contract, snapshot, CLI e2e and DOM viewer tests
npm run build   # viewer bundle via esbuild, CLI via tsc
npm run lint    # strict typecheck of src and tests
```

- Unit and contract tests work on committed golden fixtures: `test/fixtures/model.json` and
  `test/fixtures/diagnostics.json` are real output of `opentp 0.10.0` for
  `test/fixtures/plan`. The legacy pair `test/fixtures/legacy/{model,diagnostics}.json` is real
  output of `opentp 0.7.4` for `test/fixtures/legacy/plan`. Provenance and Apache-2.0 notices are
  in the fixture directories.
- Snapshot tests pin the generated `index.html` and key view fragments.
- A DOM integration test (`happy-dom`, dev-only) executes the real viewer bundle against the real
  generated HTML, navigates every view and exercises the events filter.
- Real-CLI integration tests are skipped unless the matching binary is available:

  ```bash
  OPENTP_BIN=/path/to/opentp-0.10 npm test          # modern 2026-09 fixture
  OPENTP_LEGACY_BIN=/path/to/opentp-0.7.4 npm test  # legacy 2026-01 fixture
  ```

  They compare real `generate`/`validate` output with the golden fixtures and exercise the
  not-loaded path on a deliberately broken plan.

## Project structure

```
src/cli/       argument parsing and pipeline orchestration
src/opentp/    subprocess wrapper, generate/validate result parsing
src/model/     contract types, runtime parsers (2026-09 + legacy 2026-01), raw payload view,
               indexes, serializable site data
src/render/    index.html generator, inline CSS, viewer bundle loader (SEA asset)
src/viewer/    vanilla TypeScript viewer (hash router, views, formatting)
scripts/       viewer/CLI/binary builds and binary smoke test
test/          unit, e2e, snapshot, integration, fixtures
.github/       release workflow and static release notes
```

No framework, no client runtime dependencies, no external fonts or assets.
