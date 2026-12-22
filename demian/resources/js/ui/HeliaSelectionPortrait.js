export const HELIA_PORTRAIT = 'assets/classic/helia/17.0/portrait.webp';
export const HELIA_FIGURE = 'assets/classic/helia/17.0/nocturne.webp';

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
