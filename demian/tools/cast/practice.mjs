import { build } from 'vite';
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const target = resolve(process.argv[2] || '_site');
const directory = 'rooftops';
const buildDir = join(target, directory);
const read = path => readFileSync(path, 'utf8');
for (const name of ['play.html', 'cast.html']) copyFileSync(join(target, 'index.html'), join(target, name));
const roofline = join(import.meta.dirname, 'roofline.mjs');
const route = await build({root,configFile:false,publicDir:false,base:'./',mode:'production',logLevel:'error',
    build:{outDir:buildDir,emptyOutDir:false,rolldownOptions:{input:roofline,
        output:{entryFileNames:'assets/roofline-[hash].js'}}}});
const routeEntry = route.output.find(row=>row.isEntry).fileName;
const routeFont = readdirSync(join(target,'build','assets')).find(name=>name.startsWith('vazirmatn-arabic-700-normal-'));
if (!routeFont) throw Error('Missing practice font');
writeFileSync(join(target,'roofline.html'),read(join(import.meta.dirname,'roofline.html'))
    .replace('__ENTRY__',directory+'/'+routeEntry).replace('__FONT__','build/assets/'+routeFont));
