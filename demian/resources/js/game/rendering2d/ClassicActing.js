export const classicEyes = {
    helia: {
        s: [[76, 91, 11.9, 10.8, 80, 88], [117, 91, -12, 10.8, 114, 88]],
        se: [[63, 91, 7.6, 10.7, 66, 89], [97, 91, -12, 10.7, 97, 88]],
        e: [[65, 91, -9.1, 10.7, 63, 88]],
    },
    hannaneh: {
        s: [[72, 82.4, 13.1, 12.6, 77.5, 80.5], [115.6, 82.4, -13.1, 12.6, 115.3, 80.5]],
        se: [[54, 82.4, 8.3, 12.6, 57, 81], [90.2, 82.4, -13.2, 12.6, 86.8, 79]],
        e: [[54, 83, -10.2, 12.6, 51, 80.5]],
    },
};

const locks = {
    helia: {
        s: [[85, 22, 68, 34, 77, 68, 44, 71], [121, 51, 125, 80, 139, 90, 150, 79]],
        se: [[70, 20, 54, 29, 56, 70, 33, 72], [106, 44, 119, 72, 136, 88, 151, 79]],
        e: [[58, 31, 53, 38, 58, 52, 44, 58], [104, 49, 126, 73, 135, 80, 147, 67]],
        ne: [[57, 28, 37, 48, 48, 79, 33, 90], [126, 43, 122, 64, 148, 77, 165, 63]],
        n: [[73, 24, 53, 37, 60, 74, 38, 79], [122, 27, 145, 41, 136, 74, 158, 77]],
    },
    hannaneh: {
        s: [[81, 19, 51, 23, 71, 66, 36, 82], [103, 17, 137, 16, 119, 64, 151, 81]],
        se: [[61, 19, 32, 28, 57, 69, 26, 87], [82, 19, 112, 23, 99, 73, 139, 86]],
        e: [[51, 22, 79, 33, 54, 77, 92, 92], [82, 20, 111, 21, 115, 65, 142, 78]],
        ne: [[65, 21, 61, 49, 90, 75, 79, 101], [111, 16, 132, 25, 122, 71, 153, 82]],
        n: [[64, 26, 60, 59, 78, 64, 46, 93], [116, 22, 141, 41, 107, 74, 144, 95]],
    },
};

export function attackFocus(action) {
    return /^(light-|heavy|charged|counter|special|ultimate|jump-attack|downward-attack)/.test(action);
}

const unit = x => Math.min(1, Math.max(0, x));

function intent(pose) {
    if (pose.still || pose.mood || pose.action !== 'arena' || !attackFocus(pose.actionKey)) return 0;
    const t = unit((7 - (pose.phase ?? 0)) / 4);
    return t * t * (3 - 2 * t);
}

export function eyelidClosure(pose) {
    if (pose.still || pose.mood) return 0;
    if (pose.action === 'arena' && attackFocus(pose.actionKey)) {
        return .25 * intent(pose);
    }
    const phase = pose.action === 'blink' ? pose.phase : pose.blinkPhase;
    if (!Number.isFinite(phase)) return pose.blink ? 1 : 0;
    const t = unit(Math.min(phase / 1.8, (5 - phase) / 2.45));
    return t * t * (3 - 2 * t);
}

function profile(ctx, slug, focus) {
    const helia = slug === 'helia';
    const x = helia ? 53 : 44;
    const y = helia ? 75 : 61;
    const end = helia ? 75 : 59;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.quadraticCurveTo(x + 7, y - 7 + focus * 3, end, y - 4);
    ctx.quadraticCurveTo(x + 9, y - 3 + focus * 5, x, y + 2 + focus * 4);
    ctx.closePath();
    ctx.fillStyle = '#28131a';
    ctx.fill();
    ctx.beginPath();
    const cheek = helia ? 100 : 94;
    ctx.moveTo(x + 3, cheek);
    ctx.quadraticCurveTo(x + 8, cheek + 2, x + 16, cheek);
    ctx.quadraticCurveTo(x + 8, cheek + 5, x + 3, cheek);
    ctx.fillStyle = '#ce764381';
    ctx.fill();
}

function lid(ctx, x, y, rx, ry, closure) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / 12, ry / 11);
    ctx.globalAlpha *= unit(closure * 5);
    const top = -6 + 7 * closure;
    const curve = -18 + 25 * closure;
    const skin = ctx.createLinearGradient(0, -11, 0, 11);
    skin.addColorStop(0, '#ffb47c');
    skin.addColorStop(.21, '#f19861');
    skin.addColorStop(.33, '#ffb779');
    skin.addColorStop(.7, '#ffc58f');
    skin.addColorStop(1, '#ffb17a');
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.bezierCurveTo(-13, -10, -9, -12.4, 0, -12.4);
    ctx.bezierCurveTo(9, -12.4, 13, -10, 13, 0);
    ctx.bezierCurveTo(13, 8, 8, 11.6, 0, 11.6);
    ctx.bezierCurveTo(-8, 11.6, -13, 8, -13, 0);
    ctx.clip();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-14, top - 1);
    ctx.quadraticCurveTo(0, curve, 14, top);
    ctx.lineTo(14, -13);
    ctx.lineTo(-14, -13);
    ctx.closePath();
    const lower = 13 - closure * 12;
    ctx.moveTo(-14, lower);
    ctx.quadraticCurveTo(0, lower + 6, 14, lower);
    ctx.lineTo(14, 13);
    ctx.lineTo(-14, 13);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-13, top - 2.5);
    ctx.quadraticCurveTo(-3, curve - 2.45, 11, top);
    ctx.quadraticCurveTo(-4, curve + 3.65, -13, top + .8);
    ctx.fillStyle = '#28141c';
    ctx.fill();
    ctx.restore();
}

function lock(ctx, [x, y, ax, ay, bx, by, tx, ty], warm, sweep, lift) {
    const sign = tx < x ? -1 : 1;
    const tip = tx + 5.2 * sweep;
    const end = ty - lift * 6.4;
    const arc = bx + 3.8 * sweep;
    const bend = by - lift * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(ax, ay, arc, bend, tip, end);
    ctx.bezierCurveTo(arc + sign * 2, bend + 4, ax + sign * 3.6, ay + 2, x, y);
    ctx.fillStyle = warm ? '#ffce8d8a' : '#b6baffa4';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(ax, ay, arc, bend, tip, end);
    ctx.bezierCurveTo(arc - sign * 2, bend - 2, ax - sign * 1.8, ay, x, y);
    ctx.fillStyle = '#31132970';
    ctx.fill();
}

export function paintClassicActing(ctx, slug, pose, reversed, flow = 0) {
    const strands = locks[slug]?.[pose.view];
    if (!strands || typeof ctx.bezierCurveTo !== 'function') return;
    const sweep = pose.still ? 0 : flow;
    const lift = pose.still ? 0 : unit(pose.flutter ?? 0);
    ctx.save();
    lock(ctx, strands[0], !reversed, sweep, lift);
    lock(ctx, strands[1], reversed, sweep * .76, .68 * lift + .32 * sweep);
    const features = classicEyes[slug][pose.view];
    if (features && !pose.mood) {
        const closure = eyelidClosure(pose);
        if (pose.action === 'arena' && pose.view === 'e') profile(ctx, slug, intent(pose));
        for (const [x, y, rx, ry, gx, gy] of features) {
            if (closure < .55) {
                ctx.fillStyle = '#fffbea';
                ctx.beginPath();
                ctx.ellipse(gx + sweep * .86, gy - lift * .67, 1.55, 1.58, 0, 0, 2 * Math.PI);
                ctx.fill();
            }
            if (closure > 0) lid(ctx, x, y, rx, ry, closure);
        }
    }
    ctx.restore();
}
