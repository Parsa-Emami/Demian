import { characterFrameWorldSize } from '../characters/CharacterVisualContract.js';
import { decodeContour } from './HeliaContours.js';
import { projectWorldPose } from './HeliaWorldPose.js';

const anchors = new WeakMap();
const toeOff = { walk: 16, run: 9, sprint: 8 };
const referenceTick = 4;
const maxSegmentLength = 20.94;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

export function worldInterval(atlas, sample) {
    let { frameName, nextFrameName, progress = 0 } = sample;
    if (atlas.frames[frameName]?.intermediateTo === nextFrameName && atlas.frames[frameName + '~']) {
        progress *= 2;
        if (progress < 1) nextFrameName = frameName + '~';
        else { frameName += '~'; progress--; }
    }
    return { frameName, nextFrameName, progress };
}

export function exposure(atlas, name) {
    const frame = atlas.frames[name];
    if (!frame || (!frame.neck && !(frame.face && frame.trim))) return null;
    const data = atlas.contours?.data;
    if (!data?.world) return null;
    const row = data.joints[data.world[name]];
    const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
    if (!row || !lateral) return null;
    if (atlas.contours.paintWorld && frame.neck) {
        const [x, y, side] = frame.neck;
        return { name, row, lateral, side, x: x / 16000, y: y / 16000 };
    }
    const { face, trim } = frame;
    if (!face || !trim) return null;
    return { name, row, lateral, side: face.side, x: (trim.x + face.x) / trim.w, y: (trim.y + face.y) / trim.h };
}

function reference(atlas, plant, support) {
    const { gait, heading } = plant;
    const frames = atlas.animations?.[gait]?.framesByDirection?.[heading];
    if (frames?.length !== 32) return;
    const name = frames[support * 16 + referenceTick];
    const frame = atlas.frames[name];
    if (!frame) return;
    if (anchors.has(frame)) return anchors.get(frame);
    const anchor = exposure(atlas, name);
    if (!anchor) return;
    const pose = projectWorldPose(decodeContour(anchor.row), name, anchor.lateral);
    const [a, b] = pose.legs;
    const leg = a[4][1] > b[4][1] ? a : b;
    const units = 160 / characterFrameWorldSize(atlas, atlas.display).frameWidth;
    const stride = atlas.motion?.locomotionProfile?.strideLengths?.[gait];
    if (!(stride > 0)) return;
    const projection = pose.frontal ? 0 : pose.view === 'e' ? 1 : Math.SQRT1_2;
    const lead = stride * projection * units * referenceTick / 32;
    const x = anchor.x * 160 + anchor.side * (leg[4][0] + lead);
    const pin = { x, units, sign: leg[1], rate: anchor.side * lead / referenceTick };
    anchors.set(frame, pin);
    return pin;
}

function place(pose, face, pin, travel, weight) {
    if (!pin) return;
    const leg = pose.legs.find(item => item[1] === pin.sign);
    if (!leg) return;
    const [, , root, knee, foot] = leg;
    const target = (pin.x - face.x - travel) * face.side;
    const offset = clamp(target - foot[0], -4, 4) * weight * weight * (3 - 2 * weight);
    if (Math.abs(offset) < .001) return;
    const dx = foot[0] - root[0], dy = foot[1] - root[1];
    const kx = knee[0] - root[0], ky = knee[1] - root[1];
    const length2 = dx * dx + dy * dy;
    if (length2 < 1) return;
    const longest = Math.max(Math.hypot(kx, ky), Math.hypot(dx - kx, dy - ky));
    const range = Math.sqrt(Math.max(dx * dx, length2 * (maxSegmentLength / longest) ** 2 - dy * dy));
    const shift = clamp(dx + offset, -range, range) - dx;
    foot[0] += shift;
    knee[0] += shift * (kx * dx + ky * dy) / length2;
    knee[1] += shift * (ky * dx - kx * dy) / length2;
}

export function fitFootPlant(pose, face, plant, atlas) {
    const end = toeOff[pose.action];
    if (!end || plant.gait !== pose.action) return;
    const support = pose.phase < 16 ? 0 : 1;
    const tick = pose.phase % 16;
    if (plant.entering && support !== plant.support) return;
    if (tick < end) {
        const pin = reference(atlas, plant, support);
        if (pin) {
            const travel = support === plant.support ? plant.distanceX * pin.units : tick * pin.rate;
            const load = plant.entering ? Math.min(1, tick / 1.5) : 1;
            place(pose, face, pin, travel, Math.min(load, (end - tick) / 1.5));
        }
    }
    if (tick > 13) {
        const heel = reference(atlas, plant, 1 - support);
        place(pose, face, heel, 0, (tick - 13) / 3);
    }
}
