import { paintClassicActing } from './ClassicActing.js';
import { paintHairLight } from './ClassicHairLight.js';
import { paintClassicRunner, runnerHeadAnchor } from '../characters/motion/ClassicRunnerMotion.js';
import { paintHannanehBody } from './HannanehBody.js';
import { heliaHeadPitch } from './HeliaLandmarks.js';
import { projectArenaPose, projectWorldPose } from './HeliaWorldPose.js';

const views = {
    s:  { slot: 0, side: 1, cx: 250, eyes: [[218, 146, 1], [276, 146, -1]], mouth: [249, 179] },
    se: { slot: 1, side: -1, cx: 675, eyes: [[620, 146, .68], [667, 146, -1]], mouth: [644, 178] },
    e:  { slot: 2, side: -1, cx: 1066, eyes: [[1030, 147, .72]], mouth: [1017, 182] },
    ne: { slot: 3, side: -1, cx: 1507, eyes: [] },
    n:  { slot: 4, side: 1, cx: 1927, eyes: [] },
};
const centers = [250, 677, 1090, 1507, 1927];
const unit = .209;
const runnerEyes = [142, 168];

function expression(ctx, view, mood, blink) {
    if ((!mood && !blink) || !view.eyes.length) return;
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
    for (const [x, y, width] of view.eyes) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(width, 1);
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
    if (!mood) return;
    ctx.save();
    ctx.translate(...view.mouth);
    if (view.slot === 2) ctx.scale(.52, .88);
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
    const view = views[pose.head?.view ?? pose.view];
    const left = centers[view.slot] - 132;
    ctx.save();
    if (pose.head) {
        ctx.scale(160 / 96, 160 / 96);
        ctx.translate(...runnerHeadAnchor(pose.head, runnerEyes, 40, 27));
        ctx.rotate(pose.head.pitch);
        ctx.scale(view.side * 40 / 264, 27 / 190);
        ctx.translate(-centers[view.slot], -30);
    } else {
        ctx.translate(...pose.collar);
        ctx.rotate(heliaHeadPitch(pose, headFollow));
        ctx.scale(view.side * unit, unit);
        ctx.translate(-view.cx, -220);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const sx = view.slot * 384;
    const lift = (pose.hair ?? pose.flutter) * 7;
    if (lift && !pose.frontal) {
        ctx.drawImage(art, sx, 0, 296, 276, left, 30, 203.5, 190);
        ctx.save();
        ctx.translate(left + 202, 132);
        ctx.transform(1, -lift / 80, 0, 1, 0, 0);
        ctx.drawImage(art, sx + 294, 0, 90, 276, 0, -102, 61.875, 190);
        ctx.restore();
    } else ctx.drawImage(art, sx, 0, 384, 276, left, 30, 264, 190);
    if (!pose.head) {
        ctx.save();
        ctx.translate(left, 30);
        ctx.scale(264 / 192, 190 / 138);
        const reversed = (view.side < 0) !== pose.mirror;
        paintHairLight(ctx, 'hannaneh', pose.view, reversed, pose.hair);
        paintClassicActing(ctx, 'hannaneh', pose, reversed, pose.hair);
        ctx.restore();
    }
    expression(ctx, view, pose.mood, pose.head && pose.blink);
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
