import { mountBrandMedia, applyBrandMedia } from './BrandMedia.js';
// Pure public presentation contract, shared by static exporter and browser.
export const DEFAULT_BRAND = Object.freeze({name:'Demian',logo:'demian-wordmark',surface:'#17251e',text:'#fff0d7',accent:'#efb878',onAccent:'#2b1b12'});
const logos=Object.freeze({'demian-wordmark':'assets/environments/cafe-runner-v1/wordmark.png','demian-icon':'icons/demian-192.png',none:null});
const luminance=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
export const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
export function validateBrand(input){
    const keys=Object.keys(DEFAULT_BRAND);
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)&&typeof input[k]==='string'))throw Error('Invalid brand.');
    const v=Object.fromEntries(keys.map(k=>[k,input[k]]));
    if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,63}$/u.test(v.name)||v.name.trim()!==v.name||!Object.hasOwn(logos,v.logo))throw Error('Invalid brand.');
    for(const k of ['surface','text','accent','onAccent'])if(v[k].length!==7||!/^#[0-9a-f]{6}$/.test(v[k]))throw Error('Invalid color.');
    if(contrast(v.surface,v.text)<4.5||contrast(v.accent,v.onAccent)<4.5||contrast(v.surface,v.accent)<3)throw Error('Insufficient contrast.');
    return Object.freeze(v);
}
// No fetch, localStorage, cookies, tenant selector, arbitrary URLs or innerHTML.
// Caller supplies validated public data, never a credential or tenant database snapshot.
export function applyBrand(document, input){
    const root=document.querySelector('[data-demian-brand]');
    if(!root)return false;
    const label=root.querySelector('[data-brand-name]'),image=root.querySelector('[data-brand-logo]');
    if(!label||!image)return false;
    void applyBrandMedia(document,null);
    root.hidden=true;
    label.textContent='';image.hidden=true;image.removeAttribute('src');
    for(const key of ['surface','text','accent','onAccent'])root.style.removeProperty('--brand-'+key);
    if(input===null)return false; // Preserve the original application theme.
    let v;try{v=validateBrand(input);}catch{return false;}
    for(const key of ['surface','text','accent','onAccent'])root.style.setProperty('--brand-'+key,v[key]);
    label.textContent=v.name;
    if(logos[v.logo]!==null){image.setAttribute('src',logos[v.logo]);image.hidden=false;}
    root.hidden=false;return true;
}
export function mountBrand(document){
    const raw=document.querySelector('meta[name="demian-brand-profile"]')?.getAttribute('content');
    let profile=null;
    if(raw&&raw.length<=2048){try{profile=JSON.parse(raw);}catch{}}
    const applied=applyBrand(document,profile);
    if(applied)void mountBrandMedia(document);
    return applied;
}
