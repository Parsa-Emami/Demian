export const arsal = Object.freeze({ id: 'builtin-arsal', slug: 'arsal', name: 'ARSAL / ارسل', is_builtin: true });
export let actor;
export let leadName = 'هلیا';
export let label = null;
export let head;
export let renderer;
export const metrics = { world: 0, runner: 0, combat: 0, portrait: 0, last: null };

export function mark(kind, key, heading) {
    metrics[kind]++;
    metrics.last = { kind, key, heading };
}

export function displayedLook(slug) {
    return actor && slug === 'helia' ? actor.slug : slug;
}

export function setLook(bundle, image) {
    renderer?.clearHeliaMaterials();
    renderer = bundle;
    actor = bundle?.character;
    leadName = actor?.name ?? 'هلیا';
    label = actor ? arsal.name : null;
    head = image;
}
