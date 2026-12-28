export const RALLY_KEYS = Object.freeze([
    'noise', 'normals', 'roughness', 'occlusion', 'sky', 'shadows',
    'reflection', 'scattering', 'particles', 'volumetric', 'motion', 'grade',
]);

const storageKey = 'demian.graphics.rally.v1';
const bits = new Map(RALLY_KEYS.map((key, index) => [key, 1 << index]));
const all = (1 << RALLY_KEYS.length) - 1;
let revision = 0;
const gradeListeners = new Set();

export function watchGrade(listener) {
    gradeListeners.add(listener);
    listener(rallyOn('grade'));
    return () => gradeListeners.delete(listener);
}

function initial() {
    const params = new URLSearchParams(globalThis.location?.search);
    if (params.get('city') === 'off' || params.get('rally') === 'off') return 0;
    try {
        const value = globalThis.localStorage?.getItem(storageKey);
        if (value && /^\d+$/.test(value) && Number(value) <= all) return Number(value);
    } catch {}
    return all;
}

let mask = initial();

function bit(key) {
    const flag = bits.get(key);
    if (!flag) throw new RangeError('Unknown lighting effect ' + key);
    return flag;
}

function apply(value) {
    if (mask === value) return false;
    const gradeChanged = (mask ^ value) & bit('grade');
    mask = value;
    revision++;
    try { globalThis.localStorage?.setItem(storageKey, String(mask)); } catch {}
    if (gradeChanged) for (const listener of gradeListeners) listener(rallyOn('grade'));
    return true;
}

export const rallyOn = key => (mask & bit(key)) !== 0;
export const rallyRevision = () => revision;
export const setAllRallyEffects = enabled => apply(enabled ? all : 0);
export const setRallyEffect = (key, enabled) => apply(enabled ? mask | bit(key) : mask & ~bit(key));
