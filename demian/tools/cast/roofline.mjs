import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';
import { subjectTexture } from '../../resources/js/game/characters/ClassicSubject.js';
import { paintClimber } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { paintHannaneh } from '../../resources/js/game/rendering2d/HannanehClassic.js';
import { RoofCourse, sections, clamp } from '../../resources/js/game/games/roofline/RoofCourse.js';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { paintRoof } from '../../resources/js/game/games/roofline/RoofStage.js';
import { subjects } from './subjects.mjs';
import { paint } from './paint.mjs';
import { dress } from './poses.mjs';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const c = canvas.getContext('2d',{alpha:false});
const settings = new SettingsStore();
const roster = [{slug:'helia',name:'هلیا'}, {slug:'hannaneh',name:'حنانه'}, ...subjects];
const query = new URLSearchParams(location.search);
const looks = $('#cast');
for (const subject of roster) looks.add(new Option(subject.name,subject.slug));
const slug = roster.find(a=>a.slug===query.get('look'))?.slug ?? 'helia';
looks.value = slug;
$('#back').href = 'play.html?look='+slug;
looks.onchange = () => location.search = '?look='+looks.value;
const subject = subjects.find(a=>a.slug===slug);
const settingsKeys = { ArrowUp:'up', KeyW:'up', ArrowDown:'down', KeyS:'down', ArrowLeft:'left',
    KeyA:'left', ArrowRight:'right', KeyD:'right', Space:'jump', ShiftLeft:'walk', ShiftRight:'walk' };
const pressed = new Map();
const held = key => [...pressed.values()].includes(key);
const images = [];
const camera = { x:0, y:0 };
let course, paused, start, accumulator, lastPanel, art, queued, gamepadJump;
let w, h;

function size() {
    const { width,height }=canvas.getBoundingClientRect();
    const scale = Math.min(1.65,Math.max(.55,Math.min(height/420,width/460)));
    const density = Math.min(devicePixelRatio || 1, navigator.connection?.saveData ? 1 : 2, 2200/width,1700/height);
    canvas.width = Math.round(width*density);
    canvas.height = Math.round(height*density);
    w=width/scale;
    h=height/scale;
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    if(course) frame(true);
}

function actor(ctx,state,reduced) {
    const pose=roofPose(state,slug,reduced);
    ctx.lineCap=ctx.lineJoin='round';
    if (subject) paint(ctx,subject,art,dress(pose,pose.action,state.phase%1));
    else if (slug==='helia') paintClimber(ctx,pose,art);
    else {
        ctx.scale(pose.mirror?-1:1,1);
        paintHannaneh(ctx,pose,art);
    }
}

function frame(snap) {
    const state=course;
    const reduced = settings.resolvedReducedMotion();
    const targetX=clamp(state.x-w*.36,-105,Math.max(-105,2200-w));
    const anchor=state.mode==='air' ? clamp(state.platforms[state.checkpoint].y-state.y,0,65) : 0;
    const targetY=state.y+anchor*.76-h*.69;
    const ease=snap||reduced ? 1 : .14;
    camera.x+=(targetX-camera.x)*ease;
    camera.y+=(targetY-camera.y)*ease;
    paintRoof(c,state,actor,images,camera,w,h,reduced);
    const i=sections.findLastIndex(([x])=>state.x>=x);
    const finish=state.mode==='finish';
    const key=[i,finish,paused,!!state.refused,state.mode==='hang'].join();
    canvas.dataset.motion=state.mode;
    $('progress').value=finish?5:clamp(state.x/402,0,4.99);
    if(key===lastPanel) return;
    lastPanel=key;
    $('h2').textContent=paused?'مکث':finish?'فانوس روشن شد':(i+1).toLocaleString('fa-IR')+' از ۵  ·  '+sections[i][1];
    $('p').textContent=paused?'برای ادامه دکمهٔ ادامه را بزن.':finish?'مسیر را کامل کردی. شخصیت دیگری را هم امتحان کن.':
        state.refused?'آجر قرمز لغزنده است. از کنار آن بالا برو.':state.mode==='hang'?'با ↑ بالا برو، با ← و → جابه‌جا شو یا با ↓ رها کن.':sections[i][2];
    $('#pause').disabled=finish;
}

function clear() {
    pressed.clear();
    queued = false;
    for(const button of document.querySelectorAll('[data-key]')) button.dataset.held='false';
}

function reset() {
    clear();
    paused=false;
    course=new RoofCourse();
    $('#pause').textContent='مکث';
    accumulator=0;
    start=performance.now();
    frame(true);
}

function pause() {
    if (!course || course.mode==='finish') return;
    paused=!paused;
    clear();
    $('#pause').textContent=paused?'ادامه':'مکث';
    frame(false);
}

function update() {
    const pad=navigator.getGamepads?.()?.[0];
    const button=i=>!!pad?.buttons[i]?.pressed;
    const axis=i=>Math.abs(pad?.axes[i]??0)>.2?pad.axes[i]:0;
    const x=Number(held('right')||button(15))-Number(held('left')||button(14)) || axis(0);
    const y=Number(held('down')||button(13))-Number(held('up')||button(12)) || axis(1);
    course.step({x,y,jump:queued||(button(0)&&!gamepadJump),walk:held('walk')||button(4)});
    gamepadJump=button(0);
    queued=false;
}

function animate(now) {
    if (!paused && course.mode!=='finish') {
        accumulator+=Math.max(0,Math.min(100,now-start));
        while(accumulator>=1000/60) {
            update();
            accumulator-=1000/60;
        }
        frame(false);
    }
    start=now;
    requestAnimationFrame(animate);
}

function bind() {
    for(const button of document.querySelectorAll('[data-key]')) {
        const key=button.dataset.key;
        button.onpointerdown=event=>{
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            pressed.set(event.pointerId,key);
            if(key==='jump') queued=true;
            button.dataset.held='true';
        };
        button.onlostpointercapture=button.onpointerup=button.onpointercancel=event=>{
            pressed.delete(event.pointerId);
            button.dataset.held=String(held(key));
        };
    }
    addEventListener('keydown',event=>{
        if(event.target===looks || event.metaKey || event.altKey || event.ctrlKey) return;
        if(event.code==='KeyP' && !event.repeat) pause();
        const key=settingsKeys[event.code];
        if(!key || (event.code==='Space' && event.target.tagName==='BUTTON')) return;
        event.preventDefault();
        pressed.set(event.code,key);
        if(key==='jump' && !event.repeat) queued=true;
    });
    addEventListener('keyup',event=>pressed.delete(event.code));
    addEventListener('blur',clear);
    document.addEventListener('visibilitychange',()=>{if(document.hidden && !paused) pause();});
    $('#reset').onclick=()=>{ reset(); $('#reset').blur(); };
    $('#pause').onclick=()=>{ pause(); $('#pause').blur(); };
    new ResizeObserver(size).observe(canvas);
}

async function launch() {
    const backdrops=['magnolia-v1/canal','salon-v1/skyline'];
    for (const file of backdrops.slice(0,navigator.connection?.saveData?1:2)) {
        const image=new Image();
        image.src='assets/environments/'+file+'.webp';
        images.push(image);
    }
    if(subject) {
        art=new Image();
        art.src='ensemble/'+slug+'.webp';
        await art.decode();
        if(art.naturalWidth!==1344 || art.naturalHeight!==208) throw Error('Wrong character strip');
    } else art=(await subjectTexture(slug)).turnaround;
    size();
    reset();
    bind();
    requestAnimationFrame(animate);
}

launch().catch(error=>{
    $('p').textContent='مسیر بارگیری نشد. صفحه را دوباره باز کن.';
    console.error(error);
});
