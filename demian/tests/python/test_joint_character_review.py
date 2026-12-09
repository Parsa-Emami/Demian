import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

script = Path(__file__).resolve().parents[2] / "tools/review_arsal_zohre_v16.py"
spec = importlib.util.spec_from_file_location("review", script)
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class JointCharacterReview(unittest.TestCase):
    def setUp(self):
        context = TemporaryDirectory()
        self.addCleanup(context.cleanup)
        self.root = Path(context.name)
        self.runtime = self.root / "runtime"
        self.runtime.mkdir()
        (self.runtime / "texture.png").write_bytes(b"fixture")
        self.project = self.root / "project"

    def test_copies_into_isolated_asset_directory(self):
        review.install_candidate(self.project, "arsal", self.runtime, ["texture.png"])
        target = self.project / "public/assets/characters/arsal/texture.png"
        self.assertEqual(target.read_bytes(), b"fixture")

    def test_rejects_escaping_asset_path(self):
        for name in ("../texture.png", str(self.runtime / "texture.png"), "."):
            with self.subTest(name=name), self.assertRaises(ValueError):
                review.install_candidate(self.project, "arsal", self.runtime, [name])

    def test_rejects_symlink_escape(self):
        outside = self.root / "outside.png"
        outside.write_bytes(b"fixture")
        (self.runtime / "escape.png").symlink_to(outside)
        with self.assertRaises(ValueError):
            review.install_candidate(self.project, "arsal", self.runtime, ["escape.png"])

    def test_export_requires_both_revisions_and_runner(self):
        out = self.root / "export"
        for slug, revision in review.REVISIONS.items():
            root = out / "assets/characters" / slug
            runner = root / "dino-run-v16/atlas.json"
            runner.parent.mkdir(parents=True)
            files = [root / f"{slug}-atlas-v16-{variant}.json" for variant in review.VARIANTS]
            for path in [*files, runner]:
                review.write(path, {"meta": {"version": 16, "artRevision": revision}})
        review.verify_export(out)
        review.write(runner, {"meta": {"version": 16, "artRevision": "stale"}})
        with self.assertRaisesRegex(ValueError, "Wrong exported art revision"):
            review.verify_export(out)
        runner.unlink()
        with self.assertRaisesRegex(ValueError, "Missing exported atlas"):
            review.verify_export(out)

    def test_no_release_or_ranked_settings_are_inherited(self):
        safe = review.review_environment({"PATH": "/bin", "GITHUB_SHA": "known",
                   "DEMIAN_ARCADE_API_URL": "ranked", "VITE_DEMIAN_COMBAT_PREVIEW": "0"})
        self.assertEqual(safe, {"PATH": "/bin", "GITHUB_SHA": "known"})


if __name__ == "__main__":
    unittest.main()
