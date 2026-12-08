import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'../..');
const load=name=>JSON.parse(readFileSync(resolve(root,'docs/enterprise-architecture',name),'utf8'));
export function readInputs(){return {inventory:load('privacy-data-inventory.json'),ownership:load('table-ownership.json')};}
export function validatePrivacy(inventory,ownership){
    assert.equal(inventory.schema,1);assert.equal(inventory.phase,'DEA-54');assert.equal(inventory.status,'provisional_table_level_review');
    assert.equal(inventory.productionAuthorized,false);assert.equal(inventory.legalReview,false);
    const expected=ownership.tables;const seen=new Set();const counts={restricted:0,confidential:0};
    for(const e of inventory.entries){
        assert.ok(Object.hasOwn(expected,e.table),'Unknown table: '+e.table);assert.ok(!seen.has(e.table),'Duplicate table: '+e.table);seen.add(e.table);
        assert.equal(e.owner,expected[e.table].owner);assert.equal(e.scope,expected[e.table].scope);
        assert.ok(['credential_identity','financial_evidence','security_evidence','pseudonymous_analytics','configuration_catalog','operational_mixed','potential_personal_data'].includes(e.category));
        assert.equal(e.classification,e.category==='configuration_catalog'?'confidential':'restricted');
        assert.ok(typeof e.purpose==='string'&&e.purpose.trim().length>0);
        assert.equal(e.retention,e.table==='dea_analytics_events'?'fixture_90_days_hold_guarded':'manual_review_no_automatic_deletion');
        assert.equal(e.personalDataAssessment,'review_required');assert.equal(e.export,'deny_by_default');assert.equal(e.disposition,'review_required');assert.equal(e.productionPolicyApproved,false);
        counts[e.classification]++;
    }
    assert.deepEqual([...seen].sort(),Object.keys(expected).sort(),'Unclassified ownership inventory table');
    return {schema:1,phase:'DEA-54',tableInventoryConsistent:true,tables:seen.size,counts,legalReview:false,productionAuthorized:false,fieldReviewComplete:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
    const {inventory,ownership}=readInputs();const report=validatePrivacy(inventory,ownership);report.sourceSha=process.env.GITHUB_SHA??null;
    if(process.env.CI==='true')assert.match(report.sourceSha??'',/^[a-f0-9]{40}$/);
    report.inventoryDigest=createHash('sha256').update(JSON.stringify(inventory)).digest('hex');
    report.ownershipDigest=createHash('sha256').update(JSON.stringify(ownership)).digest('hex');
    if(process.argv[2]){const file=resolve(process.argv[2]);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(report,null,2)+'\n');}
    console.log(JSON.stringify(report,null,2));
}
