import { architectureDepthPieces, legacyDepthPieces } from './LegacyDepth.js';

const priority = { legacy: 0, architecture: 1, scenery: 2, find: 3, rabbit: 4, pishi: 5, actor: 6, player: 7 };
const contact = z => Math.round(z * 4096);

export const CROSSING_SPAN = .56;

export function frontWeight(back, front) {
    const gap = contact(front) - contact(back);
    if (gap <= 0 || gap >= contact(CROSSING_SPAN)) return 0;
    const t = gap / contact(CROSSING_SPAN);
    return 1 - t * t * (3 - 2 * t);
}

export function compareContacts(a, b) {
    const first = a.behind ?? a, second = b.behind ?? b;
    return compareFeet(first, second) || first.serial - second.serial
        || Number(Boolean(a.behind)) - Number(Boolean(b.behind)) || compareFeet(a, b);
}

function compareFeet(a, b) {
    return contact(a.y) - contact(b.y) || compareBodyRank(a, b);
}

export function compareBodyRank(a, b) {
    const difference = (priority[a.kind] ?? 0) - (priority[b.kind] ?? 0);
    if (difference) return difference;
    if (a.kind === 'scenery') return 0;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function intersects(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function frameBounds(metrics) {
    const { anchorX, anchorY, pivotX, pivotY, frameWidth: w, frameHeight: h, rotation } = metrics;
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const x = anchorX + (.5 - pivotX) * w * cos - (.5 - pivotY) * h * sin;
    const y = anchorY + (.5 - pivotX) * w * sin + (.5 - pivotY) * h * cos;
    const rx = (Math.abs(w * cos) + Math.abs(h * sin)) / 2;
    const ry = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
    return { left: Math.floor(x - rx), right: Math.ceil(x + rx), top: Math.floor(y - ry), bottom: Math.ceil(y + ry) };
}

const SHRINK_WINDOW = 30;

export class SpriteSurface {
    constructor() {
        this.ink = null;
        this.resetDemand();
    }

    resetDemand() {
        this.smallUses = this.maxWidth = this.maxHeight = 0;
    }

    acquire(ctx, width, height) {
        if (width <= 0 || height <= 0 || width > 512 || height > 512) return null;
        const fresh = !this.ink;
        this.ink ??= ctx.canvas?.ownerDocument?.createElement('canvas')?.getContext('2d');
        if (!this.ink) return null;
        const { canvas } = this.ink;
        const w = 64 * Math.ceil(width / 64), h = 64 * Math.ceil(height / 64);
        if (fresh || w > canvas.width || h > canvas.height) {
            if (fresh || w > canvas.width) canvas.width = w;
            if (fresh || h > canvas.height) canvas.height = h;
            this.resetDemand();
        } else if (2 * w * h <= canvas.width * canvas.height) {
            this.maxWidth = Math.max(this.maxWidth, w);
            this.maxHeight = Math.max(this.maxHeight, h);
            if (++this.smallUses === SHRINK_WINDOW) {
                if (this.maxWidth < canvas.width) canvas.width = this.maxWidth;
                if (this.maxHeight < canvas.height) canvas.height = this.maxHeight;
                this.resetDemand();
            }
        } else if (this.smallUses) this.resetDemand();
        return this.ink;
    }

    dispose() {
        if (this.ink) this.ink.canvas.width = this.ink.canvas.height = 1;
        this.ink = null;
        this.resetDemand();
    }
}

function isolate(body, surface) {
    const { bounds, draw } = body;
    const left = Math.max(0, Math.floor(bounds.left)), top = Math.max(0, Math.floor(bounds.top));
    let patch;
    body.draw = ctx => {
        const width = Math.min(ctx.canvas.width, Math.ceil(bounds.right)) - left;
        const height = Math.min(ctx.canvas.height, Math.ceil(bounds.bottom)) - top;
        const ink = surface.acquire(ctx, width, height);
        if (ink) {
            ink.drawImage(ctx.canvas, left, top, width, height, 0, 0, width, height);
            patch = { canvas: ink.canvas, width, height };
        }
        draw(ctx);
    };
    return (ctx, piece, origin, scale) => {
        if (!patch) return;
        ctx.save();
        ctx.beginPath();
        for (const part of piece.parts ?? [piece]) {
            ctx.rect(origin.x + part.x * scale, origin.y + part.z * scale, part.width * scale, part.height * scale);
        }
        ctx.clip();
        const weight = frontWeight(body.y, piece.depth);
        if (weight) ctx.globalAlpha *= 1 - weight;
        const { canvas, width, height } = patch;
        ctx.drawImage(canvas, 0, 0, width, height, left, top, width, height);
        ctx.restore();
    };
}

function exclude(item, parts) {
    if (!item.exclusions) {
        const draw = item.draw;
        item.exclusions = [];
        item.draw = ctx => {
            ctx.save();
            try {
                for (const { left, top, right, bottom } of item.exclusions) {
                    ctx.beginPath();
                    ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
                    ctx.rect(left, top, right - left, bottom - top);
                    ctx.clip('evenodd');
                }
                draw(ctx);
            } finally {
                ctx.restore();
            }
        };
    }
    item.exclusions.push(...parts);
}

function pieceParts(piece, origin, scale, bounds) {
    if (!piece.parts) return [bounds];
    return piece.parts.map(part => {
        const left = origin.x + part.x * scale, top = origin.y + part.z * scale;
        return { left, top, right: left + part.width * scale, bottom: top + part.height * scale };
    });
}

function coveredParts(item, parts) {
    const { left, top, right, bottom } = item.bounds;
    return parts.filter(part => intersects(item.bounds, part)).map(part => ({
        left: Math.max(Math.floor(left), part.left), top: Math.max(Math.floor(top), part.top),
        right: Math.min(Math.ceil(right), part.right), bottom: Math.min(Math.ceil(bottom), part.bottom),
    }));
}

function keepCover() {}

export function queueBakedCover(queue, camera, surface, foyer, salon) {
    const bodies = queue.items.filter(isBody);
    const shadows = queue.items.filter(item => item.kind === 'ground' && item.bounds);
    if (!bodies.length && !shadows.length) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const scale = camera.pixelsPerUnit;
    const add = (pieces, kind) => {
        for (const piece of pieces) {
            const top = origin.y + piece.z * scale;
            const bottom = origin.y + piece.depth * scale;
            if (bottom <= 0 || top >= camera.viewportHeight) continue;
            const left = origin.x + piece.x * scale, right = left + piece.width * scale;
            if (right <= 0 || left >= camera.viewportWidth) continue;
            const bounds = { left, top, right, bottom };
            let parts;
            for (const shadow of shadows) {
                if (!intersects(shadow.bounds, bounds)) continue;
                parts ??= pieceParts(piece, origin, scale, bounds);
                const hits = parts.filter(part => intersects(shadow.bounds, part));
                if (hits.length) exclude(shadow, hits);
            }
            for (const body of bodies) {
                if (contact(body.y) >= contact(piece.depth) || !intersects(body.bounds, bounds)) continue;
                parts ??= pieceParts(piece, origin, scale, bounds);
                const hits = coveredParts(body, parts);
                if (!hits.length) continue;
                const crossing = frontWeight(body.y, piece.depth) > 0;
                if (crossing) body.restore ??= isolate(body, surface);
                else exclude(body, hits);
                queue.add({ layer: 20, y: piece.depth, kind, id: piece.id, bounds, behind: body,
                    covered: hits, draw: crossing ? ctx => body.restore(ctx, piece, origin, scale) : keepCover });
            }
        }
    };
    if (!salon) add(legacyDepthPieces(foyer, scale), 'legacy');
    add(architectureDepthPieces(foyer, salon), 'architecture');
}

function isBody(item) {
    return item.layer === 20 && item.bounds && priority[item.kind] >= priority.find;
}
