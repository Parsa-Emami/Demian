import { galleryArt } from './portraits.mjs';
import { look } from './session.mjs';

const light={
    helia:'#eebb75',hannaneh:'#f1c6a9',negar:'#ffdb62',mojtaba:'#ff8d4a',rez:'#d2966b',
    zohre:'#ff6680',sinoo:'#ffa43e',matin:'#a2cce2',pezhman:'#d59e68',darya:'#e6a37e',
    arsal:'#ffcb72',ainaz:'#f7e8ab',amin:'#4fdfd1',amirreza:'#8dbdff',dandelox:'#d590f8',
    elaheh:'#dea1b7',hanna:'#f1b075',hossein:'#a4c7ce',iman:'#f36d69',kiana:'#b39bd2',
    marjan:'#eba181',mobina:'#ff5180',mohana:'#d878ae',mori:'#79a8ff',sadro:'#b7a8dc',
    setayesh:'#f39766',tiam:'#ff65ae',uzudi:'#a3bd7a',yalda:'#91bed7',
};

export function lightCard(node,slug) {
    node.style.setProperty('--actor-light',light[slug] ?? '#ecc58c');
}

export function lobbyHero(root) {
    const player=root.querySelector('.lobby__player');
    const figure=player.querySelector('[data-lobby-figure]');
    const opener=document.createElement('button');
    opener.type='button';
    opener.className='ensemble-opener';
    opener.setAttribute('aria-controls','character-manager-sidebar');
    player.removeAttribute('aria-hidden');
    lightCard(root.querySelector('.lobby'),look);
    player.append(opener);
    opener.append(figure);
    return opener;
}

export function showcase(shell,hero,current,leave) {
    const stage=hero.querySelector('.character-selection__stage');
    const face=stage.querySelector('[data-selection-art]');
    const caption=hero.querySelector('figcaption');
    const orbit=caption.querySelector('[data-helia-view]');
    const controls=document.createElement('div');
    controls.className='ensemble-actions';
    caption.append(controls);
    controls.append(orbit);
    if (document.querySelector('meta[name="practice-copy"]')?.content==='public') {
        const sheet=document.createElement('a');
        sheet.dataset.ensembleSheet=look;
        sheet.href='sheets.html#'+look;
        sheet.tabIndex=0;
        sheet.textContent='شیت شخصیت';
        sheet.setAttribute('aria-label','شیت شخصیت '+current.name);
        sheet.addEventListener('click',event=>{ if(!leave())event.preventDefault(); });
        controls.append(sheet);
    }

    const zoom=document.createElement('button');
    zoom.type='button';
    zoom.className='ensemble-zoom';
    stage.removeAttribute('aria-hidden');
    stage.append(zoom);
    const figure=new Image();
    figure.alt='';
    figure.decoding='async';
    figure.dataset.ensembleFigure=look;
    zoom.append(face,figure);
    const hint=document.createElement('span');
    zoom.append(hint);
    lightCard(hero,look);
    function focusPortrait(portrait) {
        zoom.dataset.frame=portrait?'portrait':'figure';
        hint.textContent=portrait?'تمام‌قد':'چهره';
        zoom.setAttribute('aria-label',(portrait?'نمای تمام‌قد ':'نمای چهرهٔ ')+current.name);
    }
    focusPortrait(false);
    zoom.addEventListener('click',()=>focusPortrait(zoom.dataset.frame==='figure'));
    figure.onerror=()=>{
        focusPortrait(true);
        hint.hidden=true;
        zoom.disabled=true;
    };
    figure.src=galleryArt(look).figure;

    const badge=caption.querySelector('small');
    const name=caption.querySelector('[data-selection-name]');
    const latin=caption.querySelector('[data-selection-latin]');
    const active=badge.textContent;
    let pending;
    let candidate;
    function restore() {
        clearTimeout(pending);
        candidate?.remove();
        candidate=null;
        if(!hero.dataset.preview)return;
        name.textContent=current.name;
        latin.textContent=current.slug.toUpperCase();
        badge.textContent=active;
        delete hero.dataset.preview;
        lightCard(hero,look);
    }
    function preview(row) {
        restore();
        if (row.slug===look || shell.dataset.saveData==='true' || navigator.connection?.saveData) return;
        pending=setTimeout(async()=>{
            const image=new Image();
            image.alt='';
            const peek=document.createElement('div');
            candidate=peek;
            peek.className='ensemble-peek';
            const frame=zoom.dataset.frame;
            image.src=galleryArt(row.slug)[frame];
            try {await image.decode();} catch {return;}
            if (candidate!==peek) return;
            peek.append(image);
            const title=document.createElement('b');
            title.textContent='پیش‌نمایش';
            name.textContent=row.name;
            latin.textContent=row.slug.toUpperCase();
            badge.textContent=title.textContent;
            peek.append(title);
            lightCard(hero,row.slug);
            hero.dataset.preview=row.slug;
            stage.append(peek);
        },150);
    }
    return {preview,restore};
}
