const width = 168;
const height = 114;
let beacon;

function paint(ink, color, path) {
    ink.fillStyle = color;
    ink.fill(new Path2D(path));
}

function plate(doc) {
    const canvas = doc.createElement('canvas');
    const ink = canvas?.getContext('2d');
    if (!ink) return null;
    canvas.width = width * 2;
    canvas.height = height * 2;
    ink.scale(2, 2);
    const dusk = '#342440';
    const gold = '#ffcd81';
    const stone = ink.createLinearGradient(94, 0, 115, 0);
    stone.addColorStop(0, '#ffdc9c');
    stone.addColorStop(.28, '#d78960');
    stone.addColorStop(.42, '#714054');
    stone.addColorStop(.67, '#382340');
    stone.addColorStop(.98, '#854a4d');
    const beam = ink.createLinearGradient(0, 22, 105, 22);
    beam.addColorStop(0, '#fff3b300');
    beam.addColorStop(.77, '#ffd99190');
    beam.addColorStop(1, '#fff6ba');
    paint(ink, beam, 'M103 15L0 21V42L103 22Z');
    paint(ink, '#704354', 'M33 87L53 79L69 77L78 69L120 63L138 72L144 73L159 83L164 87Z');
    paint(ink, dusk, 'M18 88L41 84L47 79L59 78L68 70L82 69L90 63L107 61L120 66L130 65L135 75L151 77L168 88Z');
    paint(ink, '#ad5a51', 'M43 84L55 79L60 79L52 86ZM64 79L70 71L78 70L71 77ZM79 79L93 65L97 66L90 73ZM111 68L129 67L126 73L119 70Z');
    paint(ink, '#211e35', 'M54 88L84 77L94 78L102 70L109 74L120 74L120 79L144 88Z');
    paint(ink, dusk, 'M95 13L103 6L104 1L105 1L106 6L115 13H112V23H117V26L112 30L116 67H91L97 30L92 26V23H96V13Z');
    paint(ink, stone, 'M98 30H111L114 65H93ZM65 58L72 52L80 58V70H65ZM81 58H97V68H81Z');
    paint(ink, '#aa4145', 'M97 37L111 32L112 39L96 44ZM95 51L112 46L113 53L94 58ZM62 59L72 50L87 50L97 58H80L72 53L66 59Z');
    paint(ink, dusk, 'M80 58H94V68H80ZM102 65V59Q104 55 106 59V65Z');
    paint(ink, gold, 'M95 13L103 6L99 12ZM97 14H111V23H97ZM93 24H114V25H93ZM97 29H111V30H97ZM69 61H72V65H69ZM83 60H85V64H83ZM89 60H91V64H89ZM103 34H105V37H103ZM103 47H105V50H103Z');
    paint(ink, dusk, 'M99 14H100V23H99ZM108 14H109V23H108Z');
    const light = ink.createRadialGradient(103, 18, 0, 103, 18, 16);
    light.addColorStop(0, '#fffde3');
    light.addColorStop(.18, '#fff9bfe6');
    light.addColorStop(.55, '#ffbc6475');
    light.addColorStop(1, '#ff944200');
    ink.fillStyle = light;
    ink.fillRect(87, 2, 32, 32);
    for (let n = 0; n < 8; n++) {
        const length = 65 - 7 * n;
        ink.fillStyle = n % 2 ? '#37294293' : '#ffda8baf';
        ink.fillRect(99 - length + Math.cos(5 * n) * 4, 90 + n * 3, length * 2, 1.6);
    }
    return canvas;
}

export function coastline(ctx, x, y, towerHeight, reflection, facing = 1) {
    if (!globalThis.Path2D || !(towerHeight > 0) || !ctx.canvas?.ownerDocument) return;
    beacon ??= plate(ctx.canvas.ownerDocument);
    if (!beacon) return;
    const rows = reflection ? height : 89;
    const scale = towerHeight / 88;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing, scale);
    ctx.drawImage(beacon, 0, 0, width * 2, rows * 2, -104, -88, width, rows);
    ctx.restore();
}
