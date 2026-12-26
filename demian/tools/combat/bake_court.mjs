import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { paintCourt } from './draw_court.mjs';

const root=resolve(import.meta.dirname,'../..');
const studio=resolve(root,'../engines/Caspian');
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
try {
    const page=await browser.newPage();
    const [png,webp]=await page.evaluate(paintCourt);
    writeFileSync(resolve(studio,'Content/Combat/Court.png'),Buffer.from(png.split(',')[1],'base64'));
    writeFileSync(resolve(root,'public/assets/combat/boss-arena/court-v1.webp'),Buffer.from(webp.split(',')[1],'base64'));
    const pins=resolve(studio,'Reports/combat.sha256');
    const previous=readFileSync(pins,'utf8').trim().split('\n').filter(x=>!x.match(/\/(Court.png|Rooms.jpg)$/));
    for (const file of ['Content/Combat/Court.png','Content/Combat/Rooms.jpg']) {
        previous.push(createHash('sha256').update(readFileSync(resolve(studio,file))).digest('hex')+'  '+file);
    }
    writeFileSync(pins,previous.join('\n')+'\n');
} finally {
    await browser.close();
}
