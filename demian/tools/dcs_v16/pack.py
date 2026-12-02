from pathlib import Path
import math
import tempfile

from .atlas import inspect_all
from .policy import POLICY, ROOT, SLUG, check, digest, local, read, write


def pack_variant(source, out, slug, variant, definition, policy):
    from PIL import Image

    runner = variant == "runner"
    destination = out / "dino-run-v16" if runner else out
    destination.mkdir(exist_ok=True)
    image_name = "sprites.webp" if runner else f"{slug}-spritesheet-v16-{variant}.png"
    atlas_name = "atlas.json" if runner else f"{slug}-atlas-v16-{variant}.json"
    cell = definition["cells"][variant]
    check(type(cell) is int and 32 <= cell <= 256, f"{variant}: invalid runtime cell")
    frames = definition["frames"]
    check(frames and all(SLUG.fullmatch(name) for name in frames), "Use stable lowercase dash-separated frame IDs")
    axis, decoded_limit, _ = policy["variants"][variant]
    maximum = axis // cell
    check(len(frames) <= maximum**2, f"{variant}: use a smaller reviewed cell or revise frame reuse")
    columns = min(maximum, math.ceil(math.sqrt(len(frames))))
    rows = math.ceil(len(frames) / columns)
    decoded = columns * rows * cell * cell * 4
    check(decoded <= decoded_limit, f"{variant}: exceeds decoded budget")
    texture = Image.new("RGBA", (columns * cell, rows * cell))
    rectangles = {}
    for index, (name, record) in enumerate(sorted(frames.items())):
        image_path = local(source, record["path"])
        check(digest(image_path) == record["sha256"], f"Source changed while packing {name}")
        with Image.open(image_path) as image:
            check(image.width == image.height == definition["nativeCell"] and image.format == "PNG",
                  f"{name}: expected a normalized square PNG")
            x, y = index % columns * cell, index // columns * cell
            texture.paste(image.convert("RGBA").resize((cell, cell), Image.Resampling.NEAREST), (x, y))
        rectangles[name] = {"x": x, "y": y, "w": cell, "h": cell}
    image_path = destination / image_name
    if runner:
        texture.save(image_path, format="WEBP", lossless=True, exact=True)
    else:
        texture.save(image_path, format="PNG", optimize=True)
    atlas = {
        **definition["geometry"],
        "pivot": policy["pivot"], "frames": rectangles,
        "animations": definition["animations"],
        "sideViewAnimations": definition.get("sideViewAnimations", {}),
        "meta": {
            "slug": slug, "version": 16, "variant": variant, "image": image_name,
            "imageRevision": digest(image_path), "size": {"w": texture.width, "h": texture.height},
            "frameSize": {"w": cell, "h": cell}, "decodedBytes": decoded,
            "generatedFrameCount": len(rectangles), "packedPhysicalFrameCount": len(rectangles),
        },
    }
    write(destination / atlas_name, atlas)


def pack(source_file, out):
    source_file = source_file.resolve(strict=True)
    definition = read(source_file)
    slug = definition["characterId"]
    check(definition["schemaVersion"] == 1 and SLUG.fullmatch(slug), "Invalid V16 pack definition")
    out = out.resolve()
    check(out.is_relative_to(ROOT / "storage/app") and not out.exists(),
          "Pack output requires a new workspace under demian/storage/app")
    out.parent.mkdir(parents=True, exist_ok=True)
    policy = read(POLICY)
    with tempfile.TemporaryDirectory(dir=out.parent) as temporary:
        package = Path(temporary) / "pack"
        package.mkdir()
        for variant in policy["variants"]:
            group = "runner" if variant == "runner" else "world"
            pack_variant(source_file.parent, package, slug, variant, definition[group], policy)
        inspect_all(package, slug, policy)
        package.rename(out)
    print(f"{slug}: six world qualities and dedicated runner atlases packed and verified at {out}")
