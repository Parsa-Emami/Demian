const marks = new Map([
    ['open-world', 'M16 3a13 13 0 1 1 0 26 13 13 0 1 1 0-26ZM22 10l-4 8-8 4 4-8zM16 3v3m13 10h-3M16 26v3M3 16h3'],
    ['dino-run', 'M3 10h7M2 15h5M4 20h5M17 7l4 4-4 7 3 2 4-9 5 5-6 10H11l1-3 5-1-8-5zM22 22h3'],
    ['after-hours', 'M21 5a12 12 0 1 0 6 16 11 11 0 0 1-13-13M24 3l-5 8h5l-3 7 8-10h-5z'],
    ['cafe-rush', 'M4 14h18v3a9 9 0 0 1-18 0zM22 15h3a4 4 0 0 1 0 8h-5M4 28h20M9 10c3-3-3-3 0-6m5 6c3-4-3-4 0-8m5 8c3-3-3-3 0-6'],
    ['cafe-critters', 'M11 14C2 1 14-4 16 12c2-16 14-11 5 2 11 8 4 15-5 15s-16-7-5-15ZM11 20v1m10-1v1m-6 2 1 1 1-1'],
    ['coffee-crash', 'M16 2l6 7-6 6-6-6zM9 17l6 6-6 7-6-7zM23 17a6 6 0 1 0 0 12 6 6 0 1 0 0-12ZM20 26c0-5 6-1 6-6'],
    ['cafe-drift', 'M3 22h26l-4 4H7zM6 19a10 10 0 0 1 20 0zM16 9V5m-2 0h4M3 9h5m-6 5h2m19-8h4'],
    ['boss-arena', 'M6 4l10 4 10-4v12q0 8-10 13Q6 24 6 16zM16 12l2 4 4 1-4 2-2 4-2-4-4-2 4-1z'],
]);

export function gameInsignia(gameId) {
    return marks.get(gameId) ?? 'M16 2l4 10 10 4-10 4-4 10-4-10-10-4 10-4z';
}
