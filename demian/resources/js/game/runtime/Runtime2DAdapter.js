import { INPUT_CONTEXTS } from '../input/InputContexts.js';
import { Runtime2D } from './d2d/Runtime2D.js';

const required = {
    input: ['poll', 'snapshot', 'setContext'],
    rendererService: ['isAvailable', 'logicalDimensions', 'beginFrame', 'present'],
    collision: ['createScope', 'moveCircle', 'queryCircle', 'raycast'],
    navigation: ['createScope', 'createGrid'],
    characterVisuals: ['loadPack', 'releaseInactivePacks', 'cancelBackgroundLoads'],
};

export function connectRuntime2D(services) {
    for (const [port, methods] of Object.entries(required)) {
        for (const method of methods) {
            if (typeof services[port]?.[method] !== 'function') {
                throw new TypeError('Missing 2D service ' + port + '.' + method);
            }
        }
    }
    const { registry, input } = services;
    const runtime = new Runtime2D(registry.list(), INPUT_CONTEXTS, 'shared-canvas2d-pixel');
    const inputRouter = {
        poll: () => input.poll(),
        snapshot: options => runtime.sample(input.contextName, input.snapshot(options)),
    };
    return { runtime, inputRouter };
}
