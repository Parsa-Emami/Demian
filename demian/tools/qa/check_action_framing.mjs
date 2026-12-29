import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

async function saveAtEntrance() {
    const app = window.demianGameApplication, game = app.activeGame;
    app.runtime.pause({ notifyGame: false });
    game.characterManager.setPosition({ x: 1.625, z: -4.68 });
    game.setCameraMode('FOLLOW', { immediate: true, resetZoom: true });
    const focus = game.pixelRenderer.attention;
    let offset = 0, events = 0;
    for (let i = 0; i < 44; i++) {
        game.fixedUpdate(1 / 60, { x: i < 10 ? -1 : 1, z: 0, interact: i === 6 });
        if (i === 6) await Promise.resolve();
        game.render(1, 1 / 60);
        offset = Math.max(offset, Math.hypot(focus.dx, focus.dz));
        events = Math.max(events, focus.events.length);
    }
    return { point: game.savePoints.lastSavePointId, offset, events, pending: focus.events.length };
}

async function jumpAndSlide() {
    const app = window.demianGameApplication, game = app.activeGame;
    app.runtime.pause({ notifyGame: false });
    await game.startSession({ seed: 271 });
    game.resize();
    const model = game.model, renderer = game.caspian ?? game.environment, draw = renderer.draw;
    const offsets = [], floors = new Set(), trace = [];
    let landings = 0;
    model.course = [];
    model.nextEncounter = Infinity;
    renderer.draw = function (...args) {
        const view = game.caspian ? args[4] : args[1];
        const matrix = args[0].getTransform();
        floors.add(view.ground);
        offsets.push(view.ground - game.ground + matrix.f / matrix.d);
        const result = draw.apply(this, args);
        if (!result) throw new Error('Runner renderer failed');
        return result;
    };
    try {
        for (let i = 0; i < 106; i++) {
            game.fixedUpdate(1 / 60, { jump: i === 0 || i === 15, jumpHeld: i < 30, duck: i >= 65 && i < 90 });
            if (i % 5 === 0) game.render(1);
            if (game.landing?.tick === model.tick) landings++;
            trace.push([model.tick, model.y, model.distance, model.score, model.playerBounds(), model.status]);
        }
    } finally {
        renderer.draw = draw;
    }
    return { trace, landings, floors: floors.size, offsets, caspian: !!game.caspian?.active };
}

function playBoard() {
    const app = window.demianGameApplication, game = app.activeGame;
    app.runtime.pause({ notifyGame: false });
    const { ui, model } = game;
    const moves = model.moves;
    const counts = { swap: 0, fall: 0, reverse: 0 };
    const play = (pair, invalid) => {
        game.swap(...pair);
        for (let i = 0; ui.blocked && i < 200; i++) {
            game.fixedUpdate(1);
            for (const animation of ui.hud.getAnimations({ subtree: true })) {
                if (!animation.effect?.target?.classList.contains('coffee-motion')) continue;
                if (animation.effect.getTiming().duration === 160) counts[invalid ? 'reverse' : 'swap']++;
                if (animation.effect.getTiming().duration === 208) counts.fall++;
                animation.finish();
            }
        }
        if (!game.acceptingInput) throw new Error('Board did not settle');
    };
    const same = model.board.findIndex((tile, i) => i % 7 !== 6 && tile.type === model.board[i + 1].type);
    if (same >= 0) play([same, same + 1], true);
    play(model.findMove(), false);
    return { ...counts, invalid: same >= 0, used: moves - model.moves, score: model.score };
}

function setTable() {
    const app = window.demianGameApplication, game = app.activeGame;
    app.runtime.pause({ notifyGame: false });
    const { ui, model } = game;
    const { food, decor, light } = model.guest.setting;
    game.choose('food', food);
    const item = ui.nodes['table-food'].firstElementChild;
    const name = getComputedStyle(item).animationName;
    game.choose('decor', decor);
    game.choose('light', light);
    ui.buttons.invite.click();
    return { name, preserved: ui.nodes['table-food'].firstElementChild === item, status: model.status };
}

async function observe(browser, origin, slug, reduced, classic) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
        hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.addInitScript(id => localStorage.setItem('demian.character.slug.v1', id), slug);
        await page.goto(origin + (classic ? '#runner=classic' : ''));
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(motion => window.demianGameApplication.settings.update({ quality: 'high', finish: 'cinema', motion }),
            reduced ? 'reduced' : 'full');
        async function sample(id, run, start) {
            await page.evaluate(game => window.demianGameApplication.launchGame(game, { seed: 271 }), id);
            assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), slug);
            if (start) {
                await page.locator(start).first().tap();
                await page.waitForFunction(() => window.demianGameApplication.activeGame.acceptingInput);
            }
            if (id === 'open-world') await page.waitForFunction(() => window.demianGameApplication.activeGame.pixelRenderer.garden.salonReady);
            if (id === 'dino-run' && !classic) await page.waitForFunction(() => window.demianGameApplication.activeGame.caspian?.active);
            const result = await page.evaluate(run);
            await page.evaluate(() => window.demianGameApplication.showMenu());
            await page.waitForFunction(() => window.demianGameApplication.sessionState === 'menu');
            return result;
        }
        const world = await sample('open-world', saveAtEntrance);
        assert.ok(world.point);
        assert.equal(world.pending, 0);
        assert.equal(world.events, reduced ? 0 : 1);
        assert.ok(reduced ? world.offset === 0 : world.offset > 0 && world.offset <= .48);
        const runner = await sample('dino-run', jumpAndSlide);
        assert.equal(runner.caspian, !classic);
        assert.equal(runner.landings, 1);
        assert.equal(runner.floors, 1);
        assert.equal(runner.offsets.at(-1), 0);
        const peak = Math.max(...runner.offsets);
        assert.ok(reduced ? peak === 0 : peak > 0 && peak <= 844 * .045);
        const puzzle = await sample('coffee-crash', playBoard, '[data-coffee-dialog-action="start"]');
        assert.equal(puzzle.used, 1);
        assert.ok(puzzle.score > 0);
        assert.equal(puzzle.swap, reduced ? 0 : 2);
        if (puzzle.invalid) assert.equal(puzzle.reverse, reduced ? 0 : 4);
        assert.ok(reduced ? puzzle.fall === 0 : puzzle.fall > 0);
        const table = await sample('cafe-critters', setTable, '[data-critters-dialog-action="confirm"]');
        assert.deepEqual(table, { name: reduced ? 'none' : 'critters-set-down', preserved: true, status: 'visiting' });
        assert.deepEqual(errors, []);
        console.log(slug, classic ? 'classic' : 'Caspian', reduced ? 'reduced' : 'full', { world, peak, puzzle, table });
        return runner.trace;
    } finally {
        await page.close();
    }
}

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../_site')));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const engine = { chromium, webkit }[process.env.DEMIAN_QA_ENGINE ?? 'chromium'];
    const browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
    try {
        const normal = await observe(browser, origin, 'helia', false, false);
        assert.deepEqual(await observe(browser, origin, 'hannaneh', false, true), normal);
        assert.deepEqual(await observe(browser, origin, 'helia', true, false), normal);
    } finally {
        await browser.close();
    }
} finally {
    server.close();
}
