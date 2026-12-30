import { sheet } from './sheet.mjs';

const $=id=>document.getElementById(id);
const book=JSON.parse($('payload').textContent);
const {cast}=book;
const roster=$('roster');
const page=$('page');
const canvas=page.getContext('2d');
let request=0;
let current;
const font=document.fonts.load('900 24px Vazir','هلیا').catch(()=>null);
async function load(src) {
    const image=new Image();
    image.src=src+'?rev='+encodeURIComponent(book.release);
    await image.decode();
    return image;
}

async function select() {
    const selection=++request;
    const actor=cast.find(a=>a.slug===location.hash.slice(1))??cast[0];
    const {slug,name}=actor;
    current=slug;
    roster.value=slug;
    $('zoom').setAttribute('aria-pressed','false');
    page.removeAttribute('data-sheet');
    page.setAttribute('aria-busy','true');
    canvas.clearRect(0,0,page.width,page.height);
    $('retry').hidden=true;
    $('save').disabled=$('print').disabled=true;
    $('status').textContent='در حال آماده‌سازی شیت '+name+'…';
    $('launch').href='./?look='+slug;
    $('launch').textContent='بازی با '+name;
    $('motion').href='cast.html#'+slug;
    document.title=name+' | شیت شخصیت‌های دمیان';
    page.setAttribute('aria-label','چهار نما و شش حرکت '+name);
    try {
        const [figure,strip]=await Promise.all([load(actor.figure),load(actor.strip),font]);
        if (selection!==request) return;
        sheet(canvas,book,actor,figure,strip);
        page.dataset.sheet=slug;
        $('status').textContent=name+' · '+actor.reference;
        $('save').disabled=$('print').disabled=false;
    } catch (error) {
        if (selection!==request) return;
        console.error(error);
        $('status').textContent='شیت '+name+' باز نشد. اتصال اینترنت را بررسی کن.';
        $('retry').hidden=false;
    } finally {
        if (selection===request) page.setAttribute('aria-busy','false');
    }
}

function move(direction) {
    location.hash=cast[(roster.selectedIndex+direction+cast.length)%cast.length].slug;
}
for (const [i,actor] of cast.entries()) roster.add(new Option(String(i+1).padStart(2,'0')+' · '+actor.name,actor.slug));
roster.onchange=()=>{location.hash=roster.value;};
$('previous').onclick=()=>move(-1);
$('next').onclick=()=>move(1);
$('retry').onclick=select;
$('print').onclick=()=>window.print();
$('zoom').onclick=event=>{
    const box=page.getBoundingClientRect();
    const u=event.detail?(event.clientX-box.left)/box.width:.5;
    const v=event.detail?(event.clientY-box.top)/box.height:.5;
    const enlarge=$('zoom').getAttribute('aria-pressed')!=='true';
    $('zoom').setAttribute('aria-pressed',String(enlarge));
    const view=$('viewport');
    view.scrollLeft=u*page.clientWidth-view.clientWidth/2;
    view.scrollTop=v*page.clientHeight-view.clientHeight/2;
};
$('save').onclick=()=>{
    const slug=current;
    page.toBlob(blob=>{
        if (!blob) return;
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download='Demian-'+slug+'.png';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    });
};
window.addEventListener('hashchange',select);
select();
