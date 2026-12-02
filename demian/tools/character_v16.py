import argparse
import datetime as dt
import hashlib
import fcntl
import re
import shutil
import json
import subprocess
import sys
import unicodedata
import tempfile
from pathlib import Path

from dcs_v16.atlas import inspect_all, inspect_authoring, number
from dcs_v16.pack import pack
from dcs_v16.policy import (
    ASSETS, CANDIDATES, POLICY, REVIEWERS, ROOT, ROSTER, SELECTOR, SHA, SLUG,
    check, digest, fallback, games, local, motion_entries, pack_paths, read, requirements,
    selection, stages, standard_hashes, verified, write,
)

ART_CHECKS = {"anatomy", "head_body", "limbs", "outline", "pixel_quality", "identity", "motion",
              "crawl_dodge", "desktop_mobile"}
SCOPES = {"technical", "art", "physical-device", "performance", "runtime", "migration"}


def keys(value, expected, label):
    check(isinstance(value, dict) and set(value) == set(expected), f"{label}: incomplete or unexpected fields")


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def revision_sha(value):
    return isinstance(value, str) and SHA.fullmatch(value)


def intake(name, reference, out, slug):
    from PIL import Image

    check(nonempty(name), "Supply a character name")
    name = unicodedata.normalize("NFKC", name.strip())
    entries = motion_entries()
    matches = [key for key, row in entries.items() if name.casefold() in {key, *[
        part.strip().casefold() for part in row["displayName"].split("/")
    ]}]
    check(len(matches) <= 1 or slug in matches, "Ambiguous character name; use its existing stable slug")
    if not slug and matches:
        slug = matches[0]
    if not slug:
        ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
        slug = re.sub("[^a-z0-9]+", "-", ascii_name).strip("-")
        if not SLUG.fullmatch(slug):
            slug = "character-" + hashlib.sha256(name.encode()).hexdigest()[:12]
    check(SLUG.fullmatch(slug) and (not matches or slug in matches), "Use the existing stable slug for redesigns")
    reference = reference.resolve(strict=True)
    with Image.open(reference) as image:
        check(image.format in ("PNG", "WEBP", "JPEG") and max(image.size) <= 8192, "Expected PNG, WebP or JPEG up to 8192 px")
        size, file_type = image.size, image.format.lower()
        image.verify()
    base = entries.get(slug)
    previous = fallback(slug, base)
    policy = read(POLICY)
    names = list(stages().items())
    brief = {
        "schemaVersion": 1, "standard": policy["standard"], "characterId": slug, "displayName": name,
        "operation": "REDESIGN" if previous else "CREATE", "targetVersion": 16,
        "baseCommitSha": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "reference": {"file": f"reference.{file_type}", "width": size[0], "height": size[1], "sha256": digest(reference)},
        "standards": standard_hashes(), "fallback": previous, "capabilities": None, "identity": None,
        "requirements": {key: {"status": "NOT_STARTED"} for key in requirements()},
        "tasks": [{"id": key, "name": name, "dependsOn": [names[i-1][0]] if i else [],
                   "status": "NOT_STARTED", "evidence": [], "attempts": 0}
                  for i, (key, name) in enumerate(names)],
        "coverage": {"games": games(), "variants": list(policy["variants"]),
                     "minimumUniquePoses": policy["runtime"], "authoringTargets": policy["authoringTargets"], "transitions": policy["transitions"]},
    }
    out = (out or ROOT / "storage/app/dcs-v16" / slug / brief["reference"]["sha256"][:16]).resolve()
    check(out.is_relative_to(ROOT / "storage/app") and not out.exists(),
          "Intake requires a new workspace under demian/storage/app")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temporary:
        workspace = Path(temporary) / "intake"
        workspace.mkdir()
        (workspace / brief["reference"]["file"]).write_bytes(reference.read_bytes())
        check(digest(workspace / brief["reference"]["file"]) == brief["reference"]["sha256"],
              "Reference changed during intake")
        write(workspace / "execution-plan.json", brief)
        workspace.rename(out)
    print(f"{slug}: V16 intake prepared at {out}; artwork and reviews pending")


def runtime_paths(slug):
    return {*pack_paths(slug, 16, runner=True), "manifests/character_manifest_v4-v16.json",
            f"manifests/{slug}_identity_contract_v16.json", f"manifests/{slug}_animation_manifest_v16.json"}


def candidate(path, base, policy, *, raster=True, candidate_root=None):
    slug = path.parent.parent.name
    revision = path.parent.name
    check(SLUG.fullmatch(slug) and revision_sha(revision), "Candidate directory must be <slug>/<candidate SHA-256>")
    verified(candidate_root or CANDIDATES, f"{slug}/{revision}/candidate.json", revision)
    value = read(path)
    keys(value, ("schemaVersion", "characterId", "standards", "contributors", "fallback", "references",
                 "identity", "capabilities", "runtimeAssets", "artifacts", "baseCommitSha", "motion", "deviceBudgets"), str(path))
    check(value["schemaVersion"] == 1 and value["characterId"] == slug and value["standards"] == standard_hashes(),
          f"{slug}: candidate is stale or identifies a different character or standard")
    check(isinstance(value["baseCommitSha"], str) and len(value["baseCommitSha"]) == 40
          and all(c in "0123456789abcdef" for c in value["baseCommitSha"]), f"{slug}: invalid base commit")
    keys(value["deviceBudgets"], policy["physicalFrameTimeP95Ms"], f"{slug} device budgets")
    for tier, limits in value["deviceBudgets"].items():
        keys(limits, ("memoryPeakBytes", "coldStartP95Ms", "switchP95Ms"), tier)
        check(all(number(limit, .01, 2**32) for limit in limits.values()), f"{tier}: invalid declared device budget")
    people = value["contributors"]
    check(isinstance(people, list) and people and len(set(people)) == len(people)
          and all(SLUG.fullmatch(person) for person in people), f"{slug}: invalid contributors")
    check(value["fallback"] == fallback(slug, base), f"{slug}: legacy fallback no longer matches")
    keys(value["identity"], ("manifest", "archetypes"), f"{slug} identity")
    archetypes = value["identity"]["archetypes"]
    check(isinstance(archetypes, list) and archetypes and len(set(archetypes)) == len(archetypes)
          and set(archetypes) <= {r for r in requirements() if r.startswith("BODY-")},
          f"{slug}: invalid identity archetypes")
    check(isinstance(value["capabilities"], dict)
          and set(value["capabilities"]) == {"wings", "cape", "companion", "equipment", "runnerDoubleJump"}
          and all(type(enabled) is bool for enabled in value["capabilities"].values()), f"{slug}: invalid capabilities")
    check(value["references"] and value["artifacts"], f"{slug}: missing source/production artifacts")
    for relative, sha in {**value["references"], **value["artifacts"]}.items():
        verified(path.parent, relative, sha)
    check(not (value["references"].keys() & value["artifacts"].keys()), f"{slug}: ambiguous file provenance")
    runtime = value["runtimeAssets"]
    manifest_name = "manifests/character_manifest_v4-v16.json"
    identity_name = f"manifests/{slug}_identity_contract_v16.json"
    motion_name = f"manifests/{slug}_motion_profile.json"
    ability_name = f"manifests/{slug}_ability_profile.json"
    if base is not None:
        check(value["motion"] == {key: base[key] for key in ("family", "accessories")},
              f"{slug}: runtime motion differs from the signed candidate")
        has_wings = any(item["kind"] == "wings" for item in base["accessories"])
        check(value["capabilities"]["wings"] == has_wings, f"{slug}: wings differ from the motion registry")
    check(runtime.keys() == runtime_paths(slug) and value["identity"]["manifest"] == identity_name,
          f"{slug}: incomplete runtime package")
    root = ASSETS / slug
    for relative, sha in runtime.items():
        verified(root, relative, sha)
    manifest = read(root / manifest_name)
    check(manifest["character_key"] == slug and manifest["pack_version"] == 16
          and manifest["identity_contract"] == Path(identity_name).name,
          f"{slug}: runtime descriptor points to the wrong identity")
    runtime_manifest = manifest["runtime"]
    targets = {variant: {"atlas": f"../{slug}-atlas-v16-{variant}.json",
                         "image": f"../{slug}-spritesheet-v16-{variant}.png"}
               for variant in policy["variants"] if variant != "runner"}
    check(runtime_manifest["atlas_targets"] == targets
          and runtime_manifest["runner"] == {"atlas": "../dino-run-v16/atlas.json",
                                             "image": "../dino-run-v16/sprites.webp"}
          and runtime_manifest["animation_manifest"] == f"{slug}_animation_manifest_v16.json"
          and runtime_manifest["identity_manifest"] == Path(identity_name).name
          and runtime_manifest["motion_profile"] == Path(motion_name).name
          and runtime_manifest["ability_profile"] == Path(ability_name).name,
          f"{slug}: runtime paths differ from the signed package")
    local(root, motion_name)
    local(root, ability_name)
    check(manifest.get("activation", {}).get("enabled") is not True,
          f"{slug}: use the central selector for activation")
    identity = read(root / identity_name)
    reference_sha = identity.get("reference_sha256") or identity.get("reference", {}).get("sha256")
    check(identity["character_key"] == slug and reference_sha in value["references"].values(),
          f"{slug}: identity must bind a submitted reference")
    inspect_authoring(path.parent, value["artifacts"], policy, raster=raster)
    if raster:
        inspect_all(root, slug, policy)
    return value


def prepare(workspace, inputs_path):
    workspace = workspace.resolve(strict=True)
    check(workspace.is_relative_to(ROOT / "storage/app"), "Prepare requires an intake workspace")
    plan = read(local(workspace, "execution-plan.json"))
    slug = plan["characterId"]
    check(SLUG.fullmatch(slug) and plan["schemaVersion"] == 1 and plan["targetVersion"] == 16,
          "Invalid V16 intake plan")
    base = motion_entries().get(slug)
    check(plan["standards"] == standard_hashes() and plan["fallback"] == fallback(slug, base),
          "Re-run intake against the current standard and legacy assets")
    details = read(inputs_path)
    keys(details, ("contributors", "archetypes", "capabilities", "motion", "deviceBudgets", "artifactPaths"),
         "Candidate preparation inputs")
    reference = plan["reference"]
    original = verified(workspace, reference["file"], reference["sha256"])
    artifact_paths = details["artifactPaths"]
    check(isinstance(artifact_paths, list) and len(set(artifact_paths)) == len(artifact_paths)
          and all(path == "authoring-motion.json" or path.startswith("masters/") or path.startswith("production/")
                  for path in artifact_paths), "List only the authoring index, master frames and production artifacts")
    assets = ASSETS / slug
    record = {
        "schemaVersion": 1, "characterId": slug, "baseCommitSha": plan["baseCommitSha"],
        "standards": plan["standards"],
        "contributors": details["contributors"], "motion": details["motion"],
        "identity": {"manifest": f"manifests/{slug}_identity_contract_v16.json", "archetypes": details["archetypes"]},
        "capabilities": details["capabilities"], "deviceBudgets": details["deviceBudgets"],
        "fallback": plan["fallback"], "references": {original.name: reference["sha256"]},
        "artifacts": {path: digest(local(workspace, path)) for path in sorted(artifact_paths)},
        "runtimeAssets": {path: digest(local(assets, path)) for path in sorted(runtime_paths(slug))},
    }
    CANDIDATES.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CANDIDATES) as temporary:
        temp = Path(temporary)
        manifest = temp / "candidate.json"
        write(manifest, record)
        revision = digest(manifest)
        staged = temp / slug / revision
        staged.mkdir(parents=True)
        manifest.rename(staged / manifest.name)
        shutil.copyfile(original, staged / original.name)
        for relative in record["artifacts"]:
            target = staged / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(local(workspace, relative), target)
        policy = read(POLICY)
        candidate(staged / manifest.name, base, policy, candidate_root=temp)
        target = CANDIDATES / slug / revision
        target.parent.mkdir(exist_ok=True)
        if target.exists():
            candidate(target / manifest.name, base, policy)
        else:
            staged.rename(target)
    print(f"{slug}: candidate {revision} verified at {target}; independent acceptance pending")


def signed_review(folder, report, value):
    registry = read(REVIEWERS)
    check(registry["schemaVersion"] == 1, "Unknown reviewer trust registry")
    reviewer = report["reviewer"]
    check(SLUG.fullmatch(reviewer) and reviewer not in value["contributors"], "Independent reviewer required")
    key = registry["reviewers"].get(reviewer)
    check(isinstance(key, str) and key.startswith("ssh-ed25519 ") and len(key.split()) == 2,
          f"Reviewer is not trusted: {reviewer}")
    check(key not in [registry["reviewers"].get(author) for author in value["contributors"]],
          "Reviewer key must belong to a person independent of the artwork")
    signature = local(folder, "acceptance.json.sig")
    now = dt.datetime.now(dt.timezone.utc).date()
    check(dt.date.fromisoformat(report["reviewedOn"]) <= now, "Review cannot be future dated")
    with tempfile.TemporaryDirectory() as temp:
        allowed = Path(temp) / "allowed-signers"
        allowed.write_text(f"{reviewer} {key}\n", encoding="ascii")
        result = subprocess.run(["ssh-keygen", "-Y", "verify", "-f", str(allowed), "-I", reviewer,
                                 "-n", "demian-dcs-v16", "-s", str(signature)],
                                input=local(folder, "acceptance.json").read_bytes(), capture_output=True, check=False)
    check(result.returncode == 0, "V16 acceptance signature is invalid")


def acceptance(folder, revision, value, policy):
    report = read(local(folder, "acceptance.json"))
    keys(report, ("schemaVersion", "revision", "reviewer", "reviewedOn", "evidence", "requirements", "stages",
                  "games", "variants", "artChecks", "scores", "defects", "transitions"), "acceptance report")
    check(report["schemaVersion"] == 1 and report["revision"] == revision, "Review covers a different candidate")
    signed_review(folder, report, value)
    evidence = report["evidence"]
    check(evidence, "Acceptance requires evidence")
    for id_, item in evidence.items():
        keys(item, ("path", "sha256", "scope", "method", "environment", "status", "observedOn",
                    "revision", "measurements"), f"evidence {id_}")
        check(item["scope"] in SCOPES and item["status"] == "PASS" and item["revision"] == revision
              and nonempty(item["method"]) and nonempty(item["environment"])
              and dt.date.fromisoformat(item["observedOn"]) <= dt.date.fromisoformat(report["reviewedOn"]),
              f"{id_}: incomplete or stale evidence")
        check(item["path"].startswith("evidence/") and verified(folder, item["path"], item["sha256"]).stat().st_size > 0,
              f"{id_}: missing evidence artifact")

    def linked(ids, scope=None):
        check(isinstance(ids, list) and ids and set(ids) <= evidence.keys()
              and (scope is None or any(evidence[id_]["scope"] == scope for id_ in ids)),
              f"Missing {scope or 'linked'} evidence: {ids}")

    keys(report["requirements"], requirements(), "Master Prompt acceptance ledger")
    for id_, row in report["requirements"].items():
        keys(row, ("status", "reason", "evidence"), id_)
        applicable = not id_.startswith("BODY-") or id_ in value["identity"]["archetypes"]
        applicable = applicable and (not id_.startswith("MIG-") or value["fallback"] is not None)
        expected = "ACCEPTED" if applicable else "N/A"
        check(row["status"] == expected and nonempty(row["reason"]), f"{id_}: expected justified {expected}")
        linked(row["evidence"])

    keys(report["stages"], list(stages())[:47], "Pre-activation production stages")
    for ids in report["stages"].values():
        linked(ids)
    keys(report["games"], games(), "Live game coverage matrix")
    for ids in report["games"].values():
        linked(ids, "runtime")
    keys(report["variants"], policy["variants"], "Quality variants and runner")
    for ids in report["variants"].values():
        linked(ids, "technical")
    expected_edges = {f"{pack}:{left}>{right}" for pack, chains in policy["transitions"].items()
                      for chain in chains for left, right in zip(chain, chain[1:])}
    keys(report["transitions"], expected_edges, "Required animation transitions")
    for ids in report["transitions"].values():
        linked(ids, "runtime")
    keys(report["artChecks"], ART_CHECKS, "Independent production art checks")
    for ids in report["artChecks"].values():
        linked(ids, "art")
    check(isinstance(report["defects"], list) and all(item["severity"] in {"low", "medium", "high", "critical"}
          and (item["severity"] != "critical" or item["status"] == "closed") for item in report["defects"]),
          "Open critical defect or invalid defect status")
    check(value["fallback"] is None or any(item["scope"] == "migration" for item in evidence.values()),
          "Missing rollback and migration test evidence")
    for tier, limit in policy["physicalFrameTimeP95Ms"].items():
        observed = [item["measurements"] for item in evidence.values() if item["scope"] == "physical-device"
                    and item["measurements"].get("tier") == tier]
        budget = value["deviceBudgets"][tier]
        check(observed and all(nonempty(m.get("model")) and m.get("physical") is True
                               and number(m.get("frameTimeP95Ms"), .01, limit)
                               and number(m.get("memoryPeakBytes"), 1, budget["memoryPeakBytes"])
                               and number(m.get("coldStartP95Ms"), .01, budget["coldStartP95Ms"])
                               for m in observed), f"Missing or failing physical device evidence: {tier}")
    switches = {item["measurements"].get("tier") for item in evidence.values()
                if item["scope"] == "performance" and item["measurements"].get("tier") in value["deviceBudgets"]
                and item["measurements"].get("offlineStartup") is True
                and number(item["measurements"].get("switchP95Ms"), .01,
                           value["deviceBudgets"][item["measurements"]["tier"]]["switchP95Ms"])}
    check(switches == value["deviceBudgets"].keys(), "Missing measured switching/offline performance by device tier")
    keys(report["scores"], policy["rubric"], "Master Prompt rubric")
    score = 0
    for id_, max_score in policy["rubric"].items():
        row = report["scores"][id_]
        keys(row, ("points", "rationale", "evidence"), f"rubric {id_}")
        check(number(row["points"], 0, max_score) and nonempty(row["rationale"]), f"Invalid rubric score: {id_}")
        linked(row["evidence"])
        score += row["points"]
    check(score >= policy["minimumScore"], f"Rubric score {score:g} is below {policy['minimumScore']}")
    return score


def release(*, raster=True, roster=True):
    entries, active, policy = motion_entries(), selection(), read(POLICY)
    check(active.keys() <= entries.keys(), "A V16 activation must have a matching motion registry entry")
    if roster:
        rows = read(ROSTER)["characters"]
        installed = {row["slug"]: row for row in rows}
        expected = {slug for slug, row in entries.items() if row["packVersion"] or slug in active}
        check(len(rows) == len(installed) and installed.keys() == expected, "Compiled character roster differs from source")
        check(read(ROOT / "resources/game/character-slugs.json") == list(installed),
              "Compiled arcade API roster differs from the installed character roster")
        for slug, row in installed.items():
            base = entries[slug]
            version = 16 if slug in active else base["packVersion"]
            manifest = base.get("assetManifest", f"assets/characters/{slug}/manifests/character_manifest_v4.json")
            if slug in active:
                manifest = f"assets/characters/{slug}/manifests/character_manifest_v4-v16.json"
            check(row["pack_version"] == version and row["manifest"] == manifest.removeprefix("assets/characters/")
                  and row.get("v16_revision") == active.get(slug),
                  f"{slug}: published manifest bypasses the activation registry")
    for slug, revision in active.items():
        folder = CANDIDATES / slug / revision
        value = candidate(folder / "candidate.json", entries[slug], policy, raster=raster)
        score = acceptance(folder, revision, value, policy)
        print(f"{slug}: V16 {revision[:12]} verified, independent review {score:g}/100")
    print(f"DCS V16 release gate passed: {len(active)} accepted activation(s)")


def set_selection(previous, updated):
    lock_dir = ROOT / "storage/app/dcs-v16"
    lock_dir.mkdir(parents=True, exist_ok=True)
    with (lock_dir / "activation.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        check(selection() == previous, "Activation registry changed while reviewing the candidate; retry")
        with tempfile.NamedTemporaryFile(dir=SELECTOR.parent, delete=False) as stream:
            temporary = Path(stream.name)
        try:
            write(temporary, {"schemaVersion": 1, "characters": updated})
            temporary.chmod(SELECTOR.stat().st_mode & 0o777)
            temporary.replace(SELECTOR)
        finally:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="Demian Character System V16")
    sub = parser.add_subparsers(dest="command", required=True)
    plan = sub.add_parser("intake")
    plan.add_argument("name")
    plan.add_argument("sheet", type=Path)
    plan.add_argument("--slug")
    plan.add_argument("--out", type=Path)
    packing = sub.add_parser("pack")
    packing.add_argument("definition", type=Path)
    packing.add_argument("--out", type=Path, required=True)
    preparation = sub.add_parser("prepare")
    preparation.add_argument("workspace", type=Path)
    preparation.add_argument("inputs", type=Path)
    audit = sub.add_parser("audit")
    audit.add_argument("slug")
    audit.add_argument("revision")
    activate = sub.add_parser("activate")
    activate.add_argument("slug")
    activate.add_argument("revision")
    rollback = sub.add_parser("rollback")
    rollback.add_argument("slug")
    rollback.add_argument("--apply", action="store_true")
    sub.add_parser("release").add_argument("--before-compile", action="store_true")
    args = parser.parse_args()
    if args.command == "intake":
        intake(args.name, args.sheet, args.out, args.slug)
    elif args.command == "pack":
        pack(args.definition, args.out)
    elif args.command == "prepare":
        prepare(args.workspace, args.inputs)
    elif args.command in ("audit", "activate"):
        check(SLUG.fullmatch(args.slug) and revision_sha(args.revision), "Invalid candidate slug/revision")
        folder = CANDIDATES / args.slug / args.revision
        base = motion_entries().get(args.slug)
        policy = read(POLICY)
        value = candidate(folder / "candidate.json", base, policy)
        if args.command == "activate":
            check(base is not None, "Register the character's motion definition before activating")
            score = acceptance(folder, args.revision, value, policy)
            active = selection()
            set_selection(active, {**active, args.slug: args.revision})
            print(f"Selected {args.slug} V16 ({score:g}/100); compile and verify the release before publishing")
        elif (folder / "acceptance.json").is_file():
            print(f"Accepted {acceptance(folder, args.revision, value, policy):g}/100")
        else:
            print("Technical candidate validation passed; independent acceptance pending")
    elif args.command == "rollback":
        active = selection()
        check(args.slug in active, f"{args.slug} has no V16 activation")
        original = read(verified(CANDIDATES, f"{args.slug}/{active[args.slug]}/candidate.json", active[args.slug]))
        previous = fallback(args.slug, motion_entries()[args.slug])
        check(previous == original["fallback"], "Exact rollback pack unavailable")
        if args.apply:
            set_selection(active, {slug: rev for slug, rev in active.items() if slug != args.slug})
        print(json.dumps({"characterId": args.slug, "fallback": previous, "applied": args.apply}))
    else:
        release(raster=not args.before_compile, roster=not args.before_compile)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, TypeError, AttributeError, IndexError) as error:
        sys.exit(f"DCS V16 BLOCKED: {error}")
