"""Deterministic governance inventory validation; never issues compliance or release approval."""
import argparse
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT=Path(__file__).resolve().parents[3]
DIR=ROOT/"demian/docs/enterprise-architecture/governance"
CLASSES={"public","internal","confidential","restricted"}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def indexed(rows,prefix):
    require(isinstance(rows,list) and rows,"Empty "+prefix+" register")
    result={}
    for row in rows:
        key=row["id"]
        require(re.fullmatch(prefix+r"-[0-9]{2}",key) and key not in result,"Duplicate or invalid ID "+key)
        result[key]=row
    return result

def score(impact,likelihood):
    require(type(impact) is int and type(likelihood) is int and 1<=impact<=5 and 1<=likelihood<=5,"Invalid 1–5 risk dimensions")
    return impact*likelihood

def band(value):
    return "critical" if value>=20 else "high" if value>=12 else "medium" if value>=6 else "low"

def evaluate(register,inventory,as_of,evidence):
    require(register["schema"]==inventory["schema"]==1,"Unsupported schema")
    require(register["status"]=="draft","Unapproved policy register must remain draft")
    roles=set(register["owner_roles"])
    require(roles and len(roles)==len(register["owner_roles"]),"Duplicate role")
    frameworks=register["frameworks"]
    require(set(frameworks)=={"ISO27001","ISO27002","ISO25010","SOC2","GDPR"},"Framework inventory incomplete")
    controls=indexed(register["controls"],"GOV")
    risks=indexed(register["risks"],"R")
    policies=indexed(register["policies"],"POL")
    assets=indexed(inventory["data_assets"],"D")
    suppliers=indexed(inventory["suppliers"],"S")
    overdue=[]
    def owner(row):
        require(row["owner"] in roles,"Unassigned owner role: "+row["id"])
    def due(row):
        when=date.fromisoformat(row["review_due"])
        if when<as_of:
            overdue.append(row["id"])
    def linked(row):
        require(row["controls"] and set(row["controls"])<=controls.keys(),"Unmapped control: "+row["id"])
    mapped=set()
    hashed={}
    for row in controls.values():
        owner(row)
        require(row["status"] in {"planned","partial"},"Unsupported control effectiveness assertion")
        require(row["mappings"] and len(set(row["mappings"]))==len(row["mappings"]),"Missing/duplicate mapping")
        for mapping in row["mappings"]:
            framework,sep,topic=mapping.partition(":")
            require(sep and framework in frameworks and topic,"Unknown framework mapping")
            mapped.add(framework)
        require(row["status"]!="partial" or row["evidence"],"Partial control without source anchor")
        for path in row["evidence"]:
            hashed[path]=evidence(path)
    require(mapped==set(frameworks),"Framework missing control mapping")
    report=[]
    for row in risks.values():
        owner(row);due(row);linked(row)
        inherent=score(row["impact"],row["likelihood"])
        residual=score(row["residual_impact"],row["residual_likelihood"])
        require(residual<=inherent,"Residual greater than inherent")
        require(row["status"]=="open" and row["treatment"] in {"mitigate","avoid","transfer"},"Risk closure or acceptance requires independent approval")
        require(bool(row["exit_criteria"].strip()),"Missing treatment exit criteria")
        report.append({"id":row["id"],"owner":row["owner"],"inherent_score":inherent,"estimated_residual_score":residual,"estimated_residual_band":band(residual),"status":"open"})
    for row in policies.values():
        owner(row);due(row)
        require(row["status"]=="draft","Policy approval unsupported")
    for row in assets.values():
        owner(row);linked(row)
        require(row["classification"] in CLASSES and row["retention"].strip(),"Incomplete data classification")
        require(row["basis"]=="not-assessed","Legal basis requires review")
    for row in suppliers.values():
        owner(row);due(row)
        require(row["status"]=="unassessed" and row["exit_plan"].strip() and row["data_classes"] and set(row["data_classes"])<=CLASSES,"Incomplete supplier record")
    require(set(c for row in risks.values() for c in row["controls"])==set(controls)-{"GOV-10"} or set(c for row in risks.values() for c in row["controls"])==set(controls),"Unmapped risk treatment control")
    return {"schema":"demian.dea63.governance.v1","as_of":as_of.isoformat(),
            "control_count":len(controls),"policy_count":len(policies),"data_asset_count":len(assets),
            "supplier_count":len(suppliers),"risk_count":len(risks),"risks":report,
            "overdue_reviews":sorted(overdue),"source_anchors_sha256":dict(sorted(hashed.items())),
            "inventory_valid":True,"independent_review":False,"compliance_certified":False,
            "production_authorized":False,"release_blocked":True}

def file_evidence(path):
    rel=Path(path)
    require(not rel.is_absolute() and ".." not in rel.parts and rel.as_posix()==path,"Unsafe evidence path")
    f=ROOT/rel
    require(f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(ROOT),"Evidence missing or unsafe")
    subprocess.run(["git","-C",str(ROOT),"ls-files","--error-unmatch","--",path],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    return hashlib.sha256(f.read_bytes()).hexdigest()

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--as-of",required=True,type=date.fromisoformat)
    p.add_argument("--output",required=True,type=Path)
    args=p.parse_args()
    register=json.loads((DIR/"register.json").read_text())
    inventory=json.loads((DIR/"inventory.json").read_text())
    result=evaluate(register,inventory,args.as_of,file_evidence)
    result["source_commit"]=subprocess.check_output(["git","-C",str(ROOT),"rev-parse","HEAD"],text=True).strip()
    result["register_sha256"]=hashlib.sha256((DIR/"register.json").read_bytes()).hexdigest()
    result["inventory_sha256"]=hashlib.sha256((DIR/"inventory.json").read_bytes()).hexdigest()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,indent=2,sort_keys=True)+"\n")
    print(f"Governance inventory valid: {result['risk_count']} open risks; production authorization=false")
    if result["overdue_reviews"]:
        raise SystemExit("Overdue governance review")

if __name__=="__main__":
    main()
