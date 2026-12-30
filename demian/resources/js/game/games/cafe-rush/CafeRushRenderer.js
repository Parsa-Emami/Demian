import { serviceCounters } from './ServiceCounter.js';
import { serviceCloche } from './ServiceCloche.js';
import { hasClassicSubject } from '../../characters/ClassicSubject.js';
import { cinematicLighting, glint } from '../../rendering2d/CutGlass.js';
import { frameStation } from '../ActionAccent.js';
import { sideWindows } from '../../rendering2d/CafeSpandrel.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { coffeeBranches } from '../../rendering2d/CoffeeBranch.js';
import { stationLight } from '../../rendering2d/CafeBeacon.js';
import { contactShade, finishRally, lightShaft, paintMaterial, sunGlow } from '../../rendering2d/RallyLight.js';
import { spillRadius } from '../../shared/cafe/WetFloor.js';
import { characterRenderPose } from '../../characters/CharacterRenderState.js';
import CafeGameRenderer2D from '../../rendering2d/CafeGameRenderer2D.js';
import { drawSpriteCharacter } from '../../rendering2d/PixelActorRenderer.js';
import { CAFE_STATIC_COLLIDERS } from '../../shared/cafe/CafeReferenceLayout.js';
import { RECIPES, RUSH_BOUNDS, RUSH_SPOTS, VIP_AT, rushObjective } from './CafeRushMap.js';

const BOARD = {
    position: { x: 0, z: (RUSH_BOUNDS.minZ + RUSH_BOUNDS.maxZ) / 2 },
    extents: { x: RUSH_BOUNDS.maxX, z: (RUSH_BOUNDS.maxZ - RUSH_BOUNDS.minZ) / 2 },
};
const digits = new Intl.NumberFormat('fa-IR', { useGrouping: false });
const UI_FONT = 'Vazirmatn, system-ui, sans-serif';

export function frameRush(camera) {
    const width = camera.viewportWidth, height = camera.viewportHeight;
    const zoom = Math.min(width / 21, height * .78 / (RUSH_BOUNDS.maxZ - RUSH_BOUNDS.minZ));
    if (zoom > camera.pixelsPerUnit) camera.setZoom(zoom, { immediate: true, maximum: 56 });
    camera.jumpTo(BOARD.position);
}

export default class CafeRushRenderer {
    constructor(context) {
        this.context = context;
        this.scene = new CafeGameRenderer2D(context, {
            bounds: RUSH_BOUNDS, staticColliders: CAFE_STATIC_COLLIDERS,
        }, { follow: false, furnished: true });
    }

    resize() {
        this.scene.resize();
        this.framed = false;
    }

    render(model, avatars, cue, alpha, dt) {
        const camera = this.scene.camera;
        if (hasClassicSubject(avatars.player.slug) && camera.viewportHeight > camera.viewportWidth * 1.4) {
            const focus = characterRenderPose(avatars.player, alpha);
            if (!this.framed) {
                frameRush(camera);
                this.framed = true;
            }
            camera.follow({ x: Math.sign(focus.x) * Math.max(0, Math.abs(focus.x) - 5), z: BOARD.position.z });
        }
        const ctx = this.scene.begin({ clear: '#29201c', deltaTime: dt });
        this.signs = [];
        const board = camera.worldRect(BOARD.position, BOARD.extents);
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
        const quality = this.scene.cafe.stream.profile.quality;
        const cinematic = cinematicLighting(this.context.renderer, quality);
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
        const objective = rushObjective(model);
        const nearby = model.nearby();
        const reduced = this.context.settings.resolvedReducedMotion();
        if (cinematic) serviceCounters(ctx, camera, quality, reduced, model.elapsed);
        const polished = cinematic && rallyOn('reflection') && p >= 8;
        for (const spot of RUSH_SPOTS) {
            const at = camera.worldToScreen(spot);
            contactShade(ctx,at.x,at.y,p*1.52,p*.64,.6);
            sunGlow(ctx,at.x,at.y,p*1.8,p*.95,.4);
            const active = spot.id === objective.id;
            const color = spot === nearby ? '#b7ffdb' : active ? '#ffe196' : '#edc18caa';
            stationLight(ctx, at.x, at.y, p * (active ? 1.74 : 1.2), color, active, model.elapsed, quality, reduced);
            if (cinematic && nearby === spot) frameStation(ctx, at.x, at.y, p * 1.95, color, model.elapsed, reduced);
            if (polished && active) {
                const phase = reduced || !rallyOn('motion') ? 0 : model.elapsed * 1.4;
                for (const side of [-1, 1]) {
                    glint(ctx, at.x + side * p * 1.74, at.y, p * .55, spot === nearby, .64 + .28 * Math.cos(phase) * side);
                }
            }
            if (spot.kind === 'station') {
                const order = model.stationOrder(spot.id);
                if (order) serviceCloche(ctx, at.x, at.y, p, order, model.elapsed, quality, reduced, polished);
            }
        }
        model.puddles.forEach((point) => this.drawPuddle(ctx, camera, point));
        ctx.restore();

        this.scene.queue.add({
            layer: 20, y: avatars.player.position?.z ?? 0,
            draw: () => drawSpriteCharacter(ctx, camera, avatars.player, {
                alpha, player: true, water: model.puddles, cafeLight: this.scene.cafe.stream.profile.quality, companion: true,
                lamp: this.scene.actorLamp(model.player.position), reducedMotion: this.context.settings.resolvedReducedMotion(),
            }),
        });
        this.scene.queue.flush(ctx);
        const carried = model.carriedOrder;
        if (carried) this.drawTray(ctx, camera, model, carried);
        finishRally(ctx,camera.viewportWidth,camera.viewportHeight,this.scene.visualElapsed,false,
            this.context.settings.resolvedReducedMotion(),this.scene.cafe.stream.profile.quality);
        for (const spot of RUSH_SPOTS) this.drawSign(ctx, camera, spot, spot.id === objective.id ? objective.marker : '', model, spot === nearby);
        if (cue) this.drawCue(ctx, camera, model.elapsed, cue);
        this.scene.end(ctx);
    }

    drawPuddle(ctx, camera, point) {
        const at = camera.worldToScreen(point);
        const radius = camera.pixelsPerUnit * spillRadius;
        ctx.save();
        ctx.fillStyle = '#6c301aba';
        ctx.strokeStyle = '#ffe3a6';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#a75426cc';
        ctx.beginPath();
        ctx.ellipse(at.x + .09 * radius, at.y, radius * .76, radius * .46, -.34, 0, Math.PI * 2);
        ctx.ellipse(at.x - .45 * radius, at.y + .36 * radius, radius * .38, radius * .23, .42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff1cbcc';
        for (const offset of [-.37, .05, .47]) {
            ctx.beginPath();
            ctx.moveTo(at.x - radius * .43, at.y + radius * offset);
            ctx.lineTo(at.x + radius * .43, at.y + radius * (offset - .21));
            ctx.stroke();
        }
        ctx.restore();
    }

    drawTray(ctx, camera, model, order) {
        const at = camera.worldToScreen(model.player.position);
        const side = model.player.forward.x < -.2 ? -1 : 1;
        const scale = camera.pixelsPerUnit;
        ctx.save();
        ctx.translate(at.x + side * scale * .78, at.y - scale * 1.48);
        ctx.rotate(model.tray.lean * .39);
        ctx.fillStyle = '#4d2924';
        ctx.strokeStyle = '#ffeac6';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, scale * .69, scale * .24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const items = RECIPES[order.recipe].kind === 'pair' ? ['tea', 'espresso'] : [order.recipe];
        for (const [index, id] of items.entries()) {
            const recipe = RECIPES[id];
            const x = (index - (items.length - 1) / 2) * scale * .57;
            const size = scale * .24;
            ctx.fillStyle = recipe.color;
            ctx.beginPath();
            if (recipe.kind === 'cake') {
                ctx.moveTo(x - size * 1.4, 0);
                ctx.lineTo(x, -size * 1.7);
                ctx.lineTo(x + size * 1.4, 0);
                ctx.closePath();
            } else {
                ctx.ellipse(x, -size * .55, size, size * .8, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.fill();
        }
        ctx.restore();
        const balance = 1 - model.tray.risk;
        const x = at.x + side * scale * .78;
        const y = at.y - scale * 2.1;
        ctx.save();
        ctx.fillStyle = '#201b18';
        ctx.fillRect(x - 19, y - 5, 38, 9);
        ctx.fillStyle = balance < .34 ? '#ff9b8d' : balance < .68 ? '#ffdc84' : '#b9e8ad';
        ctx.fillRect(x - 17, y - 3, 34 * balance, 5);
        if (balance < .68) {
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(balance < .34 ? '!' : '△', x, y - 8);
        }
        ctx.restore();
    }

    drawSign(ctx, camera, spot, active, model, reachable) {
        const at = { ...camera.worldToScreen(spot) };
        const size = Math.max(active || reachable ? 13 : 11, Math.min(15, camera.pixelsPerUnit * .78));
        const pending = spot.kind === 'station' ? model.stationOrder(spot.id) : null;
        const label = active ? `◆ ${active}` : spot.kind === 'table' ? spot.label : `${spot.sign}  ${spot.label}`;
        ctx.save();
        ctx.font = `800 ${size}px ${UI_FONT}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.direction = 'rtl';
        const fonts = ctx.canvas?.ownerDocument?.fonts;
        this.metrics ??= new Map();
        let metric = this.metrics.get(spot);
        if (!metric || metric.size !== size || metric.label !== label || metric.fontsReady !== fonts?.ready
            || fonts?.status === 'loading') {
            metric = { size, label, fontsReady: fonts?.ready, width: ctx.measureText(label).width + 19 };
            if (fonts?.status === 'loaded') this.metrics.set(spot, metric);
            else this.metrics.delete(spot);
        }
        const { width } = metric;
        const body = camera.worldToScreen(model.player.position);
        const unit = camera.pixelsPerUnit;
        const range = Math.max(2.2*unit,16);
        const bottom = size * (pending || spot.table === 2 ? 2.7 : 1.12);
        const rows = this.signs;
        const fits = (x,y) => y-size>0 && y+bottom<camera.viewportHeight
            && x>width*.5 && x+width*.5<camera.viewportWidth
            && (Math.abs(x-body.x)>width*.5+range || y+bottom<body.y-unit*4.8 || y-size>body.y+unit*.45)
            && rows.every(row=>Math.abs(x-row.x)>(width+row.width)*.5+4 || Math.abs(y-row.y)>size*2.4);
        const ox = at.x;
        const dx = width*.5 + unit*1.8;
        const dir = ox < body.x ? -1 : 1;
        const safeX = Math.max(width * .5 + 2, Math.min(camera.viewportWidth - width * .5 - 2, ox));
        const [x,y] = [[safeX,at.y+size],[ox+dir*dx,at.y],[ox-dir*dx,at.y],
            [ox,at.y-size*2.5],[ox,body.y+size*1.7],[ox,body.y-unit*5-bottom]]
            .find(([x,y])=>fits(x,y)) ?? [safeX,Math.max(size,Math.min(camera.viewportHeight-bottom,body.y+size*1.8))];
        rows.push({x,y,width});
        if (x!==ox || Math.abs(y-at.y)>size*1.2) {
            ctx.strokeStyle = '#ffd696d9';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(ox,at.y);
            ctx.lineTo(x,y);
            ctx.stroke();
        }
        at.x = x;
        ctx.strokeStyle = reachable ? '#c8eab0' : active ? '#fbce82' : '#996c51';
        ctx.fillStyle = reachable ? '#135548' : active ? '#5c3022' : '#162d33';
        ctx.lineWidth = active ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(at.x - width / 2, y - size * .75, width, size * 1.52, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = active ? '#fff2cf' : '#ebc6a4';
        ctx.fillText(label, at.x, y);
        if (pending) {
            const recipe = RECIPES[pending.recipe];
            const fraction = pending.state === 'ready' ? 1 : Math.max(0, 1 - (pending.readyAt - model.elapsed) / recipe.time);
            ctx.fillStyle = '#50362f';
            ctx.fillRect(at.x - width / 2, y + size, width, 3);
            ctx.fillStyle = '#a8d7a1';
            ctx.fillRect(at.x - width / 2, y + size, width * fraction, 3);
        }
        if (spot.table === 2 && model.elapsed >= VIP_AT && !model.vipServed) {
            ctx.fillStyle = '#5a3029';
            ctx.fillRect(at.x - 17, y + size * 1.13, 34, 14);
            ctx.font = 'bold 9px ui-monospace, monospace';
            ctx.fillStyle = '#ffcd88';
            ctx.fillText('VIP', at.x, y + size * 1.13 + 7);
        }
        ctx.restore();
    }

    drawCue(ctx, camera, time, cue) {
        const age = time - cue.time;
        if (age > 1.1) return;
        const reduce = this.context.settings.resolvedReducedMotion();
        const at = camera.worldToScreen(cue.point);
        const label = cue.points ? `+${digits.format(cue.points)}` : cue.type === 'spill' ? 'ریخت!' : 'میز اشتباه';
        ctx.save();
        ctx.globalAlpha = reduce ? 1 : Math.min(1, (1.1 - age) * 3.4);
        ctx.fillStyle = cue.points ? '#fcf1ba' : '#ffd7c4';
        ctx.strokeStyle = '#3c2923';
        ctx.lineWidth = 3;
        ctx.font = `900 17px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.direction = 'ltr';
        const y = at.y - 17 - (reduce ? 0 : age * 23);
        ctx.strokeText(label, at.x, y);
        ctx.fillText(label, at.x, y);
        ctx.restore();
    }

    dispose() { this.scene.dispose(); }
}
