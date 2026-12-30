import { subjects } from '../subjects.mjs';

const query = new URLSearchParams(location.search);
const preference='demian.practice.classic.look';
let previous;
try { previous=localStorage.getItem(preference); } catch {}
const requested = query.get('look') ?? previous;
export const studio = document.querySelector('meta[name="practice-copy"]')?.content==='public'?'cast.html':'index.html';
export const actor = subjects.find(row=>row.slug===requested);
export const rig = requested==='hannaneh'?'hannaneh':'helia';
export const look = actor?.slug ?? rig;
export const label = actor ? actor.slug.toUpperCase()+' / '+actor.name : null;
export const head = new Image();
export const metrics = { world:0, runner:0, combat:0, portrait:0, last:null };
const root = document.documentElement;
if (!document.querySelector('meta[name="practice-copy"]') || document.querySelector('meta[name="demian-arcade-api"]')?.content!=='') {
    throw Error('A standalone practice copy is required');
}
root.dataset.look=look;
export const leadName=actor?.name ?? 'هلیا';
const link=document.querySelector('[data-screen="cafe-menu"] .menu-character-button');
let portrait;
const ready = (async ()=>{
    if (actor) {
        head.src = new URL('ensemble/'+actor.slug+'.webp',document.baseURI).href;
        await head.decode();
        if (head.naturalWidth!==1344 || head.naturalHeight!==208) throw Error('Invalid character strip');
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=344;
        const ctx=canvas.getContext('2d');
        const background=ctx.createRadialGradient(174,184,30,172,140,231);
        background.addColorStop(0,'#97755e');
        background.addColorStop(1,'#192737');
        ctx.fillStyle=background;
        ctx.fillRect(0,0,344,344);
        ctx.imageSmoothingQuality='high';
        const k=324/Math.max(162,actor.chin);
        ctx.drawImage(head,0,0,168,208,172-84*k,172-actor.chin*k/2,168*k,208*k);
        portrait=canvas.toDataURL();
        const avatar=document.querySelector('[data-lobby-active-avatar]');
        if (avatar) avatar.src=portrait;
    }
    try { localStorage.setItem(preference,look); } catch {}
    root.dataset.lookReady=look;
})().catch(error=>{
    link.textContent='خطا در بارگذاری شخصیت · بازگشت';
    link.addEventListener('click',()=>{location.href=studio+'#'+look;});
    throw error;
});

export { ready };
export const picture=()=>portrait;
export function mark(kind, key, heading) {
    metrics[kind]++;
    metrics.last={kind,key,heading};
}

if (query.get('measure')==='1') {
    Object.defineProperty(window,'demianPreview',{value:{look,rig,metrics}});
}
