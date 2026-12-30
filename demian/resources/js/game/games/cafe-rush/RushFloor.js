import { sideWindows } from '../../rendering2d/CafeSpandrel.js';
import { coffeeBranches } from '../../rendering2d/CoffeeBranch.js';
import { contactShade, lightShaft, paintMaterial, rallyRevision } from '../../rendering2d/RallyLight.js';

const pixelBudget = 2000000;

export default class RushFloor {
    constructor() {
        this.hits = 0;
        this.builds = 0;
    }

    draw(ctx, camera, board, quality, cinematic) {
        const { viewportWidth: w, viewportHeight: h, pixelsPerUnit: p } = camera;
        if (this.lost || this.ink?.isContextLost?.()) this.dispose();
        if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || w * h > pixelBudget
            || ctx.globalAlpha !== 1 || ctx.globalCompositeOperation !== 'source-over') {
            this.last = null;
            return this.paint(ctx, camera, board, quality, cinematic);
        }
        const key = [w, h, p, board.x, board.y, board.width, board.height, quality, cinematic,
            rallyRevision(), Boolean(globalThis.navigator?.connection?.saveData),
            ctx.imageSmoothingEnabled, ctx.imageSmoothingQuality].join('/');
        const moving = this.last !== key;
        this.last = key;
        if (this.key === key) {
            this.hits++;
            ctx.drawImage(this.canvas, 0, 0);
            return;
        }
        if (moving) return this.paint(ctx, camera, board, quality, cinematic);
        if (!this.canvas) {
            const canvas = ctx.canvas?.ownerDocument?.createElement?.('canvas');
            if (!canvas) return this.paint(ctx, camera, board, quality, cinematic);
            this.canvas = canvas;
            canvas.addEventListener?.('contextlost', () => {
                if (canvas === this.canvas) this.lost = true;
            }, { once: true });
        }
        const canvas = this.canvas;
        this.key = null;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const target = this.ink ??= canvas.getContext?.('2d');
        if (!target || target.isContextLost?.()) return this.paint(ctx, camera, board, quality, cinematic);
        target.clearRect(0, 0, w, h);
        target.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
        target.imageSmoothingQuality = ctx.imageSmoothingQuality;
        this.paint(target, camera, board, quality, cinematic);
        this.key = key;
        this.builds++;
        ctx.drawImage(canvas, 0, 0);
    }

    paint(ctx, camera, board, quality, cinematic) {
        if (this.backdropHeight !== camera.viewportHeight) {
            this.backdropHeight = camera.viewportHeight;
            this.backdrop = ctx.createLinearGradient(0, 0, 0, camera.viewportHeight);
            this.backdrop.addColorStop(0, '#14223493');
            this.backdrop.addColorStop(.54, '#152132b3');
            this.backdrop.addColorStop(1, '#1e101bea');
        }
        ctx.save();
        ctx.fillStyle = this.backdrop;
        ctx.beginPath();
        ctx.rect(0, 0, camera.viewportWidth, camera.viewportHeight);
        ctx.rect(board.x, board.y, board.width, board.height);
        ctx.fill('evenodd');
        if (cinematic) sideWindows(ctx, camera, board, false);
        ctx.strokeStyle = '#c99363';
        ctx.lineWidth = 1;
        ctx.strokeRect(board.x, board.y, board.width, board.height);
        ctx.strokeStyle='#f8dc9e72';
        ctx.strokeRect(board.x-4,board.y-4,board.width+8,board.height+8);
        ctx.beginPath();
        ctx.rect(board.x, board.y, board.width, board.height);
        ctx.clip();
        if (cinematic) {
            if (this.lightingWidth !== board.width) {
                this.lightingWidth = board.width;
                const shade = this.serviceShade = ctx.createLinearGradient(0, 0, board.width, 0);
                shade.addColorStop(0, '#100c23b8');
                shade.addColorStop(.28, '#20122664');
                shade.addColorStop(.5, '#2a16102b');
                shade.addColorStop(.74, '#1e152c53');
                shade.addColorStop(1, '#0d1527b8');
            }
            ctx.save();
            ctx.translate(board.x, board.y);
            ctx.fillStyle = this.serviceShade;
            ctx.fillRect(0, 0, board.width, board.height);
            ctx.restore();
        } else {
            ctx.fillStyle = 'rgba(249, 196, 125, .12)';
            ctx.fillRect(board.x, board.y, board.width, board.height);
        }
        const p = camera.pixelsPerUnit;
        paintMaterial(ctx,board.x,board.y,board.width,board.height,
            {kind:'wood',scale:p/28,offsetX:board.x,offsetY:board.y,alpha:cinematic ? .21 : .49});
        for (const sign of [-1,1]) {
            const x = board.x + board.width*(.5+.4*sign);
            lightShaft(ctx,x,board.y,board.width*.54,board.height*.88,-sign*board.width*.4,cinematic ? .27 : .47,false,cinematic ? 'awning' : null);
            contactShade(ctx,x,board.y+board.height*.45,p*2.9,p*5,.39,sign*.55);
        }
        coffeeBranches(ctx, board, p * 4.3, quality);
        ctx.restore();
    }

    stats() {
        const bytes = this.canvas ? this.canvas.width * this.canvas.height * 4 : 0;
        return { builds: this.builds, hits: this.hits, bytes };
    }

    dispose() {
        if (this.canvas) this.canvas.width = this.canvas.height = 1;
        this.canvas = this.ink = this.key = this.last = null;
        this.backdropHeight = this.lightingWidth = null;
        this.backdrop = this.serviceShade = null;
        this.lost = false;
    }
}
