import { ROSTER_FILES } from './CombatReferenceAssets.js';
import { ROSTER_PROFILES, ROSTER_TIMING, rosterPose } from './CombatRosterPose.js';
import { paintRosterFrame } from './CombatRosterPaint.js';
import { COMBAT_TICK_RATE } from './CombatRules.js';

const cache = new WeakMap();
const columns = 6;
const rows = 4;
const validHash = value => /^[a-f0-9]{64}$/.test(value);
const frameWidth = 272, frameHeight = 252, center = 136, ground = 204;

function requireArt(ok) {
    if (!ok) throw new Error('Invalid Practice roster combat pack');
}

export function validateRosterPack(data, image) {
    requireArt(data?.version==='roster-v1' && data.standard==='DCS-V16-C' && data.status==='practice-candidate'
        && data.tickRate===COMBAT_TICK_RATE && validHash(data.pageHash) && validHash(data.poseHash)
        && data.size?.[0]===768 && data.size[1]===672
        && image.naturalWidth===data.size[0] && image.naturalHeight===data.size[1]);
    for (const [id,size] of Object.entries(ROSTER_PROFILES)) requireArt(data.profiles?.[id]===size);
    for (const [id,clip] of Object.entries(ROSTER_TIMING)) {
        const frames=data.poses?.[id];
        requireArt(Array.isArray(frames) && frames.length===clip.durations.length
            && frames.every(row=>Array.isArray(row) && row.length===13 && row.every(n=>Number.isFinite(n)&&Math.abs(n)<=100)));
    }
    for (const [slug,actor] of Object.entries(data.actors)) {
        requireArt(/^[a-z]+$/.test(slug) && validHash(data.sources?.[slug]?.pageHash)
            && ['high','spring','close'].includes(actor.stance) && actor.build>=.8 && actor.build<=1.2
            && Array.isArray(actor.palette) && actor.palette.length===4 && actor.palette.every(color=>/^[a-f0-9]{6}$/.test(color)));
        for (const side of ['right','left']) {
            const box=actor[side];
            requireArt(Array.isArray(box) && box.length===7 && box.every(Number.isInteger));
            const [x,y,w,h,anchor,neck,ends]=box;
            requireArt(x>=0 && y>=0 && x+w<=image.naturalWidth && y+h<=image.naturalHeight
                && anchor>0 && anchor<w && neck>0 && neck<=ends && ends<h && validHash(data.sources[slug][side]?.rgba));
        }
    }
    return {data,image};
}

async function verifiedBytes(path, hash, signal) {
    const response=await fetch(new URL(path,document.baseURI),{signal});
    requireArt(response.ok);
    const bytes=await response.arrayBuffer();
    requireArt(bytes.byteLength<=448*1024);
    if (globalThis.crypto?.subtle) {
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        requireArt(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===hash);
    }
    return bytes;
}

async function readRoster(signal) {
    const bytes=await verifiedBytes(ROSTER_FILES.manifest, ROSTER_FILES.digest, signal);
    const data=JSON.parse(new TextDecoder().decode(bytes));
    const page=await verifiedBytes(ROSTER_FILES.page, data.pageHash, signal);
    const url=URL.createObjectURL(new Blob([page],{type:'image/webp'}));
    try {
        const image=new Image();
        image.src=url;
        await image.decode();
        return validateRosterPack(data,image);
    } finally { URL.revokeObjectURL(url); }
}

export function createRosterRig({data,image},character,profile) {
    if (!Object.hasOwn(data.actors,character)) return null;
    const actor=data.actors[character];
    const bodyHeight=ROSTER_PROFILES[profile];
    requireArt(Number.isInteger(bodyHeight));
    const scale=bodyHeight/140;
    const width=Math.ceil(frameWidth*scale), height=Math.ceil(frameHeight*scale);
    const pivot=[Math.round(center*scale),Math.round(ground*scale)];
    const canvas=document.createElement('canvas');
    canvas.width=width*columns;
    canvas.height=height*rows;
    const ctx=canvas.getContext('2d');
    requireArt(ctx);
    ctx.imageSmoothingEnabled=false;
    const slots=new Map();
    function frame(direction,id,index) {
        const key=direction+'/'+id+'/'+index;
        if (slots.has(key)) return slots.get(key);
        const pose=rosterPose(actor,direction,id,index,data.poses[id][index]);
        let slot=slots.size;
        if (slot===rows*columns) {
            const first=slots.keys().next().value;
            slot=slots.get(first).slot;
            slots.delete(first);
        }
        const x=slot%columns*width, y=Math.floor(slot/columns)*height;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x,y,width,height);
        ctx.clip();
        ctx.clearRect(x,y,width,height);
        ctx.translate(x+pivot[0],y+pivot[1]);
        ctx.scale(scale,scale);
        paintRosterFrame(ctx,image,actor,pose,direction);
        ctx.restore();
        const result={slot, image:canvas, rect:[x,y,width,height,0,0], pivot,bodyHeight,
            groundContact:pose.contacts, sockets:pose.sockets};
        if (actor.pet) {
            const [sx,sy]=actor[direction];
            const [ox,oy,w,h]=actor.pet[direction==='right'?0:1];
            result.pet={image,rect:[sx+ox,sy+oy,w,h],offset:-pose.facing*30};
        }
        slots.set(key,result);
        return result;
    }
    return { character, profile, sourceHash:data.sources[character].pageHash, bodyHeight, pivot,
        clips:{left:ROSTER_TIMING,right:ROSTER_TIMING}, rig:{frame, capacity:columns*rows, bytes:canvas.width*canvas.height*4} };
}

export async function loadRosterRig(character, profile, signal) {
    if (signal?.aborted) return null;
    try {
        let request=signal && cache.get(signal);
        if (!request) {
            request=readRoster(signal);
            if (signal) cache.set(signal,request);
        }
        const atlas=await request;
        return signal?.aborted ? null : createRosterRig(atlas,character,profile);
    } catch {
        if (signal) cache.delete(signal);
        return null;
    }
}
