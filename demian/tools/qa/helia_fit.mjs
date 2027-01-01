import { kineticPose } from '../../resources/js/game/rendering2d/ClassicKinetics.js';
import { fitClassicPose as reference } from '../../resources/js/game/rendering2d/HeliaJointFit.js';

export * from '../../resources/js/game/rendering2d/HeliaJointFit.js';

export function fitClassicPose(pose, classic = true) {
    const fitted = reference(pose, classic);
    if (!classic) return fitted;
    const result = kineticPose(fitted);
    if (!pose.runner) result.headFollow = pose.follow;
    return result;
}
