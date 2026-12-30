import { ARENA_CLEAR } from './CourtPlate.js';
import { contactShade, finishRally, sparks } from '../../rendering2d/RallyLight.js';
import { courtLighting, guardianLighting, paintBolt } from './CourtLighting.js';
import { atmosphere } from './LanternPresentation.js';
import { paintImpact, paintSlash, strikePose } from './StrikePresentation.js';
import { combatContour, drawClassicCombatFrame } from '../../combat/CombatReferenceAnimation.js';
import { drawHeliaRabbit } from '../../characters/HeliaRabbit.js';
import { drawActorFrame } from '../../rendering2d/HeliaNocturne.js';
import { characterReferenceBodyHeightRatio } from '../../characters/CharacterVisualContract.js';
import { ARENA } from '../../combat/CombatRules.js';
import { guardianPresentation, GUARDIAN_OUTRO_TICKS } from './GuardianPresentation.js';
import { contactFan } from '../ActionAccent.js';

const IMPACT_COLORS = Object.freeze({
    'boss-hit': '#ffd08a', 'player-hit': '#ff978b', parry: '#a2f6d0', 'perfect-parry': '#fff3a7',
    block: '#c4e7fc', evade: '#84d9ed', 'guard-break': '#ffa773', stagger: '#ffcb81', phase: '#97e8ff',
});
const ATTACK_MARKS = Object.freeze({
    escapement: { color: '#ffd092', dash: [8, 6] },
    'boiler-slam': { color: '#ff8d97', dash: [3, 5] },
    ratchet: { color: '#ffd092', dash: [13, 4, 3, 4] },
    governor: { color: '#a5eaff', dash: [2, 5] },
    'steam-vent': { color: '#ffac90', dash: [16, 5] },
    flywheel: { color: '#ffda73', dash: [8, 3, 8, 8] },
});
const lerp = (a, b, t) => a + (b - a) * t;
const FA_DIGITS = new Intl.NumberFormat('fa-IR');

export function duelCamera(width, height, playerX, bossX, reducedMotion) {
    const overview = Math.min(width / ARENA.width, height / 304);
    if (reducedMotion || width >= height * .95) {
        return { scale: overview, left: (width - ARENA.width * overview) / 2 };
    }
    const distance = Math.abs(playerX - bossX);
    const blend = Math.max(0, 24 - Math.abs(distance - 162));
    const span = Math.max(318, distance + 156) + blend * blend / 96;
    const scale = Math.min(width / span, height / 376);
    const half = width / (2 * scale);
    const middle = (playerX + bossX) / 2;
    const center = Math.max(half - 42, Math.min(ARENA.width + 42 - half, middle));
    return { scale, left: width / 2 - center * scale };
}

export default class BossArenaRenderer {
    constructor(surface, art) {
        this.surface = surface;
        this.art = art;
        this.effects = [];
        this.shake = null;
    }

    resize() {
        this.surface.resizeSmooth();
    }

    reset() {
        this.effects.length = 0;
        this.shake = null;
    }

    addEvents(events, reducedMotion) {
        for (const event of events) {
            if (event.type === 'slash' || Object.hasOwn(IMPACT_COLORS, event.type)) {
                if (this.effects.length === 16) this.effects.shift();
                this.effects.push(event);
            }
            if (!reducedMotion && ['boss-hit', 'player-hit', 'perfect-parry', 'guard-break'].includes(event.type)) {
                this.shake = event;
            }
        }
    }

    paintStage(ctx, width, floor, stageHeight, scale) {
        const backdropWidth = stageHeight * 1.5;
        const backdropLeft = (width - backdropWidth) / 2;
        ctx.drawImage(this.art.background, backdropLeft, floor - stageHeight * .787, backdropWidth, stageHeight);
        const edge = ctx.createLinearGradient(0, floor - stageHeight * .787, 0, floor + 85 * scale);
        edge.addColorStop(0, '#0a0f17a8');
        edge.addColorStop(.4, '#09152006');
        edge.addColorStop(1, '#04080d93');
        ctx.fillStyle = edge;
        ctx.fillRect(backdropLeft, Math.max(0, floor - stageHeight * .787), backdropWidth, stageHeight);
    }

    drawStage(ctx, width, height, floor, stageHeight, scale, portrait, reduced, defer = false) {
        const cacheable = portrait && width * height <= 2200000;
        if (!cacheable || !ctx.canvas?.ownerDocument) {
            this.stage = null;
            this.paintStage(ctx, width, floor, stageHeight, scale);
            return;
        }
        const bottom = Math.ceil(floor + stageHeight * .245);
        const image = this.art.background;
        const cached = this.stage;
        if (!cached || cached.width !== width || cached.height !== height || cached.image !== image || cached.reduced !== reduced) {
            const canvas = cached?.canvas ?? ctx.canvas.ownerDocument.createElement('canvas');
            canvas.width = width;
            canvas.height = bottom;
            const ink = canvas.getContext('2d');
            if (!ink) {
                this.stage = null;
                this.paintStage(ctx, width, floor, stageHeight, scale);
                return;
            }
            ink.imageSmoothingEnabled = true;
            ink.imageSmoothingQuality = ctx.imageSmoothingQuality;
            const opening = duelCamera(width, height, ARENA.startX, ARENA.bossX, reduced);
            this.paintStage(ink, width, floor, stageHeight, opening.scale);
            this.stage = { canvas, width, height, image, reduced };
        }
        if (defer) return this.stage;
        ctx.drawImage(this.stage.canvas, 0, 0);
    }

    render(model, avatar, alpha, reducedMotion, referenceAnimation, outro = 0) {
        const { surface } = this;
        const ctx = surface.beginFrame(ARENA_CLEAR, { direct:true });
        const { width, height } = surface.logicalDimensions();
        if (model.status !== 'playing') alpha = 1;
        const playerX = lerp(model.previous.playerX, model.player.x, alpha);
        const playerY = lerp(model.previous.playerY, model.player.y, alpha);
        const bossX = lerp(model.previous.bossX, model.boss.x, alpha);
        const { scale, left: stageLeft } = duelCamera(width, height, playerX, bossX, reducedMotion);
        const stageWidth = ARENA.width * scale;
        const portrait = width / height < .95;
        const compact = surface.size.height <= 480;
        const floor = height * (portrait ? .65 : compact ? .67 : .77);
        const stageHeight = portrait ? height * .86 : stageWidth * 2 / 3;
        const stage = this.drawStage(ctx, width, height, floor, stageHeight, scale, portrait, reducedMotion, true);

        const clock = model.tick + alpha + outro;
        const court = courtLighting(surface, 1);
        atmosphere(ctx, width, floor, scale, (playerX + bossX) / 2, clock, reducedMotion, model.boss.phase - 1, surface.quality?.quality, court, height, stage);
        const shakeAge = this.shake ? clock - this.shake.tick : 100;
        const shake = reducedMotion || shakeAge >= 9 ? 0 : (1 - shakeAge / 9) * Math.sin(shakeAge * 1.9) * 3;
        ctx.save();
        ctx.translate(stageLeft + shake * scale, floor);
        ctx.scale(scale, scale);
        if (court && !reducedMotion && this.shake && shakeAge < 15) {
            contactFan(ctx, this.shake.x, 0, this.shake.type === 'perfect-parry' ? 49 : 34,
                shakeAge / 15, IMPACT_COLORS[this.shake.type]);
        }

        if (!reducedMotion && !model.invisible && playerY < 1 && model.player.speed > 0) {
            sparks(ctx,playerX,0,30,clock/60,.75,true);
        }
        if (court && !reducedMotion) guardianLighting(ctx, court, model.boss, bossX, clock);
        this.drawTelegraph(ctx, model, clock, reducedMotion, avatar.slug === 'hannaneh');
        if (!model.invisible) this.drawShadow(ctx, playerX, 24 - Math.min(9, playerY / 9));
        this.drawShadow(ctx, bossX, 57);
        const presentation = guardianPresentation(model, clock, outro, reducedMotion);
        this.drawGuardianLight(ctx, model, presentation.clip, bossX);
        if (model.invisible) {
            this.drawVeilMarker(ctx, playerX, playerY, model, reducedMotion);
        } else {
            if (avatar.slug === 'helia') {
                const facing = bossX < playerX ? -1 : 1;
                const x = Math.min(ARENA.right, Math.max(ARENA.left, playerX - facing * 36));
                drawHeliaRabbit(ctx, x, 0, 21, facing, clock / 60, model.player.speed > 0, reducedMotion);
            }
            this.drawPlayer(ctx, model, avatar, playerX, playerY, alpha, referenceAnimation, reducedMotion, outro);
        }
        this.drawBoss(ctx, presentation, bossX);
        this.drawProjectile(ctx, model, court, reducedMotion);
        this.drawEffects(ctx, clock, reducedMotion);
        ctx.restore();
        finishRally(ctx,width,height,clock/60,true,reducedMotion,surface.quality?.quality);
        surface.present();
    }

    drawVeilMarker(ctx, x, y, model, reducedMotion) {
        const remaining = (model.player.veil.until - model.tick) / model.rules.veil.durationTicks;
        ctx.save();
        ctx.translate(x, -y - 5);
        ctx.strokeStyle = '#f9bbeb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 4, 0, -.5 * Math.PI, (remaining * 2 - .5) * Math.PI);
        ctx.stroke();
        ctx.fillStyle = '#fff4da';
        const height = reducedMotion ? -9 : -9 + Math.sin(model.tick / 6) * 2;
        ctx.fillRect(-1, height - 4, 2, 8);
        ctx.fillRect(-4, height - 1, 8, 2);
        ctx.restore();
    }

    drawShadow(ctx, x, radius) {
        contactShade(ctx,x,1,radius*1.6,radius*.45,.67);
        contactShade(ctx,x+(x-400)*.039,6,radius*1.5,radius*.48,.6,(x-400)/68);
        ctx.fillStyle = '#01040b9a';
        ctx.beginPath();
        ctx.ellipse(x, 1, radius, radius / 5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    drawGuardianLight(ctx, model, clip, x) {
        if (clip !== 'opening' && clip !== 'phase-change' && clip !== 'shutdown') return;
        const glow = ctx.createRadialGradient(x, -44, 8, x, -44, 77);
        glow.addColorStop(0, clip === 'shutdown' ? '#e1a47b31' : model.boss.phase === 3 ? '#ff9d5b5c' : '#8ce6dd4d');
        glow.addColorStop(1, '#00000000');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 77, -121, 154, 154);
    }

    drawPlayer(ctx, model, avatar, x, y, alpha, referenceAnimation, reducedMotion, outro = 0) {
        ctx.save();
        ctx.translate(x, -y);
        ctx.imageSmoothingEnabled = false;
        const h = model.player.bodyHeight;
        const glow = ctx.createRadialGradient(0,-h*.45,0,0,-h*.45,h*.64);
        glow.addColorStop(0, '#ffe1a58f');
        glow.addColorStop(.55, '#ffc87948');
        glow.addColorStop(1, '#ef9f4900');
        ctx.fillStyle = glow;
        ctx.fillRect(-h*.64,-h*1.09,h*1.28,h*1.28);
        ctx.save();
        const pitch = model.status === 'playing' ? strikePose(model.player.attack, model.tick, reducedMotion) : 0;
        ctx.shadowColor = '#ffe1a5';
        ctx.shadowOffsetX = -1.3;
        ctx.shadowOffsetY = -1;
        ctx.shadowBlur = 2.6;
        if (referenceAnimation) {
            const sample = referenceAnimation.sample(outro / GUARDIAN_OUTRO_TICKS);
            if (!drawClassicCombatFrame(ctx, sample, h, reducedMotion, pitch)) {
                const { image, rect, pivot, bodyHeight } = sample;
                const [sx, sy, w, height, dx, dy] = rect;
                const scale = h / bodyHeight;
                drawActorFrame(ctx, avatar, image, { x: sx, y: sy, w, h: height, fighter: combatContour(rect) },
                    (dx - pivot[0]) * scale, (dy - pivot[1]) * scale, w * scale, height * scale, reducedMotion);
            }
        } else {
            const frame = avatar.atlas.frames[avatar.animator.sample(alpha).frameName];
            const ratio = characterReferenceBodyHeightRatio(avatar.atlas, { fallback: .82 });
            const size = model.player.bodyHeight / ratio;
            const pivot = avatar.atlas.pivot ?? { x: .5, y: .965 };
            if (frame) drawActorFrame(ctx, avatar, avatar.texture.image, frame, -size * pivot.x, -size * pivot.y, size, size, reducedMotion);
        }
        ctx.restore();
        if (model.player.guard) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = model.tick - model.player.parryAt < model.difficulty.parryTicks ? '#f5e5ad' : '#92c8e1';
            ctx.beginPath();
            const facing = model.player.facing;
            ctx.ellipse(facing * 12, -28, 17, 26, 0, facing > 0 ? -1.25 : 1.9, facing > 0 ? 1.25 : 4.4);
            ctx.stroke();
        }
        if (model.player.charge) {
            const progress = Math.min(1, (model.tick - model.player.charge.startedAt + 1) / model.rules.charge.minimumTicks);
            ctx.strokeStyle = progress === 1 ? '#ffe9a7' : '#cbb074';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -26, 34, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }

    drawBoss(ctx, presentation, x) {
        const { frame: name, facing, lean, scaleY } = presentation;
        const { atlas, sprites } = facing > 0 ? this.art.right : this.art.left;
        const frame = atlas.frames[name];
        const [px, py] = atlas.anchor;
        ctx.save();
        ctx.translate(x, 0);
        ctx.transform(1, 0, lean, scaleY, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprites, frame.x, frame.y, frame.w, frame.h, -px, -py, frame.w, frame.h);
        ctx.restore();
    }

    drawTelegraph(ctx, model, clock, reducedMotion, insight = false) {
        const attack = model.boss.attack;
        if (!attack) return;
        const { pattern, origin, direction, windup, startedAt } = attack;
        const age = clock - startedAt;
        if (age >= windup + pattern.active || (age >= windup && attack.resolved)) return;
        const end = pattern.projectileSpeed ? (direction > 0 ? ARENA.right : ARENA.left)
            : origin + direction * (pattern.reach + (pattern.travel ?? 0));
        const start = Math.max(ARENA.left, Math.min(origin, end));
        const width = Math.min(ARENA.right, Math.max(origin, end)) - start;
        if (width <= 0) return;
        const progress = Math.max(0, Math.min(1, age / windup));
        const { color, dash } = ATTACK_MARKS[pattern.id];
        const low = pattern.projectileSpeed ? 14 : 0;
        const height = pattern.height - low;
        ctx.save();
        ctx.globalAlpha = age >= windup ? .65 : reducedMotion ? .33 : .20 + progress * .23;
        ctx.fillStyle = color;
        ctx.fillRect(start, -pattern.height, width, height);
        ctx.globalAlpha = .93;
        ctx.strokeStyle = color;
        ctx.setLineDash(dash);
        ctx.lineWidth = 2;
        ctx.strokeRect(start, -pattern.height, width, height);
        ctx.setLineDash([]);
        ctx.fillRect(direction > 0 ? start : start + width * (1 - progress), 2, width * progress, 3);
        if (insight && age < windup) {
            const x = Math.max(start + 14, Math.min(start + width - 14, model.player.x));
            ctx.save();
            ctx.translate(x, -pattern.height - 16);
            ctx.fillStyle = '#171126';
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = progress > .76 ? '#ff639f' : '#ffda73';
            ctx.beginPath();
            ctx.arc(0, 0, 10, -Math.PI * .5, (1.5 - progress * 2) * Math.PI);
            ctx.stroke();
            ctx.fillStyle = '#fff2c6';
            ctx.beginPath();
            ctx.moveTo(0, -6);
            ctx.lineTo(4, 0);
            ctx.lineTo(0, 6);
            ctx.lineTo(-4, 0);
            ctx.fill();
            ctx.restore();
        }
        if (pattern.targeted) {
            const center = start + width / 2;
            for (const sign of [-1, 1]) {
                const x = center + sign * width * .28;
                ctx.beginPath();
                ctx.moveTo(x, -pattern.height + 16);
                ctx.lineTo(x, -pattern.height + 38);
                ctx.moveTo(x-6, -pattern.height + 32);
                ctx.lineTo(x, -pattern.height + 38);
                ctx.lineTo(x+6, -pattern.height + 32);
                ctx.stroke();
            }
        } else if (pattern.followUp) {
            for (const offset of [-9, 9]) {
                ctx.beginPath();
                ctx.arc(start + width / 2 + offset, -pattern.height + 14, 6, 0, Math.PI * 2);
                ctx.stroke();
            }
        } else if (pattern.id === 'boiler-slam') {
            for (let x = start + 16; x < start + width - 8; x += 28) {
                ctx.beginPath();
                ctx.moveTo(x - 5, -pattern.height + 13);
                ctx.lineTo(x, -pattern.height + 7);
                ctx.lineTo(x + 5, -pattern.height + 13);
                ctx.stroke();
            }
        } else if (pattern.travel || pattern.projectileSpeed) {
            for (let x = start + 20; x < start + width - 12; x += 36) {
                const y = -low - height * .5;
                ctx.beginPath();
                ctx.moveTo(x - direction * 5, y - 5);
                ctx.lineTo(x, y);
                ctx.lineTo(x - direction * 5, y + 5);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    drawProjectile(ctx, model, court, reduced) {
        if (!model.projectile) return;
        const { x, direction } = model.projectile;
        if (court) return paintBolt(ctx, court, x, -26, direction, reduced, true);
        ctx.fillStyle = '#cf7d54';
        ctx.fillRect(x - direction * 17 - 5, -31, 12, 9);
        ctx.fillStyle = '#fff1b1';
        ctx.fillRect(x - 9, -38, 18, 24);
        ctx.strokeStyle = '#f69963';
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 9, -38, 18, 24);
    }

    drawEffects(ctx, clock, reducedMotion) {
        while (this.effects.length && clock - this.effects[0].tick > 30) this.effects.shift();
        for (const effect of this.effects) {
            const age = Math.max(0, clock - effect.tick);
            if (effect.type === 'slash') {
                paintSlash(ctx, effect, age, reducedMotion);
            } else {
                paintImpact(ctx, effect, age, reducedMotion);
                ctx.globalAlpha = Math.min(1, (30 - age) / 8);
                ctx.strokeStyle = IMPACT_COLORS[effect.type];
                ctx.lineWidth = 2;
                ctx.beginPath();
                const radius = reducedMotion ? 13 : 7 + age * 1.35;
                ctx.arc(effect.x, -36, radius, 0, Math.PI * 2);
                ctx.stroke();
                if (effect.damage !== undefined) {
                    ctx.fillStyle = IMPACT_COLORS[effect.type];
                    ctx.font = 'bold 22px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(FA_DIGITS.format(effect.damage), effect.x, -68 - (reducedMotion ? 0 : age * 1.3));
                }
            }
        }
        ctx.globalAlpha = 1;
    }
}
