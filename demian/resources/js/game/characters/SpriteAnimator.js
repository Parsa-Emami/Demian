import FrameAnimator from './FrameAnimator.js';

export default class SpriteAnimator extends FrameAnimator {
    adoptPlaybackFrom(previous) {
        const name = super.adoptPlaybackFrom(previous);
        this.worldLocomotion = previous?.worldLocomotion;
        return name;
    }

    applyCurrentFrame() {
        if (!this.animation) return;
        const name = this.currentFrameName();
        if (!this.atlas.frames?.[name]) throw new Error(`Frame "${name}" is not defined in the atlas.`);
        if (!Number(this.atlas.meta?.size?.w) || !Number(this.atlas.meta?.size?.h)) {
            throw new Error('Atlas meta.size is invalid.');
        }
    }
}
