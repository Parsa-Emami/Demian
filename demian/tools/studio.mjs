import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const library = 'third_party/studio-skills';
const read = path => readFileSync(join(root, path), 'utf8');
const catalog = JSON.parse(read(library + '/catalog.json'));
const hashes = JSON.parse(read(library + '/files.sha256.json'));
const guide = id => '.agents/skills/demian-' + id + '/SKILL.md';
const source = entry => 'https://github.com/' + entry.repository;
const tasks = [
    ['helia', 'هلیا', 'pixelorama', 'jolt-physics'],
    ['hannaneh', 'حنانه', 'pixelorama', 'comfyui'],
    ['dino-run', 'داینو ران', 'jolt-physics', 'pixelorama'],
    ['open-world', 'جهان باز', 'recast', 'material-maker'],
    ['after-hours', 'بعد از ساعت کاری', 'recast', 'effekseer'],
    ['cafe-rush', 'کافه راش', 'recast', 'pixelorama'],
    ['cafe-critters', 'کافه کریترز', 'pixelorama', 'game-studios'],
    ['coffee-crash', 'کافی کرش', 'effekseer', 'game-studios'],
    ['cafe-drift', 'کافه دریفت', 'rapier', 'effekseer'],
    ['boss-arena', 'باس آرنا', 'effekseer', 'rapier'],
    ['combat', 'مبارزه', 'effekseer', 'rapier'],
    ['collision', 'برخورد', 'rapier', 'jolt-physics'],
    ['navigation', 'مسیریابی', 'recast'],
    ['effects', 'جلوه', 'effekseer'],
    ['sprites', 'اسپرایت', 'pixelorama', 'comfyui'],
    ['textures', 'بافت', 'material-maker'],
    ['props', 'اشیا', 'blockbench', 'blender-mcp'],
    ['landscape', 'زمین', 'terrain3d'],
    ['prop-study', 'مطالعه شیء', 'trellis-2'],
    ['inspector', 'بازرسی', 'threejs'],
    ['prototype', 'نمونه اولیه', 'godogen'],
    ['music', 'موسیقی', 'ace-step'],
    ['voice', 'گفتار', 'chatterbox'],
    ['qa', 'آزمون', 'game-studios'],
    ['release', 'انتشار', 'game-studios'],
    ['performance', 'کارایی', 'game-studios'],
];

function normalize(value) {
    return value.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s._\u200c-]+/g, '');
}

function lookup(value) {
    const key = normalize(value);
    const entry = catalog.find(row => [row.id, row.title, 'demian-' + row.id, row.repository].some(s => normalize(s) === key));
    if (!entry) throw new Error('Unknown studio guide. Run studio.mjs list for IDs and tasks.');
    return entry;
}

function route(value) {
    const row = tasks.find(([en, fa]) => [normalize(en), normalize(fa)].includes(normalize(value)));
    return row ? row.slice(2).map(lookup) : [lookup(value)];
}

function references(id, role = false) {
    const prefix = id + (role ? '/agents/' : '/skills/');
    const suffix = role ? '.md' : '/SKILL.md';
    return Object.keys(hashes).filter(path => path.startsWith(prefix) && path.endsWith(suffix))
        .map(path => [path.slice(prefix.length, -suffix.length), library + '/' + path]);
}

function printReferences(rows, name) {
    const matches = name ? rows.filter(([key]) => key === name) : rows;
    if (!matches.length) throw new Error('No matching upstream reference. Use the local guide or list names first.');
    for (const [key, path] of matches) console.log(key, path);
}

function checkPin(entry) {
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(entry.repository, /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/);
    assert.match(entry.commit, /^[a-f0-9]{40}$/);
}

function fetchSource(entry) {
    checkPin(entry);
    const dir = mkdtempSync(join(tmpdir(), 'demian-' + entry.id + '-'));
    try {
        const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' };
        for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
            'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_QUARANTINE_PATH']) delete env[key];
        const git = (...args) => execFileSync('git', args, {
            cwd: dir, encoding: 'utf8', timeout: 300000,
            env,
        }).trim();
        git('init', '--bare', '--quiet', '--template=');
        git('fetch', '--depth=1', '--no-tags', '--no-recurse-submodules', source(entry) + '.git', entry.commit);
        assert.equal(git('rev-parse', '--verify', 'FETCH_HEAD^{commit}'), entry.commit);
        git('update-ref', 'refs/heads/snapshot', entry.commit);
        git('symbolic-ref', 'HEAD', 'refs/heads/snapshot');
        console.log(dir);
    } catch (error) {
        rmSync(dir, { recursive: true, force: true });
        throw error;
    }
}

function filesUnder(dir) {
    return readdirSync(join(root, library, dir), { withFileTypes: true }).flatMap(item => {
        const path = dir + '/' + item.name;
        if (item.isDirectory()) return filesUnder(path);
        assert(item.isFile(), path);
        return path;
    });
}

export function verifyStudio() {
    const groups = ['crew', 'engine', 'world', 'action', 'assets'];
    assert.equal(catalog.length, 20);
    assert.equal(new Set(catalog.map(row => row.repository.toLowerCase())).size, catalog.length);
    for (const group of groups) assert.equal(catalog.filter(row => row.group === group).length, 4, group);
    const expected = [];
    const folders = readdirSync(join(root, library)).filter(name => !['.gitattributes', 'catalog.json', 'files.sha256.json'].includes(name));
    assert.deepEqual(folders.sort(), catalog.filter(row => row.upstreamRoot !== undefined).map(row => row.id).sort());
    for (const entry of catalog) {
        checkPin(entry);
        const { id, related, mode } = entry;
        assert.equal(lookup(id), entry);
        assert.equal(lookup(entry.repository), entry);
        assert.equal(lookup(entry.title), entry);
        assert(['workflow', 'runtime', 'lab', 'authoring'].includes(mode));
        assert.equal(mode === 'runtime', id === 'threejs');
        assert(entry.license && related.length);
        const path = guide(id);
        const body = read(path).replaceAll('\r\n', '\n');
        assert(body.startsWith('---\nname: demian-' + id + '\ndescription: '), path);
        assert(body.includes(source(entry) + '/tree/' + entry.commit), path);
        for (const skill of related) {
            assert.match(skill, /^[a-z0-9-]+$/);
            assert(body.includes('../' + skill + '/SKILL.md'), path);
            assert(lstatSync(join(root, '.agents/skills', skill, 'SKILL.md')).isFile(), skill);
        }
        const target = body.match(/^Open `(demian\/[a-zA-Z0-9_./-]+)`/m)?.[1];
        assert(target && !target.includes('..') && lstatSync(join(root, target)).isFile(), path);
        const checks = body.match(/`node --test ([^\x60]+)`/)?.[1].split(' ') ?? [];
        assert(checks.length || body.includes('`npm run validate:skills`'), path);
        for (const file of checks) {
            assert.match(file, /^tests\/js\/[a-zA-Z0-9_/-]+\.test\.js$/);
            assert(lstatSync(join(root, 'demian', file)).isFile(), file);
        }
        if (entry.upstreamRoot !== undefined) {
            assert(['.claude/', '.github/', ''].includes(entry.upstreamRoot));
            assert(lstatSync(join(root, library, id)).isDirectory());
            const files = filesUnder(id);
            assert(files.some(p => /^license(\.md)?$/i.test(p.slice(id.length + 1))), id);
            assert(references(id).length > 0, id);
            expected.push(...files);
        }
    }
    assert.deepEqual(expected.sort(), Object.keys(hashes).sort());
    for (const path of expected) {
        assert(/\.md$|\/LICENSE$/.test(path), path);
        const bytes = readFileSync(join(root, library, path));
        assert.equal(createHash('sha256').update(bytes).digest('hex'), hashes[path], path);
    }
    for (const [task, alias, ...ids] of tasks) {
        for (const value of [task, alias]) assert.deepEqual(route(value).map(row => row.id), ids);
    }
    assert(read('AGENTS.md').includes('demian/tools/studio.mjs route'));
    const workflows = catalog.reduce((sum, row) => sum + references(row.id).length, 0);
    const roles = references('game-studios', true).length;
    console.log(`Verified ${catalog.length} Demian studio guides, ${workflows} upstream skills, ${roles} roles and ${expected.length} pinned files.`);
}

function main([command = 'list', ...args]) {
    const key = args.join(' ');
    if (command === 'list' && !args.length) {
        for (const row of catalog) console.log(row.group, row.id, row.mode, row.title);
        console.log('Tasks:', tasks.map(([en, fa]) => en + ' / ' + fa).join(', '));
    } else if (command === 'verify' && !args.length) {
        verifyStudio();
    } else if (command === 'show' && key) {
        console.log(read(guide(lookup(key).id)).trimEnd());
    } else if (command === 'route' && key) {
        for (const row of route(key)) console.log(guide(row.id), row.mode, row.related.join(', '));
    } else if (command === 'refs' && [1, 2].includes(args.length)) {
        const entry = lookup(args[0]);
        const rows = references(entry.id);
        if (!rows.length && !args[1]) console.log(guide(entry.id), source(entry) + '/tree/' + entry.commit);
        else printReferences(rows, args[1]);
    } else if (command === 'role' && args.length <= 1) {
        printReferences(references('game-studios', true), args[0]);
    } else if (command === 'fetch' && args.length === 1) {
        fetchSource(lookup(args[0]));
    } else {
        throw new Error('Use list, route <task>, show <id>, refs <id> [name], role [name], verify or fetch <id>.');
    }
}

if (import.meta.main) {
    try {
        main(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
