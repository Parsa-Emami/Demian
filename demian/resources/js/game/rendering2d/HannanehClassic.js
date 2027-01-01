import { classicEyes, paintClassicActing } from './ClassicActing.js';
import { paintHairLight } from './ClassicHairLight.js';
import { paintClassicRunner, runnerHeadAnchor } from '../characters/motion/ClassicRunnerMotion.js';
import { paintHannanehBody } from './HannanehBody.js';
import { heliaHeadPitch } from './HeliaLandmarks.js';
import { cuts, projectArenaPose, projectWorldPose, sheetUnit } from './HeliaWorldPose.js';

const views = {
    s:  { slot: 0, side: 1, mouth: [95, 108] },
    se: { slot: 1, side: -1, mouth: [72, 107.5] },
    e:  { slot: 2, side: -1, mouth: [43, 110.5] },
    ne: { slot: 3, side: -1 },
    n:  { slot: 4, side: 1 },
};
const runnerEyes = [142, 168];
const runnerCrop = { left: -20, top: 0, width: 40, height: 27 };

function worldCrop(view) {
    const { cx, cy } = cuts[view];
    const width = cy * 264 / 190;
    const source = classicEyes.hannaneh[view], target = classicEyes.helia[view];
    const center = eyes => (eyes[0][0] + eyes.at(-1)[0]) / 2;
    const left = source ? center(target) - center(source) * width / 192 : cx - width / 2;
    const top = source ? target[0][1] - source[0][1] * cy / 138 : 0;
    return { left, top, width, height: cy };
}

const crops = Object.fromEntries(Object.keys(views).map(view => [view, worldCrop(view)]));

function expression(ctx, view, mood) {
    if (!mood || !views[view].mouth) return;
    const hurt = mood === 'hurt', win = mood === 'win', loss = mood === 'loss';
    function line(x, y, a, b, u, v, weight, tint = '#22121a') {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(a, b, u, v);
        ctx.strokeStyle = tint;
        ctx.lineWidth = weight;
        ctx.stroke();
    }
    function oval(x, y, w, h, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const [x, y, radius] of classicEyes.hannaneh[view]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(radius / 18, 138 / 190);
        const skin = ctx.createLinearGradient(0, -19, 0, 19);
        skin.addColorStop(0, '#ffb379');
        skin.addColorStop(.58, '#ffc38d');
        skin.addColorStop(1, '#ffa46c');
        oval(0, -1, 18.2, 19, skin);
        if (hurt) {
            line(-12, -9, -4, -4, 9, 0, 4.3);
            line(9, 0, -4, 1, -11, 6, 3.8);
        } else if (loss) {
            oval(0, 4, 12, 8, '#fff0d9');
            oval(1, 5, 8, 8, '#542823');
            oval(1, 4, 6, 6, '#23141c');
            oval(-2, 4, 2, 2, '#fff8ef');
            line(-13, 1, -3, 0, 12, -5, 4);
        } else line(-13, 1, -4, win ? -14 : 9, 12, win ? 0 : 1, 4.4);
        if (win) line(-15, 11, -11, 8, -8, 9, 2, '#ef8561');
        ctx.restore();
    }
    ctx.save();
    ctx.translate(...views[view].mouth);
    ctx.scale(192 / 264, 138 / 190);
    if (view === 'e') ctx.scale(.52, .88);
    oval(0, 0, 16, 6.5, '#ffc58f');
    if (win) {
        oval(0, 2, 12, 7, '#882a31');
        line(-10, -2, 0, 0, 10, -3, 3.4, '#fff9e9');
        oval(1, 6, 6, 2, '#f5867b');
    } else {
        line(-11, 2, -1, hurt ? -3 : -7, 11, 1, 3, '#7b3326');
        if (hurt) line(-8, 3, 0, 1, 7, 3, 2, '#fff0de');
    }
    ctx.restore();
}

function head(ctx, pose, art, headFollow) {
    const view = pose.head?.view ?? pose.view;
    const { slot, side } = views[view];
    const { left, top, width, height } = pose.head ? runnerCrop : crops[view];
    ctx.save();
    if (pose.head) {
        ctx.scale(160 / 96, 160 / 96);
        ctx.translate(...runnerHeadAnchor(pose.head, runnerEyes, width, height));
        ctx.rotate(pose.head.pitch);
        ctx.scale(side, 1);
    } else {
        ctx.translate(...pose.collar);
        ctx.rotate(heliaHeadPitch(pose, headFollow));
        ctx.scale(side * sheetUnit, sheetUnit);
        ctx.translate(-cuts[view].cx, -cuts[view].cy);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const sx = slot * 384;
    const lift = pose.hair * 7;
    if (lift && !pose.frontal) {
        ctx.drawImage(art, sx, 0, 296, 276, left, top, width * 296 / 384, height);
        ctx.save();
        const pivot = 102 * height / 190;
        ctx.translate(left + width * 294 / 384, top + pivot);
        ctx.transform(1, -lift / 80, 0, 1, 0, 0);
        ctx.drawImage(art, sx + 294, 0, 90, 276, 0, -pivot, width * 90 / 384, height);
        ctx.restore();
    } else ctx.drawImage(art, sx, 0, 384, 276, left, top, width, height);
    ctx.translate(left, top);
    ctx.scale(width / 192, height / 138);
    const reversed = (side < 0) !== pose.mirror;
    paintHairLight(ctx, 'hannaneh', view, reversed, pose.hair);
    paintClassicActing(ctx, 'hannaneh', pose.head ? { ...pose, view } : pose, reversed, pose.hair);
    expression(ctx, view, pose.mood);
    ctx.restore();
}

export function paintHannaneh(ctx, fitted, art) {
    paintHannanehBody(ctx, fitted, (target, pose) => head(target, pose, art, fitted.follow));
}

export function drawHannanehRunner(ctx, art, name, x, y, width, height, options = {}) {
    paintClassicRunner(ctx, art, name, x, y, width, height, paintHannaneh, options);
}

export function paintHannanehContour(ctx, pose, face, factor, combat, world) {
    if (combat?.pitch && !combat.reducedMotion) pose.angle += combat.pitch * face.side;
    const fitted = world ? projectWorldPose(pose, world.name, world.lateral) : projectArenaPose(pose, combat.expression);
    const scale = face.scale * 2.25 * factor;
    ctx.save();
    ctx.translate(face.x * factor, face.y * factor);
    ctx.scale(face.side * scale, scale);
    world?.refine?.(fitted);
    fitted.still = !!(world?.reducedMotion || combat?.reducedMotion);
    if (fitted.still) fitted.flutter = fitted.follow = 0;
    if (combat) fitted.expression = combat.expression;
    paintHannaneh(ctx, fitted, (world ?? combat).art);
    ctx.restore();
}
