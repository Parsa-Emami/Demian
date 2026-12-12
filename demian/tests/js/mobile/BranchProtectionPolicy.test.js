import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../');
const script = join(root, 'demian/ops/github/main_branch_protection.sh');
const workflowOps = join(root, '.github/workflows/mobile11-ops-ci.yml');
const workflowRelease = join(root, '.github/workflows/pr06-cpanel-release-acceptance.yml');
const workflowPages = join(root, '.github/workflows/deploy-demian-pages.yml');
const workflowLoad = join(root, '.github/workflows/pr09-100-client-security-ci.yml');
const workflowFast = join(root, '.github/workflows/deploy-demian-fast-practice.yml');
const workflowDea = join(root, '.github/workflows/dea68-stabilization.yml');
const required = [
  'release-qa', 'package', 'contract', 'cpanel-runtime', 'build', 'load-100',
  'backend / replay-and-api (sqlite)', 'backend / replay-and-api (mysql)',
];

function run(command, args, env = {}) {
  return spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 15000,
    env: { ...process.env, ...env },
  });
}

const plan = run('bash', [script, 'plan']);
assert.equal(plan.status, 0, plan.stderr);
const policy = JSON.parse(plan.stdout);

function makeFakeGh() {
  const dir = mkdtempSync(join(tmpdir(), 'demian-branch-policy-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const marker = join(dir, 'applied');
  const branchReads = join(dir, 'branch-reads');
  const fixture = join(dir, 'policy.json');
  writeFileSync(fixture, JSON.stringify(policy));
  const gh = join(bin, 'gh');
  writeFileSync(gh, String.raw`#!/usr/bin/env node
const fs = require('node:fs');
const a = process.argv.slice(2);
const marker = process.env.GH_MOCK_APPLIED;
const policy = JSON.parse(fs.readFileSync(process.env.GH_MOCK_POLICY, 'utf8'));
const endpoint = a.find(s => s.startsWith('/repos/')) || '';
if (a[0] === 'auth' && a[1] === 'status') process.exit(0);
if (a[0] !== 'api') process.exit(4);
if (a.includes('-X') && a.includes('PUT')) {
  const i = a.indexOf('--input');
  const proposed = JSON.parse(fs.readFileSync(a[i + 1], 'utf8'));
  if (JSON.stringify(proposed.required_status_checks.contexts) !== JSON.stringify(policy.required_status_checks.contexts)) process.exit(5);
  fs.writeFileSync(marker, 'enabled');
  process.stdout.write('{}');
} else if (endpoint.endsWith('/branches/main')) {
  const file = process.env.GH_MOCK_BRANCH_READS;
  const count = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) + 1 : 1;
  fs.writeFileSync(file, String(count));
  const changedSha = count > 1 && process.env.GH_MOCK_DRIFT === 'sha';
  const protectedNow = fs.existsSync(marker) || process.env.GH_MOCK_BASELINE === '1'
    || (count > 1 && process.env.GH_MOCK_DRIFT === 'protection');
  process.stdout.write(JSON.stringify({protected:protectedNow,commit:{sha:(changedSha?'b':'a').repeat(40)}}));
} else if (endpoint.endsWith('/branches/main/protection')) {
  if (process.env.GH_MOCK_BASELINE === '1') process.exit(9);
  const actual = {
    required_status_checks:policy.required_status_checks,
    enforce_admins:{enabled:true},
    required_pull_request_reviews:policy.required_pull_request_reviews,
    required_conversation_resolution:{enabled:true},
    allow_force_pushes:{enabled:false},
    allow_deletions:{enabled:false}
  };
  if (process.env.GH_MOCK_WEAK === '1') actual.enforce_admins.enabled = false;
  process.stdout.write(JSON.stringify(actual));
} else if (endpoint.includes('/collaborators?')) {
  if (!a.includes('--paginate') || !a.includes('--slurp')) process.exit(7);
  const users = process.env.GH_MOCK_NO_REVIEWER === '1' ? [] : [
    {login:'independent-reviewer',type:'User',permissions:{push:true,maintain:false,admin:false}}
  ];
  const excluded = [
    {login:'parsa-emami',type:'User',permissions:{admin:true}},
    {login:'automated-reviewer[bot]',type:'Bot',permissions:{push:true}}
  ];
  process.stdout.write(JSON.stringify([excluded, users]));
} else if (endpoint.includes('/check-runs?')) {
  const sha='a'.repeat(40);
  if (!endpoint.includes('/commits/'+sha+'/check-runs?') || !endpoint.includes('filter=all')
      || !a.includes('--paginate') || !a.includes('--slurp')) process.exit(8);
  const names = policy.required_status_checks.contexts.filter(n => !(process.env.GH_MOCK_MISSING_CHECK === '1' && n === 'package'));
  const checks = names.map((name,i)=>({
    id:i+100,name,status:'completed',conclusion:'success',head_sha:sha,
    app:{id:15368,slug:'github-actions'},check_suite:{id:i+100}
  }));
  const fixtureMode = process.env.GH_MOCK_CHECK_MODE || '';
  const release = checks.find(r=>r.name==='release-qa');
  if (fixtureMode === 'latest-failure') checks.unshift({...release,id:200,conclusion:'failure'});
  if (fixtureMode === 'latest-pending') checks.unshift({...release,id:200,status:'queued',conclusion:null});
  if (fixtureMode === 'old-failure') checks.push({...release,id:99,conclusion:'failure'});
  if (fixtureMode === 'ambiguous-suite') checks.push({...release,id:200,check_suite:{id:901}});
  if (fixtureMode === 'wrong-sha') release.head_sha='b'.repeat(40);
  if (fixtureMode === 'wrong-app') release.app.id=999;
  if (fixtureMode === 'wrong-slug') release.app.slug='third-party';
  if (fixtureMode === 'no-suite') delete release.check_suite;
  if (fixtureMode === 'duplicate-row') checks.push({...release});
  const count = checks.length + (fixtureMode === 'partial-page' ? 1 : 0);
  process.stdout.write(JSON.stringify([
    {check_runs:checks.slice(0,4),total_count:count},
    {check_runs:checks.slice(4),total_count:count + (fixtureMode === 'moving-total' ? 1 : 0)}
  ]));
} else process.exit(6);
`, { mode: 0o755 });
  return {
    dir, marker,
    env: {
      PATH: bin + ':' + process.env.PATH,
      GH_MOCK_APPLIED: marker,
      GH_MOCK_BRANCH_READS: branchReads,
      GH_MOCK_POLICY: fixture,
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

test('branch protection plan requires eight exact, strict, successful contexts and fresh independent approval', () => {
  assert.deepEqual(policy.required_status_checks.contexts, required);
  assert.equal(policy.required_status_checks.strict, true);
  assert.equal(policy.enforce_admins, true);
  assert.equal(policy.required_pull_request_reviews.required_approving_review_count, 1);
  assert.equal(policy.required_pull_request_reviews.dismiss_stale_reviews, true);
  assert.equal(policy.required_pull_request_reviews.require_last_push_approval, true);
  assert.equal(policy.required_conversation_resolution, true);
  assert.equal(policy.allow_force_pushes, false);
  assert.equal(policy.allow_deletions, false);
});

// Check the explicitly approved inline branch lists, including stacked DEA
// PRs. Still require main and reject exclusions or path/type filters.
function verifyRequiredTriggers(header, file) {
  const match=header.match(/^  pull_request:\s*\n    branches:\s*\[([^\]\n]+)\]\s*$/m);
  assert.ok(match, file);
  const branches=match[1].split(',').map(s=>s.trim().replace(/^(['"])(.*)\1$/,'$2'));
  assert.ok(branches.includes('main'), file);
  assert.ok(branches.every(s=>['main','dea-*'].includes(s)), file);
  assert.equal(new Set(branches).size,branches.length,file);
  assert.match(header,/^  push:\s*\n    branches:\s*\[main\]\s*$/m,file);
  assert.doesNotMatch(header,/^\s*(?:paths(?:-ignore)?|branches-ignore|types):/m,file);
}

test('required trigger policy rejects missing main, exclusions and selective events',()=>{
  const header="on:\n  pull_request:\n    branches: [main, 'dea-*']\n  push:\n    branches: [main]\n";
  verifyRequiredTriggers(header,'fixture');
  for(const candidate of [header.replace("[main, 'dea-*']","['dea-*']"),
    header.replace("'dea-*'","'!main'"),
    header.replace('  push:', '    paths: [src/**]\n  push:'),
    header.replace('  push:', '    types: [opened]\n  push:')]){
    assert.throws(()=>verifyRequiredTriggers(candidate,'negative fixture'));
  }
});

test('required jobs have unconditional PR and main push triggers (no path-filtered deadlocks)', () => {
  for (const file of [workflowOps, workflowRelease, workflowPages, workflowLoad]) {
    const source = readFileSync(file, 'utf8');
    const header = source.slice(0, source.indexOf('permissions:'));
    verifyRequiredTriggers(header,file);
  }
  const ops = readFileSync(workflowOps, 'utf8');
  assert.match(ops, /^\s{2}contract:/m);
  assert.match(ops, /^\s{2}cpanel-runtime:/m);
  assert.match(ops, /BranchProtectionPolicy\.test\.js/);
  assert.match(readFileSync(workflowRelease, 'utf8'), /^\s{2}package:/m);
  assert.match(readFileSync(workflowLoad, 'utf8'), /^\s{2}load-100:/m);
  assert.match(readFileSync(workflowPages, 'utf8'), /^\s{2}release-qa:/m);
});

test('non-required workflows use distinct labels from the required build and contract checks', () => {
  assert.match(readFileSync(workflowFast, 'utf8'), /^  build:\n    name: fast-practice-build$/m);
  assert.match(readFileSync(workflowDea, 'utf8'), /^  contract:\n    name: dea68-stabilization-contract$/m);
});

test('preflight fails closed without a distinct write-capable reviewer', () => {
  const f = makeFakeGh();
  try {
    const r = run('bash', [script, 'preflight'], { ...f.env, GH_MOCK_NO_REVIEWER: '1' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /independent write-capable collaborator/);
  } finally { f.cleanup(); }
});

test('preflight fails closed when a required exact-SHA check is absent', () => {
  const f = makeFakeGh();
  try {
    const r = run('bash', [script, 'preflight'], { ...f.env, GH_MOCK_MISSING_CHECK: '1' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /required GitHub Actions checks/);
  } finally { f.cleanup(); }
});

test('preflight reads later collaborator and check pages and accepts the latest successful retry', () => {
  const f = makeFakeGh();
  try {
    const r = run('bash', [script, 'preflight'], { ...f.env, GH_MOCK_CHECK_MODE: 'old-failure' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /PREFLIGHT PASSED/);
  } finally { f.cleanup(); }
});

test('preflight rejects newer failures or pending reruns, ambiguous suites and incomplete or wrong evidence', () => {
  const f = makeFakeGh();
  try {
    for (const fixture of [
      'latest-failure', 'latest-pending', 'ambiguous-suite', 'wrong-sha', 'wrong-app',
      'wrong-slug', 'no-suite', 'duplicate-row', 'partial-page', 'moving-total',
    ]) {
      const r = run('bash', [script, 'preflight'], { ...f.env, GH_MOCK_CHECK_MODE: fixture });
      assert.notEqual(r.status, 0, fixture);
      assert.match(r.stderr, /required GitHub Actions checks/, fixture);
    }
  } finally { f.cleanup(); }
});

test('apply without explicit owner approval cannot modify protection', () => {
  const f = makeFakeGh();
  try {
    const r = run('bash', [script, 'apply'], f.env);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Approval missing/);
    const verify = run('bash', [script, 'verify'], f.env);
    assert.notEqual(verify.status, 0);
  } finally { f.cleanup(); }
});

test('approved apply writes policy, verifies live state and is idempotent', () => {
  const f = makeFakeGh();
  try {
    const r = run('bash', [script, 'apply'], { ...f.env, DEMIAN_BRANCH_PROTECTION_APPROVED:'APPLY_MAIN_PROTECTION' });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /VERIFIED: main protected/);
    const repeat = run('bash', [script, 'apply'], { ...f.env, DEMIAN_BRANCH_PROTECTION_APPROVED:'APPLY_MAIN_PROTECTION' });
    assert.equal(repeat.status, 0, repeat.stderr);
    const verify = run('bash', [script, 'verify'], f.env);
    assert.equal(verify.status, 0, verify.stderr);
    const rejected = run('bash', [script, 'verify'], { ...f.env, GH_MOCK_WEAK:'1' });
    assert.notEqual(rejected.status, 0);
  } finally { f.cleanup(); }
});

test('preflight gathers exact-SHA evidence with existing baseline protection without applying or verifying classic rules', () => {
  const f = makeFakeGh();
  try {
    const env = { ...f.env, GH_MOCK_BASELINE: '1' };
    const preflight = run('bash', [script, 'preflight'], env);
    assert.equal(preflight.status, 0, preflight.stderr);
    assert.match(preflight.stdout, /PREFLIGHT PASSED/);
    assert.match(preflight.stdout, /does not verify its policy/);
    const missing = run('bash', [script, 'preflight'], { ...env, GH_MOCK_MISSING_CHECK: '1' });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /required GitHub Actions checks/);
    const apply = run('bash', [script, 'apply'], {
      ...env, DEMIAN_BRANCH_PROTECTION_APPROVED: 'APPLY_MAIN_PROTECTION',
    });
    assert.notEqual(apply.status, 0);
    assert.match(apply.stderr, /instead of overwriting/);
    assert.equal(existsSync(f.marker), false);
  } finally { f.cleanup(); }
});

test('preflight and approved apply both reject changed head or protection state before accepting evidence', () => {
  for (const mode of ['preflight', 'apply']) {
    for (const drift of ['sha', 'protection']) {
      const f = makeFakeGh();
      try {
        const res = run('bash', [script, mode], {
          ...f.env, GH_MOCK_DRIFT: drift,
          DEMIAN_BRANCH_PROTECTION_APPROVED: 'APPLY_MAIN_PROTECTION',
        });
        assert.notEqual(res.status, 0, mode + '/' + drift);
        assert.match(res.stderr, /main (?:moved|protection changed) during preflight/);
        assert.doesNotMatch(res.stdout, /PREFLIGHT PASSED/);
        assert.equal(existsSync(f.marker), false);
      } finally { f.cleanup(); }
    }
  }
});
