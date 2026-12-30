export const ARENA_CLEAR = '#090e14';

function repeatedView(ctx, stage, layer, x, dim, height) {
    const plate = stage.plate ??= {};
    const quality = ctx.imageSmoothingQuality;
    if (plate.layer !== layer || plate.x !== x || plate.dim !== dim || plate.quality !== quality) {
        plate.layer = layer;
        plate.x = x;
        plate.dim = dim;
        plate.quality = quality;
        plate.frames = 0;
    }
    if (++plate.frames < 3) return null;
    if (!plate.canvas) {
        const canvas = ctx.canvas.ownerDocument.createElement('canvas');
        canvas.width = stage.width;
        canvas.height = height;
        plate.canvas = canvas;
        plate.ink = canvas.getContext('2d', { alpha: false });
        canvas.addEventListener('contextlost', () => { plate.frames = 0; });
    }
    const ink = plate.ink;
    if (!ink || ink.isContextLost?.()) {
        plate.frames = 0;
        return null;
    }
    if (plate.frames === 3) {
        ink.imageSmoothingQuality = quality;
        ink.fillStyle = ARENA_CLEAR;
        ink.fillRect(0, 0, stage.width, height);
        ink.drawImage(stage.canvas, 0, 0);
        ink.drawImage(layer.canvas, x, 0, dim, height);
    }
    return plate.canvas;
}

export function drawCourtPlate(ctx, stage, layer, x, dim, height) {
    if (stage && layer.room && stage.width * height <= 1600000
        && ctx.imageSmoothingEnabled && (dim !== layer.canvas.width || !Number.isInteger(x))) {
        const plate = repeatedView(ctx, stage, layer, x, dim, height);
        if (plate) {
            ctx.drawImage(plate, 0, 0);
            return;
        }
    }
    if (stage) ctx.drawImage(stage.canvas, 0, 0);
    ctx.drawImage(layer.canvas, x, 0, dim, height);
}
