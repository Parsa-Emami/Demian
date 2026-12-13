import { characterManifestEntry, HELIA_GOLDEN_PREVIEW } from '../characters/manifests/CharacterManifestRegistry.js';
import { COMBAT_RULES_VERSION, COMBAT_TICK_RATE, INPUT, LEGACY_COMBAT_RULES_VERSION, PLAYER } from './CombatRules.js';
import {
    COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_DIRECTIONS, COMBAT_REFERENCE_PROFILES, combatReferenceFiles, directionalJumpFiles, runtimeCombatManifest,
} from './CombatReferenceAssets.js';
import { ATTACK_CLIPS, REFERENCE_CLIPS, REFERENCE_TRANSITIONS, frameDurations } from './CombatReferenceContract.js';
import { combatSkillFrameTiming, combatSkillRules } from './CombatSkillRegistry.js';
import { loadRosterRig } from './CombatRosterRig.js';
import CombatAirMotion from './CombatAirMotion.js';
import { prepareDirectionalJump } from './CombatDirectionalJump.js';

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

export function prepareCombatReference(character, profile, manifest, atlas, images) {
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
        const { naturalWidth: width, naturalHeight: height } = images[direction];
        const page = atlas.pages?.[direction];
        if (!width || !height || page?.width !== width || page?.height !== height || !validHash(page.sha256)) {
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
            const points = timing.effectSocket?.points;
            if (!Array.isArray(points) || points.length !== durations.length
                || ![points, [timing.pivot]].every(list => list.every(point =>
                    Array.isArray(point) && point.length === 2 && point.every(n=>Number.isFinite(n) && Math.abs(n)<=256)))) {
                throw new Error('Invalid combat effect anchor');
            }
            const anchors = points.map(point => point.map((n,i)=>n-timing.pivot[i]));
            clips[direction][id] = { frames, durations, ticks: tickCount(contract), loop: contract.loop, anchors };
        }
    }
    return { character, profile, pivot, bodyHeight, clips, images, sourceHash: manifest.sourceHash };
}

export async function loadCombatReference(character, desiredProfile, signal) {
    if (character === 'helia' && characterManifestEntry(character).artRevision !== HELIA_GOLDEN_PREVIEW) return null;
    const connection = globalThis.navigator?.connection;
    const useLite = globalThis.navigator?.onLine === false || connection?.saveData
        || ['2g', 'slow-2g'].includes(connection?.effectiveType);
    const profiles = !useLite && desiredProfile !== 'lite' && COMBAT_REFERENCE_PROFILES.includes(desiredProfile)
        ? [desiredProfile, 'lite'] : ['lite'];
    if (!COMBAT_REFERENCE_CHARACTERS.includes(character)) return loadRosterRig(character, profiles[0], signal);
    try {
        const manifest = await loadJson(runtimeCombatManifest(character), signal);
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

export function combatReferenceFrame(clip, elapsed) {
    let remaining = clip.loop ? elapsed % clip.ticks : Math.min(elapsed, clip.ticks - 1);
    for (let frame = 0; frame < clip.durations.length; frame++) {
        remaining -= clip.durations[frame];
        if (remaining < 0) return frame;
    }
    return clip.durations.length - 1;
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

    sync(model, events, command) {
        const { player, tick } = model;
        this.air = this.airMotion.sync(model, events, command);
        const reaction = readReaction(events);
        if (reaction) this.reaction = reaction;
        const { id, started, frame = null, timing = null } = playerMotion(model, this.reaction, command);
        const facing = id === 'jump' && this.air ? this.air.facing : (player.attack?.direction ?? player.facing);
        const direction = facing > 0 ? 'right' : 'left';
        if (id !== this.id) {
            const via = transitions.get(this.id + '/' + id);
            const phase = moves.has(this.id) && moves.has(id) && this.direction === direction
                ? ((tick - this.started) % tickCount(REFERENCE_CLIPS[this.id])) / tickCount(REFERENCE_CLIPS[this.id]) : 0;
            this.bridge = via && phase === 0 && this.direction === direction ? { id: via, tick } : null;
            this.started = tick - Math.floor(phase * tickCount(REFERENCE_CLIPS[id])) + (this.bridge ? tickCount(REFERENCE_CLIPS[via]) : 0);
            this.id = id;
        }
        if (started !== undefined) this.started = started;
        this.direction = direction;
        this.elapsed = Math.max(0, tick - this.started);
        this.frame = frame;
        this.timing = timing;
        if (this.bridge && tick >= this.started) this.bridge = null;
        this.bridgeElapsed = this.bridge ? tick - this.bridge.tick : 0;
    }

    advanceOutro(ticks, duration, reducedMotion) {
        if (this.id !== 'victory' && this.id !== 'defeat') return;
        const last = tickCount(REFERENCE_CLIPS[this.id])-1;
        this.elapsed = reducedMotion ? last : Math.min(last, Math.floor(ticks*last/(duration-1)));
    }

    sample() {
        const id = this.bridge?.id ?? this.id;
        if (this.pack.rig) {
            const flight = id === 'jump' && this.air;
            const key = flight ? flight.variant : id;
            const timing = this.timing ?? this.pack.clips[this.direction][key];
            const age = flight ? flight.age : this.bridge ? this.bridgeElapsed : this.elapsed;
            const frame = this.frame ?? ((timing.offset ?? 0) + combatReferenceFrame(timing, age));
            return { id, frame, direction: this.direction, ...this.pack.rig.frame(this.direction, key, frame),
                ...(flight ? { variant: flight.variant, phase: flight.phase } : {}) };
        }
        if (id === 'jump' && this.air && this.pack.directionalJump) {
            const { variant, phase, age } = this.air;
            const clip = this.pack.directionalJump.clips[this.direction][variant];
            const frame = combatReferenceFrame(clip, age);
            return { id, variant, phase, frame, direction: this.direction,
                image: this.pack.directionalJump.images[this.direction], rect: clip.frames[frame],
                pivot: this.pack.pivot, bodyHeight: this.pack.bodyHeight };
        }
        const clip = this.pack.clips[this.direction][id];
        const timing = this.timing ?? clip;
        const frame = this.frame ?? ((timing.offset ?? 0)
            + combatReferenceFrame(timing, id === 'jump' && this.air ? this.air.age : this.bridge ? this.bridgeElapsed : this.elapsed));
        return {
            id, frame, direction: this.direction, image: this.pack.images[this.direction],
            sockets: { effect: clip.anchors[frame] },
            ...(id === 'jump' && this.air ? { variant: this.air.variant, phase: this.air.phase } : {}),
            rect: clip.frames[frame], pivot: this.pack.pivot, bodyHeight: this.pack.bodyHeight,
        };
    }
}
