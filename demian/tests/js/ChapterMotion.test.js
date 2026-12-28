import test from 'node:test';
import assert from 'node:assert/strict';
import ChapterMotion from '../../resources/js/game/shell/ChapterMotion.js';
import BaseScreen from '../../resources/js/game/shell/screens/BaseScreen.js';

function setup() {
    const dataset = { activeGame: 'coffee-crash', shellScreen: 'none', motion: 'full' };
    const clips = [];
    const edges = new Set();
    function animate(frames, options) {
        const { promise: finished, resolve, reject } = Promise.withResolvers();
        const clip = { finished, frames, options, finish: resolve, cancel() {
            this.cancelled = true;
            reject(new Error('interrupted'));
        } };
        clips.push(clip);
        return clip;
    }
    const ownerDocument = Object.assign(new EventTarget(), {
        createElement: () => ({
            dataset: {}, animate,
            setAttribute(key, value) { this[key] = value; },
            remove() { edges.delete(this); },
        }),
    });
    const host = { ownerDocument, append: edge => edges.add(edge), animate };
    const motion = new ChapterMotion({ dataset }, host);
    return { clips, dataset, edges, host, motion, ownerDocument };
}

test('screen entry and dismissal do not await decorative clips or animate a launch button', async () => {
    const { host, motion, clips } = setup();
    const element = {
        dataset: {},
        setAttribute() {},
        querySelectorAll: selector => selector === '.demian-game__art' ? Array(8).fill(host) : [],
    };
    const selection = new BaseScreen({ element, id: 'game-selection' });
    selection.chapterMotion = motion;
    await selection.open();
    assert.equal(element.dataset.screenState, 'active');
    assert.equal(clips.length, 8);
    assert.ok(clips.every(({ options }) => options.duration + options.delay < 500 && options.fill === 'backwards'));
    await selection.close();
    assert.ok(clips.every(clip => clip.cancelled));
    assert.equal(element.hidden, true);
    assert.equal(motion.active.size, 0);
});

test('rapid screen changes remove only their own edges, even when cancellation settles late', async () => {
    const { clips, dataset, edges, motion } = setup();
    motion.reveal('open-world');
    assert.equal(edges.size, 0);
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 2);
    for (const edge of edges) {
        assert.equal(edge['aria-hidden'], 'true');
        assert.equal(edge.inert, true);
        assert.equal(edge.dataset.uiLayer, 'local-base');
    }
    motion.reveal(dataset.activeGame, true);
    await Promise.resolve();
    assert.equal(edges.size, 2);
    assert.ok(clips.slice(0, 2).every(clip => clip.cancelled));
    assert.ok(clips[2].options.duration < clips[0].options.duration);
    clips[2].finish();
    clips[3].cancel();
    await Promise.resolve();
    assert.equal(motion.active.size, 0);
    assert.equal(edges.size, 0);
    dataset.shellScreen = 'results';
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
});

test('motion changes, visibility changes and disposal remove all pending decorations', () => {
    const { dataset, edges, motion, ownerDocument } = setup();
    motion.reveal(dataset.activeGame);
    dataset.motion = 'reduced';
    motion.checkPreference();
    assert.equal(edges.size, 0);
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
    dataset.motion = 'full';
    dataset.qualityPreference = 'performance';
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
    dataset.qualityPreference = 'high';
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 2);
    ownerDocument.hidden = true;
    ownerDocument.dispatchEvent(new Event('visibilitychange'));
    assert.equal(edges.size, 0);
    ownerDocument.hidden = false;
    motion.reveal(dataset.activeGame);
    motion.dispose();
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
});

test('unsupported or rejected animation requests leave the static layout intact', () => {
    const { motion, dataset, host, edges, ownerDocument } = setup();
    ownerDocument.createElement = () => ({
        dataset: {}, setAttribute() {}, remove() { edges.delete(this); },
        animate() { throw new Error('unsupported'); },
    });
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
    ownerDocument.createElement = () => ({
        dataset: {}, setAttribute() {}, remove() { edges.delete(this); },
        animate: () => ({}),
    });
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
    delete host.animate;
    motion.reveal(dataset.activeGame);
    assert.equal(edges.size, 0);
});
