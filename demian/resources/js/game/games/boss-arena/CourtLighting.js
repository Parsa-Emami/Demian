import { rallyOn } from '../../rendering2d/RallySettings.js';
import { lightTier } from '../../rendering2d/CityLight.js';

const courts = [
    ['#ffc06c', '#613325', 'M-12 3Q-2 6 12 3L9 10Q0 16 -9 10ZM12 4Q20 4 11 9M-14 14H14M-5 0C0 -6 -11 -7 -4 -14M3 0C10 -6 -2 -7 5 -16'],
    ['#8cf4df', '#144756', 'M0 -14A14 14 0 1 1 0 14A14 14 0 1 1 0 -14ZM0 -14V-11M0 11V14M-14 0H-11M11 0H14M-6 -5L0 0L6 -8M0 0L3 9'],
    ['#ff97ac', '#661c3b', 'M0 14Q-14 8 -14 -6Q-8 -7 0 0Q7 -7 14 -6Q14 7 0 14ZM-10 -7Q-8 -15 4 -12Q11 -10 8 -4M-5 -6Q1 -10 3 -6L0 -3M0 0L-3 6M-14 7L0 14L14 7'],
    ['#74f3ec', '#125360', 'M0 -17L13 0L0 17L-13 0ZM0 -17L6 0L0 17L-6 0ZM-13 0H13M-15 -11L-12 -14M12 14L15 11'],
    ['#ffe09a', '#353452', 'M0 -15L13 -10L11 5L0 15L-11 5L-13 -10ZM-8 -7L0 -10L8 -7L6 3L0 9L-6 3ZM0 -9V9M-7 -3H7'],
    ['#afe5ff', '#16396e', 'M0 -16V16M-14 -8L14 8M14 -8L-14 8M-5 -13L0 -8L5 -13M-5 13L0 8L5 13M-14 -2L-7 -4L-9 -11M14 -2L7 -4L9 -11M-14 2L-7 4L-9 11M14 2L7 4L9 11'],
    ['#f8b3ff', '#542561', 'M0 -16V16M-14 -9L14 9M14 -9L-14 9M0 -12Q4 -6 11 -7Q9 0 11 7Q4 6 0 12Q-4 6 -11 7Q-9 0 -11 -7Q-4 -6 0 -12ZM0 -6L6 -4V4L0 6L-6 4V-4Z'],
    ['#c1cbff', '#242e65', 'M-2 -14C-21 -12 -21 12 -2 14Q-17 0 -2 -14ZM2 -14C21 -12 21 12 2 14Q17 0 2 -14ZM0 -6L3 0L0 6L-3 0Z'],
    ['#ff9b6b', '#682130', 'M-5 1L-14 -11L-11 2L-14 0L-8 9L0 15L8 9L14 0L11 2L14 -11L5 1M-6 -6A6 6 0 1 1 6 -6A6 6 0 1 1 -6 -6ZM-4 5L0 9L4 5'],
    ['#90fce2', '#103f4d', 'M0 -16Q2 -3 13 0Q2 3 0 16Q-2 3 -13 0Q-2 -3 0 -16ZM-13 -12L-7 -6M13 -12L7 -6M-13 12L-7 6M13 12L7 6M0 -4V4'],
].map(([accent, ink, crest]) => ({ accent, ink, crest }));

export const courtColors = courts.map(court => court.accent);

export function courtLighting(surface, technique) {
    return surface.finish?.mode === 'cinema' && !lightTier(surface.quality?.quality) && rallyOn('grade')
        ? courts[technique] : null;
}

export function paintSeal(ctx, court, gold) {
    const { ink, accent } = court;
    const glass = ctx.createRadialGradient(-5, -12, 0, 0, 0, 30);
    glass.addColorStop(0, ink);
    glass.addColorStop(.7, '#081628');
    glass.addColorStop(1, ink);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.fillStyle = glass;
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent + '9c';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, 2 * Math.PI);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-7, -24);
        ctx.quadraticCurveTo(0, -26, 0, i % 2 ? -35 : -30);
        ctx.quadraticCurveTo(0, -26, 7, -24);
        ctx.fillStyle = i % 2 ? gold : accent;
        ctx.fill();
    }
    const crest = new Path2D(court.crest);
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent + '30';
    ctx.stroke(crest);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = accent;
    ctx.stroke(crest);
}

function lightStrike(ctx, court, x, y, facing, charge, impact, release) {
    const { accent } = court;
    const radius = 70 - charge * 19 + impact * 14;
    const color = impact ? '#ffdd99' : accent;
    ctx.save();
    ctx.translate(x, -y - 46);
    ctx.scale(facing, 1);
    ctx.globalAlpha *= .36 + .42 * charge + .52 * impact + .26 * release;
    const aura = ctx.createRadialGradient(-17, -8, 6, 0, 0, radius + 24);
    aura.addColorStop(0, color);
    aura.addColorStop(.58, color + '6f');
    aura.addColorStop(1, color + '00');
    ctx.fillStyle = aura;
    ctx.fillRect(-96, -96, 192, 192);
    if (charge || impact) {
        const sweep = .32 + .85 * charge + .54 * impact;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4 + impact;
        ctx.beginPath();
        ctx.arc(0, 0, radius, Math.PI - sweep, Math.PI + sweep);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-radius - 7, 0);
        ctx.lineTo(-radius, -3);
        ctx.lineTo(-radius + 7, 0);
        ctx.lineTo(-radius, 3);
        ctx.fillStyle = '#fff6db';
        ctx.fill();
    }
    ctx.restore();
    if (rallyOn('reflection') && (release || impact)) {
        ctx.save();
        ctx.globalAlpha *= (release || impact) * .68;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(x, 5, impact ? 34 + 16 * (1 - impact) : 50 + 34 * (1 - release), 7, 0, .1, Math.PI - .1);
        ctx.stroke();
        ctx.restore();
    }
}

export function guardianLighting(ctx, court, boss, x, clock) {
    if (!boss.hp || !boss.attack || !rallyOn('motion')) return;
    const { pattern, direction, startedAt, windup } = boss.attack;
    const time = clock - startedAt - windup;
    const charge = time < 0 ? Math.max(0, 1 + time / windup) : 0;
    const impact = time < 0 ? 0 : Math.max(0, 1 - time / pattern.active);
    const release = time < pattern.active ? 0 : Math.max(0, 1 - (time - pattern.active) / pattern.recovery);
    if (charge || impact || release) lightStrike(ctx, court, x, 0, direction, charge, impact, release);
}

export function trialLighting(ctx, court, t) {
    if (!t.life || !rallyOn('motion')) return;
    const charge = t.warning ? 1 - t.warning / t.windup : 0;
    const impact = t.active / 7;
    const release = t.turn && !t.warning && !t.active ? t.rest / 54 : 0;
    if (charge || impact || release) {
        lightStrike(ctx, court, t.enemy, t.enemyY, t.face, charge, impact, release);
    }
    if (t.twin() && (charge || t.followUp)) {
        lightStrike(ctx, court, 800 - t.enemy, t.enemyY, -t.face, t.followUp ? 1 - t.followUp / 24 : charge * .5, 0, 0);
    }
}

export function paintBolt(ctx, court, x, y, facing, reduced, heavy = false) {
    const radius = heavy ? 9 : 8;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, heavy ? 12 / radius : 1);
    if (!reduced && rallyOn('motion')) {
        const trail = ctx.createLinearGradient(-38, 0, 0, 0);
        trail.addColorStop(0, court.accent + '00');
        trail.addColorStop(1, court.accent);
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(-33, -5);
        ctx.lineTo(-19, -2);
        ctx.lineTo(-39, 2);
        ctx.lineTo(-18, 3);
        ctx.lineTo(-26, 6);
        ctx.lineTo(0, 7);
        ctx.fill();
    }
    ctx.fillStyle = '#ffae50';
    ctx.strokeStyle = '#301e2d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (heavy) ctx.rect(-radius, -radius, radius * 2, radius * 2);
    else ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fffacc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-3, -5);
    ctx.lineTo(4, 0);
    ctx.lineTo(-3, 5);
    ctx.stroke();
    ctx.restore();
}
