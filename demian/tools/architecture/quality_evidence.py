"""Validate real JUnit results, not a claimed quality score."""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

def require(ok, message):
    if not ok:
        raise ValueError(message)

def report(path, source, database, required):
    require(re.fullmatch(r"[0-9a-f]{40}", source), "Invalid source SHA")
    require(database in ("sqlite","mysql"), "Unexpected database")
    root=ET.parse(path).getroot()
    cases=list(root.iter("testcase"))
    require(cases, "Empty JUnit result")
    failures=sum(any(c.find(tag) is not None for tag in ("failure","error")) for c in cases)
    skipped=sum(c.find("skipped") is not None for c in cases)
    require(failures==0, "Failing backend tests")
    names={c.get("class") or c.get("classname") for c in cases if c.find("skipped") is None}
    for name in required:
        require(any(isinstance(n,str) and n.endswith("\\"+name) for n in names),"Required class not executed: "+name)
    return {"schema":"demian.dea61.junit.v1","source_commit":source,"database":database,
            "tests":len(cases),"failed":failures,"skipped":skipped,"passed":len(cases)-skipped,
            "production_authorized":False}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("junit",type=Path)
    p.add_argument("source")
    p.add_argument("database")
    p.add_argument("output",type=Path)
    p.add_argument("--required",action="append",default=[])
    a=p.parse_args()
    result=report(a.junit,a.source,a.database,a.required)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,indent=2,sort_keys=True)+"\n")
if __name__=="__main__":
    main()
