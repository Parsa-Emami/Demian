import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const root=resolve(import.meta.dirname,'../..');
const load=name=>JSON.parse(readFileSync(resolve(root,'docs/enterprise-architecture',name),'utf8'));
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const unique=(rows,key,label)=>{
    assert.ok(Array.isArray(rows)&&rows.length>0,label+' missing');
    const map=new Map();
    for(const row of rows){assert.ok(nonempty(row[key]),label+' invalid ID');assert.ok(!map.has(row[key]),label+' duplicate: '+row[key]);map.set(row[key],row);}
    return map;
};
const setEquals=(a,b,label)=>assert.deepEqual([...new Set(a)].sort(),[...new Set(b)].sort(),label);
const refs=(values,known,label)=>{
    assert.ok(Array.isArray(values)&&values.length>0,label+' missing');
    assert.equal(new Set(values).size,values.length,label+' duplicate');
    for(const value of values)assert.ok(known.has(value),label+' unknown: '+value);
};
const routeKey=r=>[...r.methods].sort().join(',')+' '+r.uri;
const severity=s=>s>=20?'critical':s>=12?'high':s>=6?'medium':'low';
const sha=/^[a-f0-9]{40}$/;
const textFields=(record,fields)=>{for(const field of fields)assert.ok(nonempty(record[field]),'Missing '+field);};
export function validateThreatModel(m,inventory,evidenceExists){
    assert.equal(m.schema,1);assert.equal(m.phase,'DEA-52');assert.ok(sha.test(m.reviewedSource));assert.equal(m.productionAuthorized,false);assert.equal(m.independentReview,false);
    assert.deepEqual(m.scoring.bands,{critical:20,high:12,medium:6,low:1});assert.equal(m.scoring.formula,'impact * likelihood');
    assert.equal(inventory.schema,1);assert.equal(inventory.phase,'DEA-51');
    const owners=new Set(m.owners);assert.equal(owners.size,m.owners.length);assert.ok([...owners].every(nonempty));
    const standards=unique(m.references,'id','standard');setEquals(standards.keys(),['ASVS','SSDF','CIS','OWASP-API','ISO-27001'],'Standards baseline');
    for(const r of standards.values()){textFields(r,['version','mapping']);assert.equal(new URL(r.url).protocol,'https:');}
    const nodes=unique(m.nodes,'id','node'),assets=unique(m.assets,'id','asset'),flows=unique(m.flows,'id','flow'),risks=unique(m.risks,'id','risk');
    for(const n of nodes.values()){assert.match(n.id,/^[a-z][a-z0-9-]*$/);assert.ok(['external','service','store'].includes(n.type));textFields(n,['zone']);}
    for(const a of assets.values())assert.ok(['public','confidential','restricted'].includes(a.classification));
    const usedNodes=new Set(),usedAssets=new Set();
    for(const f of flows.values()){
        assert.match(f.id,/^F[0-9]{2}$/);assert.ok(nodes.has(f.from)&&nodes.has(f.to)&&f.from!==f.to);usedNodes.add(f.from);usedNodes.add(f.to);
        refs(f.assets,assets,'flow assets');for(const a of f.assets)usedAssets.add(a);
        assert.ok(owners.has(f.owner));textFields(f,['boundary']);
        assert.ok(Array.isArray(f.evidence));assert.equal(new Set(f.evidence).size,f.evidence.length);
        for(const file of f.evidence){assert.match(file,/^tests\/Feature\/[A-Za-z0-9]+Test\.php$/);assert.ok(evidenceExists(file),'Missing candidate evidence: '+file);}
    }
    setEquals(usedNodes,nodes.keys(),'Orphan trust nodes');setEquals(usedAssets,assets.keys(),'Orphan assets');
    const strides=new Set(),coveredFlows=new Set(),oldThreats=new Set(),oldRisks=new Set();
    const counts={critical:0,high:0,medium:0,low:0};
    for(const r of risks.values()){
        assert.match(r.id,/^TM-[0-9]{3}$/);assert.ok(flows.has(r.flow));coveredFlows.add(r.flow);
        assert.ok('STRIDE'.includes(r.stride)&&r.stride.length===1);strides.add(r.stride);
        assert.equal(r.owner,flows.get(r.flow).owner);assert.ok(owners.has(r.owner));
        for(const field of ['impact','likelihood'])assert.ok(Number.isInteger(r[field])&&r[field]>=1&&r[field]<=5);
        assert.equal(r.score,r.impact*r.likelihood);assert.equal(r.severity,severity(r.score));counts[r.severity]++;
        textFields(r,['title','mitigation','acceptance']);assert.match(r.targetPhase,/^DEA-(5[3-9]|6[0-9]|70)$/);assert.equal(r.status,'open');
        for(const [field,target,pattern] of [['legacyThreats',oldThreats,/^T(0[1-9]|1[0-4])$/],['legacyRisks',oldRisks,/^R(0[1-9]|1[0-2])$/]]){
            assert.ok(Array.isArray(r[field]));for(const id of r[field]){assert.match(id,pattern);target.add(id);}
        }
    }
    setEquals(strides,'STRIDE'.split(''),'STRIDE coverage');setEquals(coveredFlows,flows.keys(),'Unmodeled data flow');
    setEquals(oldThreats,Array.from({length:14},(_,i)=>'T'+String(i+1).padStart(2,'0')),'Historical threat loss');
    setEquals(oldRisks,Array.from({length:12},(_,i)=>'R'+String(i+1).padStart(2,'0')),'Historical risk loss');
    const expectedRoutes=unique(inventory.routes.map(r=>({...r,key:routeKey(r)})),'key','inventory route');
    const routes=unique(m.routeCoverage,'key','modeled route');setEquals(routes.keys(),expectedRoutes.keys(),'Route coverage drift');
    for(const [key,r] of routes){const expected=expectedRoutes.get(key);for(const field of ['handler','zone','auth','scope','permission'])assert.equal(r[field],expected[field],key+' '+field+' drift');refs(r.flows,flows,'route flow');}
    const expectedOperations=unique(Object.entries(inventory.operations).flatMap(([group,ops])=>Object.entries(ops).map(([name,scope])=>({key:group+':'+name,scope}))),'key','inventory operation');
    const operations=unique(m.operationCoverage,'key','modeled operation');setEquals(operations.keys(),expectedOperations.keys(),'Operation coverage drift');
    for(const [key,o] of operations){assert.equal(o.scope,expectedOperations.get(key).scope,key+' scope drift');refs(o.flows,flows,'operation flow');}
    return {schema:1,phase:'DEA-52',inventoryConsistent:true,productionAuthorized:false,independentReview:false,openRisks:risks.size,counts,nodes:nodes.size,assets:assets.size,flows:flows.size,routes:routes.size,operations:operations.size,productionBlockers:counts.critical+counts.high};
}
export function readModel(){return {model:load('threat-model-v1.json'),inventory:load('authorization-route-inventory.json')};}
export const evidenceExists=file=>existsSync(resolve(root,file))&&statSync(resolve(root,file)).isFile();
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    const {model,inventory}=readModel();
    const report=validateThreatModel(model,inventory,evidenceExists);
    report.sourceSha=process.env.GITHUB_SHA??null;
    if(process.env.CI==='true')assert.ok(sha.test(report.sourceSha),'CI source SHA required');
    report.modelDigest=createHash('sha256').update(JSON.stringify(model)).digest('hex');
    report.inventoryDigest=createHash('sha256').update(JSON.stringify(inventory)).digest('hex');
    if(process.argv[2]){const output=resolve(process.argv[2]);mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');}
    console.log(JSON.stringify(report,null,2));
}
