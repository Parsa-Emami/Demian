import { ARENA } from './CombatRules.js';

export function boundX(x, halfWidth) {
    return Math.max(ARENA.left + halfWidth, Math.min(ARENA.right - halfWidth, x));
}

export function faceToward(from, target, fallback) {
    return Math.sign(target - from) || fallback;
}

export function intersectsStrike(origin, direction, reach, low, high, target) {
    const end = origin + direction * reach;
    return Math.min(origin, end) < target.x + target.halfWidth
        && Math.max(origin, end) > target.x - target.halfWidth
        && low < target.y + target.bodyHeight
        && high > target.y;
}

export function separateFighters(player, boss, previousSide) {
    if (player.y >= boss.bodyHeight) return;
    const distance = boss.halfWidth + player.halfWidth;
    const side = previousSide || faceToward(boss.x, player.x, -1);
    player.x = boundX(side < 0 ? Math.min(player.x, boss.x - distance)
        : Math.max(player.x, boss.x + distance), player.halfWidth);
    boss.x = boundX(side < 0 ? Math.max(boss.x, player.x + distance)
        : Math.min(boss.x, player.x - distance), boss.halfWidth);
}
