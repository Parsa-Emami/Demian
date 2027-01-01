import { subjects } from './released-subjects.mjs';
import { cpSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const files = {
    'ensemble/helia-sheet.webp': 'sources/helia-v1615/helia.webp',
    'ensemble/hannaneh-sheet.webp': 'sources/hannaneh-v17/hannaneh.webp',
    'ensemble/arsal-sheet.webp': 'sources/arsal-v17/arsal.webp',
    'ensemble/arsal.webp': subjects.find(actor => actor.slug === 'arsal').source,
    ...Object.fromEntries(['face', 'figure', 'tile'].map(part => [
        'ensemble/cards/arsal-' + part + '.webp', 'sources/arsal-v17/lobby/arsal-' + part + '.webp',
    ])),
};

export const lobbyArt = Object.freeze(Object.keys(files));

export function publishLobbyArt(target) {
    for (const path of lobbyArt) cpSync(join(root, files[path]), join(target, path));
}

export function cardSource(name) {
    const source = files['ensemble/cards/' + name];
    return source ? join(root, source) : join(import.meta.dirname, 'cards', name);
}
