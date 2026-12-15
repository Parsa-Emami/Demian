export const DIRECTIONS = Object.freeze(['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']);

export function directionFromVector(vector, fallback = 'e', hysteresis = 0) {
    const x = Number(vector?.x) || 0;
    const z = Number(vector?.z) || 0;
    if (x * x + z * z < 0.0004) {
        return fallback;
    }

    const angle = Math.atan2(z, x);
    const width = Math.PI / 4;
    const previous = DIRECTIONS.indexOf(fallback);
    if (previous >= 0 && hysteresis > 0) {
        const difference = angle - previous * width;
        const offset = Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference)));
        if (offset < width / 2 + hysteresis) return fallback;
    }
    const sector = Math.round(angle / width);
    const normalized = ((sector % 8) + 8) % 8;
    return DIRECTIONS[normalized];
}

export function directionProfile(direction) {
    const isVertical = direction === 'n' || direction === 's';
    const isDiagonal = ['ne', 'se', 'sw', 'nw'].includes(direction);
    const depthSign = direction.includes('n') ? -1 : direction.includes('s') ? 1 : 0;

    return {
        isVertical,
        isDiagonal,
        depthSign,
        horizontalSign: direction.includes('w') ? -1 : direction.includes('e') ? 1 : 0,
    };
}
