import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { CAFE_CHARACTER_SPAWNS, CAFE_WALKTHROUGH_ROUTE } from '../../resources/js/game/shared/cafe/CafeWalkthroughScene.js';

const [before, after] = process.argv.slice(2);
assert(before && after && before !== after, 'Pass separate reference and candidate practice URLs');

function sample(points) {
    const game = window.demianGameApplication.activeGame;
    const grid = game.navigationGrid;
    const geometry = game.staticColliders.map(({ id, aabb, layer, mask, userData }) =>
        [id, aabb, layer, mask, userData.kind]);
    const cells = Array.from(grid.cells);
    const routes = [];
    const destinations = [...points, ...game.manifest.savePoints.map(point => point.position)];
    for (const smooth of [false, true]) {
        for (const point of destinations) {
            routes.push(grid.findPath(game.manifest.spawn, point, { smooth }));
            routes.push(grid.findPath(point, game.manifest.spawn, { smooth }));
        }
    }
    const scope = new game.collisionScope.world.constructor().createScope('probe');
    const moves = [];
    const blocked = [];
    try {
        for (const { id, position, halfExtents, layer, mask } of game.staticColliders) {
            scope.addStaticAabb(id, position, halfExtents, { layer, mask });
        }
        const radius = game.characterManager.characterRadius;
        scope.addDynamicCircle('actor', game.manifest.spawn, radius);
        for (const point of destinations) {
            for (let i = 0; i < 8; i++) {
                const angle = i * Math.PI / 4;
                const target = { x: point.x + Math.cos(angle) * 6, z: point.z + Math.sin(angle) * 6 };
                scope.sync('actor', point);
                const result = scope.moveCircle('actor', target, { maxSubstep: radius * .45 });
                moves.push([result.position, result.delta, result.blockedX, result.blockedZ,
                    result.collisions.map(hit => hit.collider.id)]);
            }
            grid.setDynamicBlocker('parity', { position: point, radius });
            const cell = grid.worldToCell(point);
            blocked.push(grid.isDynamicallyBlocked(cell.x, cell.z));
            grid.removeDynamicBlocker('parity');
        }
    } finally {
        scope.dispose();
        grid.removeDynamicBlocker('parity');
    }
    return { geometry, cells, routes, moves, blocked };
}

async function capture(browser, url) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        const release = await (await page.request.get(new URL('release-version.json', url).href)).json();
        await page.goto(url);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(() => window.demianGameApplication.launchGame('open-world'));
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.firstFrameRendered);
        const trace = await page.evaluate(sample, [...CAFE_CHARACTER_SPAWNS, ...CAFE_WALKTHROUGH_ROUTE]);
        assert.deepEqual(errors, []);
        assert.equal(trace.geometry.length, 321);
        assert.ok(trace.cells.length && trace.routes.length && trace.routes.every(path => path.length));
        assert.ok(trace.blocked.every(Boolean) && trace.moves.some(move => move[4].length));
        return { version: release.version, releaseId: release.releaseId, trace };
    } finally {
        await page.close();
    }
}

const browser = await chromium.launch({
    executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined, args: ['--disable-gpu'],
});
try {
    const reference = await capture(browser, before);
    const candidate = await capture(browser, after);
    assert.notEqual(candidate.releaseId, reference.releaseId);
    const checks = {};
    for (const [name, values] of Object.entries(reference.trace)) {
        assert.deepEqual(candidate.trace[name], values, name);
        checks[name] = { count: values.length, sha256: createHash('sha256').update(JSON.stringify(values)).digest('hex') };
    }
    console.log(JSON.stringify({ reference: reference.version, candidate: candidate.version,
        candidateRelease: candidate.releaseId, browser: browser.version(), checks }, null, 2));
} finally {
    await browser.close();
}
