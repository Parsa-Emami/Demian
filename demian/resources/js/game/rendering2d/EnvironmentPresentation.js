// Presentation-only configuration; never read by physics, score or replay code.
export const DEFAULT_ENVIRONMENT=Object.freeze({schema:1,palette:'reference',artwork:'reference'});
export const PALETTES=Object.freeze({reference:null,amber:'rgba(232,166,88,0.06)',cool:'rgba(99,151,218,0.06)',sage:'rgba(104,164,118,0.06)'});
const ART=Object.freeze({reference:'assets/lobby/demian-at-dusk.webp',interior:'assets/environments/cafe-runner-v1/interior.webp'});
let active=DEFAULT_ENVIRONMENT;
export function validateEnvironment(input){
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||
        !['schema','palette','artwork'].every(k=>Object.hasOwn(input,k))||input.schema!==1||
        typeof input.palette!=='string'||!Object.hasOwn(PALETTES,input.palette)||typeof input.artwork!=='string'||!Object.hasOwn(ART,input.artwork))throw Error('Invalid environment.');
    return Object.freeze({schema:1,palette:input.palette,artwork:input.artwork});
}
export function mountEnvironment(document){
    const root=document.querySelector('[data-environment-lobby]');
    active=DEFAULT_ENVIRONMENT;
    if(!root)return false;
    delete root.dataset.environmentPalette;
    const art=root.querySelector('[data-environment-art]');
    if(art&&art.getAttribute('src')!==ART.reference)art.setAttribute('src',ART.reference);
    const raw=document.querySelector('meta[name="demian-environment-profile"]')?.getAttribute('content');
    if(!raw||raw.length>512)return false;
    try{active=validateEnvironment(JSON.parse(raw));}catch{return false;}
    if(active.palette!=='reference')root.dataset.environmentPalette=active.palette;
    if(art&&active.artwork!=='reference'){
        art.addEventListener('error',()=>{if(art.getAttribute('src')===ART.interior)art.setAttribute('src',ART.reference);},{once:true});
        art.setAttribute('src',ART[active.artwork]);
    }
    return true;
}
export function environmentPalette({practice=false,quality='balanced'}={}){
    return practice===true&&quality!=='performance'?active.palette:'reference';
}
// One bounded compositing pass, only behind actors; no new Canvas, texture, timer or random numbers.
export function drawEnvironmentWash(ctx,rect,palette){
    const fill=Object.hasOwn(PALETTES,palette)?PALETTES[palette]:null;
    if(!fill||![rect?.x,rect?.y,rect?.width,rect?.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return false;
    ctx.save();
    try{ctx.fillStyle=fill;ctx.fillRect(rect.x,rect.y,rect.width,rect.height);}
    finally{ctx.restore();}
    return true;
}
