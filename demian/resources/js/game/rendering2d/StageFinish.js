import { rallyOn } from './RallySettings.js';
import { UI_LAYER, assignUiLayer } from '../ui/UiLayer.js';

const palettes = {
    'open-world': [1, .77, .44, .48, .82, 1, .34, .18],
    'dino-run': [1, .71, .42, .68, .68, 1, .55, .28],
    'after-hours': [.88, .91, 1, .38, .68, 1, .27, .16],
    'cafe-rush': [1, .8, .51, .38, .94, .88, .71, .14],
    'cafe-critters': [1, .89, .6, .35, .91, .71, .28, .12],
    'coffee-crash': [1, .76, .5, .76, .54, 1, .8, .12],
    'cafe-drift': [1, .7, .47, .34, .77, 1, .51, .25],
    'boss-arena': [1, .85, .58, .34, .7, 1, .5, .26],
};

export function stagePalette(id) {
    return Object.hasOwn(palettes, id) ? palettes[id] : null;
}

export function limitedData(connection) {
    return Boolean(connection?.saveData || connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g');
}

export function wantsStage(settings, profile, connection, graded) {
    if (!settings || !profile || !graded || settings.hudContrast === 'high' || settings.finish === 'classic'
        || profile.quality === 'performance' || limitedData(connection)) return false;
    return settings.finish === 'cinema'
        || (profile.quality === 'high' && profile.maxPixelRatio >= 1.5 && connection?.effectiveType !== '3g');
}

export default class StageFinish {
    constructor(surface, events, load = () => import('../core/PostProcessingPipeline.js')) {
        this.surface = surface;
        this.load = load;
        this.generation = 0;
        this.session = null;
        this.id = null;
        this.subscriptions = [
            events.on('game:first-playable-frame', ({ gameId }) => this.start(gameId)),
            events.on('game:session-paused', () => {
                this.paused = true;
                this.refresh();
            }),
            events.on('game:session-resumed', () => {
                this.paused = false;
                this.refresh();
            }),
            events.on('settings:applied', settings => {
                this.settings = settings;
                this.refresh();
            }),
            ...['game:loading', 'game:completed', 'application:menu-shown', 'runtime:fatal']
                .map(event => events.on(event, () => this.stop())),
        ];
        this.refreshPreference = () => this.refresh();
        this.contrast = globalThis.matchMedia?.('(forced-colors: active), (prefers-contrast: more)');
        this.contrast?.addEventListener?.('change', this.refreshPreference);
        globalThis.document?.addEventListener?.('visibilitychange', this.refreshPreference);
        globalThis.navigator?.connection?.addEventListener?.('change', this.refreshPreference);
    }

    prime(id) {
        this.stop();
        const palette = stagePalette(id);
        if (!palette) return;
        this.id = id;
        const { style } = this.surface.container;
        const rgb = offset => palette.slice(offset, offset + 3).map(v => Math.round(v * 255)).join(' ');
        style.setProperty('--stage-key', rgb(0));
        style.setProperty('--stage-shade', rgb(3));
        style.setProperty('--stage-lamp', Math.round(palette[6] * 100) + '% ' + Math.round(palette[7] * 100) + '%');
        this.refresh();
    }

    start(id) {
        if (this.id !== id) this.prime(id);
        this.playable = true;
        this.refresh();
    }

    refresh() {
        if (!this.id) return;
        const net = globalThis.navigator?.connection;
        const eligible = !this.contrast?.matches && wantsStage(this.settings, this.surface.quality, net, rallyOn('grade'));
        const mode = eligible ? this.settings.finish : 'classic';
        const upgrade = eligible && this.playable && !this.overloaded && net?.effectiveType !== '3g'
            && !globalThis.document?.hidden && (!this.paused || Boolean(this.session));
        if (this.mode === mode && this.upgrade === upgrade) return;
        this.mode = mode;
        this.upgrade = upgrade;
        this.release();
        if (!upgrade || this.software) return;
        this.slow = 0;
        this.samples = 0;
        const ticket = this.generation;
        this.timer = setTimeout(() => this.prepare(ticket), mode === 'cinema' ? 100 : 1500);
    }

    async prepare(ticket) {
        if (ticket !== this.generation) return;
        if (document.hidden) return this.refresh();
        const { canvas, container } = this.surface;
        const layer = assignUiLayer(document.createElement('canvas'), UI_LAYER.LOCAL_BASE);
        layer.setAttribute('aria-hidden', 'true');
        layer.dataset.stageFinish = 'prism';
        Object.assign(layer.style, { position:'absolute', inset:'0', width:'100%', height:'100%',
            pointerEvents:'none', display:'block', visibility:'hidden' });
        try {
            const gl = layer.getContext('webgl2', { alpha:false, depth:false, stencil:false, antialias:false,
                failIfMajorPerformanceCaveat:true, powerPreference:'default' });
            if (!gl) return;
            this.context = gl;
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            if (info && /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
                this.software = true;
                return this.release();
            }
            this.layer = layer;
            this.lost = () => this.release();
            layer.addEventListener('webglcontextlost', this.lost);
            const { createStage } = await this.load();
            if (ticket !== this.generation) return;
            this.session = createStage(gl, canvas, stagePalette(this.id));
            container.append(layer);
            this.draw();
        } catch {
            if (ticket === this.generation) this.release();
        }
    }

    draw() {
        if (!this.id) return;
        this.refresh();
        if (!this.session) return;
        try {
            if (!this.session.render()) return this.release();
            if (this.layer.style.visibility !== 'visible') {
                this.layer.style.visibility = 'visible';
                this.surface.container.dataset.stageFinish = 'three';
            }
        } catch {
            this.release();
        }
    }

    observe(seconds) {
        if (!this.session || !(seconds > 0) || document.hidden) return;
        if (seconds > .042) this.slow++;
        if (++this.samples === 36) {
            if (this.slow >= 12) {
                this.overloaded = true;
                this.refresh();
            }
            this.slow = this.samples = 0;
        }
    }

    release() {
        this.generation++;
        clearTimeout(this.timer);
        this.surface.container.dataset.stageFinish = this.mode === 'cinema' ? 'cinema' : 'classic';
        if (this.layer) {
            this.layer.removeEventListener('webglcontextlost', this.lost);
            this.layer.remove();
            this.layer = this.lost = null;
        }
        try {
            this.session?.dispose();
            if (this.context && !this.context.isContextLost()) this.context.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {}
        this.context = this.session = null;
    }

    stop() {
        this.playable = this.upgrade = false;
        this.paused = this.overloaded = false;
        this.id = this.mode = null;
        this.release();
    }

    dispose() {
        this.stop();
        for (const unsubscribe of this.subscriptions) unsubscribe();
        this.contrast?.removeEventListener?.('change', this.refreshPreference);
        globalThis.document?.removeEventListener?.('visibilitychange', this.refreshPreference);
        globalThis.navigator?.connection?.removeEventListener?.('change', this.refreshPreference);
    }
}
