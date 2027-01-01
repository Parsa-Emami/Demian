import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import FrameAnimator from '../../resources/js/game/characters/FrameAnimator.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { BUILTIN_CHARACTER_SLUGS, characterPackVersion } from '../../resources/js/game/characters/CharacterVisualContract.js';
import { characterPlaybackRate } from '../../resources/js/game/characters/CharacterMotionProfile.js';

function atlas(slug, variant = 'runtime', version = 16) {
    return JSON.parse(readFileSync(resolve(import.meta.dirname,
        `../../public/assets/characters/${slug}/${slug}-atlas-v${version}-${variant}.json`), 'utf8'));
}

test('the pair shares bounded clock-based stride cadence', () => {
    for (const state of ['walk', 'run', 'sprint']) {
        for (const ratio of [0.3, 0.9, 1.2]) {
            const rates = ['helia', 'hannaneh'].map(slug => {
                const animation = atlas(slug).animations[state];
                return animation.cycleCount * animation.fps * characterPlaybackRate(state, ratio, animation) / animation.frames.length;
            });
            assert.ok(rates.every(value => value > 0 && value <= 2.2));
            assert.ok(Math.abs(rates[0] - rates[1]) < 1e-10);
        }
    }
});

test('authored arms and legs keep advancing during rise, apex and fall on every character and device', () => {
    for (const slug of BUILTIN_CHARACTER_SLUGS) for (const variant of ['runtime', 'lite', 'mobile']) {
        const version = characterPackVersion(slug);
        const data = atlas(slug, variant, version);
        const avatar = new CanvasCharacterAvatar({ slug, atlas: data, image: {}, sideView: version >= 15 });
        const actor = { position: {x:0,z:0}, speed: 5, forward: {x:1,z:0}, airborne: true, jumpForce: 6.5 };
        const states = new Set(), rectangles = new Map();
        let previousSource = 0;
        for (let i = 0; i <= 120; i++) {
            avatar.sync({ ...actor, jumpVelocity: 6.5 * (1 - i / 60) }, 1 / 60);
            states.add(avatar.state);
            const name = avatar.animator.currentFrameName();
            if (version === 14) {
                const source = Number(name.split('_').at(-1));
                assert.ok(source >= previousSource, 'Jump poses must not restart at phase transitions');
                previousSource = source;
            } else {
                const clip = (data.sideViewAnimations ?? data.animations)[avatar.state];
                assert.ok(clip.framesByDirection.e.includes(name), `${slug}/${avatar.state}/${name}`);
            }
            const f = data.frames[name];
            const set = rectangles.get(avatar.state) ?? new Set();
            set.add(`${f.x}:${f.y}`); rectangles.set(avatar.state, set);
        }
        assert.deepEqual([...states], ['takeoff', 'jump', 'fall']);
        for (const state of states) {
            assert.ok(rectangles.get(state).size >= (version === 14 ? 3 : 2), `${slug}/${variant}/${state} froze`);
        }
        if (version === 14) assert.ok(previousSource < 47, 'Standing recovery belongs to landing, not airborne descent');
        assert.deepEqual(avatar.visual, {width:1,height:1,bob:0,tilt:0,x:0,y:0});
    }
});

test('changing between walking and running preserves the supporting foot', () => {
    const animator = new FrameAnimator(atlas('helia'));
    animator.play('walk'); animator.update(.23);
    const phase = (animator.frameIndex + animator.frameProgress()) / animator.currentFrames().length;
    animator.play('run', {preservePhase:true});
    animator.setPlaybackRate(characterPlaybackRate('run', 1, animator.animation));
    const running = (animator.frameIndex + animator.frameProgress()) / animator.currentFrames().length;
    assert.ok(Math.abs(phase - running) < 1e-10);
    animator.play('walk', {preservePhase:true});
    const walking = (animator.frameIndex + animator.frameProgress()) / animator.currentFrames().length;
    assert.ok(Math.abs(phase - walking) < 1e-10);
});

test('physics sampling resumes from a held endpoint and supports reverse directions', () => {
    const animator = new FrameAnimator(atlas('helia'));
    animator.play('takeoff'); animator.seek(1); assert.equal(animator.finished, true);
    animator.seek(.35); assert.equal(animator.finished, false);
    animator.setDirection('w'); assert.ok(animator.animation.framesByDirection.w.includes(animator.currentFrameName()));
    assert.ok(animator.frameProgress() > 0);
});
