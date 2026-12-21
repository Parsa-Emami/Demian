import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { createCanvas, Path2D, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');
export { createCanvas };
const art = fileURLToPath(new URL('../../sources/helia-v1619/', import.meta.url));
const heads = Object.fromEntries(await Promise.all(readdirSync(art).filter(f => f.endsWith('.webp'))
    .map(async f => [f.replace('.webp', ''), await loadImage(art + f)])));
const ink = '#100d18';
const warm = '#f9ba82';
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function headRoll(angle) {
    return Math.abs(angle) > .66 ? angle - Math.sign(angle) * .46 : angle * .30;
}

export function paint(ctx, pose, faceOnly = false) {
    const { angle, hip, neck, face, view, arms, legs } = pose;
    const profile = view === 'e';
    const rear = view.startsWith('n');
    const diag = view.length === 2;
    const tilt = profile ? 1 : diag ? .72 : 0;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    if (pose.mirror) {
        ctx.translate(160, 0);
        ctx.scale(-1, 1);
    }
    function ramp(left, right, colors) {
        const g = ctx.createLinearGradient(left, 0, right, 0);
        colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
        return g;
    }
    function path(d, color, line, width = 1.2) {
        const p = new Path2D(d);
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
    function fiber(a, b, width, near, sleeve, outline) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        local(a, Math.atan2(a[0] - b[0], b[1] - a[1]), () => {
            ctx.scale(width / 7, Math.max(.32, length / 20));
            const cloth = near
                ? (sleeve ? ['#6c4a42','#3e3236','#29212a','#1a161e','#362837']
                    : ['#765448','#4b3b40','#382d36','#27212c','#181622','#3c3243'])
                : ['#4c3738','#302734','#221c27','#15121c','#1c1721'];
            const cut = 'M-6 0 Q-6 -5 0 -5 Q6 -5 6 0 C8 7 6.5 9 7 12 L6 15 L7 18 Q6 24 0 24 Q-6 24 -6.5 20 L-7 17 L-6 15 Q-8 9 -6 0Z';
            if (outline) return path(cut, ink, ink, 2.8);
            path(cut, ramp(-7, 7, cloth));
            path('M-6 16 Q-3 15 3 6 Q-2 16 -6 18 M6 18 Q2 16 0 17 Q4 17 6 21', '#100f1a9c');
            path('M-5 12 Q-2 8 -1 4 Q-2 11 -5 13 M-6 19 L0 16 L-4 19', near ? '#b087705e' : '#6950764d');
            if (near) stroke('M-5.8 1 Q-7 6 -6.2 9', '#ffbc8496', .8);
        });
    }
    function shoe(pos, roll, near, sign) {
        local(pos, roll, () => {
            if (!profile && !diag && sign < 0) ctx.scale(-1, 1);
            const toe = 6.4 + tilt * 5.2;
            path('M-6 2 L-5 -4 L4 -4 L6 -.5 Q' + toe + ' 0 ' + toe + ' 3 V6 H-6Z',
                ramp(-5, toe, ['#302635','#1c1822','#674c45','#29222c']), ink, 1.7);
            box(-5.6, 3.2, toe + 5.6, 2.7, '#151420');
            box(-5, 4.1, toe + 4.5, 1, near ? '#8a6e63' : '#584747');
            box(-4, 5, 3, .7, '#423039');
            if (!rear || diag) {
                box(toe - 5.6, 1.1, 3.8, 1, near ? '#f6c193' : '#a58576');
                stroke('M0 -3 L4 -2 M1 -1 L5 0', '#b69b8a', .8);
            }
        });
    }
    function leg([z, sign, root, joint, foot, roll]) {
        const near = z >= 0 || !tilt;
        shoe(foot, roll, near, sign);
        for (const outline of [true, false]) {
            fiber(root, joint, 7.7, near, false, outline);
            fiber(joint, mix(joint, foot, .83), 7.1, near, false, outline);
        }
        local(foot, roll * .36, () => {
            path('M-7 -4 Q-5 -1 6 -3 L5 -.6 Q1 .5 -6 -.5Z', '#211b22');
            stroke('M-6 -3 Q-4 -1 0 -2', '#836256', .93);
        });
    }
    function arm([z, sign, shoulder, mid, hand, watch]) {
        const near = z >= 0 || !tilt;
        const cuff = mix(mid, hand, .55);
        const turn = Math.atan2(mid[0] - hand[0], hand[1] - mid[1]);
        for (const outline of [true, false]) {
            fiber(shoulder, mid, 5.25, near, true, outline);
            fiber(mid, cuff, 5, near, true, outline);
        }
        local(hand, turn, () => {
            const skin = near ? ['#ef8c55','#ffcf98','#ed945b','#a84e39'] : ['#cd7445','#f8aa6a','#b15838','#8e4934'];
            path('M-3 -7 L3 -7 L3.7 1 Q3 5 -1.5 4 L-3.5 2Z', ramp(-3, 3.4, skin), ink, 1.35);
            path('M-3 -1 Q-5 2 -2 2 L-.4 .2', near ? warm : '#d87b4c', '#773329', .8);
            stroke('M1 3 L1 2 M2.5 2.4 L2.4 1.5', '#983f32', .54);
            if (watch) {
                box(-3.9, -5, 7.8, 3.4, '#161724');
                box(-1.9, -5.2, 3.9, 3.8, '#d7bd99');
                box(-1.3, -4.6, 2.8, 2.6, '#2b2838');
                box(-1, -4.4, 1, 1, '#fff3d4');
            }
            path('M-4.8 -8 L4.6 -8 L4.2 -5.6 Q0 -4.8 -4.2 -5.8Z', '#342935', ink, .8);
            stroke('M-4 -7 L-.7 -6.5', '#8e6255', .75);
        });
    }
    function torso() {
        local(hip, angle, () => {
            const h = Math.hypot(neck[0] - hip[0], neck[1] - hip[1]);
            ctx.scale(profile ? .87 : 1, h / 27);
            path('M-10 -.4 Q-11 -7 -12 -16 Q-15 -25 -5 -26 L6 -26 Q13 -25 12 -17 L10 -1 Q2 2 -10 -.4Z',
                ramp(-12, 12, ['#624840','#362b32','#2c252c','#201923','#392c32']), ink, 1.9);
            for (let x = -9; x < 11; x += 2) {
                stroke('M' + x + ' -20 q.7 8 -.4 14', '#a681703a', .6);
            }
            path('M-11 -8 L-2 -10 L-9 -6 L5 -8 L-4 -4 H-10Z', '#16151e');
            path('M-11 -1 L-12 5 Q-4 8 0 7 Q4 8 12 5 L11 -1Z', ramp(-12, 12, ['#5b4545','#362b35','#271f2b','#241e28']));
            stroke('M-10 5 L-5 0 M7 1 L11 4', '#826153', .85);
            const front = tilt * 7.7;
            local([front, 0], 0, () => {
                if (rear) return;
                ctx.scale(1 - tilt * .55, 1);
                path('M-6 -29 H5 L6 -24 Q4 -22 2 -21 L1 -18 L-2 -21 Q-6 -22 -6 -24Z',
                    ramp(-6, 6, ['#bd633e','#ffbd82','#ffca92']), ink, 1);
                stroke('M-5 -25 L.6 -22 L4.5 -25', '#4b2a25', .9);
                path('M-1 -22 l1 2.6 1 -2.6 -1 -.6Z', '#ffdd91', '#633f27', .5);
                box(.4, -18, 2, 9.5, '#14111b');
                for (const y of [-17, -14, -11]) box(.8, y, 1.2, .95, '#ceaa8f');
                stroke('M1 -.5 L1 7', '#171219', .9);
            });
            path('M-11 -5 Q0 -4 11 -5 L11 -.4 Q0 .6 -11 -.4Z', '#19121b', ink, 1);
            for (const x of [-9, -6, 5, 8]) box(x, -4.5, 1.8, 4.5, '#594344');
            if (!rear) {
                local([front, -2.4], 0, () => {
                    ctx.scale(1 - tilt * .52, 1);
                    box(-4.3, -2.8, 8.6, 5.6, '#b8a598');
                    box(-3.3, -1.8, 6.6, 3.6, '#201a23');
                    box(-4, -2.6, 6, .9, '#fff4d8');
                    box(-3, -.5, 3, 1, '#ece0cf');
                });
            }
        });
    }
    function head() {
        const roll = headRoll(angle);
        local(neck, roll, () => {
            const width = profile ? 49 : 51;
            const x = -width / 2 - (profile ? 2 : 0);
            const y = -36.3;
            ctx.drawImage(heads[face], x, y, width, 43);
            if (pose.blink && !rear) {
                const eyes = profile ? [[10.8,-10.9,3.55]] : diag ? [[3.5,-10.6,4.2],[13.7,-10.6,2.7]]
                    : [[-5.7,-10.4,4],[6.5,-10.4,3.8]];
                for (const [ex, ey, w] of eyes) {
                    local([ex, ey], 0, () => {
                        ctx.scale(w / 4, 1);
                        path('M-4 -2.6 Q0 -4.6 4 -2.6 V4.2 Q0 5.6 -4 4.2Z', '#ffb57d');
                        stroke('M-3.5 0 Q0 2.45 3.6 0', ink, 1.15);
                    });
                }
            }
        });
    }
    if (faceOnly) {
        head();
        ctx.restore();
        return;
    }
    const behind = a => a[0] < 0 && tilt;
    arms.filter(behind).forEach(arm);
    [...legs].sort((a, b) => a[0] - b[0]).forEach(leg);
    torso();
    if (pose.combat) head();
    arms.filter(a => !behind(a)).forEach(arm);
    if (!pose.combat) head();
    ctx.restore();
}
