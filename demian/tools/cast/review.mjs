import { frameAt, frameStart, samplePose } from './poses.mjs';
import { paintReference } from './pair.mjs';
import { paint } from './paint.mjs';

const $ = id => document.getElementById(id);
const { motion, cast:others, references, runner } = JSON.parse($('payload').textContent);
const cast = [...references,...others];
const localBuild = !!document.querySelector('meta[name="practice-copy"]');
const linked=localBuild && location.protocol!=='file:';
if (localBuild && !linked) $('local-help').hidden=false;
runner.image=new Image();
const images=cast.map(()=>new Image());
const pending=new WeakMap();
const decoded=new WeakSet();
function load(image,texture) {
    if (!pending.has(image)) {
        image.src=texture;
        pending.set(image,image.decode().then(()=>decoded.add(image),error=>{
            pending.delete(image);
            throw error;
        }));
    }
    return pending.get(image);
}
const dirNames = {e:'شرق', w:'غرب', s:'جنوب', n:'شمال', ne:'شمال شرق', nw:'شمال غرب', sw:'جنوب غرب', se:'جنوب شرق', right:'راست', left:'چپ'};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screen = $('screen').getContext('2d');
const modeButtons = [...$('modes').children];
let person = 0, group='world', clip, frame=0, playing=false, time=0, stamp=0;
let comparePreferred=$('compare').checked;
const poses = new Map();
const actor = () => cast[person];
const asset = () => images[person];
const sample = i => {
    const id = i + ':' + $('still').checked;
    if (!poses.has(id)) poses.set(id,samplePose(motion,clip,i,$('still').checked));
    return poses.get(id);
};

function render(target,i,p,guide=false) {
    if (cast[i].baseline) paintReference(target,cast[i].slug,images[i],motion,clip,p,runner);
    else paint(target,cast[i],images[i],p,guide);
}

function prepare() {
    const needed=[[asset(),actor().texture]];
    if ($('compare').checked) needed.push([images[0],cast[0].texture]);
    if (group==='runner' && (person===0 || $('compare').checked)) needed.push([runner.image,runner.texture]);
    const missing=needed.filter(([image])=>!decoded.has(image));
    $('export').disabled=missing.length>0;
    $('stage').setAttribute('aria-busy',String(missing.length>0));
    if (!missing.length) { draw(); return; }
    screen.clearRect(0,0,1120,640);
    $('reference').textContent='';
    $('caption').textContent='';
    $('count').textContent='در حال بارگذاری…';
    const selected=person,mode=group,compare=$('compare').checked;
    const current=()=>selected===person && mode===group && compare===$('compare').checked;
    Promise.all(missing.map(([image,texture])=>load(image,texture))).then(()=>{
        if (current()) prepare();
    },()=>{
        if (!current()) return;
        $('stage').setAttribute('aria-busy','false');
        $('count').textContent='برای تلاش دوباره، شخصیت را انتخاب کن.';
    });
}

function draw() {
    if ($('export').disabled) return;
    const p = sample(frame);
    screen.clearRect(0,0,1120,640);
    screen.fillStyle = '#09111a30';
    screen.fillRect(0,540,1120,100);
    screen.fillStyle = '#cee9ee42';
    screen.fillRect(0,539,1120,2);
    const compare = $('compare').checked;
    const castAt = (i,x,scale) => {
        screen.save();
        screen.translate(x,540);
        screen.scale(scale,scale);
        screen.beginPath();
        screen.ellipse(0,0,34,4,0,0,Math.PI*2);
        screen.fillStyle = '#10172672';
        screen.fill();
        render(screen,i,p,i===person && $('bones').checked);
        screen.restore();
    };
    if (compare) {
        screen.fillRect(559,92,2,397);
        castAt(0,278,3.43);
        castAt(person,840,3.43);
    } else {
        screen.fillRect(337,105,1,397);
        if (actor().baseline) {
            const slot = ({s:0,se:1,e:2,n:3,ne:4})[p.head?.view ?? p.view];
            const index = person===1 && slot>=3 ? 7-slot : slot;
            screen.drawImage(asset(),index*384,0,384,276,6,168,325,234);
        } else screen.drawImage(asset(),p.facing*168,0,168,208,2,111,336,416);
        castAt(person,725,3.68);
    }
    $('reference').textContent=compare?'هلیا':'نمای چهره';
    $('caption').textContent=actor().name;
    $('seek').value=frame;
    $('count').textContent=(frame+1)+' / '+clip.frames.length;
    $('record').textContent=group+' · '+p.key+' · '+(clip.ticks ? clip.ticks[frame]+' ticks @ 60 Hz' : clip.fps+' fps')+' · '+(clip.loop?'loop':'one-shot');
}

function toggle(value) {
    stamp=performance.now();
    playing=value;
    $('play').textContent=playing?'مکث':'پخش';
}

function seek(value) {
    frame=(value+clip.frames.length)%clip.frames.length;
    time=frameStart(clip,frame);
    stamp=performance.now();
    draw();
}

function advance(now) {
    if (playing && !document.hidden) {
        time+=Math.max(0,now-stamp)*Number($('speed').value)/1000;
        const i=frameAt(clip,time);
        if (frame!==i) {
            frame=i;
            draw();
        }
    }
    stamp=now;
    requestAnimationFrame(advance);
}

function selectSubject(i) {
    person=i;
    $('who').textContent=actor().name;
    $('detail').textContent=actor().reference;
    $('signature').hidden=actor().slug!=='arsal';
    if(localBuild && location.protocol!=='file:') history.replaceState(null,'','#'+actor().slug);
    $('identity').textContent=[actor().master ?? actor().source, actor().sheetSha256, actor().baseline?'Classic 17.0':'Source slots '+(actor().slotSources ?? actor().order).join(', '),'Reference '+motion.releaseId].join(' · ');
    $('bones').disabled=actor().baseline;
    $('launch').hidden=!linked;
    if (linked) {
        $('launch').href='play.html?look='+actor().slug;
        $('launch').textContent='بازی با '+actor().name;
    }
    $('compare').disabled=i===0;
    $('compare').checked=i!==0 && comparePreferred;
    [...$('cast').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===i));
    prepare();
}

function selectClip(mode,name,dir) {
    group=mode;
    modeButtons.forEach(el=>el.setAttribute('aria-pressed',el.value===mode));
    const {clips}=motion.groups[group];
    const actions=[...new Set(clips.map(c=>c.name))];
    if (!actions.includes(name)) name=group==='combat'?'light-1':'run';
    const choices=clips.filter(c=>c.name===name);
    clip=choices.find(c=>c.direction===dir) ?? choices[0];
    $('action').replaceChildren(...actions.map(a=>new Option(a,a,false,a===name)));
    $('direction').replaceChildren(...choices.map(c=>new Option(dirNames[c.direction],c.direction,false,c===clip)));
    $('seek').max=clip.frames.length-1;
    poses.clear();
    frame=time=0;
    prepare();
}

function exportStrip() {
    const { cell, pivot }=motion.groups[group].spec;
    const columns=Math.min(8,clip.frames.length);
    const page=document.createElement('canvas');
    page.width=columns*cell;
    page.height=Math.ceil(clip.frames.length/columns)*cell;
    const ctx=page.getContext('2d');
    clip.frames.forEach((_,i)=>{
        ctx.save();
        ctx.translate(i%columns*cell,Math.floor(i/columns)*cell);
        ctx.beginPath();
        ctx.rect(0,0,cell,cell);
        ctx.clip();
        ctx.translate(pivot[0]*cell,pivot[1]*cell);
        ctx.scale(cell/160,cell/160);
        render(ctx,person,sample(i));
        ctx.restore();
    });
    download(page,[actor().slug,group,clip.name,clip.direction,'draft']);
}

function download(page,parts) {
    page.toBlob(blob=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download=parts.join('-')+'.png';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    });
}

const family = $('family');
const sheet = $('sheet');
let generation = 0;
const label = i => cast[i].name + (i===0?' · مرجع اصلی':i===1?' · مرجع دوم':'');

function figure(i,p) {
    const button=document.createElement('button');
    const tile=document.createElement('canvas');
    const ctx=tile.getContext('2d');
    tile.width=tile.height=320;
    const floor=320*motion.groups[group].spec.pivot[1];
    const light=ctx.createRadialGradient(160,171,15,160,171,207);
    light.addColorStop(0,i===0?'#998878':i===1?'#658f8d':'#738594');
    light.addColorStop(1,'#293d50');
    ctx.fillStyle=light;
    ctx.fillRect(0,0,320,320);
    ctx.fillStyle='#bfe0ed70';
    ctx.fillRect(0,Math.round(floor),320,1);
    ctx.translate(160,floor);
    ctx.scale(2,2);
    render(ctx,i,p);
    button.append(tile,document.createTextNode(label(i)));
    button.dataset.slug=cast[i].slug;
    button.onclick=()=>{
        family.close();
        comparePreferred=true;
        selectSubject(i);
        $('cast').children[i].scrollIntoView({block:'nearest',inline:'nearest'});
    };
    return button;
}

async function showFamily() {
    toggle(false);
    const request=++generation;
    const p=sample(frame);
    $('family-pose').textContent=[group,clip.name,clip.direction,(frame+1)+' / '+clip.frames.length].join('  ·  ');
    $('sheet-note').textContent='در حال آماده‌سازی شیت…';
    $('save-sheet').disabled=true;
    sheet.replaceChildren();
    family.showModal();
    family.scrollTop=0;
    try {
        const pending=images.map((image,i)=>load(image,cast[i].texture));
        if (group==='runner') pending.push(load(runner.image,runner.texture));
        await Promise.all(pending);
        if (request!==generation || !family.open) return;
        sheet.replaceChildren(...cast.map((_,i)=>figure(i,p)));
        $('sheet-note').textContent='برای مقایسه با هلیا، روی یکی از شخصیت‌ها بزنید.';
        $('save-sheet').disabled=false;
    } catch {
        if (request===generation) $('sheet-note').textContent='بارگذاری شیت کامل نشد. پنجره را ببندید و دوباره امتحان کنید.';
    }
}

function saveFamily() {
    const page=document.createElement('canvas');
    const cols=5, w=336, h=378;
    page.width=cols*w+16;
    page.height=Math.ceil(cast.length/cols)*h+110;
    const ctx=page.getContext('2d');
    ctx.fillStyle='#101c28';
    ctx.fillRect(0,0,page.width,page.height);
    ctx.fillStyle='#edc377';
    ctx.textAlign='right';
    ctx.font='bold 32px Tahoma, sans-serif';
    ctx.fillText($('family-title').textContent,page.width-20,63);
    ctx.textAlign='left';
    ctx.font='26px monospace';
    ctx.fillText('DEMIAN  /  '+motion.version+'   ·   '+$('family-pose').textContent,20,63);
    ctx.textAlign='center';
    ctx.font='24px Tahoma, sans-serif';
    sheet.querySelectorAll('canvas').forEach((tile,i)=>{
        const x=16+(cols-1-i%cols)*w, y=100+Math.floor(i/cols)*h;
        ctx.drawImage(tile,x,y);
        ctx.fillStyle=i===0?'#edc377':i===1?'#8ad6be':'#eee6d8';
        ctx.fillText(label(i),x+160,y+353);
    });
    download(page,['demian',motion.version,group,clip.name,clip.direction,frame+1,'family']);
}

async function start() {
    if (cast[0].texture.startsWith('data:')) {
        await Promise.all([...images.map((image,i)=>load(image,cast[i].texture)),load(runner.image,runner.texture)]);
    }
    cast.forEach(({name},i)=>{
        const button=document.createElement('button');
        const tile=new Image();
        tile.className='thumb';
        tile.alt='';
        tile.decoding='async';
        tile.src=cast[i].thumbnail;
        button.append(tile,document.createTextNode(name));
        button.dataset.slug=cast[i].slug;
        button.onclick=()=>selectSubject(i);
        $('cast').append(button);
    });
    modeButtons.forEach(button=>button.onclick=()=>selectClip(button.value,clip.name,button.value==='combat'?'right':'e'));
    for (const id of ['direction','action']) $(id).onchange=()=>selectClip(group,$('action').value,$('direction').value);
    $('bones').onchange=draw;
    $('compare').onchange=()=>{ comparePreferred=$('compare').checked; prepare(); };
    $('still').checked=reduce;
    $('still').onchange=()=>{
        if ($('still').checked) toggle(false);
        draw();
    };
    $('signature').onclick=()=>{
        selectClip('runner','slide',clip.direction==='w'?'w':'e');
        toggle(!$('still').checked);
    };
    $('play').onclick=()=>toggle(!playing);
    $('export').onclick=exportStrip;
    $('family-open').onclick=showFamily;
    $('family-close').onclick=()=>family.close();
    $('save-sheet').onclick=saveFamily;
    const pauseAt=i=>{ toggle(false); seek(i); };
    $('seek').oninput=()=>pauseAt(Number($('seek').value));
    $('prev').onclick=()=>pauseAt(frame-1);
    $('next').onclick=()=>pauseAt(frame+1);
    document.addEventListener('keydown',e=>{
        if (family.open || e.target.matches('input,select') || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        pauseAt(frame+(e.key==='ArrowRight'?1:-1));
    });
    document.addEventListener('visibilitychange',()=>{ stamp=performance.now(); });
    const initial=cast.findIndex(a=>a.slug===location.hash.slice(1));
    person=initial<0?1:initial;
    if (new URLSearchParams(location.search).get('pose')==='slide') selectClip('runner','slide','e');
    else selectClip('world','run','se');
    selectSubject(person);
    $('cast').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'});
    toggle(!reduce);
    requestAnimationFrame(advance);
}
start();
