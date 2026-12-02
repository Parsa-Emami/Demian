import rules from '../../../../game/runner-rules.json' with { type: 'json' };

export const ULTIMATE_RULES = Object.freeze({
    version: 'demian-runner-ultimate-v1',
    tickRate: rules.tickRate,
    maxTicks: rules.maxTicks,
    maxTransitions: rules.maxTransitions,
    playerX: rules.playerX,
    bodyWidth: rules.bodyWidth,
    bodyHeight: rules.bodyHeight,
    duckHeight: rules.duckHeight,
    startSpeed: 355,
    maxSpeed: 610,
    speedRamp: 3.8,
    jumpSpeed: rules.jumpSpeed,
    gravity: rules.gravity,
    coyoteTicks: 6,
    jumpBufferTicks: 8,
    maxJumps: 2,
    airJumpFactor: .83,
    fastFallSpeed: 570,
    fastFallGravity: 1300,
    fallLimit: -108,
    leadTicks: 150,
    exitTicks: 90,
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
