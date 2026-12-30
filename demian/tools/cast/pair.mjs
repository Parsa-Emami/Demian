import { paintContour, decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { drawClassicRunner } from '../../resources/js/game/rendering2d/HeliaNocturne.js';
import { runnerContact } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import { paintHannanehContour } from '../../resources/js/game/rendering2d/HannanehClassic.js';
import { paintHannaneh } from './practice/knit.mjs';

export function paintReference(ctx, slug, art, motion, clip, pose, runner) {
    const { data } = motion;
    const { key, side, x, y, still } = pose;
    const helia = slug === 'helia';
    if (pose.runner) {
        if (helia) {
            const avatar = { slug, atlas:{ classicRunner:art }, texture:{ image:runner.image } };
            const grounded = !['jump','takeoff','fall','hop','hover'].includes(clip.name);
            const contact = 160 * runnerContact(key,grounded);
            drawClassicRunner(ctx,avatar,runner.frames[key],key,-80,-150.4+contact,160,160,clip.name,still);
        } else {
            ctx.save();
            ctx.scale(side,1);
            paintHannaneh(ctx,pose,art);
            ctx.restore();
        }
        return;
    }
    const face = { x, y, scale:1/2.25, side };
    let row, world, combat;
    if (clip.group==='world') {
        row = data.joints[data.world[key]];
        const lateral = data.joints[data.world[key.replace(/^world_[a-z]+_/,'world_e_')]];
        world = { name:key, lateral, art, reducedMotion:still };
    } else {
        const [dir,expression] = key.split('/');
        row = data.joints[data[clip.family][dir][expression][0]];
        combat = { expression, art, reducedMotion:still };
    }
    if (helia) paintContour(ctx,row,face,1,combat,world);
    else paintHannanehContour(ctx,decodeContour(row),face,1,combat,world);
}
