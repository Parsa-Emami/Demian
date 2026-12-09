import { ALL_MANIFEST_SLUGS, BUILTIN_CHARACTER_LABELS } from './manifests/CharacterManifestRegistry.js';

// Public presentation only. No roster filtering, asset overrides or selection authority.
export function validateShowcase(input){
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||
        !Object.hasOwn(input,'schema')||!Object.hasOwn(input,'slugs')||input.schema!==1||
        !Array.isArray(input.slugs)||input.slugs.length>8||
        input.slugs.some(s=>typeof s!=='string'||!ALL_MANIFEST_SLUGS.includes(s))||
        new Set(input.slugs).size!==input.slugs.length)throw Error('Invalid character showcase.');
    return Object.freeze({schema:1,slugs:Object.freeze([...input.slugs])});
}
export function applyShowcase(document,input){
    const root=document.querySelector('[data-tenant-character-showcase]');
    if(!root)return false;
    const list=root.querySelector('[data-showcase-list]');
    if(!list)return false;
    root.hidden=true;list.replaceChildren();
    if(input===null)return false;
    let profile;try{profile=validateShowcase(input);}catch{return false;}
    for(const slug of profile.slugs){
        const li=document.createElement('li');
        li.textContent=BUILTIN_CHARACTER_LABELS[slug];li.dataset.showcaseSlug=slug;list.append(li);
    }
    root.hidden=profile.slugs.length===0;return !root.hidden;
}
export function mountShowcase(document){
    const raw=document.querySelector('meta[name="demian-character-showcase"]')?.getAttribute('content');
    let profile=null;if(raw&&raw.length<=1024){try{profile=JSON.parse(raw);}catch{}}
    return applyShowcase(document,profile);
}
