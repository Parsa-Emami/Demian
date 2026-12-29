import { frameAt, frameStart, samplePose } from './poses.mjs';
import { paint } from './paint.mjs';

const $ = id => document.getElementById(id);
const { motion, cast } = JSON.parse($('payload').textContent);
const images = cast.map(({ texture }) => Object.assign(new Image(), { src:texture }));
const dirNames = {e:'شرق', w:'غرب', s:'جنوب', n:'شمال', ne:'شمال شرق', nw:'شمال غرب', sw:'جنوب غرب', se:'جنوب شرق', right:'راست', left:'چپ'};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screen = $('screen').getContext('2d');
const modeButtons = [...$('modes').children];
let person = 0, group='world', clip, frame=0, playing=false, time=0, stamp=0;
const poses = new Map();
const actor = () => cast[person];
const asset = () => images[person];
const sample = i => {
    const id = i + ':' + $('still').checked;
    if (!poses.has(id)) poses.set(id,samplePose(motion,clip,i,$('still').checked));
    return poses.get(id);
};

function draw() {
    const p = sample(frame);
    screen.clearRect(0,0,1120,640);
    screen.fillStyle = '#09111a30';
    screen.fillRect(0,540,1120,100);
    screen.fillStyle = '#cee9ee42';
    screen.fillRect(0,539,1120,2);
    screen.fillRect(338,105,1,397);
    screen.drawImage(asset(),p.facing*168,0,168,208,2,111,336,416);
    screen.save();
    screen.translate(718,540);
    screen.scale(3.84,3.84);
    screen.beginPath();
    screen.ellipse(0,0,34,4,0,0,Math.PI*2);
    screen.fillStyle = '#10172672';
    screen.fill();
    paint(screen,actor(),asset(),p,$('bones').checked);
    screen.restore();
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
    $('identity').textContent=[actor().source,actor().sheetSha256,'Source slots (negative = reflected) '+actor().order.join(', '),'Reference '+motion.releaseId].join(' · ');
    [...$('cast').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===i));
    draw();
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
    seek(0);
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
        paint(ctx,actor(),asset(),sample(i));
        ctx.restore();
    });
    page.toBlob(blob=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download=[actor().slug,group,clip.name,clip.direction,'draft'].join('-')+'.png';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    });
}

async function start() {
    await Promise.all(images.map(image=>image.decode()));
    cast.forEach(({name},i)=>{
        const button=document.createElement('button');
        button.textContent=name;
        button.onclick=()=>selectSubject(i);
        $('cast').append(button);
    });
    modeButtons.forEach(button=>button.onclick=()=>selectClip(button.value,clip.name,button.value==='combat'?'right':'e'));
    for (const id of ['direction','action']) $(id).onchange=()=>selectClip(group,$('action').value,$('direction').value);
    $('bones').onchange=draw;
    $('still').checked=reduce;
    $('still').onchange=()=>{
        if ($('still').checked) toggle(false);
        draw();
    };
    $('play').onclick=()=>toggle(!playing);
    $('export').onclick=exportStrip;
    const pauseAt=i=>{ toggle(false); seek(i); };
    $('seek').oninput=()=>pauseAt(Number($('seek').value));
    $('prev').onclick=()=>pauseAt(frame-1);
    $('next').onclick=()=>pauseAt(frame+1);
    document.addEventListener('keydown',e=>{
        if (e.target.matches('input,select') || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        pauseAt(frame+(e.key==='ArrowRight'?1:-1));
    });
    document.addEventListener('visibilitychange',()=>{ stamp=performance.now(); });
    selectClip('world','run','se');
    selectSubject(0);
    toggle(!reduce);
    requestAnimationFrame(advance);
}
start();
