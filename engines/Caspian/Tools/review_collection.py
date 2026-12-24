import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import unreal


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_collection(saved):
    data = json.loads((saved / "collection.json").read_text(encoding="utf-8"))
    if data["schema"] != 1 or not 1 <= len(data["reviews"]) <= 64:
        raise ValueError("Unexpected collection")
    items = {}
    for item in data["reviews"]:
        key = item["id"]
        if not re.fullmatch("[a-z][a-z0-9_]{0,47}", key) or key in items:
            raise ValueError("Invalid review ID")
        folder = saved / key
        path = folder / "review.json"
        if digest(path) != item["sha256"]:
            raise ValueError(f"Modified receipt for {key}")
        entry = json.loads(path.read_text(encoding="utf-8"))
        if entry["id"] != key or entry["status"] != "review-only":
            raise ValueError("Mismatched review")
        slot = entry["slot"] or "Concept"
        slots = {"runner-helia": "Helia", "runner-hannaneh": "Hannaneh",
                 "dino-arcade": "Arcade", "dino-props": "Props"}
        expected = "Concept" if entry["mode"] == "flux" else slots.get(entry["target"], "Concept")
        if slot != expected:
            raise ValueError(f"Wrong texture slot for {key}")
        for name in ("Original", "Candidate"):
            if digest(folder / f"{name}.png") != entry[name.lower()]:
                raise ValueError(f"Modified texture for {key}")
        items[key] = (slot, item["sha256"])
    return items


def import_collection():
    saved = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir())) / "ModelStudio"
    items = load_collection(saved)
    assets = unreal.get_editor_subsystem(unreal.EditorAssetSubsystem)
    script = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())) / "Tools" / "editor_studio.py"
    for key, (slot, receipt) in items.items():
        base = f"/Game/CharacterStudio/Reviews/{key}/{slot}/"
        paths = [base + name for name in ("Original", "Candidate")]
        done = saved / key / "editor-import.sha256"
        if not any(assets.does_asset_exist(p) for p in paths):
            os.environ["DEMIAN_STUDIO_ACTION"] = "review"
            os.environ["DEMIAN_STUDIO_SLUG"] = key
            runpy.run_path(str(script), run_name="__main__")
        elif not done.exists() or done.read_text().strip() != receipt:
            raise ValueError(f"Existing unrelated review at {base}")
        if not all(isinstance(assets.load_asset(p), unreal.Texture2D) for p in paths):
            raise RuntimeError(f"Missing Unreal textures at {base}")
        done.write_text(receipt, encoding="ascii")
    result = {"source": digest(saved / "collection.json"), "loaded": list(items)}
    (saved / "editor-import.json").write_text(json.dumps(result), encoding="utf-8")
    unreal.log(f"Verified {len(items)} editor review pairs")


if __name__ == "__main__":
    import_collection()
