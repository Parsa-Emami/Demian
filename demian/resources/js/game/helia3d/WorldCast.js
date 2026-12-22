import { castShadow } from './ModelShadow.js';
import { FlightPose } from './HeliaTravel.js';

export function worldMode(settings, saving) {
    if (settings?.worldCharacters === 'on') return 'on';
    return settings?.worldCharacters === 'auto' && !saving && settings.quality !== 'performance' ? 'auto' : 'classic';
}

export class GroundPose extends FlightPose {
    reset() {
        super.reset();
        this.grounded = true;
        this.stride = 0;
    }

    step(actor, directions, dt, reduced, fps) {
        const move = actor.moveDirection ?? actor.lastMoveDirection;
        const yaw = Math.hypot(move?.x, move?.z) > .1 && ['run','walk','sprint','dash','dodge','tiptoe'].includes(actor.state)
            ? Math.atan2(move.x,move.z) : directions[actor.direction] ?? 0;
        const update = this.advance(actor,yaw,dt,reduced,fps);
        if (reduced) this.stride = 0;
        else if (this.travel > .01) {
            this.stride = (this.stride + Math.min(.075,Math.max(0,dt))*(4.4+10.4*this.travel)) % (Math.PI*2);
        }
        return update;
    }
}

class Projection {
    constructor(slug, player) {
        this.slug = slug;
        this.player = player;
        this.pose = new GroundPose();
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.frames = 0;
        this.next = 0;
    }

    draw(surface, model, reduced, light) {
        this.light = light;
        const pose = this.pose;
        surface.select(model);
        const scale = this.player ? 1 : .5;
        if (!surface.render(pose.yaw,.052,pose.phase,pose.travel,pose.bank,0,reduced?0:1,pose,scale,light)) return false;
        const w = Math.floor(surface.canvas.width*scale), h = Math.floor(surface.canvas.height*scale);
        if (this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.ctx.globalCompositeOperation = 'copy';
        this.ctx.drawImage(surface.canvas,0,surface.canvas.height-h,w,h,0,0,w,h);
        this.frames++;
        return true;
    }

    paint(ctx,metrics) {
        const height = metrics.bodyHeight*448/388, width = height*this.canvas.width/this.canvas.height;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.canvas,metrics.anchorX-width*.5,metrics.anchorY-height*422/448,width,height);
    }

    ground(ctx,metrics) {
        const { screen, bodyHeight:h, jumpHeight } = metrics;
        if (!this.pose.slow && (this.player || this.canvas.height>=190)) castShadow(ctx,this.canvas,this.frames,metrics,this.light);
        ctx.save();
        ctx.translate(screen.x,screen.y);
        ctx.globalAlpha *= .56/(1+Math.max(0,jumpHeight)*.56);
        ctx.scale(h*.32,h*.074);
        const shade = ctx.createRadialGradient(0,0,.05,0,0,1);
        shade.addColorStop(0,'#1c1022');
        shade.addColorStop(.52,'rgba(28,16,34,.68)');
        shade.addColorStop(1,'rgba(28,16,34,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
    }
}

export class WorldCast {
    constructor(context) {
        this.context = context;
        this.serial = 0;
        this.time = 0;
        this.models = new Map();
        this.projections = new Map();
        this.pending = new Map();
        this.status = 'idle';
    }

    begin(dt) {
        const settings = this.context?.settings?.snapshot?.();
        const mode = worldMode(settings,globalThis.navigator?.connection?.saveData);
        const detail = settings?.quality === 'high' && this.context.services?.performanceProfile?.tier !== 'performance';
        if (mode !== this.mode || this.detail !== detail) {
            this.dispose();
            this.mode = mode;
            this.detail = detail;
        }
        this.time += Math.max(0,Math.min(.1,dt||0));
        this.fps = settings?.frameRate === '30' ? 30 : 60;
        this.budget = dt > .035 ? 1 : 2;
        if (this.status === 'ready' && this.surface.gl.isContextLost()) this.fallback();
        for (const [actor,entry] of this.projections) {
            if (this.time-entry.seen>2) this.projections.delete(actor);
        }
        for (const [key,model] of this.models) {
            if (this.time-model.seen>4) {
                this.surface.release(model);
                this.models.delete(key);
            }
        }
    }

    async load() {
        const id = this.serial;
        this.status = 'loading';
        try {
            const api = await this.context.services.loadHeliaSurface();
            if (id !== this.serial) return;
            const canvas = document.createElement('canvas');
            canvas.width = this.detail ? 320 : 192;
            canvas.height = this.detail ? 384 : 232;
            this.api = api;
            this.surface = new api.HeliaSurface(canvas,null,{ auto:this.mode==='auto', detail:this.detail });
            const sheet = await api.loadWorldFaces();
            if (id !== this.serial) return;
            this.sheet = sheet;
            this.status = 'ready';
        } catch {
            if (id === this.serial) this.fallback();
        }
    }

    prepare() {
        if (this.scheduled || !this.pending.size) return;
        const id = this.serial;
        this.scheduled = true;
        const build = () => {
            if (id !== this.serial) return;
            this.scheduled = false;
            const first = Array.from(this.pending).find(([,v])=>v.player) ?? this.pending.entries().next().value;
            if (!first) return;
            const [key,request] = first;
            this.pending.delete(key);
            if (this.time-request.seen>.5) return;
            try {
                const model = this.surface.createModel(request.sheet, request.profile, request.player && this.detail);
                model.seen = this.time;
                this.models.set(key,model);
            } catch {
                this.fallback();
            }
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(build,{ timeout:180 });
        else setTimeout(build,0);
    }

    attach(actor,sprite,player,dt,reduced,light = null) {
        const slug = actor?.atlas?.meta?.slug ?? actor?.character?.slug;
        if (!slug || !sprite.metrics || this.mode==='classic' || this.status==='fallback'
            || actor.atlas?.meta?.variant==='runner' || (player && slug==='helia')) return;
        if (this.status==='idle') {
            if (!this.context.app?.firstPlayableFrame?.pending) this.load();
            return;
        }
        if (this.status!=='ready') return;
        const profile = Object.hasOwn(this.api.designs,slug) ? this.api.designs[slug] : null;
        const sheet = profile ? this.sheet : slug==='helia' ? actor.atlas?.contours?.turnaround : null;
        if (!sheet?.naturalWidth) return;
        const key = slug+(this.detail && player?':high':':low');
        const model = this.models.get(key);
        if (!model) {
            this.pending.set(key,{ profile,sheet,seen:this.time,player });
            this.prepare();
            return;
        }
        model.seen = this.time;
        let entry = this.projections.get(actor);
        if (!entry || entry.slug!==slug || entry.player!==player) {
            entry = new Projection(slug,player);
            this.projections.set(actor,entry);
        }
        entry.seen = this.time;
        const pose = entry.pose;
        const changed = pose.lastState!==actor.state || pose.reduced!==reduced;
        const update = pose.step(actor,this.api.headingAngle,dt,reduced,this.fps);
        if (changed || (update && (player || reduced || this.time>=entry.next))) entry.dirty = true;
        if (entry.dirty && (player || this.budget>0)) {
            if (!player) this.budget--;
            if (!entry.draw(this.surface,model,reduced,light)) return this.fallback();
            entry.next = this.time + (pose.travel>.04 ? .046 : .19);
            entry.dirty = false;
        }
        if (entry.frames) sprite.projection = entry;
    }

    fallback() {
        this.dispose();
        this.status = 'fallback';
    }

    dispose() {
        this.serial++;
        this.pending.clear();
        this.scheduled = false;
        this.projections.clear();
        this.models.clear();
        this.surface?.dispose();
        this.sheet = this.surface = this.api = null;
        this.status = 'idle';
    }
}
