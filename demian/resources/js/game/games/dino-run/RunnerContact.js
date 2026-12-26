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
        const clip = action === 'slide-enter' ? 'slide-exit' : action;
        const rise = avatar.atlas.animations[clip]?.framesByDirection?.e;
        const t = depth * depth * (3 - 2 * depth);
        if (rise?.length === 10) return rise[Math.round(9 * (1 - t))];
    }
    const travel = /^(run|run-start|sprint|takeoff|fall|land|hard-landing|slide|crouch)$/;
    if (travel.test(action) && progress >= .5 && avatar.atlas.frames[nextFrameName]) return nextFrameName;
    return frameName;
}
