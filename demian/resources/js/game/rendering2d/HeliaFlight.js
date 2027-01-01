const clamp = value => Math.min(1, Math.max(0, value));
const moving = /^(walk|run|sprint|start|dash|turn|skid|tiptoe)(-|$)/;
const airborne = /^(takeoff|jump|hop|fall|hover|land|hard-landing)(-|$)/;

const flights = new WeakMap();

function advanceHeliaFlight(actor, dt, speed, state) {
    const action = actor.state ?? actor.animator?.animationName;
    const goal = airborne.test(action) && !actor.grounded ? .86
        : moving.test(action) && speed > .035 ? (action === 'walk' ? .72 : action === 'sprint' ? 1 : .9) : 0;
    const current = state.strength;
    const rate = goal > current ? 21 : 16;
    const elapsed = Math.min(dt, .25);
    const decay = Math.exp(-rate * elapsed);
    const velocity = state.velocity;
    const c = velocity + rate * (current - goal);
    const strength = goal + (current - goal + c * elapsed) * decay;
    state.previous = current;
    state.strength = strength < .001 && !goal ? 0 : clamp(strength);
    state.velocity = (velocity - rate * elapsed * c) * decay;
}

export function sampleHeliaFlight(actor, alpha = 1, reduced = false) {
    const slug = actor.slug ?? actor.atlas?.meta?.slug;
    if (slug !== 'helia' && (!actor.atlas?.contours?.paintWorld || actor.atlas.meta?.slug !== slug)) return null;
    const clock = actor.presentationTime ?? 0;
    let state = flights.get(actor);
    if (!state || state.clock > clock) {
        state = { track: {}, strength: 0, previous: 0, velocity: 0, clock: Math.max(0, clock - 1 / 60) };
        flights.set(actor, state);
    }
    if (clock > state.clock) {
        const speed = actor.speedValue ?? (typeof actor.speed === 'function' ? actor.speed() : 1);
        advanceHeliaFlight(actor, clock - state.clock, speed, state);
        state.clock = clock;
    }
    const phase = clamp(alpha);
    const action = actor.state ?? actor.animator?.animationName;
    const amount = state.previous + (state.strength - state.previous) * phase;
    const drift = reduced ? 0 : Math.sin(clock * 4.6 - .84);
    const handoff = actor.animator?.worldLocomotion?.sampleHandoff?.(phase);
    const plant = actor.animator?.worldLocomotion?.samplePlant?.(phase);
    const height = actor.jumpHeight;
    const previous = actor.previousRenderPose?.jumpHeight;
    const from = Number.isFinite(previous) ? previous : height;
    const descent = actor.grounded === false && action === 'fall' && Number.isFinite(height)
        ? clamp(1 - (from + phase * (height - from)) / .65) : 0;
    const approach = descent * descent * (3 - 2 * descent);
    return { clock, track: state.track, time: clock + (phase - 1) / 60, amount, drift, handoff, plant, approach, airborne: actor.grounded === false && airborne.test(action) };
}
