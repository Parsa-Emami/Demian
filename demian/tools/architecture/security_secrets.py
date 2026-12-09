"""Bounded current-tree secret detection; never print matched material."""
import re
import subprocess
from pathlib import Path

PATTERNS = (
    ("private-key", re.compile(rb"-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----")),
    ("github-token", re.compile(rb"(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})")),
    ("aws-access-key", re.compile(rb"(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])")),
)
def findings(data):
    return [name for name, pattern in PATTERNS if pattern.search(data)]

def main():
    root=Path(__file__).resolve().parents[3]
    paths=subprocess.check_output(["git","-C",str(root),"ls-files","-z","--","demian/app","demian/src","demian/config","demian/routes","demian/bootstrap",".github/workflows"]).split(b"\0")
    count=0; failed=False
    for raw in filter(None,paths):
        path=root/raw.decode()
        if path.is_symlink() or not path.is_file():
            raise SystemExit("Unexpected tracked runtime file type")
        if path.stat().st_size>2*1024*1024:
            raise SystemExit("Unreviewed oversized runtime file: "+str(path.relative_to(root)))
        count+=1
        for code in findings(path.read_bytes()):
            print(code+": "+str(path.relative_to(root)))
            failed=True
    if failed or not count: raise SystemExit(1)
    print(f"Targeted secret scan passed: {count} tracked files")
if __name__=="__main__":
    assert findings(b"-----BEGIN "+b"PRIVATE KEY-----")==["private-key"]
    assert findings(b"gh"+b"p_"+b"a"*36)==["github-token"]
    assert findings(b"ordinary public text")==[]
    main()
