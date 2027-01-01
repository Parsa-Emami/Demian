import { cpSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const files = {
    'ensemble/helia-sheet.webp': 'sources/helia-v1615/helia.webp',
    'ensemble/hannaneh-sheet.webp': 'sources/hannaneh-v17/hannaneh.webp',
};

export const lobbyArt = Object.freeze(Object.keys(files));

export function publishLobbyArt(target) {
    for (const path of lobbyArt) cpSync(join(root, files[path]), join(target, path));
}
