import { actor, head, mark } from './session.mjs';
import { paint } from '../paint.mjs';
import { dress } from '../poses.mjs';
import { paintContour as original, decodeContour } from '../../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose, projectArenaPose } from '../../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { fitClassicPose } from '../../../resources/js/game/rendering2d/HeliaJointFit.js';
import counts from 'virtual:ensemble-counts';

export { decodeContour };
export function paintContour(ctx,row,face,factor,combat,world) {
    if (!actor || (!world && !combat)) return original(ctx,row,face,factor,combat,world);
    if (!head.naturalWidth) return;
    const source=decodeContour(row);
    if (combat?.pitch && !combat.reducedMotion) source.angle+=combat.pitch*face.side;
    const pose=world?projectWorldPose(source,world.name,world.lateral):projectArenaPose(source,combat.expression);
    const scale=face.scale*2.25*factor;
    ctx.save();
    ctx.translate(face.x*factor,face.y*factor);
    ctx.scale(face.side*scale,scale);
    world?.refine?.(pose);
    pose.still=!!(world?.reducedMotion || combat?.reducedMotion);
    if (combat) pose.expression=combat.expression;
    if (pose.still) pose.flutter=pose.follow=0;
    const key=world?.name ?? combat.expression;
    const family=world?'world':'combat';
    const progress=combat ? counts.combat[key] : pose.phase/(counts.world[pose.actionKey ?? pose.action] ?? 1);
    const p=dress(fitClassicPose(pose),key,Math.min(1,progress ?? 0));
    ctx.scale(p.side,1);
    paint(ctx,actor,head,p);
    ctx.restore();
    mark(family,key,p.heading);
}
