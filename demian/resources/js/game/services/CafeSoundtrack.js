/**
 * Original code-authored, royalty-free-from-external-assets melodies.
 * No music samples or streamed music are needed. Not presented as a mastered
 * soundtrack: these are small CPU-bounded adaptive procedural scores.
 *
 * A phrase is eight quarter-note steps; both voices reuse two sustained
 * WebAudio oscillators with amplitude envelopes, not a growing node graph.
 */
const phrase = (root, bpm, lead, bass, leadWave = 'triangle') =>
    Object.freeze({ root, bpm, lead: Object.freeze(lead), bass: Object.freeze(bass), leadWave });

export const CAFE_SOUNDTRACKS = Object.freeze({
    'open-world': phrase(174.61, 92,  [0, 4, 7, 4, 9, 7, 4, 2], [-12, -12, -5, -5, -7, -7, -5, -5]),
    'dino-run': phrase(196, 138,     [0, 7, 5, 9, 7, 12, 9, 5], [-12, -5, -7, -5, -12, -5, -7, -5], 'square'),
    'after-hours': phrase(146.83, 76, [0, 3, 7, 3, -2, 3, 5, 3], [-12, -12, -9, -9, -7, -7, -9, -9], 'sine'),
    'cafe-rush': phrase(220, 132,    [0, 4, 7, 11, 7, 4, 9, 7], [-12, -5, -7, -5, -12, -5, -7, -5]),
    'cafe-critters': phrase(261.63, 84, [0, 2, 7, 9, 7, 4, 2, 4], [-12, -12, -5, -5, -9, -9, -5, -5], 'sine'),
    'coffee-crash': phrase(233.08, 112, [0, 5, 7, 12, 10, 7, 5, 2], [-12, -7, -5, -7, -12, -7, -5, -7]),
    'cafe-drift': phrase(207.65, 126, [0, 3, 7, 10, 7, 5, 3, 7], [-12, -7, -5, -7, -12, -7, -5, -7], 'square'),
});

const variations = {
    'open-world': [[0, 4, 7, 9, 12, 9, 7, 4], [5, 9, 12, 14, 11, 7, 5, 2], [4, 7, 9, 4, 2, 7, 4, 0]],
    'dino-run': [[0, 7, 12, 9, 7, 5, 4, 7], [5, 9, 12, 14, 12, 7, 9, 5], [7, 12, 9, 7, 4, 2, 7, 0]],
    'after-hours': [[0, 3, 5, 3, 0, -2, -5, -2], [-5, -2, 3, 7, 8, 7, 3, 0], [5, 3, 0, -2, 3, 2, -2, 0]],
    'cafe-rush': [[0, 4, 7, 9, 11, 12, 9, 7], [5, 9, 12, 9, 7, 11, 14, 11], [12, 9, 7, 4, 5, 4, 2, 0]],
    'cafe-critters': [[0, 4, 7, 4, 9, 7, 2, 0], [5, 7, 9, 12, 9, 4, 7, 2], [4, 2, 4, 7, 9, 7, 2, 0]],
    'coffee-crash': [[0, 7, 10, 12, 7, 5, 2, 5], [5, 9, 12, 10, 7, 10, 14, 12], [10, 7, 5, 2, 5, 7, 2, 0]],
    'cafe-drift': [[0, 3, 7, 12, 10, 7, 5, 3], [5, 8, 12, 15, 14, 10, 7, 5], [7, 10, 7, 3, 5, 3, 2, 0]],
};
const bridge = [-7, -7, 0, -7, -5, -5, 2, -5];
const cadence = [-12, -5, -12, -5, -7, -5, -5, -12];

export function cafeMusicFrame(gameId, step = 0) {
    if (!Object.hasOwn(CAFE_SOUNDTRACKS, gameId)) return null;
    const scene = CAFE_SOUNDTRACKS[gameId];
    const beat = Number.isSafeInteger(step) && step >= 0 ? step % 32 : 0;
    const part = Math.floor(beat / 8);
    const index = beat % 8;
    const lead = part ? variations[gameId][part - 1] : scene.lead;
    const bass = part === 2 ? bridge : part === 3 ? cadence : scene.bass;
    const rest = beat === 15 || (beat === 21 && scene.bpm < 100);
    const hz = interval => scene.root * 2 ** (interval / 12);
    return Object.freeze({
        beatSeconds: 60 / scene.bpm,
        leadHz: hz(lead[index]),
        bassHz: hz(bass[index]),
        leadWave: scene.leadWave,
        accent: rest ? 0 : index % 4 === 0 ? 1 : part === 2 ? .9 : .74,
        sustain: beat === 31 ? .84 : scene.bpm > 120 && index % 2 ? .22 : .53,
    });
}
