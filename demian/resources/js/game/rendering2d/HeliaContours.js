import { projectWorldPose } from './HeliaWorldPose.js';
import { paintTurnaround } from './HeliaTurnaround.js';

const ink = '#130f16';
const paths = new Map();
const blend = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const roll = angle => Math.abs(angle) > .66 ? angle - Math.sign(angle) * .46 : angle * .30;

export function decodeContour(row) {
    const point = i => [row[i] / 32, row[i + 1] / 32];
    const limb = i => [row[i], row[i + 1], point(i + 2), point(i + 4), point(i + 6), row[i + 8]];
    return {
        view: row[0], mirror: Boolean(row[1]), angle: row[2] / 1000, hip: point(3),
        arms: [limb(5), limb(14)], legs: [limb(23), limb(32)],
    };
}

export function paintContour(ctx, row, face, factor, combat, world) {
    const pose = decodeContour(row);
    const { angle, hip, view, arms, legs } = pose;
    const profile = view === 'e', rear = view.startsWith('n');
    const tilt = profile ? 1 : view.length === 2 ? .72 : 0;
    ctx.save();
    ctx.translate(face.x * factor, face.y * factor);
    const scale = face.scale * 2.25 * factor;
    ctx.scale(face.side * scale, scale);
    ctx.lineJoin = ctx.lineCap = 'round';
    function ramp(left, right, colors) {
        const g = ctx.createLinearGradient(left, 0, right, 0);
        colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
        return g;
    }
    function path(d, color, line, width = 1) {
        let p = paths.get(d);
        if (!p) {
            p = new Path2D(d);
            if (paths.size < 96) paths.set(d, p);
        }
        if (color) {
            ctx.fillStyle = color;
            ctx.fill(p);
        }
        if (line) {
            ctx.lineWidth = width;
            ctx.strokeStyle = line;
            ctx.stroke(p);
        }
    }
    const stroke = (d, color, width) => path(d, null, color, width);
    function box(x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    }
    function local(p, a, draw) {
        ctx.save();
        ctx.translate(...p);
        ctx.rotate(a);
        draw();
        ctx.restore();
    }
    function fabric(a, b, width, near, sleeve, outline) {
        local(a, Math.atan2(a[0] - b[0], b[1] - a[1]), () => {
            ctx.scale(width / 7, Math.max(.32, Math.hypot(b[0] - a[0], b[1] - a[1]) / 20));
            const cut = sleeve
                ? 'M-6 0 Q-6 -5 0 -5 Q6 -5 6 0 Q7.6 9 5.4 14 L6.5 17 Q6 23 0 24 Q-6 23 -6 19 L-5 16 Q-7.5 10 -6 0Z'
                : 'M-6 0 Q-6 -5 0 -5 Q6 -5 6 0 C7 6 6 11 7 15 L5.8 17 L6.8 20 Q4 24 0 24 Q-5 24 -6.5 20 L-5.8 18 L-7 16 Q-7 6 -6 0Z';
            if (outline) return path(cut, ink, ink, 2.2);
            const colors = near ? sleeve ? ['#694b41','#35282a','#241f24','#17151d','#302733']
                : ['#785547','#433435','#322b2f','#26222a','#1a1820','#39333b']
                : ['#473436','#2e252a','#211c23','#13111a','#231d25'];
            path(cut, ramp(-7, 7, colors));
            path('M-6 16 Q-2 15 3 6 Q-2 16 -6 18 M6 18 Q2 16 0 17 Q4 17 6 21', '#100f1a9c');
            path('M-5 12 Q-2 8 -1 4 Q-2 11 -5 13 M-6 19 L0 16 L-4 19', near ? '#b087705e' : '#6950764d');
            if (near) stroke('M-5.7 1 Q-6.7 7 -6.1 10', '#ffbc8496', .7);
            if (!sleeve) {
                stroke('M-4.8 2 Q-5.7 9 -5.2 14', '#21191d', .56);
                stroke('M-2 19 Q2 18 5 15', '#8d70664d', .64);
            }
        });
    }
    function shoe(pos, turn, near, sign) {
        local(pos, turn, () => {
            if (!tilt && sign < 0) ctx.scale(-1, 1);
            const toe = 6.4 + tilt * 5.2;
            path('M-6 2 L-5 -4 L4 -4 L6 -.5 Q' + toe + ' 0 ' + toe + ' 3 V6 H-6Z',
                ramp(-5, toe, ['#302635','#1c1822','#674c45','#29222c']), ink, 1.55);
            box(-5.6, 3.2, toe + 5.6, 2.7, '#151420');
            box(-5, 4.1, toe + 4.5, .85, near ? '#96796b' : '#584747');
            box(-4, 5, 3, .7, '#423039');
            if (view !== 'n') {
                box(toe - 5.6, 1.1, 3.8, .9, near ? '#f6c193' : '#a58576');
                stroke('M0 -3 L4 -2 M1 -1 L5 0', '#b69b8a', .73);
            }
        });
    }
    function leg([z, sign, root, joint, foot, turn]) {
        const near = z >= 0 || !tilt;
        shoe(foot, turn / 1000, near, sign);
        for (const outline of [true, false]) {
            fabric(root, joint, 7.3, near, false, outline);
            fabric(joint, blend(joint, foot, .83), 7.12, near, false, outline);
        }
        local(foot, turn * .00036, () => {
            path('M-7 -4 Q-5 -1 6 -3 L5 -.6 Q1 .5 -6 -.5Z', '#211b22');
            stroke('M-6 -3 Q-4 -1 0 -2', '#836256', .78);
        });
    }
    function arm([z, , shoulder, elbow, hand, watch]) {
        const near = z >= 0 || !tilt;
        const cuff = blend(elbow, hand, .53);
        const turn = Math.atan2(elbow[0] - hand[0], hand[1] - elbow[1]);
        for (const outline of [true, false]) {
            fabric(shoulder, elbow, 4.68, near, true, outline);
            fabric(elbow, cuff, 4.45, near, true, outline);
        }
        local(hand, turn, () => {
            glove(near, watch);
        });
    }
    function glove(near, watch) {
        const skin = near ? ['#ef8c55','#ffcf98','#ed945b','#a84e39'] : ['#cd7445','#f8aa6a','#b15838','#8e4934'];
        path('M-2.6 -7 L2.6 -7 L3.2 1 Q3 5 -1.5 3.8 L-3.1 1.8Z', ramp(-3, 3.4, skin), ink, 1.15);
        path('M-2.7 -1 Q-4.4 2 -2 2 L-.4 .2', near ? '#f9ba82' : '#d87b4c', '#773329', .8);
        stroke('M1 3 L1 2 M2.35 2.4 L2.3 1.5', '#983f32', .51);
        if (watch) {
            box(-3.5, -5, 7, 3.4, '#161724');
            box(-1.9, -5.2, 3.9, 3.8, '#d7bd99');
            box(-1.3, -4.6, 2.8, 2.6, '#2b2838');
            box(-1, -4.4, 1, 1, '#fff3d4');
        }
        path('M-4.3 -8 L4.2 -8 L3.9 -5.6 Q0 -4.8 -4 -5.8Z', '#342935', ink, .8);
        stroke('M-3.9 -7 L-.7 -6.5', '#8e6255', .75);
    }
    function torso() {
        local(hip, angle, () => {
            ctx.scale(profile ? .87 : 1, Math.hypot(...hip) / 27);
            path('M-9 -.4 Q-9 -8 -11 -15 Q-13 -24 -5 -26 L6 -26 Q13 -25 11.6 -16 Q9 -7 9.4 -1 Q2 2 -9 -.4Z',
                ramp(-11, 12, ['#705145','#392d30','#2c252c','#1d1922','#392c32']), ink, 1.55);
            for (let x = -8; x <= 8; x += 2) {
                stroke('M' + x + ' -20 q.7 8 -.4 14', '#cf9d7e47', .5);
            }
            path('M-9 -8 L-2 -10 L-8 -6 L5 -8 L-4 -4 H-9Z', '#16151e');
            path('M-10 -1 L-12 5 Q-4 8 0 7 Q4 8 12 5 L10 -1Z', ramp(-12, 12, ['#5b4545','#362b35','#271f2b','#241e28']));
            stroke('M-10 5 L-5 0 M7 1 L11 4', '#826153', .72);
            const front = tilt * 7.6;
            if (!rear) local([front, 0], 0, () => {
                ctx.scale(1 - tilt * .55, 1);
                path('M-5.5 -31 H4 L6 -24 Q4 -22 2 -21 L1 -18 L-2 -21 Q-6 -22 -6 -24Z',
                    ramp(-6, 6, ['#bd633e','#ffbd82','#ffca92']), ink, .87);
                stroke('M-5 -25 L.6 -22 L4.5 -25', '#4b2a25', .8);
                path('M-1 -22 l1 2.6 1 -2.6 -1 -.6Z', '#ffdd91', '#633f27', .5);
                box(.4, -18, 2, 9.5, '#14111b');
                for (const y of [-17, -14, -11]) box(.8, y, 1.2, .95, '#ceaa8f');
                stroke('M1 -.5 L1 7', '#171219', .9);
            });
            path('M-10 -5 Q0 -4 10 -5 L10 -.4 Q0 .6 -10 -.4Z', '#19121b', ink, .85);
            for (const x of [-9, -6, 5, 8]) box(x, -4.5, 1.5, 4.5, '#594344');
            if (!rear) local([front, -2.4], 0, () => {
                ctx.scale(1 - tilt * .52, 1);
                box(-3.6, -2.5, 7.2, 5, '#bfafa2');
                box(-2.8, -1.6, 5.6, 3.2, '#201a23');
                box(-3.4, -2.3, 5.6, .75, '#fff4d8');
                box(-2.6, -.4, 2.6, .85, '#ece0cf');
            });
        });
    }
    function head() {
        local([0, 0], roll(angle), () => {
            const [sx, sy, w, h, ax, ay] = face.source;
            const unit = .93 / 2.25;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(face.image, sx, sy, w, h, -ax * unit, -ay * unit - 2.54, w * unit, h * unit);
        });
    }
    if (world) {
        const adjusted = projectWorldPose(pose, world.name, world.lateral);
        paintTurnaround(ctx, adjusted, world.art, { path, stroke, ramp, box, local, shoe, glove, head });
        ctx.restore();
        return;
    }
    const behind = a => a[0] < 0 && tilt;
    arms.filter(behind).forEach(arm);
    legs.sort((a, b) => a[0] - b[0]).forEach(leg);
    torso();
    if (combat) head();
    arms.filter(a => !behind(a)).forEach(arm);
    if (!combat) head();
    ctx.restore();
}
