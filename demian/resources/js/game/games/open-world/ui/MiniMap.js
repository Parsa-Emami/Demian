import { UI_LAYER, assignUiLayer } from '../../../ui/UiLayer.js';
import { chartBearing, mapPaper } from './CafeChart.js';
import CafePixelRenderer from '../../../rendering2d/CafePixelRenderer.js';
import { cafeMapCamera } from './CafeMapProjection.js';

function canvasSize(canvas, rect) {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
    return { width, height, dpr };
}

function pixel(value) { return Math.round(Number(value) || 0); }

export default class MiniMap {
    constructor({ host, manifest, discovery, onOpenMap = null } = {}) {
        this.host = host;
        this.manifest = manifest;
        this.discovery = discovery;
        this.onOpenMap = onOpenMap;
        this.root = null;
        this.canvas = null;
        this.context = null;
        this.player = { x: 0, z: 0, forward: { x: 0, z: 1 } };
        this.activeChunks = new Set();
        this.cafe = new CafePixelRenderer({ bounds: manifest.bounds });
        this.sceneCanvas = null;
        this.onClick = () => this.onOpenMap?.();
    }

    mount() {
        if (!this.host || this.root) return;
        this.root = document.createElement('button');
        this.root.type = 'button';
        this.root.className = 'open-world-minimap';
        assignUiLayer(this.root, UI_LAYER.LOCAL_RAISED);
        this.root.setAttribute('aria-label', 'بازکردن نقشه جهان');
        this.root.innerHTML = '<canvas aria-hidden="true"></canvas><span>MAP · M</span>';
        this.canvas = this.root.querySelector('canvas');
        this.context = this.canvas.getContext('2d', { alpha: false });
        if (this.context) this.context.imageSmoothingEnabled = false;
        this.root.addEventListener('click', this.onClick);
        this.host.append(this.root);
        if (typeof ResizeObserver === 'function') {
            this.resizeObserver = new ResizeObserver(([entry]) => {
                if (entry?.target !== this.canvas) return;
                this.rect = entry.contentRect;
                this.draw();
            });
            this.resizeObserver.observe(this.canvas);
        } else this.draw();
    }

    update({ position, forward, activeChunkIds = [] } = {}) {
        if (position) {
            this.player = {
                x: Number(position.x) || 0,
                z: Number(position.z) || 0,
                forward: forward ?? this.player.forward,
            };
        }
        this.activeChunks = new Set(activeChunkIds);
        this.draw();
    }

    project(point, width, height) {
        return cafeMapCamera(this.manifest.bounds, width, height, 7).worldToScreen(point);
    }

    draw() {
        if (!this.context || !this.canvas) return;
        const rect = this.resizeObserver ? this.rect : this.canvas.getBoundingClientRect();
        if (!(rect?.width > 0 && rect.height > 0)) return;
        const { width, height } = canvasSize(this.canvas, rect);
        const context = this.context;
        context.imageSmoothingEnabled = false;
        const bounds = this.manifest.bounds;
        const camera = cafeMapCamera(bounds, width, height, 7);

        this.cafe.prepare(camera);
        if (!this.sceneCanvas || this.sceneCanvas.width !== width || this.sceneCanvas.height !== height || this.sceneRevision !== this.cafe.revision) {
            this.sceneRevision = this.cafe.revision;
            this.sceneCanvas = document.createElement('canvas');
            this.sceneCanvas.width = width; this.sceneCanvas.height = height;
            const scene = this.sceneCanvas.getContext('2d');
            mapPaper(scene, width, height, 'performance');
            this.cafe.draw(scene, camera, { grid: false, detail: false });
        }
        context.drawImage(this.sceneCanvas, 0, 0);

        context.save();
        const nw = camera.worldToScreen({ x: bounds.minX, z: bounds.minZ });
        const se = camera.worldToScreen({ x: bounds.maxX, z: bounds.maxZ });
        context.beginPath();
        context.rect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
        context.clip();
        for (const chunk of this.manifest.chunks) {
            const a = camera.worldToScreen({ x: chunk.bounds.minX, z: chunk.bounds.minZ });
            const b = camera.worldToScreen({ x: chunk.bounds.maxX, z: chunk.bounds.maxZ });
            const discovered = this.discovery.isChunkDiscovered(chunk.id);
            const active = this.activeChunks.has(chunk.id);
            if (discovered && !active) continue;
            const x = pixel(a.x), y = pixel(a.y);
            const w = pixel(b.x) - x, h = pixel(b.y) - y;
            context.fillStyle = discovered ? '#b5efde50' : '#0a1422c4';
            context.fillRect(x, y, w, h);
            if (active) {
                context.strokeStyle = '#80ead0';
                context.lineWidth = 1;
                context.strokeRect(x + .5, y + .5, w - 1, h - 1);
            }
        }
        context.restore();
        context.lineWidth = 1;
        context.strokeStyle = '#f4c28396';
        context.strokeRect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
        for (const point of this.manifest.savePoints) {
            if (!this.discovery.isSavePointUnlocked(point.id)) continue;
            const { x, y } = camera.worldToScreen(point.position);
            const size = Math.max(2, pixel(width * .015));
            context.save();
            context.translate(x, y);
            context.rotate(Math.PI / 4);
            context.fillStyle = '#17494b';
            context.fillRect(-size, -size, size * 2, size * 2);
            context.strokeStyle = '#a4f5d6';
            context.strokeRect(-size, -size, size * 2, size * 2);
            context.restore();
        }

        const at = camera.worldToScreen(this.player);
        chartBearing(context, at.x, at.y, Math.max(3, width * .026), this.player.forward);
    }

    dispose() {
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.rect = null;
        this.cafe.dispose();
        this.root?.removeEventListener('click', this.onClick);
        this.root?.remove();
        this.root = null;
        this.canvas = null;
        this.context = null;
        this.sceneCanvas = null;
        this.host = null;
    }
}
