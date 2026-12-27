import PixelCamera2D from '../rendering2d/PixelCamera2D.js';
import CharacterFollowRig from '../rendering2d/CharacterFollowRig.js';
import { clamp, finiteNumber, point2 } from '../runtime/d2d/GroundVector.js';

const BASIS = Object.freeze({
    right: Object.freeze({ x: 1, z: 0 }),
    forward: Object.freeze({ x: 0, z: -1 }),
});

export function defaultFollowScale(width, height) {
    const target = height > width ? Math.min(38, width / 11.4, 34 + Math.max(0, width - 390) / 15) : Math.min(45, height / 16.25);
    return Math.max(24, target);
}

export default class CameraController extends PixelCamera2D {
    constructor(bounds, overviewBounds, spawn) {
        super({ bounds, smoothing: 10, pixelSnap: false });
        this.worldBounds = bounds;
        this.overviewBounds = overviewBounds;
        this.mode = 'OVERVIEW';
        this.zoomFactor = 1;
        this.rig = new CharacterFollowRig();
        this.focus = point2(spawn);
        this.rig.reset(this.focus);
    }

    movementBasis() { return BASIS; }

    configureView(logical, css, hud = {}) {
        this.resize(logical.width, logical.height);
        const height = Math.max(1, css.height);
        const portrait = height > css.width;
        this.density = this.viewportWidth / Math.max(1, css.width);
        this.top = clamp(finiteNumber(hud.top), 0, height * .22) * this.density;
        this.bottom = clamp(finiteNumber(hud.bottom), 0, height * (portrait ? .34 : .18)) * this.density;
        const available = this.viewportHeight - this.top - this.bottom;
        this.baseScale = Math.min(defaultFollowScale(css.width, height) * this.density, available / 7);
        this.frame(true);
    }

    setMode(mode, position, { immediate = false, resetZoom = false } = {}) {
        this.mode = mode === 'FOLLOW' ? 'FOLLOW' : 'OVERVIEW';
        if (resetZoom) this.zoomFactor = 1;
        if (position) this.focus = point2(position);
        this.rig.reset(this.focus);
        this.frame(immediate);
        return this.mode;
    }

    followZoom() { return this.baseScale * this.zoomFactor; }

    setMagnification(factor, immediate = false) {
        if (this.mode !== 'FOLLOW' || !Number.isFinite(factor)) return;
        this.zoomFactor = clamp(factor, .82, 1.25);
        this.frame(immediate);
    }

    frame(immediate) {
        if (this.mode === 'OVERVIEW') {
            this.bounds = this.overviewBounds;
            this.fitBounds(this.bounds, Math.min(10 * this.density, this.viewportHeight * .05), { immediate });
            return;
        }
        const scale = this.followZoom();
        const w = this.viewportWidth;
        const h = this.viewportHeight;
        const body = 3.75 * scale;
        const foot = (h + this.top - this.bottom + body) / 2;
        this.offset = (foot - h / 2) / scale;
        const north = Math.min(foot, this.top + body + 1.55 * scale);
        const south = Math.min(h - foot, this.bottom + scale);
        const side = w * .24 / scale;
        const b = this.worldBounds;
        this.bounds = {
            minX: b.minX - side, maxX: b.maxX + side,
            minZ: b.minZ - north / scale, maxZ: b.maxZ + south / scale,
        };
        this.setZoom(scale, { immediate, minimum: .25, maximum: Math.max(60, this.baseScale * 1.25) });
        this.followAnchor(this.rig.anchor ?? this.focus, immediate);
    }

    followAnchor(anchor, immediate) {
        this.follow({ x: anchor.x, z: anchor.z - this.offset }, { immediate });
    }

    advance(position, dt, { reducedMotion = false, changedActor = false } = {}) {
        this.focus = point2(position);
        if (this.mode === 'FOLLOW') {
            this.followCharacter(this.focus, dt, {
                reducedMotion, changedActor, offset: this.offset,
                usableHeight: this.viewportHeight - this.top - this.bottom,
            });
            return;
        }
        if (reducedMotion) {
            this.pixelsPerUnit = this.targetPixelsPerUnit;
            this.position = { ...this.target };
        }
        this.update(dt);
    }
}
