import { join, relative, resolve, sep } from 'node:path';
import { buildMotion } from './timeline.mjs';
import { motionCounts } from './motion-counts.mjs';

const source = resolve(import.meta.dirname, '../../resources/js');
const practice = join(import.meta.dirname, 'practice');
const skin = join(source, 'game/characters/FeaturedLook.js');
const hooks = new Map([
    ['ui/PlayerPortrait.js', ['bindPlayerPortrait']],
    ['game/rendering2d/HeliaContours.js', ['paintContour']],
    ['game/rendering2d/HeliaNocturne.js', ['drawClassicRunner', 'drawActorFrame', 'clearHeliaMaterials']],
    ['game/combat/ClassicCombatRenderer.js', ['bindClassicCombatArt', 'drawClassicCombatFrame']],
    ['game/games/dino-run/RunnerContact.js', ['runnerContact']],
    ['game/games/dino-run/ArcadeLight.js', ['runnerPatch']],
    ['game/characters/HeliaRabbit.js', ['drawHeliaRabbit']],
]);

export function lobbyLooks() {
    const prefix = '\0demian-lobby:';
    return {
        name: 'demian-lobby-looks',
        enforce: 'pre',
        resolveId(id, importer) {
            if (id === 'virtual:ensemble-counts') return prefix + 'counts';
            if (id === '../fit.mjs' && importer === join(practice, 'contours.mjs')) {
                return join(source, 'game/rendering2d/HeliaJointFit.js');
            }
            if (id === './session.mjs' && importer?.startsWith(practice + sep)) return skin;
            if (!importer?.startsWith(source + sep) || !id.startsWith('.')) return;
            const path = relative(source, resolve(importer, '..', id)).split(sep).join('/');
            if (hooks.has(path)) return prefix + path;
        },
        load(id) {
            if (!id.startsWith(prefix)) return;
            const path = id.slice(prefix.length);
            if (path === 'counts') return 'export default ' + JSON.stringify(motionCounts(buildMotion()));
            const original = JSON.stringify(join(source, path));
            return [
                'import { renderer } from ' + JSON.stringify(skin) + ';',
                'import * as native from ' + original + ';',
                'export * from ' + original + ';',
                ...hooks.get(path).map(name =>
                    `export function ${name}(...args) { return (renderer ?? native).${name}(...args); }`),
            ].join('\n');
        },
    };
}
