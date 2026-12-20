import { groundPose, interpolatePose } from '../runtime/d2d/World2D.js';

function readPose(entity) {
    const position = entity.position ?? entity.group?.position;
    return groundPose(position?.x, position?.z, entity.bodyRoot?.position?.y);
}

export function captureCharacterStep(entity) {
    entity.previousRenderPose = readPose(entity);
    entity.animator?.captureStep?.();
}

export function characterRenderPose(entity, alpha = 1) {
    return interpolatePose(entity.previousRenderPose, readPose(entity), alpha);
}
