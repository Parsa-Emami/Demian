"""Build and exercise both sealed V16 candidates in an isolated practice export.

This is review tooling, not production activation. Existing selectors and
production-art acceptance remain authoritative.
"""
import argparse
import json
from os import environ
from pathlib import Path
from shutil import copy2
from subprocess import run
from tempfile import TemporaryDirectory

from preview_arsal_v16 import ROOT, prepare_project
import build_zohre_v16_rebuild as zohre

def empty_external_directory(path):
    path = path.resolve()
    if path.is_relative_to(ROOT.parent) or ROOT.parent.is_relative_to(path):
        raise ValueError("Choose an external review directory")
    if path.exists() and (not path.is_dir() or any(path.iterdir())):
        raise ValueError("Choose a new or empty review directory")
    path.mkdir(parents=True, exist_ok=True)
    return path

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--baseline", type=Path, required=True,
                        help="Unmodified portable build from the same checkout")
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    out, evidence, baseline = (args.out.resolve(), args.evidence.resolve(),
                               args.baseline.resolve())
    for a, b in ((out, evidence), (out, baseline), (evidence, baseline)):
        if a.is_relative_to(b) or b.is_relative_to(a):
            parser.error("Output, evidence and baseline must be separate")
    for name in ("index.html", "offline-packs.json"):
        if not (baseline / name).is_file():
            parser.error("Build the unmodified baseline first")
    out = empty_external_directory(out)
    evidence = empty_external_directory(evidence)
    env = {**environ, **dict.fromkeys(("DEMIAN_ARCADE_API_URL", "DEMIAN_PUBLIC_ORIGIN",
                                     "DEMIAN_PAGES_CUSTOM_DOMAIN", "DEMIAN_REQUIRE_COMPAT_ARCHIVE"), "")}
    report = {"scope": "isolated-practice-review", "productionAuthorized": False,
              "physicalDeviceMeasured": False, "independentArtApproval": False,
              "testedCommit": environ.get("GITHUB_SHA"),
              "revisions": {"arsal": "16.0", "zohre": "16.2"}, "checks": []}
    def check(name, command, cwd=ROOT, extra=None):
        result = run(command, cwd=cwd, env={**env, **(extra or {})}, check=False)
        report["checks"].append({"name": name, "exitCode": result.returncode})
        return result.returncode == 0
    try:
        verified_arsal = check("arsal-sealed-candidate", ["python3", "tools/build_arsal_v16.py", "--verify"])
        verified_zohre = check("zohre-sealed-candidate", ["python3", "tools/build_zohre_v16_rebuild.py", "--verify"])
        if not (verified_arsal and verified_zohre):
            raise RuntimeError("Sealed candidate verification failed")
        with TemporaryDirectory(prefix="demian-joint-v16-review-") as work:
            project = prepare_project(Path(work))
            target = project / zohre.CHARACTER.relative_to(ROOT)
            descriptor = zohre.read(zohre.RUNTIME / "candidate.json")
            if (descriptor["slug"], descriptor["packVersion"], descriptor["artRevision"],
                    descriptor["active"]) != ("zohre", 16, "16.2", False):
                raise ValueError("Unexpected Zohre review descriptor")
            for entry in descriptor["variants"].values():
                for kind in ("atlas", "image"):
                    name = entry[kind]
                    (target / name).parent.mkdir(parents=True, exist_ok=True)
                    copy2(zohre.RUNTIME / name, target / name)
            name = descriptor["portrait"]["file"]
            copy2(zohre.RUNTIME / name, target / name)
            if not check("joint-vite-build", ["npm", "run", "build"], project):
                raise RuntimeError("Joint build failed")
            if not check("joint-static-export", ["node", "tools/export_static.mjs", f"--out={out}"], project):
                raise RuntimeError("Joint export failed")
        # Sealed validators above check all six qualities. The existing release
        # policy intentionally prunes the unused Desktop variant from the export.
        # Check the actual exported assets, not just the source labels.
        for slug, revision in report["revisions"].items():
            character = out / "assets" / "characters" / slug
            paths = [character / f"{slug}-atlas-v16-{variant}.json"
                     for variant in ("lite", "compact", "runtime", "mobile", "detail")]
            paths.append(character / "dino-run-v16" / "atlas.json")
            for path in paths:
                meta = json.loads(path.read_text(encoding="utf-8"))["meta"]
                if meta["version"] != 16 or meta["artRevision"] != revision:
                    raise ValueError(f"Wrong runtime revision: {path}")
        report["checks"].append({"name": "exported-variant-revisions", "exitCode": 0})
        arsal_env = {"DEMIAN_QA_ARSAL_V16": "true", "DEMIAN_QA_SITE": str(out),
                     "DEMIAN_QA_REPORT_DIR": str(evidence / "arsal"),
                     "DEMIAN_QA_SCREENSHOT_DIR": str(evidence / "arsal-screenshots")}
        check("arsal-seven-games", ["npm", "run", "test:arsal:browser"], extra=arsal_env)
        check("arsal-pwa-rollback", ["node", "tools/check_helia_v16_rollover.mjs", "arsal"],
              extra={**arsal_env, "DEMIAN_QA_BASE_SITE": str(baseline),
                     "DEMIAN_QA_ROLLOVER_REPORT": str(evidence / "arsal-rollover.json")})
        check("zohre-seven-games-and-rollback", ["node", "tools/check_zohre_v16.mjs",
              str(out), str(evidence / "zohre"), str(baseline), "16"],
              extra={"DEMIAN_QA_ZOHRE_ART_REVISION": "16.2"})
        if any(row["exitCode"] for row in report["checks"]):
            raise RuntimeError("One or more review checks failed")
        report["status"] = "automated-review-passed-not-production-accepted"
    except Exception as error:
        report["status"] = "blocked-or-failed"
        report["error"] = str(error)
        raise
    finally:
        (evidence / "joint-review.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
