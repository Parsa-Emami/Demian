import { projectWorldPose, projectArenaPose } from './HeliaWorldPose.js';
import { paintTurnaround } from './HeliaTurnaround.js';

const ink = '#130f16';
const paths = new Map();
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
    drawContour(ctx, decodeContour(row), face, factor, combat, world);
}

export function paintClimber(ctx, pose, art) {
    drawContour(ctx, pose, { x: 0, y: 0, side: pose.mirror ? -1 : 1, scale: 1 / 2.25 }, 1, null, null, art);
}

function drawContour(ctx, pose, face, factor, combat, world, climbingArt) {
    const { angle, view } = pose;
    const profile = view === 'e';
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
    function glove(near, watch, stride) {
        const skin = near ? ['#ef8c55','#ffcf98','#ed945b','#a84e39'] : ['#cd7445','#f8aa6a','#b15838','#8e4934'];
        if (stride) {
            path('M-2.4 -7 H2.5 L2.8 -1.8 Q4 0 3 2.3 Q2 4.2 -.6 3.9 L-2.7 3 Q-3.8 1.3 -2.9 -.8Z',
                ramp(-3.2, 3.7, skin), ink, 1.07);
            path('M-2.5 -1.7 Q-4.6 -.8 -3.4 1.3 Q-2.4 2.1 -.7 -.5', near ? '#ffc58c' : '#db824f', '#803c29', .63);
            stroke('M-1.6 2.9 L-.9 1.7 M.4 3.5 L.9 2 M2.1 3 L2.4 1.6', '#a0472e', .55);
            stroke('M-.1 -.4 Q1 -1 1.8 -.5', '#ffe4b6', .57);
        } else {
            path('M-2.6 -7 L2.6 -7 L3.2 1 Q3 5 -1.5 3.8 L-3.1 1.8Z', ramp(-3, 3.4, skin), ink, 1.15);
            path('M-2.7 -1 Q-4.4 2 -2 2 L-.4 .2', near ? '#f9ba82' : '#d87b4c', '#773329', .8);
            stroke('M1 3 L1 2 M2.35 2.4 L2.3 1.5', '#983f32', .51);
        }
        if (watch) {
            path('M-3.6 -5.3 Q0 -4.7 3.6 -5.2 V-1.8 Q0 -1.1 -3.6 -1.8Z', '#251d25', ink, .53);
            path('M-1.5 -5.3 H1.5 L2 -4.8 V-1.9 L1.5 -1.4 H-1.5 L-2 -1.9 V-4.8Z', '#171625', near ? '#f1c387' : '#b4957d', .64);
            stroke('M-1.35 -4.55 H.15 L-1.35 -3.1 M-3 -4 V-2.8', '#fff4d0', .6);
            stroke('M0 -4.1 V-3.3 L.96 -2.9 M2.86 -4 V-3.35', '#d0c3be', .42);
        }
        path('M-4.3 -8 L4.2 -8 L3.9 -5.6 Q0 -4.8 -4 -5.8Z', '#342935', ink, .8);
        stroke('M-3.9 -7 L-.7 -6.5', '#8e6255', .75);
    }
    function head(collar) {
        local(collar, roll(angle), () => {
            const [sx, sy, w, h, ax, ay] = face.source;
            const unit = .93 / 2.25;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(face.image, sx, sy, w, h, -ax * unit, -ay * unit - 2.54, w * unit, h * unit);
        });
    }
    if (climbingArt) {
        paintTurnaround(ctx, pose, climbingArt, { path, stroke, ramp, box, local, shoe, glove, head });
        ctx.restore();
        return;
    }
    if (combat?.pitch && !combat.reducedMotion) pose.angle += combat.pitch * face.side;
    const fitted = world ? projectWorldPose(pose, world.name, world.lateral) : projectArenaPose(pose, combat?.expression);
    world?.refine?.(fitted);
    fitted.still = !!(world?.reducedMotion || combat?.reducedMotion);
    if (fitted.still) fitted.flutter = fitted.follow = 0;
    if (combat?.expression) fitted.expression = combat.expression;
    paintTurnaround(ctx, fitted, world ? world.art : combat?.art, { path, stroke, ramp, box, local, shoe, glove, head });
    ctx.restore();
}
