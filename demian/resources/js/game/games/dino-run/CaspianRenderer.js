import { displayedLook } from '../../characters/FeaturedLook.js';
import { paintRunnerEdge } from './RunnerEdge.js';
import { runnerNight } from './DinoRunEnvironment.js';
import { runningFloor, stepLight, windowRelief } from './RallyArcade.js';
import { arcadeWeather, litInterior, runnerPatch } from './ArcadeLight.js';
import { runnerContact } from './RunnerContact.js';
import manifest from '../../../../game/caspian.json' with { type: 'json' };
import { classicEnabled } from '../../characters/HeliaStarlight.js';
import { drawClassicRunner } from '../../rendering2d/HeliaNocturne.js';
import { characterReferenceBodyHeightRatio } from '../../characters/CharacterVisualContract.js';
import { RUNNER_CONFIG } from './DinoRunModel.js';

const { art, clips, characters, types } = manifest;
const props = new Map(types.map((name, index) => [name, index]));
const capacity = 128;
const stride = 11;

export function useCaspian() {
    const network = globalThis.navigator?.connection;
    return classicEnabled() && typeof WebAssembly === 'object'
        && !network?.saveData && !['2g', 'slow-2g'].includes(network?.effectiveType)
        && globalThis.location?.hash !== '#runner=classic';
}

export function clipMap(atlas) {
    const indices = new Map();
    for (const [action, [start, count]] of Object.entries(clips)) {
        const keys = atlas.animations?.[action]?.framesByDirection?.e;
        if (keys?.length !== count) throw Error('Incompatible Caspian clip ' + action);
        keys.forEach((key, index) => indices.set(key, start + index));
    }
    if (indices.size !== 174 || atlas.pivot?.x !== .5 || atlas.pivot?.y !== .94) throw Error('Invalid runner geometry');
    return indices;
}

async function asset(row, signal) {
    const response = await fetch(new URL(row.path, document.baseURI), { signal, integrity: row.integrity, priority: 'low' });
    if (!response.ok) throw Error('Missing Caspian file ' + row.path);
    return response;
}

async function texture(row, signal) {
    const blob = await (await asset(row, signal)).blob();
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.decoding = 'async';
        image.src = url;
        await image.decode();
        if (image.naturalWidth !== row.width || image.naturalHeight !== row.height) throw Error('Invalid Caspian dimensions');
        return image;
    } finally { URL.revokeObjectURL(url); }
}

async function program(signal) {
    const binary = await (await asset(art.scene, signal)).arrayBuffer();
    const denied = () => 8;
    const { instance } = await WebAssembly.instantiate(binary, {
        wasi_snapshot_preview1: { fd_close: denied, fd_seek: denied, fd_write: denied },
    });
    instance.exports._initialize();
    return instance.exports;
}

export default class CaspianRenderer {
    constructor() {
        this.life = new AbortController();
        const { signal } = this.life;
        this.shared = Promise.all([program(signal), texture(art.interior, signal).then(litInterior),
            texture(art.props, signal), texture(art.kit, signal)]).catch(error => {
            this.fail(error);
            return null;
        });
    }

    async select(avatar) {
        this.pending?.abort();
        this.active = null;
        if (this.life.signal.aborted || !Object.hasOwn(characters, avatar.slug)) return;
        this.pending = new AbortController();
        const { signal } = this.pending;
        try {
            const indices = clipMap(avatar.atlas);
            const base = manifest.classic[avatar.slug];
            const actorTexture = texture(base, signal);
            const [layers, actor] = await Promise.all([this.shared, actorTexture]);
            if (signal.aborted || !layers || this.life.signal.aborted) return;
            const [core, backdrop, items, kit] = layers;
            const buffer = core.memory.buffer;
            this.active = {
                avatar, core, indices, sheets: [backdrop, actor, null, items, kit],
                words: new Uint32Array(buffer), values: new Float32Array(buffer),
                marks: new Float32Array(buffer, core.marks(), capacity * 6),
                size: RUNNER_CONFIG.bodyHeight / characterReferenceBodyHeightRatio(avatar.atlas, { sideView: true, fallback: .9 }),
            };
        } catch (error) {
            if (!signal.aborted) this.fail(error);
        }
    }

    fail(error) {
        this.failure = error.message;
        this.dispose();
    }

    draw(ctx, game, frame, name, view = game) {
        const state = this.active;
        if (!state || state.avatar !== game.avatar) return false;
        ctx.save();
        try {
            const { scale, width, shift, avatar, model, environment } = game;
            const { ground, height } = view;
            const { marks, core, indices, size, sheets, values, words } = state;
            const total = frame.gaps.length + frame.platforms.length + frame.obstacles.length + frame.pickups.length;
            if (total > capacity || !avatar.atlas.frames[name]) return false;
            let at = 0;
            const mark = (kind, item, value = 0) => {
                marks[at++] = kind; marks[at++] = item.x; marks[at++] = item.y ?? 0;
                marks[at++] = item.w; marks[at++] = item.h ?? 0; marks[at++] = value;
            };
            for (const gap of frame.gaps) mark(-1, gap, Number(gap.double));
            for (const p of frame.platforms) mark(-2, p);
            for (const h of frame.obstacles) {
                if (!props.has(h.appearance)) return false;
                mark(props.get(h.appearance), h);
            }
            for (const p of frame.pickups) mark(-3, p, p.value);
            const player = RUNNER_CONFIG.playerX;
            const platform = frame.platforms.find(p => p.anchor === model.body.surface);
            const pit = frame.gaps.some(p => player >= p.x && player < p.x + p.w);
            const styled = displayedLook(avatar.slug) !== avatar.slug;
            const index = styled || environment.reducedMotion ? -1 : (indices.get(name) ?? -1);
            const flags = (!styled && characters[avatar.slug].rabbit ? 1 : 0) | (environment.reducedMotion ? 2 : 0)
                | (model.grounded ? 4 : 0) | (model.duck ? 8 : 0) | (model.status === 'running' ? 16 : 0)
                | ((!pit || platform) && frame.y >= 0 ? 32 : 0);
            const count = core.project((width - shift) / scale, height / scale, ground / scale, frame.distance,
                model.time, frame.y, platform?.y ?? 0, size, flags, index, total);
            if (count <= 0) return false;
            let j = core.draws() >>> 2;
            if (j + count * stride > values.length) throw Error('Invalid drawing buffer');
            const contact = avatar.slug === 'helia' ? runnerContact(name, model.grounded) * size : 0;
            ctx.scale(scale, scale);
            ctx.imageSmoothingEnabled = true;
            let floorPending = true;
            for (let i = 0; i < count; ++i, j += stride) {
                const id = words[j] | 0;
                if (floorPending && id !== 0 && i) {
                    ctx.globalAlpha = 1;
                    runningFloor(ctx,game,frame,ground/scale,(width-shift)/scale,1);
                    floorPending = false;
                }
                ctx.globalAlpha = values[j + 9];
                if (id === -1) {
                    ctx.fillStyle = '#' + words[j + 10].toString(16).padStart(6, '0');
                    ctx.fillRect(values[j + 1], values[j + 2], values[j + 3], values[j + 4]);
                } else {
                    if (id === 0 && values[j+3]*scale >= values[j+7]) ctx.imageSmoothingQuality = 'low';
                    if (id === 1) stepLight(ctx,model,environment,player,ground/scale-(platform?.y ?? 0),size,
                        model.grounded && (!pit || platform));
                    if (id === 1) runnerPatch(ctx, avatar, name, player, ground/scale-(platform?.y ?? 0), size,
                        model.grounded && (!pit || platform), environment);
                    if (id === 1) ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(sheets[id], values[j + 5], values[j + 6], values[j + 7], values[j + 8],
                        values[j + 1], values[j + 2] + (id === 1 ? contact : 0), values[j + 3], values[j + 4]);
                    if (id === 1) paintRunnerEdge(ctx, state, j, contact, environment);
                    if (id === 0) {
                        windowRelief(ctx,values[j+1],values[j+3],values[j+4],(width-shift)/scale,runnerNight(model.time),environment);
                        arcadeWeather(ctx, values[j+1], values[j+3], values[j+4], (width-shift)/scale, model.time, environment);
                        ctx.imageSmoothingQuality = 'high';
                    }
                }
            }
            if (index < 0) {
                ctx.globalAlpha = 1;
                stepLight(ctx,model,environment,player,ground/scale-(platform?.y ?? 0),size,model.grounded && (!pit || platform));
                runnerPatch(ctx, avatar, name, player, ground/scale-(platform?.y ?? 0), size, model.grounded && (!pit || platform), environment);
                ctx.translate(player, ground / scale - frame.y + contact);
                ctx.imageSmoothingQuality = 'high';
                ctx.imageSmoothingEnabled = avatar.atlas.render?.smoothSampling !== false;
                drawClassicRunner(ctx, avatar, avatar.atlas.frames[name], name, -size * .5, -size * .94,
                    size, size, game.terminalExpression ?? avatar.state, environment.reducedMotion);
            }
            this.lastFrame = index;
            return true;
        } catch (error) {
            this.fail(error);
            return false;
        } finally { ctx.restore(); }
    }

    dispose() {
        this.pending?.abort();
        this.life.abort();
        this.shared = null;
        this.active = null;
    }
}
