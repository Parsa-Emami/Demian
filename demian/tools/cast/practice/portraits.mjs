import { actor, mark, rig } from './session.mjs';
import * as standard from '../../../resources/js/ui/HeliaSelectionPortrait.js';

export * from '../../../resources/js/ui/HeliaSelectionPortrait.js';

export function galleryArt(slug) {
    const classic=standard.classicArt(slug);
    if (classic) return {...classic,tile:classic.portrait};
    const base='ensemble/cards/'+slug;
    return {
        portrait:base+'-face.webp'+__CAST_REVISION__,
        figure:base+'-figure.webp'+__CAST_REVISION__,
        tile:base+'-tile.webp'+__CAST_REVISION__,
        turnaround:'ensemble/'+slug+'.webp'+__CAST_REVISION__,
    };
}

const art=actor && galleryArt(actor.slug);

export function classicArt(slug) {
    return art && slug===rig ? art : standard.classicArt(slug);
}

export function bindCastImage(image,slug,part,preview) {
    if (!art || slug!==rig) return standard.bindCastImage(image,slug,part,preview);
    image.onerror=()=>{
        image.onerror=null;
        image.src=art.tile;
    };
    if(image.getAttribute('src')!==art[part])image.src=art[part];
}

export async function selectionPortrait(slug) {
    if (!art || slug!==rig) return standard.selectionPortrait(slug);
    const avatar=document.querySelector('[data-lobby-active-avatar]');
    const selected=document.querySelector('[data-selection-hero]');
    if (avatar?.dataset.lobbyActiveSlug===slug) avatar.dataset.lobbyActiveSlug=actor.slug;
    if (selected?.dataset.selectedSlug===slug) selected.dataset.selectedSlug=actor.slug;
    mark('portrait',actor.slug,'s');
    return art.portrait;
}
