import { RoofCourse } from '../../../resources/js/game/games/roofline/RoofCourse.js';

export function ascent(inspect) {
    const state = new RoofCourse();
    const inputs = [];
    while (state.tick < 1100 && state.mode !== 'finish') {
        const { x, deck, mode } = state;
        const up = ['hang','mantle','ladder','wall'].includes(mode) ||
            (deck === 0 && x >= 280) || (deck === 1 && x >= 536) ||
            (deck === 5 && x >= 1450) || (deck === 6 && x >= 1720);
        const jump = [2,3,4].includes(deck) && mode === 'ground' && x > state.platforms[deck].end - 28;
        const input = { x: Number(!up), y: -Number(up), jump };
        state.step(input);
        inputs.push(input);
        inspect?.(state);
    }
    return { state, inputs };
}
