// Presentation-only: no fetch, no token storage, no HTML or arbitrary URLs.
export const FONTS=Object.freeze(['default','vazirmatn','system-sans','system-serif']);
export function validateMedia(input){
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||!Object.hasOwn(input,'font')||!Object.hasOwn(input,'logo')||!FONTS.includes(input.font))throw Error('Invalid media.');
    const logo=input.logo;
    if(logo===null)return {font:input.font,logo:null};
    if(typeof logo!=='object'||Object.keys(logo).length!==3||logo.mime!=='image/png'||typeof logo.sha256!=='string'||logo.sha256.length!==64||!/^[0-9a-f]{64}$/.test(logo.sha256)||typeof logo.base64!=='string'||logo.base64.length>349528||logo.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(logo.base64))throw Error('Invalid media.');
    const raw=atob(logo.base64);
    if(btoa(raw)!==logo.base64||raw.length>262144||raw.length<33||raw.slice(0,8)!=='\x89PNG\r\n\x1a\n'||raw.slice(12,16)!=='IHDR')throw Error('Invalid PNG.');
    const view=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
    if(view.getUint32(8)!==13||view.getUint32(16)<1||view.getUint32(16)>512||view.getUint32(20)<1||view.getUint32(20)>512)throw Error('Invalid PNG.');
    return {font:input.font,logo:{mime:'image/png',sha256:logo.sha256,base64:logo.base64}};
}
const generations=new WeakMap();
export async function applyBrandMedia(document,input){
    const root=document.querySelector('[data-demian-brand]');
    if(!root)return false;
    const image=root.querySelector('[data-brand-logo]');if(!image)return false;
    const generation=(generations.get(root)??0)+1;generations.set(root,generation);
    const old=root.dataset.brandMediaSource;
    if(old){const fallback=root.dataset.brandMediaFallback;image.onerror=null;if(fallback){image.setAttribute('src',fallback);image.hidden=false;}else{image.removeAttribute('src');image.hidden=true;}}
    delete root.dataset.brandMediaSource;delete root.dataset.brandMediaFallback;delete root.dataset.brandFont;
    if(root.hidden||input===null)return false;
    let v;try{v=validateMedia(input);}catch{return false;}
    if(v.logo){
        try{
            const bytes=Uint8Array.from(atob(v.logo.base64),c=>c.charCodeAt(0));
            const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
            if(digest!==v.logo.sha256)return false;
        }catch{return false;}
        if(generations.get(root)!==generation||root.hidden)return false;
        const src='data:image/png;base64,'+v.logo.base64;
        root.dataset.brandMediaFallback=image.getAttribute('src')??'';
        root.dataset.brandMediaSource='true';
        image.onerror=()=>{if(generations.get(root)!==generation)return;void applyBrandMedia(document,null);};
        image.setAttribute('src',src);image.hidden=false;
    }
    root.dataset.brandFont=v.font;return true;
}
export function mountBrandMedia(document){
    const raw=document.querySelector('meta[name="demian-brand-media"]')?.getAttribute('content');
    let profile=null;
    if(raw&&raw.length<=351000){try{profile=JSON.parse(raw);}catch{}}
    return applyBrandMedia(document,profile);
}
