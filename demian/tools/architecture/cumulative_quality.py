"""Read-only cumulative gate for exact main source, with explicit missing/failed evidence."""
import argparse
import json
import re
from pathlib import Path

REQUIRED = {
    ".github/workflows/arcade-backend.yml",
    ".github/workflows/dea56-supply-chain.yml",
    ".github/workflows/dea57-release-acceptance.yml",
    ".github/workflows/dea58-infrastructure.yml",
    ".github/workflows/dea59-observability.yml",
    ".github/workflows/dea60-performance.yml",
    ".github/workflows/dea61-quality.yml",
    ".github/workflows/dea62-security.yml",
    ".github/workflows/dea63-governance.yml",
    ".github/workflows/dea64-operational-readiness.yml",
    ".github/workflows/dea65-pilot-readiness.yml",
    ".github/workflows/dea66-release-certification.yml",
    ".github/workflows/dea67-commercial-launch.yml",
    ".github/workflows/dea68-stabilization.yml",
    ".github/workflows/dea69-release-audit.yml",
    ".github/workflows/dea69-closure.yml",
    ".github/workflows/dea70-publication-candidate.yml",
    ".github/workflows/pr06-cpanel-release-acceptance.yml",
}

def evaluate(runs, source, expected):
    if not re.fullmatch(r"[a-f0-9]{40}", source):
        raise ValueError("Invalid source SHA")
    statuses = {}
    for path in sorted(expected):
        candidates = [r for r in runs if r.get("path", "").split("@")[0] == path
            and r.get("head_sha") == source and r.get("head_branch") == "main"
            and r.get("event") in ("push","workflow_dispatch")]
        if not candidates:
            statuses[path] = {"status":"missing"}
            continue
        latest = max(candidates,key=lambda r:(r["run_number"],r.get("run_attempt",1)))
        statuses[path] = {"status":latest.get("conclusion") if latest.get("status")=="completed" else "pending",
                          "run_id":latest["id"]}
    return {"schema":"demian.dea61.cumulative.v1","source_commit":source,"workflows":statuses,
            "passed":all(r["status"]=="success" for r in statuses.values()),
            "production_authorized":False}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("runs",type=Path)
    p.add_argument("source")
    p.add_argument("output",type=Path)
    a=p.parse_args()
    data=json.loads(a.runs.read_text())
    result=evaluate(data["workflow_runs"],a.source,REQUIRED)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,indent=2,sort_keys=True)+"\n")
    raise SystemExit(0 if result["passed"] else 1)
if __name__=="__main__":
    main()
