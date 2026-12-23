import {readFileSync as file,writeFileSync as save} from 'node:fs';
import {join} from 'node:path';
const target=process.argv[2];
const names=['Arcade','Helia','Hannaneh','Props','Kit'];
const pictures=names.map(name=>'data:image/png;base64,'+file('Content/Run/'+name+'.png').toString('base64'));
save(join(target,'Demian-DinoRun-Cpp.html'),file('Preview/index.html','utf8')
    .replace('ENGINE_FACTORY',()=>file(join(target,'engine.js'),'utf8'))
    .replace('ATLAS_SOURCES',()=>JSON.stringify(pictures)));
