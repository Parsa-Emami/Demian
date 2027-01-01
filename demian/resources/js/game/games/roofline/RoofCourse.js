export const wall = { left: 509, right: 711, top: 82, bottom: 278, pitch: 16 };
export const ladder = { x: 1460, top: -100, bottom: 60, pitch: 16 };
export const sections = [
    [0, 'لبهٔ ایوان', 'کنار لبه ↑ را نگه دار یا بپر. با ↑ بالا برو و با ↓ رها کن.'],
    [452, 'دیوار آجری', 'با ↑ دیوار را بگیر. با جهت‌ها روی آجرهای روشن حرکت کن.'],
    [777, 'پل معلق', 'تا لبه بدو و بپر. اگر لبه را گرفتی با ↑ بالا برو.'],
    [1350, 'نردبان ساعت', 'پای نردبان ↑ را بگیر. برای سر خوردن ↓ را نگه دار.'],
    [1595, 'پنجرهٔ فانوس', 'از طاقچه بالا برو و به فانوس انتهای بام برس.'],
];

export function surfaces(tick) {
    const travel = 21 * Math.sin(tick * Math.PI / 117);
    return [
        { x: -160, end: 415, y: 400, base: true },
        { x: 260, end: 750, y: 278 },
        { x: wall.left, end: 856, y: wall.top },
        { x: 973, end: 1075, y: 60 },
        { x: 1179 + travel, end: 1255 + travel, y: 48, moving: true },
        { x: 1350, end: 1595, y: ladder.bottom },
        { x: 1410, end: 1790, y: ladder.top },
        { x: 1698, end: 2150, y: -216, window: true },
    ];
}

const checkpoint = [65, 401, 735, 1018, 1215, 1380, 1540, 1790];
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const smooth = t => t * t * (3 - 2 * t);
const toward = (value, target, delta) => value + clamp(target - value, -delta, delta);
const above = (p, x) => x >= p.x && x <= p.end;
export const hangDepth = 80;
const slick = { left: 578, right: 640, top: 155, bottom: 238 };
export const barred = (x,y) => x > slick.left && x < slick.right && y < slick.bottom && y > slick.top;
export const wallRails = {
    left: slick.left + wall.pitch, right: slick.right - wall.pitch,
    top: wall.top + wall.pitch, bottom: slick.bottom - hangDepth - wall.pitch/2,
};

export class RoofCourse {
    constructor() {
        this.tick = 0;
        this.checkpoint = 0;
        this.platforms = surfaces(0);
        this.respawn();
    }

    respawn() {
        const deck = this.checkpoint;
        Object.assign(this, { deck, x: checkpoint[deck], y: this.platforms[deck].y,
            vx: 0, vy: 0, mode: 'ground', facing: 1, phase: 0, landing: 0, impact: 0,
            age: 0, coyote: 5, buffer: 0, release: 0, refused: 0, blend: 0, wallPull: false });
    }

    enter(mode, deck = -1) {
        this.wallPull = mode === 'mantle' && this.mode === 'wall';
        this.mode = mode;
        this.age = 0;
        this.deck = deck;
    }

    land(deck) {
        this.impact = clamp(this.vy / 500, .35, 1);
        this.landing = 14;
        this.y = this.platforms[deck].y;
        this.vy = 0;
        this.coyote = 5;
        if (!this.platforms[deck].moving) this.checkpoint = Math.max(this.checkpoint, deck);
        this.enter('ground', deck);
    }

    grip(deck) {
        const p = this.platforms[deck];
        this.x = clamp(this.x, p.x + 14, p.end - 14);
        this.y = p.y + hangDepth;
        this.vx = this.vy = this.coyote = this.buffer = this.landing = 0;
        this.enter('hang', deck);
    }

    launch(dir, leap) {
        this.vy = leap ? -490 : -458;
        if (leap) this.vx = dir * 245;
        this.buffer = this.coyote = this.landing = 0;
        this.release = 14;
        this.enter('air');
    }

    drop() {
        this.vy = 65;
        this.vx = this.coyote = this.buffer = 0;
        this.release = 20;
        this.enter('air');
    }

    climb(dx, dy, pressed) {
        const onWall = this.mode === 'wall';
        const surface = onWall ? wall : ladder;
        if (pressed) return this.launch(dx, true);
        if (onWall && !dy && !dx) return;
        const speed = dy > 0 ? 3.2 : 1.7;
        const nx = onWall ? clamp(this.x + dx * 1.6, wall.left + 15, wall.right - 15) : ladder.x;
        const ny = clamp(this.y + dy * speed, surface.top + hangDepth, surface.bottom);
        if (onWall && barred(nx, ny)) {
            this.refused = 16;
            return;
        }
        this.phase += Math.hypot(nx-this.x, ny-this.y) / 64;
        this.x = nx;
        this.y = ny;
        if (dy < 0 && ny <= surface.top + hangDepth) this.enter('mantle', onWall ? 2 : 6);
        else if (dy > 0 && ny >= surface.bottom) this.land(onWall ? 1 : 5);
    }

    step({ x = 0, y = 0, jump = false, walk = false } = {}) {
        if (this.mode === 'finish') return;
        const dx = clamp(x, -1, 1), dy = clamp(y, -1, 1);
        const previous = this.platforms;
        this.platforms = surfaces(++this.tick);
        const deck = this.deck;
        const p = this.platforms[deck];
        if (p?.moving) this.x += p.x - previous[deck].x;
        this.age++;
        this.release = Math.max(0, this.release - 1);
        this.refused = Math.max(0, this.refused - 1);
        this.landing = Math.max(0, this.landing - 1);
        this.buffer = jump ? 7 : Math.max(0, this.buffer - 1);
        if (this.mode === 'mantle') {
            this.y = p.y + hangDepth * (1 - smooth(this.age / 32));
            if (this.age >= 32) this.land(deck);
            return;
        }
        if (this.mode === 'hang') {
            if (dy > .4) return this.drop();
            if (jump && dx) return this.launch(dx, true);
            if (jump || (dy < -.3 && this.age >= 6)) return this.enter('mantle', deck);
            const next = clamp(this.x + dx * 1.35, p.x + 14, p.end - 14);
            this.phase += (next - this.x) / 48;
            this.x = next;
            return;
        }
        if (this.mode === 'wall' || this.mode === 'ladder') return this.climb(dx, dy, jump);
        const ground = this.mode === 'ground';
        if (ground && dy > .4 && deck === 6 && Math.abs(this.x - ladder.x) < 23) {
            this.x = ladder.x;
            this.enter('descend', 6);
            this.vx = 0;
            return;
        }
        if (this.mode === 'descend') {
            this.y = p.y + hangDepth * smooth(this.age / 32);
            if (this.age >= 32) this.enter('ladder');
            return;
        }
        if (this.mode === 'coil') {
            if (this.age >= 3) this.launch(dx, false);
        } else if (this.buffer && (ground || this.coyote)) {
            if (ground) this.enter('coil', deck);
            else this.launch(dx, false);
        }
        if (dy < -.25 && !this.release && (ground || this.mode === 'air')) {
            if (Math.abs(this.x - ladder.x) < 25 && this.y >= ladder.top + 6 && this.y <= ladder.bottom) {
                this.x = ladder.x;
                this.y = Math.max(this.y, ladder.top + hangDepth);
                this.vx = this.vy = this.coyote = this.buffer = 0;
                return this.enter('ladder');
            }
            if (this.x >= wall.left && this.x <= wall.right && this.y <= wall.bottom && this.y >= wall.top + hangDepth && !barred(this.x, this.y)) {
                this.x = clamp(this.x, wall.left+15, wall.right-15);
                this.vx = this.vy = this.coyote = this.buffer = 0;
                return this.enter('wall');
            }
            if (ground) {
                const next = this.platforms.findIndex(s => above(s, this.x) && this.y - s.y > 80 && this.y - s.y < 130);
                if (next >= 0) {
                    this.vx = 0;
                    this.vy = -350;
                    this.enter('air');
                }
            }
        }
        const planted = this.mode !== 'air';
        this.vx = toward(this.vx, dx * (walk ? 100 : 231), planted ? 24 : 12);
        if (Math.abs(this.vx) > 1) this.facing = Math.sign(this.vx);
        const oldX = this.x;
        this.x = clamp(this.x + this.vx / 60, 18, 2100);
        if (planted) {
            this.phase += Math.abs(this.x - oldX) / 86;
            this.blend = toward(this.blend, Math.min(1,Math.abs(this.vx) / 115), .16);
            if (this.mode === 'ground' && !above(p, this.x)) {
                this.enter('air');
                this.coyote = 5;
            }
            if (this.x >= 2010 && deck === 7) this.enter('finish', 7);
            return;
        }
        const oldY = this.y;
        this.coyote = Math.max(0, this.coyote-1);
        this.vy += (this.vy < 0 ? 1240 : 1580) / 60;
        this.y += this.vy / 60;
        if (this.vy > 0) {
            for (let i=this.platforms.length-1; i>=0; i--) {
                const s = this.platforms[i];
                if (above(s, this.x) && oldY <= s.y && this.y >= s.y) return this.land(i);
                if (s.base || this.release || dy > .4) continue;
                const reach = this.y - s.y;
                if (this.x < s.x - 4 || this.x > s.end + 4 || reach < 24 || oldY - s.y > hangDepth) continue;
                if (this.vx > 0 && this.x > s.end - 15 && dy >= 0) continue;
                if (this.vx < 0 && this.x < s.x + 15 && dy >= 0) continue;
                if (oldY - s.y <= hangDepth && reach >= hangDepth - 9) return this.grip(i);
            }
        }
        if (this.y > this.platforms[this.checkpoint].y + 310) this.respawn();
    }
}
