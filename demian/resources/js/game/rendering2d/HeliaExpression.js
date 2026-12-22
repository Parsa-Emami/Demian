const cues = {
    win: { pitch: -.075, shoulders: [-1.6, -.95], gaze: -2.7, brow: -3 },
    hurt: { pitch: -.108, shoulders: [-2, .5], gaze: 0, brow: 2 },
    loss: { pitch: .13, shoulders: [1.65, 1.25], gaze: 3, brow: -1 },
};

export function reaction(key) {
    const action = key?.split('_', 1)[0];
    switch (action) {
        case 'victory': case 'win': case 'celebrate': case 'record-break': return 'win';
        case 'hit-reaction': case 'heavy-hit-reaction': case 'obstacle-hit': case 'knockback':
        case 'guard-break': case 'stagger': return 'hurt';
        case 'knockdown': case 'defeat': return 'loss';
        default: return null;
    }
}

export function act(pose) {
    const mood = reaction(pose.expression ?? pose.action);
    if (!mood) return pose;
    const cue = cues[mood];
    const key = pose.expression ?? '';
    const tick = Number(key.split('_')[1]?.replace('~', '') ?? 0) + (key.endsWith('~') ? .5 : 0);
    const weight = mood === 'hurt' ? .4 + .6 * Math.exp(-tick * .35)
        : .52 + .48 * Math.min(1, tick / 5);
    const arms = pose.arms.map(([depth, sign, root, elbow, ...tip], i) => {
        const rise = cue.shoulders[i] * weight;
        return [depth, sign, [root[0], root[1] + rise], [elbow[0], elbow[1] + rise * .48], ...tip];
    });
    const nod = cue.pitch * weight * (pose.frontal ? .4 : 1);
    return { ...pose, mood, arms, nod, collar: [pose.collar[0], pose.collar[1] + cue.shoulders[1] * weight * .6] };
}

const features = {
    s: { mouth: [97, 114], eyes: [[78, 91, 1], [115, 91, -1]] },
    se: { mouth: [79, 114], eyes: [[63, 91, .73], [96, 91, -1]] },
    e: { mouth: [54, 116], eyes: [[63, 91, .69]] },
};

function oval(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    ctx.fill();
}

function eye(ctx, mood, gaze, sign) {
    const cue = cues[mood];
    const stroke = (d, width, color = '#241318') => {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke(new Path2D(d));
    };
    oval(ctx, 0, 0, 13.1, 11.6, '#ffc28c');
    ctx.save();
    ctx.translate(0, cue.brow);
    stroke('M-8 -16 Q1 -20 11 -16', 6.8, '#ffbe86');
    stroke(mood === 'hurt' ? 'M-10 -19 L9 -12' : mood === 'loss'
        ? 'M-9 -13 Q2 -13 10 -19' : 'M-9 -16 Q-1 -22 9 -17', 3.8);
    ctx.restore();
    if (mood === 'hurt') {
        stroke('M-11 -5 L8 0 L-10 4', 3.5);
        stroke('M-9 7 L-3 6', 1.6, '#b96345');
        return;
    }
    const lid = mood === 'win' ? 'M-10 1 Q-2 -15 10 -5' : 'M-10 2 Q-2 0 10 -3';
    ctx.save();
    ctx.clip(new Path2D(lid + ' Q9 12 -3 9 Q-9 8 -10 1Z'));
    oval(ctx, 0, 0, 13, 12, '#fff5e3');
    const x = gaze * sign;
    oval(ctx, x, cue.gaze, 7.6, 10.1, '#281619');
    oval(ctx, x, cue.gaze + 3.7, 5.9, 5.7, '#93491f');
    oval(ctx, x, cue.gaze, 4.7, 7, '#110c13');
    oval(ctx, x - 2.4 * sign, cue.gaze - 1.1, 2, 2.2, '#fff9ee');
    ctx.restore();
    stroke(lid, 3.2);
}

export function drawExpression(ctx, view, mood) {
    const face = features[view];
    if (!mood || !face) return;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const [x, y, scale] of face.eyes) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, 1);
        eye(ctx, mood, view === 's' ? 0 : -2.2, Math.sign(scale));
        ctx.restore();
    }
    ctx.translate(...face.mouth);
    if (view === 'e') ctx.scale(.59, .87);
    oval(ctx, 0, 0, 11, 5, '#ffc38d');
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#722e24';
    const mouth = new Path2D(mood === 'win' ? 'M-10 -2 Q0 2 10 -3 Q3 14 -6 6Z'
        : mood === 'hurt' ? 'M-8 2 Q-5 -7 5 -4 L9 1 Q1 0 -8 3Z' : 'M-8 3 Q0 -3 8 2');
    if (mood !== 'loss') {
        ctx.fillStyle = mood === 'win' ? '#8b3132' : '#fff1db';
        ctx.fill(mouth);
    }
    ctx.stroke(mouth);
    if (mood === 'win') oval(ctx, 0, 4.2, 4, 1.5, '#f68678');
    ctx.restore();
}
