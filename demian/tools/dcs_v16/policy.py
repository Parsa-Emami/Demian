import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public/assets/characters"
DOCS = ROOT / "docs/character-standards"
CANDIDATES = ROOT / "docs/dcs-v16/candidates"
SELECTOR = ROOT / "resources/game/character-v16-activations.json"
MOTION = ROOT / "resources/game/character-motion.json"
ROSTER = ASSETS / "character-manifest-v4.json"
PROMPT = DOCS / "DCS-V16-ULTIMATE-MASTER-PROMPT.md"
POLICY = DOCS / "dcs-v16-policy.json"
REVIEWERS = DOCS / "dcs-v16-reviewers.json"
SLUG = re.compile(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*")
SHA = re.compile(r"[a-f0-9]{64}")
STANDARDS = (
    PROMPT, POLICY,
    ROOT / "resources/game/character-visual-standard-v2.json",
    ROOT / "resources/game/character-animation-standard-v2.json",
    ROOT / "resources/js/game/registry/GameDefinitions.js",
    ROOT / "resources/game/runner-rules.json",
)


class Invalid(ValueError):
    pass


def check(condition, message):
    if not condition:
        raise Invalid(message)


def unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        check(key not in result, f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def read(path):
    def reject_constant(value):
        raise Invalid(f"Non-finite JSON number: {value}")
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_pairs,
                      parse_constant=reject_constant)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def local(root, relative):
    path = Path(relative)
    check(not path.is_absolute() and relative == path.as_posix()
          and all(part not in ("..", ".") for part in path.parts), f"Unsafe path: {relative}")
    root = root.resolve()
    path = root / path
    check(path.resolve() == path and path.is_file(), f"Missing or redirected file: {path}")
    return path


def verified(root, relative, expected):
    check(isinstance(expected, str) and SHA.fullmatch(expected), f"Invalid SHA-256: {relative}")
    path = local(root, relative)
    check(digest(path) == expected, f"SHA-256 mismatch: {path}")
    return path


def standard_hashes():
    return {path.relative_to(ROOT).as_posix(): digest(path) for path in STANDARDS}


def requirements():
    ids = re.findall(r"^\| ((?:ART|ANI|BODY|GEN|TEX|FGT|QA|OPS|MIG)-\d{2}) \|", PROMPT.read_text(), re.M)
    check(len(ids) == len(set(ids)) == 116, "Update the V16 policy for the changed Master Prompt ledger")
    return ids


def stages():
    paragraph = PROMPT.read_text().split("## 32. AUTOMATED PRODUCTION PIPELINE", 1)[1].split("## 33.", 1)[0]
    steps = dict(re.findall(r"(\d{2}) ([^;\n]+?)(?:;|\.\n)", paragraph))
    check(list(steps) == [f"{step:02}" for step in range(1, 51)], "Update V16 policy for changed production stages")
    return steps


def games():
    source = STANDARDS[-2].read_text()
    definitions = source.split("export const GAME_DEFINITIONS", 1)[1]
    result = re.findall(r"^    '([a-z0-9-]+)': Object\.freeze\(", definitions, re.M)
    check(result and len(result) == len(set(result)), "Cannot discover the live game registry")
    return result


def motion_entries():
    rows = read(MOTION)["characters"]
    entries = {row["slug"]: row for row in rows}
    check(len(rows) == len(entries) and all(SLUG.fullmatch(slug) for slug in entries),
          "Invalid base character roster")
    check(all(type(row["packVersion"]) is int and row["packVersion"] < 16 for row in rows),
          "V16 must be selected through character-v16-activations.json")
    return entries


def selection():
    value = read(SELECTOR)
    check(set(value) == {"schemaVersion", "characters"} and value["schemaVersion"] == 1,
          "Unknown V16 activation registry schema")
    for slug, revision in value["characters"].items():
        check(SLUG.fullmatch(slug) and isinstance(revision, str) and SHA.fullmatch(revision),
              f"Invalid V16 activation: {slug}")
    return value["characters"]


def pack_paths(slug, version, *, runner=False):
    variants = read(POLICY)["variants"]
    paths = [f"{slug}-preview-v{version}.png"]
    for variant in variants.keys() - {"runner"}:
        paths.extend((f"{slug}-atlas-v{version}-{variant}.json", f"{slug}-spritesheet-v{version}-{variant}.png"))
    if runner:
        paths.extend((f"dino-run-v{version}/atlas.json", f"dino-run-v{version}/sprites.webp"))
    return sorted(paths)


def fallback(slug, base):
    if base is None or base["packVersion"] == 0:
        return None
    version = base["packVersion"]
    check(version in (14, 15), f"{slug}: upgrade the legacy pack to V14 or V15 before adding V16")
    root = ASSETS / slug
    manifest = "manifests/character_manifest_v4.json"
    data = read(local(root, manifest))
    check(data["character_key"] == slug and data["pack_version"] == version,
          f"{slug}: legacy manifest differs from base registry")
    identity = f'manifests/{data["identity_contract"]}'
    runner = (root / f"dino-run-v{version}").is_dir()
    paths = [*pack_paths(slug, version, runner=runner), identity, manifest]
    deployed = ROOT.parent / "playable/assets/characters" / slug
    public_paths = {f"{slug}-preview-v{version}.png", manifest}
    for variant in read(POLICY)["variants"].keys() - {"desktop", "runner"}:
        atlas = f"{slug}-atlas-v{version}-{variant}.json"
        image = read(local(deployed, atlas))["meta"]["image"]
        png = f"{slug}-spritesheet-v{version}-{variant}.png"
        check(image in (png, png.replace(".png", ".webp")), f"{slug}: invalid published fallback image")
        public_paths.update((atlas, image))
    if runner:
        public_paths.update((f"dino-run-v{version}/atlas.json", f"dino-run-v{version}/sprites.webp"))
    return {"version": version, "runner": runner, "sha256": {path: digest(local(root, path)) for path in paths},
            "playable": {path: digest(local(deployed, path)) for path in sorted(public_paths)}}
