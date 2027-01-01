import { floorRoute, panelRoutes } from '../../rendering2d/FloorRoutes.js';
import CircuitPlates from './CircuitPlates.js';
import { circuitTrim } from './CircuitTrim.js';
import { hasClassicSubject } from '../../characters/ClassicSubject.js';
import { cinematicLighting } from '../../rendering2d/CutGlass.js';
import { frameStation } from '../ActionAccent.js';
import { sideWindows } from '../../rendering2d/CafeSpandrel.js';
import { stationLight } from '../../rendering2d/CafeBeacon.js';
import { contactShade, finishRally, paintMaterial, rallyOn, rallyRevision } from '../../rendering2d/RallyLight.js';
import { circuitLight } from '../../rendering2d/RallyRoom.js';
import { cityEnabled, halo as poolLight } from '../../rendering2d/CityLight.js';
import { characterRenderPose } from '../../characters/CharacterRenderState.js';
import CafeGameRenderer2D from '../../rendering2d/CafeGameRenderer2D.js';
import { drawSpriteCharacter } from '../../rendering2d/PixelActorRenderer.js';
import { CAFE_BOUNDS, CAFE_STATIC_COLLIDERS } from '../../shared/cafe/CafeReferenceLayout.js';
import { CIRCUITS, SHIFT_BOUNDS, distance } from './AfterHoursMap.js';

const circuitPalettes = {
    classic: { dark: ['#0b1028bb', '#0c1e39a8', '#160f33bd'], lit: ['#100f348c', '#13244155', '#24163494'] },
    cinema: { dark: ['#03091de3', '#03142ccc', '#090525e5'], lit: ['#080b28ae', '#081c3772', '#170e2cab'] },
};

function sceneRect(camera, minZ, maxZ) {
    return camera.worldRect({ x: 0, z: (minZ + maxZ) / 2 }, {
        x: CAFE_BOUNDS.maxX, z: (maxZ - minZ) / 2,
    });
}

function matchesViewport(ctx, camera) {
    return ctx.canvas?.width === camera.viewportWidth && ctx.canvas.height === camera.viewportHeight;
}

function halo(ctx, x, y, radius, color) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function paintCircuit(ctx, rect, palette, dark, beacon, cinema, quality, seconds) {
    const level = ctx.createLinearGradient(0,rect.y,0,rect.y+rect.height);
    const colors = dark ? palette.dark : palette.lit;
    level.addColorStop(0, colors[0]);
    level.addColorStop(.52, colors[1]);
    level.addColorStop(1, colors[2]);
    ctx.fillStyle = level;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    ctx.fillStyle = dark ? 'rgba(116, 156, 218, .34)' : 'rgba(254, 191, 109, .25)';
    ctx.fillRect(rect.x, rect.y, rect.width, 2);
    paintMaterial(ctx,rect.x,rect.y+2,rect.width,rect.height-2,
        {kind:dark ? 'stone' : 'wood',scale:beacon/28,offsetX:rect.x,offsetY:rect.y,alpha:cinema ? .19 : .44});
    if (!cinema) circuitTrim(ctx, rect, beacon, dark, quality, seconds);
    for (const sign of [-1,1]) {
        const x = rect.x + rect.width * .5 + sign * beacon * 4.6;
        const y = rect.y + rect.height * .45;
        circuitLight(ctx,x,y,beacon,sign,dark,cinema);
        if (cityEnabled) {
            const tint = dark ? 1 : 0;
            poolLight(ctx,x,y,beacon*5.5,beacon*5.5,cinema ? .14 : .27,tint);
            poolLight(ctx,x,y,beacon*1.8,beacon*1.8,dark ? .17 : .27,tint);
        } else {
            halo(ctx,x,y,beacon*5.5,dark ? '#386ad856' : '#ffae5755');
            halo(ctx,x,y,beacon*1.8,dark ? '#6395d932' : '#ffd87958');
        }
    }
}

export default class AfterHoursRenderer {
    constructor(context) {
        this.context = context;
        this.plates = new CircuitPlates();
        this.scene = new CafeGameRenderer2D(context, {
            bounds: SHIFT_BOUNDS, staticColliders: CAFE_STATIC_COLLIDERS,
        }, { atmosphere: 'night', furnished: true });
    }

    bindHud(hud) {
        this.rail = hud.querySelector('.game-readout__rail');
        this.details = hud.querySelector('.game-readout__details');
        this.detailsBody = hud.querySelector('.game-readout__body');
        this.updateInsets = () => this.measureInsets();
        this.details?.addEventListener('toggle', this.updateInsets);
        if (typeof ResizeObserver === 'function') {
            this.resizeObserver = new ResizeObserver(this.updateInsets);
            for (const node of [this.rail, this.detailsBody]) if (node) this.resizeObserver.observe(node);
        }
    }

    measureInsets() {
        const canvas = this.context.renderer.canvas?.getBoundingClientRect();
        const rail = this.rail?.getBoundingClientRect();
        if (!canvas?.height || !rail?.height) {
            this.scene.camera.setVerticalInsets();
            return;
        }
        const ratio = this.scene.camera.viewportHeight / canvas.height;
        const bottom = this.details?.open ? this.detailsBody?.getBoundingClientRect().bottom ?? rail.bottom : rail.bottom;
        const isPortrait = canvas.width < canvas.height;
        this.scene.camera.setVerticalInsets(Math.max(0, bottom - canvas.top + 14) * ratio, isPortrait ? canvas.height * .14 * ratio : 0);
    }

    resize(position) {
        const size = this.scene.resize();
        const { logicalWidth: width, logicalHeight: height } = size;
        const zoom = width < height
            ? Math.max(width / 18, height / 36)
            : Math.max(width / 45, height / 33);
        this.measureInsets();
        this.scene.camera.setZoom(zoom, { immediate: true, minimum: 6 });
        if (position) this.scene.camera.jumpTo(position);
    }

    render(model, avatar, alpha, dt) {
        const camera = this.scene.camera;
        const player = model.player.position;
        const focus = hasClassicSubject(avatar.slug) ? characterRenderPose(avatar, alpha) : player;
        const ctx = this.scene.begin({ clear: '#090e19', target: { x: focus.x, z: focus.z - (camera.viewportWidth < camera.viewportHeight ? 3.5 : 0) }, deltaTime: dt });
        this.drawLighting(ctx, camera, model);
        const quality = this.scene.cafe.stream.profile.quality;
        for (const circuit of CIRCUITS) {
            floorRoute(ctx, camera, panelRoutes[circuit.id], circuit.id === model.darkCircuit ? 'dark' : 'powered', quality);
        }
        this.drawNoise(ctx, camera, model);
        const nearby = model.nearby();
        for (const target of model.targets()) {
            if (!target.collected) this.drawMarker(ctx, camera, target, model, nearby?.id === target.id);
        }
        const shadow = model.shadow;
        // Both figures are sorted by the same world-Z depth used by the
        // Canvas camera; a shadow cannot always cover the player from behind.
        if (distance(player, shadow.position) < 45) this.scene.queue.add({
            layer: 20, y: shadow.position.z,
            draw: () => this.drawShadow(ctx, camera, shadow, alpha),
        });
        this.scene.queue.add({ layer: 20, y: player.z,
            draw: () => {
                const at = camera.worldToScreen(player);
                const unit = camera.pixelsPerUnit;
                halo(ctx, at.x, at.y - unit * 1.65, unit * 2.45, '#a4ceff70');
                drawSpriteCharacter(ctx, camera, avatar, { alpha, player: true, cafeLight: this.scene.cafe.stream.profile.quality,
                    companion: true, lamp: this.scene.actorLamp(player),
                    reducedMotion: this.context.settings.resolvedReducedMotion() });
            },
        });
        this.scene.queue.flush(ctx);
        finishRally(ctx,camera.viewportWidth,camera.viewportHeight,this.scene.visualElapsed,true,
            this.context.settings.resolvedReducedMotion(),this.scene.cafe.stream.profile.quality);
        this.scene.end(ctx);
    }

    drawLighting(ctx, camera, model) {
        const bounds = sceneRect(camera, SHIFT_BOUNDS.minZ, SHIFT_BOUNDS.maxZ);
        const quality = this.scene.cafe.stream.profile.quality;
        const cinema = cinematicLighting(this.context.renderer, quality);
        ctx.save();
        const border = bounds.x > 0 || bounds.y > 0 || bounds.x + bounds.width < camera.viewportWidth || bounds.y + bounds.height < camera.viewportHeight;
        if (border) {
            const backdrop = ctx.createLinearGradient(0, 0, 0, camera.viewportHeight);
            backdrop.addColorStop(0, '#17243a');
            backdrop.addColorStop(.58, '#10192a');
            backdrop.addColorStop(1, '#090e19');
            ctx.fillStyle = backdrop;
            ctx.beginPath();
            ctx.rect(0, 0, camera.viewportWidth, camera.viewportHeight);
            ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
            ctx.fill('evenodd');
            if (cinema) sideWindows(ctx, camera, bounds, true);
        }
        if (border || !matchesViewport(ctx, camera)) {
            ctx.beginPath();
            ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
            ctx.clip();
        }
        const seconds = this.context.settings.resolvedReducedMotion() ? 0 : model.elapsed;
        const palette = cinema ? circuitPalettes.cinema : circuitPalettes.classic;
        for (const circuit of CIRCUITS) {
            const rect = sceneRect(camera, circuit.minZ, circuit.maxZ);
            if (rect.y>camera.viewportHeight || rect.y+rect.height<0) continue;
            const dark = circuit.id === model.darkCircuit;
            const beacon = camera.pixelsPerUnit;
            if (cinema) {
                const key = `${beacon}:${dark}:${quality}:${rallyRevision()}:${ctx.imageSmoothingEnabled}:${ctx.imageSmoothingQuality}`;
                this.plates.draw(ctx, circuit.id, rect, key, (ink, area) =>
                    paintCircuit(ink, area, palette, dark, beacon, true, quality, 0));
                circuitTrim(ctx, rect, beacon, dark, quality, seconds, true);
            } else paintCircuit(ctx, rect, palette, dark, beacon, false, quality, seconds);
        }
        const interior = camera.worldRect({ x: 0, z: 0 }, { x: SHIFT_BOUNDS.maxX, z: 1 });
        if (interior.x > 0 && bounds.x < camera.viewportWidth) {
            const left = ctx.createLinearGradient(bounds.x, 0, interior.x, 0);
            left.addColorStop(0, '#142035');
            left.addColorStop(1, 'transparent');
            ctx.fillStyle = left;
            ctx.fillRect(bounds.x, bounds.y, interior.x - bounds.x, bounds.height);
        }
        const innerRight = interior.x + interior.width;
        const outerRight = bounds.x + bounds.width;
        if (innerRight < camera.viewportWidth && outerRight > 0) {
            const right = ctx.createLinearGradient(innerRight, 0, outerRight, 0);
            right.addColorStop(0, 'transparent');
            right.addColorStop(1, '#142035');
            ctx.fillStyle = right;
            ctx.fillRect(innerRight, bounds.y, outerRight - innerRight, bounds.height);
        }
        const screen = camera.worldToScreen(model.player.position);
        if (cinema) {
            if (rallyOn('scattering')) poolLight(ctx, screen.x, screen.y, camera.pixelsPerUnit * 5.4, camera.pixelsPerUnit * 4.2, .25);
        } else {
            if (this.context.renderer.quality?.quality !== 'performance') ctx.globalCompositeOperation = 'screen';
            halo(ctx, screen.x, screen.y, camera.pixelsPerUnit * 9.2, 'rgba(235, 157, 78, .27)');
        }
        ctx.restore();
    }

    drawNoise(ctx, camera, model) {
        const noise = model.noise;
        if (!noise) return;
        const age = model.elapsed - noise.time;
        if (age > 0.84) return;
        const reduce = this.context.settings.resolvedReducedMotion();
        const at = camera.worldToScreen(noise);
        const radius = noise.radius * camera.pixelsPerUnit;
        ctx.save();
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = `rgba(255, 194, 121, ${(1 - age / .84) * .59})`;
        ctx.beginPath();
        ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        if (!reduce) {
            ctx.beginPath();
            ctx.arc(at.x, at.y, radius * (.25 + .75 * age / .84), 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }

    drawMarker(ctx, camera, target, model, nearby) {
        const { x, y } = camera.worldToScreen(target);
        if (x < -30 || y < -30 || x > camera.viewportWidth + 30 || y > camera.viewportHeight + 30) return;
        const size = Math.max(7, Math.min(camera.pixelsPerUnit * .8, 18));
        const active = target.kind === 'card' || (target.kind === 'locker' && !model.relic)
            || (target.kind === 'exit' && model.exitReady);
        const color = target.kind === 'card' ? '#83e4ea'
            : target.kind === 'exit' && model.exitReady ? '#94e2ab' : '#ffca83';
        const symbol = target.kind === 'card' ? (target.id === 'card-1' ? '۱' : '۲')
            : target.kind === 'panel' ? 'ϟ' : target.kind === 'exit' ? '↗' : model.relic ? '✓' : '◇';

        ctx.save();
        if (cinematicLighting(this.context.renderer, this.scene.cafe.stream.profile.quality)) {
            contactShade(ctx, x + size * .36, y + size * .75, size * 1.35, size * .93, .84, -.4);
            if (nearby) frameStation(ctx, x, y - size * .28, size * 2.45, color, model.elapsed,
                this.context.settings.resolvedReducedMotion());
        }
        stationLight(ctx, x, y + size * .59, size * 1.65, color, active, model.elapsed,
            this.scene.cafe.stream.profile.quality, this.context.settings.resolvedReducedMotion());
        halo(ctx, x, y, size * 3, target.kind === 'card' ? 'rgba(97, 219, 232, .28)' : 'rgba(254, 172, 78, .23)');
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = color;
        ctx.fillStyle = '#152033';
        ctx.beginPath();
        ctx.roundRect(x - size, y - size * 1.55, size * 2, size * 2.24, [size, size, size * .25, size * .25]);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fdd99e96';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y - size * .55, size * .8, Math.PI, 2 * Math.PI);
        ctx.stroke();
        if (target.kind === 'panel') {
            for (const [i, circuit] of CIRCUITS.entries()) {
                ctx.fillStyle = model.darkCircuit === circuit.id ? '#506b96' : '#ffdc90';
                ctx.fillRect(x + (i - 1) * size * .53 - size * .17, y + size * .33, size * .34, size * .16);
            }
        }
        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(11, Math.round(size * 1.25))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symbol, x, y - size * .38);
        if (target.kind === 'panel' && nearby) {
            ctx.font = '700 12px Vazirmatn, sans-serif';
            const width = ctx.measureText(target.label).width + 14;
            ctx.fillStyle = '#152033';
            ctx.fillRect(x - width / 2, y + size, width, 21);
            ctx.fillStyle = '#ffdfa8';
            ctx.fillText(target.label, x, y + size + 10);
        }
        ctx.restore();
    }

    drawShadow(ctx, camera, shadow, alpha) {
        const point = {
            x: shadow.previous.x + (shadow.position.x - shadow.previous.x) * alpha,
            z: shadow.previous.z + (shadow.position.z - shadow.previous.z) * alpha,
        };
        const { x, y } = camera.worldToScreen(point);
        const scale = camera.pixelsPerUnit;
        const padding = 4.5 * scale + 2;
        if (matchesViewport(ctx, camera) && (x < -padding || x > camera.viewportWidth + padding
            || y < -padding || y > camera.viewportHeight + padding)) return;
        const alert = shadow.mode === 'chase' || shadow.sightTime > 0;
        const edge = alert ? '#ff9b8d' : shadow.mode === 'investigate' ? '#ffd096' : '#8fa5d3';
        ctx.save();
        halo(ctx, x, y - scale * .85, scale * 2.9, alert ? 'rgba(246, 102, 102, .26)' : 'rgba(80, 110, 166, .23)');
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.fillStyle = 'rgba(6, 8, 16, .56)';
        ctx.beginPath();
        ctx.ellipse(0, .05, 1.1, .27, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b101f';
        ctx.strokeStyle = edge;
        ctx.lineWidth = .065;
        ctx.beginPath();
        ctx.moveTo(-.97, 0);
        ctx.lineTo(-.64, -1.36);
        ctx.lineTo(-.43, -1.72);
        ctx.lineTo(-.44, -2.21);
        ctx.lineTo(0, -2.5);
        ctx.lineTo(.43, -2.21);
        ctx.lineTo(.47, -1.71);
        ctx.lineTo(.75, -1.3);
        ctx.lineTo(.97, 0);
        ctx.lineTo(.47, -.22);
        ctx.lineTo(0, .05);
        ctx.lineTo(-.49, -.21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = edge;
        const glance = shadow.forward.x * .09;
        ctx.fillRect(-.29 + glance, -1.99, .16, .095);
        ctx.fillRect(.11 + glance, -1.99, .16, .095);
        if (alert || shadow.mode === 'investigate') {
            ctx.font = 'bold .8px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(alert ? '!' : '?', 0, -2.82);
        }
        ctx.restore();
    }

    dispose() {
        this.details?.removeEventListener('toggle', this.updateInsets);
        this.resizeObserver?.disconnect();
        this.plates.dispose();
        this.scene.dispose();
    }
}
