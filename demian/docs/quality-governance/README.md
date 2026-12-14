# Demian Development Constitution & Quality Governance (DCQG V1)

**Player promise:** Demian should be worth returning to after either a win or a loss. Favor responsive, readable and fair play, recognizable characters, natural motion and voluntary replay. The eight principles in [AGENTS.md](../../../AGENTS.md) apply to agents and humans. This checklist turns them into review work; it does not replace the game architecture, budgets or release rules.

## Before editing

- [ ] Name the player or operational outcome, affected modes and contracts, baseline SHA, relevant skills and validation plan.
- [ ] Inspect the actual runtime and approved assets. For character work, pin the approved Helia reference and exact proofs; do not assume the current sprite, a numbered candidate and owner approval are the same thing. Preserve canonical identity, body scale and grounded contact.
- [ ] Identify applicable controls in [controls.json](controls.json). Mark excluded checks with a concrete reason. Keep unrelated fixes, dependency jumps, assets and generated output out of an unchanged scope.

## Before commit and review

- [ ] Test the actual changed entry point. For gameplay: start, controls, full round, win/loss, retry and failure states. For motion: applicable directions, transitions, body/head/foot continuity and every affected mode, including Open World or Dino Run when applicable.
- [ ] Capture matched baseline/candidate visual evidence, with the same device profile, view, input and game state. Separate intentional changes from regressions; save only sanitized artifacts.
- [ ] Record desktop, emulated and physical results separately. Preserve accessibility, startup/input budgets, offline/update behavior and tenant, scoring and reward boundaries where applicable. Keep practice, ranked and production acceptance distinct.
- [ ] Provide the [PR evidence fields](../../../.github/PULL_REQUEST_TEMPLATE.md), checks actually executed, exact candidate SHA, feedback/approvals and rollback. Use PASS, FAIL, NOT_RUN or NOT_APPLICABLE; a missing check is never PASS. Humans review reasons for NOT_APPLICABLE and judge art, fun and fairness.

## Before merge and release

- [ ] Verify configured required checks and independent reviews on the current candidate. Repeat invalidated evidence after a candidate or relevant baseline changes. Do not silently relax the branch or release rules.
- [ ] Stop for unresolved failures or missing required device, playtest, staging, security or production evidence; report the actual state. The [existing acceptance policy](../enterprise-architecture/ACCEPTANCE-POLICY.md) and [release certification](../enterprise-architecture/RELEASE-CERTIFICATION.md) still govern release.
- [ ] Link one concrete follow-up for observed friction or defects. Avoid blending these signals into a single score that hides a failed gate.

## Machine checks and scorecard

The existing DEA-63 workflow checks the 20 control entries, repository references, agent entry point and PR evidence template. A green check only proves governance wiring. It does not interpret player enjoyment, inspect video evidence or approve a release.

```sh
python3 demian/tools/architecture/dcqg.py
python3 -m unittest discover -s demian/tools/architecture -p test_dcqg.py
```

For a standalone review record, use a JSON object with `version: 1`, `candidate_sha` (full Git SHA) and `results` keyed by all 20 IDs. Every item has `status`, `note`, and `evidence` (a list of references, non-empty for PASS). PASS on human or mixed controls additionally requires a named `reviewer`. Notes are required for every item. Store the report outside the source commit or as a candidate-specific artifact so that its SHA is not self-referential. Use only sanitized references. There is no automatic trust in a reported URL or a reviewer name.

```sh
python3 demian/tools/architecture/dcqg.py --evidence /path/to/scorecard.json --expected-sha "$CANDIDATE_SHA"
```

An incomplete or failed scorecard is valid as a record and prints its status counts. Use `--require-complete` to fail on FAIL or NOT_RUN or on missing PASS for CI and acceptance evidence; this only tests the record and does not change repository protection or authorize a release.
