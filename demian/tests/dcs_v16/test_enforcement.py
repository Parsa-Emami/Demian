import datetime as dt
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import character_v16 as gate
from dcs_v16.atlas import inspect, inspect_authoring, signature
from dcs_v16.pack import pack_variant
from dcs_v16.policy import Invalid, digest, local, read, verified, write


class EnforcementTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.policy = read(gate.POLICY)

    def test_prompt_scope_and_rubric(self):
        self.assertEqual(len(gate.requirements()), 116)
        self.assertEqual(len(gate.stages()), 50)
        self.assertEqual(len(gate.games()), 7)
        self.assertEqual(sum(self.policy["rubric"].values()), 100)

    def test_file_escape_and_digest_mismatch(self):
        target = self.root / "evidence.json"
        target.write_text("{}")
        before = digest(target)
        self.assertEqual(verified(self.root, target.name, before), target)
        target.write_text('{"changed":true}')
        with self.assertRaisesRegex(Invalid, "mismatch"):
            verified(self.root, target.name, before)
        with self.assertRaisesRegex(Invalid, "Unsafe path"):
            local(self.root, "../evidence.json")
        redirected = self.root / "redirect"
        redirected.symlink_to(target)
        with self.assertRaisesRegex(Invalid, "redirected"):
            local(self.root, redirected.name)

    def test_base_registry_cannot_activate_v16_directly(self):
        motion = self.root / "motion.json"
        write(motion, {"characters": [{"slug": "new-character", "packVersion": 16}]})
        with patch("dcs_v16.policy.MOTION", motion), self.assertRaisesRegex(Invalid, "must be selected"):
            gate.motion_entries()

    def test_new_character_activation_fails_closed_with_no_reviewed_bundle(self):
        with patch.object(gate, "CANDIDATES", self.root), patch.object(gate, "selection", return_value={"future": "a" * 64}):
            with patch.object(gate, "motion_entries", return_value={"future": {"packVersion": 0}}):
                with self.assertRaisesRegex(Invalid, "Missing"):
                    gate.release(roster=False)

    def test_official_roster_cannot_disagree_with_selector(self):
        with patch.object(gate, "selection", return_value={}), patch.object(gate, "read", wraps=gate.read) as read_mock:
            def change_roster(path):
                value = read(path)
                if path == gate.ROSTER:
                    value["characters"][0]["pack_version"] = 17
                return value
            read_mock.side_effect = change_roster
            with self.assertRaisesRegex(Invalid, "published manifest bypasses"):
                gate.release()

    def test_raster_signature_rejects_padding_duplicates(self):
        image = Image.new("RGBA", (32, 32))
        draw = ImageDraw.Draw(image)
        draw.rectangle((7, 7, 11, 15), fill="red")
        shifted = Image.new("RGBA", image.size, (127, 0, 0, 0))
        shifted.paste(image.crop((7, 7, 12, 16)), (11, 11))
        self.assertEqual(signature(image)[0], signature(shifted)[0])
        with self.assertRaisesRegex(Invalid, "alpha"):
            signature(Image.new("RGBA", (32, 32), "red"))

    def test_deterministic_pack_requires_distinct_frames(self):
        self.policy["runtime"]["runner"] = {"idle": 2}
        self.policy["variants"]["runner"] = [256, 256**2 * 4, 60000]
        poses = {}
        for name, left, fill in (("one", 16, "red"), ("two", 20, "blue"), ("three", 10, "green"), ("four", 8, "purple")):
            path = self.root / f"{name}.png"
            image = Image.new("RGBA", (32, 32))
            ImageDraw.Draw(image).rectangle((left, 8, left + 2, 29), fill=fill)
            image.save(path)
            poses[name] = {"path": path.name, "sha256": digest(path)}
        clips = {"idle": {"fps": 8, "loop": True, "frames": ["one", "two"],
                          "framesRight": ["one", "two"], "framesLeft": ["three", "four"]}}
        definition = {"cells": {"runner": 32}, "nativeCell": 32, "frames": poses, "animations": clips,
                      "geometry": {"render": {"frameBlend": False, "lockBodyScale": True,
                                              "physicsOwnsJumpHeight": True, "referenceBodyHeightRatio": .7}}}
        out = self.root / "output"
        out.mkdir()
        pack_variant(self.root, out, "test", "runner", definition, self.policy)
        inspect(out, "test", "runner", self.policy)
        original = digest(out / "dino-run-v16/sprites.webp")
        pack_variant(self.root, out, "test", "runner", definition, self.policy)
        self.assertEqual(original, digest(out / "dino-run-v16/sprites.webp"))
        path = out / "dino-run-v16/atlas.json"
        atlas = read(path)
        atlas["animations"]["idle"]["framesRight"] = ["one", "one"]
        write(path, atlas)
        with self.assertRaisesRegex(Invalid, "unique poses"):
            inspect(out, "test", "runner", self.policy)

    def test_master_targets_require_real_distinct_pose_files(self):
        self.policy["authoringTargets"] = {"runner": {"idle": 2}}
        poses = self.root / "masters"
        poses.mkdir()
        artifacts = {}
        for name, fill in (("one", "red"), ("two", "blue")):
            relative = f"masters/{name}.png"
            image = Image.new("RGBA", (64, 64))
            ImageDraw.Draw(image).rectangle((20, 12, 24, 59), fill=fill)
            image.save(self.root / relative)
            artifacts[relative] = digest(self.root / relative)
        index = self.root / "authoring-motion.json"
        both = list(artifacts)
        record = {"runner": {"idle": {"e": both, "w": both}}}
        write(index, record)
        artifacts[index.name] = digest(index)
        inspect_authoring(self.root, artifacts, self.policy)
        record["runner"]["idle"]["w"] = [both[0], both[0]]
        write(index, record)
        with self.assertRaisesRegex(Invalid, "unique authoring poses"):
            inspect_authoring(self.root, artifacts, self.policy)

    def test_preparation_seals_assets_without_selecting_the_candidate(self):
        workspace = self.root / "storage/app/character"
        workspace.mkdir(parents=True)
        originals = self.root / "character-assets/test-character"
        originals.mkdir(parents=True)
        target = self.root / "candidates"
        (originals / "runtime.json").write_text("{}")
        reference = workspace / "reference.png"
        reference.write_bytes(b"test reference")
        (workspace / "authoring-motion.json").write_text("{}")
        plan = {
            "schemaVersion": 1, "targetVersion": 16, "characterId": "test-character",
            "baseCommitSha": "a" * 40, "standards": gate.standard_hashes(), "fallback": None,
            "reference": {"file": reference.name, "sha256": digest(reference)},
        }
        write(workspace / "execution-plan.json", plan)
        inputs = workspace / "candidate-input.json"
        write(inputs, {"contributors": ["artist"], "archetypes": ["BODY-01"], "capabilities": {},
                       "motion": {}, "deviceBudgets": {}, "artifactPaths": ["authoring-motion.json"]})
        with patch.multiple(gate, ROOT=self.root, CANDIDATES=target, ASSETS=originals.parent):
            with patch.object(gate, "runtime_paths", return_value={"runtime.json"}), patch.object(gate, "candidate") as validate:
                gate.prepare(workspace, inputs)
                gate.prepare(workspace, inputs)
        manifests = list(target.rglob("candidate.json"))
        self.assertEqual(len(manifests), 1)
        manifest = manifests[0]
        self.assertEqual(manifest.parent.name, digest(manifest))
        self.assertEqual(read(manifest)["references"]["reference.png"], digest(reference))
        self.assertEqual(read(manifest)["runtimeAssets"]["runtime.json"], digest(originals / "runtime.json"))
        self.assertEqual((manifest.parent / "reference.png").read_bytes(), reference.read_bytes())
        self.assertFalse((manifest.parent / "acceptance.json").exists())
        self.assertEqual(validate.call_count, 3)

    def test_signature_rejects_contributors_and_tampering(self):
        key = self.root / "reviewer"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)], check=True)
        registry = self.root / "registry.json"
        public_key = " ".join(key.with_suffix(".pub").read_text().split()[:2])
        write(registry, {"schemaVersion": 1, "reviewers": {"reviewer": public_key}})
        review = {"reviewer": "reviewer", "reviewedOn": dt.date.today().isoformat()}
        report = self.root / "acceptance.json"
        write(report, review)
        subprocess.run(["ssh-keygen", "-Y", "sign", "-f", str(key), "-n", "demian-dcs-v16", str(report)],
                       check=True, capture_output=True)
        with patch.object(gate, "REVIEWERS", registry):
            gate.signed_review(self.root, review, {"contributors": ["artist"]})
            with self.assertRaisesRegex(Invalid, "Independent"):
                gate.signed_review(self.root, review, {"contributors": ["reviewer"]})
            report.write_text(json.dumps(review))
            with self.assertRaisesRegex(Invalid, "signature"):
                gate.signed_review(self.root, review, {"contributors": ["artist"]})


if __name__ == "__main__":
    unittest.main()
