import { drawCharacterFrame } from '../characters/CharacterFrame.js';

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
    tint.addColorStop(1, 'rgba(255,191,101,0)');
    ink.fillStyle = tint;
    return { canvas, ink };
}

function silhouette(ctx, image, frame) {
    if (!masks.has(ctx)) masks.set(ctx, createMask(ctx));
    const mask = masks.get(ctx);
    if (!mask) return null;
    if (mask.frame === frame && mask.source?.deref() === image) return mask.canvas;
    const { ink, canvas } = mask;
    ink.clearRect(0, 0, SIZE, SIZE * 2);
    drawCharacterFrame(ink, image, frame, 0, 0, SIZE, SIZE);
    drawCharacterFrame(ink, image, frame, 0, SIZE, SIZE, SIZE);
    ink.globalCompositeOperation = 'source-in';
    ink.fillRect(0, 0, SIZE, SIZE * 2);
    ink.globalCompositeOperation = 'source-over';
    if (globalThis.WeakRef && mask.source?.deref() !== image) mask.source = new WeakRef(image);
    mask.frame = frame;
    return canvas;
}

export function drawCafeCast(ctx, image, frame, metrics, quality) {
    if ((quality !== 'balanced' && quality !== 'high') || metrics.bodyHeight < 40) return null;
    const mask = silhouette(ctx, image, frame);
    if (!mask) return null;
    const { anchorX, anchorY, screen, frameWidth, frameHeight, pivotX, pivotY } = metrics;
    const lift = Math.max(0, screen.y - anchorY);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha *= 1 - .7 * Math.min(1, metrics.jumpHeight / 3.2);
    ctx.transform(.92, 0, -.37, -.23, anchorX + .37 * lift, screen.y + .23 * lift);
    ctx.rotate(metrics.rotation);
    ctx.drawImage(mask, 0, 0, SIZE, SIZE, -pivotX * frameWidth, -pivotY * frameHeight, frameWidth, frameHeight);
    ctx.restore();
    return mask;
}

export function drawCafeRim(ctx, mask, x, y, width, height) {
    const edge = Math.min(2, Math.max(.75, height * .01));
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mask, 0, SIZE, SIZE, SIZE, x - edge, y - edge, width, height);
    ctx.restore();
}
