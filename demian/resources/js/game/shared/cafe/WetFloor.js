export const entranceWater = Object.freeze([
    { x: .41, z: -4.36, rx: 1.94, rz: 1.08 },
    { x: 1.96, z: -3.27, rx: .65, rz: .29 },
    { x: -1.32, z: -5.42, rx: .47, rz: .22 },
]);
const wetActions = new Set(['walk', 'run', 'sprint', 'land']);
const bursts = new WeakMap();
export const spillRadius = 1.35;
export const radiusX = mask => mask.rx ?? spillRadius;
export const radiusZ = mask => mask.rz ?? spillRadius;
export const inside = (mask, x, z) => ((x-mask.x)/radiusX(mask))**2 + ((z-mask.z)/radiusZ(mask))**2 < 1;

export function recordStep(actor, kind, water) {
    if (!water?.length || !wetActions.has(kind)) return false;
    const source = kind === 'land' ? null : actor.animator?.worldLocomotion?.contact;
    const point = source ?? actor.position ?? actor.group?.position;
    const time = actor.presentationTime;
    if (!point || !Number.isFinite(time)) return false;
    const { x, z } = point;
    const mask = water.find(area => inside(area,x,z));
    if (!mask) return false;
    let pool = bursts.get(actor);
    if (!pool) {
        pool = { slots: [{}, {}, {}], next: 0 };
        bursts.set(actor,pool);
    }
    if (source ? source === pool.event : pool.time === time && kind === pool.kind) return false;
    const dx = (actor.position?.x ?? x) - (actor.previousRenderPose?.x ?? x);
    const strength = kind === 'land' ? 1 : kind === 'walk' ? .4 : kind === 'sprint' ? .82 : .65;
    Object.assign(pool.slots[pool.next], { x,z,time,mask,strength,drift: Math.sign(dx)*strength });
    pool.next = (pool.next+1)%pool.slots.length;
    pool.event = source;
    pool.time = time;
    pool.kind = kind;
    return true;
}

export function splashSlots(actor) {
    return bursts.get(actor)?.slots;
}
