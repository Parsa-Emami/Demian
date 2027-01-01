import { basename, join, relative, resolve, sep } from 'node:path';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
import { releaseCharacters } from '../publish_cast.mjs';
import { threeObjectIds } from '../three_object_ids.mjs';
import tailwindcss from '@tailwindcss/vite';
import { buildMotion } from './timeline.mjs';
import { samplePose } from './poses.mjs';
import { renderLab } from './build.mjs';
import { subjects } from './subjects.mjs';

process.env.VITE_DEMIAN_COMBAT_PREVIEW="1";
const root=resolve(import.meta.dirname,'../..');
const publish=process.argv.includes('--public');
const target=resolve(process.argv[2] ?? join(root,'storage/app/qa/ensemble/Practice'));
const base=publish ? target : resolve(root,'../playable');
const source=resolve(root,'resources/js');
const marker='ensemble.json';
const read=file=>readFileSync(file,'utf8');
if (publish && !existsSync(join(target,'release-version.json'))) throw Error('A built Practice site is required');
if (!publish && existsSync(target) && readdirSync(target).length && !existsSync(join(target,marker))) throw Error('Use an empty review directory');
const motion=buildMotion(base);
const idle=motion.groups.world.clips.find(c=>c.name==='idle' && c.direction==='se');
const counts={ rest:samplePose(motion,idle,0) };
for(const [group,{clips,keys}] of Object.entries(motion.groups)) {
    const index=counts[group]={};
    for (const clip of clips) {
        const duration=Math.max(1,clip.frames.length-Number(!clip.loop));
        if (group==='runner') clip.frames.forEach((f,i)=>{index[keys[f]]??=i/duration;});
        else if(group==='combat') clip.frames.forEach((f,i)=>{
            const key=keys[f].split('/')[1];
            if (index[key]!==undefined && index[key]!==i/duration) throw Error('Ambiguous combat timing '+key);
            index[key]=i/duration;
        });
        else index[clip.name]=duration/(['walk','run','sprint'].includes(clip.name)?2:1);
    }
}
const adapters={
    'game/rendering2d/HeliaContours.js':'contours',
    'game/combat/ClassicCombatRenderer.js':'combat',
    'game/rendering2d/HeliaNocturne.js':'runner',
    'game/rendering2d/HannanehClassic.js':'knit',
    'game/characters/HeliaRabbit.js':'companion',
    'game/characters/manifests/CharacterManifestRegistry.js':'labels',
    'game/games/dino-run/RunnerContact.js':'contact',
    'game/games/dino-run/ArcadeLight.js':'ground',
    'game/games/dino-run/CaspianRenderer.js':'caspian',
    'game/characters/runtime/CharacterVisualService.js':'visuals',
    'ui/SidebarController':'sidebar',
    'ui/ClassicCharacterViewer.js':'viewer',
    'ui/HeliaSelectionPortrait.js':'portraits',
};
const used=new Set();
const review={
    name:'classic-practice-art',enforce:'pre',
    resolveId(id,importer) {
        if(id==='virtual:ensemble-counts')return '\0counts';
        if(!importer?.startsWith(source+sep)||!id.startsWith('.'))return;
        const path=relative(source,resolve(importer,'..',id)).split(sep).join('/');
        if (path==='game/rendering2d/HeliaJointFit.js')return join(import.meta.dirname,'fit.mjs');
        if (path==='../game/caspian.json')return '\0scene';
        if (path==='game/performance/PwaUpdateController.js') return '\0offline';
        const adapter=adapters[path];
        if (!adapter)return;
        used.add(adapter);
        return join(import.meta.dirname,'practice',adapter+'.mjs');
    },
    transform(code,id) {
        const name=relative(source,id).split(sep).join('/');
        if(!['game/games/boss-arena/BossArenaHud.js','game/games/boss-arena/LanternPresentation.js'].includes(name))return;
        const localized=code.replaceAll("'هلیا'","leadName").replace("با جاخالی، هلیا ۱","با جاخالی، ' + leadName + ' ۱");
        if(localized===code || localized.includes('هلیا'))throw Error('Missing practice label in '+name);
        return 'import {leadName} from '+JSON.stringify(join(import.meta.dirname,'practice/session.mjs'))+';\n'+localized;
    },
    load(id) {
        if (id==='\0scene') return 'import scene from '+JSON.stringify(join(root,'resources/game/caspian.json'))+'; import {actor} from '+JSON.stringify(join(import.meta.dirname,'practice/session.mjs'))+'; export default actor ? {...scene,characters:{...scene.characters,helia:{...scene.characters.helia,rabbit:false}}} : scene';
        if (id==='\0counts')return 'export default '+JSON.stringify(counts);
        if (id==='\0offline')return 'export default async function(){return null}';
    },
};
const html=read(join(base,'index.html'));
if (!html.includes('name="demian-arcade-api" content=""') || !html.includes('name="demian-static-release" content="true"')) {
    throw Error('Practice requires the static local game');
}
mkdirSync(target,{recursive:true});
writeFileSync(join(target,marker),JSON.stringify({ version:motion.version, release:motion.releaseId,
    practice:true, ranked:false, skins:subjects.map(({slug,sheetSha256,stripSha256})=>({slug,sheetSha256,stripSha256})) },null,2));
if(!publish) for(const file of ['assets','icons','characters.json','release-version.json','game-info.json','favicon.ico','competition-rules','privacy','terms']) {
    cpSync(join(base,file),join(target,file),{recursive:true});
}
mkdirSync(join(target,'ensemble'),{recursive:true});
for(const row of subjects) cpSync(join(root,row.source),join(target,'ensemble',basename(row.source)));
cpSync(join(import.meta.dirname,'cards'),join(target,'ensemble','cards'),{recursive:true});
const directory=publish?'ensemble-build':'build';
const buildDir=join(target,directory);
await build({root,configFile:false,publicDir:false,base:'./',plugins:[review,releaseCharacters(),threeObjectIds(),tailwindcss()],
    mode:'production',logLevel:'error',build:{manifest:'manifest.json',outDir:buildDir,emptyOutDir:true,
        rolldownOptions:{input:join(source,'app.js'),output:{chunkFileNames:'assets/ensemble-[name]-[hash].js',codeSplitting:true,strictExecutionOrder:true}}}});
for(const name of Object.values(adapters)) if(!used.has(name)) throw Error('Disconnected renderer '+name);
const manifest=JSON.parse(read(join(buildDir,'manifest.json')));
const entry=manifest['resources/js/app.js'];
const styles=new Set(entry.css);
for(const key of entry.imports ?? []) for(const path of manifest[key].css ?? []) styles.add(path);
if(!styles.size)throw Error('Missing styles');
const links=[...styles].map(path=>'<link rel="stylesheet" href="'+directory+'/'+path+'">').join('\n');
const page=html.replace(/<link rel="stylesheet" href="build\/assets\/app-[^"]+\.css">[\s\S]*?<script type="module" src="build\/assets\/app-[^"]+\.js"><\/script>/,
    links+'\n<script type="module" src="'+directory+'/'+entry.file+'"></script>')
    .replace('<meta name="demian-caspian" content="caspian/index.html">','')
    .replace(/<a data-cast-entry[^>]*>[^<]+<\/a>/,'')
    .replace('<link rel="manifest" href="manifest.webmanifest">','<meta name="practice-copy" content="'+(publish?'public':'local')+'"><meta name="robots" content="noindex">');
if(!page.includes(entry.file))throw Error('No matching Vite bootstrap');
writeFileSync(join(target,'play.html'),page);
const lab=join(target,publish?'cast.html':'index.html');
await renderLab(lab,base,publish);
writeFileSync(lab,read(lab).replace('<title>','<meta name="practice-copy" content="local"><title>'));

if (!publish) for(const file of ['Start-Demian.cmd','README.fa.txt','serve.mjs']) {
    const original=read(join(import.meta.dirname,'launcher',file));
    const launcher=join(target,'..',file);
    if(basename(target)==='Practice' && (!existsSync(launcher) || read(launcher)===original)) writeFileSync(launcher,original);
}

const route = await build({root,configFile:false,publicDir:false,base:'./',mode:'production',logLevel:'error',
    build:{outDir:buildDir,emptyOutDir:false,rolldownOptions:{input:join(import.meta.dirname,'roofline.mjs'),
        output:{entryFileNames:'assets/roofline-[hash].js'}}}});
const routeEntry = route.output.find(row=>row.isEntry).fileName;
const routeFont = readdirSync(join(buildDir,'assets')).find(name=>name.startsWith('vazirmatn-arabic-700-normal-'));
if (!routeFont) throw Error('Missing practice font');
writeFileSync(join(target,'roofline.html'),read(join(import.meta.dirname,'roofline.html'))
    .replace('__ENTRY__',directory+'/'+routeEntry).replace('__FONT__',directory+'/assets/'+routeFont));
