import CanvasCharacterAvatar from '../../../characters/CanvasCharacterAvatar.js';
import { pishiAssetPath } from '../../../characters/CharacterVisualContract.js';
import GroundCompanion from './GroundCompanion.js';

export default class PishiCompanion extends GroundCompanion {
    async load(signal) {
        const url = new URL(pishiAssetPath('atlas.json'), document.baseURI);
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error('Pishi atlas could not be loaded');
        const atlas = await response.json();
        const imageUrl = new URL(atlas.meta.image, url);
        imageUrl.searchParams.set('sprite_rev', atlas.meta.imageRevision);
        const image = new Image();
        image.src = imageUrl.href;
        await image.decode();
        if (signal.aborted || !this.position) return;
        this.avatar = new CanvasCharacterAvatar({ slug: atlas.meta.slug, atlas, image });
        this.avatar.sync({ position: this.position, forward: this.forward, speed: 0, motionState: 'idle' });
    }

    relocated() {
        this.avatar?.sync({ position: this.position, forward: this.forward, speed: 0, motionState: 'idle' });
    }

    afterStep(speed, travelledDistance, deltaTime) {
        this.avatar?.sync({ position: this.position, forward: this.forward, speed,
            travelledDistance, motionState: speed > 3.4 ? 'run' : speed > 0 ? 'walk' : 'idle' }, deltaTime);
    }
}
