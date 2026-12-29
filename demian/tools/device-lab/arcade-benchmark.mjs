import { DRIFT } from '../../resources/js/game/games/cafe-drift/CafeDriftModel.js';

const entry = new Map([
    ['after-hours', '[data-shift-action="confirm"]'],
    ['cafe-rush', '[data-rush-action="confirm"]'],
    ['cafe-critters', '[data-critters-dialog-action="confirm"]'],
    ['coffee-crash', '[data-coffee-dialog-action="start"]'],
    ['cafe-drift', '[data-drift-practice]'],
    ['boss-arena', '[data-boss-start]'],
]);

export const arcadeGames = [...entry.keys()];

export function steerDrift({ x, gate }, lanes = DRIFT.lanes) {
    if (!gate) return 0;
    const free = lanes.filter(lane => !gate.obstacles.some(obstacle => obstacle.x === lane));
    const closest = free.reduce((best, lane) => Math.abs(lane - x) < Math.abs(best - x) ? lane : best);
    return gate.bean !== null && Math.abs(gate.bean - x) <= 2400 ? gate.bean : closest;
}

export function arcadeProgress(sample, previous, roundStartMs) {
    const last = previous && sample.round === previous.round ? previous.activeMs : roundStartMs;
    if (!Number.isFinite(last) || !Number.isFinite(sample.activeMs)
        || sample.activeMs < last || last < (previous?.activeMs ?? 0)) throw Error('Arcade QA clock reset');
    return (previous?.playingMs ?? 0) + (sample.activeMs - last);
}

export function arcadeControls(page, cdp, gameId) {
    const activate = selector => page.locator(selector).first()[cdp ? 'tap' : 'click']({ timeout: 12000 });
    let round = 0, actions = 0, roundStartMs = 0;

    async function startRound() {
        if (round) {
            await page.evaluate(async gameId => {
                const app = window.demianGameApplication;
                if (app.activeGameId !== gameId || app.leaderboards.connected) throw Error('Unexpected Practice session');
                app.characterVisuals.setActiveSlug(app.characterVisuals.activeSlug === 'helia' ? 'hannaneh' : 'helia');
                await app.launchGame(gameId, { forceReload: true, restart: true });
            }, gameId);
        }
        await activate(entry.get(gameId));
        await page.waitForFunction(() => {
            const { activeGame: game, activeGameId: id } = window.demianGameApplication;
            if (id === 'boss-arena') return game.running && game.model.tick > 0;
            if (id === 'cafe-drift') return game.active && game.model.tick > 0;
            if (id === 'coffee-crash' || id === 'cafe-critters') return game.acceptingInput && game.model.status === 'playing';
            return game.model.status === 'running';
        });
        roundStartMs = await page.evaluate(() => window.demianGameApplication.deviceQa.session.activeMs);
        round++;
    }

    async function walk(index) {
        const [dx, dy, key] = [[30, 0, 'ArrowRight'], [0, -30, 'ArrowUp'], [-30, 0, 'ArrowLeft'],
            [0, 30, 'ArrowDown'], [-30, 0, 'ArrowLeft'], [30, 0, 'ArrowRight']][index % 6];
        if (cdp) {
            const stick = page.locator('[data-virtual-stick]').first();
            const box = await stick.boundingBox();
            if (!box?.width) throw Error('Missing arcade stick');
            const x = box.x + box.width / 2, y = box.y + box.height / 2;
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
        } else await page.keyboard.down(key);
        await page.waitForTimeout(850);
        if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.keyboard.up(key);
    }

    async function play() {
        if (gameId === 'after-hours' || gameId === 'cafe-rush') {
            await walk(actions);
        } else if (gameId === 'cafe-drift') {
            const state = await page.evaluate(() => {
                const { model, renderer, nodes } = window.demianGameApplication.activeGame;
                const box = nodes.pointer.getBoundingClientRect();
                const origin = renderer.project(0, 1).x;
                return { x: model.x, gate: model.gates[model.index], center: box.x + box.width * origin / renderer.width,
                    scale: box.width * (renderer.project(1, 1).x - origin) / renderer.width, y: box.y + box.height * .6 };
            });
            if (!state.scale) throw Error('Missing steering surface');
            const x = state.center + state.scale * steerDrift(state), y = state.y;
            if (cdp) await page.touchscreen.tap(x, y);
            else await page.mouse.click(x, y);
        } else if (gameId === 'boss-arena') {
            const [key, name] = [['j', 'light'], ['l', 'heavy'], ['c', 'dodge'], ['f', 'special'], ['Space', 'jump']][actions % 5];
            if (cdp) await activate('[data-boss-touch] [data-input-press="' + name + '"]');
            else await page.keyboard.press(key);
        } else if (gameId === 'coffee-crash') {
            const move = await page.evaluate(() => {
                const game = window.demianGameApplication.activeGame;
                return game.acceptingInput ? game.model.findMove() : null;
            });
            if (!move) return false;
            for (const cell of move) await activate('[data-coffee-cell="' + cell + '"]');
        } else {
            const selector = await page.evaluate(() => {
                const model = window.demianGameApplication.activeGame.model;
                if (model.status === 'visiting') return '[data-critters-action="next"]';
                if (model.canInvite) return '[data-critters-action="invite"]';
                const field = Object.keys(model.selection).find(key => !model.selection[key]);
                return '[data-critters-category="' + field + '"][data-critters-option="' + model.guest.setting[field] + '"]';
            });
            await activate(selector);
        }
        return true;
    }

    async function step(sample) {
        if (sample.state === 'results' || (round === 1 && sample.playingMs >= 55000)) {
            await startRound();
            return;
        }
        try {
            if (await play()) actions++;
        } catch (error) {
            if (!await page.evaluate(() => window.demianGameApplication.sessionState === 'results')) throw error;
        }
        const delay = gameId === 'cafe-drift' ? 220 : gameId === 'after-hours' || gameId === 'cafe-rush' ? 200 : 1100;
        await page.waitForTimeout(delay);
    }

    function record(sample, previous) {
        Object.assign(sample, { round, actions });
        sample.playingMs = arcadeProgress(sample, previous, roundStartMs);
    }

    return { startRound, step, record };
}
