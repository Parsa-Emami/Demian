import { cinematicLighting } from '../../rendering2d/CutGlass.js';
import { drawPainting, loadPainting } from '../../rendering2d/BoardPainting.js';
import { rallyRevision } from '../../rendering2d/RallyLight.js';
import { boardSurround } from '../../rendering2d/RallyRoom.js';
import { windowLight } from '../../rendering2d/CityLight.js';
import CafeGameRenderer2D from '../../rendering2d/CafeGameRenderer2D.js';
import { CAFE_BOUNDS, CAFE_STATIC_COLLIDERS } from '../../shared/cafe/CafeReferenceLayout.js';

export default class CoffeeCrashRenderer {
    constructor(context) {
        this.context = context;
        this.painting = loadPainting(new URL('./art/patisserie.webp', import.meta.url).href);
        this.scene = new CafeGameRenderer2D(context, { bounds: CAFE_BOUNDS, staticColliders: CAFE_STATIC_COLLIDERS }, { follow: false });
    }
    resize() { this.scene.resize(); this.frameKey = null; }
    render(dt) {
        const { width, height } = this.context.renderer.logicalDimensions();
        this.scene.cafe.prepare(this.scene.camera);
        const quality = this.scene.cafe.stream.profile.quality;
        const cinema = cinematicLighting(this.context.renderer, quality);
        const key = `${cinema}:${rallyRevision()}:${quality}:${width}:${height}:${this.scene.cafe.revision}:${this.painting?.naturalWidth || 0}:${this.context.renderer.surfaceRevision}`;
        if (key === this.frameKey) return;
        const ctx = this.scene.begin({ clear: '#273b30', deltaTime: dt, atmosphere: 'day' });
        const tint = ctx.createRadialGradient(width*.48,height*.45,height*.08,width*.5,height*.5,Math.hypot(width,height)*.6);
        tint.addColorStop(0,'#9d624581');
        tint.addColorStop(.55,'#153537bc');
        tint.addColorStop(1,'#091826f5');
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, width, height);
        windowLight(ctx,width,height,false);
        boardSurround(ctx,width,height,false);
        drawPainting(ctx, this.painting, width, height, 'patisserie', false, quality, cinema);
        this.scene.end(ctx);
        this.frameKey = key;
    }
    dispose() { this.painting = null; this.scene.dispose(); }
}
