import argparse
import json
import re
from collections import Counter
from pathlib import Path, PurePosixPath


ROOT = Path(__file__).resolve().parents[3]
POLICY = "demian/docs/quality-governance/controls.json"
GUIDE = "demian/docs/quality-governance/README.md"
TEMPLATE = ".github/PULL_REQUEST_TEMPLATE.md"
IDS = tuple(f"DCQG-{index:02}" for index in range(1, 21))
STATUSES = ("PASS", "FAIL", "NOT_RUN", "NOT_APPLICABLE")
MODES = ("automated", "human", "mixed")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def repo_file(root, reference):
    if not nonempty(reference) or "\\" in reference:
        raise ValueError(f"invalid repository reference: {reference!r}")
    path = PurePosixPath(reference)
    if path.is_absolute() or ".." in path.parts or path.as_posix() != reference:
        raise ValueError(f"invalid repository reference: {reference}")
    target = root.joinpath(*path.parts).resolve()
    if not target.is_relative_to(root.resolve()) or not target.is_file():
        raise ValueError(f"missing or out-of-tree repository reference: {reference}")
    return target


def check_policy(root):
    policy = read_json(repo_file(root, POLICY))
    if not isinstance(policy, dict) or set(policy) != {"version", "controls"} or type(policy["version"]) is not int or policy["version"] != 1:
        raise ValueError("invalid policy or version")
    controls = policy["controls"]
    if not isinstance(controls, list) or not all(isinstance(row, dict) for row in controls):
        raise ValueError("controls must be a list of objects")
    if tuple(row.get("id") for row in controls) != IDS:
        raise ValueError("expected exactly 20 ordered, unique control IDs")
    names = set()
    for row in controls:
        if set(row) != {"id", "name", "mode", "acceptance", "references"}:
            raise ValueError(f"{row['id']}: unexpected or missing control fields")
        name, mode, acceptance, references = (row[key] for key in ("name", "mode", "acceptance", "references"))
        if not nonempty(name) or name in names or mode not in MODES or not nonempty(acceptance):
            raise ValueError(f"{row['id']}: invalid name, mode, or acceptance")
        names.add(name)
        if not isinstance(references, list) or not references or not all(nonempty(item) for item in references) or len(set(references)) != len(references):
            raise ValueError(f"{row['id']}: missing, invalid, or duplicate references")
        for reference in references:
            repo_file(root, reference)
    agents = repo_file(root, "AGENTS.md").read_text(encoding="utf-8")
    guide = repo_file(root, GUIDE).read_text(encoding="utf-8")
    template = repo_file(root, TEMPLATE).read_text(encoding="utf-8")
    if GUIDE not in agents or "(controls.json)" not in guide or GUIDE not in template:
        raise ValueError("agent instructions, checklist, map and PR template must remain linked")
    if not all(heading in template.splitlines() for heading in ("## Outcome and scope", "## Candidate and evidence", "## Merge and release")):
        raise ValueError("PR template evidence sections are missing")
    return {row["id"]: row for row in controls}


def check_evidence(record, controls, expected_sha, require_complete=False):
    if not isinstance(expected_sha, str) or not re.fullmatch(r"[0-9a-f]{40}", expected_sha):
        raise ValueError("expected SHA must be a full lowercase Git SHA")
    if not isinstance(record, dict) or set(record) != {"version", "candidate_sha", "results"} or type(record["version"]) is not int or record["version"] != 1:
        raise ValueError("invalid scorecard or version")
    if record["candidate_sha"] != expected_sha:
        raise ValueError("scorecard is not for the expected candidate SHA")
    results = record["results"]
    if not isinstance(results, dict) or set(results) != set(controls):
        raise ValueError("scorecard must cover every control exactly once")
    counts = Counter({status: 0 for status in STATUSES})
    for key, row in results.items():
        required = {"status", "note", "evidence"}
        if not isinstance(row, dict) or not required <= set(row) or set(row) - required - {"reviewer"}:
            raise ValueError(f"{key}: invalid scorecard fields")
        status, note, evidence = (row[field] for field in ("status", "note", "evidence"))
        if status not in STATUSES or not nonempty(note) or not isinstance(evidence, list) or not all(nonempty(item) for item in evidence):
            raise ValueError(f"{key}: invalid status, note, or evidence")
        if "reviewer" in row and not nonempty(row["reviewer"]):
            raise ValueError(f"{key}: invalid reviewer")
        if status == "PASS" and (not evidence or (controls[key]["mode"] != "automated" and "reviewer" not in row)):
            raise ValueError(f"{key}: PASS requires evidence and human/mixed controls require a reviewer")
        counts[status] += 1
    if require_complete and (counts["FAIL"] or counts["NOT_RUN"]):
        raise ValueError("scorecard contains failed or unexecuted controls")
    if require_complete and any(results[key]["status"] != "PASS" for key in ("DCQG-16", "DCQG-17")):
        raise ValueError("CI and acceptance evidence cannot be waived for a complete scorecard")
    return dict(counts)


def main():
    parser = argparse.ArgumentParser(description="Check DCQG policy or an exact-candidate scorecard; never certify release.")
    parser.add_argument("--evidence", type=Path)
    parser.add_argument("--expected-sha")
    parser.add_argument("--require-complete", action="store_true")
    args = parser.parse_args()
    if bool(args.evidence) != bool(args.expected_sha) or (args.require_complete and not args.evidence):
        parser.error("--evidence and --expected-sha must be supplied together; --require-complete requires both")
    try:
        controls = check_policy(ROOT)
        result = {"scope": "policy wiring only", "controls": len(controls)}
        if args.evidence:
            result = {
                "scope": "scorecard structure only, not approval",
                "candidate_sha": args.expected_sha,
                "counts": check_evidence(read_json(args.evidence), controls, args.expected_sha, args.require_complete),
            }
    except (OSError, ValueError) as error:
        parser.exit(1, f"DCQG: {error}\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
