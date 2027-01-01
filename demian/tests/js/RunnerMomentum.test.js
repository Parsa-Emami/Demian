import assert from 'node:assert/strict';
import test from 'node:test';
import atlas from '../../public/assets/characters/hannaneh/dino-run-v16/atlas.json' with { type: 'json' };
import { classicRunnerPose } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { runnerFrame } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import RunnerUltimateModel from '../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import heliaAtlas from '../../../playable/assets/characters/helia/dino-run-v16/atlas.json' with { type: 'json' };

const clip = (name, side, options) => atlas.animations[name].framesByDirection[side]
    .map(key => fitHeliaRunner(classicRunnerPose(key, options), key));
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

test('swing crosses the body progressively in both half strides, including the loop seam', () => {
    const limits = { walk: 9, run: 13, sprint: 19, dash: 38, tiptoe: 12 };
    for (const side of ['e', 'w']) for (const [gait, limit] of Object.entries(limits)) {
        const poses = clip(gait, side);
        for (const [i, pose] of poses.entries()) {
            const last = poses.at(i - 1);
            for (const [j, arm] of pose.arms.entries()) {
                assert.ok(distance(arm[4], last.arms[j][4]) < limit, [side, gait, i, j].join('/'));
            }
        }
    }
});

test('a tucked trailing heel clears the lead leg through hang and descends into one planted landing', () => {
    for (const side of ['e', 'w']) {
        const apex = clip('jump', side);
        for (const pose of apex.slice(2, 7)) {
            const [leading, trailing] = pose.legs.map(row => row[4]);
            assert.ok(leading[0] - trailing[0] > 8);
            assert.ok(leading[1] - trailing[1] > 3);
        }
        const launch = clip('takeoff', side), fall = clip('fall', side);
        assert.ok(launch.at(-1).follow > launch[1].follow);
        assert.ok(fall[3].follow > fall.at(-1).follow);
        for (const action of ['land', 'hard-landing']) {
            const poses = clip(action, side);
            assert.ok(poses[2].hip[1] > poses[0].hip[1]);
            for (const [i, pose] of poses.entries()) {
                if (i) assert.ok(distance(pose.hip, poses[i-1].hip) < (action === 'land' ? 9 : 12));
            }
        }
    }
});

test('every slide recovery keeps the pelvis moving continuously while the bracing palm releases', () => {
    for (const side of ['e', 'w']) for (const path of atlas.motion.slideExitClips) {
        const poses = clip(path, side);
        for (const [i, pose] of poses.entries()) {
            if (!i) continue;
            assert.ok(distance(pose.hip, poses[i-1].hip) < 6, path + ' ' + i);
            assert.ok((pose.runnerPalm ?? 0) <= poses[i-1].runnerPalm);
        }
    }
});

test('the sweater follows a different arc without changing the stride, registered gaze or contact timing', () => {
    for (const side of ['e', 'w']) for (const name of ['takeoff', 'jump', 'fall', 'land', 'hard-landing', 'slide-exit']) {
        const base = clip(name, side);
        const knit = clip(name, side, { slug: 'hannaneh' });
        const still = clip(name, side, { slug: 'hannaneh', reducedMotion: true });
        assert.ok(knit.some((pose, i) => pose.follow !== base[i].follow));
        for (const [i, pose] of knit.entries()) {
            for (const key of ['hip', 'head', 'arms', 'legs']) {
                assert.deepEqual(pose[key], base[i][key]);
                assert.deepEqual(pose[key], still[i][key]);
            }
            assert.ok(Math.abs(pose.follow) <= 1 && Math.abs(pose.flutter) <= 1);
            assert.equal(Math.abs(still[i].follow) + Math.abs(still[i].flutter), 0);
        }
    }
});

test('at 60 Hz, takeoff, first landing contact and return to running survive single and double jumps', () => {
    function trace(source) {
        const game = new DinoRunGame();
        game.context = { root: { dataset: {} }, app: { sessionState: 'playing' }, eventBus: { emit() {} } };
        game.environment = { reducedMotion: false };
        game.model = new RunnerUltimateModel(271);
        game.model.course = [];
        game.model.nextEncounter = Infinity;
        game.actor = { position: { x: 100, z: 0 }, forward: { x: 1, z: 0 }, speed: 0, grounded: true,
            airborne: false, jumpVelocity: 0, jumpForce: 6.5, motionState: 'idle' };
        game.avatar = new CanvasCharacterAvatar({ slug: source.meta.slug, image: {}, atlas: source, player: true, sideView: true });
        game.avatar.sync(game.actor, 0);
        const route = [], contacts = [];
        let previous;
        for (let i = 0; i < 240; i++) {
            game.fixedUpdate(1 / 60, { jump: i === 0 || i === 17 || i === 170, jumpHeld: i < 20 || (i >= 170 && i < 199) });
            const action = game.avatar.animator.animationName;
            const name = game.runnerFrameAt(1);
            if (game.model.body.launched || (previous !== action && ['land', 'hard-landing', 'run'].includes(action))) {
                assert.equal(name, source.animations[action].framesByDirection.e[0]);
                contacts.push(action);
            }
            previous = action;
            route.push([game.model.y, game.model.distance, game.model.playerBounds(), action, name]);
        }
        assert.deepEqual(contacts, ['takeoff', 'takeoff', 'hard-landing', 'run', 'takeoff', 'land', 'run']);
        return route;
    }
    assert.deepEqual(trace(atlas), trace(heliaAtlas));
});

test('the baked and articulated cast sample both gait changes at the nearest unlocked frame', () => {
    for (const slug of ['helia', 'hannaneh']) for (const direction of ['e', 'w']) {
        for (const action of ['walk', 'run-to-sprint', 'run-to-sprint-b']) {
            const [frameName, nextFrameName] = atlas.animations[action].framesByDirection[direction];
            const actor = { slug, animator: { animationName: action, direction }, atlas };
            const sample = { frameName, nextFrameName, progress: .5 };
            assert.equal(runnerFrame(actor, sample, 0, false), nextFrameName);
            assert.equal(runnerFrame(actor, sample, 0, true), frameName);
        }
    }
});
