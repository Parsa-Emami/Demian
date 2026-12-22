const ink = '#100d15';
const sheet = {
    s: [0, 96, 142, 1, [[78, 91, 11], [117, 91, 11]]],
    se: [1, 90, 142, -1, [[55, 91, 8], [91, 91, 11]]],
    e: [2, 94, 143, -1, [[61, 90, 8]]],
    n: [3, 96, 144, 1, []],
    ne: [4, 97, 143, 1, []],
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const normal = (a, b) => {
    const length = Math.max(.001, Math.hypot(b[0] - a[0], b[1] - a[1]));
    return [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
};
const add = (p, n, r) => [p[0] + n[0] * r, p[1] + n[1] * r];

function reference(ctx, pose, art, staticPose) {
    const [slot, cx, cy, orientation, eyes] = sheet[pose.view];
    const unit = .282;
    const floor = pose.legs[0][4][1] + 6.85;
    const anchor = staticPose ? floor - (396 - cy) * unit : 0;
    ctx.save();
    ctx.translate(staticPose ? pose.hip[0] : 0, anchor);
    ctx.scale(orientation * unit, unit);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (staticPose) {
        const restHeight = { s: 66.9, se: 67.7, n: 64.9, ne: 63.7, e: 66 }[pose.view];
        const rise = Math.min(3.2, Math.max(-1, (restHeight - pose.legs[0][4][1]) * 2));
        const split = 222;
        ctx.drawImage(art, slot * 192, split, 192, 400 - split, -cx, split - cy, 192, 400 - split);
        ctx.drawImage(art, slot * 192, 0, 192, split + 1, -cx, -cy + rise, 192, split + 1 - rise);
        const wrist = {
            s: [135, 216, .12], n: [55, 229, -.1], e: pose.mirror && [81, 227, .48],
            se: pose.mirror ? [120, 219, .54] : [55, 215, -.12],
            ne: pose.mirror ? [143, 226, -.27] : [55, 226, -.24],
        }[pose.view];
        if (wrist) {
            ctx.save();
            ctx.translate(wrist[0] - cx, wrist[1] - cy);
            ctx.rotate(wrist[2]);
            ctx.fillStyle = '#18141d';
            ctx.fillRect(-6, -2, 12, 4);
            ctx.fillStyle = '#c9ae8b';
            ctx.fillRect(-3.5, -3.5, 7, 7);
            ctx.fillStyle = '#27212b';
            ctx.fillRect(-2, -2, 4, 4);
            ctx.restore();
        }
        ctx.translate(0, rise * (1 - 91 / split));
    } else {
        ctx.rotate(orientation * pose.angle * .27);
        ctx.drawImage(art, slot * 192, 0, 192, cy, -cx, -cy, 192, cy);
    }
    if (pose.blink) {
        for (const [x, y, radius] of eyes) {
            ctx.fillStyle = '#ffbc87';
            ctx.beginPath();
            ctx.ellipse(x - cx, y - cy, radius + 1.5, 10.8, 0, 0, 2 * Math.PI);
            ctx.fill();
            ctx.strokeStyle = ink;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(x - cx - radius, y - cy);
            ctx.quadraticCurveTo(x - cx, y - cy + 6, x - cx + radius, y - cy);
            ctx.stroke();
        }
    }
    ctx.restore();
}

export function paintTurnaround(ctx, pose, art, brushes) {
    const { hip, view, arms, legs, frontal, rear, angle } = pose;
    const { path, stroke, ramp, box, local, shoe, glove } = brushes;
    if (pose.standing && art) return reference(ctx, pose, art, true);
    const profile = view === 'e';

    function cloth(a, joint, b, near, sleeve) {
        const [start, mid, end] = sleeve ? [3.7, 4.12, 3.45] : [6.9, 7.7, 6.8];
        const u = normal(a, joint), v = normal(joint, b);
        const midline = normal(a, b);
        const outer = sign => {
            const p = add(a, u, sign * start), q = add(b, v, sign * end);
            const m = add(joint, midline, sign * mid);
            const first = add(mix(a, joint, .72), u, sign * (mid + .5));
            const last = add(mix(joint, b, .34), v, sign * (mid + .36));
            return [p, first, m, last, q];
        };
        const left = outer(-1), right = outer(1);
        const clothPath = new Path2D();
        clothPath.moveTo(...left[0]);
        function roundedJoint(points) {
            const [, before, bend, after, end] = points;
            clothPath.quadraticCurveTo(...before, ...mix(before, bend, .6));
            clothPath.quadraticCurveTo(...bend, ...mix(bend, after, .4));
            clothPath.quadraticCurveTo(...after, ...end);
        }
        roundedJoint(left);
        clothPath.quadraticCurveTo(b[0] - v[1] * 4, b[1] + v[0] * 4, ...right[4]);
        roundedJoint([...right].reverse());
        clothPath.quadraticCurveTo(a[0] + u[1] * 6, a[1] - u[0] * 6, ...left[0]);
        const shade = ctx.createLinearGradient(...left[2], ...right[2]);
        const tones = near ? sleeve ? ['#694735','#382a2a','#251e22','#1d191e','#131118','#2c2327']
            : ['#624439','#372d2b','#2d2728','#212025','#19171c','#30292a']
            : ['#392a29','#292126','#1c191d','#121016','#201d23'];
        tones.forEach((v, i) => shade.addColorStop(i / (tones.length - 1), v));
        ctx.lineWidth = 2.15;
        ctx.strokeStyle = ink;
        ctx.stroke(clothPath);
        ctx.fillStyle = shade;
        ctx.fill(clothPath);
        ctx.save();
        ctx.clip(clothPath);
        local(joint, Math.atan2(midline[1], midline[0]), () => {
            ctx.scale(mid / 7, sleeve ? .68 : 1);
            path('M-7 -16 C-4 -5 -5 1 4 5 L-3 3 L-7 -3 M-7 11 Q-2 7 1 7 L-4 12Z', '#0b0a1285');
            path('M-6 2 Q-2 6 3 6 L-2 6.6Z M-5 -14 L-3 -7 L-5 -9Z', '#c190633d');
            if (near) stroke('M-6.1 -12 Q-7.5 -4 -6 0', '#d090657d', .56);
            if (!sleeve) {
                stroke('M5 -16 Q4 -9 5 1 L4 14', '#a1867033', .45);
                path('M5 -12 Q3 -6 -3 -1 Q0 -2 5 -9 L3 -5Z', '#0e0b1359');
            }
        });
        ctx.restore();
    }

    function leg([depth, sign, root, knee, foot, turn]) {
        const near = depth >= 0 || frontal;
        const cuff = mix(knee, foot, .93);
        shoe(foot, turn / 1000, near, sign);
        cloth(root, knee, cuff, near, false);
        local(cuff, turn * .00058, () => {
            path('M-6.7 -3 L-7 -1 L-6 1 Q-2 2 6 1 L7 -1 L6 -3 Q-1 -1 -4 -4Z', '#221e24', ink, .72);
            stroke('M-6 -1.7 Q-4 .2 3 -.6', '#976e535c', .86);
            if (view === 'n' && foot[1] - root[1] < 28) {
                path('M-5 5 Q-6 1 0 1 Q6 1 5 5 L4 7 H-4Z', '#322a2a', ink, .95);
                stroke('M-3.5 3 H3.5 M-3.5 5 H3.5', '#15131b', .82);
            }
        });
    }

    function arm([depth, , shoulder, elbow, hand, watch]) {
        const near = depth >= 0 || frontal;
        const reach = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]);
        const turn = Math.atan2(elbow[0] - hand[0], hand[1] - elbow[1]);
        const cuff = mix(hand, elbow, Math.min(.78, 6 / Math.max(1, reach)));
        cloth(shoulder, elbow, cuff, near, true);
        local(hand, turn, () => {
            ctx.scale(.92, Math.min(1, Math.max(.68, reach / 9)));
            glove(near, watch);
        });
    }

    function body() {
        local(hip, angle, () => {
            ctx.scale(profile ? .824 : frontal ? 1 : .945, Math.hypot(...hip) / 27);
            const center = profile ? 8.3 : frontal ? 0 : 4.2;
            const top = 'M-10 -3 Q-8 -7 -10 -12 C-11 -17 -14 -22 -8 -24 L-4 -26 Q0 -27 4 -26 L9 -24 C14 -21 11 -16 10 -12 Q8 -7 10 -3 Q2 0 -10 -3Z';
            path(top, ramp(-12, 12, ['#5b4035','#36292a','#251f23','#19161b','#2b2223']), ink, 1.4);
            for (let x = -8; x <= 8; x += 1.6) stroke('M' + x + ' -21 q.9 6 -.2 14', '#cf9d7e24', .38);
            path('M-9 -10 Q-6 -7 3 -9 L-6 -7 L7 -7 L-5 -4 L-9 -5Z', '#121018a6');
            stroke('M-8 -8 L-5 -7.5 M3 -5 L8 -7', '#bc86693f', .78);
            if (rear) path('M-3.8 -29 H3.8 L4 -25 Q0 -23 -4 -25Z', '#d48555', ink, .73);
            if (!rear) local([center, 0], 0, () => {
                ctx.scale(profile ? .54 : frontal ? 1 : .9, 1);
                path('M-5 -31 H4 L5 -24 Q4 -22 1 -21 L.5 -18 L-1 -21 Q-5 -22 -6 -24Z',
                    ramp(-6, 6, ['#c7653e','#ffba7d','#ffcb92']), ink, .88);
                stroke('M-5 -25 L.6 -22 L4.5 -25', '#4b2a25', .8);
                path('M-1 -22 l1 2.6 1 -2.6 -1 -.6Z', '#ffdd91', '#633f27', .5);
                box(.4, -18, 1.8, 9.5, '#14111b');
                for (const y of [-17, -14, -11]) box(.8, y, 1, .84, '#b59880');
            });
            path('M-10 -2 Q-12 1 -11.6 5 Q-9 4 -6 3 L-10 8 Q-4 6 0 9 Q5 6 9 8 L6 2 L11 5 Q12 1 10 -2Z',
                ramp(-12, 12, ['#443532','#2e2829','#221d23','#241f20']));
            stroke('M-10 4 L-6 0 M7 0 L10 3', '#81645591', .66);
            stroke(rear ? 'M0 -1 V7' : 'M1 -.5 L1 5 L-.5 7', '#110d17', .86);
            path('M-10 -5 Q0 -4 10 -5 L10 -.5 Q0 .4 -10 -.5Z', '#161317', ink, .88);
            for (const x of [-9, -6, 5, 8]) box(x, -4.5, 1.3, 4.1, '#514041');
            if (!rear) local([center, -2.4], 0, () => {
                ctx.scale(profile ? .48 : frontal ? 1 : .86, 1);
                box(-3.3, -2.3, 6.6, 4.6, '#bdafa3');
                box(-2.6, -1.6, 5.2, 3.1, '#1b181b');
                box(-3.1, -2.1, 4.7, .54, '#fff0d4');
                box(-2.6, -.4, 2.2, .78, '#e8dada');
            });
        });
    }

    const behind = a => a[0] < 0 && (!frontal || rear);
    arms.filter(behind).forEach(arm);
    local(hip, angle, () => path('M-9 -3 H9 Q13 1 10 5 Q0 11 -10 5 Q-13 1 -9 -3Z', '#272123', ink, 1.28));
    legs.sort((a, b) => a[0] - b[0]).forEach(leg);
    body();
    arms.filter(a => !behind(a)).forEach(arm);
    if (art) reference(ctx, pose, art, false);
    else brushes.head();
}
