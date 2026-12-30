import { runnerSlidePose } from '../../rendering2d/HeliaRunnerArms.js';

const scale = 160 / 96;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const walk = [8,8,9,1,0,2,2,1,-1,3,2,2,-5,-4,-10,-18, 11,11,9,6,3,4,4,5,6,-8,-7,-6,-8,-9,-10,-13];
const east = {
    walk,
    run: [22,20,-1,-1,-3,-8,-12,-25,-29,-31,-40,-41,16,20,20,21,
        22,25,-8,-7,-7,-9,-12,-27,-32,-33,-38,-39,15,22,21,22],
    sprint: [23,25,-14,-13,-17,-32,-36,-53,-58,-65,4,9,15,23,24,19,
        18,19,-22,-23,-28,-33,-31,-54,-62,-66,-73,24,28,32,29,15],
    takeoff: [9,-6,-9,-12,-12,-11],
    jump: [-11,-12,-6,-7,-7,-6,-4,-2],
    fall: [-2,0,26,27,27,26,16,13],
    land: [13,15,16,17,17,13,23,22],
    'hard-landing': [13,13,13,15,17,17,25,22],
    'run-to-sprint': [22,21,20,22,22,23],
    'run-to-sprint-b': [22,23,22,19,18,18],
};
const west = {
    walk,
    run: [29,28,10,8,5,-3,-8,-15,-21,-23,27,26,28,31,31,31,
        34,34,7,1,5,-4,-7,-20,-26,-25,22,27,29,32,31,29],
    sprint: [36,32,9,7,4,-1,1,-48,-48,-51,29,30,33,47,48,39,
        38,30,7,7,2,2,5,-54,-52,-53,42,47,46,46,44,38],
    takeoff: [12,3,-1,-11,-8,1],
    jump: [1,-2,-6,-7,-7,-6,-4,-2],
    fall: [-2,0,26,27,27,28,14,12],
    land: [12,12,13,14,14,11,29,29],
    'hard-landing': [12,12,12,12,13,14,28,29],
    'run-to-sprint': [29,31,32,33,36,36],
    'run-to-sprint-b': [34,34,32,36,37,38],
};

function plant(pose, name, tick) {
    let { action } = pose;
    const tracks = pose.mirror ? west : east;
    if (action === 'walk' && !name.includes('v169')) tick *= 2;
    if (action === 'dash') {
        action = 'sprint';
        tick *= 4;
    }
    if (action.startsWith('slide-exit')) {
        if (tick < 7) return null;
        return [0, tracks.run[0], (tick - 6) / 3];
    }
    if (tick === 5 && (action === 'run-start' || action === 'turn') ||
        tick === 7 && (action === 'recover' || action === 'stumble')) return [0, tracks.run[0], 1];
    const pin = tracks[action]?.[tick];
    if (pin === undefined) return null;
    if (action === 'walk') return [tick >= 16 ? 1 : 0, pin, 1];
    if (action === 'run' || action === 'sprint') {
        const exchange = action === 'run' && !pose.mirror ? 12 : action === 'sprint' && !pose.mirror && tick >= 16 ? 11 : 10;
        return [Number((tick >= 16) !== (tick % 16 >= exchange)), pin, 1];
    }
    return [Number(action === 'run-to-sprint-b'), pin, 1];
}

function strideReach(root, ankle) {
    return Math.sqrt(Math.max(0, 41.98 ** 2 - (ankle[1] - root[1]) ** 2));
}

function fitLeg([depth, sign, root, knee, ankle, pitch], drive, shift) {
    const hip = [root[0] + drive, root[1]];
    const reach = strideReach(root, ankle);
    const foot = [clamp(ankle[0] + shift, hip[0] - reach, hip[0] + reach), ankle[1]];
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1];
    const length = Math.max(.001, Math.hypot(dx, dy));
    const along = (foot[0] + hip[0]) * .5;
    const height = (foot[1] + hip[1]) * .5;
    const preferred = [knee[0] + (foot[0] - ankle[0] + drive) * .5, knee[1]];
    const valid = [hip, foot].every(([x,y]) => {
        const distance = Math.hypot(preferred[0] - x, preferred[1] - y);
        return distance > 8 && distance < 21.01;
    });
    if (valid) return [depth, sign, hip, preferred, foot, pitch];
    const offset = radius => Math.sqrt(Math.max(0, radius * radius - length * length / 4));
    const bend = clamp(((preferred[0] - along) * dy - (preferred[1] - height) * dx) / length, offset(8.1), offset(21));
    const joint = [along + bend * dy / length, height - bend * dx / length];
    return [depth, sign, hip, joint, foot, pitch];
}

function support(pose, [index, pin, weight]) {
    const [, , root, , ankle, roll] = pose.legs[index];
    const pitch = roll / 1000;
    const sole = 3.3 + clamp(pitch * 5, -1, 1) * 8.7;
    const contact = ankle[0] + sole * Math.cos(pitch) - 6.85 * Math.sin(pitch);
    const shift = (pin * scale / 2 - contact) * weight;
    const reach = strideReach(root, ankle);
    const dx = ankle[0] + shift - root[0];
    const drive = clamp(dx - clamp(dx, -reach, reach), -8, 8);
    const legs = pose.legs.map((row, i) => i === index || drive ? fitLeg(row, drive, i === index ? shift : 0) : row);
    if (!drive) return { ...pose, legs };
    const hip = [pose.hip[0] + drive, pose.hip[1]];
    const x = pose.collar[0] - hip[0], y = hip[1] - pose.collar[1];
    return { ...pose, hip, legs, axis: Math.hypot(x, y), angle: Math.atan2(x, y) };
}

function slideArms(pose, name) {
    const center = 48 + (pose.mirror ? -1 : 1) * pose.head.center;
    const sample = runnerSlidePose(name, { trim: { x: 0, y: pose.head.top + 90 } }, center);
    if (!sample || sample.step === 9) return pose;
    const point = ([x, y]) => [(x - 48) * scale, (y - 90) * scale];
    const arms = [sample.rear, sample.front].map(({ shoulder, elbow, hand }, i) => {
        const [depth, sign, , , , tag] = pose.arms[i];
        const wrist = point(hand);
        wrist[1] = Math.min(-5.3, wrist[1]);
        return [depth, sign, point(shoulder), point(elbow), wrist, tag];
    });
    return { ...pose, arms, runnerPalm: sample.open };
}

export function bracePalm(open) {
    const tip = 4 + 6.6 * open;
    return {
        outline: 'M-3 -6H3L3.3 -2Q' + tip + ' -1 ' + tip + ' 2.7Q' + (tip - .4) + ' 4.6 -3 3.7Q-5.2 1.3 -3 -2.5Z',
        crease: 'M-3 -1Q-.5 -2 1 .6L3 1M.5 3.8V2.1M' + (tip - 2) + ' 3.8V2.1',
    };
}

export function fitHeliaRunner(pose, name = pose.key) {
    if (!pose.runner || pose.heliaFitted || !name) return pose;
    const tick = Number(/(\d+)$/.exec(name)?.[1]);
    if (!Number.isInteger(tick)) return pose;
    const pin = plant(pose, name, tick);
    let fitted = pin ? support(pose, pin) : pose;
    if (pose.action.startsWith('slide')) fitted = slideArms(fitted, name);
    return { ...fitted, heliaFitted: true };
}
