"""DEA-57 release inventory and fail-closed artifact verification."""
import argparse
import hashlib
import json
import re
import tarfile
from pathlib import Path
from urllib.parse import quote

FILES = ("demian-cpanel.tar.gz", "demian-cpanel.sha256",
         "demian-cpanel.manifest.json", "dea57-sbom.cdx.json")
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))

def write_json(path, value):
    path.write_text(json.dumps(value, sort_keys=True, indent=2) + "\n", encoding="utf-8")

def digest(path):
    require(path.is_file() and not path.is_symlink(), "Missing or linked release input")
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def component(ecosystem, name, version, ref, scope=None, properties=None):
    require(isinstance(name, str) and name and isinstance(version, str) and version, "Missing package identity")
    item = {"type": "library", "name": name, "version": version,
            "bom-ref": ref, "purl": f"pkg:{ecosystem}/{quote(name, safe='/')}@{quote(version, safe='')}"}
    if scope:
        item["scope"] = scope
    if properties:
        item["properties"] = properties
    return item

def sbom(root, source, backend_only=False):
    require(SHA.fullmatch(source), "Invalid source commit")
    components = []
    composer = read_json(root / "composer.lock")
    for key in ("packages", "packages-dev"):
        if backend_only and key == "packages-dev":
            continue
        for pkg in composer[key]:
            name, version = pkg["name"], pkg["version"]
            components.append(component("composer", name, version, "composer:" + name,
                properties=[{"name": "demian:lock-scope", "value": key}]))
    if not backend_only:
        npm = read_json(root / "package-lock.json")
        require(npm["lockfileVersion"] == 3, "Unsupported npm lock")
        for path, pkg in npm["packages"].items():
            if not path:
                continue
            name = pkg.get("name") or path.rsplit("node_modules/", 1)[-1]
            components.append(component("npm", name, pkg["version"], "npm:" + path,
                properties=[{"name": "demian:lock-scope", "value": "dev" if pkg.get("dev") else "runtime"}]))
    refs = [c["bom-ref"] for c in components]
    require(components and len(set(refs)) == len(refs), "Empty or duplicate SBOM components")
    return {"bomFormat": "CycloneDX", "specVersion": "1.5", "version": 1,
            "metadata": {"component": {"type": "application", "name": "Demian", "version": source,
                "bom-ref": "demian:" + source},
                "properties": [{"name": "demian:inventory", "value": "composer-production-lock" if backend_only else "all-application-locks"},
                               {"name": "demian:source-commit", "value": source}]},
            "components": sorted(components, key=lambda c: c["bom-ref"])}

# Limited first-party archive scan; never emit matched values.
SECRET_PATTERNS = (
    re.compile(rb"-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----"),
    re.compile(rb"(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})"),
)

def scan_archive(path):
    with tarfile.open(path, "r:gz") as archive:
        seen = set()
        for entry in archive:
            name = entry.name
            require(name not in seen, "Duplicate archive entry")
            seen.add(name)
            require(not name.startswith("/") and ".." not in name.split("/"), "Unsafe archive path")
            require(entry.isfile() or entry.isdir(), "Unsafe archive member type")
            if not entry.isfile() or name.startswith("vendor/"):
                continue
            with archive.extractfile(entry) as stream:
                tail = b""
                while chunk := stream.read(65536):
                    window = tail + chunk
                    require(not any(pattern.search(window) for pattern in SECRET_PATTERNS),
                            "Potential private key or GitHub credential in first-party archive")
                    tail = window[-512:]

def release_manifest(directory, source):
    require(SHA.fullmatch(source), "Invalid source commit")
    hashes = {name: digest(directory / name) for name in FILES}
    old = read_json(directory / FILES[2])
    sidecar = (directory / FILES[1]).read_text(encoding="ascii").strip()
    require(DIGEST.fullmatch(sidecar) and sidecar == hashes[FILES[0]], "Archive checksum mismatch")
    require(old.get("commit") == source and old.get("archiveSha256") == sidecar
            and old.get("kind") == "demian-cpanel-api-only", "Legacy manifest mismatch")
    for flag in ("productionAuthorized", "hostDeployed", "financialFlagsActivated"):
        require(old.get(flag) is False, "Unexpected authorization flag")
    bom = read_json(directory / FILES[3])
    require(bom.get("bomFormat") == "CycloneDX" and bom.get("specVersion") == "1.5"
            and bom.get("metadata", {}).get("component", {}).get("version") == source
            and bom.get("components"), "SBOM source mismatch or empty inventory")
    require({"name": "demian:inventory", "value": "composer-production-lock"} in bom["metadata"]["properties"],
            "Incorrect backend SBOM scope")
    return {"schema": "demian.dea57.release.v1", "source_commit": source,
            "kind": "cpanel-api-only", "sha256": hashes,
            "production_authorized": False, "inventory_type": "lockfile-derived"}

def verify(directory, source):
    expected = release_manifest(directory, source)
    actual = read_json(directory / "dea57-release.json")
    require(actual == expected, "Release evidence mismatch")
    return expected

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("sbom", "create", "verify", "scan"))
    parser.add_argument("path", type=Path)
    parser.add_argument("source")
    parser.add_argument("--root", type=Path, default=Path("demian"))
    parser.add_argument("--backend-only", action="store_true")
    args = parser.parse_args()
    if args.command == "sbom":
        args.path.parent.mkdir(parents=True, exist_ok=True)
        write_json(args.path, sbom(args.root, args.source, args.backend_only))
    elif args.command == "create":
        write_json(args.path / FILES[3], sbom(args.root, args.source, True))
        write_json(args.path / "dea57-release.json", release_manifest(args.path, args.source))
        verify(args.path, args.source)
    elif args.command == "scan":
        scan_archive(args.path)
    else:
        verify(args.path, args.source)
    print("DEA-57", args.command, "passed (local integrity only)")

if __name__ == "__main__":
    main()
