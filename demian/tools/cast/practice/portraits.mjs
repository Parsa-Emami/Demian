import { actor, head, picture, ready, mark } from './session.mjs';
import * as standard from '../../../resources/js/ui/HeliaSelectionPortrait.js';
import { paint } from '../paint.mjs';
import poses from 'virtual:ensemble-counts';

export * from '../../../resources/js/ui/HeliaSelectionPortrait.js';

let figure;
function illustration() {
    if (figure) return figure;
    const surface=document.createElement('canvas');
    surface.width=surface.height=720;
    const ctx=surface.getContext('2d');
    ctx.translate(360,650);
    ctx.scale(5,5);
    ctx.fillStyle='#11142375';
    ctx.beginPath();
    ctx.ellipse(0,0,34,4,0,0,Math.PI*2);
    ctx.fill();
    paint(ctx,actor,head,poses.rest);
    figure=surface.toDataURL();
    return figure;
}

export function classicArt(slug) {
    const row=standard.classicArt(slug);
    if (!actor || slug!=='helia' || !picture()) return row;
    return { ...row,portrait:picture(),figure:illustration() };
}

export function bindCastImage(image,slug,part,preview) {
    if (!actor || slug!=='helia') return standard.bindCastImage(image,slug,part,preview);
    ready.then(()=>{image.src=part==='figure'?illustration():picture();});
}

export async function selectionPortrait(slug) {
    if (!actor || slug!=='helia') return standard.selectionPortrait(slug);
    await ready;
    mark('portrait',actor.slug,'s');
    return picture();
}
