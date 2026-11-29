import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';

const file = process.argv[2];
if (process.argv.length !== 3 || !file || statSync(file).size > 2_000_000) {
    throw new Error('Provide one private, pseudonymous, preregistered comparison JSON (max 2 MB).');
}
const source = readFileSync(file);
const { releaseSha, comparisonId, arms, margin, pairs } = JSON.parse(source);
const slug = value => typeof value === 'string' && /^[a-z0-9-]{1,60}$/.test(value);
const armValid = arm => arm && slug(arm.game) && slug(arm.rules) && slug(arm.character)
    && slug(arm.challenge) && ['touch', 'keyboard', 'gamepad'].includes(arm.input)
    && Number.isSafeInteger(arm.benchmark) && arm.benchmark > 0;
if (!/^[a-f0-9]{40}$/.test(releaseSha ?? '') || !slug(comparisonId)
    || !Array.isArray(arms) || arms.length !== 2 || !arms.every(armValid)
    || JSON.stringify(arms[0]) === JSON.stringify(arms[1])
    || !Number.isFinite(margin) || margin <= 0 || margin >= 1 || !Array.isArray(pairs)) {
    throw new Error('Comparison metadata is incomplete.');
}

const ids = new Set();
const orders = { AB: 0, BA: 0 };
const scores = [[], []];
const validOutcome = row => row && typeof row.finished === 'boolean'
    && (row.finished ? Number.isSafeInteger(row.score) && row.score >= 0 && row.serverVerified === true
        : row.score === null && row.serverVerified === false);
for (const pair of pairs) {
    if (!/^[a-f0-9]{32}$/.test(pair?.participant ?? '') || ids.has(pair.participant)
        || !Object.hasOwn(orders, pair.order) || !validOutcome(pair.a) || !validOutcome(pair.b)) {
        throw new Error('A pair is duplicated, malformed, or lacks server verification for a finished round.');
    }
    ids.add(pair.participant);
    orders[pair.order]++;
    if (pair.a.finished) scores[0].push(pair.a.score);
    if (pair.b.finished) scores[1].push(pair.b.score);
}

const complete = pairs.filter(pair => pair.a.finished && pair.b.finished);
const differences = complete.map(pair => pair.a.score / arms[0].benchmark - pair.b.score / arms[1].benchmark);
const mean = differences.length ? differences.reduce((sum, value) => sum + value, 0) / differences.length : null;
const sampleVariance = differences.length > 1
    ? differences.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (differences.length - 1) : null;
const radius = sampleVariance === null ? null : 2.1 * Math.sqrt(sampleVariance / differences.length);
const interval = radius === null ? null : [mean - radius, mean + radius];

function summarize(values, i) {
    const sorted = [...values].sort((a, b) => a - b);
    const percentile = proportion => sorted[Math.ceil(proportion * sorted.length) - 1] ?? null;
    return { ...arms[i], verifiedFinishes: sorted.length,
        finishRate: pairs.length ? sorted.length / pairs.length : null,
        p10: percentile(.1), p50: percentile(.5), p90: percentile(.9) };
}

const sufficient = complete.length >= 20 && orders.AB >= 10 && orders.BA >= 10
    && complete.filter(pair => pair.order === 'AB').length >= 10
    && complete.filter(pair => pair.order === 'BA').length >= 10;
const within = sufficient && interval[0] >= -margin && interval[1] <= margin;
console.log(JSON.stringify({ schema: 1, releaseSha, comparisonId,
    inputSha256: createHash('sha256').update(source).digest('hex'),
    participants: pairs.length, completePairs: complete.length, orders, arms: scores.map(summarize),
    margin, meanPairedBenchmarkDifference: mean, approximate95PercentInterval: interval,
    status: !sufficient ? 'insufficient-paired-evidence' : within ? 'within-margin-review-required' : 'difference-or-uncertainty-review-required',
    productionAuthorized: false }, null, 2));
