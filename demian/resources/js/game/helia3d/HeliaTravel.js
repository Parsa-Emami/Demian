import { castShadow } from './ModelShadow.js';

const speeds = { walk: .36, run: .68, sprint: 1, dash: 1, dodge: .82, skid: .32, tiptoe: .22 };
const onGround = new Set(['slide','crawl','crawl-idle']);
const active = new WeakMap();
const twopi = Math.PI * 2;

export function floatingHeight(actor) {
    return active.get(actor)?.height ?? 0;
}

export function wantsFlight(mode, quality, saving) {
    return mode === 'float' || (mode === 'auto' && quality !== 'performance' && !saving);
}

export class FlightPose {
    constructor() {
        this.reset();
    }

    reset() {
        this.grounded = false;
        this.stride = 0;
        this.yaw = null;
        this.travel = this.bank = this.lift = this.phase = this.time = 0;
        this.crouch = this.flourish = this.wave = this.jump = 0;
        this.redraw = 0;
        this.over = 0;
        this.slow = false;
    }

    advance(actor, heading, delta, reduced, fps = 60) {
        const dt = Math.max(0, Math.min(.1, delta || 0));
        const first = this.yaw == null;
        const state = actor.state;
        const direct = reduced || first;
        const k = direct ? 1 : -Math.expm1(-10 * dt);
        const turn = heading - (this.yaw ?? heading);
        const gap = Math.atan2(Math.sin(turn), Math.cos(turn));
        this.yaw = direct ? heading : this.yaw + gap * -Math.expm1(-17 * dt);
        this.travel += ((speeds[state] ?? 0) - this.travel) * k;
        this.bank += ((reduced ? 0 : Math.max(-1, Math.min(1, -gap))) - this.bank) * k;
        this.crouch += (Number(onGround.has(state)) - this.crouch) * k;
        this.flourish += (Number(state === 'celebrate' || state === 'win') - this.flourish) * k;
        this.wave += (Number(state === 'wave' || state === 'salute') - this.wave) * k;
        this.jump += (Number(state === 'takeoff' || state === 'jump' || state === 'fall') - this.jump) * k;
        this.lift += (1 - this.lift) * (reduced ? 1 : -Math.expm1(-7 * dt));
        if (reduced) this.stride = 0;
        if (this.grounded && !reduced && this.travel > .01) {
            const phase = actor.animator?.locomotionPhase;
            if (Number.isFinite(phase) && ['walk','run','sprint','tiptoe'].includes(state)) {
                this.stride = (phase % 1) * twopi;
            } else {
                this.stride = (this.stride + dt * (4.4 + this.travel * 8.2)) % twopi;
            }
        }
        this.time += dt;
        if (!reduced) this.phase = (this.phase + dt * (2.12 + .48 * this.travel)) % twopi;
        const budget = fps === 30 ? .03334 : .01667;
        this.over = Math.min(60, Math.max(0, this.over + (dt > budget * 1.45 ? 3 : -1)));
        if (this.over >= 45) this.slow = true;
        if (!this.over) this.slow = false;
        const turning = Math.abs(gap) > .015 || Math.abs(this.bank) > .1;
        const rate = this.slow ? 20 : turning || (this.grounded && this.travel > .15) ? fps : Math.min(fps, 30);
        const stateChanged = this.lastState !== state || this.reduced !== reduced;
        this.lastState = state;
        this.reduced = reduced;
        const update = first || stateChanged || (reduced ? Math.abs(gap) > .0001 : this.time + .0001 >= this.redraw);
        if (update) this.redraw = this.time + 1 / rate;
        return update;
    }

    altitude(height, reduced) {
        if (this.grounded) return 0;
        const breath = reduced ? 0 : .016 * Math.sin(this.phase);
        return height * (this.lift * (.114 + .033 * this.travel + breath) - .24 * this.crouch);
    }
}

export class HeliaTravel {
    constructor(context) {
        this.context = context;
        this.pose = new FlightPose();
        this.serial = 0;
        this.mode = '';
        this.auto = false;
        this.status = 'idle';
    }

    load(sheet, auto, detail) {
        const serial = ++this.serial;
        this.status = 'loading';
        const start = async () => {
            if (serial !== this.serial) return;
            try {
                const { HeliaSurface, headingAngle } = await this.context.services.loadHeliaSurface();
                if (serial !== this.serial) return;
                const canvas = document.createElement('canvas');
                canvas.width = detail ? 400 : 216;
                canvas.height = detail ? 480 : 260;
                this.surface = new HeliaSurface(canvas, sheet, { auto, detail });
                this.directions = headingAngle;
                this.status = 'ready';
            } catch {
                this.status = 'fallback';
            }
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 900 });
        else setTimeout(start, 0);
    }

    attach(actor, sprite, dt, reduced, world = null, light = null) {
        const { metrics } = sprite;
        const settings = this.context?.settings?.snapshot?.();
        const mode = world === 'classic' && settings?.worldCharacters === 'classic' ? 'classic'
            : settings?.heliaTravel;
        const auto = mode === 'auto' && world !== 'on';
        const sheet = actor?.atlas?.contours?.turnaround;
        const eligible = actor?.atlas?.meta?.slug === 'helia' && actor.atlas.meta.variant !== 'runner'
            && (world === 'on' && mode === 'auto' || wantsFlight(mode, settings?.quality, globalThis.navigator?.connection?.saveData));
        if (!eligible || !metrics || !sheet?.naturalWidth) {
            if (this.actor) this.dispose();
            return;
        }
        const tier = this.context.services?.performanceProfile?.tier;
        const detail = settings.quality === 'high' && tier !== 'performance';
        if (actor !== this.actor || mode !== this.mode || this.detail !== detail || auto !== this.auto) {
            this.dispose();
            this.actor = actor;
            this.auto = auto;
            this.mode = mode;
            this.detail = detail;
            this.load(sheet, auto, detail);
        }
        if (this.status !== 'ready') return;
        const { pose, surface } = this;
        pose.grounded = mode !== 'float';
        const move = actor.moveDirection ?? actor.lastMoveDirection;
        const resting = ['idle', 'blink', 'ready', 'celebrate', 'wave', 'salute', 'win'].includes(actor.state)
            && (actor.direction === 'e' || actor.direction === 'w');
        const yaw = resting ? (actor.direction === 'e' ? .78 : -.78)
            : speeds[actor.state] && Math.hypot(move?.x, move?.z) > .1
            ? Math.atan2(move.x, move.z) : this.directions[actor.direction] ?? 0;
        const update = pose.advance(actor, yaw, dt, reduced, settings.frameRate === '30' ? 30 : 60);
        if (surface.gl.isContextLost() || update && !surface.render(pose.yaw, .048, pose.phase, pose.travel, pose.bank,
            pose.lift * (1 - pose.crouch), reduced ? 0 : 1, pose, 1, light)) {
            this.dispose();
            this.status = 'fallback';
            this.actor = actor;
            this.auto = auto;
            this.mode = mode;
            this.detail = detail;
            return;
        }
        if (update) this.light = light;
        this.height = pose.altitude(metrics.bodyHeight, reduced);
        active.set(actor, this);
        metrics.anchorY -= this.height;
        metrics.labelY -= this.height;
        metrics.jumpHeight += Math.max(0, this.height) / (metrics.bodyHeight / 3.75);
        sprite.flight = this;
    }

    paint(ctx, metrics) {
        const canvas = this.surface.canvas;
        const height = metrics.bodyHeight * 448 / 388;
        const width = height * canvas.width / canvas.height;
        ctx.drawImage(canvas, metrics.anchorX - width * .5, metrics.anchorY - height * 422 / 448, width, height);
    }

    ground(ctx, metrics, reduced) {
        const { screen, bodyHeight: h } = metrics;
        const r = h * .29;
        const f = this.pose;
        if (this.detail && !f.slow) castShadow(ctx,this.surface.canvas,this.surface.frames,metrics,this.light);
        ctx.save();
        ctx.translate(screen.x, screen.y);
        ctx.scale(1, .32);
        const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        wash.addColorStop(0, 'rgba(24,12,30,.57)');
        wash.addColorStop(.63, 'rgba(26,12,33,.3)');
        wash.addColorStop(1, 'rgba(26,12,33,0)');
        ctx.globalAlpha *= 1 / (1 + metrics.jumpHeight * .42);
        ctx.fillStyle = wash;
        ctx.fillRect(-r, -r, 2 * r, 2 * r);
        ctx.restore();
        if (f.grounded || reduced || f.crouch > .1 || f.slow) return;
        ctx.save();
        ctx.translate(screen.x, screen.y);
        ctx.fillStyle = '#ffdc9b';
        for (let i = 0; i < 7; i++) {
            const t = (f.time * .69 + i / 7) % 1;
            const a = i * 2.4 + t;
            const x = h * (.22 * Math.sin(a) - Math.sin(f.yaw) * f.travel * (1 - t) * .32);
            const y = h * (.047 * Math.cos(a) - t * .3);
            const size = Math.max(1.05, h * .012);
            ctx.globalAlpha = .84 * Math.sin(Math.PI * t);
            ctx.fillRect(x - size / 2, y - size, size, size * 2);
            ctx.fillRect(x - size, y - size / 2, size * 2, size);
        }
        ctx.restore();
    }

    dispose() {
        this.serial++;
        if (this.actor) active.delete(this.actor);
        this.surface?.dispose();
        this.surface = this.actor = null;
        this.pose.reset();
        this.status = 'idle';
    }
}
