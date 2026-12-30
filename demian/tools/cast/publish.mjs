import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { mergeCompatibleAssets, validateCompatibleAssets } from '../compatible_build_assets.mjs';
import { buildOfflinePackManifest } from '../offline_pack_manifest.mjs';
import { validatePwaRelease } from '../validate_pwa_release.mjs';
import { pair } from './lock.mjs';
import { subjects } from './subjects.mjs';
import { buildSheets } from './sheets/build.mjs';

const root = resolve(import.meta.dirname,'../..');
const json = data => JSON.stringify(data,null,2)+'\n';

export async function publishEnsemble({site,workerTemplate,...options}) {
    const path = name => join(site,name);
    const read = name => readFileSync(path(name),'utf8');
    const save = (name,data) => writeFileSync(path(name),data);
    const roster = [...pair,...subjects].map(({slug})=>slug);
    const version = JSON.parse(read('release-version.json'));
    if (!read('index.html').includes('name="demian-arcade-api" content=""') ||
        new Set(roster).size !== 29 || !roster.every(slug=>/^[a-z]+$/.test(slug))) throw Error('Invalid Practice release');
    copyFileSync(path('index.html'),path('classic.html'));
    execFileSync(process.execPath,[join(import.meta.dirname,'practice.mjs'),site,'--public'],{cwd:root,stdio:'inherit'});
    await buildSheets(site);
    const manifest = JSON.parse(read('ensemble.json'));
    if (manifest.ranked || !manifest.practice || manifest.release !== version.releaseId ||
        !read('play.html').includes('name="demian-players" content="29"')) throw Error('Incomplete Practice entry');
    copyFileSync(path('play.html'),path('index.html'));
    const worker = workerTemplate.replace("'__DEMIAN_LOOKS__'",JSON.stringify(roster));
    const hash = createHash('sha256').update(version.releaseId).update(worker);
    const files = ['index.html','cast.html','sheets.html','ensemble.json'];
    for (const dir of ['ensemble','ensemble-build']) {
        for (const name of readdirSync(path(dir),{recursive:true}).sort()) {
            const file = join(dir,name);
            if (statSync(path(file)).isFile()) files.push(file);
        }
    }
    for (const file of files) hash.update(file).update('\0').update(readFileSync(path(file)));
    const releaseId = hash.digest('hex').slice(0,16);
    for (const file of ['cast.html','sheets.html']) save(file,read(file).replaceAll(version.releaseId,releaseId));
    save('ensemble.json',json({...manifest,release:releaseId,defaultEntry:'index.html',roster}));
    save('release-version.json',json({...version,releaseId,practiceCharacters:roster}));
    const directory = 'ensemble-build';
    const archive = join(root,'../playable',directory);
    mergeCompatibleAssets({release:site,archive,epoch:1,directory,releaseId});
    validateCompatibleAssets(site,directory);
    const packs = buildOfflinePackManifest({...options,release:site,releaseId,ensemble:subjects});
    const bytes = json(packs);
    save('offline-packs.json',bytes);
    save('service-worker.js',worker.replaceAll('__DEMIAN_RELEASE_ID__',releaseId)
        .replaceAll('__DEMIAN_PACK_DIGEST__',createHash('sha256').update(bytes).digest('hex')));
    validatePwaRelease(site);
    console.log('Practice',version.version,releaseId,roster.length,'characters,',packs.coreBytes,'core bytes at',site);
}
