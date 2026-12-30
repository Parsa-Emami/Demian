import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { supplied } from './head-marks.mjs';
import { subjects } from './subjects.mjs';

const root=resolve(import.meta.dirname,'../..');
const upload=resolve(process.argv[2] ?? '.');
const output=join(import.meta.dirname,'cards');
const magick=(args,input)=>execFileSync('magick',args,{
    input,maxBuffer:16*1024*1024,env:{...process.env,MAGICK_THREAD_LIMIT:'1'},
});
const sheetFrames={
    ainaz:[230,7,138,237,297,9,140],
    amin:[260,3,124,250,321,4,153],
    amirreza:[224,4,140,201,296,6,110],
};

const covers={
    arsal:[137,65,180, 70,69,193, 93,57,207, 144,59,207, 236,51,208, 282,68,226, 360,86,234, 501,86,234],
    dandelox:[141,65,158, 69,89,182, 90,83,199, 125,72,207, 214,84,210, 237,88,216, 340,88,210, 367,86,208, 483,86,208, 490,83,208, 497,78,208, 497.5,58,208, 504,55,210, 508,51,215, 513,51,215, 516,89,205, 518,93,118, 519,95,115],
    darya:[147,66,195, 71,107,172, 92,69,204, 126,55,237, 211,55,237, 260,72,221, 345,75,224, 355,87,222, 496,87,224],
    elaheh:[134,68,179, 72,84,178, 90,60,201, 117,50,221, 189,50,221, 249,74,211, 335,80,207, 368,86,198, 402,86,173, 445,86,166, 466,86,168, 479,86,187, 507,86,187],
    hanna:[133,66,177, 70,83,179, 99,54,211, 127,39,225, 196,39,224, 225,28,228, 275,26,225, 310,18,225, 347,17,225, 389,37,221, 512,44,217],
    hossein:[133,65,165, 69,95,163, 93,68,194, 132,66,196, 244,65,216, 311,64,216, 346,88,219, 498,86,218],
    iman:[138,54,176, 59,84,171, 93,72,214, 180,68,226, 222,52,235, 267,44,236, 286,57,236, 300,70,236, 351,82,236, 364,80.5,233, 501,80.5,233],
    kiana:[144,61,148, 64,108,175, 95,84,197, 138,77,221, 275,76,221, 338,107,221, 515,109,221],
    marjan:[126,68,180, 72,90,166, 98,58,200, 150,49,206, 242,48,211, 285,63,218, 335,64,219, 354,86,217, 507,86,223],
    matin:[148,50,166, 53,106,177, 80,86,196, 116,74,222, 254,80,233, 334,94,231, 497,94,229],
    mobina:[137,65,182, 68,82,173, 95,64,205, 135,54,226, 210,53,226, 286,66,226, 353,86,222, 509,86,221],
    mohana:[129,67,182, 70,85,170, 97,56,200, 137,47,224, 276,47,224, 289,67,222, 356,85,222, 501,85,223],
    mojtaba:[134,61,183, 67,81,171, 80,76,186, 88,51,216, 99,21,223, 127,11,239, 220,10,246, 251,14,246, 275,32,244, 290,64,240, 346,67,237, 369,88,231, 501,88,230],
    mori:[136,66,171, 70,87,165, 95,73,192, 136,60,213, 224,70,213, 282,69,220, 348,82,220, 367,86,224, 505,86,223],
    negar:[143,73,190, 76,91,183, 100,70,211, 147,55,237, 230,49,237, 272,55,237, 278,66,235, 331,69,242, 353,84,242, 500,84,230],
    pezhman:[136,59,164, 62,86,171, 92,71,191, 170,69,216, 240,78,232, 315,78,230, 366,86,230, 513,86,227],
    rez:[139,59,172, 63,94,173, 92,72,198, 125,56,219, 230,55,219, 297,72,213, 347,78,213, 366,85,213, 515,85,225],
    sadro:[134,61,162, 63,95,166, 94,64,203, 115,57,214, 213,61,214, 503,61,224],
    setayesh:[139,63,201, 66,93,180, 94,61,214, 128,50,235, 225,50,235, 272,66,231, 347,79,230, 361,83,231, 504,83,233],
    sinoo:[139,59,168, 63,94,173, 85,82,184, 130,73,211, 201,76,219, 234,62,230, 267,50,239, 290,65,240, 337,64,240, 359,86,224, 506,86,226],
    tiam:[136,67,181, 70,96,171, 95,67,194, 148,52,231, 226,49,229, 286,59,229, 344,78,223, 360,84,224, 505,84,224],
    uzudi:[150,62,151, 65,103,182, 98,91,202, 130,86,208, 133,54,223, 149,44,233, 218,39,237, 269,45,231, 286,60,231, 300,65,231, 351,65,231, 361,86,231, 478,86,231],
    yalda:[133,63,161, 66,92,173, 96,70,200, 140,53,216, 250,54,221, 286,65,225, 349,78,225, 360,86,224, 514,86,224],
    zohre:[134,66,166, 70,91,169, 95,69,193, 149,56,210, 250,57,218, 294,66,224, 349,78,224, 358,94,225, 513,94,225],
};

function isolate(data,slug,marks) {
    const width=500,height=1060;
    const labels=new Int32Array(width*height);
    let m=3;
    for(let y=0;y<height;y++) {
        const v=y/2;
        if(v<marks[3]||v>=marks.at(-3))continue;
        while(v>marks[m+3])m+=3;
        const t=(v-marks[m])/(marks[m+3]-marks[m]);
        const left=2*((1-t)*marks[m+1]+t*marks[m+4]);
        const right=2*((1-t)*marks[m+2]+t*marks[m+5]);
        for(let x=Math.ceil(left);x<right;x++) {
            const k=y*width+x;
            const i=4*k,r=data[i],g=data[i+1],b=data[i+2];
            const paper=!(slug==='negar' && x>Math.max(164,418-y) && x<383 && y<332) && r>178 && g>151 && b>133 && r-b<71;
            const navy=y<216 && (b>r+15 || b>r+6 && b>g+7 || b>68 && b>r*.85 && b>g+17);
            const shadow=y>886 && !(slug==='yalda' && x<296 && y<1009 && y>935) && r>55 && g>46 && b>49 && b>=r-22 && r-g<30 && g-b<14;
            if (paper || navy || shadow || (slug==='dandelox' && y>1010 && b>r+8)) continue;
            if (slug==='mojtaba' && y<740 &&
                r>77 && b>65 && b>g+8 && r<235 && (r-b<43 || g>74))continue;
            labels[k]=-1;
        }
    }
    if(slug!=='negar') for(let k=width*3;k<width*217;k++) if(labels[k] && !labels[k-width*3] && !labels[k+width*3]) labels[k]=0;
    const queue=new Int32Array(width*height);
    for(let k=0;k<labels.length;k++) if(labels[k]===-1){
        let end=1;
        queue[0]=k;
        labels[k]=1;
        for(let n=0;n<end;n++) {
            const p=queue[n];
            for(const q of [p-1,p+1,p-width,p+width]){
                if(labels[q]!==-1)continue;
                labels[q]=1;
                queue[end++]=q;
            }
        }
        if(end<6000)for(let n=0;n<end;n++)labels[queue[n]]=0;
    }
    let tail=0;
    queue[0]=0;
    labels[0]=2;
    for(let n=0;n<=tail;n++) {
        const p=queue[n];
        for(const q of [p-1,p+1,p-width,p+width]){
            if(labels[q]!==0)continue;
            labels[q]=2;
            queue[++tail]=q;
        }
    }
    for(let i=0;i<labels.length;i++) if(labels[i]===2) data[i*4+3]=0;
}

function compile({slug,master,sheetSha256}) {
    const cell=sheetFrames[slug];
    const source=supplied[slug]?join(upload,master):cell?join(root,master):
        join(root,'public/assets/characters',slug,'source-v14/reference.'+(slug==='hossein'?'png':'jpg'));
    if((cell||supplied[slug]) && createHash('sha256').update(readFileSync(source)).digest('hex')!==sheetSha256) throw Error('Wrong sheet for '+slug);
    const [x,y,w,h]=cell??[0,0,500,1060];
    const size=w+'x'+h;
    const raw=magick([source,'-crop',size+'+'+x+'+'+y,'+repage','-depth','8','rgba:-']);
    if(!cell)isolate(raw,slug,covers[slug]);
    const [cx,top,span]=cell?cell.slice(4):covers[slug].slice(0,3).map(n=>n*2);
    const frame=span+'x'+span+[Math.round(cx-span/2)-x,top-y].map(n=>n<0?n:'+'+n).join('');
    const raster=['-size',size,'-depth','8','rgba:-','-background','none','-filter','Lanczos'];
    const file=part=>join(output,slug+'-'+part+'.webp');
    magick([...raster,'-trim','+repage','-resize','x1230','-quality','93',file('figure')],raw);
    if(['mojtaba','uzudi','amirreza'].includes(slug)) {
        for(let i=0;i<raw.length;i+=4) {
            const distance=span/2-Math.abs(x+(i/4)%w-cx);
            if (distance<span*.13) raw[i+3]*=Math.max(0,distance/(span*.13));
        }
    }
    magick([...raster,'-gravity','NorthWest','-extent',frame,'+repage','-resize','688x688',
        '-quality','93','-write',file('face'),'-resize','176x176','-quality','90',file('tile')],raw);
}
mkdirSync(output,{recursive:true});
const requested=process.argv.slice(3);
for (const subject of subjects) if (!sheetFrames[subject.slug] && (!requested.length || requested.includes(subject.slug))) compile(subject);
