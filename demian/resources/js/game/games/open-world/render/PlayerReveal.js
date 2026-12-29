import { compareContacts, intersects, SpriteSurface } from './WorldDepth.js';

export function revealHeight({ metrics, frame }) {
    const { frameHeight, bodyHeight, pivotY } = metrics;
    const trim = frame.trim;
    const crown = trim?.h > 0 ? (pivotY - trim.y / trim.h) * frameHeight : bodyHeight;
    return Math.min(frameHeight, bodyHeight * 1.08, Math.max(bodyHeight * .35, crown));
}

export default class PlayerReveal {
    constructor() {
        this.surface = new SpriteSurface();
        this.region = null;
    }

    begin() {
        this.region = null;
    }

    measure(ctx, sprite, player, items) {
        const { metrics } = sprite;
        if (!metrics || !ctx.canvas) return;
        const { anchorY } = metrics;
        const height = revealHeight(sprite);
        const left = Math.max(0, player.bounds.left);
        const right = Math.min(ctx.canvas.width, player.bounds.right);
        const top = Math.max(0, player.bounds.top);
        const bottom = Math.min(ctx.canvas.height, player.bounds.bottom, Math.ceil(anchorY - height * .21));
        const width = right - left, rows = bottom - top;
        if (width <= 0 || rows <= 0) return;
        const upright = !metrics.rotation && !metrics.flight?.amount;
        const reach = metrics.bodyWidth * (upright ? .5 : .9);
        const body = {
            left: Math.max(left, metrics.anchorX - reach), right: Math.min(right, metrics.anchorX + reach),
            top: upright ? Math.max(top, Math.floor(anchorY - height) - 2) : top, bottom,
        };
        if (body.left >= body.right || body.top >= body.bottom) return;
        if (!items.some(item => item.bounds && intersects(item.artBounds ?? item.bounds, body) && (item.layer === 22
            || item.behind?.kind === 'player' && (!item.covered || item.covered.some(part => intersects(part, body)))
            || item.layer === 20 && !item.behind && compareContacts(item, player) > 0))) return;

        return { left, top, width, rows, anchorY, height };
    }

    capture(ctx, sprite, player, items, region = this.measure(ctx, sprite, player, items)) {
        if (!region) return;
        const { left, top, width, rows, anchorY, height } = region;
        const ink = this.surface.acquire(ctx, width, rows);
        if (!ink) return;
        ink.clearRect(0, 0, width, rows);
        ink.save();
        ink.translate(-left, -top);
        player.silhouette(ink);
        ink.restore();

        ink.save();
        ink.globalCompositeOperation = 'destination-in';
        const falloff = ink.createLinearGradient(0, anchorY - top - height, 0, anchorY - top);
        falloff.addColorStop(0, 'rgba(0,0,0,.72)');
        falloff.addColorStop(.26, 'rgba(0,0,0,.65)');
        falloff.addColorStop(.53, 'rgba(0,0,0,.23)');
        falloff.addColorStop(.79, 'rgba(0,0,0,0)');
        ink.fillStyle = falloff;
        ink.fillRect(0, 0, width, rows);
        ink.restore();
        this.region = { left, top, width, rows };
    }

    present(ctx) {
        if (!this.region) return;
        const { left, top, width, rows } = this.region;
        ctx.drawImage(this.surface.ink.canvas, 0, 0, width, rows, left, top, width, rows);
        this.region = null;
    }

    dispose() {
        this.surface.dispose();
        this.region = null;
    }
}
