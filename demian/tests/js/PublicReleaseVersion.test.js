import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bumpVersion, releaseCredit, resolvePublicRelease, validatePublicRelease } from '../../tools/release_version.mjs';

function history(t) {
    const root = mkdtempSync(join(tmpdir(), 'demian-public-release-'));
    t.after(() => rmSync(root, { force: true, recursive: true }));
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    git('init', '-b', 'main');
    git('config', 'user.email', 'release@example.test');
    git('config', 'user.name', 'Release test');
    const add = (path, contents, title, trailer = '') => {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), contents);
        git('add', path);
        git('commit', '-m', title, ...(trailer ? ['-m', trailer] : []));
        return git('rev-parse', 'HEAD');
    };
    const baseline = { baselineVersion: '2.1.0',
        baselineCommit: add('demian/package.json', '{"version":"14.0.0"}', 'historical package') };
    return { git, add, baseline, resolve: sha => resolvePublicRelease(root, baseline, sha) };
}

test('VER-01–05: anchored namespace, patch/minor/major resets and no overflow', t => {
    const fixture = history(t);
    assert.deepEqual([fixture.resolve().version, fixture.resolve().bumpType], ['2.1.0', 'none']);
    fixture.add('demian/resources/patch', 'a', 'fix: preserve sprite');
    assert.equal(fixture.resolve().version, '2.1.1');
    fixture.add('demian/public/feat', 'b', 'feat: add game');
    assert.equal(fixture.resolve().version, '2.2.0');
    fixture.add('demian/app/api', 'c', 'feat!: migrate public API', 'BREAKING CHANGE: old callers require migration');
    assert.equal(fixture.resolve().version, '3.0.0');
    assert.throws(() => bumpVersion('2.01.0', 'minor'), /Invalid/);
    assert.throws(() => bumpVersion('2.1.9007199254740991', 'patch'), /integer/);
});

test('VER-06/08/09/10/27: regular merge, highest bump, unrelated branch and retry isolation', t => {
    const fixture = history(t);
    fixture.git('switch', '-c', 'work');
    fixture.add('demian/resources/art', 'x', 'feat(character): improve Helia');
    fixture.add('demian/resources/ui', 'y', 'fix(lobby): align text');
    assert.equal(fixture.resolve(fixture.git('rev-parse', 'main')).version, '2.1.0');
    fixture.git('switch', 'main');
    fixture.git('merge', '--no-ff', 'work', '-m', 'Merge pull request #8 from example/work');
    const first = fixture.resolve();
    assert.equal(first.version, '2.2.0');
    assert.deepEqual(first.changelog[0].includedPRs, [8]);
    assert.deepEqual(first.changelog[0].characterUpdates, ['feat(character): improve Helia']);
    assert.deepEqual(fixture.resolve(first.sourceCommit), first);
});

test('published notes omit retired Practice candidates and preserve unrelated release notes', t => {
    const fixture = history(t);
    const record = 'demian/docs/character-standards/acceptance/sample-explorer.json';
    const asset = 'demian/public/assets/characters/sample-explorer/portrait.png';
    fixture.add(record, '{}', 'docs: register a Practice candidate');
    const initial = fixture.add(asset, 'portrait', 'feat(character): add Sample-Explorer (#14)');
    const unrelated = fixture.add('demian/resources/lobby', 'new lobby', 'fix(lobby): align text (#15)');
    fixture.git('rm', asset, record);
    fixture.git('commit', '-m', 'fix(character): retire a Practice candidate');

    const released = fixture.resolve();
    const retired = released.changelog.find(row => row.sourceCommit === initial);
    assert.deepEqual(retired.characterUpdates, []);
    assert.deepEqual(retired.includedPRs, []);
    assert.deepEqual(released.changelog.find(row => row.sourceCommit === unrelated).fixes, ['fix(lobby): align text (#15)']);
    assert.deepEqual(fixture.resolve(initial).changelog[0].characterUpdates, ['feat(character): add Sample-Explorer (#14)']);
});

test('VER-07/11/14/25/28: squash once, pending integrations accumulate and retries stay fixed', t => {
    const fixture = history(t);
    fixture.git('switch', '-c', 'topic');
    fixture.add('demian/resources/lobby', 'a', 'fix: adjust lobby');
    fixture.add('demian/resources/art', 'b', 'feat: improve sprite');
    fixture.git('switch', 'main');
    fixture.git('merge', '--squash', 'topic');
    fixture.git('commit', '-m', 'Helia update (#12)', '-m', 'Release-Intent: minor');
    const published = fixture.resolve();
    fixture.add('demian/resources/lobby', 'b', 'fix: update lobby (#13)');
    fixture.add('demian/docs/qa.md', 'local evidence', 'docs: report previous job');
    fixture.add('playable/index.html', 'snapshot', 'chore: refresh exported snapshot');
    assert.equal(fixture.resolve().version, '2.2.1');
    assert.deepEqual(fixture.resolve().changelog.map(row => row.includedPRs), [[12], [13]]);
    assert.equal(fixture.resolve(published.sourceCommit).version, '2.2.0');
});

test('Rebased units require an immutable final boundary and are counted once', t => {
    const fixture = history(t);
    fixture.add('demian/resources/a', 'a', 'feat: feature', 'Release-Unit: #55');
    assert.throws(() => fixture.resolve(), /incomplete rebased/);
    fixture.add('demian/resources/b', 'b', 'fix: feature', 'Release-Unit: #55\nRelease-Unit-End: yes');
    const result = fixture.resolve();
    assert.equal(result.version, '2.2.0');
    assert.deepEqual(result.changelog[0].includedPRs, [55]);
});

test('VER-26/29: historical namespace stays anchored and malformed release intent fails closed', t => {
    const fixture = history(t);
    assert.equal(fixture.git('show', 'HEAD:demian/package.json'), '{"version":"14.0.0"}');
    fixture.add('demian/resources/b', 'b', 'feat!: breaking change', 'Release-Intent: patch');
    assert.throws(() => fixture.resolve(), /understates/);
    fixture.git('reset', '--hard', fixture.baseline.baselineCommit);
    fixture.add('demian/resources/b', 'b', 'fix: malformed trailer', 'Release-Intent: minor\nRelease-Intent: patch');
    assert.throws(() => fixture.resolve(), /ambiguous/);
});

test('VER-15/19/20/23/30: HTML identity, archived version and exact hash verification', t => {
    const fixture = history(t);
    const releaseId = 'c'.repeat(16);
    const original = fixture.resolve();
    const template = '<bdi data-public-game-version dir="ltr" hidden></bdi>';
    const html = releaseCredit(template, original.version);
    const built = { ...original, releaseId, releaseStatus: 'built' };
    fixture.add('demian/resources/b', 'b', 'feat: lobby');
    const next = fixture.resolve();
    assert.match(html, /dir="ltr">v2\.1\.0/);
    assert.match(releaseCredit(template, next.version), /dir="ltr">v2\.2\.0/);
    assert.equal(validatePublicRelease(built, { html, releaseId, sourceCommit: original.sourceCommit }).version, '2.1.0');
    assert.throws(() => validatePublicRelease(built, { html, releaseId, sourceCommit: next.sourceCommit }), /match/);
    assert.throws(() => validatePublicRelease({ ...built, major: 6 }, { html, releaseId }), /match/);
    assert.throws(() => releaseCredit(template, '2.1.0<script>'), /Invalid/);
    assert.throws(() => validatePublicRelease({ ...built, releaseStatus: 'live' }, { html, releaseId }), /match/);
});

test('historical underclassified feature must match exact commit and message; never reduces bump', t => {
    const f=history(t);
    f.git('switch','-c','historical');
    const sha=f.add('demian/resources/feature','a','feat: historical feature','Release-Intent: patch');
    const msg='feat: historical feature\n\nRelease-Intent: patch';
    assert.throws(()=>f.resolve(),/understates/);
    f.baseline.historicalIntentCorrections={[sha]:msg};
    assert.equal(f.resolve().version,'2.2.0');
    f.git('switch','main');f.git('merge','--no-ff','historical','-m','Merge pull request #88');
    assert.equal(f.resolve().version,'2.2.0');
    f.add('demian/resources/other','b','feat: historical feature','Release-Intent: patch');
    assert.throws(()=>f.resolve(),/understates/);
});
