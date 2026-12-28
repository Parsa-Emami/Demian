import { entranceWater } from '../shared/cafe/WetFloor.js';
import { floorDetail } from './SurfaceContact.js';
import { drawHeliaAirPose } from './HeliaAirPose.js';
import { sampleHeliaFlight } from './HeliaFlight.js';
import { drawActorFrame, nearestHeliaPose, usesHeliaMaterial } from './HeliaNocturne.js';
import { drawHeliaRabbit } from '../characters/HeliaRabbit.js';
import { drawCharacterFrame } from '../characters/CharacterFrame.js';
import { characterFrameWorldSize } from '../characters/CharacterVisualContract.js';
import { cssColor, PIXEL_PALETTE as P } from './PixelPalette.js';
import { drawCharacterAbility } from '../characters/abilities/CharacterAbilityRenderer.js';
import { drawCafeCast, drawCafeRim } from './CafeActorLight.js';
import { drawCafeGroundShadow } from './CafeAtmosphere2D.js';
import { characterRenderPose } from '../characters/CharacterRenderState.js';

function actorPosition(actor) {
    const position = actor?.position ?? actor?.group?.position ?? actor;
    return { x: Number(position?.x) || 0, z: Number(position?.z) || 0 };
}

export function isDrawableImage(image) {
    if (!image) return false;
    if ('complete' in image && image.complete === false) return false;
    const width = Number(image.naturalWidth ?? image.videoWidth ?? image.width ?? 0);
    const height = Number(image.naturalHeight ?? image.videoHeight ?? image.height ?? 0);
    return width > 0 && height > 0;
}

export function spriteDrawMetrics(camera, entity, frame, pose = characterRenderPose(entity), alpha = 1, reducedMotion = false) {
    const screen = camera.worldToScreen(pose);
    const snap = camera.pixelSnap === false ? (value) => value : Math.round;
    const place = camera.pixelSnap === false && usesHeliaMaterial(entity)
        ? value => Math.round(value * 4) / 4 : snap;
    const atlas = entity?.atlas ?? {};
    const pivot = atlas.pivot ?? { x: 0.5, y: 0.96 };
    const display = atlas.display ?? {};
    const visual = atlas.render?.lockBodyScale ? {} : (entity?.visual ?? {});
    const worldMetrics = characterFrameWorldSize(atlas, {
        worldWidth: Number(display.worldWidth) || 3.75,
        worldHeight: Number(display.worldHeight) || Number(entity?.visualHeight?.()) || 3.75,
    });
    const bodyWidth = Math.max(22, worldMetrics.bodyWidth * camera.pixelsPerUnit);
    const bodyHeight = Math.max(22, worldMetrics.bodyHeight * camera.pixelsPerUnit);
    const scaleX = (worldMetrics.frameWidth * camera.pixelsPerUnit / Math.max(1, frame.w))
        * (Number(visual.width) || 1);
    const scaleY = (worldMetrics.frameHeight * camera.pixelsPerUnit / Math.max(1, frame.h))
        * (Number(visual.height) || 1);
    // A packed crop must not change the canonical logical display size.
    // Compute the locked square once, rather than multiplying/dividing by
    // each frame's changing trim width and height before pixel snapping.
    const contractLocked = atlas.meta?.animationContract === 'playable-human-animation-v1';
    const lockedSize = Math.max(1, snap(worldMetrics.frameHeight * camera.pixelsPerUnit));
    const frameWidth = contractLocked ? lockedSize : Math.max(1, snap(frame.w * scaleX));
    const frameHeight = contractLocked ? lockedSize : Math.max(1, snap(frame.h * scaleY));
    const worldOffsetX = (Number(visual.x) || 0) * camera.pixelsPerUnit;
    const flight = sampleHeliaFlight(entity, alpha, reducedMotion);
    const articulated = flight && atlas.meta?.classicRevision && atlas.contours?.turnaround && camera.pixelSnap === false;
    const jumpHeight = pose.jumpHeight;
    const worldOffsetY = (
        (Number(visual.bob) || 0)
        + (Number(visual.y) || 0)
        + jumpHeight
    ) * camera.pixelsPerUnit;

    return {
        screen,
        pivotX: Math.min(1, Math.max(0, Number(pivot.x) || 0.5)),
        pivotY: Math.min(1, Math.max(0, Number(pivot.y) || 0.96)),
        bodyWidth,
        bodyHeight,
        frameWidth,
        frameHeight,
        anchorX: articulated ? screen.x + worldOffsetX : place(screen.x + worldOffsetX),
        anchorY: articulated ? screen.y - jumpHeight * camera.pixelsPerUnit : place(screen.y - worldOffsetY),
        flight,
        jumpHeight,
        rotation: flight ? 0 : Number(visual.tilt) || 0,
        labelY: Math.round(screen.y - bodyHeight - worldOffsetY - 8),
    };
}

export function drawPixelActor(ctx, camera, actor, {
    color = actor?.color ?? P.cyan,
    player = false,
    eliminated = false,
    hidden = false,
    label = '',
    size = 1,
} = {}) {
    const screen = camera.worldToScreen(actorPosition(actor));
    const scale = Math.max(8, Math.round(camera.pixelsPerUnit * 1.25 * size));
    const bodyColor = eliminated ? '#4b5563' : cssColor(color);
    ctx.globalAlpha = hidden ? 0.42 : 1;
    ctx.fillStyle = 'rgba(20, 14, 12, 0.35)';
    ctx.fillRect(screen.x - Math.round(scale * 0.45), screen.y + Math.round(scale * 0.28), Math.round(scale * 0.9), Math.max(2, Math.round(scale * 0.22)));
    if (player) {
        ctx.strokeStyle = P.cyan;
        ctx.lineWidth = 2;
        ctx.strokeRect(screen.x - Math.round(scale * 0.55), screen.y - Math.round(scale * 0.38), Math.round(scale * 1.1), Math.round(scale * 0.95));
    }
    ctx.fillStyle = bodyColor;
    ctx.fillRect(screen.x - Math.round(scale * 0.34), screen.y - Math.round(scale * 0.12), Math.round(scale * 0.68), Math.round(scale * 0.68));
    ctx.fillStyle = '#e8c8ac';
    ctx.fillRect(screen.x - Math.round(scale * 0.25), screen.y - Math.round(scale * 0.48), Math.round(scale * 0.5), Math.round(scale * 0.42));
    ctx.fillStyle = '#33251f';
    ctx.fillRect(screen.x - Math.round(scale * 0.28), screen.y - Math.round(scale * 0.52), Math.round(scale * 0.56), Math.max(2, Math.round(scale * 0.13)));
    const forward = actor?.forward ?? actor?.lastMoveDirection ?? { x: 0, z: 1 };
    ctx.fillStyle = P.white;
    ctx.fillRect(screen.x + Math.sign(Number(forward.x) || 0) * Math.round(scale * 0.22) - 1, screen.y - Math.round(scale * 0.3), 2, 2);
    if (label) {
        ctx.font = `${Math.max(8, Math.round(scale * 0.42))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1c1917';
        ctx.fillText(label, screen.x + 1, screen.y - Math.round(scale * 0.82) + 1);
        ctx.fillStyle = P.white;
        ctx.fillText(label, screen.x, screen.y - Math.round(scale * 0.82));
    }
    ctx.globalAlpha = 1;
}

export function drawCharacterSpeech(ctx, camera, entity, { alpha = 1, cssScale = 1 } = {}) {
    const speech = entity?.speech;
    const image = speech?.texture?.image;
    if (!speech?.sprite?.visible || !(speech.remaining > 0) || !isDrawableImage(image)) return false;
    const frameName = entity?.animator?.sample?.(alpha)?.frameName ?? entity?.animator?.currentFrameName?.();
    const frame = entity?.atlas?.frames?.[frameName];
    if (!frame) return false;
    const metrics = spriteDrawMetrics(camera, entity, frame, characterRenderPose(entity, alpha), alpha);
    const margin = 8 * cssScale;
    const width = Math.min(280 * cssScale, camera.viewportWidth - margin * 2);
    if (!(width > 0)) return false;
    const height = width * image.height / image.width;
    const x = Math.min(camera.viewportWidth - margin - width, Math.max(margin, metrics.anchorX - width / 2));
    const y = Math.min(camera.viewportHeight - margin - height, Math.max(margin, metrics.labelY - height - margin));
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = Math.min(1, Math.max(0, speech.material?.opacity ?? 1));
    ctx.drawImage(image, x, y, width, height);
    ctx.restore();
    return true;
}

export function sampleSprite(camera, entity, alpha = 1, pose = characterRenderPose(entity, alpha), reducedMotion = false) {
    const image = entity?.texture?.image ?? entity?.texture?.source?.data;
    const exposure = entity?.animator?.sample?.(alpha);
    const sample = nearestHeliaPose(entity, exposure);
    const frameName = sample?.frameName ?? entity?.animator?.currentFrameName?.();
    const frame = entity?.atlas?.frames?.[frameName];
    const metrics = isDrawableImage(image) && frame ? spriteDrawMetrics(camera, entity, frame, pose, alpha, reducedMotion) : null;
    if (metrics?.flight && entity.atlas.meta?.classicRevision && entity.atlas.contours?.turnaround) {
        metrics.lightPose = { atlas: entity.atlas, exposure, flight: metrics.flight, reduced: reducedMotion };
    }
    return { image, sample, exposure, frame, metrics, pose };
}

export function drawSpriteGround(ctx, metrics, player, cafeLight, litPlayer = player && cafeLight, softContact = false) {
    const altitude = metrics.jumpHeight;
    const elevation = Math.min(1, altitude / 3.2);
    const shadowWidth = Math.max(12, metrics.bodyWidth * 0.68) * (1 - elevation * 0.28);
    const shadowHeight = Math.max(2, metrics.frameHeight * 0.055);

    drawCafeGroundShadow(ctx, { x: metrics.screen.x, y: metrics.screen.y,
        bodyWidth: Math.max(12, metrics.bodyWidth * .68), bodyHeight: metrics.frameHeight,
        elevation: altitude, quality: cafeLight, softContact });

    if (player) {
        ctx.beginPath();
        ctx.ellipse(metrics.screen.x, metrics.screen.y + 1, shadowWidth * 0.58, Math.max(3, shadowHeight * 0.9), 0, 0, Math.PI * 2);
        if (litPlayer) {
            ctx.strokeStyle = 'rgba(31,24,48,.55)';
            ctx.lineWidth = 2.6;
            ctx.stroke();
        }
        ctx.strokeStyle = litPlayer ? '#ffe2a4' : P.cyan;
        ctx.lineWidth = litPlayer ? 1.15 : 1.5;
        ctx.stroke();
    }
}

export function setSpriteSampling(ctx, entity) {
    ctx.imageSmoothingEnabled = Boolean(entity?.atlas?.render?.smoothSampling);
    ctx.imageSmoothingQuality = 'high';
}

export function drawSpriteFrames(ctx, entity, { image, sample, exposure, frame, metrics, lamp }, mask = null, reducedMotion = false) {
    ctx.translate(metrics.anchorX, metrics.anchorY);
    ctx.rotate(metrics.rotation);
    const destX = -metrics.pivotX * metrics.frameWidth;
    const destY = -metrics.pivotY * metrics.frameHeight;
    if (mask) drawCafeRim(ctx, mask, destX, destY, metrics.frameWidth, metrics.frameHeight, lamp);
    if (drawHeliaAirPose(ctx, entity.atlas, exposure, metrics.flight, destX, destY,
        metrics.frameWidth, metrics.frameHeight, reducedMotion)) return;
    drawActorFrame(ctx, entity, image, frame, destX, destY, metrics.frameWidth, metrics.frameHeight, reducedMotion);

    // Opt-in sub-frame smoothing: characters whose atlas sets
    // render.frameBlend cross-fade in a sliver of the upcoming frame,
    // giving perceptibly smoother motion between poses without needing
    // any extra art. Every other character's atlas has no such flag, so
    // this block never runs for them and the draw above is unchanged.
    const blendConfig = entity?.atlas?.render;
    if (blendConfig?.frameBlend && typeof entity?.animator?.nextFrameName === 'function') {
        const nextFrameName = sample?.nextFrameName ?? entity.animator.nextFrameName();
        const nextFrame = nextFrameName ? entity?.atlas?.frames?.[nextFrameName] : null;
        const maxAlpha = Math.min(0.65, Math.max(0, Number(blendConfig.frameBlendMaxAlpha) || 0.3));
        const progress = sample?.progress ?? entity.animator.frameProgress?.() ?? 0;
        const easedProgress = progress * progress * (3 - 2 * progress);
        const blendAlpha = nextFrame ? easedProgress * maxAlpha : 0;
        if (blendAlpha > 0.015) {
            const baseAlpha = ctx.globalAlpha;
            ctx.globalAlpha = baseAlpha * blendAlpha;
            drawCharacterFrame(ctx, image, nextFrame, destX, destY, metrics.frameWidth, metrics.frameHeight);
            ctx.globalAlpha = baseAlpha;
        }
    }
}

export function drawFloorDetail(ctx, camera, entity, sprite, quality, reduced, water = entranceWater) {
    floorDetail(ctx,camera,entity,sprite,quality,reduced,water,target => {
        setSpriteSampling(target, entity);
        drawSpriteFrames(target, entity, sprite, null, reduced);
    });
}

export function drawSpriteCharacter(ctx, camera, entity, {
    label = '',
    player = entity?.isPlayerControlled,
    opacity = 1,
    eliminated = false,
    alpha = 1,
    reducedMotion = false,
    companion = false,
    lamp = null,
    cafeLight,
    sprite = sampleSprite(camera, entity, alpha, undefined, reducedMotion),
    ground = true,
    water,
    rim,
} = {}) {
    const { image, frame, metrics } = sprite;
    if (!metrics) {
        drawPixelActor(ctx, camera, { ...sprite.pose, forward: entity?.forward ?? entity?.lastMoveDirection }, {
            player,
            label,
            color: entity?.character?.settings?.accent_color ?? P.cyan,
            size: 1.15,
            hidden: Number(opacity) < 0.72,
            eliminated,
        });
        return false;
    }

    if (lamp) sprite.lamp = lamp;
    ctx.save();
    setSpriteSampling(ctx, entity);
    ctx.globalAlpha = Math.min(1, Math.max(0.08, Number(opacity) || 0));
    if (eliminated) ctx.globalAlpha *= 0.48;
    if (companion && entity.slug === 'helia' && !eliminated) {
        const facing = entity.direction?.includes('w') ? -1 : 1;
        const moving = ['walk', 'run', 'sprint', 'dash'].includes(entity.state);
        drawHeliaRabbit(ctx, metrics.screen.x - metrics.bodyHeight * .42 * facing, metrics.screen.y,
            metrics.bodyHeight * .31, facing, entity.presentationTime, moving, reducedMotion);
    }
    const litPlayer = player && cafeLight && !eliminated;
    const mask = ground ? litPlayer && drawCafeCast(ctx, image, frame, metrics, cafeLight, lamp) : rim;
    if (ground && litPlayer) drawFloorDetail(ctx, camera, entity, sprite, cafeLight, reducedMotion, water);
    if (ground) drawSpriteGround(ctx, metrics, player, cafeLight, litPlayer);

    drawSpriteFrames(ctx, entity, sprite, mask, reducedMotion);
    ctx.restore();

    drawCharacterAbility(ctx, metrics, entity?.abilityController?.visualState?.(), reducedMotion);

    if (label) drawSpriteLabel(ctx, metrics, label);
    return true;
}

export function drawSpriteLabel(ctx, metrics, label) {
    ctx.save();
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c1917';
    ctx.fillText(label, metrics.screen.x + 1, metrics.labelY + 1);
    ctx.fillStyle = P.white;
    ctx.fillText(label, metrics.screen.x, metrics.labelY);
    ctx.restore();
}
