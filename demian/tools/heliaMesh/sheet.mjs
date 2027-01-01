import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
import { verifyClassicSheet } from '../qa/classic_sheet_standard.mjs';

const dir = resolve(process.argv[2]);
process.chdir(resolve(import.meta.dirname,'../..'));
const atlas = JSON.parse(readFileSync(join(dir,'atlas.json')));
if (atlas.character !== 'helia') throw Error('Supply the Helia export');
verifyClassicSheet(atlas,dir);
const url = (type,path) => 'data:'+type+';base64,'+readFileSync(path).toString('base64');
const sample = (group,name,frame,direction='e') => {
    const clip = atlas.clips.find(c=>c.group===group && c.name===name && c.direction===direction);
    const id = clip.frames[frame];
    const page = atlas.pages.find(p=>p.group===group && id>=p.offset && id<p.offset+p.bounds.length);
    const i = id-page.offset;
    const [x,y,r,b] = page.bounds[i];
    return { name, rect:[page.size*(i%12)+x, page.size*Math.floor(i/12)+y, r-x, b-y],
        size:page.size, src:url('image/png',join(dir,page.name)) };
};
const art = name=>url('image/webp','public/assets/classic/helia/17.0/'+name+'.webp');
const assets = 'public/build/assets';
const font = url('font/woff2',join(assets,readdirSync(assets).find(f=>f.startsWith('vazirmatn-arabic-900'))));
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
try {
    const page=await browser.newPage();
    const output=await page.evaluate(async ({font,hero,views,samples})=>{
        const face=await new FontFace('Vazir','url('+font+')').load();
        document.fonts.add(face);
        const canvas=document.createElement('canvas');
        canvas.width=1600;
        canvas.height=1200;
        const ctx=canvas.getContext('2d');
        const gold='#ffcb4a', pink='#ff5799', navy='#0e1026', cream='#ffebce', plum='#332137';
        const fill=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
        const label=(s,x,y,size,color,align='left',family='monospace')=>{
            ctx.fillStyle=color;
            ctx.font='bold '+size+'px '+family;
            ctx.textAlign=align;
            ctx.fillText(s,x,y);
        };
        const star=(x,y,s,color)=>{
            for (const d of [-2,-1,0,1,2]) {
                const h=[5,2,1][Math.abs(d)];
                fill(x+d*s,y-h*s,s,2*h*s,color);
                fill(x-h*s,y+d*s,2*h*s,s,color);
            }
            fill(x-s,y-s,s*2,s*2,cream);
        };
        const image=async src=>{const im=new Image(); im.src=src; await im.decode();return im;};
        const panel=(x,y,w,h,r,c)=>{
            for (let i=0;i<r;i+=4) fill(x+r-i,y+i,w-2*r+i*2,h-2*i,c);
            fill(x,y+r,w,h-2*r,c);
        };
        fill(0,0,1600,1200,navy);
        panel(12,12,1576,1176,22,'#7a5278');
        panel(16,16,1568,1168,22,navy);
        const haze=ctx.createRadialGradient(224,522,90,224,522,645);
        haze.addColorStop(0,'#543045');
        haze.addColorStop(1,navy);
        fill(22,28,415,1144,haze);
        panel(436,184,1136,608,14,cream);
        for (let i=0;i<34;i++) fill(456+i*33,195,1,585,'#a7765e19');
        for (let i=0;i<18;i++) fill(446,201+i*33,1116,1,'#a7765e19');
        const glyphs=['10001100011000111111100011000110001','11111100001000011110100001000011111','10000100001000010000100001000011111','11111001000010000100001000010011111','01110100011000111111100011000110001'];
        for (const [offset,color] of [[7,pink],[0,gold]]) glyphs.forEach((g,i)=>{
            for(let j=0;j<35;j++) if(g[j]==='1') fill(468+i*108+j%5*18,34+Math.floor(j/5)*18+offset,18,18,color);
        });
        label('هلیا',1454,133,120,pink,'right','Vazir');
        star(1106,97,5,gold);star(1173,60,2,pink);star(1506,118,3,gold);
        label('DEMIAN',58,80,41,cream);
        label('PLAYER  01',60,122,24,gold);
        for(let i=0;i<3;i++) label('♥',280+i*36,123,31,pink);
        star(86,278,4,pink);star(350,216,2,gold);star(385,448,3,pink);
        star(80,901,2,gold);star(356,1032,3,gold);
        const lead=await image(hero);
        ctx.drawImage(lead,51,168,351,977);
        label('01   /   CHARACTER VIEWS',470,237,23,plum);
        ['#19131c','#3e2524','#8b5141','#ed9860','#ffc793','#fff0d0'].forEach((c,i)=>fill(1270+43*i,213,40,22,c));
        const turn=await image(views);
        for (const [i,title] of ['FRONT','3/4','SIDE','BACK','REAR 3/4'].entries()) {
            const x=568+218*i;
            fill(x-77,694,154,7,'#47335355');
            ctx.drawImage(turn,384*i,0,384,800,x-104,266,208,433);
            label(title,x,753,24,plum,'center');
        }
        label('02   /   ACTION SPRITES',461,854,23,pink);
        fill(806,846,735,2,'#704068');
        for (let i=0;i<samples.length;i++) {
            const {rect,size,src}=samples[i];
            const im=await image(src);
            const x=523+160*i;
            const z=Math.min(233/size,149/rect[2]);
            const y=1084-(i===3?48:0);
            fill(x-51,1085,102,4,'#594363');
            ctx.drawImage(im,...rect,x-rect[2]*z*.5,y-rect[3]*z,rect[2]*z,rect[3]*z);
            label(['IDLE','WALK','RUN','JUMP','SLIDE','STRIKE','WIN'][i],x,1132,22,cream,'center');
        }
        return canvas.toDataURL('image/webp',.95).split(',')[1];
    },{font,hero:art('nocturne'),views:art('turnaround'),samples:[
        sample('world','idle',0,'se'),sample('runner','walk',0),sample('runner','run',0),sample('runner','jump',3),
        sample('runner','slide',4), sample('world','arena-jab',4),sample('runner','record-break',8)
    ]});
    writeFileSync('sources/helia-mesh/sheet.webp',Buffer.from(output,'base64'));
} finally {
    await browser.close();
}
