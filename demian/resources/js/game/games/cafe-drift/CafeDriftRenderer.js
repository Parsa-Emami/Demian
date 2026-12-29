import { cinematicLighting } from '../../rendering2d/CutGlass.js';
import { glazeRoad, terracePetals } from './TerraceGlass.js';
import { compass } from '../../rendering2d/CafeCompass.js';
import { beam, halo, rainBehind } from '../../rendering2d/CityLight.js';
import { clamp, DRIFT } from './CafeDriftModel.js';
import { CAFE_MATERIALS as M } from '../../rendering2d/CafeWalkthroughPalette.js';
import { rallyOn, rallyRevision } from '../../rendering2d/RallySettings.js';
import { finishRally } from '../../rendering2d/RallyLight.js';
import { LOOKAHEAD, mirrorSpan, paintRunway, paintSunset, reflect, roadProgress, shadeSupport } from './TerraceLight.js';
import TrayWake from './TrayWake.js';
import { contactFan } from '../ActionAccent.js';

const MAX_X = DRIFT.targetMax * DRIFT.targetUnit;
const TAU = Math.PI * 2;
const COLORS = [M.coral, M.greenTileLight, M.woodLight];

function ellipse(ctx, x, y, w, h, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
}

function roundBox(ctx, x, y, w, h, radius, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
}

export default class CafeDriftRenderer {
    constructor(surface) {
        this.surface = surface;
        this.wake = new TrayWake();
        this.portrait = null;
    }

    resize() {
        this.surface.resizeSmooth();
        const { width, height } = this.surface.logicalDimensions();
        if (width !== this.width || height !== this.height) this.releaseBackdrop();
        this.width = width;
        this.height = height;
        const portrait = width / height < .86;
        if (typeof Image === 'function' && this.portrait !== portrait) {
            this.terrace = new Image();
            this.terrace.decoding = 'async';
            this.terrace.fetchPriority = 'high';
            this.terrace.src = portrait
                ? new URL('./art/caspian-portrait.webp', import.meta.url).href
                : new URL('./art/caspian-terrace.webp', import.meta.url).href;
        }
        this.portrait = portrait;
        this.plateWidth = portrait ? width : Math.max(width, Math.min(height * 1.77, width * 1.30));
        this.halfRoad = portrait ? width * .443 : Math.min(width * .424, this.plateWidth * .316);
        this.center = width / 2;
        this.horizon = height * (portrait ? .381 : .374);
        this.playerY = height * .765;
    }

    target(relativeX) {
        const worldX = (relativeX * this.width - this.center) * MAX_X / this.halfRoad;
        return clamp(Math.round(worldX / DRIFT.targetUnit), -DRIFT.targetMax, DRIFT.targetMax);
    }

    project(x, progress) {
        const far = this.portrait ? .218 : .29;
        const depth = far + (1 - far) * progress;
        return {
            x: this.center + this.halfRoad * depth * x / MAX_X,
            y: this.horizon + (this.playerY - this.horizon) * progress,
            size: this.halfRoad * depth,
        };
    }

    releaseMirror() {
        if (this.reflection) this.reflection.width = this.reflection.height = 1;
        this.reflection = null;
    }

    releaseBackdrop() {
        if (this.plate) this.plate.width = this.plate.height = 1;
        this.plate = null;
        if (this.rose) this.rose.width = this.rose.height = 1;
        this.rose = null;
        this.releaseMirror();
    }

    paintTerrace(ctx) {
        const { width:w, height:h, center:cx, horizon:y, plateWidth } = this;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.terrace,cx-plateWidth*.5,0,plateWidth,h);
        const shade = ctx.createLinearGradient(0,0,0,h);
        shade.addColorStop(0,'#0b192580');
        shade.addColorStop(.25,this.portrait ? '#20223947' : '#36151000');
        shade.addColorStop(.375,'#54230e10');
        shade.addColorStop(.74,'#36182178');
        shade.addColorStop(1,'#140e20cc');
        ctx.fillStyle = shade;
        ctx.fillRect(0,0,w,h);
        halo(ctx,cx,y*.68,plateWidth*.23,h*.19,.28);
        halo(ctx,cx,y*.96,plateWidth*.29,h*.066,.12,1);
        beam(ctx,cx,y*.69,h*.32,plateWidth*.18,-.21,.22);
        paintSunset(ctx,this);
        ctx.restore();
    }

    inlay(ctx) {
        const radius = Math.min(this.halfRoad * .61, this.height * .34, 374);
        if (!(radius > 12)) return;
        const depth = Math.min(this.height * .078, radius * .32, 110);
        if (!this.rose) {
            const tile = ctx.canvas?.ownerDocument?.createElement('canvas');
            const ink = tile?.getContext('2d');
            if (!ink) return;
            tile.width = Math.ceil(radius * 2.05);
            tile.height = Math.ceil(depth * 2.05);
            ink.translate(tile.width / 2, tile.height / 2);
            ink.scale(1, depth / radius);
            compass(ink, radius, true);
            this.rose = tile;
        }
        ctx.save();
        ctx.globalAlpha = .58;
        ctx.drawImage(this.rose, this.center - this.rose.width / 2, this.playerY - this.rose.height / 2);
        ctx.restore();
    }

    terraceLight(ctx,time) {
        const { width:w, height:h, center:cx, halfRoad:road, horizon:y, plateWidth } = this;
        const revision = rallyRevision();
        const quality = this.surface.quality?.quality;
        const cinema = cinematicLighting(this.surface, quality);
        if (this.revision !== revision || this.plateQuality !== quality || this.plateCinema !== cinema) {
            this.plateCinema = cinema;
            this.releaseBackdrop();
            this.revision = revision;
            this.plateQuality = quality;
        }
        if (!this.plate && w*h <= 1600000 && w > 0 && h > 0) {
            const plate = ctx.canvas?.ownerDocument?.createElement('canvas');
            const paint = plate?.getContext('2d',{alpha:false});
            if (paint) {
                plate.width = w;
                plate.height = h;
                this.paintTerrace(paint);
                if (cinema) glazeRoad(paint, this);
                this.plate = plate;
            }
        }
        ctx.save();
        if (this.plate) ctx.drawImage(this.plate,0,0);
        else this.paintTerrace(ctx);
        paintRunway(ctx,this,time,this.mirror);
        this.inlay(ctx);
        if (cinema) terracePetals(ctx, this, time);
        rainBehind(ctx,cx-plateWidth*.115,y*.53,plateWidth*.23,y*.435,time,!time,this.surface.quality?.quality);
        const brass = ctx.createLinearGradient(0,y,0,h);
        brass.addColorStop(0,'#ffebaa4a');
        brass.addColorStop(.38,'#f9d883b8');
        brass.addColorStop(.62,'#fff3c3eb');
        brass.addColorStop(.94,'#dd923caa');
        ctx.strokeStyle=brass;
        const span = (h-y)/(this.playerY-y);
        for (const side of [-1,1]) {
            for (const scale of [1.05,1.08]) {
                const far=this.project(side*MAX_X*scale,0), near=this.project(side*MAX_X*scale,span);
                ctx.beginPath();
                ctx.moveTo(far.x,far.y);
                ctx.lineTo(near.x,near.y);
                ctx.lineWidth=scale===1.05 ? 1.8 : .8;
                ctx.stroke();
            }
            for (let i=0;i<9;i++) {
                const t=((i+time/17)%9)/9;
                const p=this.project(side*MAX_X*1.065,t*t*span);
                const size=1+3*t;
                ctx.fillStyle=brass;
                ctx.beginPath();
                ctx.moveTo(p.x,p.y-size*1.6);
                ctx.lineTo(p.x+size,p.y);
                ctx.lineTo(p.x,p.y+size*1.6);
                ctx.lineTo(p.x-size,p.y);
                ctx.fill();
            }
        }
        for(const x of DRIFT.lanes) {
            const far = this.project(x,.08), near = this.project(x,span);
            ctx.beginPath();
            ctx.moveTo(far.x,far.y);
            ctx.lineTo(near.x,near.y);
            ctx.strokeStyle='#ffe1a22e';
            ctx.lineWidth=1.4;
            ctx.stroke();
            ellipse(ctx,this.project(x,1).x,this.playerY,road*.013,road*.0055,'#ffe1a2b5');
        }
        if (this.surface.quality?.quality !== 'performance') {
            ctx.globalCompositeOperation='lighter';
            for(let i=0;i<24;i++) {
                const life=(i*.387+time*.0032)%1;
                const x=cx+Math.sin(58*i+.26*life)*w*.48;
                const radius=(.6+(i%4)*.46)*Math.sin(Math.PI*life);
                ellipse(ctx,x,y*(1.4-life),radius,radius,'#ffda8061');
            }
        }
        ctx.restore();
    }

    backdrop(ctx, time) {
        if (this.terrace?.complete && this.terrace.naturalWidth) return this.terraceLight(ctx,time);
        const { width: w, height: h, center: cx, halfRoad: road, horizon: y } = this;
        const wall = ctx.createLinearGradient(0, 0, 0, h);
        wall.addColorStop(0, M.black);
        wall.addColorStop(.47, M.wallTrim);
        wall.addColorStop(1, M.wallShade);
        ctx.fillStyle = wall;
        ctx.fillRect(0, 0, w, h);

        for (const side of [-1, 1]) {
            const lampX = cx + side * Math.min(w * .38, road * .9);
            if (this.surface.quality?.quality !== 'performance') {
                const glow = ctx.createRadialGradient(lampX, y * .58, 5, lampX, y * .58, road * .53);
                glow.addColorStop(0, '#e2a45735');
                glow.addColorStop(1, '#e2a45700');
                ctx.fillStyle = glow;
                ctx.fillRect(0, 0, w, h * .66);
            }
            ctx.fillStyle = '#6a4b3e';
            ctx.fillRect(lampX - 1, 0, 2, y * .52);
            roundBox(ctx, lampX - 13, y * .49, 26, 9, 5, '#bb825b');
            ellipse(ctx, lampX, y * .58, 10, 3, '#ffd89d');
        }

        const far = this.project(-MAX_X * 1.14, 0);
        const floor = this.project(-MAX_X * 1.14, 1.43);
        ctx.beginPath();
        ctx.moveTo(far.x, far.y);
        ctx.lineTo(w - far.x, far.y);
        ctx.lineTo(w - floor.x, floor.y);
        ctx.lineTo(floor.x, floor.y);
        ctx.closePath();
        const wood = ctx.createLinearGradient(0, far.y, 0, h);
        wood.addColorStop(0, M.wood);
        wood.addColorStop(1, M.woodDark);
        ctx.fillStyle = wood;
        ctx.fill();
        ctx.strokeStyle = '#d99f746e';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = '#eebc8a24';
        ctx.lineWidth = 1;
        for (let i = -2; i <= 2; i++) {
            const top = this.project(i * 1200, 0), bottom = this.project(i * 1200, 1.43);
            ctx.beginPath();
            ctx.moveTo(top.x, top.y);
            ctx.lineTo(bottom.x, bottom.y);
            ctx.stroke();
        }
        const lines = this.surface.quality?.quality === 'performance' ? 7 : 15;
        for (let i = 0; i < lines; i++) {
            const p = ((i + time / 14) % lines) / Math.max(1, lines - 2);
            const line = this.project(-MAX_X * 1.14, p ** 1.4);
            ctx.beginPath();
            ctx.moveTo(line.x, line.y);
            ctx.lineTo(w - line.x, line.y);
            ctx.stroke();
        }

        const line = this.project(-MAX_X, 1);
        ctx.setLineDash([3, 7]);
        ctx.strokeStyle = '#a4efce4a';
        ctx.beginPath();
        ctx.moveTo(line.x, line.y);
        ctx.lineTo(w - line.x, line.y);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    drawGate(ctx, gate, time) {
        const remaining = gate.tick - time;
        if (remaining > LOOKAHEAD || remaining < -25) return;
        const progress = roadProgress(remaining);
        ctx.globalAlpha = clamp((LOOKAHEAD - remaining) / 16, 0, 1);
        for (const obstacle of gate.obstacles) {
            const p = this.project(obstacle.x, progress);
            const width = p.size * .25;
            ellipse(ctx, p.x, p.y + width * .07, width * .57, width * .16, '#2c1f24a0');
            shadeSupport(ctx,this,p.x,p.y,width);
            if (this.mirror) reflect(ctx,this,p.y,() => this.obstacle(ctx,obstacle,p,width));
            this.obstacle(ctx,obstacle,p,width);
        }
        if (gate.bean !== null && remaining >= -DRIFT.contactTicks) {
            const p = this.project(gate.bean, progress);
            const r = p.size * .062;
            const radiance=ctx.createRadialGradient(p.x,p.y-r,0,p.x,p.y-r,r*2.3);
            radiance.addColorStop(0,'#ffeca6cb');
            radiance.addColorStop(1,'#ffab1600');
            ellipse(ctx,p.x,p.y-r,2.3*r,2.3*r,radiance);
            ellipse(ctx, p.x, p.y, r * 1.65, r * .53, '#ffe19340');
            ellipse(ctx,p.x,p.y-r*.75,r*.88,r*1.12,'#6c320f');
            ctx.save();
            ctx.translate(p.x, p.y - r * .8);
            ctx.scale(r,r);
            ctx.rotate(.3);
            const gold = ctx.createLinearGradient(-.8,-1,.4,.9);
            gold.addColorStop(0,'#ffc164');
            gold.addColorStop(.34,'#fffbc9');
            gold.addColorStop(.51,'#ffd05d');
            gold.addColorStop(.89,'#c66a21');
            gold.addColorStop(1,'#ffe89f');
            ellipse(ctx,0,0,.76,1,gold);
            ctx.beginPath();
            ctx.moveTo(0,-.94);
            ctx.bezierCurveTo(-.68,-.22,.44,.13,-.04,.86);
            ctx.bezierCurveTo(.7,.23,-.42,-.25,0,-.94);
            ctx.fillStyle = '#853b1a';
            ctx.fill();
            if (r >= 6) {
                ellipse(ctx,-.49,-.47,.055,.15,'#fffcdd');
                ctx.translate(.4,-.85);
                ctx.rotate(-.3);
                ctx.fillStyle = '#fff7d1';
                ctx.beginPath();
                ctx.moveTo(0,-.55);
                for (let i=0;i<4;i++) {
                    ctx.quadraticCurveTo(.04,-.04,.55,0);
                    ctx.rotate(Math.PI/2);
                }
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    obstacle(ctx,obstacle,p,width) {
        const color = ctx.createLinearGradient(p.x-width*.4,0,p.x+width*.4,0);
        color.addColorStop(0,'#61302a');
        color.addColorStop(.15,'#efa858');
        color.addColorStop(.29,COLORS[obstacle.style]);
        color.addColorStop(.86,obstacle.style === 1 ? '#29645a' : '#9a482d');
        color.addColorStop(1,'#4a221f');
        ellipse(ctx,p.x,p.y+width*.03,width*.53,width*.08,'#f67d4b4d');
        if (obstacle.style === 0) {
            roundBox(ctx, p.x - width * .39, p.y - width * .65, width * .78, width * .63, width * .07, color);
            roundBox(ctx, p.x - width * .31, p.y - width * .52, width * .62, width * .07, width * .02, '#633e35');
            roundBox(ctx, p.x - width * .31, p.y - width * .21, width * .62, width * .07, width * .02, '#633e35');
            roundBox(ctx,p.x-width*.41,p.y-width*.68,width*.82,width*.082,width*.04,'#ffcb73');
            for(const side of [-1,1]) roundBox(ctx,p.x+width*side*.235-width*.028,p.y-width*.61,width*.056,width*.56,width*.02,'#e8ac58');
            ellipse(ctx,p.x,p.y-width*.33,width*.1,width*.1,'#622a23');
            ellipse(ctx,p.x,p.y-width*.33,width*.055,width*.055,'#ffd892');
        } else if (obstacle.style === 1) {
            roundBox(ctx, p.x - width * .32, p.y - width * .41, width * .64, width * .42, width * .08, color);
            for (const offset of [.1,.31]) roundBox(ctx,p.x-width*.32,p.y-width*offset,width*.64,width*.038,width*.01,'#ffcb73');
            ellipse(ctx, p.x - width * .19, p.y - width * .51, width * .23, width * .18, '#497c6e');
            ellipse(ctx, p.x + width * .17, p.y - width * .62, width * .26, width * .2, color);
            ellipse(ctx, p.x, p.y - width * .45, width * .24, width * .17, '#6ba086');
        } else {
            roundBox(ctx, p.x - width * .38, p.y - width * .81, width * .76, width * .40, width * .07, color);
            roundBox(ctx, p.x - width * .32, p.y - width * .52, width * .10, width * .50, width * .03, '#ac7759');
            roundBox(ctx, p.x + width * .22, p.y - width * .52, width * .10, width * .50, width * .03, '#ac7759');
            roundBox(ctx, p.x - width * .42, p.y - width * .31, width * .84, width * .16, width * .07, color);
        }
    }

    drawTray(ctx, model, alpha, reduced) {
        const p = this.project(model.previousX + (model.x - model.previousX) * alpha, 1);
        const scale = p.size / (this.portrait ? 92 : 125);
        shadeSupport(ctx,this,p.x,p.y + 3*scale,26*scale);
        if (this.mirror) reflect(ctx,this,p.y + 4*scale,() => this.trayBody(ctx,model,p,scale,reduced,true));
        this.trayBody(ctx,model,p,scale,reduced,false);
    }

    trayBody(ctx,model,p,scale,reduced,reflection) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        if (!reflection) {
            halo(ctx,0,6,18,3,.32);
            halo(ctx,-3,9,8,.35,.47);
            halo(ctx,2,11,6,.35,.25);
        }
        ctx.rotate(reduced ? 0 : model.velocity * .0015);
        if (this.trayPaint?.ctx !== ctx) {
            const metal = ctx.createLinearGradient(-12,0,12,0);
            for (const [n,c] of [[0,'#ab5823'],[.15,'#fff1a3'],[.48,'#cf8137'],[.67,'#fff4cf'],[1,'#d88b36']]) metal.addColorStop(n,c);
            this.trayPaint = { ctx, metal, cups: 0, glazes: [] };
        }
        const { metal, glazes } = this.trayPaint;
        if (this.trayPaint.cups !== model.cups) {
            glazes.length = 0;
            this.trayPaint.cups = model.cups;
        }
        if (!reflection) ellipse(ctx,0,3.8,13,4.1,'#200b16aa');
        ellipse(ctx,0,1,12.8,4.9,'#542818');
        ellipse(ctx,0,.42,12.8,4.9,metal);
        ellipse(ctx,0,-.32,12,4.4,'#103736');
        ellipse(ctx,0,-.28,11.1,3.84,'#328e85');
        ellipse(ctx,0,-.2,10.45,3.48,'#154541');
        for (const side of [-1,1]) {
            ellipse(ctx,side*12.8,-.9,2.45,1.45,metal);
            ellipse(ctx,side*12.8,-1,1.35,.65,'#452518');
        }
        for (let cup = 0; cup < model.cups; cup++) {
            const x = (cup - (model.cups - 1) / 2) * 6.6;
            if (!glazes[cup]) {
                const glaze = ctx.createLinearGradient(x-2.65,0,x+2.65,0);
                glaze.addColorStop(0,'#d8b88c');
                glaze.addColorStop(.29,'#fffdf0');
                glaze.addColorStop(.75,'#fff2cd');
                glaze.addColorStop(1,'#bc8d5f');
                glazes[cup] = glaze;
            }
            const glaze = glazes[cup];
            ellipse(ctx,x,.35,3.36,1.24,metal);
            ellipse(ctx,x+.22,.18,2.75,.87,'#efe1bd');
            ellipse(ctx,x+2.56,-3.82,1.4,1.66,'#f8d99f');
            ellipse(ctx,x+2.65,-3.82,.8,1.06,'#633219');
            roundBox(ctx,x-2.5,-6,5,6,1.61,glaze);
            roundBox(ctx,x-2.46,-3.5,4.92,.53,.15,'#0c6a68');
            ellipse(ctx,x,-6,2.58,1.08,'#ffdf9c');
            ellipse(ctx,x,-6,2.25,.8,'#592813');
            ellipse(ctx,x-.2,-6,1.66,.56,'#bf7640');
            ellipse(ctx,x-.45,-6.1,.88,.32,'#ffe9c6');
            if (rallyOn('roughness')) {
                ellipse(ctx,x-1.42,-4.76,.42,.84,'#fffdecde');
                ellipse(ctx,x+1,-6.14,.36,.15,'#ffcb8f');
            }
            if (!reduced && !reflection) {
                const t = (model.tick/68 + cup*.35)%1;
                ctx.strokeStyle=`rgba(255,244,220,${.72*Math.sin(Math.PI*t)})`;
                ctx.lineWidth=.44;
                ctx.beginPath();
                ctx.moveTo(x,-7-t*3);
                ctx.bezierCurveTo(x-2,-8-t*3,x+2,-9-t*4,x+.25,-11-t*4);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    render(model, alpha, effect, reduced) {
        const ctx = this.surface.beginFrame('#24191a', { direct:true });
        const time = model.tick ? model.tick - 1 + alpha : 0;
        const clock = reduced ? 0 : time;
        if (reduced && this.reflection) this.releaseMirror();
        this.mirror = reduced ? null : mirrorSpan(this,clock);
        this.backdrop(ctx,clock);
        const first = Math.max(0, model.index - 1);
        for (let i = Math.min(model.gates.length, model.index + 5) - 1; i >= first; i--) {
            this.drawGate(ctx, model.gates[i], time);
        }
        this.wake.paint(ctx,this,clock,effect);
        this.drawTray(ctx,model,alpha,reduced);
        if (effect && !reduced && rallyOn('motion') && model.tick - effect.tick < 25) {
            const age = (model.tick - effect.tick + alpha) / 25;
            const spot = this.project(effect.x, 1);
            const color = effect.kind === 'hit' ? '#ff8b78' : '#ffe0a0';
            if (this.plateCinema) contactFan(ctx, spot.x, spot.y, Math.min(62, this.width * .1), age * 1.45, color);
            ctx.globalAlpha = 1 - age;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(spot.x, spot.y, 13 + age * 28, 6 + age * 14, 0, 0, TAU);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
        finishRally(ctx,this.width,this.height,clock / 60,false,reduced,this.surface.quality?.quality);
        this.surface.present();
    }
}
