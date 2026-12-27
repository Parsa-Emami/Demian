import { characterGravity } from '../../characters/CharacterLocomotionModel.js';
import { RUNNER_TICK, ULTIMATE_RULES as rules } from './RunnerUltimateRules.js';

export function ultimateInput(input, grounded, downGesture = false) {
    const down = Boolean(input.duck || input.slide || downGesture);
    return { jump: Boolean(input.jump), jumpHeld: Boolean(input.jumpHeld),
        duck: down && grounded, fastFall: down && !grounded };
}

export function newRunnerBody() {
    return { y: 0, vy: 0, surface: 'ground', coyote: rules.coyoteTicks, buffer: 0, jumps: 0,
        duck: false, fastFall: false, landingSpeed: 0, launched: false };
}

export function advanceRunnerBody(body, surfaces, input) {
    body.landingSpeed = 0;
    body.launched = false;
    const support = surfaces.find(surface => surface.id === body.surface);
    body.surface = support?.id ?? null;
    if (support) {
        body.y = support.y;
        body.vy = 0;
        body.coyote = rules.coyoteTicks;
        body.jumps = 0;
        body.fastFall = false;
    }

    body.buffer = input.jump ? rules.jumpBufferTicks : Math.max(0, body.buffer - 1);
    const airJump = !support && body.coyote === 0;
    if (body.buffer > 0 && !input.duck && !input.fastFall
        && (!airJump || (input.jump && Math.max(1, body.jumps) < rules.maxJumps))) {
        body.jumps = airJump ? Math.max(body.jumps, 1) + 1 : 1;
        body.vy = rules.jumpSpeed * rules.airJumpFactor ** (body.jumps - 1);
        body.surface = null;
        body.coyote = 0;
        body.buffer = 0;
        body.fastFall = false;
        body.launched = true;
    }

    if (body.surface === null) {
        if (input.fastFall && !body.fastFall) {
            body.fastFall = true;
            body.vy = Math.min(body.vy, -rules.fastFallSpeed);
            body.coyote = 0;
        }
        const fromY = body.y;
        const gravity = characterGravity(body.vy, rules.jumpSpeed, rules.gravity, Boolean(input.jumpHeld));
        body.vy -= (gravity + (body.fastFall ? rules.fastFallGravity : 0)) * RUNNER_TICK;
        body.y += body.vy * RUNNER_TICK;
        for (const surface of surfaces) {
            if (fromY < surface.previousY || body.y > surface.y || body.vy > 0) continue;
            body.landingSpeed = -body.vy;
            body.surface = surface.id;
            body.y = surface.y;
            body.vy = 0;
            body.fastFall = false;
            body.coyote = rules.coyoteTicks;
            body.jumps = 0;
            break;
        }
        if (body.surface === null) body.coyote = Math.max(0, body.coyote - 1);
    }
    body.duck = body.surface !== null && Boolean(input.duck || input.fastFall);
}

export function ultimateBodyBounds(distance, y, duck) {
    return { x: distance - rules.bodyWidth / 2, w: rules.bodyWidth, y: y + 3,
        h: (duck ? rules.duckHeight : rules.bodyHeight) - 4 };
}

export function sweptOverlap(a, nextA, b, nextB) {
    let start = 0;
    let end = 1;
    for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
        const delta = a[axis] - b[axis];
        const velocity = (nextA[axis] - nextB[axis]) - delta;
        if (velocity === 0) {
            if (delta <= -a[size] || delta >= b[size]) return false;
            continue;
        }
        const enter = (-a[size] - delta) / velocity;
        const exit = (b[size] - delta) / velocity;
        start = Math.max(start, Math.min(enter, exit));
        end = Math.min(end, Math.max(enter, exit));
        if (start >= end) return false;
    }
    return true;
}
