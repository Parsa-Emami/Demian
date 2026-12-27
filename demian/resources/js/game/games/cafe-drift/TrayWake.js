import { DRIFT } from './CafeDriftModel.js';
import { lightTier } from '../../rendering2d/CityLight.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';

const HISTORY = 24;
const TAU = Math.PI * 2;

export default class TrayWake {
    constructor() {
        this.x = new Int16Array(HISTORY);
        this.velocity = new Int16Array(HISTORY);
        this.count = 0;
        this.tick = 0;
    }

    record(model) {
        const { tick } = model;
        if (tick !== this.tick + 1) this.count = 0;
        this.tick = tick;
        this.count = Math.min(HISTORY, this.count + 1);
        this.x[tick % HISTORY] = model.x;
        this.velocity[tick % HISTORY] = model.velocity;
    }

    paint(ctx, view, time, hit) {
        if (!time || !rallyOn('particles') || !this.count) return;
        const light = lightTier(view.surface.quality?.quality);
        const scale = view.halfRoad / (view.portrait ? 92 : 125);
        const first = Math.max(Math.floor(time) - HISTORY + 1,this.tick - this.count + 1);
        const last = Math.min(this.tick,Math.floor(time));
        if (last < first) return;
        ctx.save();
        ctx.translate(0, view.playerY);
        ctx.scale(scale, scale);
        for (let tick = first; tick <= last; tick++) {
            if (light && tick % 3) continue;
            const index = tick % HISTORY;
            const speed = this.velocity[index] / DRIFT.maxSpeed;
            const impact = hit?.kind === 'hit' && tick >= hit.tick && tick < hit.tick + 6;
            if (!impact && Math.abs(speed) < .24 && tick % 5) continue;
            const side = tick % 2 ? 1 : -1;
            const age = (time - tick) / HISTORY;
            const start = view.project(this.x[index],1).x / scale;
            const count = impact ? 4 : Math.abs(speed) > .67 && !light ? 2 : 1;
            for (let i=0;i<count;i++) {
                const seed = tick * 37 + i * 31;
                const spread = 1 - Math.exp(-2.2 * age);
                const toss = (impact ? 68 : 31) + 10 * Math.cos(seed);
                const x = start + side * (11 + (13 + 6 * Math.sin(seed)) * spread) - speed * 7 * spread;
                const y = 3 + age * (toss * 1.65 * age - toss + 22);
                const size = (.47 + .2 * (seed % 4)) * (impact ? 1.53 : 1);
                const fleck = i === 1;
                ctx.globalAlpha = (1 - age) * (fleck ? .26 : .86);
                ctx.fillStyle = impact ? '#ffb562' : tick % 3 ? '#ffecb3' : '#9fe2df';
                ctx.beginPath();
                ctx.ellipse(x,y,size * (fleck ? 2.8 : 1),size * (fleck ? 1.27 : .7),side * .45,0,TAU);
                ctx.fill();
            }
        }
        ctx.restore();
    }
}
