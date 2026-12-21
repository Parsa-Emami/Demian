import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SpriteCharacter from '../../resources/js/game/characters/SpriteCharacter.js';
import CharacterImage from '../../resources/js/game/characters/runtime/CharacterImage.js';
import CharacterAssetLoader from '../../resources/js/game/characters/runtime/CharacterAssetLoader.js';
import NpcBrain from '../../resources/js/game/npc/NpcBrain.js';
import { GroundVector } from '../../resources/js/game/runtime/d2d/GroundVector.js';

const atlas = JSON.parse(readFileSync(new URL('../../public/assets/characters/helia/helia-atlas-v16-lite.json', import.meta.url)));
const create = options => new SpriteCharacter({ character: { slug: 'helia' }, atlas, ...options });

test('headless character follows a rotated planar basis without borrowing camera vectors', () => {
    const actor = create();
    const basis = Object.freeze({
        right: Object.freeze({ x: 0, y: 1, z: 2 }),
        forward: Object.freeze({ x: 1, y: 2, z: 0 }),
    });
    for (let i = 0; i < 30; i++) actor.update(1 / 60, { x: 1, z: 0 }, basis);
    assert.equal(actor.position.x, 0);
    assert(actor.position.z > 0);
    assert.equal(actor.position, actor.group.position);
    assert.equal(actor.direction, 's');
    assert.equal(actor.texture, null);
    assert.equal(actor.scene, undefined);
    const before = actor.position.clone();
    actor.setMovementResolver(({ from, target }) => {
        assert(target.z > from.z);
        return { position: from, blockedZ: true };
    });
    actor.update(1 / 60, { x: 1, z: 0, jump: true }, basis);
    assert.deepEqual(actor.position, before);
    assert.equal(actor.velocity.z, 0);
    assert(actor.jumpHeight > 0);
    assert.equal(actor.jumpHeight, actor.bodyRoot.position.y);
    actor.dispose();
});

test('planar steering handles a stationary NPC and overlapping neighbors without NaN', () => {
    const actor = create();
    const other = create();
    const brain = new NpcBrain(actor, 0, { random: () => .5 });
    const vector = new GroundVector().normalize();
    assert.deepEqual(vector, new GroundVector());
    brain.avoidCrowd(vector, [actor, other]);
    assert.deepEqual(vector, new GroundVector());
    other.position.set(1, 0);
    brain.avoidCrowd(vector, [actor, other]);
    assert.equal(vector.x, -1);
    assert.equal(actor.position.distanceTo(other.position), 1);
    for (let step = 0; step < 120; step++) {
        const input = brain.update(1 / 60, other, [actor, other]);
        assert(Math.abs(input.x) <= 1 && Math.abs(input.z) <= 1);
        actor.update(1 / 60, input);
    }
    assert(Number.isFinite(actor.position.distanceTo(other.position)));
    actor.dispose();
    other.dispose();
});

test('atlas replacement retains animation phase and leaves the active view intact on rejection', () => {
    const image = {};
    const previous = new CharacterImage(image);
    const current = new CharacterImage(image);
    const actor = create({ texture: previous });
    for (let i = 0; i < 24; i++) actor.update(1 / 60, { x: 1, z: 0 });
    const frame = actor.animator.currentFrameName();
    const phase = actor.animator.locomotionPhase;
    actor.replaceVisualAssets(current, atlas);
    assert.equal(previous.image, null);
    assert.equal(current.image, image);
    assert.equal(actor.animator.currentFrameName(), frame);
    assert.equal(actor.animator.locomotionPhase, phase);
    assert.throws(() => actor.replaceVisualAssets(new CharacterImage({}), { ...atlas, frames: {} }));
    assert.equal(actor.texture, current);
    assert.equal(actor.animator.currentFrameName(), frame);
    actor.dispose();
    assert.equal(current.image, null);
});

test('concurrent custom sprites share one decode with separately releasable views', async () => {
    const loader = new CharacterAssetLoader();
    const image = {};
    let loads = 0;
    loader.characterAssetPairs = () => [{ spriteUrl: '/shared.png', atlasUrl: '/shared.json' }];
    loader.loadAssetPair = async () => {
        loads++;
        return { texture: new CharacterImage(image), atlas };
    };
    const [a, b] = await Promise.all(['a', 'b'].map(slug => loader.loadCharacterAssets({ slug })));
    assert.equal(loads, 1);
    a.texture.dispose();
    assert.equal(b.texture.image, image);
    b.texture.dispose();
    loader.dispose();
});
