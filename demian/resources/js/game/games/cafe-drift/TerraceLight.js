import { cafePennant } from '../../rendering2d/CafePennant.js';
import { skyFerry } from '../../rendering2d/SkyFerry.js';
import { cinematicLighting, glint } from '../../rendering2d/CutGlass.js';
import { coastline } from '../../rendering2d/CaspianBeacon.js';
import { swallows } from '../../rendering2d/Horizon.js';
import { DRIFT, clamp } from './CafeDriftModel.js';
import { lightTier } from '../../rendering2d/CityLight.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { floorProjection, lightShaft, paintMaterial, rallySky, sunGlow } from '../../rendering2d/RallyLight.js';

export const LOOKAHEAD = 112;
const EDGE = DRIFT.targetMax * DRIFT.targetUnit;
const TAU = Math.PI * 2;

export function roadProgress(ticksAhead) {
    return Math.max(0, 1 - ticksAhead / LOOKAHEAD) ** 1.6;
}

function clipRoad(ctx, view, start, end) {
    const far = view.project(-EDGE * 1.04, start);
    const near = view.project(-EDGE * 1.04, end);
    ctx.beginPath();
    ctx.moveTo(far.x, far.y);
    ctx.lineTo(view.width - far.x, far.y);
    ctx.lineTo(view.width - near.x, near.y);
    ctx.lineTo(near.x, near.y);
    ctx.clip();
}

function railMarquetry(ctx, view) {
    const { horizon, playerY, height, center } = view;
    const end = (height - horizon) / (playerY - horizon);
    const brass = ctx.createLinearGradient(0, horizon, 0, height);
    brass.addColorStop(0, '#ffefab1c');
    brass.addColorStop(.51, '#f3b458b3');
    brass.addColorStop(.83, '#ffe6ad7a');
    brass.addColorStop(1, '#ac685738');
    const first = view.project(EDGE, 0);
    const last = view.project(EDGE, end);
    for (const sign of [-1, 1]) {
        ctx.save();
        ctx.translate(center, 0);
        ctx.scale(sign, 1);
        ctx.beginPath();
        ctx.moveTo(first.size * 1.08, horizon);
        ctx.lineTo(first.size * 1.16, horizon);
        ctx.lineTo(last.size * 1.16, height);
        ctx.lineTo(last.size * 1.08, height);
        ctx.closePath();
        ctx.fillStyle = '#0a363891';
        ctx.strokeStyle = brass;
        ctx.lineWidth = Math.max(.7, first.size * .007);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        let start = first.size, top = horizon;
        for (let i = 1; i <= 13; i++) {
            const t = (i / 13) ** 2;
            const finish = first.size + (last.size - first.size) * t;
            const bottom = horizon + (height - horizon) * t;
            const width = (start + finish) * .5;
            const y = (top + bottom) * .5;
            ctx.moveTo(start * 1.12, top);
            ctx.quadraticCurveTo(width * 1.17, y, finish * 1.12, bottom);
            ctx.quadraticCurveTo(width * 1.07, y, start * 1.12, top);
            start = finish;
            top = bottom;
        }
        ctx.fillStyle = brass;
        ctx.fill();
        ctx.restore();
    }
}

function aqueduct(ctx, center, horizon, radius) {
    ctx.save();
    ctx.translate(center, horizon - radius * .156);
    ctx.scale(radius / 100, radius / 100);
    const haze = ctx.createLinearGradient(0, -6, 0, 16);
    haze.addColorStop(0, '#462e47c5');
    haze.addColorStop(.59, '#75465799');
    haze.addColorStop(1, '#ac6d5f00');
    ctx.fillStyle = haze;
    ctx.beginPath();
    for (let x = -110; x < 110; x += 22) {
        ctx.moveTo(x, 16);
        ctx.lineTo(x, -6);
        ctx.lineTo(x + 22, -6);
        ctx.lineTo(x + 22, 16);
        ctx.lineTo(x + 20, 16);
        ctx.lineTo(x + 20, 8);
        ctx.bezierCurveTo(x + 20, -5, x + 2, -5, x + 2, 8);
        ctx.lineTo(x + 2, 16);
    }
    ctx.fill();
    ctx.fillStyle = '#ffda94c9';
    ctx.fillRect(-100, -6.8, 200, 1.1);
    ctx.restore();
}

export function paintSunset(ctx, view) {
    const { width, height, horizon, center, halfRoad, portrait } = view;
    const sunY = height * (portrait ? .274 : .219);
    const arch = halfRoad * (portrait ? .4 : .35);
    const light = lightTier(view.surface.quality?.quality);
    if (rallyOn('sky')) {
        ctx.save();
        ctx.beginPath();
        const crown = height * (portrait ? .164 : .04);
        const jamb = height * (portrait ? .246 : .184);
        const radius = view.plateWidth * (portrait ? .176 : .105);
        ctx.moveTo(center - radius, horizon);
        ctx.lineTo(center - radius, jamb);
        ctx.bezierCurveTo(center - radius,crown + 8,center - radius * .4,crown + 14,center,crown);
        ctx.bezierCurveTo(center + radius * .4,crown + 14,center + radius,crown + 8,center + radius,jamb);
        ctx.lineTo(center + radius,horizon);
        ctx.clip();
        rallySky(ctx,center - radius * 1.92,crown,radius * 3,horizon - crown,.24);
        if (!light) {
            aqueduct(ctx, center, horizon, radius);
            ctx.globalAlpha *= .68;
            coastline(ctx, center - radius * .77, horizon - radius * .211, radius * .425, false, -1);
            swallows(ctx, center - radius * .22, sunY - radius * .27, radius / 80);
        }
        ctx.restore();
    }
    if (rallyOn('volumetric')) {
        for (const side of [-1, 1]) {
            lightShaft(ctx,center + side * arch * .32, sunY, arch * 1.1, height * .47, side * halfRoad * .79, .37);
        }
    }
    if (rallyOn('scattering')) {
        sunGlow(ctx,center,sunY,arch * .9,arch * .52,.39);
        sunGlow(ctx,center,horizon - 1,arch * 1.5,arch * .18,.44);
    }
    ctx.save();
    if (!light && rallyOn('normals')) {
        railMarquetry(ctx, view);
        const tower = view.project(EDGE, 0).size;
        const height = Math.min(horizon * .52, tower * 1.3);
        for (const side of [-1, 1]) {
            cafePennant(ctx, center + side * tower * 1.54, horizon - height * 1.04, height, 'harbor');
        }
    }
    clipRoad(ctx, view, 0, (height - horizon) / (view.playerY - horizon));
    if (!light) {
        paintMaterial(ctx, 0, horizon, width, height - horizon, {
            kind:'wood', scale:clamp(halfRoad / 245,.85,2), offsetX:center, offsetY:horizon, alpha:.53,
        });
    }
    if (cinematicLighting(view.surface, view.surface.quality?.quality)) {
        const depth = view.playerY - horizon;
        floorProjection(ctx, 'terrace', center, horizon + depth * .44, halfRoad * 1.42, depth * .28, .23);
    }
    if (rallyOn('occlusion')) {
        const recess = ctx.createLinearGradient(0,horizon,0,height);
        recess.addColorStop(0,'#1b102500');
        recess.addColorStop(1,'#0e06185c');
        ctx.fillStyle = recess;
        ctx.fillRect(0,horizon,width,height-horizon);
    }
    ctx.restore();
}

export function mirrorSpan(view, time) {
    if (!rallyOn('reflection') || !view.terrace?.naturalWidth || lightTier(view.surface.quality?.quality)) return null;
    const age = (time + LOOKAHEAD + 28) % 720 - LOOKAHEAD;
    const end = Math.min(roadProgress(-age), (view.height - view.horizon) / (view.playerY - view.horizon));
    const start = roadProgress(224 - age);
    return start < end ? { start, end } : null;
}

function mirrorImage(ctx, view) {
    if (view.reflection) return view.reflection;
    const { terrace, horizon, height, center, width, plateWidth } = view;
    const image = ctx.canvas?.ownerDocument?.createElement('canvas');
    const ink = image?.getContext('2d');
    if (!ink) return;
    const full = view.plate && width * Math.ceil(height - horizon) <= 1010000;
    const scale = full ? 1 : Math.min(1,512 / Math.max(width,height - horizon));
    image.width = Math.ceil(width * scale);
    image.height = Math.ceil((height - horizon) * scale);
    ink.save();
    ink.scale(image.width / width,image.height / (height - horizon));
    ink.translate(0,-horizon);
    clipRoad(ink,view,0,(height-horizon)/(view.playerY-horizon));
    ink.translate(center,horizon);
    const depth = height - horizon;
    ink.fillStyle = '#214c59';
    ink.fillRect(-center,0,width,depth);
    ink.scale(1,-1);
    ink.globalAlpha = .78;
    ink.drawImage(terrace,0,0,terrace.naturalWidth,horizon * terrace.naturalHeight / height,
        -plateWidth / 2,-depth,plateWidth,depth);
    ink.scale(1,-1);
    ink.globalAlpha = 1;
    paintMaterial(ink,-center,0,width,depth,{ kind:'ice',scale:1.55,alpha:.53 });
    const angle = ink.createLinearGradient(0,0,0,depth);
    angle.addColorStop(0,'#00000096');
    angle.addColorStop(.52,'#00000056');
    angle.addColorStop(1,'#00000026');
    ink.globalCompositeOperation = 'destination-in';
    ink.fillStyle = angle;
    ink.fillRect(-center,0,width,depth);
    ink.restore();
    if (full) {
        ink.globalCompositeOperation = 'destination-over';
        ink.drawImage(view.plate,0,-Math.floor(horizon));
    }
    return view.reflection = image;
}

function paintMirror(ctx, view, pool) {
    const image = mirrorImage(ctx,view);
    if (!image) return;
    const { horizon, playerY, width, height } = view;
    const k = image.height / (height - horizon);
    const top = pool.start * (playerY - horizon);
    const span = (pool.end - pool.start) * (playerY - horizon);
    if (view.plate && image.width === width && image.height === Math.ceil(height-horizon)) {
        const first = Math.round(top), rows = Math.round(top+span) - first;
        if (rows > 0) ctx.drawImage(image,0,first,width,rows,0,Math.floor(horizon)+first,width,rows);
    } else {
        ctx.drawImage(image,0,top*k,image.width,span*k,0,horizon + top,width,span);
    }
    ctx.save();
    ctx.fillStyle = '#f6d69379';
    for (const t of [pool.start,pool.end]) {
        const rim = view.project(-EDGE * 1.04,t);
        ctx.fillRect(rim.x,rim.y,width-2*rim.x,Math.max(.58,t));
    }
    ctx.restore();
}

function railWake(ctx, view, time) {
    const { height, playerY, horizon } = view;
    const span = (height - horizon) / (playerY - horizon);
    const step = Math.min(1, time) / (17 * 9);
    ctx.save();
    ctx.strokeStyle = '#ffcd7978';
    ctx.lineWidth = Math.max(1,view.halfRoad*.006);
    ctx.beginPath();
    for (const side of [-1,1]) {
        const edge = EDGE * side * 1.065;
        for (let i=0;i<9;i++) {
            const t = ((i+time/17)%9)/9;
            const prev = Math.max(0,t-step);
            const p = view.project(edge,t*t*span);
            const back = view.project(edge,prev*prev*span);
            const dx = p.x - back.x, dy = p.y - back.y;
            const shutter = Math.min(.95, height * .08 / Math.max(.001,Math.hypot(dx,dy)));
            ctx.moveTo(p.x,p.y);
            ctx.lineTo(p.x - dx * shutter,p.y - dy * shutter);
        }
    }
    ctx.stroke();
    ctx.restore();
}

export function railLights(ctx, view, time) {
    if (!rallyOn('reflection') || !rallyOn('normals')) return;
    const span = (view.height - view.horizon) / (view.playerY - view.horizon);
    const phase = rallyOn('motion') ? time / 39 : 0;
    for (let i = 3; i <= 12; i += 2) {
        const t = (i / 13) ** 2 * span;
        const { y, size } = view.project(0, t);
        const r = Math.min(size * .024, view.height * .015);
        if (r < 1.2 || size * 1.12 > view.center + 2 * r) continue;
        const light = (.5 + .5 * Math.cos(i * .71 - phase)) ** 4;
        for (const side of [-1, 1]) {
            const x = view.center + size * 1.12 * side;
            ctx.save();
            ctx.fillStyle = side < 0 ? '#217477' : '#9a5031';
            ctx.strokeStyle = '#ffcf7e';
            ctx.lineWidth = Math.max(.7, r * .16);
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * .74, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            glint(ctx, x, y, r * (1.1 + 1.6 * light), side < 0, .39 + .58 * light);
        }
    }
}

export function paintRunway(ctx, view, time, pool) {
    if (pool) paintMirror(ctx, view, pool);
    const { playerY, height, horizon } = view;
    const depth = playerY - horizon;
    const light = lightTier(view.surface.quality?.quality);
    if (!light && view.terrace?.naturalWidth && rallyOn('sky')) {
        const radius = view.plateWidth * (view.portrait ? .176 : .105);
        const phase = rallyOn('motion') ? time / 77 : 0;
        const x = view.center + radius * (.56 + .09 * Math.sin(phase * .51));
        const y = height * (view.portrait ? .258 : .195);
        const size = Math.min(radius * .63, height * .171);
        skyFerry(ctx, x, y, size, phase);
        if (pool && rallyOn('reflection')) {
            ctx.save();
            clipRoad(ctx, view, pool.start, pool.end);
            ctx.translate(0, height);
            ctx.scale(1, -(height - horizon) / horizon);
            ctx.globalAlpha *= .23;
            skyFerry(ctx, x, y, size, phase);
            ctx.restore();
        }
    }
    if (time && !light && rallyOn('motion')) railWake(ctx, view, time);
    if (cinematicLighting(view.surface, view.surface.quality?.quality)) railLights(ctx, view, time);
    const normals = rallyOn('normals'), polish = rallyOn('roughness') && !light;
    if (!normals && !polish) return;
    ctx.save();
    for (let i=0;i<8;i++) {
        const offset = (time % 23 + 23 * i) / LOOKAHEAD;
        const progress = offset ** 1.6;
        const y = horizon + progress * depth;
        if (y > height) break;
        const width = view.project(0,progress).size;
        ctx.globalAlpha = Math.min(1, offset) * .68;
        const rim = Math.max(.65, width * .0034);
        if (normals) {
            ctx.fillStyle = '#160e2180';
            ctx.fillRect(view.center - width, y, width * 2, rim);
            ctx.fillStyle = '#f9c88656';
            ctx.fillRect(view.center - width, y + rim, width * 2, rim);
        }
        if (polish) {
            const row = i - Math.floor(time / 23);
            ctx.fillStyle = '#ffdb988c';
            const x = view.center + Math.sin(row * 71) * width * .12;
            ctx.beginPath();
            ctx.ellipse(x,y,width * (.08 + .055 * Math.cos(row * 17)),rim,0,0,TAU);
            ctx.ellipse(x + width * .14,y + rim * 3,width * .039,rim * .62,0,0,TAU);
            ctx.fill();
        }
    }
    ctx.restore();
}

export function shadeSupport(ctx, view, x, y, width) {
    const cast = rallyOn('shadows'), contact = rallyOn('occlusion');
    if (!cast && !contact) return;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(width,width);
    if (cast) {
        const reach = (x-view.center) / view.halfRoad;
        const shade = ctx.createLinearGradient(0,0,0,.68);
        shade.addColorStop(0,'#160d25b8');
        shade.addColorStop(1,'#1b102000');
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.moveTo(-.45,0);
        ctx.lineTo(.45,0);
        ctx.lineTo(.61 + reach*.38,.68);
        ctx.lineTo(-.61 + reach*.38,.68);
        ctx.fill();
    }
    if (contact) {
        ctx.scale(.81,.24);
        const shade = ctx.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,'#0a0712ef');
        shade.addColorStop(1,'#0a071200');
        ctx.fillStyle = shade;
        ctx.fillRect(-1,-1,2,2);
    }
    ctx.restore();
}

export function reflect(ctx, view, y, draw) {
    const pool = view.mirror;
    if (!pool) return;
    const depth = view.playerY - view.horizon;
    const end = view.horizon + depth * pool.end;
    if (y < view.horizon + depth * pool.start || y >= end) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, view.width, end - y);
    ctx.clip();
    ctx.translate(0, y);
    ctx.scale(1,-.68);
    ctx.translate(0,-y);
    ctx.globalAlpha *= .41 - .22 * (y - view.horizon) / depth;
    draw();
    ctx.restore();
}
