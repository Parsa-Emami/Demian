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

    capture(ctx, sprite, player, items) {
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
        const body = { left, top, right, bottom };
        if (!items.some(item => item.bounds && intersects(item.bounds, body) && (item.layer === 22
            || item.behind?.kind === 'player'
            || item.layer === 20 && !item.behind && compareContacts(item, player) > 0))) return;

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
        ink.globalCompositeOperation = 'source-in';
        ink.drawImage(ctx.canvas, left, top, width, rows, 0, 0, width, rows);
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
