export function runnerContact(name, grounded) {
    if (!grounded) return 0;
    const stride = /^side_(run|sprint)_[ew]_(\d+)$/.exec(name);
    let sole = 180;
    if (stride) {
        const phase = Number(stride[2]) % 16;
        if (phase >= 11 && phase <= 13) sole = 176;
        else if (phase === 10 || phase === 14 || (phase === 9 && stride[1] === 'sprint')) sole = 178;
    }
    return .94 - sole / 192;
}

export function advanceSlide(depth, model, dt) {
    if (!model.grounded || model.status !== 'running') return 0;
    return Math.max(0, Math.min(1, depth + dt * (model.duck ? 8 : -6)));
}

export function runnerFrame(avatar, sample, depth, reduced) {
    const { frameName, nextFrameName, progress } = sample;
    if (avatar.slug !== 'helia' || reduced) return frameName;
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
    const travel = /^(run|run-start|sprint|takeoff|fall|land|hard-landing|slide|crouch)$/;
    if (travel.test(action) && progress >= .5 && avatar.atlas.frames[nextFrameName]) return nextFrameName;
    return frameName;
}
