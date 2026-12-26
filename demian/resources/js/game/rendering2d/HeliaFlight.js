const clamp = value => Math.min(1, Math.max(0, value));
const ease = x => x * x * (3 - 2 * x);
const moving = /^(walk|run|sprint|start|dash|turn|skid|tiptoe)(-|$)/;
const airborne = /^(takeoff|jump|hop|fall|hover|land|hard-landing)(-|$)/;

const flights = new WeakMap();

function advanceHeliaFlight(actor, dt, speed, state) {
    const action = actor.state ?? actor.animator?.animationName;
    const goal = airborne.test(action) && !actor.grounded ? .86
        : moving.test(action) && speed > .035 ? (action === 'walk' ? .72 : action === 'sprint' ? 1 : .9) : 0;
    const current = state.height;
    const rate = goal > current ? 21 : 16;
    const elapsed = Math.min(dt, .25);
    const decay = Math.exp(-rate * elapsed);
    const velocity = state.velocity;
    const c = velocity + rate * (current - goal);
    const height = goal + (current - goal + c * elapsed) * decay;
    state.previous = current;
    state.height = height < .001 && !goal ? 0 : clamp(height);
    state.velocity = (velocity - rate * elapsed * c) * decay;
}

export function sampleHeliaFlight(actor, alpha = 1, reduced = false) {
    if ((actor.slug ?? actor.atlas?.meta?.slug) !== 'helia') return null;
    const clock = actor.presentationTime ?? 0;
    let state = flights.get(actor);
    if (!state || state.clock > clock) {
        state = { height: 0, previous: 0, velocity: 0, clock: Math.max(0, clock - 1 / 60) };
        flights.set(actor, state);
    }
    if (clock > state.clock) {
        const speed = actor.speedValue ?? (typeof actor.speed === 'function' ? actor.speed() : 1);
        advanceHeliaFlight(actor, clock - state.clock, speed, state);
        state.clock = clock;
    }
    const amount = state.previous + (state.height - state.previous) * clamp(alpha);
    const wave = reduced ? 0 : Math.sin(clock * 4.6);
    const drift = reduced ? 0 : Math.sin(clock * 4.6 - .84);
    return { clock, amount, drift, lift: amount * (.124 + .013 * wave) };
}

export function runnerLift(tick, running, sliding, reduced) {
    if (!running || sliding) return 0;
    return ease(clamp(tick / 12)) * (.078 + (reduced ? 0 : .008 * Math.sin(tick * .075)));
}

export function combatLift(tick, moving, reduced) {
    return moving ? 5 + (reduced ? 0 : .62 * Math.sin(tick * .075)) : 0;
}

export function drawSlipstream(ctx, x, y, height, amount, time, heading, reduced) {
    if (reduced || amount < .06 || !height) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(height * (heading || 1), height);
    ctx.globalAlpha *= amount * .72;
    const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, .38);
    wash.addColorStop(0, '#ffdaa76b');
    wash.addColorStop(.56, '#f7ae7335');
    wash.addColorStop(1, '#f8b87300');
    ctx.save();
    ctx.scale(1, .31);
    ctx.fillStyle = wash;
    ctx.fillRect(-.4, -.4, .8, .8);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
        const age = (time * 1.57 + i / 3) % 1;
        const a = Math.sin(Math.PI * age);
        const dir = heading ? 1 : i % 2 ? -1 : 1;
        const dx = dir * (-.075 - age * (heading ? .49 : .25));
        const dy = -.012 - .078 * age * age + .045 * Math.sin(age * 5 + i * 2.1);
        ctx.fillStyle = i === 1 ? '#ace5ec' : '#ffdfa0';
        ctx.beginPath();
        ctx.moveTo(dx, dy - .014 * a);
        ctx.quadraticCurveTo(dx, dy, dx - dir * a * .107, dy - .024 * age);
        ctx.quadraticCurveTo(dx, dy + .002, dx, dy + .014 * a);
        ctx.lineTo(dx + dir * .011 * a, dy);
        ctx.fill();
    }
    ctx.restore();
}
