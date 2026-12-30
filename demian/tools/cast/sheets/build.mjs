import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { pair } from '../lock.mjs';
import { subjects } from '../subjects.mjs';
import { samplePose } from '../poses.mjs';
import { buildMotion } from '../timeline.mjs';
import { profiles } from './profiles.mjs';

const frameList = [
    ['FRONT','idle','s',0], ['3/4 VIEW','idle','sw',0], ['SIDE','idle','w',0], ['BACK','idle','n',0],
    ['IDLE','idle','se',0], ['WALK','walk','se',0], ['RUN','run','e',0], ['JUMP','jump','se',3],
    ['ATTACK','light-1','right',7], ['WIN','win','se',6], ['SLIDE','slide','e',4],
];

function exposures(site) {
    const motion = buildMotion(site);
    const data = { world:{}, combat:{ right:{} }, joints:{} };
    const joint = index => { data.joints[index]=motion.data.joints[index]; return index; };
    const frames = frameList.map(([label,name,dir,index])=>{
        const group = dir==='right'?'combat':'world';
        const clip = motion.groups[group].clips.find(c=>c.name===name && c.direction===dir);
        const pose = samplePose(motion,clip,index);
        if (group==='world') {
            for (const key of [pose.key,pose.key.replace(/^world_[a-z]+_/,'world_e_')]) {
                data.world[key]=joint(motion.data.world[key]);
            }
        } else {
            const key=pose.key.split('/')[1];
            const record=motion.data.combat.right[key];
            data.combat.right[key]=record;
            joint(record[0]);
        }
        return { label,group,family:clip.family,pose };
    });
    return { data,frames,release:motion.releaseId };
}

export async function buildSheets(site) {
    const local=path=>join(import.meta.dirname,path);
    function file(path) {
        if (!statSync(join(site,path)).size) throw Error('Empty asset '+path);
        return path;
    }
    const cast = [...pair,...subjects].map(actor=>{
        const { slug }=actor;
        if (!profiles[slug]) throw Error('Missing character profile '+slug);
        const baseline=pair.includes(actor);
        const prefix='assets/classic/'+slug+'/17.0/';
        const figure=file(baseline?prefix+'nocturne.webp':'ensemble/cards/'+slug+'-figure.webp');
        const strip=file(baseline?prefix+'turnaround.webp':'ensemble/'+slug+'.webp');
        return { ...actor,baseline,figure,strip };
    });
    if (new Set(cast.map(a=>a.slug)).size!==29) throw Error('Incomplete sheet collection');
    const font=file('ensemble-build/assets/'+readdirSync(join(site,'ensemble-build/assets'))
        .find(name=>/^vazirmatn-arabic-900-normal-.+\.woff2$/.test(name)));
    const joints = { name:'sheet-joints',enforce:'pre',resolveId(id,importer) {
        if (id==='./HeliaJointFit.js' && importer?.includes('/game/rendering2d/')) return local('../fit.mjs');
    }};
    const result=await build({
        configFile:false,publicDir:false,plugins:[joints],logLevel:'error',
        build:{write:false,target:'es2022',minify:'oxc',
            lib:{entry:local('gallery.mjs'),name:'DemianSheets',formats:['iife']}},
    });
    const script=result[0].output.find(item=>item.type==='chunk').code;
    const payload=JSON.stringify({ ...exposures(site),cast }).replaceAll('<','\\u003c');
    const html=readFileSync(local('gallery.html'),'utf8')
        .replace('FONT_PATH',font).replace('SHEET_DATA',()=>payload).replace('SHEET_APP',()=>script);
    writeFileSync(join(site,'sheets.html'),html);
    console.log(cast.length+' character sheets, '+Buffer.byteLength(html)+' bytes plus the selected actor');
}

if (import.meta.filename===resolve(process.argv[1]??'')) await buildSheets(resolve(process.argv[2]));
