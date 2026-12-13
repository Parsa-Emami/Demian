"""Build and exercise the sealed Arsal/Zohre candidates without publishing."""
import argparse
import json
import os
from pathlib import Path
from shutil import copy2
from subprocess import run
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
REVISIONS = {"arsal": "16.0", "zohre": "16.2"}
VARIANTS = ("lite", "compact", "runtime", "mobile", "detail")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def review_environment(environment):
    return {key: value for key, value in environment.items()
            if not key.startswith(("DEMIAN_", "VITE_DEMIAN_"))}


def configure_arsal(project):
    motion = project / "resources/game/character-motion.json"
    data = read(motion)
    rows = [row for row in data["characters"] if row["slug"] == "arsal"]
    if len(rows) != 1 or rows[0]["packVersion"] != 15:
        raise ValueError("The Arsal preview requires the recorded V15 runtime baseline")
    rows[0]["packVersion"] = 16
    write(motion, data)
    contract = project / "resources/js/game/characters/CharacterVisualContract.js"
    source = contract.read_text(encoding="utf-8")
    anchor = "export const DINO_RUN_CHARACTER_SLUGS = Object.freeze([\n"
    if source.count(anchor) != 1:
        raise ValueError("The Dino Run selection contract changed")
    contract.write_text(source.replace(anchor, anchor + "    'arsal',\n", 1), encoding="utf-8")


def install_candidate(project, slug, runtime, paths):
    target = project / "public/assets/characters" / slug
    for name in paths:
        relative = Path(name)
        if relative.is_absolute() or ".." in relative.parts or not relative.parts:
            raise ValueError(f"Invalid {slug} candidate path: {name}")
        source = runtime / relative
        destination = target / relative
        if (not source.resolve().is_relative_to(runtime.resolve())
                or not destination.resolve().is_relative_to(target.resolve())):
            raise ValueError(f"{slug} candidate path leaves its asset directory: {name}")
        destination.parent.mkdir(parents=True, exist_ok=True)
        copy2(source, destination)


def verify_export(out):
    for slug, revision in REVISIONS.items():
        root = out / "assets/characters" / slug
        files = [root / f"{slug}-atlas-v16-{variant}.json" for variant in VARIANTS]
        files.append(root / "dino-run-v16/atlas.json")
        for path in files:
            if not path.is_file():
                raise ValueError(f"Missing exported atlas: {path.relative_to(out)}")
            meta = read(path)["meta"]
            if (meta.get("version"), meta.get("artRevision")) != (16, revision):
                raise ValueError(f"Wrong exported art revision: {path.relative_to(out)}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", required=True, type=Path)
    args = parser.parse_args()
    evidence = args.evidence.resolve()
    repo = ROOT.parent
    if (evidence.exists() or evidence.is_relative_to(repo)
            or repo.is_relative_to(evidence)):
        parser.error("Choose a new evidence directory outside the repository")
    if not (ROOT / "node_modules").is_dir():
        parser.error("Run npm ci before the isolated review")

    env = review_environment(os.environ)
    sha = run(["git", "rev-parse", "HEAD"], cwd=repo, env=env, check=True,
              capture_output=True, text=True, timeout=30).stdout.strip()
    if env.get("GITHUB_ACTIONS") == "true" and env.get("GITHUB_SHA") != sha:
        raise RuntimeError("The checkout does not match GITHUB_SHA")
    evidence.mkdir(parents=True, exist_ok=False)
    report = {"scope": "isolated-practice-review", "productionAuthorized": False,
              "physicalDeviceMeasured": False, "independentArtApproval": False,
              "testedCommit": sha, "revisions": REVISIONS, "checks": []}

    def check(name, command, cwd, extra=None, timeout=360):
        row = {"name": name, "status": "failed"}
        report["checks"].append(row)
        result = run(command, cwd=cwd, env={**env, **(extra or {})},
                     check=False, timeout=timeout)
        row["exitCode"] = result.returncode
        row["status"] = "success" if result.returncode == 0 else "failed"
        if result.returncode:
            raise RuntimeError(f"{name} exited with {result.returncode}")

    try:
        with TemporaryDirectory(prefix="demian-joint-v16-") as work:
            workspace = Path(work)
            checkout = workspace / "checkout"
            check("isolated-worktree", ["git", "worktree", "add", "--detach",
                                       str(checkout), sha], repo)
            try:
                project = checkout / "demian"
                (project / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
                check("arsal-sealed-candidate", ["python3", "tools/build_arsal_v16.py", "--verify"], project)
                check("zohre-sealed-candidate", ["python3", "tools/build_zohre_v16_rebuild.py", "--verify"], project)
                baseline, candidate = workspace / "baseline", workspace / "candidate"
                check("baseline-vite", ["npm", "run", "build"], project)
                check("baseline-export", ["node", "tools/export_static.mjs", f"--out={baseline}"], project)
                configure_arsal(project)
                arsal = project / "sources/arsal-v16-rebuild"
                a = read(arsal / "candidate.json")
                if (a.get("character"), a.get("version"), a.get("artRevision"), a.get("active")) != (
                        "arsal", 16, REVISIONS["arsal"], False):
                    raise ValueError("Unexpected Arsal review descriptor")
                install_candidate(project, "arsal", arsal / "runtime", a["files"])
                zohre = project / "sources/zohre-v16-rebuild/runtime"
                z = read(zohre / "candidate.json")
                if (z.get("slug"), z.get("packVersion"), z.get("artRevision"), z.get("active")) != (
                        "zohre", 16, REVISIONS["zohre"], False):
                    raise ValueError("Unexpected Zohre review descriptor")
                paths = [item[kind] for item in z["variants"].values() for kind in ("atlas", "image")]
                install_candidate(project, "zohre", zohre, [*paths, z["portrait"]["file"]])
                check("candidate-vite", ["npm", "run", "build"], project)
                check("candidate-export", ["node", "tools/export_static.mjs", f"--out={candidate}"], project)
                verify_export(candidate)
                report["checks"].append({"name": "exported-variant-revisions", "status": "success"})
                arsal_env = {"DEMIAN_QA_ARSAL_V16": "true", "DEMIAN_QA_SITE": str(candidate),
                             "DEMIAN_QA_REPORT_DIR": str(evidence / "arsal"),
                             "DEMIAN_QA_SCREENSHOT_DIR": str(evidence / "arsal-screenshots")}
                check("arsal-seven-games", ["npm", "run", "test:arsal:browser"], project, arsal_env)
                check("arsal-pwa-rollback", ["node", "tools/check_helia_v16_rollover.mjs", "arsal"],
                      project, {**arsal_env, "DEMIAN_QA_BASE_SITE": str(baseline),
                                "DEMIAN_QA_ROLLOVER_REPORT": str(evidence / "arsal-rollover.json")})
                check("zohre-seven-games-and-rollback", ["node", "tools/check_zohre_v16.mjs",
                      str(candidate), str(evidence / "zohre"), str(baseline), "16"],
                      project, {"DEMIAN_QA_ZOHRE_ART_REVISION": REVISIONS["zohre"]})
            finally:
                check("remove-isolated-worktree", ["git", "worktree", "remove", "--force",
                                                  str(checkout)], repo, timeout=120)
        report["status"] = "automated-review-passed-not-production-accepted"
    except Exception as error:
        report["status"] = "blocked-or-failed"
        report["error"] = str(error)
        raise
    finally:
        write(evidence / "joint-review.json", report)


if __name__ == "__main__":
    main()
