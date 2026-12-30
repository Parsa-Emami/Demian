import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { supplied, turnarounds, legacyFaces, sources } from './head-marks.mjs';

const root = resolve(import.meta.dirname, '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = file => sha(readFileSync(file));
const run = (binary, args, input) => execFileSync(binary, args, {
    input, maxBuffer: 8 * 1024 * 1024, env:{ ...process.env, MAGICK_THREAD_LIMIT:'1' },
});
const width=168, height=208, stride=width*8;
const empty = () => Buffer.alloc(width*height*4);

function archive(actor) {
    const { source, order, top, bottom, centers, offsets } = actor;
    const file = join(root, source);
    const [w,h] = String(run('identify',['-format','%w %h',file])).split(' ').map(Number);
    const columns = source.endsWith('.png') ? 8 : 4;
    const unit = (bottom - top) / 190;
    const span = Math.min(Math.round(unit * 168), Math.floor(w / columns * .96));
    const args = [file];
    for (const index of order) {
        const i = Math.abs(index);
        const center = centers?.[i] ?? (w / columns) * (i % columns + .5);
        const x = Math.round(center + unit * (offsets?.[i] ?? 0) - span / 2);
        const y = Math.round((i >= columns ? h / 2 : 0) + top - unit * 4);
        const size = span + 'x' + Math.round(200 * unit);
        const signed = n => (n >= 0 ? '+' : '') + n;
        args.push('(', '-clone', '0', '-background', 'none', '-gravity', 'NorthWest',
            '-extent', size + signed(x) + signed(y), '+repage', '-resize', 'x400',
            '-gravity', 'North', '-extent', '336x416+0-4');
        if (index < 0) args.push('-flop');
        args.push(')');
    }
    return run('convert', [...args, '-delete', '0', '+append', '-depth', '8', 'rgba:-']);
}

function boundary(points,x) {
    if (!points) return 0;
    for (let i=2;i<points.length;i+=2) {
        const [x0,y0,x1,y1] = points.slice(i-2,i+2);
        if (x<=x1) return y0+(y1-y0)*Math.max(0,(x-x0)/(x1-x0));
    }
    return points.at(-1);
}

function eyes(mark,skin,transformX=x=>x,transformY=y=>y,scale=1) {
    const [y,r] = mark.slice(-2);
    return mark.slice(0,-2).map(x=>[transformX(x),transformY(y),Math.round(r*scale),skin]);
}

function sheetFace(pixels,spec,chin,skin,id,index) {
    const [cx,top,base,radius,marks=[],cut]=spec;
    const scale=(chin-4)/(base-top);
    const sx=x=>Math.round((x-cx)*scale+84), sy=y=>Math.round((y-top)*scale+4);
    const output=empty();
    const wingMasks = [
        [118,98,123,122,135,137,150,151,183,153,206,136,221,111],
        [355,84,359,118,365,141,381,154,428,145,453,121,459,93],
        [582,158,652,138,667,100,673,74],
        [799,92,810,127,831,145,869,148,900,117,904,96],
    ];
    for(let y=1;y<height-1;y++) {
        const yy=Math.round((y-4)/scale+top);
        if(yy<top-1) continue;
        for(let x=1;x<width-1;x++) {
            const xx=Math.round((x-84)/scale+cx);
            if(Math.abs(xx-cx)>radius || yy>(cut ? boundary(cut,xx) : base)) continue;
            if (id==='rez'&&index===0 && yy>171-.010*(xx-159)**2 && yy>155) continue;
            if (id==='mojtaba' && index===2 && xx>664 && yy<56) continue;
            if(id==='kiana' && index===2 && yy>142 && xx<626) continue;

            if (id==='mojtaba' && yy>boundary(wingMasks[index],xx)) continue;
            const i=(yy*1000+xx)*4;
            if(id==='mojtaba'&&yy>125&&pixels[i]>225&&pixels[i+2]<161) continue;
            if(id==='zohre' && yy>154 && pixels[i]>pixels[i+1]*2.7 && pixels[i+2]>pixels[i+1]) continue;
            const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
            const scarf=id==='negar' && index===3 && ((xx-872)**2/3230+(yy-93)**2/4225<1 || (yy>133 && yy<167-Math.abs(xx-870)*.65));
            if (!scarf && r>172&&g>148&&b>125&&r-b<82) {
                if (yy<base-3 && xx>cx-radius+2 && xx<cx+radius-2) output[4*(y*width+x)+3]=1;
                continue;
            }
            const j=4*(y*width+x);
            pixels.copy(output,j,i,i+4);
        }
    }
    const queue=[];
    for (let i=0;i<width*height;i++) if (!output[i*4+3]) queue.push(i);
    for(let j=0;j<queue.length;j++) {
        for(const n of [queue[j]-1,queue[j]+1,queue[j]-width,queue[j]+width]) {
            if(output[n*4+3]!==1) continue;
            output[n*4+3]=0;
            queue.push(n);
        }
    }
    for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const i=(y*width+x)*4;
        if(output[i+3]!==1) continue;
        const xx=Math.round((x-84)/scale+cx), yy=Math.round((y-4)/scale+top);
        if(id==='negar'||(Math.abs(xx-cx)<radius*.64&&yy>top+(base-top)*.34)) {
            pixels.copy(output,i,4*(yy*1000+xx),4*(yy*1000+xx+1));
        } else output[i+3]=0;
    }
    return {image:output,lids:eyes(marks,skin,sx,sy,scale)};
}

function reflected({image,lids}) {
    const out=empty();
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const i=(y*width+x)*4;
        image.copy(out,(y*width+167-x)*4,i,i+4);
    }
    return {image:out,lids:lids.map(([x,...rest])=>[167-x,...rest]).reverse()};
}

function fromArchive(actor,pixels,index,chin) {
    const id=actor.slug, anchors=legacyFaces[id];
    const output=empty(), inverse=index>4, side=Math.min(index,8-index);
    const { chin:sourceChin,tail }=actor;
    const cuts = {
        darya:[
            [64,80,74,63,94,63,107,79],
            [73,80,77,64,92,61,105,66,119,78],
            [63,84,71,71,80,58,87,56,96,63],
            [58,82,86,75,97,62,107,65],
            [46,68,64,76,89,80,110,75,121,63],
        ],
        ainaz:[
            [45,114,52,95,65,84,74,76,88,77,103,87,117,107,122,111],
            [52,120,68,88,86,78,101,76,110,87,133,104],
            [57,118,66,91,83,69,92,71,103,76,120,75],
            [65,124,80,113,99,68,110,75],
            [34,106,65,118,84,121,120,113],
        ],
        uzudi:[
            [45,45,48,70,62,80,72,86,94,86,104,82,119,72,122,58],
            [45,44,55,66,76,80,95,85,112,82,120,75,122,63,123,54],
            [45,52,70,67,86,76,106,86,132,86,139,71],
            [48,42,76,78,113,79,131,80,144,74],
            [48,47,68,77,92,79,106,77,124,54],
        ],
        amirreza:[
            [50,49,53,69,72,84,93,84,115,66,119,50],
            [49,52,57,67,73,77,89,85,105,85,116,76,119,51],
            [48,47,63,60,79,69,102,79,124,86,130,75],
            [48,51,61,65,76,76,96,77,105,69,125,81,139,79],
            [47,46,54,62,67,76,94,77,108,70,117,51],
        ],
        hanna:[null,null,null,[61,116,89,101,100,67,116,68]],
        zohre:[null,null,null,[54,78,77,84,95,71,106,64]],
        kiana:[null,null,null,[75,136,94,119,103,65,118,69]],
        marjan:[null,null,null,[59,113,79,110,101,86,115,66]],
        mohana:[null,null,null,[63,125,83,115,98,89,113,72]],
        negar:[null,null,null,[56,66,64,85,77,85,84,67,123,65]],
        yalda:[[52,90,75,79,100,80,118,87],[67,87,76,81,107,80,117,83],[71,88,84,78,112,81]],
    };
    const scale=chin/sourceChin;
    const inset=({uzudi:[0,0,9,13,0,14,0,0],amirreza:[0,0,3,7,0,13,3,0],darya:[0,0,-8,0,0,0,6,0]})[id]?.[index]??0;
    const shift=inverse?-inset:inset;
    const lidMarks=({darya:{6:[111,46,5]},ainaz:{6:[111,54,4]},yalda:{6:[105,54,5],7:[65,98,54,7]},arsal:{6:[106,52,4]}})[id]?.[index]??anchors?.[side];
    for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const xx=Math.round(((x-84)/scale+84+shift)*2)/2,yy=Math.round(y/scale*2)/2;
        if (x<2||x>165||xx<1||xx>=167||yy>=208) continue;
        const z=inverse?167-xx:xx;
        const cut = cuts[id]?.[side];
        if (cut) {
            if (yy>boundary(cut,z)) continue;
        } else if (['arsal','iman','amin','mori','rez','sadro'].includes(id)) {
            const delta=side===4 ? -9 : side===3 && id==='iman' ? -8 : side===3 ? -2 : 0;
            const bottom=sourceChin+delta;
            const pivot=side===0||side===4?84:side===1?98:side===3 ? 93 : 103;
            if(yy>bottom-(side===3 ? .003 : .007)*(z-pivot)**2) continue;
        } else if (side===3 ? yy>tail : yy>sourceChin) continue;
        const i=8*(yy*stride*2+index*width+xx);
        if(id==='uzudi' && side===1 && yy>55 && z>=122) continue;
        if(id==='amin' && pixels[i+1]>pixels[i]*1.1) continue;
        if(id==='negar' && yy>65 && pixels[i+1]>pixels[i+2]*1.35) continue;
        if(id==='zohre' && yy>60 && pixels[i]>pixels[i+1]*2.7 && pixels[i+2]>pixels[i+1]) continue;

        if(id==='uzudi' && yy>44 && (z<42||(z>129&&side<2))) continue;
        if(id==='amirreza' && yy>48 && (z<44||(z>130&&side<2))) continue;
        if(id==='darya' && yy>57 && pixels[i+2]>pixels[i]*1.05) continue;
        pixels.copy(output,4*(y*width+x),i,i+4);
    }
    return {image:output,lids:side>2?[]:eyes(lidMarks,actor.skin,x=>Math.round(84+((inverse?83-x:x-84)-shift)*scale),y=>Math.round(y*scale),scale)};
}

function rearQuarter(back,profile,id) {
    const output=empty();
    if(id==='tiam') {
        for(let y=1;y<height;y++) for(let x=1;x<width-1;x++) {
            const i=4*(y*width+x);
            const j=i+4*9, k=i-4*10;
            if(x<151 && y<106 && profile.image[j+3]) profile.image.copy(output,i,j,j+4);
            const contour=14+26*Math.exp(-((y-86)**2)/560);
            if(x>contour && back.image[k+3]) back.image.copy(output,i,k,k+4);
        }
        return {image:output,lids:[]};
    }
    const [earX,earY,shadow] = {
        matin:[84,90,37],pezhman:[89,93,37],sinoo:[93,95,42],mojtaba:[88,91,35],hossein:[93,97,42],
    }[id];
    for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const i=4*(y*width+x);
        const j=i-4*6;
        const outer=({matin:138,sinoo:139,pezhman:140,mojtaba:151,hossein:142})[id];
        if (x>6 && back.image[j+3] && x<outer+Math.max(0,84-y)*.37-.007*Math.max(0,y-76)**2) {
            back.image.copy(output,i,j,j+4);
        }
        const u=x+shadow;
        const k=4*(y*width+u);
        if(u>=168 || !profile.image[k+3]) continue;
        const contour=({matin:30,sinoo:21,pezhman:21,mojtaba:22,hossein:31})[id]+(y-90)**2*.009;
        const cheek=x>contour && x<56 && y>50+Math.max(0,x-23)*.84 && y<119+Math.min(0,x-36)*.85;
        const ear=(u-earX)**2/355+(y-earY)**2/435<=1;
        if(!cheek&&!ear) continue;
        const edge=x<contour+2 || (y>115+Math.min(0,x-36)*.85&&x<41);
        if(edge) {
            output[i]=34;
            output[i+1]=20;
            output[i+2]=25;
            output[i+3]=255;
        } else profile.image.copy(output,i,k,k+4);
    }
    return {image:output,lids:[]};
}

function isolate(image) {
    const start=width*45+84;
    const visited=new Uint8Array(width*height);
    const queue=[start];
    visited[start]=1;
    for(let i=0;i<queue.length;i++) {
        const j=queue[i];
        for(const n of [j-1,j+1,j-width,j+width,j-width+1,j+width-1,j-width-1,j+width+1]) {
            if(visited[n]||!(image[n*4+3]>=32)) continue;
            visited[n]=1;
            queue.push(n);
        }
    }
    if(queue.length<2000) throw Error('Head contour disconnected');
    for(let i=0;i<width*height;i++) {
        if(!visited[i]) image[i*4+3]=0;
    }
}

function bake(actor,files) {
    const id=actor.slug, spec=turnarounds[id];
    const original=actor.input ? files.get(supplied[id]) : join(root,actor.source);
    if(!original) throw Error('Expected '+actor.input+' for '+id+' with SHA-256 '+supplied[id]);
    let slots,chin=actor.chin,quarter;
    if (spec) {
        chin=Math.min(137,Math.floor(Math.min(...spec.map(([,top,base,radius])=>78*(base-top)/radius)))+4);
        const raw=run('convert',[original,'-crop','1000x320+440+225','+repage','-depth','8','rgba:-']);
        const [s,sw,w,n]=spec.map((m,i)=>sheetFace(raw,m,chin,actor.skin,id,i));
        let nw,ne;
        if (actor.order) {
            const old=archive(actor);
            ne=fromArchive(actor,old,3,chin);
            nw=fromArchive(actor,old,5,chin);
            quarter={source:actor.source,sha256:digest(join(root,actor.source)),slots:[actor.order[3],actor.order[5]]};
        } else {
            nw=rearQuarter(n,w,id);
            ne=reflected(nw);
            quarter={source:'own-back-and-profile'};
        }
        slots=[s,reflected(sw),reflected(w),ne,n,nw,w,sw];
    } else {
        const old=archive(actor);
        const ratio=({ainaz:1.55,darya:1.98,arsal:2,amin:1.64,amirreza:1.55,hossein:1.55,iman:1.55,setayesh:1.12,uzudi:1.5,yalda:1.55})[id];
        chin=Math.round(chin*ratio);
        slots=Array.from({length:8},(_,index)=>fromArchive(actor,old,index,chin));
    }
    const rgba=Buffer.alloc(stride*height*4);
    const lids=slots.map(({image,lids},i)=>{
        isolate(image);
        for(const eye of lids) {
            const [x,y,r] = eye;
            const reds=[],greens=[],blues=[];
            for (let dy=0;dy<=r;dy++) for(let dx=-2*r;dx<=2*r;dx++) {
                const px=y+r+dy;
                const offset=((px*width)+x+dx)*4;
                const red=image[offset],green=image[offset+1],blue=image[offset+2];
                if(image[offset+3] && red>176 && red>green+15 && green>blue+8 && red>blue+48) {
                    reds.push(red);
                    greens.push(green);
                    blues.push(blue);
                }
            }
            if (reds.length>=r) {
                eye[3]='#'+[reds,greens,blues].map(channel=>channel.sort((a,b)=>a-b)[Math.floor(channel.length/2)].toString(16).padStart(2,'0')).join('');
            }
        }
        for(let y=0;y<height;y++) image.copy(rgba,(stride*y+i*width)*4,y*width*4,(y+1)*width*4);
        return lids;
    });
    const gaze=[Math.round((lids[1][0][0]+lids[1][1][0])/2),lids[1][0][1]];
    if (['hossein','hanna'].includes(id)) for(const row of lids) row.length=0;
    const webp=run('convert',['-size',stride+'x'+height,'-depth','8','rgba:-','-quality','94','webp:-'],rgba);
    if (webp.length>334360) throw Error('Oversized strip '+id);
    const archiveSlot = i => 'archive[' + Math.abs(i) + ']' + (i<0 ? '.flip' : '');
    const rear = quarter?.slots?.map(archiveSlot) ?? ['profile+back.flip','profile+back'];
    const slotSources = spec
        ? ['front','quarter.flip','profile.flip',rear[0],'back',rear[1],'profile','quarter']
        : actor.order.map(archiveSlot);
    const marks={ master:actor.input??actor.source, sheetSha256:digest(original), quarter, slotSources,
        chin, gaze, lids, bytes:webp.length, stripSha256:sha(webp) };
    return { slug:id, marks, webp };
}

const folder=resolve(process.argv[3] ?? join(import.meta.dirname,'heads'));
const input=resolve(process.argv[2]??'.');
const files=new Map(readdirSync(input).filter(n=>n.endsWith('.webp')).map(n=>[digest(join(input,n)),join(input,n)]));
const rows=Object.entries(sources).map(([slug,source])=>bake({slug,...source},files));
mkdirSync(folder,{recursive:true});
for (const {slug,webp} of rows) writeFileSync(join(folder,slug+'.webp'),webp);
writeFileSync(join(folder,'layout.json'),'{\n'+rows.map(({slug,marks})=>'  "'+slug+'": '+JSON.stringify(marks)).join(',\n')+'\n}\n');
