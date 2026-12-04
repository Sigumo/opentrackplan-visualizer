# Legacy fixture provenance

This plan is derived from `tests/data/coverage-valid` in
[opentp-cli](https://github.com/opentrackplan/opentp-cli) v0.7.4 (Apache License 2.0; see
`LICENSE.opentp-cli.txt`). It declares OpenTrackPlan **2026-01**, the format read by
opentp 0.7.4–0.9.x.

Local modifications: the deprecated and draft lifecycles were added so the legacy UI state is
covered.

`../model.json` and `../diagnostics.json` in `test/fixtures/legacy/` are the **real** output of
`opentp 0.7.4` (`generate json` and `validate --json`) for this plan. They are committed so tests
never need the CLI or the network.

Note the 0.7.4 export shape: no `catalog`, `targets`, `checks`, or `effectivePayload`, and its
validation report has no `warnings` key.
