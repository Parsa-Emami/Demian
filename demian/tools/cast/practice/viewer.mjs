import { showClassicCharacter as show } from '../../../resources/js/ui/ClassicCharacterViewer.js';
import { actor, ready, rig } from './session.mjs';

export async function showClassicCharacter(dialog, visuals, settings, slug, name) {
    if (!actor || slug!==rig) return show(dialog,visuals,settings,slug,name);
    await ready;
    if (!dialog.open) return;
    const session=show(dialog,visuals,settings,slug,name);
    dialog.querySelector('h2 small').textContent=actor.slug.toUpperCase();
    return session;
}
