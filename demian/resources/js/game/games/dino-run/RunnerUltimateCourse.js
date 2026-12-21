import { buildChain, chainInput, chains } from './RunnerUltimateChains.js';
import catalog from '../../../../game/runner-rules.json' with { type: 'json' };
import { ULTIMATE_RULES as rules, ultimateDistance, ultimatePressure } from './RunnerUltimateRules.js';
import { advanceRunnerBody, newRunnerBody, sweptOverlap, ultimateBodyBounds } from './RunnerUltimatePhysics.js';

const GROUND = Object.freeze({ id: 'ground', y: 0, previousY: 0 });
const EMPTY_INPUT = Object.freeze({});
const SWEEP_OFFSETS = [0, -4, 4, -8, 8];
const TIMING_MARGIN = [-2, -1, 0, 1, 2];
const groundProps = catalog.obstacleCatalog.filter(o => !o.y);
const highProps = catalog.obstacleCatalog.filter(o => o.y);
const opening = ['crate', 'overhead', 'pit'];
const moving = [...opening, 'cart', 'swing', 'lift', 'drop', 'pair'];
const rush = [...moving, 'charge', 'pounce', 'canopy', 'convoy'];
const peak = [...rush, 'triple', 'double-gap', 'hurdles', 'tunnel'];
const finale = ['convoy', 'tunnel', 'triple', 'hurdles', 'canopy', 'double-gap', 'pair', 'pounce', 'charge', 'swing', 'lift', 'drop'];
const timing = [...rush, 'passage', 'release', 'underpass', 'volley'];
const combos = [...peak, 'underpass', 'release', 'spring', 'plunge', 'hop', 'vault'];
const linked = [...finale, ...Object.keys(chains)];
const storm = ['tunnel', 'hurdles', 'double-gap', 'pounce', 'charge', 'triple', 'spring', 'plunge',
    'release', 'underpass', 'squeeze', 'weave', 'slalom', 'vault', 'hop', 'rhythm', 'skyline', 'airlock', 'switchback', 'cascade', 'volley'];
const surge = ['double-gap', 'tunnel', 'hurdles', 'spring', 'plunge', 'squeeze', 'weave', 'slalom',
    'switchback', 'skyline', 'airlock', 'hop', 'rhythm', 'volley', 'cascade', 'vault'];
const climax = ['double-gap', 'weave', 'slalom', 'switchback', 'skyline', 'airlock', 'hop', 'rhythm', 'volley', 'cascade', 'vault'];
const patterns = [opening, [...moving, 'passage', 'underpass'], timing, combos, linked, storm, surge, climax,
    [...climax, 'skyline', 'cascade', 'volley'], [...climax, 'cascade', 'volley', 'skyline', 'volley', 'cascade']];
const pick = (items, random) => items[Math.floor(random() * items.length)];
const isLow = kind => ['overhead', 'swing', 'canopy', 'tunnel', 'pounce'].includes(kind);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const triangle = (tick, period) => 1 - Math.abs(2 * ((((tick % period) + period) % period) / period) - 1);

export function platformHeight(platform, tick) {
    return platform.y + platform.travel * triangle(tick - platform.anchor, 64);
}

export function runnerSurfaces(encounters, distance, tick) {
    const surfaces = [];
    let floor = true;
    for (const { gap, platform } of encounters) {
        if (gap && distance >= gap.x && distance < gap.x + gap.w) floor = false;
        if (platform && distance >= platform.x && distance < platform.x + platform.w) {
            surfaces.push({ id: platform.anchor, y: platformHeight(platform, tick), previousY: platformHeight(platform, tick - 1) });
        }
    }
    if (floor) surfaces.push(GROUND);
    return surfaces;
}

export function hazardPose(hazard, tick) {
    const relative = tick - hazard.anchor;
    let { x, y } = hazard;
    if (hazard.appearance === 'cart') x += 26 - clamp(relative + 26, 0, 54);
    if (hazard.appearance === 'swing') y += 8 * triangle(relative, 38);
    if (hazard.appearance === 'drop') y += Math.max(0, 68 - clamp(relative + 42, 0, 42) * 2);
    return { x, y, w: hazard.w, h: hazard.h };
}

export function hazardBounds(hazard, tick) {
    const pose = hazardPose(hazard, tick);
    return { x: pose.x + 3, y: pose.y + 2, w: pose.w - 6, h: pose.h - 4 };
}

function createEncounter(anchor, kind, random, level) {
    const x = ultimateDistance(anchor);
    const encounter = { anchor, x, kind, hazards: [], pickups: [], gap: null, platform: null };
    if (chains[kind]) return buildChain(encounter, chains[kind], ultimateDistance);
    const duck = isLow(kind);
    const response = duck ? 'duck' : 'jump';
    const place = (offset, appearance, w, h, y = 0, attacker) => {
        const at = anchor + offset;
        encounter.hazards.push({ appearance, anchor: at, x: ultimateDistance(at), w, h, y, response, attacker });
    };
    const prop = (offset, item) => place(offset, item.appearance, item.w, item.h, item.y);
    const arc = kind === 'double-gap';
    if (kind === 'pit' || kind === 'lift' || arc) {
        const span = arc ? 54 : 16 + level + Math.floor(random() * 4);
        const w = ultimateDistance(anchor + span) - x;
        encounter.gap = { x, w, double: arc };
        if (kind === 'lift') encounter.platform = { x: x + 24, w: w - 48, y: 32, travel: 24, anchor };
    } else if (kind === 'charge' || kind === 'pounce') {
        place(0, kind, 40, rules.bodyHeight, duck ? 44 : 0, pick(rules.attackers, random));
    } else if (duck) {
        if (kind === 'swing') place(0, 'swing', 54, 24, 41);
        else prop(0, level === 1 ? highProps[0] : pick(highProps, random));
        if (kind === 'canopy' || kind === 'tunnel') place(12, 'swing', 56, 24, 40);
        if (kind === 'tunnel') prop(24, pick(highProps, random));
    } else {
        if (kind === 'cart' || kind === 'convoy') place(0, 'cart', 46, 39);
        else if (kind === 'drop' || kind === 'hurdles') place(0, 'drop', 38, 42);
        else prop(0, level === 1 ? groundProps[0] : pick(groundProps, random));
        if (kind === 'pair' || kind === 'convoy') prop(13, pick(groundProps, random));
        if (kind === 'triple' || kind === 'hurdles') {
            prop(9, pick(groundProps, random));
            place(18, kind === 'triple' ? 'traffic-cone' : 'cart', 34, 36);
        }
    }
    const golden = random() < .16;
    const heights = arc ? [76, 110, 154, 183, 162, 104] : duck ? [15, 15, 15] : [96, 114, 96];
    const step = arc ? 9 : encounter.hazards.length > 1 ? 6 : 3;
    for (const [i, y] of heights.entries()) {
        encounter.pickups.push({ x: ultimateDistance(anchor + i * step) + 10, y, w: 12, h: 16,
            value: golden && i === Math.floor(heights.length / 2) ? 50 : 25, collected: false });
    }
    return encounter;
}

export function lessonEncounter(action) {
    const kind = action === 'duck' ? 'overhead' : 'crate';
    return { ...createEncounter(64, kind, () => .5, 1), pickups: [] };
}

export function encounterInput(encounter, tick, offset = 0) {
    const time = tick - encounter.anchor - offset;
    if (chains[encounter.kind]) return chainInput(chains[encounter.kind], time);
    if (isLow(encounter.kind)) return time >= -12 && time <= 18 + encounter.hazards.at(-1).anchor - encounter.anchor
        ? { duck: true } : EMPTY_INPUT;
    if (encounter.kind === 'double-gap') {
        if (time < -6 || time > 59) return EMPTY_INPUT;
        return { jump: time === -6 || time === 18, jumpHeld: time !== 17 };
    }
    if (time < -14 || time > 30) return EMPTY_INPUT;
    return { jump: time === -14, jumpHeld: true };
}

export function hitsRunner(player, next, hazard, tick) {
    if (hazard.appearance === 'stride') {
        return next.x + next.w > hazard.x + 3 && player.x < hazard.x + hazard.w - 3
            && (next.y > 3 || next.h < rules.bodyHeight - 4);
    }
    return sweptOverlap(player, next, hazardBounds(hazard, tick - 1), hazardBounds(hazard, tick));
}

export function canTraverse(encounter, offset = 0) {
    const body = newRunnerBody();
    const course = [encounter];
    const handoff = nextEncounterTick(encounter.anchor, () => 0, encounter.kind) - 18;
    for (let tick = encounter.anchor - 18; tick < handoff; tick++) {
        const distance = ultimateDistance(tick);
        const previousDistance = ultimateDistance(tick - 1);
        const previousY = body.y;
        advanceRunnerBody(body, runnerSurfaces(course, distance, tick), encounterInput(encounter, tick, offset));
        if (body.y < rules.fallLimit) return false;
        const player = ultimateBodyBounds(previousDistance, previousY, body.duck);
        const next = ultimateBodyBounds(distance, body.y, body.duck);
        if (encounter.hazards.some(hazard => hitsRunner(player, next, hazard, tick))) return false;
    }
    const tail = ultimateDistance(handoff - 1) - rules.bodyWidth / 2;
    return body.surface === 'ground' && encounter.hazards.every(h => hazardPose(h, handoff - 1).x + h.w <= tail);
}

export function nextRunnerEncounter(anchor, random, previousKind) {
    const { level } = ultimatePressure(anchor);
    const choices = patterns[level - 1];
    let index = Math.floor(random() * choices.length);
    if (choices[index] === previousKind) index = (index + 1) % choices.length;
    const candidate = createEncounter(anchor, choices[index], random, level);
    for (const offset of SWEEP_OFFSETS) {
        if (offset < -2 && chains[candidate.kind]) continue;
        if (TIMING_MARGIN.every(delta => canTraverse(candidate, offset + delta))) return { ...candidate, witnessOffset: offset };
    }
    const fallback = createEncounter(anchor, 'overhead', random, 1);
    if (TIMING_MARGIN.every(offset => canTraverse(fallback, offset))) return { ...fallback, witnessOffset: 0 };
    throw new Error('Runner course fallback must be traversable.');
}

export function nextEncounterTick(anchor, random, kind, sequence = 0) {
    const { interval, spread } = ultimatePressure(anchor);
    const recovery = chains[kind]?.recovery ?? (kind === 'double-gap' ? 89 : kind === 'tunnel' ? 68 : isLow(kind) ? 48 : 54);
    const rest = sequence && sequence % 9 === 0 ? 14 : 0;
    return anchor + Math.max(recovery, Math.round(interval + random() * spread)) + rest;
}
