import { subjects } from '../subjects.mjs';

const query = new URLSearchParams(location.search);
const preference='demian.practice.classic.look';
let previous;
try {
    previous=localStorage.getItem(preference) ?? localStorage.getItem('demian.character.slug.v1');
} catch {}
const choice=query.get('look');
const requested=choice==='helia' || choice==='hannaneh' || subjects.some(row=>row.slug===choice) ? choice : previous;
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
export const leadName=actor?.name ?? (rig==='hannaneh'?'حنانه':'هلیا');
const link=document.querySelector('[data-screen="cafe-menu"] .menu-character-button');

const ready = (async ()=>{
    if (actor) {
        head.src = new URL('ensemble/'+actor.slug+'.webp'+__CAST_REVISION__,document.baseURI).href;
        await head.decode();
        if (head.naturalWidth!==1344 || head.naturalHeight!==208) throw Error('Invalid character strip');
    }
    try { localStorage.setItem(preference,look); } catch {}
    root.dataset.lookReady=look;
})().catch(error=>{
    link.textContent='خطا در بارگذاری شخصیت · بازگشت';
    link.addEventListener('click',()=>{location.href=studio+'#'+look;});
    throw error;
});

export { ready };
export function mark(kind, key, heading) {
    metrics[kind]++;
    metrics.last={kind,key,heading};
}

if (query.get('measure')==='1') {
    Object.defineProperty(window,'demianPreview',{value:{look,rig,metrics}});
}
