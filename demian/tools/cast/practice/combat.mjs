import { actor } from './session.mjs';
import { paintContour } from './contours.mjs';
import * as standard from '../../../resources/js/game/combat/ClassicCombatRenderer.js';

export * from '../../../resources/js/game/combat/ClassicCombatRenderer.js';

const frames=new WeakMap();
export function bindClassicCombatArt(pack,contours,lookup) {
    const result=standard.bindClassicCombatArt(pack,contours,lookup);
    if (!actor || contours.slug!=='helia') return result;
    for (const group of [pack,pack.directionalJump]) {
        for (const clips of Object.values(group.clips)) {
            for (const clip of Object.values(clips)) {
                for (const rect of [...clip.frames,...clip.midpoints]) {
                    if (!rect) continue;
                    const {group,direction,key,scale}=lookup(rect);
                    const [index,,dx,dy]=contours.data[group][direction][key];
                    frames.set(rect,{key,row:contours.data.joints[index],face:{
                        x:dx*scale/100,y:rect[3]+dy*scale/100,scale:scale/2.25,side:direction==='left'?-1:1,
                    }});
                }
            }
        }
    }
    return result;
}

export function drawClassicCombatFrame(ctx,sample,bodyHeight,reducedMotion=false,pitch=0) {
    const entry=frames.get(sample.rect);
    if(!entry) return standard.drawClassicCombatFrame(ctx,sample,bodyHeight,reducedMotion,pitch);
    const scale=bodyHeight/sample.bodyHeight;
    ctx.save();
    ctx.translate((sample.rect[4]-sample.pivot[0])*scale,(sample.rect[5]-sample.pivot[1])*scale);
    paintContour(ctx,entry.row,entry.face,scale,{expression:entry.key,reducedMotion,pitch});
    ctx.restore();
    return true;
}
