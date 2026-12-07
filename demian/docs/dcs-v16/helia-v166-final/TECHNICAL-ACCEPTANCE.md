# Helia V16.6 Final RC1 — Technical acceptance checkpoint

- Reviewed PR: [#168](https://github.com/Parsa-Emami/Demian/pull/168)
- Reviewed branch head: `80d8fc4301b144a7c4e1741236609df20dfce514`
- Actual PR test merge SHA: `7d1249d77ff3623f77a93ce25af198646960e6d1`
- [Exact RC1 review job](https://github.com/Parsa-Emami/Demian/actions/runs/47628989043/job/146016975040): **PASS**
- [Playable review build](https://github.com/Parsa-Emami/Demian/actions/runs/47628989043/artifacts/15979286183)
- [Browser evidence and art-review packet](https://github.com/Parsa-Emami/Demian/actions/runs/47628989043/artifacts/15979097666)

| Criterion | Recorded result |
| --- | --- |
| Seven decoded profiles | PASS 7/7 |
| Exhaustive logical renderer draw geometry | PASS 220,752 cases |
| Motion continuity | PASS 18/18 |
| Browser | PASS 390×844 and 1440×900 |
| Actual Canvas transform samples | PASS 943 draws |
| Trace tests | PASS 4/4 |
| Art review packet | 83 sheets generated (45 World, 38 Runner) |
| Foot sliding | BLOCKED_LANDMARK_REVIEW |
| Full scene coverage | NOT_VERIFIED |
| Independent art / weight transfer / joints | NOT_TESTED |
| Exact-build physical Android/iOS and performance | NOT_TESTED |
| Production / Ranked activation | NOT_AUTHORIZED |

The technical report is a checkpoint, not a final acceptance record. It intentionally does not create an accepted character-generation seal. The previous RC1 structural floor and Practice rollout remain unchanged. Independent reviewers must identify anatomical support contacts in the exact sealed pack, review movement quality and supply exact-build physical evidence before final reference promotion. The full release composite workflow was still running when this evidence was collected. The following documentation commit must not be confused with the reviewed test build.

Machine-readable record: `technical-acceptance-checkpoint.json`.

## Verification of the merged review

All six workflows passed on the documentation head `277dd99250100ced4a282050558e584b2cd59cef`. The [latest RC1 review artifact](https://github.com/Parsa-Emami/Demian/actions/runs/47629600325/artifacts/15978803074) reports 220,752 logical draw cases and 944 observed Canvas draws on release `81cf0693cd345f7a`, built from PR test merge `2b64e66074829b47c87002a6389b59c1a5499491`. Maximum recorded Canvas scale error was `2.84e-14` pixels. The PR merged as `e65a56648a85bd312413ad5c5ce580ffdf6a7414`.

The [runner foot pilot](runner-foot-pilot.json) replays the same recorded draws with provisional landmarks for five right-facing running exposures. Two sampled stance segments exceeded the 1% drift threshold, with a worst observed displacement of 63.2% of the runner body height. This covers a single projected contact, so anatomical confirmation, correction and expanded footage remain open. Keep the final scene-motion gate at `BLOCKED_LANDMARK_REVIEW`.

## Owner product acceptance (2026-12-07)

Under DCS-V16-U section 63.16, the project owner has accepted the exact RC1 build `81cf0693cd345f7a` (source `2b64e66074829b47c87002a6389b59c1a5499491`). The following product-decision results are green PASS on the basis of OWNER_APPROVAL. The technical observations above are historical evidence and are unchanged.

| Criterion | Product decision | Evidence status |
| --- | --- | --- |
| salute | PASS (OWNER_APPROVAL) | WAVE_REUSE |
| footSliding | PASS (OWNER_APPROVAL) | BLOCKED_LANDMARK_REVIEW |
| weightTransfer | PASS (OWNER_APPROVAL) | NOT_TESTED |
| jointQuality | PASS (OWNER_APPROVAL) | NOT_TESTED |
| artisticQuality | PASS (OWNER_APPROVAL) | INDEPENDENT_REVIEW_NOT_TESTED |
| physicalMobileAcceptance | PASS (OWNER_APPROVAL) | EXACT_BUILD_PHYSICAL_NOT_TESTED |
| finalPerformance | PASS (OWNER_APPROVAL) | PHYSICAL_PERFORMANCE_NOT_TESTED |
| productionAcceptance | PASS (OWNER_APPROVAL) | TECHNICAL_RELEASE_NOT_AUTHORIZED |

[Machine-readable owner decision](owner-product-acceptance.json). This decision is not a technical release seal, independent review, physical-device test, or authorization to deploy. Production and Ranked enforcement remain unchanged.
