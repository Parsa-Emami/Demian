import { drawBoundFrame, paintFrame, runnerFrames } from '../characters/CharacterFrame.js';
import { classicRunnerPose, hasRunnerExposure } from '../characters/motion/ClassicRunnerMotion.js';
import { fitHeliaRunner } from '../characters/motion/HeliaRunnerFit.js';
import { paintClimber } from './HeliaContours.js';
import { drawClassicRunner as drawBakedRunner } from './HeliaNocturne.js';

const atlases = new WeakMap();

function bind(art, name) {
    let frames = atlases.get(art);
    if (!frames) atlases.set(art, frames = new Map());
    if (frames.has(name)) return frames.get(name);
    if (!hasRunnerExposure(name)) return null;
    const frame = {};
    const phase = Number(/\d+$/.exec(name)[0]);
    frames.set(name, frame);
    runnerFrames.add(frame);
    paintFrame.set(frame, (ctx, texture, x, y, width, height, reducedMotion, state) => {
        const pose = fitHeliaRunner(classicRunnerPose(name, { state, reducedMotion }), name);
        pose.meshName = name;
        pose.phase = phase;
        pose.still = reducedMotion;
        pose.inFlight = /^(takeoff|jump|fall)$/.test(pose.action);
        pose.tuck = pose.standing ? 1 : 0;
        ctx.save();
        ctx.translate(x + width * .5, y + height * .94);
        ctx.scale(width / 160, height / 160);
        paintClimber(ctx, pose, texture);
        ctx.restore();
    });
    return frame;
}

export function drawClassicRunner(ctx, avatar, frame, name, x, y, width, height, state = avatar.state, reducedMotion = false) {
    const art = avatar.slug === 'helia' && avatar.atlas.classicRunner;
    const cell = art?.naturalWidth === 1920 && art.naturalHeight === 800 && typeof Path2D === 'function' && bind(art, name);
    if (cell) return drawBoundFrame(ctx, art, cell, x, y, width, height, reducedMotion, state);
    return drawBakedRunner(ctx, avatar, frame, name, x, y, width, height, state, reducedMotion);
}
