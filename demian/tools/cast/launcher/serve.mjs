import { createServer } from 'node:http';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const base=realpathSync(resolve(dirname(fileURLToPath(import.meta.url)),'Practice'));
const types={
    '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp',
    '.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2',
    '.woff':'font/woff','.wasm':'application/wasm','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav',
};
let origin;
const service=createServer((req,res)=>{
    const stop=code=>{res.writeHead(code);res.end();};
    try {
        if(req.headers.host!==origin.host || (req.headers.origin && req.headers.origin!==origin.origin)) return stop(403);
        if(!['GET','HEAD'].includes(req.method)) return stop(405);
        const path=decodeURIComponent(new URL(req.url,origin).pathname);
        const file=realpathSync(resolve(base,'.'+path+(path.endsWith('/')?'index.html':'')));
        if(!file.startsWith(base+sep)) return stop(403);
        const stat=statSync(file);
        if(!stat.isFile()) return stop(404);
        res.writeHead(200,{
            'Content-Type':types[extname(file)] ?? 'application/octet-stream',
            'Content-Length':stat.size,
            'X-Content-Type-Options':'nosniff',
            'Content-Security-Policy':"frame-ancestors 'none'; connect-src 'self' data: blob:; object-src 'none'",
            'Referrer-Policy':'no-referrer',
            'Cache-Control':'private, max-age=3600',
        });
        if(req.method==='HEAD')return res.end();
        createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    } catch {stop(404);}
});
service.once('error',error=>{
    if(error.code!=='EADDRINUSE') throw error;
    console.error('Port 8751 is in use. Using a temporary profile.');
    service.listen(0,'127.0.0.1');
});
service.once('listening',()=>{
    origin=new URL('http://127.0.0.1:'+service.address().port);
    console.log(origin.href);
    console.log('Demian Classic 2D  /  Local practice only. Press Ctrl+C to stop.');
    if(process.argv.includes('--open')){
        const [program,...args]=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler']:
            [process.platform==='darwin'?'open':'xdg-open'];
        spawn(program,[...args,origin.href],{stdio:'ignore'}).on('error',()=>console.log(origin.href)).unref();
    }
});
service.listen(8751,'127.0.0.1');
