import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeTile, paintRunnerEdge } from '../../resources/js/game/games/dino-run/RunnerEdge.js';

test('directional light reuses at most forty isolated masks per selected sheet and follows the original contact', () => {
    const cache = new Map(), image = { naturalWidth: 2688 };
    let creates = 0;
    const create = () => {
        creates++;
        return { getContext: () => ({ save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {},
            createLinearGradient() { return { addColorStop() {} }; } }) };
    };
    for (let i=0;i<174;i++) {
        const args = [cache, image, i % 14 * 192, Math.floor(i / 14) * 192, create];
        assert.equal(edgeTile(...args), edgeTile(...args));
    }
    assert.equal(creates, 40);
    const state = { sheets: [null, image], values: [1, 28, 93, 72, 72, 960, 2304], edges: cache };
    const seen = [];
    const ctx = {drawImage: (...args) => seen.push(args.slice(1))};
    for (const options of [{tier:'performance'},{reducedMotion:true},{tier:'high'}]) {
        paintRunnerEdge(ctx, state, 0, .125, options);
    }
    assert.deepEqual(seen, [[28, 93.125, 72, 72]]);
});
