import hashlib
import json
import os
from pathlib import Path
import re
import unreal


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def asset_path(name):
    return f"{folder}/{name}"


def texture(name):
    asset = assets.load_asset(asset_path(name))
    if not isinstance(asset, unreal.Texture2D):
        raise RuntimeError(f"Texture2D required for {name}")
    return asset


def import_review():
    tasks = []
    for name in files:
        if assets.does_asset_exist(asset_path(name)):
            if action == "review":
                raise ValueError("Review ID already imported")
            unreal.log(f"Keeping existing {asset_path(name)}")
            continue
        task = unreal.AssetImportTask()
        task.set_editor_property("filename", str(inputs / f"{name}.png"))
        task.set_editor_property("destination_path", folder)
        task.set_editor_property("destination_name", name)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", False)
        tasks.append((name, task))
    if tasks:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t for _, t in tasks])
    for name, _ in tasks:
        asset = texture(name)
        asset.set_editor_property("srgb", True)
        asset.set_editor_property("never_stream", True)
        asset.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
        if not assets.save_loaded_asset(asset, only_if_is_dirty=False):
            raise RuntimeError(f"Could not save {name}")
    for name in files:
        texture(name)


def export_review():
    dest = work / "Output"
    dest.mkdir(exist_ok=False)
    hashes = {}
    for name in files:
        if name == "Reference":
            continue
        target = dest / f"{name}.png"
        task = unreal.AssetExportTask()
        task.set_editor_property("object", texture(name))
        task.set_editor_property("filename", str(target))
        task.set_editor_property("automated", True)
        task.set_editor_property("prompt", False)
        task.set_editor_property("replace_identical", False)
        task.set_editor_property("exporter", unreal.TextureExporterPNG())
        if not unreal.Exporter.run_asset_export_task(task) or not target.is_file():
            raise RuntimeError(f"Export failed for {name}")
        hashes[name] = digest(target)
    receipt = {"slug": slug, "source": digest(meta), "output": hashes}
    (dest / "receipt.json").write_text(json.dumps(receipt), encoding="utf-8")


slug = os.environ.get("DEMIAN_STUDIO_SLUG", "")
action = os.environ.get("DEMIAN_STUDIO_ACTION", "import")
if not re.fullmatch(r"[a-z][a-z0-9_-]*", slug) or action not in ("import", "export", "review"):
    raise ValueError("Set DEMIAN_STUDIO_SLUG and DEMIAN_STUDIO_ACTION")
saved = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()))
if action == "review":
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,47}", slug):
        raise ValueError("Invalid review ID")
    inputs = saved / "ModelStudio" / slug
    review = json.loads((inputs / "review.json").read_text(encoding="utf-8"))
    if review["id"] != slug or review["status"] != "review-only":
        raise ValueError("Review identity mismatch")
    slot = review["slot"] or "Concept"
    if slot not in ("Arcade", "Props", "Helia", "Hannaneh", "Concept"):
        raise ValueError("Unknown review slot")
    folder = f"/Game/CharacterStudio/Reviews/{slug}/{slot}"
    files = ("Original", "Candidate")
    for name in files:
        if digest(inputs / f"{name}.png") != review[name.lower()]:
            raise ValueError(f"Modified review texture {name}")
else:
    folder = f"/Game/CharacterStudio/{slug}"
    work = saved / "CharacterStudio" / slug
    inputs = work / "Input"
    meta = work / "layout.json"
    layout = json.loads(meta.read_text(encoding="utf-8"))
    files = layout["files"]
    if layout["slug"] != slug or set(files) != {"Reference", "Runner", "Turnaround", "Portrait", "Nocturne"}:
        raise ValueError("Character Studio input mismatch")
    for key, data in files.items():
        if digest(work / "Input" / f"{key}.png") != data["png"]:
            raise ValueError(f"Stale input for {key}")
assets = unreal.get_editor_subsystem(unreal.EditorAssetSubsystem)
if action in ("import", "review"):
    import_review()
else:
    export_review()
unreal.log(f"Character Studio {action} finished for {slug}")
