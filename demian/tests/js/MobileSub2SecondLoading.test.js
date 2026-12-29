import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    characterRuntimeVariants,
} from '../../resources/js/game/characters/runtime/CharacterRuntimePolicy.js';
import CharacterVisualService from '../../resources/js/game/characters/runtime/CharacterVisualService.js';

test('Mobile speed: coarse-pointer high-end phones start on lite, desktop high-end retains detail', () => {
    assert.deepEqual(characterRuntimeVariants({ tier: 'high' }, { coarsePointer: true }),
        { active: 'lite', npc: 'lite' });
    assert.deepEqual(characterRuntimeVariants({ tier: 'balanced' }, { coarsePointer: true }),
        { active: 'lite', npc: 'lite' });
    assert.deepEqual(characterRuntimeVariants({ tier: 'high' }, { coarsePointer: false }),
        { active: 'detail', npc: 'lite' });
    assert.deepEqual(characterRuntimeVariants({ tier: 'balanced' }, { coarsePointer: false }),
        { active: 'runtime', npc: 'lite' });
    assert.deepEqual(characterRuntimeVariants({ tier: 'performance' }, { coarsePointer: false }),
        { active: 'lite', npc: 'lite' });
});

test('Mobile speed: optional avatar requests are flagged as cancellable background fetches', async () => {
    const service = new CharacterVisualService({ storage: null });
    const seen = [];
    service.loadPack = async (slug, variant, options) => {
        seen.push({ slug, variant, options });
        return {
            slug, variant, atlas: { animations: { idle: { frames: ['idle'], fps: 1, loop: true } },
                frames: { idle: { x: 0, y: 0, w: 16, h: 16 } } },
            image: { naturalWidth: 32, naturalHeight: 32 },
        };
    };
    try {
        const avatar = await service.createCanvasAvatar('setayesh',
            { variant: 'lite', background: true });
        assert.equal(avatar.slug, 'setayesh');
        assert.deepEqual(seen, [{ slug: 'setayesh', variant: 'lite',
            options: { background: true } }]);
    } finally { service.dispose(); }
});

test('Helia upgrade is limited to the player in Helia public previews', () => {
    const savedDocument = globalThis.document;
    const service = new CharacterVisualService({ storage: null, performanceProfile: { tier: 'performance' } });
    try {
        globalThis.document = { querySelector: () => null };
        assert.equal(service.runtimeVariant({ player: true, slug: 'helia' }), 'lite');

        for (const content of ['16.2', '16.3']) {
            globalThis.document.querySelector = selector => selector === 'meta[name="demian-helia-preview"]'
                ? { content } : null;
            assert.equal(service.runtimeVariant({ player: true, slug: 'helia' }), 'runtime');
            assert.equal(service.runtimeVariant({ player: false, slug: 'helia' }), 'lite');
            assert.equal(service.runtimeVariant({ player: true, slug: 'darya' }), 'lite');
        }
    } finally {
        globalThis.document = savedDocument;
        service.dispose();
    }
});

test('Mobile speed: Dino Run only awaits the player and draws clockwork obstacles locally', () => {
    const code = readFileSync(new URL('../../resources/js/game/games/dino-run/DinoRunGame.js', import.meta.url), 'utf8');
    const preload = code.slice(code.indexOf('    async preload(context) {'),
        code.indexOf('    async enter(context) {'));
    assert.match(preload, /const player = .*createCanvasAvatar\('player'/);
    assert.deepEqual(preload.match(/await [^;]+/g), ['await player']);
    assert.match(preload, /if \(!prioritizeActor\) void this\.environment\.load\(\);\s+const avatar = await player;/);
    assert.match(preload, /this\.avatar = avatar;\s+const interior = prioritizeActor \? this\.environment\.load\(\) : null;/);
    assert.doesNotMatch(preload, /RUNNER_CONFIG\.attackers|Promise\.all/);
    assert.doesNotMatch(code, /hydrateAttackers|attackAvatars|ATTACKER_LABELS/);
    assert.match(code, /this\.drawClockworks\(ctx, frame\.obstacles, ground\)/);
    assert.match(code, /response === 'duck' \? 1 : -1/);
    assert.match(code, /this\.disposed = true/);
});

test('clockwork obstacles use the projected track without changing the model', async () => {
    const { default: DinoRunGame } = await import('../../resources/js/game/games/dino-run/DinoRunGame.js');
    const obstacle = Object.freeze({ attacker: 'brass', response: 'duck', x: 90, y: 14, w: 26, h: 44 });
    const runner = { width: 390, ground: 475, scale: 2, shift: 0, environment: { reducedMotion: true } };
    for (const projected of [475, 497]) {
        const offsets = [];
        const ctx = new Proxy({
            translate: (...xy) => offsets.push(xy),
            createLinearGradient: () => ({ addColorStop() {} }),
        }, { get: (target, key) => target[key] ?? (() => {}) });
        DinoRunGame.prototype.drawClockworks.call(runner, ctx, [obstacle], projected);
        assert.deepEqual(offsets[0], [206, projected - 28]);
        assert.equal(runner.ground, 475);
    }
});

test('Mobile speed: Café Rush loads only the scoring player and never requests retired staff', () => {
    const code = readFileSync(new URL('../../resources/js/game/games/cafe-rush/CafeRushGame.js', import.meta.url), 'utf8');
    const preload = code.slice(code.indexOf('    async preload(context) {'),
        code.indexOf('    async enter(context) {'));
    assert.match(preload, /await .*createCanvasAvatar\(/);
    assert.doesNotMatch(preload, /Promise\.all/);
    assert.match(preload, /this\.avatars = \{ player \}/);
    assert.equal(code.match(/createCanvasAvatar\(/g).length, 1);
    assert.doesNotMatch(code, /hydrateStaff|setayesh|uzudi/);
    assert.match(code, /this\.disposed = true/);
    const renderer = readFileSync(new URL('../../resources/js/game/games/cafe-rush/CafeRushRenderer.js', import.meta.url), 'utf8');
    assert.match(renderer, /drawSpriteCharacter\(ctx, camera, avatars\.player/);
    assert.doesNotMatch(renderer, /RUSH_GUESTS|setayesh|uzudi/);
});

test('Mobile speed: returning to menu cancels optional downloads without resetting the ranked result', () => {
    const code = readFileSync(new URL('../../resources/js/game/application/GameApplication.js', import.meta.url), 'utf8');
    const menu = code.slice(code.indexOf('    async enterMenuState('), code.indexOf('    launchGame('));
    assert.match(menu, /characterVisuals\.cancelBackgroundLoads\(\)/);
    assert.match(menu, /await this\.shell\.showCafeMenu\(\)/);
    assert.doesNotMatch(menu, /leaderboards\.start|leaderboards\.finish|replay/);
});

test('Mobile speed: non-visible character rail cards do not preload 12 preview PNGs', () => {
    const source = readFileSync(new URL('../../resources/js/ui/CharacterManagerUI.js', import.meta.url), 'utf8');
    assert.match(source, /new IntersectionObserver/);
    assert.match(source, /root: this.listElement/);
    assert.match(source, /entry\.isIntersecting/);
    assert.match(source, /this\.previewObserver\.observe\(previewCanvas\)/);
    assert.match(source, /this\.previewObserver\?\.disconnect\(\)/);
    assert.match(source, /this\.previewRows = new WeakMap\(\)/);
    assert.match(source, /if \(this\.previewObserver\)/);
});
