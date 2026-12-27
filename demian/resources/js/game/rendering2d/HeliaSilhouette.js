const clamp = n => Math.max(0, Math.min(1, n));
const blend = (a,b,t) => a + (b-a) * t;

export function guardArm(arm) {
    const [depth, sign, shoulder, elbow, wrist, tag] = arm;
    const dx = wrist[0] - shoulder[0], dy = wrist[1] - shoulder[1];
    const reach = Math.hypot(dx, dy);
    const fold = clamp((20 - reach) / 11);
    if (!fold) return arm;
    const weight = fold * fold * (3 - 2 * fold);
    const bend = Math.sqrt(Math.max(0, 13.4 ** 2 - .25 * reach ** 2));
    const direction = Math.atan2(-dy, Math.max(9, dx)) - .36 * weight;
    const x = shoulder[0] + .5 * dx + Math.sin(direction) * bend;
    const y = shoulder[1] + .5 * dy + Math.cos(direction) * bend;
    return [depth, sign, shoulder, [blend(elbow[0], x, weight), blend(elbow[1], y, weight)], wrist, tag];
}

function fabricMotion(pose) {
    const { actionKey: action, phase: tick } = pose;
    const fitted = { ...pose };
    if (pose.still) return fitted;
    if (action === 'combat-idle' || action === 'guard-idle') {
        const cycle = tick * Math.PI / 4;
        fitted.follow = .16 * Math.sin(cycle);
        fitted.flutter = .08 * (1 - Math.cos(cycle));
        return fitted;
    }
    if (action === 'forward' || action === 'backward' || action === 'vertical') {
        const t = clamp(tick / 11);
        const lift = Math.sin(t * Math.PI);
        const drift = action === 'vertical' ? 0 : action === 'backward' ? -.48 : .48;
        fitted.follow = lift * (.52 * Math.cos(t * Math.PI) + drift);
        fitted.flutter = lift * (.42 + .38 * t);
        return fitted;
    }
    return fitted;
}

export function dressPose(pose) {
    if (pose.action === 'arena') {
        if (!/^(combat-|guard-idle|ready|start-|walk-to-|run-to-|settle|jump$|vertical|forward|backward|landing|recovery)/.test(pose.actionKey)) return pose;
        const fitted = fabricMotion(pose);
        fitted.arms = pose.arms.map(guardArm);
        return fitted;
    }
    if (!pose.tuck || pose.view === 'e') return pose;
    const closed = pose.tuck ** 2 * (3 - 2 * pose.tuck);
    const width = pose.frontal ? 9.3 : 8.45;
    const legs = pose.legs.map(([d,s,a,b,c,r]) => {
        const dx = (pose.hip[0] + (pose.rear ? -s : s) * width - c[0]) * closed;
        return [d, s, a, [b[0] + dx * .5, b[1]], [c[0] + dx, c[1]], r];
    });
    return { ...pose, legs };
}
