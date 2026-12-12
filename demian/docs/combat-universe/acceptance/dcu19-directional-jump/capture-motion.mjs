import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { combatReferenceFrame } from '../../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { JUMP_VARIANTS } from '../../../../resources/js/game/combat/CombatAirMotion.js';
import { COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_DIRECTIONS, combatReferenceFiles, directionalJumpFiles }
    from '../../../../resources/js/game/combat/CombatReferenceAssets.js';

const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../../../_site'));
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? import.meta.dirname);
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const ticks = [0, 7, 15, 24, 31];

async function clips(files, direction, actions) {
    const [atlas, manifest, image] = await Promise.all([
        json(files.atlas), json(files.manifest), readFile(resolve(root, files.pages[direction])),
    ]);
    assert.deepEqual(atlas.canvas, [148, 148]);
    return {
        image: 'data:image/webp;base64,' + image.toString('base64'),
        rows: actions.map(id => {
            const durations = manifest.clips[direction][id].frameDurations;
            const timing = { durations, ticks: durations.reduce((a,b) => a+b, 0), loop: false };
            return ticks.map(tick => atlas.frames[direction][id][combatReferenceFrame(timing, tick)]);
        }),
    };
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
try {
    const page = await browser.newPage();
    for (const character of COMBAT_REFERENCE_CHARACTERS) {
        const columns = await Promise.all(COMBAT_REFERENCE_DIRECTIONS.map(async direction => ({
            direction,
            baseline: await clips(combatReferenceFiles(character, 'desktop'), direction, ['jump']),
            candidate: await clips(directionalJumpFiles(character, 'desktop'), direction, JUMP_VARIANTS),
        })));
        const png = await page.evaluate(async ({ character, columns, ticks, variants }) => {
            const canvas = document.createElement('canvas');
            canvas.width = 1656;
            canvas.height = 688;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#0c1722';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = false;
            ctx.fillStyle = '#f2e4ce';
            ctx.font = 'bold 20px sans-serif';
            ctx.fillText(character.toUpperCase() + '   /   JUMP MOTION', 28, 35);
            ctx.font = '15px sans-serif';
            ctx.fillText('Native desktop pixels    ·    60 Hz    ·    matched airborne ticks', 1186, 34);
            for (const [i, { direction, baseline, candidate }] of columns.entries()) {
                const left = 24 + 814 * i;
                ctx.fillStyle = '#93dad3';
                ctx.font = 'bold 15px sans-serif';
                ctx.fillText('Facing ' + direction, left + 8, 78);
                for (const [j, tick] of ticks.entries()) ctx.fillText('t + ' + tick, left + 171 + j * 136, 78);
                const images = await Promise.all([baseline, candidate].map(async group => {
                    const image = new Image();
                    image.src = group.image;
                    await image.decode();
                    return image;
                }));
                const labels = ['V16-C base', ...variants];
                for (const [row, frames] of [...baseline.rows, ...candidate.rows].entries()) {
                    const y = 87 + row * 148;
                    ctx.fillStyle = row % 2 ? '#182c3c' : '#132333';
                    ctx.fillRect(left, y, 796, 146);
                    ctx.fillStyle = row ? '#f6d991' : '#c3cfd5';
                    ctx.fillText(labels[row], left + 11, y + 84);
                    frames.forEach(([x, sy, w, h, dx, dy], column) => {
                        ctx.drawImage(images[Number(row > 0)], x, sy, w, h, left + 114 + column * 136 + dx, y + dy, w, h);
                    });
                }
            }
            return canvas.toDataURL('image/png').split(',')[1];
        }, { character, columns, ticks, variants: JUMP_VARIANTS });
        await writeFile(resolve(output, character + '-motion.png'), Buffer.from(png, 'base64'));
    }
} finally {
    await browser.close();
}
