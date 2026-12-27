import { windowRelief } from './RallyArcade.js';
import { arcadeLight } from './ArcadeLight.js';
import { primeBackdrop } from '../../performance/OpeningBackdrop.js';
import { CAFE_MATERIALS as M } from '../../rendering2d/CafeWalkthroughPalette.js';

const TAU = Math.PI * 2;
const mod = (x, n) => ((x % n) + n) % n;
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

export function arcadeProjection(width, ground, distance, scale, reduced) {
    const tileHeight = ground / .86;
    const tileWidth = tileHeight * 1939 / 811;
    const scroll = reduced ? 0 : distance * scale * .217;
    return { tileHeight, tileWidth, start: -mod(scroll + tileWidth * .578 - width * .5, tileWidth) };
}

export function runnerNight(time = 0) {
    const phase = mod(Number(time) || 0, 90);
    return phase < 26 ? 0 : phase < 38 ? smooth((phase - 26) / 12)
        : phase < 62 ? 1 : phase < 76 ? 1 - smooth((phase - 62) / 14) : 0;
}

export function runnerLighting(time = 0) {
    const phase = mod(Number(time) || 0, 90);
    const night = runnerNight(phase);
    return { phase, night, twilight: 4 * night * (1 - night),
        skyTop: rgb([153, 200, 211], [18, 29, 52], night),
        horizon: rgb([247, 231, 190], [61, 77, 91], night), ink: '#f6e8cd' };
}

export default class DinoRunEnvironment {
    constructor({ tier = 'balanced', reducedMotion = false } = {}) { this.tier = tier; this.reducedMotion = reducedMotion; this.image = null; }
    async load() {
        const image = await primeBackdrop('dino-run');
        if (!this.disposed && image) this.image = image;
    }
    drawFallback(ctx, w, ground, distance, s) {
        ctx.fillStyle = M.wallShade; ctx.fillRect(0, 0, w, ground);
        const step = 520 * s, offset = mod(distance * s * .22, step);
        for (let x = -step; x < w + step; x += step) {
            const left = x - offset;
            ctx.fillStyle = M.greenTile; ctx.fillRect(left + 30 * s, ground * .58, 310 * s, ground * .25);
            ctx.fillStyle = M.wood; ctx.fillRect(left + 22 * s, ground * .56, 326 * s, 9 * s);
            for (let i = 0; i < 3; i++) {
                ctx.fillStyle = M.woodLight; ctx.fillRect(left + 50 * s, ground * (.22 + i * .105), 200 * s, 5 * s);
                for (let b = 0; b < 9; b++) {
                    ctx.fillStyle = ['#c7ad75', '#754a4d', '#acb7a3'][b % 3];
                    ctx.fillRect(left + (60 + b * 19) * s, ground * (.22 + i * .105) - 20 * s, 12 * s, 20 * s);
                }
            }
        }
    }
    draw(ctx, { width: w, height: h, ground, scale: s, distance, time }) {
        const light = runnerLighting(time);
        ctx.fillStyle = M.wallTrim; ctx.fillRect(0, 0, w, h);
        if (this.image) {
            const { tileHeight, tileWidth, start } = arcadeProjection(w, ground, distance, s, this.reducedMotion);
            ctx.save();
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            for (let x = start; x < w; x += tileWidth) {
                ctx.drawImage(this.image, 0, 0, 612, 256, x, 0, tileWidth + .2 * s, tileHeight);
                arcadeLight(ctx,x,tileWidth,tileHeight,w,light.night,this);
                windowRelief(ctx,x,tileWidth,tileHeight,w,light.night,this);
            }
            ctx.fillStyle = 'rgba(17,19,50,' + (.12 + (.5 - .5 * Math.cos(time * TAU / 90)) * .43) + ')';
            ctx.fillRect(0, 0, w, ground);
            ctx.fillStyle = '#130f23';
            ctx.fillRect(0, ground, w, h - ground);
            const step = 192 * s;
            for (let x = -mod(distance * s, step); x < w; x += step) {
                ctx.drawImage(this.image, 0, 260, 256, 64, x, ground, 192.3 * s, 48 * s);
            }
            ctx.fillStyle = '#120f22';
            ctx.fillRect(0, ground + 44 * s, w, Math.max(0, h - ground - 44 * s));
            ctx.restore();
        } else this.drawFallback(ctx, w, ground, distance, s);
        if (!this.image && light.night > 0) {
            ctx.fillStyle = `rgba(14,27,35,${light.night * .28})`;
            ctx.fillRect(0, 0, w, ground);
        }
        if (this.gradientHeight !== h || this.gradientGround !== ground || this.gradientScale !== s) {
            this.gradientHeight = h;
            this.gradientScale = s;
            this.gradientGround = ground;
            this.shade = ctx.createLinearGradient(0, 0, 0, ground);
            this.shade.addColorStop(0, 'rgba(19,15,35,.576)');
            this.shade.addColorStop(Math.min(.35, 48 * s / ground), 'rgba(19,15,35,0)');
            this.shade.addColorStop(Math.max(.36, 1 - 130 * s / ground), 'rgba(19,15,35,0)');
            this.shade.addColorStop(1, 'rgba(19,15,35,.304)');
            this.floor = ctx.createLinearGradient(0, ground, 0, h);
            this.floor.addColorStop(0, M.wood);
            this.floor.addColorStop(1, M.woodDark);
            this.vignette = ctx.createLinearGradient(0, 0, 0, h);
            this.vignette.addColorStop(0, 'rgba(10,15,18,.40)');
            this.vignette.addColorStop(.3, 'rgba(10,15,18,0)');
            this.vignette.addColorStop(.82, 'rgba(10,15,18,0)');
            this.vignette.addColorStop(1, 'rgba(10,15,18,.25)');
        }
        if (!this.image) {
            ctx.fillStyle = this.floor; ctx.fillRect(0, ground, w, h - ground);
            ctx.fillStyle = M.woodLight; ctx.fillRect(0, ground, w, Math.max(1, s * 1.5));
            ctx.strokeStyle = 'rgba(232,206,166,.10)'; ctx.lineWidth = 1;
            const tile = 100 * s, offset = mod(distance * s, tile);
            for (let x = -offset; x < w; x += tile) { ctx.beginPath(); ctx.moveTo(x, ground + s * 5); ctx.lineTo(x - 35 * s, h); ctx.stroke(); }
            for (let row = 1; row < 4; row++) {
                const y = ground + (h - ground) * row / 4;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
            }
        }
        if (!this.reducedMotion && this.tier !== 'performance') {
            ctx.fillStyle = '#ffdba2';
            for (let i = 0; i < (this.tier === 'performance' ? 4 : 10); i++) {
                ctx.globalAlpha = .13 + Math.sin(time * .7 + i) * .06;
                ctx.fillRect(mod(i * 193 + time * (3 + i % 4), w), ground * (.18 + mod(i * .173, .6)), s, s);
            }
            ctx.globalAlpha = 1;
        }
        if (this.tier !== 'performance') {
            ctx.fillStyle = this.image ? this.shade : this.vignette;
            ctx.fillRect(0, 0, w, this.image ? ground : h);
        }
        return light;
    }
    drawObstacles(ctx, obstacles, { ground, scale: s }) {
        ctx.save(); ctx.translate(0, ground); ctx.scale(s, s);
        for (const o of obstacles) {
            if (o.attacker || o.x + o.w < -12 || o.x > ctx.canvas.width / s + 12) continue;
            const x = o.x, y = -o.y - o.h;
            ctx.fillStyle = 'rgba(12,18,17,.30)'; ctx.beginPath(); ctx.ellipse(x + o.w / 2, 2, o.w * .72, 3, 0, 0, TAU); ctx.fill();
            if (['stride', 'shutter', 'stack', 'awning'].includes(o.appearance)) {
                drawGate(ctx, o, x, y);
            } else if (o.appearance === 'cart') {
                ctx.fillStyle = '#476257'; ctx.fillRect(x + 2, y + 4, o.w - 4, o.h - 11);
                ctx.fillStyle = '#c79656'; ctx.fillRect(x, y, o.w, 5);
                ctx.strokeStyle = '#263b35'; ctx.lineWidth = 2; ctx.strokeRect(x + 5, y + 10, o.w - 10, 10);
                ctx.fillStyle = '#293333';
                for (const dx of [8, o.w - 8]) {
                    ctx.beginPath(); ctx.arc(x + dx, -5, 5, 0, TAU); ctx.fill();
                }
            } else if (o.appearance === 'drop') {
                ctx.strokeStyle = '#70493b'; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.ellipse(x + o.w * .76, y + o.h * .45, o.w * .2, o.h * .22, 0, 0, TAU); ctx.stroke();
                ctx.fillStyle = '#e8d5ae'; ctx.fillRect(x + 4, y + 2, o.w * .68, o.h - 5);
                ctx.fillStyle = '#8a5b43'; ctx.fillRect(x + 5, y, o.w * .64, 5);
                ctx.fillStyle = '#b07055'; ctx.fillRect(x + 9, y + o.h * .57, o.w * .42, 4);
            } else if (o.appearance === 'hanging-sign' || o.appearance === 'swing') {
                ctx.strokeStyle = '#b49362'; ctx.lineWidth = 2;
                for (const dx of [8, o.w - 8]) { ctx.beginPath(); ctx.moveTo(x + dx, y - 58); ctx.lineTo(x + dx, y); ctx.stroke(); }
                ctx.fillStyle = '#284c43'; ctx.fillRect(x, y, o.w, o.h);
                ctx.strokeStyle = '#ebc88e'; ctx.strokeRect(x + 2, y + 2, o.w - 4, o.h - 4);
                ctx.fillStyle = '#f3dab1'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CAFÉ', x + o.w / 2, y + o.h * .7);
            } else if (o.appearance === 'serving-tray') {
                ctx.fillStyle = '#b87a43'; ctx.fillRect(x, y + o.h - 7, o.w, 7);
                ctx.fillStyle = '#e8e0cb'; ctx.fillRect(x + 9, y, 14, o.h - 7); ctx.fillRect(x + o.w - 24, y + 3, 14, o.h - 10);
                ctx.fillStyle = '#654331'; ctx.fillRect(x + 11, y + 1, 10, 3); ctx.fillRect(x + o.w - 22, y + 4, 10, 3);
                ctx.strokeStyle = '#e9c59a'; ctx.strokeRect(x + 8, y + 2, 17, 7);
            } else if (o.appearance === 'pipe') {
                ctx.fillStyle = '#6b7776'; ctx.fillRect(x, y + 4, o.w, o.h - 8);
                ctx.fillStyle = '#b8c6bc'; ctx.fillRect(x, y + 5, o.w, 4);
                ctx.fillStyle = '#b07f50'; ctx.fillRect(x + 9, y, 7, o.h); ctx.fillRect(x + o.w - 16, y, 7, o.h);
                ctx.strokeStyle = '#303f3e'; ctx.lineWidth = 2; ctx.strokeRect(x, y + 4, o.w, o.h - 8);
            } else if (o.type === 'bird' || o.appearance === 'pendant') {
                ctx.strokeStyle = '#c79853'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + o.w / 2, y - 70); ctx.lineTo(x + o.w / 2, y + 2); ctx.stroke();
                ctx.fillStyle = '#243d37'; ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + o.w - 10, y);
                ctx.lineTo(x + o.w, y + o.h - 4); ctx.lineTo(x, y + o.h - 4); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#ffd998'; ctx.fillRect(x, y + o.h - 4, o.w, 4);
                ctx.strokeStyle = '#e3b96e'; ctx.strokeRect(x + 1, y + 1, o.w - 2, o.h - 1);
            } else if (o.appearance === 'traffic-cone') {
                ctx.fillStyle = '#d56a32'; ctx.beginPath(); ctx.moveTo(x + o.w / 2, y); ctx.lineTo(x + o.w - 2, 0); ctx.lineTo(x + 2, 0); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#ffedc9'; ctx.fillRect(x + o.w * .3, y + o.h * .4, o.w * .4, 6);
                ctx.fillRect(x + o.w * .16, y + o.h * .7, o.w * .68, 6);
                ctx.fillStyle = '#353d38'; ctx.fillRect(x - 2, -5, o.w + 4, 5);
            } else if (o.appearance === 'plant-pot') {
                ctx.fillStyle = '#396a46';
                for (let i = 0; i < 5; i++) {
                    ctx.beginPath(); ctx.ellipse(x + o.w * (.2 + i * .15), y + 12 + i % 2 * 7, 5, 13, (i - 2) * .28, 0, TAU); ctx.fill();
                }
                ctx.fillStyle = '#ad6042'; ctx.fillRect(x + 3, y + o.h * .52, o.w - 6, o.h * .48);
                ctx.fillStyle = '#df9462'; ctx.fillRect(x, y + o.h * .5, o.w, 6);
            } else if (o.appearance === 'book-stack') {
                for (let i = 0; i < 4; i++) {
                    const by = y + o.h * i / 4, inset = i % 2 * 3;
                    ctx.fillStyle = ['#70494a', '#314f50', '#a37b4b', '#556448'][i];
                    ctx.fillRect(x + inset, by, o.w - 3, o.h / 4);
                    ctx.fillStyle = '#e4d5b5'; ctx.fillRect(x + inset + 3, by + 3, o.w - 10, Math.max(2, o.h / 4 - 5));
                }
            } else if (o.appearance === 'barrel') {
                ctx.fillStyle = '#91633f'; ctx.fillRect(x + 1, y + 3, o.w - 2, o.h - 3);
                ctx.fillStyle = '#bc8a53'; ctx.beginPath(); ctx.ellipse(x + o.w / 2, y + 4, o.w / 2, 4, 0, 0, TAU); ctx.fill();
                ctx.fillStyle = '#414c47'; ctx.fillRect(x, y + o.h * .25, o.w, 5); ctx.fillRect(x, y + o.h * .75, o.w, 5);
                ctx.strokeStyle = '#6c492e'; ctx.lineWidth = 2;
                for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + o.w * i / 4, y + 8); ctx.lineTo(x + o.w * i / 4, -2); ctx.stroke(); }
            } else if (o.appearance === 'floor-fan') {
                const radius = o.w / 2 - 2, centerX = x + o.w / 2, centerY = y + radius;
                ctx.fillStyle = '#576b61'; ctx.fillRect(centerX - 3, centerY, 6, -centerY); ctx.fillRect(x + 4, -5, o.w - 8, 5);
                ctx.fillStyle = '#91a494'; ctx.beginPath(); ctx.arc(centerX, centerY, radius, 0, TAU); ctx.fill();
                ctx.strokeStyle = '#31483e'; ctx.lineWidth = 3; ctx.stroke();
                for (let i = 0; i < 4; i++) {
                    const angle = i * TAU / 4;
                    ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.lineTo(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius); ctx.stroke();
                }
            } else if (o.appearance === 'suitcase') {
                ctx.fillStyle = '#334b48'; ctx.fillRect(x, y + 5, o.w, o.h - 5);
                ctx.strokeStyle = '#d6b480'; ctx.lineWidth = 2; ctx.strokeRect(x + o.w * .35, y, o.w * .3, 7);
                ctx.fillStyle = '#b78a54'; ctx.fillRect(x + 9, y + 5, 4, o.h - 5); ctx.fillRect(x + o.w - 13, y + 5, 4, o.h - 5);
                ctx.fillStyle = '#eccb91'; ctx.fillRect(x + o.w / 2 - 3, y + o.h * .4, 6, 7);
            } else if (o.appearance === 'chair') {
                ctx.fillStyle = '#67452c'; ctx.fillRect(x + 2, y + 3, 5, o.h - 3); ctx.fillRect(x + o.w - 7, y + 3, 5, o.h - 3);
                ctx.fillStyle = '#c7985f'; ctx.fillRect(x, y, o.w, 7); ctx.fillRect(x, y + 18, o.w, 4);
                ctx.fillStyle = '#ba8d55'; ctx.fillRect(x - 2, y + 30, o.w + 4, 7);
                ctx.fillStyle = '#e1bf88'; ctx.fillRect(x, y + 30, o.w, 2);
            } else {
                ctx.fillStyle = '#a57547'; ctx.fillRect(x, y + 2, o.w, o.h - 2);
                ctx.fillStyle = '#d0a46a'; ctx.fillRect(x - 1, y, o.w + 2, 4);
                ctx.fillStyle = '#3b5140'; ctx.fillRect(x + 4, y + 9, o.w - 8, o.h - 16);
                const tile = ctx.createLinearGradient(x,y,x+o.w,y+o.h);
                tile.addColorStop(0,'#397069');
                tile.addColorStop(.48,'#174242');
                tile.addColorStop(1,'#0d2a31');
                ctx.fillStyle = tile;
                ctx.fillRect(x+4,y+6,o.w-8,o.h-13);
                ctx.strokeStyle = '#e2b776';
                ctx.lineWidth = 1.15;
                ctx.strokeRect(x+6,y+8,o.w-12,o.h-17);
                ctx.save();
                ctx.translate(x+o.w*.5,y+o.h*.5);
                const radius = Math.max(1,Math.min(o.w-16,o.h-21)*.38);
                ctx.fillStyle = '#f7cf8b';
                for (let petal=0;petal<8;petal++) {
                    ctx.rotate(Math.PI/4);
                    ctx.beginPath();
                    ctx.ellipse(0,radius*.54,radius*.13,radius*.44,0,0,TAU);
                    ctx.fill();
                }
                ctx.restore();
                ctx.fillStyle = '#725335'; ctx.fillRect(x + 3, y + o.h - 5, o.w - 6, 2);
            }
            ctx.fillStyle = '#ebbe73'; ctx.beginPath(); ctx.moveTo(x + o.w / 2, y - 10);
            ctx.lineTo(x + o.w / 2 - 3, y - 15); ctx.lineTo(x + o.w / 2 + 3, y - 15); ctx.fill();
        }
        ctx.restore();
    }
    drawDust(ctx, { x, ground, scale: s, time, sliding, running }) {
        if (this.reducedMotion || (!sliding && !running)) return;
        const count = this.tier === 'performance' ? 2 : sliding ? 6 : 3; ctx.fillStyle = '#e9cfa7';
        for (let i = 0; i < count; i++) {
            const age = mod(time * (sliding ? 2.2 : 3.3) + i / count, 1); ctx.globalAlpha = (1 - age) * .28; ctx.beginPath();
            ctx.arc(x - (17 + age * 44) * s, ground - (2 + Math.sin(age * Math.PI) * 8) * s, (1 + age * 3) * s, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
    dispose() { this.disposed = true; this.image = null; }
}

function drawGate(ctx, { appearance, w, h }, x, y) {
    ctx.save();
    ctx.translate(x, y);
    const stride = appearance === 'stride', tower = appearance === 'stack';
    const trim = stride ? '#b5ffbd' : tower ? '#ffdd91' : '#ffc3ad';
    const edge = (x, y, width, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, width, height);
    };
    if (stride) {
        for (const dx of [0, w - 5]) {
            edge(dx, 0, 5, h, '#194038');
            edge(dx + 1, 1, 2, h - 1, '#62e4a4');
            edge(dx - 2, h - 4, 9, 4, '#dfc38a');
        }
        edge(-2, -2, w + 4, 19, '#173f36');
        edge(0, 15, w, 2, trim);
        edge(5, 18, w - 10, h - 18, '#60e8a227');
    } else if (tower) {
        const height = h / 3;
        for (let i = 0; i < 3; i++) {
            const top = height * i;
            edge(0, top, w, height, '#472f28');
            edge(2, top + 2, w - 4, height - 4, '#a35b36');
            edge(3, top + 3, w - 6, 3, '#d78a56');
            edge(4, top + height - 8, w - 8, 5, '#713721');
            for (const dx of [6, w - 11]) {
                edge(dx, top + 1, 5, height - 2, '#4e3a32');
                edge(dx + 1, top + 4, 2, 2, trim);
            }
        }
        edge(14, 8, w - 28, 28, '#552e25');
    } else if (appearance === 'awning') {
        edge(0, 0, w, h, '#672f2b');
        for (let i = 0; i < 7; i++) edge(i * w / 7, 2, w / 7, h - 6, i % 2 ? '#f5cb91' : '#bc523f');
        edge(0, h - 4, w, 2, '#ffdda3');
    } else {
        edge(0, 0, w, h, '#422630');
        for (let i = 3; i < h - 29; i += 9) {
            edge(4, i, w - 8, 8, '#973e39');
            edge(4, i, w - 8, 2, '#cf7059');
        }
        edge(3, h - 25, w - 6, 21, '#752c2e');
        edge(0, h - 5, w, 4, trim);
    }
    if (appearance !== 'awning') {
        ctx.lineWidth = 2.7;
        ctx.strokeStyle = trim;
        ctx.lineJoin = 'round';
        ctx.translate(w / 2, stride ? 7 : tower ? 22 : h - 15);
        if (stride) ctx.rotate(Math.PI / 2);
        if (!tower && !stride) ctx.rotate(Math.PI);
        for (const dy of tower || stride ? [-4, 4] : [0]) {
            ctx.beginPath();
            ctx.moveTo(-5, dy + 3);
            ctx.lineTo(0, dy - 3);
            ctx.lineTo(5, dy + 3);
            ctx.stroke();
        }
    }
    ctx.restore();
}
