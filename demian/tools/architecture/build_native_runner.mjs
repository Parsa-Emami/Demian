import {build} from 'vite';
import {resolve} from 'node:path';
await build({
    configFile:false,publicDir:false,base:'./',
    build:{outDir:resolve('storage/app/native-runtime'),emptyOutDir:true,target:'es2022',lib:{entry:resolve('resources/js/game/leaderboard/NativeRunnerLab.js'),formats:['es'],fileName:()=> 'runner.mjs'},minify:false},
});
