import assert from 'node:assert/strict';
import test from 'node:test';
import {validateThreatModel,readModel,evidenceExists} from './threat_model.mjs';
const check=(m,i,e=evidenceExists)=>validateThreatModel(m,i,e);
test('actual repository model is structurally consistent without claiming production acceptance',()=>{
    const {model,inventory}=readModel();const report=check(model,inventory);
    assert.equal(report.openRisks,model.risks.length);assert.equal(report.routes,inventory.routes.length);
    assert.equal(report.productionAuthorized,false);assert.equal(report.independentReview,false);assert.ok(report.productionBlockers>0);
});
const cases=[
['duplicate risk',m=>m.risks.push(structuredClone(m.risks[0]))],
['missing risk flow',m=>m.risks=m.risks.filter(r=>r.flow!=='F23')],
['invalid STRIDE',m=>m.risks[0].stride='X'],
['wrong score',m=>m.risks[0].score=1],
['wrong severity',m=>m.risks[0].severity='low'],
['missing owner',m=>m.risks[0].owner='unknown'],
['unauthorized closure',m=>m.risks[0].status='closed'],
['missing historical risk',m=>m.risks.forEach(r=>r.legacyRisks=r.legacyRisks.filter(x=>x!=='R01'))],
['missing historical threat',m=>m.risks.forEach(r=>r.legacyThreats=r.legacyThreats.filter(x=>x!=='T01'))],
['unknown component',m=>m.flows[0].from='missing'],
['unknown asset',m=>m.flows[0].assets.push('missing')],
['invalid target phase',m=>m.risks[0].targetPhase='DEA-99'],
['missing mitigation',m=>m.risks[0].mitigation=''],
['missing evidence path',m=>m.flows[0].evidence.push('tests/Feature/NonexistentThreatModelTest.php')],
['missing route',m=>m.routeCoverage.pop()],
['route privilege drift',m=>m.routeCoverage[0].auth='different'],
['route action drift',m=>m.routeCoverage[0].handler='different'],
['operation drift',m=>m.operationCoverage[0].scope='different'],
['missing operation',m=>m.operationCoverage.pop()],
['unknown mapped flow',m=>m.routeCoverage[0].flows.push('F99')],
['false certification',m=>m.productionAuthorized=true]
];
for(const [name,mutate] of cases)test('reject '+name,()=>{const {model,inventory}=readModel();mutate(model);assert.throws(()=>check(model,inventory));});
test('new HTTP route requires explicit mapping',()=>{const {model,inventory}=readModel();inventory.routes.push({...inventory.routes[0],uri:'unreviewed'});assert.throws(()=>check(model,inventory));});
test('new dispatch operation requires explicit mapping',()=>{const {model,inventory}=readModel();inventory.operations['native.player'].unreviewed='unknown scope';assert.throws(()=>check(model,inventory));});
