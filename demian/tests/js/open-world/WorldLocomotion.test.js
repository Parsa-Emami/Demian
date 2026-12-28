import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import SpriteCharacter from '../../../resources/js/game/characters/SpriteCharacter.js';
import FrameAnimator from '../../../resources/js/game/characters/FrameAnimator.js';
import { DIRECTIONS } from '../../../resources/js/game/characters/DirectionResolver.js';
import { bindClassicFrames } from '../../../resources/js/game/characters/ClassicFrames.js';
import WorldLocomotion from '../../../resources/js/game/characters/motion/WorldLocomotion.js';
import { travelHeading } from '../../../resources/js/game/characters/motion/HeliaWorldMotion.js';
import { heliaContact } from '../../../resources/js/game/characters/motion/HeliaContactAudio.js';
import CharacterFeedback from '../../../resources/js/game/rendering2d/CharacterFeedback.js';

const root = resolve(import.meta.dirname, '../../../../playable');
const read = path => JSON.parse(readFileSync(resolve(root, path.replace(/^\//, '')), 'utf8'));
const roster = read('characters.json').data.map(character => ({ character, atlas: read(character.atlas_url) }));
const helia = roster.find(({ character }) => character.slug === 'helia');
const dt = 1 / 60;
const rest = { x: 0, z: 0 };
const gaits = ['walk', 'run', 'sprint'];
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' != ' + y);
const frames = (actor, input, count) => { for (let i = 0; i < count; i++) actor.update(dt, input); };

test('every Helia turn preserves the interval between fixed poses, including wraps and airborne poses', () => {
    const animator = new FrameAnimator(helia.atlas);
    for (const action of ['idle', ...gaits, 'takeoff', 'jump', 'fall', 'land']) {
        const clip = helia.atlas.animations[action];
        for (const from of DIRECTIONS) for (const to of DIRECTIONS) {
            if (from === to) continue;
            animator.play(action, { restart: true });
            animator.setDirection(from);
            const target = clip.framesByDirection[to];
            const initial = clip.loop ? target.length - 1 : 1;
            if (clip.loop) animator.seekLoop(initial / target.length);
            else animator.seek(initial / (target.length - 1));
            animator.captureStep();
            animator.setDirection(to);
            animator.update(1 / clip.fps);
            for (const alpha of [0, .25, .5, .75, 1]) {
                const pose = animator.sample(alpha);
                assert.equal(pose.frameName, target[(initial + Math.floor(alpha)) % target.length]);
                close(pose.progress, alpha % 1);
            }
        }
    }
});

function input(gait, heading = 0) {
    const magnitude = gait === 'run' ? .74 : 1;
    return { x: magnitude * Math.cos(heading * Math.PI / 4), z: magnitude * Math.sin(heading * Math.PI / 4), run: gait !== 'walk' };
}

function create(record, world = true, feedback = null) {
    const actor = new SpriteCharacter({ ...record, controlled: true, feedback });
    if (world) actor.animator.worldLocomotion = new WorldLocomotion(actor);
    actor.setWorldBounds({ minX: -500, maxX: 500, minZ: -500, maxZ: 500 });
    return actor;
}

function checkLoop(actor, gait, direction) {
    const m = actor.animator;
    assert.equal(actor.direction, direction);
    assert.equal(m.direction, direction);
    assert.equal(m.animationName, gait);
    assert.equal(m.currentFrames(), m.animation.framesByDirection[direction]);
    const cycles = m.animation.cycleCount ?? 1;
    close((m.frameIndex + m.frameProgress()) / m.currentFrames().length, m.locomotionPhase / cycles % 1);
    assert.ok(actor.atlas.frames[m.sample(.5).frameName]);
    assert.ok(actor.atlas.render.lockBodyScale);
    assert.deepEqual(actor.atlas.pivot, { x: .5, y: .94 });
}

test('every ordered turn in all three gaits follows measured travel by at most one sector per tick', () => {
    assert.deepEqual(roster.map(record => record.character.slug), ['helia', 'hannaneh']);
    for (const record of roster) for (const gait of gaits) for (let from = 0; from < 8; from++) {
        for (let to = 0; to < 8; to++) {
            if (from === to) continue;
            const actor = create(record);
            frames(actor, input(gait, from), 24);
            checkLoop(actor, gait, DIRECTIONS[from]);
            for (let i = 0; i < 24; i++) {
                const before = DIRECTIONS.indexOf(actor.direction);
                actor.update(dt, input(gait, to));
                const change = Math.abs(DIRECTIONS.indexOf(actor.direction) - before);
                assert.ok(change <= 1 || change === 7, record.character.slug + ' ' + from + ' to ' + to);
            }
            checkLoop(actor, gait, DIRECTIONS[to]);
        }
    }
});

test('Helia retraces reversals in four timed sectors without dropping a stride sample or steering the actor', () => {
    for (const hz of [30, 60, 90, 120, 144]) for (const gait of gaits) for (let from = 0; from < 8; from++) {
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        frames(actor, input(gait, from), 24);
        const cycles = m.animation.cycleCount ?? 1;
        const distance = driver.stride / hz;
        m.locomotionPhase = 7.975;
        m.seekLoop(m.locomotionPhase / cycles);
        const turn = to => {
            const route = [m.direction];
            const dx = Math.cos(to * Math.PI / 4) * distance;
            const dz = Math.sin(to * Math.PI / 4) * distance;
            const ticks = Math.ceil(4 * hz / 60);
            for (let tick = 1; tick <= ticks; tick++) {
                const phase = m.locomotionPhase;
                const heading = travelHeading(actor.direction, null, dx, dz, 1 / hz, true);
                m.captureStep();
                actor.previousRenderPose = { ...actor.position };
                actor.position.x += dx;
                actor.position.z += dz;
                driver.advance(m, gait, 1 / hz, distance);
                assert.equal(actor.direction, heading);
                assert.equal(m.direction === DIRECTIONS[to], tick === ticks);
                if (m.direction !== route.at(-1)) route.push(m.direction);
                const row = m.animation.framesByDirection[m.direction];
                for (const alpha of [0, .5, 1]) {
                    const sample = m.sample(alpha);
                    assert.ok(row.includes(sample.frameName));
                    assert.ok(row.includes(sample.nextFrameName));
                    const actual = (row.indexOf(sample.frameName) + sample.progress) / row.length;
                    const expected = (phase + alpha / hz) / cycles % 1;
                    close(actual - expected, Math.round(actual - expected));
                }
                close(m.locomotionPhase, (phase + 1 / hz) % 8);
                assert.equal(!!driver.contact, Math.floor(phase * 2) !== Math.floor(m.locomotionPhase * 2));
            }
            return route;
        };
        const outbound = turn((from + 4) % 8);
        assert.equal(outbound.length, hz === 30 ? 3 : 5);
        assert.deepEqual(turn(from), outbound.reverse());
        checkLoop(actor, gait, DIRECTIONS[from]);
    }
});

test('an interrupted Helia turn can retarget a diagonal, hydrate and yield to an action immediately', () => {
    const actor = create(helia);
    frames(actor, input('sprint', 2), 30);
    const driver = actor.animator.worldLocomotion;
    const tick = direction => {
        const m = actor.animator;
        m.captureStep();
        actor.previousRenderPose = { ...actor.position };
        actor.position.x += .1 * Math.cos(direction * Math.PI / 4);
        actor.position.z += .1 * Math.sin(direction * Math.PI / 4);
        driver.advance(m, 'sprint', dt, .1);
        return m.direction;
    };
    assert.equal(tick(6), 'se');
    assert.equal(actor.direction, 'sw');
    actor.replaceVisualAssets({ dispose() {} }, helia.atlas);
    assert.equal(actor.animator.direction, 'se');
    assert.equal(tick(3), 's');
    assert.equal(tick(3), 'sw');
    assert.equal(tick(7), 's');
    actor.grounded = false;
    assert.equal(driver.advance(actor.animator, 'takeoff', dt, 0), false);
    assert.equal(actor.animator.direction, actor.direction);
    assert.equal(driver.contact, null);
});

test('a wall halfway through a reversal holds the visible row until travel resumes', () => {
    const actor = create(helia), m = actor.animator;
    frames(actor, input('sprint', 2), 30);
    frames(actor, input('sprint', 6), 3);
    assert.equal(m.direction, 'e');
    const phase = m.locomotionPhase;
    actor.setMovementResolver(({ from }) => ({ position: from, blockedX: true, blockedZ: true }));
    for (let tick = 0; tick < 30; tick++) {
        actor.update(dt, input('sprint', 6));
        assert.equal(actor.direction, 'w');
        assert.equal(m.direction, 'e');
        assert.equal(m.worldLocomotion.contact, null);
        close(m.locomotionPhase, phase);
    }
    actor.setMovementResolver(null);
    actor.update(dt, input('sprint', 6));
    assert.equal(m.direction, 'n');
    assert.equal(actor.direction, 'n');
});

test('all directed gait changes retain cadence, support, crop, physics and both cycles', () => {
    for (const record of roster) for (let dir = 0; dir < 8; dir++) {
        const actor = create(record), original = create(record, false);
        const m = actor.animator;
        let support = null;
        for (const gait of ['walk', 'run', 'sprint', 'walk', 'sprint', 'run', 'walk']) {
            const command = input(gait, dir);
            for (let tick = 0; tick < 36; tick++) {
                const phase = m.locomotionPhase;
                const x = actor.position.x, z = actor.position.z;
                actor.update(dt, command);
                original.update(dt, command);
                assert.equal(actor.position.x, original.position.x);
                assert.equal(actor.position.z, original.position.z);
                assert.equal(actor.state, original.state);
                const delta = Math.hypot(actor.position.x - x, actor.position.z - z);
                const advance = (m.locomotionPhase - phase + 8) % 8;
                close(advance, Math.min(delta / m.worldLocomotion.stride, dt * 1.55));
                assert.ok(advance > 0);
                assert.ok(record.atlas.frames[m.currentFrameName()]);
                const crossed = Math.floor(phase * 2) !== Math.floor(m.locomotionPhase * 2);
                const event = m.worldLocomotion.contact;
                assert.equal(!!event, crossed);
                if (event) {
                    assert.notEqual(event.support, support);
                    support = event.support;
                }
            }
            checkLoop(actor, gait, DIRECTIONS[dir]);
            close(m.worldLocomotion.stride, record.atlas.motion.locomotionProfile.strideLengths[gait]);
        }
    }
});

test('wall glide, fully blocked input and relocation cannot stutter, step in place or flip the actor', () => {
    for (const record of roster) {
        const actor = create(record, true, new CharacterFeedback());
        actor.setMovementResolver(({ from, target }) => ({ position: { x: from.x, z: target.z }, blockedX: true }));
        frames(actor, input('sprint', 1), 42);
        assert.equal(actor.direction, 's');
        const phase = actor.animator.locomotionPhase;
        actor.setMovementResolver(({ from }) => ({ position: from, blockedX: true, blockedZ: true }));
        for (let i = 0; i < 45; i++) {
            actor.update(dt, input('sprint', i % 8));
            assert.equal(actor.direction, 's');
            close(actor.animator.locomotionPhase, phase);
            assert.equal(heliaContact(actor, true), null);
            assert.equal(actor.animator.worldLocomotion.contact, null);
        }
        assert.equal(actor.animator.animationName, 'idle');
        assert.equal(actor.feedback.items.length, 0);
        actor.setMovementResolver(() => ({ position: { x: 120, z: 140 } }));
        actor.update(dt, input('sprint'));
        close(actor.animator.locomotionPhase, phase);
        assert.equal(actor.animator.worldLocomotion.contact, null);
    }
});

test('full and half support bridges can reverse without resetting or stalling the distance clock', () => {
    const authored = roster.filter(record => record.atlas.motion.transitionClips);
    assert.deepEqual(authored.map(record => record.character.slug), ['helia', 'hannaneh']);
    for (const record of authored) for (const phase of [.97, .47]) for (const from of gaits) for (const to of gaits) {
        if (from === to) continue;
        const actor = create(record), m = actor.animator, driver = m.worldLocomotion;
        frames(actor, input(from), 28);
        m.locomotionPhase = phase;
        const move = gait => {
            actor.previousRenderPose = { x: actor.position.x, z: 0 };
            const delta = driver.stride * dt;
            actor.position.x += delta;
            driver.advance(m, gait, dt, delta);
        };
        move(to);
        const clip = m.animationName;
        assert.ok(driver.transfer, from + ' to ' + to);
        assert.equal(clip.endsWith('-b'), phase < .5);
        move(to);
        const progress = m.continuousProgress(), before = m.locomotionPhase;
        move(from);
        assert.equal(m.animationName, clip);
        assert.ok(m.locomotionPhase > before);
        assert.ok(Math.abs(m.continuousProgress() - progress) < .20);
        for (let i = 0; i < 10; i++) move(from);
        checkLoop(actor, from, 'e');
    }
});

test('one support event feeds audio and bounded dust through reversal, hydration and phase wrap', () => {
    for (const record of roster) {
        const actor = create(record, true, new CharacterFeedback());
        frames(actor, input('sprint'), 42);
        actor.animator.locomotionPhase = 7.98;
        let contacts = 0;
        heliaContact(actor, true);
        for (let i = 0; i < 170; i++) {
            actor.update(dt, input('sprint', i < 55 ? 0 : 4));
            const event = actor.animator.worldLocomotion.contact;
            const emitted = heliaContact(actor, true);
            assert.equal(emitted, event?.gait ?? null);
            assert.equal(heliaContact(actor, true), null);
            if (!event) continue;
            if (contacts++ === 0) {
                assert.equal(event.support, 0);
                assert.ok(actor.animator.locomotionPhase < .05);
                const phase = actor.animator.locomotionPhase;
                actor.replaceVisualAssets({ dispose() {} }, record.atlas);
                close(actor.animator.locomotionPhase, phase);
                assert.equal(heliaContact(actor, true), null);
            }
            if (event.gait !== 'walk') {
                const puff = actor.feedback.items.at(-1);
                close(puff.x, event.x);
                close(puff.z, event.z);
                assert.ok(Math.hypot(event.x - actor.position.x, event.z - actor.position.z) < .25);
            }
            assert.equal(heliaContact(actor, true, false), null);
            assert.equal(heliaContact(actor, true), null);
        }
        assert.ok(contacts >= 6);
        actor.update(dt, { ...input('sprint'), jump: true });
        assert.equal(heliaContact(actor, false), 'launch');
        for (let tick = 0; !actor.grounded && tick < 120; tick++) {
            assert.equal(actor.animator.worldLocomotion.contact, null);
            actor.update(dt, { ...input('sprint'), jumpHeld: true });
            assert.equal(heliaContact(actor, actor.grounded), actor.grounded ? 'land' : null);
        }
        assert.ok(actor.grounded);
        frames(actor, rest, 75);
        assert.equal(actor.animator.animationName, 'idle');
        assert.equal(actor.animator.worldLocomotion.transfer, null);
    }
});

test('an idle breath yields to movement, a jump or a dash on the first input tick', t => {
    t.mock.method(Math, 'random', () => .5);
    for (const [command, state] of [[input('walk'), 'walk'], [{ ...rest, jump: true }, 'takeoff'], [{ ...rest, dash: true }, 'dash']]) {
        const actor = create(helia);
        actor.introActive = false;
        actor.idleVariantTimer = 0;
        actor.update(dt, rest);
        assert.equal(actor.animator.animationName, 'breathe');
        assert.ok(actor.stateLock > dt);
        actor.update(dt, command);
        assert.equal(actor.state, state);
        assert.notEqual(actor.animator.animationName, 'breathe');
        if (state === 'walk') assert.ok(actor.position.x > 0);
    }
});

test('Helia starts at rest and leaves each startup on its authored contact without skipping the first swing', () => {
    for (const hz of [30, 60, 120]) for (const gait of gaits) for (const [i, direction] of DIRECTIONS.entries()) {
        const actor = create(helia), m = actor.animator;
        const speed = 1.35 * helia.atlas.motion.locomotionProfile.strideLengths[gait];
        const distance = speed / hz;
        let last = 0;
        for (let tick = 1; tick <= hz / 3; tick++) {
            m.captureStep();
            actor.previousRenderPose = { ...actor.position };
            actor.position.x += Math.cos(i * Math.PI / 4) * distance;
            actor.position.z += Math.sin(i * Math.PI / 4) * distance;
            m.worldLocomotion.advance(m, gait, 1 / hz, distance);
            close(m.locomotionPhase, tick * 1.35 / hz);
            assert.equal(m.direction, direction);
            const start = m.sample(0);
            const route = m.currentFrames();
            if (tick === 1) {
                assert.equal(start.frameName, route[0]);
                close(start.progress, 0);
            }
            if (m.animationName !== gait) continue;
            close((route.indexOf(start.frameName) + start.progress) / route.length, last);
            const phase = m.continuousProgress();
            assert.ok(phase > last && phase - last <= 3 / hz, gait + '/' + direction + '/' + hz);
            last = phase;
        }
        checkLoop(actor, gait, direction);
    }
});

test('Helia settles from every gait midpoint into the closest supported stop without contact events or interpolating a full loop', () => {
    for (const gait of gaits) for (const direction of DIRECTIONS) {
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        driver.heading = direction;
        actor.previousRenderPose = { ...actor.position };
        actor.setDirection(direction);
        for (let tick = 0; tick < 64; tick++) {
            const phase = tick / 64;
            const support = Math.round(phase * 2) / 2;
            m.play(gait);
            m.locomotionPhase = phase;
            m.seekLoop(phase);
            driver.presented = gait;
            let prior = phase;
            let stopped = false;
            for (let step = 0; step < 14; step++) {
                m.captureStep();
                driver.advance(m, 'idle', dt, 0);
                assert.equal(driver.contact, null);
                close(m.locomotionPhase, phase);
                if (m.animationName === 'idle') break;
                if (m.animationName !== gait) {
                    if (!stopped) {
                        assert.ok(Math.abs(support - prior) < 1e-8);
                        assert.equal(m.animationName.endsWith('-b'), support === .5);
                        close(m.sample(0).progress, 0);
                    }
                    stopped = true;
                    continue;
                }
                const next = m.continuousProgress() || (support === 1 ? 1 : 0);
                assert.ok(Math.abs(next - prior) <= 2.5 * dt + 1e-8);
                const mid = m.sample(.5);
                close((m.currentFrames().indexOf(mid.frameName) + mid.progress) / m.currentFrames().length, (prior + next) / 2);
                prior = next;
            }
            assert.ok(stopped);
            assert.equal(m.animationName, 'idle');
        }
    }
});

test('resuming on the last settling tick keeps the displayed foot and the measured distance, including at 90 Hz', () => {
    for (const hz of [30, 60, 90, 120, 144]) for (const phase of [.25, .75, .25 - 1 / 256, .75 - 1 / 256]) {
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        m.play('sprint');
        m.locomotionPhase = phase;
        m.seekLoop(phase);
        driver.presented = 'sprint';
        driver.turnTime = .10;
        actor.previousRenderPose = { ...actor.position };
        for (let tick = 0; tick < Math.ceil(.1 * hz); tick++) {
            m.captureStep();
            driver.advance(m, 'idle', 1 / hz, 0);
        }
        const visible = m.continuousProgress();
        const distance = helia.atlas.motion.locomotionProfile.strideLengths.sprint / hz;
        actor.position.x += distance;
        m.captureStep();
        driver.advance(m, 'sprint', 1 / hz, distance);
        close(m.locomotionPhase, phase + 1 / hz);
        const step = (m.continuousProgress() - visible + 1) % 1;
        assert.ok(step > 0 && step <= 2 / hz + 1e-8);
        assert.equal(driver.contact, null);
    }
});

test('Helia retraces a partial stop when a different gait resumes on either support', () => {
    for (const phase of [0, .5]) for (const from of gaits) for (const to of gaits) {
        if (from === to) continue;
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        m.play(from);
        m.locomotionPhase = phase;
        m.seekLoop(phase);
        driver.presented = from;
        const tick = (gait, distance) => {
            m.captureStep();
            actor.previousRenderPose = { ...actor.position };
            actor.position.x += distance;
            driver.advance(m, gait, dt, distance);
        };
        for (let i = 0; i < 4; i++) tick('idle', 0);
        const clip = m.animationName;
        const before = m.sample();
        const distance = dt * helia.atlas.motion.locomotionProfile.strideLengths[to];
        tick(to, distance);
        assert.equal(m.animationName, clip);
        assert.deepEqual(m.sample(0), before);
        for (let i = 1; i < 24; i++) tick(to, distance);
        close(m.locomotionPhase, phase + 24 * dt);
        checkLoop(actor, to, 'e');
    }
});

test('an interruption takes precedence over startup and a recovered stride can stop cleanly', () => {
    for (const name of ['jump', 'slide', 'dodge', 'dash', 'crawl', 'wave']) {
        const actor = create(helia);
        frames(actor, input('walk'), 3);
        assert.ok(actor.animator.worldLocomotion.transfer);
        actor.update(dt, { ...input('walk'), [name]: true });
        assert.equal(actor.animator.worldLocomotion.transfer, null, name);
        assert.equal(actor.animator.worldLocomotion.contact, null);
        assert.ok(!gaits.includes(actor.animator.animationName));
        frames(actor, input('run'), 120);
        checkLoop(actor, 'run', 'e');
        frames(actor, rest, 60);
        assert.equal(actor.animator.animationName, 'idle');
    }
});

test('no stick chatter at the sector boundary or temporal drift with identical distances', () => {
    for (const hz of [30, 60, 120]) {
        const actor = create(helia);
        const m = actor.animator;
        let hits = 0;
        for (let i = 0; i < hz * 3; i++) {
            const angle = i === 0 ? 0 : Math.PI / 8 + (i % 2 ? .04 : -.04);
            const distance = 3.2 / hz;
            actor.previousRenderPose = { x: actor.position.x, z: actor.position.z };
            actor.position.x += Math.cos(angle) * distance;
            actor.position.z += Math.sin(angle) * distance;
            m.worldLocomotion.advance(m, 'walk', 1 / hz, distance);
            if (m.worldLocomotion.contact) hits++;
            assert.equal(actor.direction, 'e');
        }
        close(m.locomotionPhase, 9.6 / 3.4);
        assert.equal(hits, 5);
    }
});

test('swapping each shipped tier mid-stride preserves direction, phase, scale and independent east and west poses', () => {
    for (const record of roster) {
        const actor = create(record);
        frames(actor, input('walk'), 24);
        const metrics = [actor.bodyWorldWidth, actor.bodyWorldHeight];
        for (const tier of ['lite', 'compact', 'runtime', 'mobile', 'detail']) {
            const atlas = read(record.character.atlas_url.replace('-mobile.', '-' + tier + '.'));
            assert.equal(atlas.meta.variant, tier);
            const { direction, locomotionPhase, worldLocomotion } = actor.animator;
            actor.replaceVisualAssets({ dispose() {} }, atlas);
            assert.equal(actor.animator.direction, direction);
            assert.equal(actor.animator.worldLocomotion, worldLocomotion);
            close(actor.animator.locomotionPhase, locomotionPhase);
            assert.deepEqual([actor.bodyWorldWidth, actor.bodyWorldHeight], metrics);
            for (const gait of gaits) {
                const { e, w } = atlas.animations[gait].framesByDirection;
                assert.notDeepEqual(e, w);
                for (let i = 0; i < 8; i++) {
                    frames(actor, input(gait, i), 24);
                    checkLoop(actor, gait, DIRECTIONS[i]);
                }
            }
        }
    }
});

test('after a settled stop Helia turns through the intermediate views while control follows the input immediately', () => {
    for (let from = 0; from < 8; from++) for (let to = 0; to < 8; to++) {
        const actor = create(helia), m = actor.animator;
        frames(actor, input('walk', from), 24);
        frames(actor, rest, 45);
        assert.equal(m.animationName, 'idle');
        const gap = Math.abs(from - to);
        let remaining = Math.min(gap, 8 - gap);
        for (let tick = 0; tick < 6; tick++) {
            const prior = DIRECTIONS.indexOf(m.direction);
            actor.update(dt, input('sprint', to));
            assert.equal(actor.direction, DIRECTIONS[to]);
            const turn = Math.abs(DIRECTIONS.indexOf(m.direction) - prior);
            assert.equal(Math.min(turn, 8 - turn), Number(remaining > 0));
            remaining = Math.max(0, remaining - 1);
        }
        assert.equal(m.direction, DIRECTIONS[to]);
    }
});

test('a held run blends the first passing pose by stride phase, then transfers the grounded pose to takeoff', () => {
    for (let direction = 0; direction < 8; direction++) {
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        const command = input('sprint', direction);
        let weight = 1, count = 0;
        for (let tick = 0; tick < 24; tick++) {
            const phase = m.continuousProgress();
            actor.update(dt, command);
            const change = driver.sampleHandoff(1);
            if (!change) continue;
            assert.equal(change.action, 'walk');
            assert.equal(m.animationName, 'sprint');
            close(driver.sampleHandoff(0).weight, weight);
            const sample = m.sample(0);
            close((m.currentFrames().indexOf(sample.frameName) + sample.progress) / m.currentFrames().length, phase);
            assert.ok(change.weight < weight);
            weight = change.weight;
            count++;
        }
        assert.ok(count >= 5 && count <= 6);
        assert.equal(driver.sampleHandoff(), null);
        const final = m.sample();
        actor.update(dt, { ...command, jump: true, jumpHeld: true });
        assert.equal(m.animationName, 'takeoff');
        assert.equal(actor.grounded, false);
        const launch = driver.sampleHandoff(0);
        assert.equal(launch.launch, true);
        close(launch.weight, 1);
        assert.equal(launch.frameName, final.frameName);
        assert.equal(launch.nextFrameName, final.nextFrameName);
        close(launch.progress, final.progress);
        for (let tick = 0; tick < 100 && !actor.grounded; tick++) {
            actor.update(dt, { ...command, jumpHeld: true });
            if (tick > 6) assert.equal(driver.sampleHandoff(), null);
        }
        assert.equal(m.animationName, 'land-sprint');
        assert.equal(m.sample(0).frameName, m.currentFrames()[0]);
        frames(actor, command, 6);
        assert.equal(m.animationName, 'sprint');
        assert.equal(m.sample(0).frameName, m.currentFrames()[0]);
        assert.ok(m.continuousProgress() > 0 && m.continuousProgress() < .05);
    }
});

test('each authored gait transfer preserves the plant at its exit on either support', () => {
    for (const from of gaits) for (const to of gaits) for (const support of [0, .5]) {
        if (from === to) continue;
        const actor = create(helia), m = actor.animator, driver = m.worldLocomotion;
        frames(actor, input(from), 30);
        m.locomotionPhase = support + .97;
        m.seekLoop(m.locomotionPhase);
        for (let tick = 0; tick < 7; tick++) {
            m.captureStep();
            actor.previousRenderPose = { ...actor.position };
            const distance = driver.stride * dt;
            actor.position.x += distance;
            driver.advance(m, to, dt, distance);
            if (tick < 6) assert.ok(m.animationName.includes('-to-'));
        }
        assert.equal(m.animationName, to);
        const start = m.sample(0);
        assert.equal(start.frameName, m.currentFrames()[support * m.currentFrames().length]);
        close(start.progress, 0);
        assert.ok(m.continuousProgress() - support <= 2.2 * dt);
        assert.ok(m.locomotionPhase > support + 1.05);
    }
});

test('both Classic actors finish every one to three tick turn after release, one sector per step', () => {
    const data = read('assets/starlight/helia/16.19/world/contours.json');
    for (const slug of ['helia', 'hannaneh']) {
        const { character, atlas } = roster.find(row => row.character.slug === slug);
        const art = slug === 'helia' ? atlas : bindClassicFrames(atlas, {
            slug, data, turnaround: { naturalWidth: 1920, naturalHeight: 800 },
        }).atlas;
        for (let from = 0; from < 8; from++) for (let to = 0; to < 8; to++) {
            for (let held = 1; held <= 3; held++) {
                const actor = create({ character, atlas: art });
                const m = actor.animator;
                frames(actor, input('walk', from), 24);
                frames(actor, rest, 45);
                frames(actor, input('walk', to), held);
                assert.equal(actor.direction, DIRECTIONS[to]);
                const gap = Math.abs(to - from);
                let remaining = Math.max(0, Math.min(gap, 8 - gap) - held);
                for (let i = 0; i < 4; i++) {
                    const old = DIRECTIONS.indexOf(m.direction);
                    actor.update(dt, rest);
                    const sectors = Math.abs(old - DIRECTIONS.indexOf(m.direction));
                    assert.equal(Math.min(sectors, 8 - sectors), Number(remaining > 0),
                        [slug, DIRECTIONS[from], DIRECTIONS[to], held, i].join('/'));
                    remaining = Math.max(0, remaining - 1);
                    assert.equal(m.worldLocomotion.contact, null);
                }
                frames(actor, rest, 36);
                assert.equal(m.direction, DIRECTIONS[to]);
                assert.equal(m.worldLocomotion.poseHeading, null);
                assert.ok(m.currentFrameName().startsWith('world_' + DIRECTIONS[to] + '_idle'));
            }
        }
    }
});
