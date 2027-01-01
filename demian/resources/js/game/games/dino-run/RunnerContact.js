import { runnerFloor } from '../../characters/motion/RunnerFloor.js';
import { CLASSIC_PRACTICE_CAST } from '../../characters/ReleaseCast.js';

export function runnerContact(name, grounded) {
    if (!grounded) return 0;
    return .94 - runnerFloor(name) / 96;
}

export function advanceSlide(depth, model, dt) {
    if (!model.grounded || model.status !== 'running') return 0;
    return Math.max(0, Math.min(1, depth + dt * (model.duck ? 8 : -6)));
}

export function runnerFrame(avatar, sample, depth, reduced) {
    const { frameName, nextFrameName, progress } = sample;
    if (!CLASSIC_PRACTICE_CAST.includes(avatar.slug) || reduced) return frameName;
    const action = avatar.animator.animationName;
    if (action === 'slide-enter' || /^slide-exit(?:-\d+)?$/.test(action)) {
        const { animations, motion } = avatar.atlas;
        const side = avatar.animator.direction === 'w' ? 'w' : 'e';
        let clip = action;
        if (action === 'slide-enter') {
            const index = animations[action]?.framesByDirection?.[side]?.indexOf(frameName);
            clip = motion?.slideExitClips?.[index] ?? 'slide-exit';
        }
        const rise = animations[clip]?.framesByDirection?.[side];
        const offset = Math.max(0, Math.min(1, depth)) - .5;
        const recovery = .5 - offset * (.75 + offset * offset);
        if (rise?.length === 10) return rise[Math.round(9 * recovery)];
    }
    const travel = /^(walk|tiptoe|run|run-start|run-to-sprint(?:-b)?|sprint|takeoff|fall|land|hard-landing|slide|crouch|recover|skid|turn)$/;
    if (avatar.animator.previousSample === null && /^(takeoff|land|hard-landing|run|sprint)$/.test(action)) return frameName;
    if (travel.test(action) && progress >= .5 && avatar.atlas.frames[nextFrameName]) return nextFrameName;
    return frameName;
}
