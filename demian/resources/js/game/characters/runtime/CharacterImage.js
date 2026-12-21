export default class CharacterImage {
    constructor(image) {
        this.image = image;
    }

    dispose() {
        this.image = null;
    }
}

export const browserImages = {
    load(url, accept, progress, reject) {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
            image.onload = image.onerror = null;
            accept(new CharacterImage(image));
        };
        image.onerror = error => {
            image.onload = image.onerror = null;
            reject(error);
        };
        image.src = url;
    },
};
