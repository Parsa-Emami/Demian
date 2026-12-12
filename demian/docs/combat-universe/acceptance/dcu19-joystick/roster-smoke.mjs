import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, statSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../../../_site'));
const { release } = JSON.parse(readFileSync(resolve(root, 'offline-packs.json'), 'utf8'));
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=createServer((request,response)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(request.url,'http://localhost').pathname));const file=statSync(path).isDirectory()?path+'/index.html':path;if(!file.startsWith(root+'/'))throw Error();response.setHeader('Content-Type',mime[extname(file)]??'application/octet-stream');createReadStream(file).pipe(response)}catch{response.writeHead(404);response.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
try {
const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/');
await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').click();
await page.locator('[data-screen="game-selection"] [data-game-launch="boss-arena"]').click();
await page.locator('[data-boss-entry]').waitFor();
const roster=await page.locator('[data-boss-entry] [name="character"] option').evaluateAll(options=>options.map(option=>option.value));
const observations=await page.evaluate(async roster=>{
 const app=window.demianGameApplication, game=app.activeGame;
 const result=[];
 app.runtime.pause({notifyGame:false});
 try {
 for(const slug of roster){
  await game.startSession({seed:42});
  await game.begin({slug,choice:'story',mode:'practice',bossId:'clockwork-guardian'});
  if(!game.running||game.avatar.slug!==slug)throw Error('Could not load '+slug);
  const step=(input={})=>game.fixedUpdate(1/60,input);
  const frames=new Set();
  step({x:1,light:true});
  for(let i=0;i<18;i++){step();const ref=game.referenceAnimation;frames.add(ref?ref.sample().id+':'+ref.sample().frame:game.avatar.animator.sample(1).frameName);game.render(1)}
  if(frames.size<2)throw Error('No animated strike '+slug);
  for(let i=0;i<10;i++)step();
  step({x:-1,dodge:true});if(game.model.player.dodgeDirection!==-1)throw Error('No directional dodge '+slug);
  game.render(1);
  for(let i=0;i<22;i++)step();
  step({x:1,jump:true});if(game.model.player.y<=0)throw Error('No jump '+slug);
  game.render(1);
  result.push({slug,independentCombatAtlas:Boolean(game.referenceAnimation),distinctStrikeSamples:frames.size,dodge:true,jump:true});
 }
 return result;
 } finally {app.runtime.resume({notifyGame:false});}
},roster);
assert.equal(observations.length,26);assert.deepEqual(errors,[]);
console.log(JSON.stringify({status:'passed',release,browser:browser.version(),physicalDeviceMeasured:false,observations},null,2));
} finally {await browser.close();server.close()}
