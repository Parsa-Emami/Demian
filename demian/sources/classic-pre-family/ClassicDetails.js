import { rallyOn } from './RallySettings.js';
import { stageFinish } from './StageSurface.js';

const bound = x => Math.max(-1, Math.min(1, x));
const turn = [0, -.42, -.9, .62, .24, 0];
const stop = [0, .61, .82, .24, -.23, -.12, 0, 0];

function key(values, phase) {
    const at = Math.max(0, Math.min(values.length - 1, phase));
    const index = Math.floor(at);
    const t = at - index;
    return values[index] + (values[Math.ceil(at)] - values[index]) * t;
}

export function details(pose, reduced = false) {
    const { phase = 0, flutter = 0, follow = 0 } = pose;
    const action = pose.actionKey ?? pose.action ?? '';
    const turning = action === 'turn';
    const brake = /(^|-)stop($|-)|^settle|^landing/.test(action);
    const time = phase * (action.startsWith('sprint') ? 1 : 1.4);
    const flow = turning ? key(turn,phase) : brake ? key(stop,time) : follow;
    const hem = turning ? key(turn,Math.max(0, (phase-1)*1.25)) : brake ? key(stop,time * .88) : flutter;
    const hair = reduced ? 0 : bound(flow * .68 + flutter * (brake ? .19 : .68));
    const cloth = reduced ? 0 : bound(hem * .77 + flutter * .23);
    const swing = reduced ? 0 : bound(.48 * flow + .52 * hem);
    return { hair, cloth, swing };
}

export function leftWrist(pose, arm) {
    return arm[1] === (pose.mirror ? -1 : 1);
}

export function grip(pose, arm, hannaneh = false) {
    const [, , , elbow, [x, y]] = arm;
    const angle = Math.atan2(elbow[0] - x, y - elbow[1]);
    const moving = pose.stepping || pose.inFlight || pose.tuck > 0;
    const size = hannaneh ? (pose.runner ? 1.38 : pose.frontal ? 1.075 : 1)
        : moving ? (pose.frontal ? 1 : .9) : .84;
    const width = hannaneh ? size : moving ? (pose.frontal ? 1.04 : .88) : .81;
    return { x, y, angle, size, width, watch: !hannaneh && leftWrist(pose,arm) };
}

export function pendant(pose, swing) {
    if (pose.rear) return null;
    const x = pose.view === 's' ? 96 : pose.view === 'se' ? 81 : 61;
    return { x, y: 152, angle: swing * (pose.view === 'e' ? .12 : .21) };
}

export function garment(pose, length, sleeve) {
    const weight = Math.max(0,Math.min(1,(length-2)/7));
    return weight * (sleeve ? 1 : .7) * (pose.fabric ?? pose.flutter ?? 0);
}

export function fabricLight(ctx, panel, x, y, radius, reversed, flow) {
    const mode = stageFinish(ctx);
    if ((mode !== 'cinema' && mode !== 'three') || !rallyOn('grade') || !rallyOn('roughness')) return;
    const spread = reversed ? -radius : radius;
    const shift = .09 * radius * bound(flow);
    const light = ctx.createLinearGradient(x - spread, y, x + spread, y + shift + radius * .15);
    light.addColorStop(0, '#ffb66d50');
    light.addColorStop(.21, '#ffb38e1c');
    light.addColorStop(.46, '#ffab9200');
    light.addColorStop(.74, '#2a1a4012');
    light.addColorStop(1, '#acbfff42');
    ctx.fillStyle = light;
    ctx.fill(panel);
}
