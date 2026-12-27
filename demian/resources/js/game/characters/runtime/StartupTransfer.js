import { classicTexture, HELIA_CLASSIC_INTEGRITY, useCompactWorldEntry } from '../HeliaStarlight.js';
import { practiceAtlasPin } from './PracticeAtlas.js';

const source = 'sha256-H0e5PvKEbnL/JyGfVePaR9OIJ7aINne0jsGKkw9v5gg=';
export const HELIA_RUNNER_HEAD = 'assets/transfer/helia-runner-5d197559.webp';
export const HELIA_RUNNER_HEAD_INTEGRITY = 'sha256-XRl1WaVgUvBbGmBPYgA1b/jWVYSSSBm0fsa8yk6mYtA=';
let runner;

export function compactWorldTransfer({ background, slowStart }) {
    if (!background && useCompactWorldEntry()) return true;
    return Boolean(slowStart && practiceAtlasPin('helia-world', 'contours') && practiceAtlasPin('helia-world', 'entry'));
}

async function fetchHead() {
    const response = await fetch(new URL(HELIA_RUNNER_HEAD, document.baseURI), {
        integrity: HELIA_RUNNER_HEAD_INTEGRITY, credentials: 'same-origin',
    });
    if (!response.ok) throw Error('Runner transfer unavailable');
    const url = URL.createObjectURL(await response.blob());
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.naturalWidth !== 1920 || image.naturalHeight !== 800) throw Error('Invalid runner transfer');
        return image;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function runnerHeadTexture() {
    if (HELIA_CLASSIC_INTEGRITY !== source || globalThis.navigator?.onLine === false) return classicTexture();
    return runner ??= fetchHead().catch(() => classicTexture()).catch(error => {
        runner = null;
        throw error;
    });
}
