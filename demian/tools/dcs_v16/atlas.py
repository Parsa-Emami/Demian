import hashlib
import math

from .policy import check, digest, local, read


def number(value, low, high):
    return type(value) in (float, int) and math.isfinite(value) and low <= value <= high


def signature(frame):
    alpha = frame.getchannel("A")
    box = alpha.getbbox()
    check(box and alpha.getextrema() == (0, 255), "Frame lacks true alpha or visible solid pixels")
    check(box[0] > 0 and box[1] > 0 and box[2] < frame.width and box[3] < frame.height,
          "Sprite touches its cell edge")
    cropped = frame.crop(box)
    rgba = bytearray(cropped.tobytes())
    for index in range(0, len(rgba), 4):
        if rgba[index + 3] == 0:
            rgba[index:index + 3] = b"\0\0\0"
    return (cropped.size, hashlib.sha256(rgba).digest()), box


def inspect(root, slug, variant, contract):
    from PIL import Image

    runner = variant == "runner"
    name = f"{slug}-atlas-v16-{variant}.json" if not runner else "dino-run-v16/atlas.json"
    atlas_path = local(root, name)
    image_name = f"{slug}-spritesheet-v16-{variant}.png" if not runner else "sprites.webp"
    image_path = local(atlas_path.parent, image_name)
    atlas = read(atlas_path)
    meta, render, frames = (atlas[key] for key in ("meta", "render", "frames"))
    check((meta["slug"], meta["version"], meta["variant"], meta["image"], meta["imageRevision"])
          == (slug, 16, variant, image_name, digest(image_path)), f"{variant}: invalid atlas identity/revision")
    check(atlas["pivot"] == contract["pivot"] and render["lockBodyScale"] is True
          and render["physicsOwnsJumpHeight"] is True and render["frameBlend"] is False
          and number(render["referenceBodyHeightRatio"], .62, .98), f"{variant}: invalid render or pivot")
    axis, decoded, download = contract["variants"][variant]
    check(image_path.stat().st_size <= download, f"{variant}: atlas transfer budget exceeded")
    pixels, boxes, occupied = {}, {}, set()
    with Image.open(image_path) as source:
        check(source.format == ("WEBP" if runner else "PNG") and not getattr(source, "is_animated", False),
              f"{variant}: unexpected texture format")
        width, height = source.size
        check((width, height) == (meta["size"]["w"], meta["size"]["h"])
              and max(source.size) <= axis and 4 * width * height == meta["decodedBytes"] <= decoded,
              f"{variant}: atlas dimensions/decoded budget exceeded")
        if runner:
            with image_path.open("rb") as stream:
                chunks = set(webp_chunks(stream))
                check(b"VP8L" in chunks and b"VP8 " not in chunks, "Runner texture must use lossless WebP")
        cell = meta["frameSize"]
        check(type(cell["w"]) is int and type(cell["h"]) is int and min(cell.values()) > 0,
              f"{variant}: invalid logical sprite cell")
        texture = source.convert("RGBA")
        for frame_id, rect in frames.items():
            x, y, w, h = (rect[key] for key in ("x", "y", "w", "h"))
            check(all(type(i) is int for i in (x, y, w, h)) and (w, h) == (cell["w"], cell["h"])
                  and 0 <= x <= width - w and 0 <= y <= height - h and x % w == y % h == 0,
                  f"{variant}: invalid frame bounds: {frame_id}")
            coord = (x, y)
            check(coord not in occupied, f"{variant}: overlapping frame region: {frame_id}")
            occupied.add(coord)
            try:
                pixels[frame_id], boxes[frame_id] = signature(texture.crop((x, y, x+w, y+h)))
            except ValueError as error:
                raise ValueError(f"{variant}/{frame_id}: {error}") from error

    group = "runner" if runner else "world"
    required = contract["runtime"][group]
    animations = atlas["animations"]
    check(required.keys() <= animations.keys(), f"{variant}: missing clips: {sorted(required.keys() - animations.keys())}")
    route_usage = set()
    for table in ("animations", "sideViewAnimations"):
        for state, clip in atlas.get(table, {}).items():
            label = f"{variant}/{table}/{state}"
            check(number(clip["fps"], 1, 60) and type(clip["loop"]) is bool, f"{label}: invalid timing")
            routed = clip.get("framesByDirection", {})
            check(routed.keys() <= set(contract["directions"]), f"{label}: unknown directions")
            routes = [clip["frames"], *routed.values()]
            routes.extend(clip[key] for key in ("framesLeft", "framesRight") if key in clip)
            for route in routes:
                check(isinstance(route, list) and route and set(route) <= pixels.keys(), f"{label}: invalid frame reference")
                route_usage.update(route)
            if table == "animations" and state in required:
                if runner:
                    selected = [clip["framesLeft"], clip["framesRight"]]
                    check(selected[0] != selected[1] and len(selected[0]) == len(selected[1]),
                          f"{label}: runner requires two distinct, phase-matched facings")
                else:
                    check(routed.keys() == set(contract["directions"]), f"{label}: all eight directions are required")
                    selected = list(routed.values())
                    check(len({len(route) for route in selected}) == 1, f"{label}: mismatched directional phases")
                for route in selected:
                    check(len({pixels[name] for name in route}) >= required[state],
                          f"{label}: requires {required[state]} unique poses per direction")
                if state == "idle":
                    for route in selected:
                        for name in route:
                            _, top, _, bottom = boxes[name]
                            check(abs(bottom / cell["h"] - atlas["pivot"]["y"]) <= .035
                                  and abs((bottom - top) / cell["h"] - render["referenceBodyHeightRatio"]) <= .08,
                                  f"{label}/{name}: standing body scale or contact pivot drift")
                if state == "sprint":
                    run = animations["run"]
                    previous = [run["framesLeft"], run["framesRight"]] if runner else [
                        run["framesByDirection"][direction] for direction in routed]
                    for current, prior in zip(selected, previous):
                        check(len({pixels[name] for name in current} - {pixels[name] for name in prior})
                              >= required[state] // 2, f"{label}: sprint reuses too many run poses")
    check(route_usage == frames.keys(), f"{variant}: unreferenced atlas frames")
    return {"animations": animations, "sideViewAnimations": atlas.get("sideViewAnimations", {}),
            "geometry": [atlas.get("movement"), atlas.get("motion"), atlas.get("display")]}


def webp_chunks(stream):
    stream.seek(12)
    while header := stream.read(8):
        check(len(header) == 8, "Invalid WebP chunk")
        size = int.from_bytes(header[4:], "little")
        stream.seek(size + size % 2, 1)
        yield header[:4]


def inspect_all(root, slug, contract):
    baseline = None
    for variant in contract["variants"]:
        animations = inspect(root, slug, variant, contract)
        if variant == "runner":
            continue
        if baseline is None:
            baseline = animations
        check(baseline == animations, f"{variant}: all six world variants must share frame IDs, timing and geometry")


def inspect_authoring(root, artifacts, contract, *, raster=True):
    from functools import cache

    index = "authoring-motion.json"
    check(index in artifacts, "Missing master motion coverage index")
    groups = read(local(root, index))
    check(groups.keys() == contract["authoringTargets"].keys(), "Incomplete master motion packs")

    @cache
    def identify(relative):
        check(relative in artifacts and relative.startswith("masters/") and relative.endswith(".png"),
              f"Untracked master frame: {relative}")
        if not raster:
            return artifacts[relative]
        from PIL import Image

        with Image.open(local(root, relative)) as image:
            check(image.format == "PNG" and 64 <= min(image.size) <= max(image.size) <= 1024,
                  f"{relative}: invalid master frame dimensions")
            return signature(image.convert("RGBA"))[0]

    for pack, targets in contract["authoringTargets"].items():
        directions = ("e", "w") if pack == "runner" else contract["directions"]
        check(targets.keys() <= groups[pack].keys(), f"{pack}: missing master clips")
        for state, target in targets.items():
            routes = groups[pack][state]
            check(routes.keys() == set(directions), f"{pack}/{state}: missing master directions")
            for direction, frames in routes.items():
                check(len({identify(frame) for frame in frames}) >= target,
                      f"{pack}/{state}/{direction}: requires {target} unique authoring poses")
