import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const levels = ['none', 'patch', 'minor', 'major'];
const shaPattern = /^[0-9a-f]{40}$/;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const releaseInputs = /^(?:demian\/(?:app\/|config\/|database\/migrations\/|ops\/cpanel\/|public\/|resources\/|routes\/|sources\/|tools\/|composer\.(?:json|lock)$|package(?:-lock)?\.json$|vite\.config\.[cm]?js$)|\.github\/workflows\/deploy-demian-pages\.yml$)/;
const retiredCharacterNotes = /\b(?:tah[ei]r(?:[ -]+db)?|sorkhi|mahyar)\b|طاهر|سرخی|مهیار/iu;
const evidence = /^demian\/(?:public\/build\/|tools\/(?:qa\/|(?:check|test|validate|audit)_))/;
const higher = (a, b) => levels[Math.max(levels.indexOf(a), levels.indexOf(b))];

export function versionParts(version) {
    const match = versionPattern.exec(version);
    if (!match) throw new Error('Invalid public semantic version.');
    const parts = match.slice(1).map(Number);
    if (!parts.every(Number.isSafeInteger)) throw new Error('Version number exceeds the safe integer range.');
    return parts;
}

export function bumpVersion(version, level) {
    const parts = versionParts(version);
    if (!levels.includes(level)) throw new Error('Invalid public release bump.');
    if (level === 'none') return version;
    const index = 3 - levels.indexOf(level);
    parts[index]++;
    parts.fill(0, index + 1);
    const next = parts.join('.');
    versionParts(next);
    return next;
}

function readIntent(message, sha, corrections) {
    const lines = message.trim().split('\n');
    const [subject] = lines;
    const conventional = /^([a-z]+)(?:\([^)]+\))?(!)?:\s/.exec(subject);
    let bump = conventional?.[2] || lines.some(line => /^BREAKING[ -]CHANGE:\s+\S/.test(line))
        ? 'major' : conventional?.[1] === 'feat' ? 'minor' : 'patch';
    const intents = lines.filter(line => /^release-intent\s*:/i.test(line));
    if (intents.length > 1 || (intents.length && !/^Release-Intent: (patch|minor|major)$/.test(intents[0]))) {
        throw new Error('Invalid or ambiguous Release-Intent trailer.');
    }
    if (intents.length) {
        const intent = intents[0].slice('Release-Intent: '.length);
        if (levels.indexOf(intent) < levels.indexOf(bump)) {
            // Only an explicitly pinned historical minor correction; never lower the computed bump.
            if (intent !== 'patch' || bump !== 'minor' || corrections[sha] !== message) throw new Error('Release-Intent understates the commit classification.');
        } else bump = intent;
    }
    return bump;
}

function rebaseBoundary(message) {
    const lines = message.trim().split('\n');
    const units = lines.filter(line => /^release-unit\s*:/i.test(line));
    const ends = lines.filter(line => /^release-unit-end\s*:/i.test(line));
    const match = /^Release-Unit: (#\d+)$/.exec(units[0]);
    if (units.length > 1 || ends.length > 1 || (units.length && !match)
        || (ends.length && (!match || ends[0] !== 'Release-Unit-End: yes'))) {
        throw new Error('Invalid rebase release-unit trailers.');
    }
    return match ? { key: match[1], end: Boolean(ends.length) } : null;
}

function category(bump, subject) {
    if (bump === 'major') return 'breakingChanges';
    if (/\b(?:helia|character|sprite|animation)\b/i.test(subject)) return 'characterUpdates';
    if (/^perf(?:\(|:)/.test(subject)) return 'performance';
    if (bump === 'minor') return 'features';
    return 'fixes';
}

function removedCandidateNotes(git, baseline, commit) {
    const pathspec = ':(top)demian/docs/character-standards/acceptance/';
    const current = new Set(git('ls-tree', '-r', '--name-only', commit, '--', pathspec).split('\n'));
    const deleted = git('log', '--first-parent', '--diff-merges=first-parent', '--diff-filter=D',
        '--no-renames', '--format=', '--name-only', `${baseline}..${commit}`, '--', pathspec).split('\n');
    const slugs = new Set(deleted.filter(path => !current.has(path))
        .map(path => /\/([a-z][a-z0-9-]*)\.json$/.exec(path)?.[1]).filter(Boolean));
    const sheets = git('ls-tree', '-r', '--name-only', commit, '--', ':(top)demian/sources/original-sheets/');
    for (const file of sheets.split('\n')) {
        const slug = /\/([a-z][a-z0-9-]*)\.(?:webp|png|jpe?g)$/.exec(file)?.[1];
        if (slug) slugs.add(slug);
    }
    return slugs.size ? new RegExp(`\\b(?:${[...slugs].join('|')})\\b`, 'iu') : null;
}

export function resolvePublicRelease(root, baseline = JSON.parse(readFileSync(new URL('../config/public-release.json', import.meta.url))), sourceCommit) {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const commit = sourceCommit ?? git('rev-parse', 'HEAD').trim();
    const { baselineCommit, baselineVersion, historicalIntentCorrections = {} } = baseline;
    if (!historicalIntentCorrections || Array.isArray(historicalIntentCorrections) || typeof historicalIntentCorrections !== 'object' || Object.entries(historicalIntentCorrections).some(([sha, message]) => !shaPattern.test(sha) || typeof message !== 'string' || !/^feat(?:\([^)]+\))?:\s/.test(message) || !message.endsWith('\n\nRelease-Intent: patch'))) throw new Error('Invalid historical release intent corrections.');
    if (!shaPattern.test(commit) || !shaPattern.test(baselineCommit)) throw new Error('Invalid release commit SHA.');
    versionParts(baselineVersion);
    const history = git('rev-list', '--first-parent', commit).trim().split('\n');
    const anchor = history.indexOf(baselineCommit);
    if (anchor < 0) throw new Error('The public release baseline is missing from first-parent history. Fetch full main history.');
    const removedNotes = removedCandidateNotes(git, baselineCommit, commit);
    const ordered = history.slice(0, anchor).reverse();
    let version = baselineVersion;
    let previous = baselineCommit;
    let pending = null;
    const completed = new Set();
    const changelog = [];
    for (const sha of ordered) {
        const [, ...parents] = git('rev-list', '--parents', '-1', sha).trim().split(' ');
        const message = git('show', '-s', '--format=%B', sha).trim();
        const boundary = rebaseBoundary(message);
        if (boundary && parents.length !== 1) throw new Error('Release-Unit trailers are reserved for linear integrations.');
        if (pending && pending.key !== boundary?.key) throw new Error('A rebased release unit ended without a final trailer.');
        if (boundary && !pending) {
            if (completed.has(boundary.key)) throw new Error('A release unit appears more than once in main history.');
            pending = { key: boundary.key, base: previous, messages: [] };
        }
        pending?.messages.push({sha, message});
        const base = pending?.base ?? previous;
        previous = sha;
        if (pending && !boundary.end) continue;

        const changes = git('diff', '--name-only', '--no-renames', '-z', base, sha).split('\0');
        const messages = pending?.messages ?? [{sha, message}];
        if (pending) {
            completed.add(pending.key);
            pending = null;
        }
        if (parents.length > 1) {
            const merged = git('log', '--format=%H%x1f%B%x00', ...parents.slice(1), '--not', base);
            messages.push(...merged.split('\0').map(body => body.trim()).filter(Boolean).map(body => {
                const separator = body.indexOf('\x1f');
                const sha = body.slice(0, separator);
                if (!shaPattern.test(sha)) throw new Error('Invalid merged release commit.');
                return {sha, message: body.slice(separator + 1).trim()};
            }));
        }
        const entries = messages.map(({sha,message}) => ({ subject: message.split('\n')[0], bump: readIntent(message,sha,historicalIntentCorrections) }));
        if (!changes.some(path => releaseInputs.test(path) && !evidence.test(path))) continue;
        const bump = entries.reduce((result, entry) => higher(result, entry.bump), 'none');
        version = bumpVersion(version, bump);
        const includedPRs = new Set(boundary ? [Number(boundary.key.slice(1))] : []);
        const notes = { features: [], characterUpdates: [], fixes: [], performance: [], breakingChanges: [] };
        for (const { subject, bump: entryBump } of entries) {
            if (removedNotes?.test(subject)) continue;
            const pr = /(?:^Merge pull request #|\(#)(\d+)/.exec(subject);
            if (pr) includedPRs.add(Number(pr[1]));
            if (!/^Merge (?:pull request|branch|remote-tracking branch)\b/.test(subject) && !retiredCharacterNotes.test(subject)) {
                const group = notes[category(entryBump, subject)];
                if (!group.includes(subject)) group.push(subject);
            }
        }
        changelog.push({ version, sourceCommit: sha, bumpType: bump,
            integratedAt: git('show', '-s', '--format=%cI', sha).trim(),
            includedPRs: [...includedPRs].sort((a, b) => a - b), ...notes });
    }
    if (pending) throw new Error('Cannot build an incomplete rebased release unit.');
    const [major, minor, patch] = versionParts(version);
    return { schemaVersion: 1, version, major, minor, patch, sourceCommit: commit,
        baselineCommit, baselineVersion, bumpType: changelog.at(-1)?.sourceCommit === commit
            ? changelog.at(-1).bumpType : 'none', changelog };
}

export function releaseCredit(template, version) {
    versionParts(version);
    const slot = '<bdi data-public-game-version dir="ltr" hidden></bdi>';
    if (!template.includes(slot)) throw new Error('Missing public version slot in release HTML.');
    return template.replace(slot, `<bdi data-public-game-version dir="ltr">v${version}</bdi>`);
}

export function validatePublicRelease(metadata, { html, releaseId, sourceCommit } = {}) {
    const parts = versionParts(metadata?.version);
    versionParts(metadata?.baselineVersion);
    if (metadata.schemaVersion !== 1 || parts.some((value, index) => value !== metadata[['major', 'minor', 'patch'][index]])
        || !levels.includes(metadata.bumpType) || !shaPattern.test(metadata.sourceCommit) || !shaPattern.test(metadata.baselineCommit)
        || !/^[0-9a-f]{16}$/.test(metadata.releaseId) || metadata.releaseStatus !== 'built'
        || (releaseId && releaseId !== metadata.releaseId) || (sourceCommit && sourceCommit !== metadata.sourceCommit)
        || (html && !html.includes(`<bdi data-public-game-version dir="ltr">v${metadata.version}</bdi>`))) {
        throw new Error('Public version metadata does not match the built release.');
    }
    return metadata;
}
