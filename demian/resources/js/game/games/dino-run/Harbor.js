import { skyFerry } from '../../rendering2d/SkyFerry.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { swallows } from '../../rendering2d/Horizon.js';

const panes = [
    [-131, -110], [-108, -90], [-88, -73], [-45, -31], [-29, -.5], [1.6, 31],
    [33, 46], [75, 90], [92, 119], [121, 150], [152, 166],
];
let vessel;

function sailboat(doc) {
    if (vessel) return vessel;
    const boat = doc.createElement('canvas');
    const ink = boat.getContext('2d');
    if (!ink) return null;
    boat.width = 224;
    boat.height = 192;
    ink.scale(2, 2);
    const paint = (color, d, edge) => {
        const path = new Path2D(d);
        ink.fillStyle = color;
        ink.fill(path);
        if (edge) {
            ink.lineWidth = 1.3;
            ink.strokeStyle = edge;
            ink.stroke(path);
        }
    };
    const dusk = '#39233d';
    paint(dusk, 'M19 61L46 9L46 3H48V62H66V16H68L92 61H90L68 20V60H47V10L21 61Z');
    paint('#9a4742', 'M47 3L60 5L47 8ZM68 16L79 17L68 20Z');
    const canvas = ink.createLinearGradient(23, 45, 80, 52);
    canvas.addColorStop(0, '#ffc178');
    canvas.addColorStop(.26, '#ffefb5');
    canvas.addColorStop(.42, '#b75f42');
    canvas.addColorStop(.72, '#612b46');
    canvas.addColorStop(1, '#ffc672');
    paint(canvas, 'M43 19Q28 30 18 55Q27 51 43 54ZM49 10Q64 18 63 47L49 53ZM70 24Q86 39 85 54Q76 51 70 52Z', dusk);
    paint('#99443c', 'M40 27L37 53L40 53ZM50 18Q55 27 55 49L52 50Z');
    paint(dusk, 'M11 56Q48 62 100 54L84 68L23 68ZM23 52H38V63H23Z');
    paint('#ffc46b', 'M15 58Q48 62 95 56L91 59Q60 64 18 60ZM25 54H29V57H25ZM31 54H35V57H31Z');
    for (let i = 0; i < 7; i++) {
        const length = 28 - 3 * i;
        ink.fillStyle = i % 2 ? '#ffe4a3ab' : '#4120449c';
        ink.fillRect(56 - length + Math.cos(i * 7) * 5, 70 + 3 * i, length * 2, 1.8);
    }
    return vessel = boat;
}

export function harborWindow(ctx, x, w, h, view, reduced, coastline) {
    const center = x + w * .578;
    if (!(h > 0) || center < -w * .19 || center > view + w * .19 || !ctx.canvas?.ownerDocument || !globalThis.Path2D) return;
    const boat = sailboat(ctx.canvas.ownerDocument);
    if (!boat) return;
    const drift = reduced || !rallyOn('motion') ? 0 : (view * .5 - center) / h;
    ctx.save();
    ctx.translate(center, 0);
    ctx.scale(h / 330, h / 330);
    ctx.beginPath();
    for (const [left, right] of panes) {
        ctx.rect(left, 89, right - left, left < -50 ? 50 : 86);
    }
    ctx.clip();
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha *= .75;
    const rows = rallyOn('reflection') ? boat.height : 138;
    skyFerry(ctx, 110 + drift * 54, 108, 34, drift * 3);
    coastline?.(ctx, 21 + drift * 35, 146, 36, rallyOn('reflection'));
    ctx.drawImage(boat, 0, 0, boat.width, rows, -39 + drift * 78, 126, 40, 40 * rows / boat.width);
    ctx.drawImage(boat, 0, 0, boat.width, rows, 92 + drift * 96, 135, 21, 21 * rows / boat.width);
    swallows(ctx, 19 + drift * 84, 99 + Math.sin(drift * 5) * 6, .91, drift * 17);
    swallows(ctx, -113 + drift * 91, 102, .58, drift * 9);
    ctx.restore();
}
