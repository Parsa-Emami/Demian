import { Euler } from 'three/src/math/Euler.js';
import { Matrix4 } from 'three/src/math/Matrix4.js';
import { Quaternion } from 'three/src/math/Quaternion.js';
import { Vector3 } from 'three/src/math/Vector3.js';

export const sheetHeight = 396;
export const shoulder = 31;
export const hip = 16;
export const joints = [
    ['hips', -1, 0, 221, 0],
    ['chest', 0, 0, 215, 0],
    ['head', 1, 0, 141, 0],
];
for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'Right' : 'Left';
    const id = joints.length;
    joints.push(['arm' + suffix, 1, side * shoulder, 159, 0],
        ['forearm' + suffix, id, side * 43, 194, 0],
        ['thigh' + suffix, 0, side * hip, 239, 0],
        ['shin' + suffix, id + 2, side * 22, 303, 0],
        ['foot' + suffix, id + 3, side * 25, 371, 0]);
}

const pi = Math.PI;
export const headingAngle = { s: 0, se: pi / 4, e: pi / 2, ne: 3 * pi / 4, n: pi, nw: -3 * pi / 4, w: -pi / 2, sw: -pi / 4 };

export class HeliaRig {
    constructor(skeleton = joints) {
        this.palette = new Float32Array(skeleton.length * 16);
        this.bones = skeleton.map(([name, parent, x, y, z]) => {
            const origin = new Vector3(x, sheetHeight - y, z);
            const offset = origin.clone();
            if (parent >= 0) {
                const [, , px, py, pz] = skeleton[parent];
                offset.sub(new Vector3(px, sheetHeight - py, pz));
            }
            return { name, parent, origin, offset, world: new Matrix4(), local: new Matrix4(),
                inverse: new Matrix4().makeTranslation(-x, y - sheetHeight, -z),
                rotation: new Quaternion() };
        });
        this.euler = new Euler(0, 0, 0, 'YXZ');
        this.temp = new Matrix4();
    }

    pose(phase, travel = 0, bank = 0, lift = 1, motion = 1, action = null) {
        const breath = Math.sin(phase) * motion;
        const trail = Math.sin(phase - .85) * motion;
        const glide = travel * lift;
        const crouch = action?.crouch ?? 0;
        const flourish = action?.flourish ?? 0;
        const wave = action?.wave ?? 0;
        const jump = action?.jump ?? 0;
        const b = this.bones;
        const e = this.euler;
        if (action?.grounded) {
            const stride = action.stride ?? phase;
            const gait = travel * (1 - crouch) * (1 - jump);
            const twist = Math.sin(stride) * gait;
            b[0].rotation.setFromEuler(e.set(0, .105 * twist, -.026 * twist));
            b[1].rotation.setFromEuler(e.set(.014 * breath + .18 * gait + .52 * crouch, -.21 * twist, .063 * bank));
            b[2].rotation.setFromEuler(e.set(-.128 * gait - .38 * crouch - .012 * breath, .086 * twist, -.045 * bank));
            for (let i = 3; i < b.length; i += 5) {
                const side = i === 3 ? -1 : 1;
                const swing = side * twist;
                const reach = flourish + (side < 0 ? wave : 0);
                const recovery = Math.max(0,side * Math.cos(stride)) ** 2 * gait;
                const thigh = -.11 * gait - .67 * swing - .43 * recovery - .91 * crouch - .34 * jump;
                const knee = .18 * gait + 1.04 * recovery + 1.82 * crouch + .66 * jump;
                b[i].rotation.setFromEuler(e.set(.04 + .54 * swing + .25 * gait - 1.1 * crouch, -.14 * side,
                    side * (.05 + .12 * gait + 1.72 * reach + .36 * jump + .018 * trail)));
                b[i+1].rotation.setFromEuler(e.set(-.14 - .92 * gait - .48 * reach, 0,
                    side * (reach * (.88 + .25 * Math.sin(phase*5)) - .045)));
                b[i+2].rotation.setFromEuler(e.set(thigh,side * .045,0));
                b[i+3].rotation.setFromEuler(e.set(knee,0,0));
                b[i+4].rotation.setFromEuler(e.set(-thigh-knee+.56*recovery+.13*jump,.04*side,0));
            }
        } else {
            b[0].rotation.setFromEuler(e.set(.025 * lift + .061 * glide, -.052 * lift, bank * .09));
            b[1].rotation.setFromEuler(e.set(.015 * breath + .09 * glide + .68 * crouch, .10 * lift, bank * .045));
            b[2].rotation.setFromEuler(e.set(-.025 * lift - .112 * glide - .02 * trail - .42 * crouch, -.048 * lift, -.048 * bank - .022 * trail));
            for (let i = 3; i < b.length; i += 5) {
                const side = i === 3 ? -1 : 1;
                const swing = side * trail;
                const reach = flourish + (side < 0 ? wave : 0);
                b[i].rotation.setFromEuler(e.set(.03 + lift * (.17 + side * .14 + swing * .09) + glide * .42 - crouch * 1.21 - reach * .12,
                    -side * .14, side * (.18 * lift + .14 * glide + .03 * breath + 1.72 * reach + .29 * jump) - .08 * bank));
                b[i + 1].rotation.setFromEuler(e.set(-.15 - .17 * lift + .08 * swing - .47 * reach, 0, side * (reach * (.88 + .25 * Math.sin(phase * 5)) - .06)));
                b[i + 2].rotation.setFromEuler(e.set(-lift * (.14 + side * .19 + swing * .051) + glide * .26 - .91 * crouch - .18 * jump, side * .07, -side * .019 * lift));
                b[i + 3].rotation.setFromEuler(e.set(lift * (.33 - side * .12 + .08 * trail) + .28 * glide + 1.82 * crouch + .43 * jump, 0, side * .06 * lift));
                b[i + 4].rotation.setFromEuler(e.set(.21 * lift + .07 * breath - .91 * crouch, .065 * side, 0));
            }
        }
        for (let i = 0; i < b.length; i++) {
            const bone = b[i];
            bone.local.makeRotationFromQuaternion(bone.rotation).setPosition(bone.offset);
            if (bone.parent >= 0) bone.world.multiplyMatrices(b[bone.parent].world, bone.local);
            else bone.world.copy(bone.local);
            this.temp.multiplyMatrices(bone.world, bone.inverse).toArray(this.palette, i * 16);
        }
        if (action?.grounded) {
            const floor = Math.min(this.palette[7 * 16 + 13], this.palette[12 * 16 + 13]);
            for (let i=0; i<b.length; i++) this.palette[i * 16 + 13] -= floor;
        }
        return this.palette;
    }
}
