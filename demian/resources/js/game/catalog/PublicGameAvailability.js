// Public UI preference, never a server-side permission.
export const GAME_IDS=Object.freeze(['open-world','dino-run','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift']);
export function validateGameAvailability(v){
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||v.schema!==1||
        !Object.hasOwn(v,'games')||!Array.isArray(v.games)||v.games.length>GAME_IDS.length||
        v.games.some(g=>typeof g!=='string'||!GAME_IDS.includes(g))||new Set(v.games).size!==v.games.length||
        !v.games.includes('open-world'))throw Error('Invalid public game availability.');
    return Object.freeze({schema:1,games:Object.freeze([...v.games])});
}
export function readPublicGameAvailability(document){
    const raw=document?.querySelector('meta[name="demian-game-availability"]')?.getAttribute('content');
    if(!raw||raw.length>1024)return null;
    try{return validateGameAvailability(JSON.parse(raw));}catch{return null;}
}
export function orderPublicCatalog(catalog,profile){
    if(!profile)return catalog;
    return profile.games.map(id=>catalog.find(g=>g.id===id&&g.available===true)).filter(Boolean);
}
export function publicGameAllowed(profile,id){return profile===null||profile.games.includes(id);}
