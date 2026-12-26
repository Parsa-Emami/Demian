import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { paintCourt } from '../../resources/js/game/games/boss-arena/CourtArt.js';

const root=resolve(import.meta.dirname,'../..');
const studio=resolve(root,'../engines/Caspian');
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
try {
    const page=await browser.newPage();
    await page.addScriptTag({content:paintCourt.toString()});
    const png=await page.evaluate(()=>{
        const all=document.createElement('canvas');
        all.width=2592;
        all.height=2916;
        const ctx=all.getContext('2d',{willReadFrequently:true});
        let tile;
        for(let id=0;id<9;id++) {
            tile=paintCourt(id,tile);
            ctx.drawImage(tile,0,324*id);
            const a=ctx.getImageData(0,324*id,2592,324).data;
            const b=tile.getContext('2d').getImageData(0,0,2592,324).data;
            if (a.length!==b.length || a.some((v,i)=>v!==b[i])) throw Error('Mismatched court row '+id);
        }
        return all.toDataURL();
    });
    writeFileSync(resolve(studio,'Content/Combat/Court.png'),Buffer.from(png.split(',')[1],'base64'));
    const pins=resolve(studio,'Reports/combat.sha256');
    const previous=readFileSync(pins,'utf8').trim().split('\n').filter(x=>!x.match(/\/(Court.png|Rooms.jpg)$/));
    for (const file of ['Content/Combat/Court.png','Content/Combat/Rooms.jpg']) {
        previous.push(createHash('sha256').update(readFileSync(resolve(studio,file))).digest('hex')+'  '+file);
    }
    writeFileSync(pins,previous.join('\n')+'\n');
} finally {
    await browser.close();
}
