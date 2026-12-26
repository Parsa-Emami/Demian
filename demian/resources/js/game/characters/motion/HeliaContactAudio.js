import { recordStep } from '../../shared/cafe/WetFloor.js';
import { HELIA_DIRECTIONAL_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW } from '../manifests/CharacterManifestRegistry.js';
import { followsClassicMotion } from './HeliaWorldMotion.js';

const previous = new WeakMap();
const steps = new Set(['walk', 'run', 'sprint']);

export function heliaContact(actor, grounded, active = true) {
    const animator = actor?.animator;
    if (animator?.worldLocomotion) {
        const last = previous.get(actor);
        const contact = animator.worldLocomotion.contact;
        previous.set(actor, { grounded, contact, active });
        if (!active || !last?.active) return null;
        if (last.grounded !== grounded) return grounded ? 'land' : 'launch';
        return grounded && contact && contact !== last.contact ? contact.gait : null;
    }
    const meta = animator?.atlas?.meta;
    if (!followsClassicMotion(animator?.atlas)) return null;
    const runner = meta.variant === 'runner' && (meta.artRevision === HELIA_DIRECTIONAL_PREVIEW || meta.motionSourceRevision === '16.9');
    if (!runner && ![HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(meta.artRevision)) return null;
    if (!active) {
        previous.delete(actor);
        return null;
    }
    const last = previous.get(actor);
    const gait = animator.animationName;
    const moving = grounded && steps.has(gait) && animator.locomotionFrequency > 0;
    const contacts = animator.animation?.contactFrames;
    const foot = moving && contacts?.length === 2 ? Number(animator.frameIndex >= contacts[1]) : null;
    previous.set(actor, { grounded, foot, animator });
    if ((last?.grounded ?? true) !== grounded) {
        return grounded ? 'land' : 'launch';
    }
    if (foot === null || last?.animator !== animator) return null;
    if (last.foot === null ? animator.frameIndex - contacts[foot] > 1 : last.foot === foot) return null;
    return gait;
}

export function emitHeliaContact(context, gameId, actor, grounded, active, water) {
    const kind = heliaContact(actor, grounded, active);
    if (kind) {
        recordStep(actor, kind, water);
        context.eventBus.emit('feedback:contact', { gameId, kind });
    }
}
