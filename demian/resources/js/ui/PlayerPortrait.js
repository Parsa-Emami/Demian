import { halo } from '../game/rendering2d/CityLight.js';
import { classicSubjectArt, classicSubjectEnabled } from '../game/characters/ClassicSubject.js';
import { paintHannanehContour } from '../game/rendering2d/HannanehClassic.js';
import { decodeContour, paintContour } from '../game/rendering2d/HeliaContours.js';
import { refineAirPose } from '../game/rendering2d/HeliaAirPose.js';
import { BUILTIN_CHARACTER_LABELS } from '../game/characters/manifests/CharacterManifestRegistry.js';
import { selectionPortrait } from './HeliaSelectionPortrait.js';

export function bindPlayerPortrait(hud, slug) {
    const image = hud.querySelector('[data-player-portrait]');
    const name = BUILTIN_CHARACTER_LABELS[slug]?.split('/').at(-1)?.trim() ?? 'کاوشگر';
    if (image.dataset.playerPortrait === slug && !image.hidden) return name;
    const old = portraits.get(hud);
    old?.canvas.remove();
    portraits.delete(hud);
    image.style.removeProperty('display');
    image.dataset.playerPortrait = slug;
    image.alt = name;
    image.hidden = true;
    image.decoding = 'async';
    selectionPortrait(slug).then(url => {
        if (!url || !image.isConnected || image.dataset.playerPortrait !== slug) return;
        image.onerror = () => { image.hidden = true; };
        image.src = url;
        image.hidden = false;
        if (classicSubjectEnabled(slug) && !navigator.connection?.saveData) prepare(hud, image, slug);
    });
    return name;
}

const portraits = new WeakMap();

async function prepare(hud, image, slug) {
    const art = await classicSubjectArt(slug).catch(() => null);
    if (!art || !image.isConnected || image.dataset.playerPortrait !== slug || portraits.has(hud)) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    canvas.className = image.className;
    canvas.dataset.heliaPortrait = slug;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', image.alt);
    const ctx = canvas.getContext('2d');
    if (ctx) portraits.set(hud, { image, canvas, ctx, art, clock: 0, cue: 0, turn: 0 });
}

export function portraitCue(hud, direction) {
    const state = portraits.get(hud);
    if (!state) return;
    state.cue = .62;
    state.direction = direction;
}

export function portraitPose(state, dt, steering) {
    const elapsed = Number.isFinite(dt) ? Math.min(.1, Math.max(0, dt)) : 0;
    state.clock += elapsed;
    state.cue = Math.max(0, state.cue - elapsed);
    const heading = Math.sign(steering ?? (state.cue ? state.direction : 0));
    const step = elapsed * 8;
    state.turn += Math.max(-step, Math.min(step, heading - state.turn));
    const frame = Math.floor(state.clock * 24);
    const glance = state.turn < -.48 ? 'sw' : state.turn > .48 ? 'se' : 's';
    const view = state.view && state.view !== 's' && state.view !== glance ? 's' : glance;
    if (frame === state.last) return null;
    state.last = frame;
    state.view = view;
    const blink = frame % 96;
    const moving = heading !== 0 || view !== 's';
    const action = moving ? (steering == null ? 'walk' : 'run') : blink >= 87 ? 'blink' : 'idle';
    const index = moving ? frame % 32 : action === 'blink' ? Math.min(5, blink - 87) : Math.floor(frame / 4) % 8;
    const suffix = '_' + action + '-v1618-' + String(index).padStart(2, '0');
    return { name: 'world_' + view + suffix, side: 'world_e' + suffix, amount: Math.abs(state.turn) };
}

export function renderPlayerPortrait(hud, dt, reduced, steering = null) {
    const state = portraits.get(hud);
    if (!state) return;
    const { image, canvas, ctx, art } = state;
    if (reduced || navigator.connection?.saveData) {
        state.turn = state.cue = 0;
        state.view = null;
        if (canvas.isConnected) {
            canvas.remove();
            image.style.removeProperty('display');
            state.last = null;
        }
        return;
    }
    const pose = portraitPose(state, dt, steering);
    if (!pose) return;
    const { name, side, amount } = pose;
    const { data, turnaround } = art;
    const row = data.joints[data.world[name]], lateral = data.joints[data.world[side]];
    if (!row || !lateral) return;
    const drift = Math.sin(state.clock * 4.6);
    const face = { x: 96 + 3 * state.turn, y: 144 + drift * 2 - 3 * amount, scale: 3.35 / 2.25, side: row[1] ? -1 : 1 };
    ctx.clearRect(0, 0, 192, 192);
    halo(ctx,59,96,98,126,.41);
    halo(ctx,161,120,67,113,.24,1);
    const world = { name, lateral, art: turnaround, refine(fitted) {
        refineAirPose(fitted, null, 0, { amount: .85 * amount, drift, clock: state.clock }, false);
        fitted.nod = (fitted.nod ?? 0) + face.side * state.turn * .032;
        if (steering != null) {
            fitted.meshMode = 'driving';
            fitted.meshTime = (state.turn + 1) / 2;
        }
    } };
    if (art.slug === 'hannaneh') paintHannanehContour(ctx, decodeContour(row), face, 1, null, world);
    else paintContour(ctx, row, face, 1, null, world);
    if (!canvas.isConnected && image.isConnected) {
        image.before(canvas);
        image.style.display = 'none';
    }
}
