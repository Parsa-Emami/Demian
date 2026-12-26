import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '../../../..');
const cli = 'demian/tools/studio.mjs';
const lib = 'third_party/studio-skills';
const load = path => readFileSync(join(root, path), 'utf8');
const catalog = JSON.parse(load(lib + '/catalog.json'));

function run(args, cwd = root, env = {}) {
    return spawnSync(process.execPath, [join(cwd, cli), ...args], {
        cwd, encoding: 'utf8', env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file', ...env },
    });
}

function ok(...args) {
    const result = run(args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
}

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const copy = file => {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        copyFileSync(join(root, file), join(dir, file));
    };
    copy(cli);
    copy('AGENTS.md');
    cpSync(join(root, lib), join(dir, lib), { recursive: true });
    for (const { id, related } of catalog) {
        const path = '.agents/skills/demian-' + id + '/SKILL.md';
        copy(path);
        for (const skill of related) copy('.agents/skills/' + skill + '/SKILL.md');
        const text = load(path);
        copy(text.match(/^Open `([^`]+)`/m)[1]);
        for (const file of text.match(/tests\/js\/[\w./-]+\.test\.js/g) ?? []) copy('demian/' + file);
    }
    return dir;
}

test('the 20 named repositories are available through local project skills', () => {
    const ids = 'game-studios unity-mcp blender-mcp godogen threejs babylonjs phaser godot trellis-2 terrain3d material-maker blockbench jolt-physics rapier effekseer recast comfyui pixelorama ace-step chatterbox'.split(' ');
    assert.deepEqual(catalog.map(row => row.id), ids);
    assert.match(ok('verify'), /20 Demian studio guides, 126 upstream skills, 49 roles and 342 pinned files/);
    const list = ok('list');
    for (const row of catalog) {
        assert(list.includes(row.id + ' ' + row.mode + ' ' + row.title));
        assert.match(ok('show', row.title), new RegExp('^---\\nname: demian-' + row.id + '\\n'));
    }
});

test('English and Persian routing keeps related skills selective', () => {
    assert.equal(ok('route', 'هليا'), ok('route', 'helia'));
    assert.equal(ok('route', 'داینو‌ران'), ok('route', 'dino-run'));
    assert.equal(ok('route', 'جهان باز'), ok('route', 'open-world'));
    assert.match(ok('route', 'Hannaneh'), /pixelorama[\s\S]*comfyui/);
    assert.match(ok('route', 'Three.js'), /demian-threejs\/SKILL.md runtime/);
    assert.match(ok('route', 'برخورد'), /rapier[\s\S]*jolt-physics/);
    assert.equal(ok('route', 'مسیریابی').split('\n').length, 1);
});

test('reference and role lookup returns inert paths scoped to the requested source', () => {
    assert.equal(ok('role').split('\n').length, 49);
    assert.equal(ok('refs', 'game-studios').split('\n').length, 78);
    assert.equal(ok('refs', 'phaser').split('\n').length, 33);
    assert.equal(ok('refs', 'game-studios', 'qa-plan'), 'qa-plan ' + lib + '/game-studios/skills/qa-plan/SKILL.md');
    assert.equal(ok('role', 'technical-artist'), 'technical-artist ' + lib + '/game-studios/agents/technical-artist.md');
    assert.match(ok('refs', 'pixelorama'), /Orama-Interactive\/Pixelorama\/tree\/[a-f0-9]{40}$/);
    for (const args of [['show', '../AGENTS.md'], ['route', 'unknown'], ['role', '../qa-lead'],
        ['refs', 'phaser', 'qa-plan'], ['fetch', '--help'], ['fetch', 'godot', 'main'], ['verify', '--fix']]) {
        assert.equal(run(args).status, 1, args.join(' '));
    }
});

test('offline verification rejects modified, missing and untracked vendor files', t => {
    const dir = fixture(t);
    const checked = () => run(['verify'], dir);
    assert.equal(checked().status, 0);
    const path = join(dir, lib, 'game-studios/agents/qa-lead.md');
    const original = readFileSync(path);
    writeFileSync(path, 'changed');
    assert.match(checked().stderr, /qa-lead\.md/);
    rmSync(path);
    assert.equal(checked().status, 1);
    writeFileSync(path, original);
    writeFileSync(join(dir, lib, 'game-studios/hook.sh'), 'exit 1');
    assert.equal(checked().status, 1);
});

test('explicit fetch produces only a bare pinned snapshot and cleans up a failed fetch', t => {
    const dir = fixture(t);
    const repo = join(dir, 'source');
    const cache = join(dir, 'cache');
    mkdirSync(cache);
    mkdirSync(repo);
    const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
    git(repo, 'init', '--quiet', '--template=');
    git(repo, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'one');
    const entries = structuredClone(catalog);
    const target = entries[0];
    target.commit = git(repo, 'rev-parse', 'HEAD');
    const fetch = () => {
        writeFileSync(join(dir, lib, 'catalog.json'), JSON.stringify(entries));
        return run(['fetch', target.id], dir, {
            TMPDIR: cache, TEMP: cache, TMP: cache, GIT_CONFIG_COUNT: '1',
            GIT_CONFIG_KEY_0: 'url.' + repo + '.insteadOf',
            GIT_CONFIG_VALUE_0: 'https://github.com/' + target.repository + '.git',
        });
    };
    const result = fetch();
    assert.equal(result.status, 0, result.stderr);
    const snapshot = result.stdout.trim();
    assert.equal(git(snapshot, 'rev-parse', '--is-bare-repository'), 'true');
    assert.equal(git(snapshot, 'rev-parse', 'HEAD'), target.commit);
    target.commit = '1'.repeat(40);
    assert.equal(fetch().status, 1);
    assert.equal(readdirSync(cache).length, 1);
    target.repository = 'other.example/path/to/repo';
    assert.equal(fetch().status, 1);
    assert.equal(readdirSync(cache).length, 1);
});
