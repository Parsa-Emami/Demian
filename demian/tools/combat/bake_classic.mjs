import { chromium } from 'playwright';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { frameDurations, REFERENCE_CLIPS } from '../../resources/js/game/combat/CombatReferenceContract.js';
import { actions as clips } from '../../resources/js/game/games/boss-arena/LanternPresentation.js';
import roster from '../../../engines/Caspian/Roster.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '../..');
const studio = resolve(root, '../engines/Caspian');
const out = resolve(studio, 'Content/Combat');
const site = resolve(process.env.DEMIAN_QA_SITE ?? resolve(root, '_site'));
const source = path => readFileSync(resolve(root, path));
const hash = data => createHash('sha256').update(data).digest('hex');
const caspian = JSON.parse(source('resources/game/caspian.json'));
const seal = JSON.parse(source('docs/character-standards/cqa-01/helia-3.18.4.json'));
assert.equal(seal.status, 'PASS');
assert.equal(hash(source(seal.files.sheet.path)), seal.files.sheet.sha256);
assert.equal(JSON.parse(source('docs/character-standards/cqa-01/helia-3.23.0.json')).priority9, 'owner-accepted');
assert.deepEqual(roster.characters.map(c => c.slug), ['helia', 'hannaneh']);
let count = 0;
const grips = [];
const strips = clips.map(name => {
    const clip = REFERENCE_CLIPS[name], ticks = frameDurations(clip);
    const offset = count;
    count += ticks.length;
    return { name, offset, ticks, loop: clip.loop };
});
const columns = 24, size = 168, rows = Math.ceil(count * 2 / columns);
assert.ok(columns * size <= 4096 && rows * size <= 4096);
const server = serveLoadingSite(site);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const files = {};
function save(name, data) {
    writeFileSync(resolve(out, name), data);
    files[name] = hash(data);
}
try {
    mkdirSync(out, { recursive: true });
    for (const { slug, sheet, atlas } of roster.characters) {
        assert.equal(hash(source('sources/' + sheet)), caspian.characters[slug].sheetHash);
        const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
        await page.addInitScript(id => localStorage.setItem('demian.character.slug.v1', id), slug);
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(() => window.demianGameApplication.launchGame('boss-arena', { seed: 271 }));
        const result = await page.evaluate(({ slug, columns, rows, size, strips, count }) => {
            const game = window.demianGameApplication.activeGame;
            const anim = game.referenceAnimation;
            if (anim?.pack.classicContours?.slug !== slug || game.avatar.slug !== slug) throw Error('Expected Classic ' + slug);
            const sheet = document.createElement('canvas');
            sheet.width = columns * size;
            sheet.height = rows * size;
            const ctx = sheet.getContext('2d', { willReadFrequently: true });
            const isolated = document.createElement('canvas').getContext('2d');
            isolated.drawImage = (...args) => ctx.drawImage(...args);
            const foot = size - 16;
            const crops = { hands: [] };
            for (const [side, direction] of ['right','left'].entries()) {
                anim.reset();
                anim.direction = direction;
                for (const { name, ticks, offset } of strips) {
                    anim.id = name;
                    if (anim.pack.clips[direction][name].frames.length !== ticks.length) throw Error('Clip mismatch ' + name);
                    for (let i = 0; i < ticks.length; i++) {
                        anim.frame = i;
                        const slot = side * count + offset + i;
                        const hand = anim.pack.grip(anim.sample(),60);
                        if (!hand || hand.some(v => !Number.isFinite(v) || Math.abs(v)>110)) throw Error('Invalid grip '+name);
                        crops.hands[slot] = hand.map(v=>Math.round(v*16));
                        const x = slot % columns * size, y = Math.floor(slot / columns) * size;
                        ctx.save();
                        ctx.translate(x + size / 2, y + foot);
                        game.renderer.drawPlayer(isolated, { status: 'bake', player: { bodyHeight: 106 } },
                            game.avatar, 0, 0, 1, anim, false);
                        ctx.restore();
                        const pixels = ctx.getImageData(x, y, size, size).data;
                        let top = size, bottom = 0, left = size, right = 0;
                        for (let p = 0; p < size * size; p++) if (pixels[4*p + 3] > 12) {
                            const a = p % size, b = Math.floor(p / size);
                            left = Math.min(a,left); right = Math.max(a,right);
                            top = Math.min(b,top); bottom = Math.max(b,bottom);
                        }
                        if (right-left < 10 || bottom-top < 10 || !top || !left || right >= size-1 || bottom >= size-1)
                            throw Error([slug,direction,name,i,left,right,top,bottom].join(' '));
                    }
                }
            }
            for (const [key, image] of Object.entries({ Foundry: game.art.background, West: game.art.left.sprites, East: game.art.right.sprites })) {
                if (slug !== 'helia') break;
                const el = document.createElement('canvas');
                el.width = image.naturalWidth;
                el.height = image.naturalHeight;
                el.getContext('2d').drawImage(image,0,0);
                crops[key] = el.toDataURL().split(',')[1];
            }
            return { ...crops, actor: sheet.toDataURL().split(',')[1] };
        }, { slug, columns, rows, size, strips, count });
        assert.equal(result.hands.length,count*2);
        if (grips.length) assert.deepEqual(result.hands,grips);
        else grips.push(...result.hands);
        delete result.hands;
        for (const [key, data] of Object.entries(result)) save((key === 'actor' ? atlas : key) + '.png', Buffer.from(data, 'base64'));
        console.log(slug, hash(source('sources/' + sheet)), count * 2, 'directional frames');
        await page.close();
    }
    save('Rabbit.png', source('resources/js/game/characters/helia-rabbit.png'));
    for (const file of ['Court.png','Rooms.jpg']) files[file]=hash(readFileSync(resolve(out,file)));
    writeFileSync(resolve(studio,'Source/DinoRun59/Private/Combat/Grips.inl'),
        'constexpr short Grips[][2] = {\n'+grips.map(pair=>'    {'+pair.join(',')+'}').join(',\n')+'\n};\n');
    const table = strips.map(s => {
        let tick = 0;
        return '{' + [s.offset, s.ticks.length, s.loop, '{' + s.ticks.map(n => tick += n).join(',') + '}'].join(',') + '}';
    });
    writeFileSync(resolve(studio, 'Source/DinoRun59/Private/Combat/Frames.inl'),
        'constexpr int SideFrames = ' + count + ', Tile = ' + size + ', Cols = ' + columns + ', Rows = ' + rows +
        ';\nconstexpr Exposure Clips[] = {\n    ' + table.join(',\n    ') + '\n};\n');
    writeFileSync(resolve(studio, 'Reports/combat.sha256'), Object.entries(files).map(([name, value]) => value + '  Content/Combat/' + name + '\n').join(''));
} finally {
    await browser.close();
    server.close();
}
