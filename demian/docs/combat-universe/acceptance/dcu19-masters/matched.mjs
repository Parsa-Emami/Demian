import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

export async function capture(page, candidate) {
    return page.evaluate(async expected => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        const fighters = [...game.hud.character.options].map(item => item.value)
            .filter(slug => slug !== 'arsal' && slug !== 'darya').sort();
        const frames = [];
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');
        app.runtime.pause({ notifyGame: false });
        try {
            for (const slug of fighters) {
                await game.startSession({ seed: 42 });
                await game.begin({ slug, choice:'story', mode:'practice', bossId:'clockwork-guardian' });
                if (!game.running || game.avatar.slug !== slug || !!game.referenceAnimation?.pack.rig !== (expected && slug !== 'helia'))
                    throw Error('Unexpected actor or rig for ' + slug);
                const samples = [];
                for (const [action,x,steps] of [['light',0,6],['heavy',0,14],['dodge',-1,9],['guard',-1,8],
                    ['jump',0,16],['jump',1,16],['jump',-1,16]]) {
                    game.startRound(42,'story');
                    for (let tick=0;tick<steps;tick++) game.fixedUpdate(1/60, {x,[action]:tick===0 || action==='guard'});
                    ctx.clearRect(0,0,160,160);
                    ctx.save();
                    ctx.translate(80,128);
                    ctx.scale(2,2);
                    game.renderer.drawPlayer(ctx,game.model,game.avatar,0,0,1,game.referenceAnimation);
                    ctx.restore();
                    const { x:px, y:py, facing } = game.model.player;
                    samples.push({ position:[px,py,facing], image:canvas.toDataURL() });
                }
                frames.push({slug,samples});
            }
        } finally { app.runtime.resume({ notifyGame:false }); }
        return frames;
    }, candidate);
}

export async function compare(browser, before, after, versions) {
    assert.equal(before.length,24);
    const states = rows => rows.map(({slug,samples}) => [slug,...samples.map(s => s.position)]);
    assert.deepEqual(states(before),states(after));
    const page = await browser.newPage();
    for (let start=0;start<24;start+=6) {
        const webp = await page.evaluate(async ({sets,versions}) => {
            const canvas = document.createElement('canvas');
            canvas.width = 1300;
            canvas.height = 2016;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle='#0b1724';
            ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.font='bold 19px sans-serif';
            ctx.fillStyle='#efe5d0';
            ctx.fillText('PRACTICE     /     60 Hz     ·     matched ticks     ·     player layer at 2×     ·     centered on the fighter pivot',24,36);
            const titles=['Light  6','Heavy  14','Dodge  9','Guard  8','Up  16','Forward  16','Back  16'];
            ctx.font='bold 16px sans-serif';
            titles.forEach((label,i)=>ctx.fillText(label,194+160*i,78));
            for (const [revision,rows] of sets.entries()) {
                for (const [index,row] of rows.entries()) {
                    const top=96+index*320+revision*158;
                    ctx.fillStyle=revision?'#193346':'#152735';
                    ctx.fillRect(12,top,1276,157);
                    ctx.fillStyle=revision?'#a2ead8':'#e5daca';
                    ctx.font='bold 17px sans-serif';
                    ctx.fillText(row.slug,25,top+70);
                    ctx.font='15px sans-serif';
                    ctx.fillText(versions[revision],25,top+94);
                    for (const [i,frame] of row.samples.entries()) {
                        const image = new Image();
                        image.src=frame.image;
                        await image.decode();
                        ctx.drawImage(image,150+i*160,top);
                    }
                }
            }
            return canvas.toDataURL('image/webp',.97).split(',')[1];
        }, {sets:[before.slice(start,start+6),after.slice(start,start+6)],versions});
        await writeFile(resolve(process.env.DEMIAN_QA_REPORT_DIR ?? import.meta.dirname,
            'matched-'+(start/6+1)+'.webp'),Buffer.from(webp,'base64'));
    }
    await page.close();
}
