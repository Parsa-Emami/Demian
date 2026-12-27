import { classicSubjectEnabled } from '../characters/ClassicSubject.js';
import { HELIA_PRESENTATION, starlightAsset, starlightFiles, useStarlight } from '../characters/HeliaStarlight.js';
import { characterManifestEntry, HELIA_RIG_PREVIEW } from '../characters/manifests/CharacterManifestRegistry.js';
import { COMBAT_RULES_VERSION, COMBAT_TICK_RATE, INPUT, LEGACY_COMBAT_RULES_VERSION, PLAYER } from './CombatRules.js';
import {
    COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_DIRECTIONS, COMBAT_REFERENCE_PROFILES, combatReferenceFiles, directionalJumpFiles,
} from './CombatReferenceAssets.js';
import { ATTACK_CLIPS, REFERENCE_CLIPS, REFERENCE_TRANSITIONS, frameDurations } from './CombatReferenceContract.js';
import { combatSkillFrameTiming, combatSkillRules } from './CombatSkillRegistry.js';
import CombatAirMotion from './CombatAirMotion.js';
import { prepareDirectionalJump, prepareDirectionalJumpLayout } from './CombatDirectionalJump.js';
import { bindClassicCombatArt } from './ClassicCombatRenderer.js';
export { drawClassicCombatFrame } from './ClassicCombatRenderer.js';

const transitions = new Map(REFERENCE_TRANSITIONS.filter(rule => rule.via).map(rule => [rule.from + '/' + rule.to, rule.via]));
const eventsToReaction = {
    'guard-break': 'guard-break', 'perfect-parry': 'perfect-parry', parry: 'parry', block: 'block-reaction',
};
const moves = new Set(['combat-walk', 'combat-run']);
const tickCount = clip => clip.phaseTicks.reduce((sum, duration) => sum + duration, 0);
const validHash = value => /^[a-f0-9]{64}$/.test(value);
const advanced = combatSkillRules(COMBAT_RULES_VERSION);
const skillTimings = Object.freeze(Object.fromEntries(Object.values(advanced.moves).filter(move => move.animation)
    .map(move => [move.id, combatSkillFrameTiming(move, advanced.charge)])));
const frameBox = (rect, width, height, canvas) => Array.isArray(rect) && rect.length === 6
    && rect.every(Number.isInteger) && rect[0] >= 0 && rect[1] >= 0 && rect[2] > 0 && rect[3] > 0
    && rect[0] + rect[2] <= width && rect[1] + rect[3] <= height && rect[4] >= 0 && rect[5] >= 0
    && rect[4] + rect[2] <= canvas[0] && rect[5] + rect[3] <= canvas[1];

async function loadJson(path, signal) {
    const response = await fetch(new URL(path, document.baseURI), { signal });
    if (!response.ok) throw new Error('Combat reference asset is unavailable');
    return response.json();
}

async function loadImage(path, signal) {
    const response = await fetch(new URL(path, document.baseURI), { signal });
    if (!response.ok) throw new Error('Combat reference image is unavailable');
    const url = URL.createObjectURL(await response.blob());
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function prepareCombatLayout(character, profile, manifest, atlas) {
    const assetVersion = 'v16c-1';
    if (manifest.characterId !== character || manifest.standardVersion !== 'DCS-V16-C'
        || manifest.assetVersion !== assetVersion || manifest.rulesVersion !== LEGACY_COMBAT_RULES_VERSION
        || manifest.tickRate !== COMBAT_TICK_RATE || atlas.assetVersion !== assetVersion || atlas.characterId !== character
        || atlas.profile !== profile || !validHash(manifest.profiles?.[profile])
        || atlas.sourceHash !== manifest.sourceHash || !validHash(manifest.sourceHash)) {
        throw new Error('Combat reference revisions do not match');
    }
    const { canvas, pivot, bodyHeight } = atlas;
    if (!Array.isArray(canvas) || canvas.length !== 2 || !canvas.every(value => Number.isInteger(value) && value > 0)
        || !Array.isArray(pivot) || pivot.length !== 2 || !pivot.every((value, i) => Number.isInteger(value) && value > 0 && value < canvas[i])
        || !Number.isInteger(bodyHeight) || bodyHeight <= 0 || bodyHeight > pivot[1]) {
        throw new Error('Invalid combat reference coordinates');
    }
    const clips = {};
    for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
        const page = atlas.pages?.[direction];
        const { width, height } = page ?? {};
        if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || !validHash(page.sha256)) {
            throw new Error('Invalid combat reference texture');
        }
        clips[direction] = {};
        for (const [id, contract] of Object.entries(REFERENCE_CLIPS)) {
            const timing = manifest.clips?.[direction]?.[id];
            const frames = atlas.frames?.[direction]?.[id];
            const durations = frameDurations(contract);
            if (timing?.animationId !== id || timing.direction !== direction || timing.characterId !== character
                || timing.gameplay !== contract.gameplay || timing.loop !== contract.loop
                || timing.frameCount !== durations.length || !validHash(timing.contentHash)
                || !Array.isArray(timing.frameDurations) || timing.frameDurations.length !== durations.length
                || !durations.every((value, index) => value === timing.frameDurations[index])
                || !Array.isArray(frames) || frames.length !== durations.length
                || !frames.every(rect => frameBox(rect, width, height, canvas))) {
                throw new Error('Invalid combat reference clip: ' + id + '/' + direction);
            }
            clips[direction][id] = { frames, durations, ticks: tickCount(contract), loop: contract.loop };
        }
    }
    return { character, profile, pivot, bodyHeight, clips, sourceHash: manifest.sourceHash };
}

export function prepareCombatReference(character, profile, manifest, atlas, images) {
    const layout = prepareCombatLayout(character, profile, manifest, atlas);
    for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
        const page = atlas.pages[direction];
        const image = images?.[direction];
        if (image?.naturalWidth !== page.width || image.naturalHeight !== page.height) {
            throw new Error('Invalid combat reference texture');
        }
    }
    return { ...layout, images };
}

const contourByRect = new WeakMap();
export const combatContour = rect => contourByRect.get(rect);

export function bindCombatIntervals(pack, atlas) {
    if (atlas.revision !== HELIA_PRESENTATION) throw Error('Invalid Helia combat edition');
    for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
        const { width, height } = atlas.pages[direction];
        for (const [id, clip] of Object.entries(pack.clips[direction])) {
            const poses = atlas.midpoints?.[direction]?.[id];
            if (!Array.isArray(poses) || poses.length !== clip.frames.length
                || !poses.every((rect, i) => clip.durations[i] > 1 && (clip.loop || i + 1 < poses.length)
                    ? frameBox(rect, width, height, atlas.canvas) : rect === null)) {
                throw Error('Invalid Helia combat interval ' + id);
            }
            clip.midpoints = poses;
            const group = id === 'vertical' || id === 'backward' || id === 'forward' ? 'jump' : 'combat';
            const scale = atlas.canvas[0] / 160;
            clip.frames.forEach((rect, i) => {
                const key = id + '_' + i;
                contourByRect.set(rect, { group, direction, key, scale });
                if (poses[i]) contourByRect.set(poses[i], { group, direction, key: key + '~', scale });
            });
        }
    }
    pack.presentationRevision = atlas.revision;
    return pack;
}

async function loadFighterArt(group, profile, signal, layoutOnly = false) {
    const paths = starlightFiles(group, profile);
    const [manifest, atlas, right, left] = await Promise.all((layoutOnly ? paths.slice(0, 2) : paths)
        .map(path => starlightAsset(path, signal)));
    if (manifest.revision !== HELIA_PRESENTATION) throw Error('Incompatible Helia manifest');
    return layoutOnly ? [manifest, atlas] : [manifest, atlas, { right, left }];
}

async function loadStarlightFighter(profiles, signal) {
    for (const profile of profiles) {
        try {
            const [core, air] = await Promise.all(['combat', 'jump'].map(group => loadFighterArt(group, profile, signal)));
            const fighter = bindCombatIntervals(prepareCombatReference('helia', profile, ...core), core[1]);
            fighter.directionalJump = bindCombatIntervals(prepareDirectionalJump(fighter, ...air), air[1]);
            return fighter;
        } catch {
            if (signal?.aborted) return null;
        }
    }
    return null;
}

function combatProfiles(desiredProfile) {
    const connection = globalThis.navigator?.connection;
    const useLite = globalThis.navigator?.onLine === false || connection?.saveData
        || ['2g', 'slow-2g'].includes(connection?.effectiveType);
    return !useLite && desiredProfile !== 'lite' && COMBAT_REFERENCE_PROFILES.includes(desiredProfile)
        ? [desiredProfile, 'lite'] : ['lite'];
}

export async function loadClassicCombatReference(character, desiredProfile, signal, contours) {
    const shared = Promise.resolve(contours).catch(() => null);
    if (signal?.aborted) return null;
    if (contours && classicSubjectEnabled(character)) {
        const [profile] = combatProfiles(desiredProfile);
        try {
            const [art, core, air] = await Promise.all([shared,
                loadFighterArt('combat', profile, signal, true), loadFighterArt('jump', profile, signal, true)]);
            if (signal?.aborted) return null;
            if ((art?.slug ?? 'helia') !== character) throw Error('Mismatched fighter artwork');
            const pack = bindCombatIntervals(prepareCombatLayout('helia', profile, ...core), core[1]);
            pack.directionalJump = bindCombatIntervals(prepareDirectionalJumpLayout(pack, ...air), air[1]);
            pack.motionReference = pack.character;
            pack.character = character;
            return bindClassicCombatArt(pack, art, combatContour);
        } catch {
            if (signal?.aborted) return null;
        }
    }
    return loadCombatReference(character, desiredProfile, signal);
}

export async function loadCombatReference(character, desiredProfile, signal) {
    const revision = character === 'helia' && characterManifestEntry(character).artRevision;
    if (!COMBAT_REFERENCE_CHARACTERS.includes(character)) return null;
    const profiles = combatProfiles(desiredProfile);
    if (useStarlight(revision)) return loadStarlightFighter(profiles, signal);
    if (character === 'helia' && revision !== HELIA_RIG_PREVIEW) return null;
    try {
        const manifest = await loadJson(combatReferenceFiles(character, 'lite').manifest, signal);
        for (const profile of profiles) {
            const files = combatReferenceFiles(character, profile);
            try {
                const atlas = await loadJson(files.atlas, signal);
                const images = await Promise.all(COMBAT_REFERENCE_DIRECTIONS.map(direction => loadImage(files.pages[direction], signal)));
                const pack = prepareCombatReference(character, profile, manifest, atlas,
                    Object.fromEntries(COMBAT_REFERENCE_DIRECTIONS.map((direction, index) => [direction, images[index]])));
                try {
                    const jump = directionalJumpFiles(character, profile);
                    const [jumpManifest, jumpAtlas, ...jumpImages] = await Promise.all([
                        loadJson(jump.manifest, signal), loadJson(jump.atlas, signal),
                        ...COMBAT_REFERENCE_DIRECTIONS.map(direction => loadImage(jump.pages[direction], signal)),
                    ]);
                    pack.directionalJump = prepareDirectionalJump(pack, jumpManifest, jumpAtlas,
                        Object.fromEntries(COMBAT_REFERENCE_DIRECTIONS.map((direction, index) => [direction, jumpImages[index]])));
                } catch {
                    if (signal?.aborted) return null;
                }
                return pack;
            } catch {
                if (signal?.aborted) return null;
            }
        }
    } catch {}
    return null;
}

function readReaction(events) {
    const reaction = events.find(event => Object.hasOwn(eventsToReaction, event.type));
    if (reaction) return { id: eventsToReaction[reaction.type], tick: reaction.tick };
    const hit = events.find(event => event.type === 'player-hit');
    return hit ? { id: hit.damage >= 20 ? 'heavy-hit-reaction' : 'hit-reaction', tick: hit.tick } : null;
}

function playerMotion(model, reaction, command) {
    const { player, status, tick, difficulty } = model;
    if (status === 'win') return { id: 'victory' };
    if (status === 'loss') return { id: 'defeat' };
    if (player.attack) {
        const { move, startedAt } = player.attack;
        return { id: move.animation?.clip ?? ATTACK_CLIPS[move.id], started: startedAt,
            timing: move.animation ? skillTimings[move.id] : null };
    }
    if (tick < player.dodgeUntil) return { id: 'dodge-roll', started: player.dodgeUntil - PLAYER.dodgeTicks };
    if (reaction && (player.y === 0 || tick < player.hurtUntil)
        && tick >= reaction.tick && tick - reaction.tick < tickCount(REFERENCE_CLIPS[reaction.id])) {
        return { id: reaction.id, started: reaction.tick };
    }
    if (tick < player.hurtUntil) return { id: 'hit-reaction', started: player.hurtUntil - PLAYER.hurtTicks };
    if (player.y > 0) return { id: 'jump' };
    if (tick < player.landingUntil) return { id: 'landing', started: player.landingUntil - PLAYER.landTicks };
    if (player.charge) {
        const { minimumTicks, previewFrames } = model.rules.charge;
        const held = tick - player.charge.startedAt;
        return { id: 'charged', frame: Math.min(previewFrames - 1, Math.floor(held * previewFrames / minimumTicks)) };
    }
    if (player.guard) {
        return tick - player.parryAt < difficulty.parryTicks
            ? { id: 'parry', started: player.parryAt } : { id: 'guard-idle' };
    }
    if (command & (INPUT.left | INPUT.right)) {
        if (player.speed >= PLAYER.speed) return { id: 'combat-run' };
        if (player.speed > 0) return { id: 'combat-walk' };
    }
    return { id: 'combat-idle' };
}

function combatInterval(clip, elapsed) {
    let remaining = clip.loop ? elapsed % clip.ticks : Math.min(elapsed, clip.ticks - 1);
    for (let frame = 0; frame < clip.durations.length; frame++) {
        const duration = clip.durations[frame];
        if (remaining < duration) return { frame, middle: remaining * 2 >= duration };
        remaining -= duration;
    }
    return { frame: clip.durations.length - 1, middle: false };
}

export function combatReferenceFrame(clip, elapsed) {
    return combatInterval(clip, elapsed).frame;
}

export function combatExposure(clip, timing, elapsed, lockedFrame = null) {
    if (lockedFrame != null) return { frame: lockedFrame, rect: clip.frames[lockedFrame] };
    const interval = combatInterval(timing, elapsed);
    const frame = interval.frame + (timing.offset ?? 0);
    const next = timing.loop || interval.frame + 1 < timing.durations.length;
    const rect = next && interval.middle ? clip.midpoints?.[frame] : null;
    return { frame, rect: rect ?? clip.frames[frame] };
}

export default class CombatReferenceAnimation {
    constructor(pack) {
        this.pack = pack;
        this.airMotion = new CombatAirMotion();
        this.reset();
    }

    reset() {
        this.id = 'idle';
        this.started = 0;
        this.reaction = null;
        this.bridge = null;
        this.direction = 'right';
        this.elapsed = 0;
        this.frame = null;
        this.timing = null;
        this.airMotion.reset();
        this.air = null;
    }

    changeMotion(id, direction, tick) {
        const moving = moves.has(this.id) && moves.has(id);
        const active = this.bridge && tick < this.started ? this.bridge : null;
        const launch = active?.id === 'start-walk' || active?.id === 'start-run';
        const source = launch && moving ? 'combat-idle' : this.id;
        const stride = moving && !active ? tickCount(REFERENCE_CLIPS[this.id]) : 0;
        const phase = stride ? (tick - this.started) % stride / stride : 0;
        const justArrived = moving && tick === this.started;
        const via = !justArrived && !phase && direction === this.direction ? transitions.get(source + '/' + id) : null;
        this.bridge = null;
        this.started = tick - Math.round(phase * tickCount(REFERENCE_CLIPS[id]));
        if (via) {
            const duration = tickCount(REFERENCE_CLIPS[via]);
            let elapsed = 0;
            if (active && (launch || active.id === 'settle' || moving)) {
                const progress = (tick - active.tick) / tickCount(REFERENCE_CLIPS[active.id]);
                elapsed = Math.round(duration * (launch && moving ? progress : 1 - progress));
            }
            if (elapsed < duration) {
                this.bridge = { id: via, tick: tick - elapsed };
                this.started = this.bridge.tick + duration;
            }
        }
        this.id = id;
    }

    sync(model, events, command) {
        const { player, tick } = model;
        this.air = this.airMotion.sync(model, events, command);
        const reaction = readReaction(events);
        if (reaction) this.reaction = reaction;
        const { id, started, frame = null, timing = null } = playerMotion(model, this.reaction, command);
        const facing = id === 'jump' && this.air ? this.air.facing : (player.attack?.direction ?? player.facing);
        const direction = facing > 0 ? 'right' : 'left';
        if (id !== this.id) this.changeMotion(id, direction, tick);
        if (started !== undefined) this.started = started;
        this.direction = direction;
        this.elapsed = Math.max(0, tick - this.started);
        this.frame = frame;
        this.timing = timing;
        if (this.bridge && tick >= this.started) this.bridge = null;
        this.bridgeElapsed = this.bridge ? tick - this.bridge.tick : 0;
    }

    sample(outroProgress = 0) {
        const id = this.bridge?.id ?? this.id;
        if (id === 'jump' && this.air && this.pack.directionalJump) {
            const { variant, phase, age } = this.air;
            const clip = this.pack.directionalJump.clips[this.direction][variant];
            const { frame, rect } = combatExposure(clip, clip, age);
            return { id, variant, phase, frame, direction: this.direction,
                image: this.pack.directionalJump.images[this.direction], rect,
                pivot: this.pack.pivot, bodyHeight: this.pack.bodyHeight };
        }
        const clip = this.pack.clips[this.direction][id];
        const timing = this.timing ?? clip;
        const outcome = id === 'victory' || id === 'defeat';
        const elapsed = outcome ? Math.max(this.elapsed, Math.floor(outroProgress * (clip.ticks - 1)))
            : id === 'jump' && this.air ? this.air.age : this.bridge ? this.bridgeElapsed : this.elapsed;
        const { frame, rect } = combatExposure(clip, timing, elapsed, this.frame);
        return {
            id, frame, direction: this.direction, image: this.pack.images[this.direction],
            ...(id === 'jump' && this.air ? { variant: this.air.variant, phase: this.air.phase } : {}),
            rect, pivot: this.pack.pivot, bodyHeight: this.pack.bodyHeight,
        };
    }
}
