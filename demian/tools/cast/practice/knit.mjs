import { fitHeliaRunner } from '../../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { paintHannaneh as original } from '../../../resources/js/game/rendering2d/HannanehClassic.js';
import { runnerHeadAnchor } from '../../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { paintHairLight } from '../../../resources/js/game/rendering2d/ClassicHairLight.js';
import { paintClassicActing } from '../../../resources/js/game/rendering2d/ClassicActing.js';
import { details } from '../../../resources/js/game/rendering2d/ClassicDetails.js';
import { reaction } from '../../../resources/js/game/rendering2d/HeliaExpression.js';

export * from '../../../resources/js/game/rendering2d/HannanehClassic.js';

export function paintHannaneh(ctx, pose, art) {
    if (!pose.head) return original(ctx,pose,art);
    pose=fitHeliaRunner(pose);
    const {hair:flow,cloth,swing}=details(pose,pose.still);
    original(ctx,{...pose,hair:flow,fabric:cloth,swing},art);
    const view = pose.head.view;
    ctx.save();
    ctx.scale(160/96,160/96);
    ctx.translate(...runnerHeadAnchor(pose.head,[142,168],40,27));
    ctx.rotate(pose.head.pitch);
    ctx.scale(-40/192,27/138);
    ctx.translate(-96,0);
    paintHairLight(ctx,'hannaneh',view,!pose.mirror,flow);
    if (!pose.blink && !reaction(pose.expression)) {
        paintClassicActing(ctx,'hannaneh',{ ...pose,view },!pose.mirror,flow);
    }
    ctx.restore();
}
