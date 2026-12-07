import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../docs/enterprise-architecture');
const read = (name) => JSON.parse(readFileSync(resolve(root, name), 'utf8'));
const roadmap = read('roadmap.json');
const baseline = read('baseline.json');
const evidence = read('evidence/DEA-01.json');
const id = (number) => 'DEA-' + String(number).padStart(2, '0');
const sha = /^[a-f0-9]{40}$/;

function validatePhases(phases) {
    assert.equal(phases.length, 70);
    const seen = new Set();
    for (const [index, phase] of phases.entries()) {
        assert.equal(phase.id, id(index + 1));
        assert.ok(!seen.has(phase.id));
        assert.ok(Array.isArray(phase.dependencies));
        assert.equal(new Set(phase.dependencies).size, phase.dependencies.length);
        for (const dependency of phase.dependencies) assert.ok(seen.has(dependency), 'Missing or forward dependency: ' + dependency);
        if (index > 0) assert.ok(phase.dependencies.length > 0);
        for (const field of ['title', 'deliverable', 'acceptance', 'rollback']) assert.ok(typeof phase[field] === 'string' && phase[field].trim().length > 0);
        assert.equal(phase.evidence, 'evidence/' + phase.id + '.json');
        seen.add(phase.id);
    }
}

test('DEA roadmap has 70 ordered, unique, non-cyclic phase contracts', () => validatePhases(roadmap.phases));
test('DEA rejects missing, duplicate and forward dependencies', () => {
    for (const dependency of ['DEA-99', 'DEA-03', 'DEA-02']) {
        const invalid = structuredClone(roadmap.phases);
        invalid[1].dependencies = [dependency];
        assert.throws(() => validatePhases(invalid));
    }
    const invalid = structuredClone(roadmap.phases);
    invalid[1].dependencies = ['DEA-01', 'DEA-01'];
    assert.throws(() => validatePhases(invalid));
});
test('DEA baseline source references are unique and pinned', () => {
    assert.match(baseline.commit, sha);
    assert.equal(roadmap.baseline, baseline.commit);
    assert.equal(evidence.baseline, baseline.commit);
    assert.ok(baseline.sources.length >= 15);
    assert.equal(new Set(baseline.sources.map((source) => source.path)).size, baseline.sources.length);
    for (const source of baseline.sources) {
        assert.match(source.blob, sha);
        assert.ok(source.finding.trim());
        assert.ok(!source.path.startsWith('/') && !source.path.split('/').includes('..'));
    }
});
test('DEA design artifacts exist and no production approval is inferred', () => {
    for (const name of ['README.md', 'CURRENT-STATE-AUDIT.md', 'TARGET-ARCHITECTURE.md', 'MULTI-TENANT-ARCHITECTURE.md', 'MIGRATION-STRATEGY.md', 'SECURITY-ARCHITECTURE.md', 'RISK-REGISTER.md', 'ACCEPTANCE-POLICY.md', 'MASTER-ROADMAP.md', 'adr/DECISION-LOG.md', 'phases/DEA-01.md']) assert.ok(existsSync(resolve(root, name)), name);
    assert.equal(evidence.productionAuthorized, false);
    assert.equal(read('reviews/DEA-01.json').productionAuthorized, false);
});
