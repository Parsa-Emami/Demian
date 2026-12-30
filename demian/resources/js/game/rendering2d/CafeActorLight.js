import { rallyOn } from './RallySettings.js';
import { cityEnabled } from './CityLight.js';
import { drawCharacterFrame } from '../characters/CharacterFrame.js';
import { drawHeliaAirPose } from './HeliaAirPose.js';

const SIZE = 128;
const masks = new WeakMap();

function createMask(ctx) {
    const canvas = ctx.canvas?.ownerDocument?.createElement('canvas');
    if (!canvas) return null;
    canvas.width = SIZE;
    canvas.height = SIZE * 2;
    const ink = canvas.getContext('2d');
    if (!ink) return null;
    const tint = ink.createLinearGradient(0, 0, 0, canvas.height);
    tint.addColorStop(0, 'rgba(49,41,76,.09)');
    tint.addColorStop(.5, 'rgba(25,21,49,.47)');
    tint.addColorStop(.5, 'rgba(255,235,180,.88)');
    if (cityEnabled) {
        tint.addColorStop(.58, '#ffe4b2d8');
        tint.addColorStop(.66, '#acbde62b');
        tint.addColorStop(.72, '#c6bdb52c');
        tint.addColorStop(.81, '#ffcb786b');
        tint.addColorStop(.92, '#8592b749');
        tint.addColorStop(.965, '#fec795a5');
    }
    tint.addColorStop(1, 'rgba(255,191,101,0)');
    ink.fillStyle = tint;
    return { canvas, ink };
}

function projectPlayer(ink, metrics, stamp) {
    if (!stamp || metrics.rotation) return false;
    const { frameWidth, frameHeight, pivotX, pivotY, anchorX, anchorY } = metrics;
    ink.save();
    try {
        ink.imageSmoothingEnabled = true;
        ink.imageSmoothingQuality = 'high';
        ink.scale(SIZE / frameWidth, SIZE / frameHeight);
        ink.translate(pivotX * frameWidth - anchorX, pivotY * frameHeight - anchorY);
        return stamp(ink);
    } finally {
        ink.restore();
    }
}

function silhouette(ctx, image, frame, metrics, quality, stamp) {
    const live = quality === 'high' ? metrics.lightPose : null;
    if (!masks.has(ctx)) masks.set(ctx, createMask(ctx));
    const mask = masks.get(ctx);
    if (!mask) return null;
    if (mask.frame === frame && mask.source?.deref() === image
        && mask.reduced === live?.reduced && (!live || mask.track === live.flight.track)) return mask.canvas;
    const { ink, canvas } = mask;
    ink.clearRect(0, 0, SIZE, SIZE * 2);
    if (live && (projectPlayer(ink, metrics, stamp)
        || drawHeliaAirPose(ink, live.atlas, live.exposure, live.flight, 0, 0, SIZE, SIZE, live.reduced))) {
        ink.drawImage(canvas, 0, 0, SIZE, SIZE, 0, SIZE, SIZE, SIZE);
    } else {
        drawCharacterFrame(ink, image, frame, 0, 0, SIZE, SIZE);
        drawCharacterFrame(ink, image, frame, 0, SIZE, SIZE, SIZE);
    }
    ink.globalCompositeOperation = 'source-in';
    ink.fillRect(0, 0, SIZE, SIZE * 2);
    ink.globalCompositeOperation = 'source-over';
    if (globalThis.WeakRef && mask.source?.deref() !== image) mask.source = new WeakRef(image);
    mask.frame = frame;
    mask.track = live?.flight.track;
    mask.reduced = live?.reduced;
    return canvas;
}

export function drawCafeCast(ctx, image, frame, metrics, quality, lamp, stamp) {
    if ((quality !== 'balanced' && quality !== 'high') || metrics.bodyHeight < 40) return null;
    const mask = silhouette(ctx, image, frame, metrics, quality, stamp);
    if (!mask) return null;
    const { anchorX, anchorY, screen, frameWidth, frameHeight, pivotX, pivotY } = metrics;
    const lift = Math.max(0, screen.y - anchorY);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha *= 1 - .7 * Math.min(1, metrics.jumpHeight / 3.2);
    const soft = rallyOn('shadows');
    if (soft) ctx.imageSmoothingQuality = 'low';
    const shear = (soft ? -.45 : -.37) + .58 * (lamp?.x ?? 0) * (lamp?.energy ?? 0);
    const depth = (soft ? -.29 : -.23) + .11 * (lamp?.z ?? 0) * (lamp?.energy ?? 0);
    ctx.transform(.92, 0, shear, depth, anchorX - shear * lift, screen.y - depth * lift);
    ctx.rotate(metrics.rotation);
    if (soft) {
        const penumbra = frameWidth * (1.1 + .07 * Math.min(1, lift / frameHeight));
        const alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * .37;
        ctx.drawImage(mask, 0, 0, SIZE, SIZE, -pivotX * penumbra, -pivotY * frameHeight, penumbra, frameHeight);
        ctx.globalAlpha = alpha * .85;
    }
    ctx.drawImage(mask, 0, 0, SIZE, SIZE, -pivotX * frameWidth, -pivotY * frameHeight, frameWidth, frameHeight);
    ctx.restore();
    return mask;
}

export function drawCafeRim(ctx, mask, x, y, width, height, lamp) {
    const edge = Math.min(2, Math.max(.75, height * .01));
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const scatter = rallyOn('scattering');
    if (scatter) ctx.imageSmoothingQuality = 'low';
    if (cityEnabled) ctx.globalAlpha *= .71 + .29*(lamp?.energy ?? 0);
    const side = -1 + 2 * (lamp?.x ?? 0) * (lamp?.energy ?? 0);
    const rimX = x + edge * Math.max(-1, side);
    ctx.drawImage(mask, 0, SIZE, SIZE, SIZE, rimX, y - edge, width, height);
    if (scatter) {
        ctx.globalAlpha *= .36;
        ctx.drawImage(mask, 0, SIZE, SIZE, SIZE, rimX, y - 1.62 * edge, width, height);
    }
    ctx.restore();
}
