import { after } from 'node:test';
import hannaneh from '../../../resources/game/hannaneh-practice.json' with { type: 'json' };

const previous = globalThis.document;
const tags = {
    'demian-static-release': 'true',
    'demian-arcade-api': '',
    'demian-hannaneh-practice': hannaneh.artRevision,
    'demian-helia-classic': '17.0',
};
globalThis.document = {
    querySelector(selector) {
        const name = selector.match(/^meta\[name="([^"]+)"\]$/)?.[1];
        return Object.hasOwn(tags, name) ? { content: tags[name] } : null;
    },
};
after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
});
