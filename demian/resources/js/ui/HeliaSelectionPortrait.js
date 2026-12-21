export const HELIA_PORTRAIT = 'assets/lobby/helia/portrait.webp';
export const HELIA_FIGURE = 'assets/lobby/helia/nocturne.webp';

let portrait;

export function heliaSelectionPortrait() {
    if (!portrait) {
        const image = new Image();
        image.src = HELIA_PORTRAIT;
        portrait = image.decode().then(() => image.src).catch(() => {
            portrait = null;
            return null;
        });
    }
    return portrait;
}
