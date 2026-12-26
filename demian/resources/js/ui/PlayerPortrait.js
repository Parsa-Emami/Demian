import { halo } from '../game/rendering2d/CityLight.js';
import { classicSubjectArt, classicSubjectEnabled } from '../game/characters/ClassicSubject.js';
import { paintContour } from '../game/rendering2d/HeliaContours.js';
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
        if (slug === 'helia' && classicSubjectEnabled(slug) && !navigator.connection?.saveData) prepare(hud, image);
    });
    return name;
}

const portraits = new WeakMap();

async function prepare(hud, image) {
    const art = await classicSubjectArt('helia').catch(() => null);
    if (!art || !image.isConnected || image.dataset.playerPortrait !== 'helia' || portraits.has(hud)) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    canvas.className = image.className;
    canvas.dataset.heliaPortrait = '';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', image.alt);
    const ctx = canvas.getContext('2d');
    if (ctx) portraits.set(hud, { image, canvas, ctx, art, clock: 0, cue: 0 });
}

export function portraitCue(hud, direction) {
    const state = portraits.get(hud);
    if (!state) return;
    state.cue = .62;
    state.direction = direction;
}

export function renderPlayerPortrait(hud, dt, reduced, steering = null) {
    const state = portraits.get(hud);
    if (!state) return;
    const { image, canvas, ctx, art } = state;
    if (reduced) {
        if (canvas.isConnected) {
            canvas.remove();
            image.style.removeProperty('display');
            state.last = null;
        }
        return;
    }
    state.clock += Math.min(.1, Math.max(0, dt || 0));
    state.cue = Math.max(0, state.cue - (dt || 0));
    const frame = Math.floor(state.clock * 24);
    if (state.last === frame) return;
    state.last = frame;
    const moving = steering != null || state.cue > 0;
    const heading = steering ?? (moving ? state.direction : 0);
    const view = heading < 0 ? 'sw' : heading > 0 ? 'se' : 's';
    const blink = frame % 96;
    const action = moving ? (steering == null ? 'walk' : 'run') : blink >= 87 ? 'blink' : 'idle';
    const index = moving ? frame % 32 : action === 'blink' ? Math.min(5, blink - 87) : Math.floor(frame / 4) % 8;
    const suffix = '_' + action + '-v1618-' + String(index).padStart(2, '0');
    const name = 'world_' + view + suffix;
    const { data, turnaround } = art;
    const row = data.joints[data.world[name]], lateral = data.joints[data.world['world_e' + suffix]];
    if (!row || !lateral) return;
    const drift = Math.sin(state.clock * 4.6);
    const face = { x: 96, y: 144 + drift * 3 - (moving ? 6 : 0), scale: 3.35 / 2.25, side: row[1] ? -1 : 1 };
    ctx.clearRect(0, 0, 192, 192);
    halo(ctx,59,96,98,126,.41);
    halo(ctx,161,120,67,113,.24,1);
    paintContour(ctx, row, face, 1, null, { name, lateral, art: turnaround, refine: pose => {
        refineAirPose(pose, null, 0, { amount: moving ? .85 : 0, drift }, false);
    } });
    if (!canvas.isConnected && image.isConnected) {
        image.before(canvas);
        image.style.display = 'none';
    }
}
