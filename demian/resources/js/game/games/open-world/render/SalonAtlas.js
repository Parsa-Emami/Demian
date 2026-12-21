import { paint } from './SalonCanvas.js';

const frames = {
    walnut: ['mosaic', 1254, 2, 2, 621, 620],
    ceramic: ['mosaic', 1254, 630, 2, 622, 620],
    rug: ['mosaic', 1254, 2, 628, 621, 623],
    orrery: ['mosaic', 1254, 629, 629, 623, 623],
    arch: ['arcade', 1921, 170, 0, 1582, 422],
    shelves: ['arcade', 1921, 4, 427, 1913, 391],
    bookcase: ['arcade', 1921, 521, 450, 469, 368],
    case: ['counterwork', 1254, 172, 5, 272, 617],
    espresso: ['counterwork', 1254, 670, 1, 543, 617],
    basin: ['counterwork', 1254, 1, 637, 625, 616],
    lamp: ['counterwork', 1254, 787, 640, 336, 604],
    dining: ['banquette', 1254, 8, 0, 601, 602],
    armchair: ['banquette', 1254, 710, 0, 455, 608],
    sofa: ['banquette', 1254, 151, 606, 352, 647],
    coffee: ['banquette', 1254, 734, 622, 407, 624],
    reading: ['salon', 1254, 15, 11, 568, 1232],
    counter: ['salon', 1254, 592, 10, 659, 461],
    tree: ['salon', 1254, 590, 478, 661, 738],
    garland: ['loggia', 1536, 0, 510, 1536, 514],
    rail: ['loggia', 1536, 0, 0, 1536, 506],
};

export const SALON_ATLAS = Object.freeze(Object.fromEntries(Object.entries(frames)
    .map(([name, [asset, ...crop]]) => [name, Object.freeze({ asset, crop: Object.freeze(crop) })])));

export function stamp(ctx, images, name, x, y, width, height) {
    const { asset, crop } = SALON_ATLAS[name];
    paint(ctx, images.get(asset), crop, x, y, width, height);
}
