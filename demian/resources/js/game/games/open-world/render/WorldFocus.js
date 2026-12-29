import { drawKeepsake } from './Wayfinder.js';
import { frameStation, contactFan } from '../../ActionAccent.js';

const maxEvents = 4;
const valid = point => Number.isFinite(point?.x) && Number.isFinite(point?.z);

export default class WorldFocus {
    constructor() {
        this.events = [];
        this.reset();
    }

    reset() {
        this.dx = this.dz = 0;
        this.previousX = this.previousZ = null;
        this.events.length = 0;
    }

    notify(item, time) {
        if (!valid(item?.position)) return;
        if (this.events.length === maxEvents) this.events.shift();
        this.events.push({ position: item.position, kind: item.kind, time });
    }

    frame(player, target, dt, enabled) {
        if (!enabled || dt > .15 || (this.previousX !== null && Math.hypot(player.x - this.previousX, player.z - this.previousZ) > 4)) {
            this.reset();
            return player;
        }
        this.previousX = player.x;
        this.previousZ = player.z;
        const at = target?.position;
        const dx = valid(at) ? at.x - player.x : 0;
        const dz = valid(at) ? at.z - player.z : 0;
        const range = Math.hypot(dx, dz);
        const weight = range < .25 || range > 4 ? 0 : Math.min(.25, .48 / range);
        const ease = dt > 0 ? 1 - Math.exp(-dt * (weight ? 7 : 12)) : 0;
        this.dx += (dx * weight - this.dx) * ease;
        this.dz += (dz * weight - this.dz) * ease;
        if (Math.abs(this.dx) + Math.abs(this.dz) < .001) return player;
        return { x: player.x + this.dx, z: player.z + this.dz };
    }

    draw(ctx, camera, target, player, time, animated) {
        const unit = camera.pixelsPerUnit;
        if (valid(target?.position)) {
            const save = target.metadata?.kind === 'save-point';
            const p = camera.worldToScreen(target.position);
            frameStation(ctx, p.x, p.y, (save ? 1.32 : .96) * unit, save ? '#b7f9df' : '#ffe4a8', time, !animated);
        }
        for (let i = this.events.length - 1; i >= 0; i--) {
            const event = this.events[i];
            const age = (time - event.time) / .55;
            if (!animated || age >= 1 || age < 0) {
                this.events.splice(i, 1);
                continue;
            }
            const p = camera.worldToScreen(event.position);
            const fade = 1 - age;
            ctx.save();
            ctx.globalAlpha *= Math.min(1, fade * 2.5);
            if (event.kind === 'save-point') {
                frameStation(ctx, p.x, p.y, unit * (1.32 + 1.8 * (1 - fade * fade)), '#ffedb5', 0, true);
            } else {
                const end = camera.worldToScreen(player);
                const t = age * age * (3 - 2 * age);
                const size = Math.max(7, Math.min(22, unit * .39));
                const x = p.x + (end.x + unit * .72 - p.x) * t;
                const y = p.y + (end.y - unit * .97 - p.y) * t - unit * 3.6 * age * fade;
                drawKeepsake(ctx, x, y, size * (1 - .68 * t), event.kind, 0);
                contactFan(ctx, p.x, p.y, unit * .94, age, '#ffdc9c');
            }
            ctx.restore();
        }
    }
}
