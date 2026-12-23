export const paintFrame = new WeakMap();
export const runnerFrames = new WeakSet();
const crops = new Map();
const resolution = 320;
const capacity = 20;

export function clearClassicFrames() {
    crops.clear();
}

function render(ctx, image, frame, x, y, width, height, reducedMotion, state) {
    const draw = paintFrame.get(frame);
    const direct = width > resolution || typeof document === 'undefined';
    if (direct) return draw(ctx, image, x, y, width, height, reducedMotion, state);
    let entry = crops.get(frame);
    if (!entry || entry.state !== state || entry.reducedMotion !== reducedMotion) {
        const first = crops.size >= capacity ? crops.keys().next().value : null;
        const surface = entry?.surface ?? crops.get(first)?.surface ?? document.createElement('canvas');
        if (first) crops.delete(first);
        if (surface.width !== resolution) surface.width = surface.height = resolution;
        const target = surface.getContext('2d');
        if (!target) return draw(ctx, image, x, y, width, height, reducedMotion, state);
        target.clearRect(0, 0, resolution, resolution);
        draw(target, image, 0, 0, resolution, resolution, reducedMotion, state);
        entry = { surface, reducedMotion, state };
    }
    crops.delete(frame);
    crops.set(frame, entry);
    ctx.save();
    if (!runnerFrames.has(frame)) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
    }
    ctx.drawImage(entry.surface, x, y, width, height);
    ctx.restore();
}

export function drawBoundFrame(ctx, image, frame, x, y, width, height, reducedMotion = false, state) {
    if (!paintFrame.has(frame)) return false;
    render(ctx, image, frame, x, y, width, height, reducedMotion, state);
    return true;
}

export function drawCharacterFrame(context, image, frame, x, y, width, height) {
    if (drawBoundFrame(context, image, frame, x, y, width, height)) return;
    const trim = frame.trim;
    if (trim) {
        const scaleX = width / trim.w;
        const scaleY = height / trim.h;
        x += trim.x * scaleX;
        y += trim.y * scaleY;
        width = frame.w * scaleX;
        height = frame.h * scaleY;
    }
    context.drawImage(image, frame.x, frame.y, frame.w, frame.h, x, y, width, height);
}
