import { SpriteSurface } from './WorldDepth.js';
import { drawCafeRim } from '../../../rendering2d/CafeActorLight.js';
import { drawCharacterAbility } from '../../../characters/abilities/CharacterAbilityRenderer.js';

export default class PlayerLayer extends SpriteSurface {
    prepare(ctx, bounds, paint) {
        const left = bounds.left - 2, top = bounds.top - 2;
        const width = bounds.right - left + 2, height = bounds.bottom - top + 2;
        const ink = this.acquire(ctx, width, height);
        if (!ink || ink.isContextLost?.()) return false;
        ink.clearRect(0, 0, ink.canvas.width, ink.canvas.height);
        ink.save();
        try {
            ink.translate(-left, -top);
            paint(ink);
        } finally {
            ink.restore();
        }
        this.left = left;
        this.top = top;
        return true;
    }

    stamp(ctx) {
        ctx.drawImage(this.ink.canvas, this.left, this.top);
    }

    present(ctx, entity, { sprite, rim, reducedMotion }) {
        const { metrics, lamp } = sprite;
        if (rim) {
            const { anchorX, anchorY, frameWidth, frameHeight, pivotX, pivotY } = metrics;
            ctx.save();
            ctx.translate(anchorX, anchorY);
            drawCafeRim(ctx, rim, -pivotX * frameWidth, -pivotY * frameHeight, frameWidth, frameHeight, lamp);
            ctx.restore();
        }
        this.stamp(ctx);
        drawCharacterAbility(ctx, metrics, entity.abilityController?.visualState?.(), reducedMotion);
        return true;
    }
}
