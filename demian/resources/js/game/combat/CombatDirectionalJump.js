import { COMBAT_TICK_RATE } from './CombatRules.js';
import { JUMP_VARIANTS, JUMP_FRAME_DURATIONS, JUMP_AIR_TICKS } from './CombatAirMotion.js';
import { COMBAT_REFERENCE_DIRECTIONS } from './CombatReferenceAssets.js';

export const DIRECTIONAL_JUMP_VERSION = 'directional-jump-v1';
const validHash = value => /^[a-f0-9]{64}$/.test(value ?? '');
const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

export function prepareDirectionalJumpLayout(base, manifest, atlas) {
    if (manifest.assetVersion !== DIRECTIONAL_JUMP_VERSION || manifest.characterId !== base.character
        || manifest.standardVersion !== 'DCS-V16-C' || manifest.reviewStatus !== 'practice-candidate'
        || manifest.tickRate !== COMBAT_TICK_RATE || manifest.baseSourceHash !== base.sourceHash
        || !validHash(manifest.sourceHash) || !validHash(manifest.profiles?.[base.profile])
        || atlas.assetVersion !== manifest.assetVersion || atlas.characterId !== base.character
        || atlas.profile !== base.profile || atlas.sourceHash !== manifest.sourceHash
        || !same(atlas.pivot, base.pivot) || atlas.bodyHeight !== base.bodyHeight
        || !Array.isArray(atlas.canvas) || atlas.canvas.length !== 2
        || !atlas.canvas.every(n => Number.isInteger(n) && n > 0 && n <= 2048)) {
        throw new Error('Directional jump pack revision or geometry mismatch');
    }
    const clips = {};
    for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
        const page = atlas.pages?.[direction];
        if (!Number.isInteger(page?.width) || !Number.isInteger(page.height)
            || page.width <= 0 || page.height <= 0 || !validHash(page.sha256)) {
            throw new Error('Directional jump image mismatch');
        }
        clips[direction] = {};
        for (const variant of JUMP_VARIANTS) {
            const clip = manifest.clips?.[direction]?.[variant];
            const frames = atlas.frames?.[direction]?.[variant];
            if (!clip || clip.variant !== variant || clip.direction !== direction || clip.characterId !== base.character
                || !same(clip.frameDurations, JUMP_FRAME_DURATIONS) || !validHash(clip.contentHash)
                || !Array.isArray(frames) || frames.length !== JUMP_FRAME_DURATIONS.length
                || !frames.every(rect => Array.isArray(rect) && rect.length === 6 && rect.every(Number.isInteger)
                    && rect[0] >= 0 && rect[1] >= 0 && rect[2] > 0 && rect[3] > 0
                    && rect[0] + rect[2] <= page.width && rect[1] + rect[3] <= page.height
                    && rect[4] >= 0 && rect[5] >= 0 && rect[4] + rect[2] <= atlas.canvas[0]
                    && rect[5] + rect[3] <= atlas.canvas[1])) {
                throw new Error('Invalid directional jump clip: ' + variant + '/' + direction);
            }
            clips[direction][variant] = { frames, durations: JUMP_FRAME_DURATIONS, ticks: JUMP_AIR_TICKS, loop: false };
        }
    }
    return { clips };
}

export function prepareDirectionalJump(base, manifest, atlas, images) {
    const layout = prepareDirectionalJumpLayout(base, manifest, atlas);
    for (const direction of COMBAT_REFERENCE_DIRECTIONS) {
        const page = atlas.pages[direction];
        const image = images?.[direction];
        if (page.width !== image?.naturalWidth || page.height !== image.naturalHeight) {
            throw new Error('Directional jump image mismatch');
        }
    }
    return { ...layout, images };
}
