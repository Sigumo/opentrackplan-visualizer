# Fixture provenance

This plan is derived from `tests/data/coverage-valid` in
[opentp-cli](https://github.com/opentrackplan/opentp-cli) v0.10.0 (Apache License 2.0; see
`LICENSE.opentp-cli.txt`).

Local modifications (they make the fixture cover the visualizer's UI and diagnostics states):

- `events/auth/2/false/ignored_application_id_dict.yaml`: the key deliberately differs from the
  keygen result (one validation **error**) and the event has a `deprecated` lifecycle.
- `events/auth/2/false/login_button_click.yaml`: a deprecated alias and an unknown check
  (`acme.no-pii`, one validation **warning**).
- `events/auth/3/false/login_experiment.yaml`: `draft` lifecycle.

`model.json` and `diagnostics.json` in the parent `test/fixtures/` directory are the **real** output of
`opentp 0.10.0` (`generate json` and `validate --json`) for this plan. They are committed so the
test suite never needs the CLI or the network.
