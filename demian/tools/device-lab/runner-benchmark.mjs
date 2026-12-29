import seededRandom from '../../resources/js/game/shared/random/seededRandom.js';
import { encounterInput, nextEncounterTick, nextRunnerEncounter } from '../../resources/js/game/games/dino-run/RunnerUltimateCourse.js';
import { ULTIMATE_RULES } from '../../resources/js/game/games/dino-run/RunnerUltimateRules.js';

export const runnerSeed = 127;

export function runnerRoute() {
    const random = seededRandom(runnerSeed);
    const route = [];
    let previousKind, sequence = 0, key = null;
    let anchor = ULTIMATE_RULES.leadTicks;
    while (anchor < 45 * ULTIMATE_RULES.tickRate) {
        const encounter = nextRunnerEncounter(anchor, random, previousKind);
        previousKind = encounter.kind;
        const next = nextEncounterTick(anchor, random, previousKind, ++sequence);
        for (let tick = anchor - 18; tick < next - 18; tick++) {
            const input = encounterInput(encounter, tick, encounter.witnessOffset);
            const action = input.jumpHeld ? 'jump' : input.duck || input.fastFall ? 'duck' : null;
            if (key !== action) route.push({ tick, key: action });
            key = action;
        }
        anchor = next;
    }
    if (key) route.push({ tick: anchor - 18, key: null });
    return route;
}

export function runnerProgress(sample, previous, seconds) {
    const resumed = previous?.state === 'results';
    const advance = sample.tick - (resumed ? 0 : previous?.tick ?? 0);
    if (!Number.isSafeInteger(advance) || advance < 0) throw Error('Unexpected runner clock reset');
    const runningTicks = (previous?.runningTicks ?? 0) + advance;
    const runningSeconds = runningTicks / ULTIMATE_RULES.tickRate;
    return { runningTicks, runningSeconds, remaining: seconds - Math.min(runningSeconds, sample.activeMs / 1000) };
}

export function runnerControls(page, cdp) {
    const route = runnerRoute();
    const keys = { jump: 'Space', duck: 'ArrowDown' };
    const points = {};
    let held, cursor = 0;

    async function press(key) {
        if (held) {
            if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            else await page.keyboard.up(keys[held]);
        }
        held = key;
        if (!key) return;
        if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[key]] });
        else await page.keyboard.down(keys[key]);
    }

    async function startRound() {
        cursor = 0;
        const ready = page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]');
        if (cdp) await ready.tap();
        else await ready.click();
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.status === 'running');
        if (!cdp) return;
        for (const key of Object.keys(keys)) {
            const rect = await page.locator('.runner-controls__' + key).boundingBox();
            if (!rect?.width || !rect.height) throw Error('Missing touch control ' + key);
            points[key] = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        }
    }

    async function nextRound() {
        await press(null);
        await page.evaluate(async seed => {
            const app = window.demianGameApplication;
            const game = app.activeGame;
            if (app.sessionState !== 'results' || game.model.status !== 'over') throw Error('Missing Dino Run result');
            const slug = game.avatar.slug === 'helia' ? 'hannaneh' : 'helia';
            await game.selectCharacter(slug);
            await app.launchGame('dino-run', { seed, restart: true });
            if (game.avatar.slug !== slug || game.model.status !== 'ready') throw Error('Runner restart failed');
        }, runnerSeed);
        await startRound();
    }

    async function playUntil(activeMs) {
        for (;;) {
            const action = route[cursor];
            const tick = action ? action.tick - 3 : Infinity;
            const handle = await page.waitForFunction(({ tick, activeMs }) => {
                const app = window.demianGameApplication;
                if (app.deviceQa.session.activeMs >= activeMs) return 'sample';
                if (app.sessionState === 'results') return 'over';
                if (app.activeGame.model.tick >= tick) return 'input';
            }, { tick, activeMs }, { timeout: 15000 });
            const reason = await handle.jsonValue();
            if (reason === 'input') await press(route[cursor++].key);
            if (reason === 'over') await press(null);
            await handle.dispose();
            if (reason !== 'input') return;
        }
    }
    return { startRound, nextRound, playUntil, release: () => press(null) };
}
