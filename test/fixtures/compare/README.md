# Compare-mode golden fixtures

`base/model.json` and `head/model.json` are the exported `opentp generate json` PlanModels for two
committed branch tips. The matching `diagnostics.json` files are the `opentp validate --json`
reports for those snapshots. They deliberately cover event add/remove/modify (taxonomy, lifecycle,
raw payload and effectivePayload versions), dictionary values, catalog fields, targets/common
fields and checks.

`test/snapshots/diff.test.ts` pins the deterministic structural diff and the rendered Diff view.
These fixtures are model snapshots; no test parses plan YAML or requires opentp.
