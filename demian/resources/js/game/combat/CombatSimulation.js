import seededRandom from '../shared/random/seededRandom.js';
import {
    ARENA, COMBAT_MOVES, COMBAT_TICK_RATE, DIFFICULTIES, INPUT, isCombatInput,
    MAX_COMBAT_TICKS, MAX_ENERGY, MAX_POSTURE, MAX_STAMINA, PLAYER,
} from './CombatRules.js';
import { boundX, faceToward, intersectsStrike, separateFighters } from './CombatGeometry.js';
import { CLOCKWORK_GUARDIAN, stepGuardian } from './ClockworkGuardian.js';

const COMBO = Object.freeze({ light: 'follow-up', 'follow-up': 'finisher' });
const HIT_CHAIN_TICKS = 55;

export function combatDifficulty(value) {
    return Object.hasOwn(DIFFICULTIES, value) ? value : 'standard';
}

export default class CombatSimulation {
    constructor({ seed, difficulty }) {
        if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid combat seed');
        this.seed = seed;
        this.difficultyId = combatDifficulty(difficulty);
        this.difficulty = DIFFICULTIES[this.difficultyId];
        this.random = seededRandom(seed);
        this.tick = 0;
        this.status = 'playing';
        this.player = {
            x: ARENA.startX, y: 0, vy: 0, facing: 1, speed: 0, hp: PLAYER.hp,
            halfWidth: PLAYER.halfWidth, bodyHeight: PLAYER.bodyHeight,
            stamina: MAX_STAMINA, posture: 0, energy: 0, regenerateAt: 0,
            attack: null, buffer: null, hurtUntil: 0, landingUntil: 0,
            dodgeUntil: 0, invulnerableUntil: 0, dodgeDirection: 1,
            parryAt: -100, parryReadyAt: 0, counterUntil: 0, guard: false,
        };
        this.boss = {
            x: ARENA.bossX, y: 0, facing: -1, hp: this.difficulty.bossHealth,
            halfWidth: CLOCKWORK_GUARDIAN.halfWidth, bodyHeight: CLOCKWORK_GUARDIAN.bodyHeight,
            phase: 1, posture: 0, staggerUntil: 0, phaseUntil: 0, readyAt: 45,
            lastPattern: null, cooldowns: Object.create(null), attack: null,
        };
        this.stats = { hits: 0, damageTaken: 0, parries: 0, perfectParries: 0, dodges: 0, combo: 0, maxCombo: 0 };
        this.previous = { playerX: this.player.x, playerY: 0, bossX: this.boss.x };
        this.projectile = null;
        this.lastHitAt = -HIT_CHAIN_TICKS;
        this.events = [];
    }

    emit(type, x, details = {}) {
        this.events.push({ type, x, tick: this.tick, ...details });
    }

    step(mask) {
        if (!isCombatInput(mask)) throw new RangeError('Invalid combat input');
        this.events.length = 0;
        if (this.status !== 'playing') return this.events;
        const { player, boss } = this;

        this.tick += 1;
        this.previous.playerX = player.x;
        this.previous.playerY = player.y;
        this.previous.bossX = boss.x;
        const side = Math.sign(player.x - boss.x);
        this.stepPlayer(mask);
        const pattern = stepGuardian(boss, player, this.tick, this.difficulty, this.random);
        if (pattern) this.emit('telegraph', boss.x, { pattern: pattern.id });
        separateFighters(player, boss, side);
        player.speed = Math.abs(player.x - this.previous.playerX);

        this.resolvePlayerStrike();
        if (boss.hp === 0) this.finish('win');
        else {
            this.stepPhase();
            this.resolveBossStrike();
            this.stepProjectile();
            if (player.hp === 0) this.finish('loss');
            else if (this.tick >= MAX_COMBAT_TICKS) this.finish('timeout');
        }
        return this.events;
    }

    spend(cost) {
        if (this.player.stamina < cost) return false;
        this.player.stamina -= cost;
        this.player.regenerateAt = this.tick + 27;
        return true;
    }

    stepPlayer(mask) {
        const { player: p, boss, tick } = this;
        const horizontal = Number(Boolean(mask & INPUT.right)) - Number(Boolean(mask & INPUT.left));
        if (p.attack && tick - p.attack.startedAt >= p.attack.move.windup + p.attack.move.active + p.attack.move.recovery) {
            p.attack = null;
        }
        const buffered = mask & INPUT.special ? 'special' : mask & INPUT.heavy ? 'heavy' : mask & INPUT.light ? 'light'
            : mask & INPUT.dodge ? 'dodge' : mask & INPUT.jump ? 'jump' : null;
        if (buffered) p.buffer = { action: buffered, expiresAt: tick + PLAYER.bufferTicks };
        if (p.buffer?.expiresAt < tick) p.buffer = null;
        if (tick - this.lastHitAt > HIT_CHAIN_TICKS) this.stats.combo = 0;
        const able = tick >= p.hurtUntil && tick >= p.dodgeUntil && tick >= p.landingUntil;
        if (able && !p.attack) p.facing = horizontal || faceToward(p.x, boss.x, p.facing);
        p.guard = Boolean(mask & (INPUT.guard | INPUT.parry)) && able && !p.attack && p.y === 0;
        if ((mask & INPUT.parry) && p.guard && tick >= p.parryReadyAt) {
            p.parryAt = tick;
            p.parryReadyAt = tick + 25;
        }
        if (able && p.buffer && !p.guard) this.consumeBufferedAction(horizontal);

        if (p.y > 0 || p.vy > 0) {
            p.y = Math.max(0, p.y + p.vy);
            p.vy -= PLAYER.gravity;
            if (p.y === 0) {
                p.vy = 0;
                p.landingUntil = tick + PLAYER.landTicks;
                this.emit('land', p.x);
            }
        }

        let movement = 0;
        if (tick < p.dodgeUntil) movement = p.dodgeDirection * PLAYER.dodgeSpeed;
        else if (p.attack && tick - p.attack.startedAt < p.attack.move.windup) {
            movement = p.attack.direction * p.attack.move.move;
        } else if (able && !p.attack && !p.guard) {
            movement = horizontal * (p.y > 0 ? PLAYER.airSpeed : PLAYER.speed);
        }
        p.x = boundX(p.x + movement, p.halfWidth);
        if (tick >= p.regenerateAt && !p.attack && !p.guard && tick >= p.dodgeUntil) {
            p.stamina = Math.min(MAX_STAMINA, p.stamina + 1);
            if (tick % 2 === 0) p.posture = Math.max(0, p.posture - 1);
        }
        if (!boss.attack && tick % 8 === 0 && tick >= boss.staggerUntil) boss.posture = Math.max(0, boss.posture - 1);
    }

    consumeBufferedAction(horizontal) {
        const { player: p, tick } = this;
        const { action } = p.buffer;
        if (p.attack) {
            const next = COMBO[p.attack.move.id];
            if (action === 'light' && next && tick - p.attack.startedAt >= p.attack.move.cancel) {
                this.beginAttack(COMBAT_MOVES[next]);
            }
            return;
        }
        if (action === 'dodge' || action === 'jump') {
            if (p.y > 0 || p.vy > 0) return;
            if (action === 'dodge') {
                if (!this.spend(PLAYER.dodgeCost)) return;
                p.dodgeDirection = horizontal || -p.facing;
                p.dodgeUntil = tick + PLAYER.dodgeTicks;
                p.invulnerableUntil = tick + PLAYER.dodgeInvulnerable;
                this.emit('dodge', p.x);
            } else {
                p.vy = PLAYER.jumpSpeed;
                this.emit('jump', p.x);
            }
            p.buffer = null;
            return;
        }
        if (p.y > 0 && action !== 'light') return;
        const move = action === 'light'
            ? p.y > 0 ? 'air' : (p.counterUntil > 0 && tick <= p.counterUntil) ? 'counter' : 'light'
            : action;
        this.beginAttack(COMBAT_MOVES[move]);
    }

    beginAttack(move) {
        const { player: p, tick } = this;
        const energy = move.energy ?? 0;
        if (p.energy < energy || !this.spend(move.stamina)) return;
        p.energy -= energy;
        if (move.id === 'counter') p.counterUntil = 0;
        p.attack = { move, startedAt: tick, direction: p.facing, resolved: false };
        p.buffer = null;
        this.emit('swing', p.x, { move: move.id });
    }

    resolvePlayerStrike() {
        const { player: p, boss, tick } = this;
        if (!p.attack || p.attack.resolved) return;
        const { move, direction, startedAt } = p.attack;
        const age = tick - startedAt;
        if (age < move.windup || age >= move.windup + move.active) return;
        const low = move.id === 'air' ? Math.max(0, p.y - 62) : p.y + 7;
        if (age === move.windup) this.emit('slash', p.x, { direction, y: low + move.height / 2, reach: move.reach });
        if (tick < boss.phaseUntil || !intersectsStrike(p.x, direction, move.reach, low, low + move.height, boss)) return;

        p.attack.resolved = true;
        const vulnerable = tick < boss.staggerUntil;
        const damage = Math.min(boss.hp, move.damage + (vulnerable ? Math.floor(move.damage / 3) : 0));
        boss.hp -= damage;
        p.energy = Math.min(MAX_ENERGY, p.energy + (move.id === 'special' ? 0 : 11));
        this.stats.hits++;
        this.lastHitAt = tick;
        this.stats.combo++;
        this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
        this.emit('boss-hit', boss.x, { damage });
        if (!vulnerable) this.damageBossPosture(move.posture);
    }

    damageBossPosture(amount) {
        const { boss, tick } = this;
        boss.posture = Math.min(MAX_POSTURE, boss.posture + amount);
        if (boss.posture < MAX_POSTURE) return;
        boss.posture = 0;
        this.endBossAttack();
        boss.staggerUntil = tick + 83;
        this.emit('stagger', boss.x);
    }

    endBossAttack() {
        const { boss } = this;
        if (!boss.attack) return;
        const { pattern, startedAt } = boss.attack;
        boss.lastPattern = pattern.id;
        boss.cooldowns[pattern.id] = startedAt + pattern.cooldown;
        boss.attack = null;
    }

    stepPhase() {
        const { boss, tick } = this;
        const threshold = CLOCKWORK_GUARDIAN.thresholds[boss.phase - 1];
        if (!threshold || boss.hp * 100 > threshold * this.difficulty.bossHealth) return;
        this.endBossAttack();
        this.projectile = null;
        boss.phase++;
        boss.posture = 0;
        boss.phaseUntil = tick + 72;
        boss.readyAt = boss.phaseUntil;
        boss.staggerUntil = 0;
        this.emit('phase', boss.x, { phase: boss.phase });
    }

    resolveBossStrike() {
        const attack = this.boss.attack;
        if (!attack || attack.resolved) return;
        const { pattern, startedAt, direction, origin, windup } = attack;
        const age = this.tick - startedAt;
        if (age < windup || age >= windup + pattern.active) return;

        if (pattern.projectileSpeed) {
            attack.resolved = true;
            this.projectile = { pattern, x: origin + direction * 38, direction, bornAt: this.tick };
        } else {
            const hit = intersectsStrike(origin, direction, pattern.reach + (pattern.travel ?? 0),
                0, pattern.height, this.player);
            if (hit) {
                attack.resolved = true;
                this.receiveStrike(pattern, origin, attack);
            }
        }
    }

    stepProjectile() {
        if (!this.projectile) return;
        const { pattern, x, direction, bornAt } = this.projectile;
        if (this.tick === bornAt) return;
        const nextX = x + direction * pattern.projectileSpeed;
        if (intersectsStrike(x - direction * pattern.reach / 2, direction,
            pattern.reach + pattern.projectileSpeed, 14, pattern.height, this.player)) {
            this.projectile = null;
            this.receiveStrike(pattern, x);
        } else if (nextX < ARENA.left || nextX > ARENA.right) this.projectile = null;
        else this.projectile.x = nextX;
    }

    receiveStrike(pattern, origin, sourceAttack = null) {
        const { player: p, boss, tick } = this;
        if (tick < p.invulnerableUntil) {
            this.stats.dodges++;
            this.emit('evade', p.x);
            return;
        }
        const facing = faceToward(p.x, origin, p.facing) === p.facing;
        const parryAge = tick - p.parryAt;
        if (p.guard && facing && pattern.parryable && parryAge >= 0 && parryAge < this.difficulty.parryTicks) {
            const perfect = parryAge < PLAYER.perfectParryTicks;
            this.stats.parries++;
            if (perfect) this.stats.perfectParries++;
            p.stamina = Math.min(MAX_STAMINA, p.stamina + (perfect ? 14 : 8));
            p.energy = Math.min(MAX_ENERGY, p.energy + (perfect ? 23 : 15));
            p.counterUntil = tick + PLAYER.counterTicks;
            if (sourceAttack && boss.attack === sourceAttack) {
                this.endBossAttack();
                boss.readyAt = tick + 36;
            }
            this.damageBossPosture(perfect ? 37 : 26);
            this.emit(perfect ? 'perfect-parry' : 'parry', p.x);
            return;
        }
        if (p.guard && facing && pattern.blockable) {
            p.posture = Math.min(MAX_POSTURE, p.posture + pattern.stress);
            if (p.posture < MAX_POSTURE && this.spend(pattern.stress)) {
                this.emit('block', p.x);
                return;
            }
            p.posture = 0;
            p.stamina = 0;
            p.regenerateAt = tick + 45;
            p.hurtUntil = tick + PLAYER.guardBreakTicks;
            this.emit('guard-break', p.x);
        } else {
            p.hurtUntil = Math.max(p.hurtUntil, tick + PLAYER.hurtTicks);
        }
        p.guard = false;
        p.attack = null;
        p.buffer = null;
        const damage = Math.min(p.hp, Math.ceil(pattern.damage * this.difficulty.damagePercent / 100));
        p.hp -= damage;
        p.x = boundX(p.x + faceToward(origin, p.x, -p.facing) * 9, p.halfWidth);
        this.stats.damageTaken += damage;
        this.stats.combo = 0;
        this.emit('player-hit', p.x, { damage, pattern: pattern.id });
    }

    finish(status) {
        this.status = status;
        this.projectile = null;
        this.emit(status, status === 'win' ? this.boss.x : this.player.x);
    }

    result() {
        const won = this.status === 'win';
        const { tick, stats, boss, player, difficulty } = this;
        const progress = difficulty.bossHealth - boss.hp;
        const quality = stats.perfectParries * 22 + stats.parries * 8 + stats.dodges * 10;
        const speed = won ? Math.max(0, 3600 - tick) : 0;
        const score = Math.max(0, progress * 5 + quality + speed + (won ? 1000 : 0) - stats.damageTaken * 4);
        return { status: this.status, tick, seconds: Math.round(tick * 10 / COMBAT_TICK_RATE) / 10,
            phase: boss.phase, playerHp: player.hp, bossHp: boss.hp, rating: won ? (stats.damageTaken === 0 ? 'S' : stats.damageTaken < 40 ? 'A' : 'B') : '—',
            score, ...stats };
    }
}
