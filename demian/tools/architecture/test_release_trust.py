import hashlib
import io
import tarfile
import json
import tempfile
import unittest
from pathlib import Path
from release_trust import sbom, release_manifest, verify, write_json, FILES, scan_archive

SOURCE = "a" * 40

class ReleaseTrustTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.pkg = self.root / "pkg"
        self.pkg.mkdir()
        write_json(self.root / "composer.lock", {"packages": [{"name": "vendor/lib", "version": "1.0.0"}], "packages-dev": [{"name": "vendor/test", "version": "2.0.0"}]})
        write_json(self.root / "package-lock.json", {"lockfileVersion": 3, "packages": {"": {}, "node_modules/@scope/lib": {"version": "1.0.0"}, "node_modules/other/node_modules/@scope/lib": {"version": "2.0.0", "dev": True}}})
        archive = self.pkg / FILES[0]
        archive.write_bytes(b"fixture archive")
        sha = hashlib.sha256(archive.read_bytes()).hexdigest()
        (self.pkg / FILES[1]).write_text(sha + "\n")
        write_json(self.pkg / FILES[2], {"commit": SOURCE, "archiveSha256": sha, "kind": "demian-cpanel-api-only", "productionAuthorized": False, "hostDeployed": False, "financialFlagsActivated": False})
        write_json(self.pkg / FILES[3], sbom(self.root, SOURCE, True))
        write_json(self.pkg / "dea57-release.json", release_manifest(self.pkg, SOURCE))

    def test_valid_and_deterministic(self):
        self.assertEqual(verify(self.pkg, SOURCE), release_manifest(self.pkg, SOURCE))
        self.assertEqual(sbom(self.root, SOURCE), sbom(self.root, SOURCE))
        self.assertEqual(len(sbom(self.root, SOURCE)["components"]), 4)
        self.assertEqual(len(sbom(self.root, SOURCE, True)["components"]), 1)

    def test_wrong_source(self):
        with self.assertRaises(ValueError):
            verify(self.pkg, "b" * 40)

    def test_tampered_archive(self):
        (self.pkg / FILES[0]).write_bytes(b"tampered")
        with self.assertRaises(ValueError):
            verify(self.pkg, SOURCE)

    def test_tampered_sbom(self):
        data = json.loads((self.pkg / FILES[3]).read_text())
        data["components"][0]["version"] = "9"
        write_json(self.pkg / FILES[3], data)
        with self.assertRaises(ValueError):
            verify(self.pkg, SOURCE)

    def test_forged_authorization(self):
        data = release_manifest(self.pkg, SOURCE)
        data["production_authorized"] = True
        write_json(self.pkg / "dea57-release.json", data)
        with self.assertRaises(ValueError):
            verify(self.pkg, SOURCE)

    def test_missing_file(self):
        (self.pkg / FILES[1]).unlink()
        with self.assertRaises(ValueError):
            verify(self.pkg, SOURCE)

    def test_archive_scan(self):
        archive = self.pkg / "scan.tar.gz"
        def make(data, name="app/test.txt"):
            with tarfile.open(archive, "w:gz") as tar:
                item = tarfile.TarInfo(name)
                item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
        make(b"normal data")
        scan_archive(archive)
        make(b"x" * 65530 + b"-----BEGIN " + b"PRIVATE KEY-----")
        with self.assertRaises(ValueError):
            scan_archive(archive)
        make(b"ordinary", "../escape")
        with self.assertRaises(ValueError):
            scan_archive(archive)

    def test_symlink(self):
        target = self.pkg / FILES[0]
        target.unlink()
        target.symlink_to(self.root / "composer.lock")
        with self.assertRaises(ValueError):
            verify(self.pkg, SOURCE)

if __name__ == "__main__":
    unittest.main()
