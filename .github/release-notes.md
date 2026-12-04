# opentrackplan-visualizer binaries

Self-contained binaries for `opentrackplan-visualizer`. **Node.js is included** — users do not
need to install Node.js to run them.

## Required: external `opentp`

The visualizer does **not** embed `opentp`. Install **opentp ≥ 0.7.4** separately and make it
available through `--opentp <path>`, `PATH`, or `npx --no-install opentp`:

- **opentp 0.10+** — for OpenTrackPlan **2026-09** plans;
- **opentp 0.7.4–0.9.x** — for legacy OpenTrackPlan **2026-01** plans.

The binary contains only this tool; `opentp` remains an external runtime dependency.

`--compare <branch>` additionally requires **git** and a plan directory inside a git repository.
The comparison uses committed snapshots (`HEAD` vs the branch tip) and does not read uncommitted
working-tree changes.

## Platform artifacts

| Platform | File |
| --- | --- |
| Linux x64 | `opentrackplan-visualizer-linux-x64` |
| Linux arm64 | `opentrackplan-visualizer-linux-arm64` |
| macOS Intel | `opentrackplan-visualizer-darwin-x64` |
| macOS Apple Silicon | `opentrackplan-visualizer-darwin-arm64` |
| Windows x64 | `opentrackplan-visualizer-win32-x64.exe` |

## Verify downloads

`SHA256SUMS.txt` is attached to every release.

Linux:

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
```

macOS:

```bash
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

Windows (PowerShell):

```powershell
Get-FileHash .\opentrackplan-visualizer-win32-x64.exe -Algorithm SHA256
```

Compare the value with the matching line in `SHA256SUMS.txt`.

## Run

```bash
chmod +x opentrackplan-visualizer-linux-x64
./opentrackplan-visualizer-linux-x64 ./tracking-plan --out ./site --opentp /path/to/opentp
```
