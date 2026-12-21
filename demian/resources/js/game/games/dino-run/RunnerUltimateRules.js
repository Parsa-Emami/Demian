import rules from '../../../../game/runner-rules.json' with { type: 'json' };

export const ULTIMATE_RULES = Object.freeze({
    version: 'demian-runner-ultimate-v3',
    tickRate: rules.tickRate,
    maxTicks: rules.maxTicks,
    maxTransitions: rules.maxTransitions,
    playerX: rules.playerX,
    bodyWidth: rules.bodyWidth,
    bodyHeight: rules.bodyHeight,
    duckHeight: rules.duckHeight,
    startSpeed: 355,
    maxSpeed: 730,
    speedRamp: 5.2,
    jumpSpeed: rules.jumpSpeed,
    gravity: rules.gravity,
    coyoteTicks: 6,
    jumpBufferTicks: 8,
    maxJumps: 2,
    airJumpFactor: .83,
    fastFallSpeed: 570,
    fastFallGravity: 1300,
    fallLimit: -108,
    attackers: Object.freeze([...rules.attackers]),
    leadTicks: 150,
    exitTicks: 84,
    comboTicks: 180,
    maxCombo: 8,
    nearMissDistance: 12,
});

export const ULTIMATE_BEST_KEY = `demian.dino-run.best.${ULTIMATE_RULES.version}`;
export const RUNNER_TICK = 1 / ULTIMATE_RULES.tickRate;
const speedPerTick = ULTIMATE_RULES.speedRamp * RUNNER_TICK;
const rampTicks = Math.floor((ULTIMATE_RULES.maxSpeed - ULTIMATE_RULES.startSpeed) / speedPerTick);

export function ultimateSpeed(tick) {
    return Math.min(ULTIMATE_RULES.maxSpeed, ULTIMATE_RULES.startSpeed + tick * speedPerTick);
}

export function ultimateDistance(tick) {
    const ramp = Math.min(tick, rampTicks);
    return (ramp * ULTIMATE_RULES.startSpeed + ramp * (ramp + 1) / 2 * speedPerTick
        + (tick - ramp) * ULTIMATE_RULES.maxSpeed) * RUNNER_TICK;
}

const pace = [
    [0, 102, 17], [10, 89, 15], [25, 78, 14], [45, 71, 12], [75, 64, 10],
    [110, 59, 9], [155, 55, 8], [220, 51, 7], [320, 48, 5], [480, 46, 4],
];

export function ultimatePressure(tick) {
    const time = Math.max(0, tick * RUNNER_TICK);
    let i = 0;
    while (i + 1 < pace.length && time >= pace[i + 1][0]) i++;
    const [start, base, spread] = pace[i];
    const [end, target, width] = pace[i + 1] ?? pace[i];
    const blend = end === start ? 0 : (time - start) / (end - start);
    return { level: i + 1, interval: base + (target - base) * blend, spread: spread + (width - spread) * blend };
}
