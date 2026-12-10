import definition from '../../../../game/hannaneh-practice.json' with { type: 'json' };
import animation from '../../../../game/playable-human-animation-v1.json' with { type: 'json' };

const root = 'assets/characters/' + definition.slug + '/';
const metaName = 'demian-hannaneh-practice';
export const HANNANEH_PRACTICE_META = `<meta name="${metaName}" content="${definition.artRevision}">`;
export const HANNANEH_PRACTICE = Object.freeze({
    ...definition,
    accessories: Object.freeze(definition.accessories),
    motionFamily: definition.family,
    isDefaultActive: false,
    productionStatus: 'practice_candidate',
    locomotionStyle: 'ground-runner',
    animationContract: animation.id,
    assetManifest: root + 'manifests/character_manifest_v4-v16.json',
    selectionPortrait: root + `hannaneh-selection-v${definition.packVersion}.png`,
});

export function isHannanehPractice() {
    const meta = name => globalThis.document?.querySelector?.(`meta[name="${name}"]`)?.content;
    return meta(metaName) === HANNANEH_PRACTICE.artRevision
        && meta('demian-static-release') === 'true'
        && meta('demian-arcade-api') === '';
}
