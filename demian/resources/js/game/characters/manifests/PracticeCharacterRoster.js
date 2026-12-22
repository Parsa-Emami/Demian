import hannaneh from '../../../../game/hannaneh-practice.json' with { type: 'json' };
import mojtaba from '../../../../game/mojtaba-practice.json' with { type: 'json' };
import rez from '../../../../game/rez-practice.json' with { type: 'json' };
import zohre from '../../../../game/zohre-practice.json' with { type: 'json' };
import animation from '../../../../game/playable-human-animation-v1.json' with { type: 'json' };
import { CLASSIC_PRACTICE_CAST, LEAD } from '../ReleaseCast.js';

const metaName = slug => `demian-${slug}-practice`;
export const PRACTICE_CHARACTERS = Object.freeze([hannaneh, rez, zohre, mojtaba].map(definition => {
    const root = `assets/characters/${definition.slug}/${definition.packDirectory ? definition.packDirectory + '/' : ''}`;
    return Object.freeze({
        ...definition,
        ...(CLASSIC_PRACTICE_CAST.includes(definition.slug) ? { releaseAfter: LEAD } : {}),
        accessories: Object.freeze(definition.accessories),
        motionFamily: definition.family,
        isDefaultActive: false,
        productionStatus: 'practice_candidate',
        locomotionStyle: 'ground-runner',
        animationContract: animation.id,
        assetManifest: root + 'manifests/character_manifest_v4-v16.json',
        selectionPortrait: root + `${definition.slug}-selection-v${definition.packVersion}.png`,
    });
}));

export function practiceCharacterMeta({ slug, artRevision }) {
    return `<meta name="${metaName(slug)}" content="${artRevision}">`;
}

export function practiceRosterFromMarkup(markup) {
    return PRACTICE_CHARACTERS.filter(character => markup.includes(practiceCharacterMeta(character)));
}

export function enabledPracticeCharacters() {
    const meta = name => globalThis.document?.querySelector?.(`meta[name="${name}"]`)?.content;
    if (meta('demian-static-release') !== 'true' || meta('demian-arcade-api') !== '') return [];
    return PRACTICE_CHARACTERS.filter(({ slug, artRevision }) => meta(metaName(slug)) === artRevision
        && (!import.meta.env?.PROD || CLASSIC_PRACTICE_CAST.includes(slug)));
}

export function practiceCharactersFor(release) {
    if (release === true) return PRACTICE_CHARACTERS;
    if (release === false) return [];
    return release ?? enabledPracticeCharacters();
}
