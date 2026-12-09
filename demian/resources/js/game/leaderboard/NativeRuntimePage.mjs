import { NativeRuntimeClient } from './client.mjs';
import { readLocale, formatInstant } from './locale.mjs';
const presentation=readLocale(document);
const tr=(fa,en)=>presentation.locale==='en'?en:fa;
// Older or unexpected workers must not mediate the native authenticated lab.
const controlled = () => Boolean(navigator.serviceWorker?.controller);
const player = new NativeRuntimeClient();
const staff = new NativeRuntimeClient({audience:'staff'});
const el = id => document.getElementById(id);
const status = el('status'), result = el('result'), issued = el('issued');
let busy = false, runner = null, viewGeneration = 0;
function resetPlayerView(){
    runner?.reset();stopScan();
    el('check-in').elements.qr.value='';
    el('ranking').elements.competition.value='';
    el('native-runner').querySelector('form').elements.competition.value='';
}
function render(value) {
    const visible = {...value};
    for (const key of ['enrollment','recovery_code','token']) {
        if (typeof visible[key] === 'string') issued.value = visible[key];
        delete visible[key];
    }
    result.textContent = JSON.stringify(visible, null, 2);
    const instant=visible.ends_at??visible.expires_at??visible.next_reset_at;
    if(typeof instant==='string'){try{el('localized-time').textContent=formatInstant(presentation,instant);}catch{el('localized-time').textContent='';}}
}
async function perform(action) {
    if (busy || controlled()) {if(controlled())status.textContent=tr('این محیط باید بدون Service Worker فعال باز شود.','This laboratory requires an uncontrolled page.');return;}
    el('localized-time').textContent='';
    busy = true; status.textContent = tr('در حال بررسی','Checking'); result.textContent = ''; issued.value = '';
    const generation=viewGeneration;
    try { const value=await action(); if(generation===viewGeneration&&!controlled()){render(value??{});status.textContent=tr('عملیات آزمایشی موفق','Laboratory operation succeeded');} }
    catch { if(generation===viewGeneration)status.textContent = tr('عملیات رد شد یا ارتباط برقرار نشد.','Operation denied or connection unavailable.'); }
    finally { busy = false; }
}
function form(id, fn) {
    el(id).addEventListener('submit', event => {
        event.preventDefault();
        if (busy) return;
        const data = Object.fromEntries(new FormData(event.currentTarget));
        for (const input of event.currentTarget.querySelectorAll('input[type=password]')) input.value = '';
        void perform(() => fn(data));
    });
}
function button(id,fn){el(id).addEventListener('click',()=>void perform(fn));}
form('exchange',async d=>{resetPlayerView();await player.exchange(d.credential);return {session:'active'};});
form('recover',async d=>{resetPlayerView();await player.recover(d.credential);return {session:'active'};});
form('profile',d=>player.command('profile',{display_name:d.display_name,policy:'native-fixture-v1',accepted:d.accepted==='on'}));
form('check-in',d=>player.command('check-in',{qr:d.qr}));
form('ranking',d=>player.command('ranking',{competition:d.competition}));
for (const id of ['catalog','coupons','recovery-code']) button(id,()=>player.command(id));
button('revoke',async()=>{resetPlayerView();await player.revoke();return {session:'closed'};});
form('staff-token',d=>{staff.useToken(d.credential);return {staff_session:'loaded'};});
form('register',d=>staff.command('register',{password:d.password}));
form('recover-player',d=>staff.command('recover-player',{membership:d.membership,password:d.password}));
form('finalize',d=>staff.command('finalize',{competition:d.competition,branch_ref:d.branch_ref}));
form('reconcile',d=>staff.command('reconcile',{competition:d.competition}));
form('redeem',d=>staff.command('redeem',{coupon:d.coupon,request:d.request,subtotal:Number(d.subtotal),currency:d.currency}));
button('staff-clear',()=>{staff.clear();return {};});
el('clear-issued').addEventListener('click',()=>{issued.value='';});
function clearPrivateView(){
    viewGeneration++;el('localized-time').textContent='';resetPlayerView();player.clear();staff.clear();issued.value='';result.textContent='';
    for(const form of document.querySelectorAll('form'))form.reset();
    for(const input of document.querySelectorAll('input[type=password]'))input.value='';
    status.textContent=tr('نشست محلی پاک شد.','Local session cleared.');
}
window.addEventListener('pagehide',clearPrivateView);
navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(controlled())clearPrivateView();});
el('redeem').elements.request.value=crypto.randomUUID();
el('load-runner').addEventListener('click',async()=>{
    if(controlled()){status.textContent=tr('این محیط باید بدون Service Worker فعال باز شود.','This laboratory requires an uncontrolled page.');return;}
    const button=el('load-runner');button.disabled=true;
    try {
        const {mountNativeRunner}=await import('/_dea-native/runner.mjs');
        runner=mountNativeRunner({client:player,root:el('native-runner')});
        el('native-runner').hidden=false;button.hidden=true;
    } catch {button.disabled=false;status.textContent=tr('موتور آزمایشی بازی آماده نیست.','Laboratory runner unavailable.');}
});

let qrStream=null,qrFrame=0,qrGeneration=0;
const video=el('qr-video');
function stopScan(){
    qrGeneration++;cancelAnimationFrame(qrFrame);
    qrStream?.getTracks().forEach(track=>track.stop());qrStream=null;
    video.srcObject=null;video.hidden=true;el('stop-qr').hidden=true;el('scan-qr').disabled=false;
}
el('stop-qr').addEventListener('click',stopScan);
window.addEventListener('pagehide',stopScan);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScan();});
el('scan-qr').addEventListener('click',async()=>{
    if(controlled()||qrStream||!player.connected)return;
    if(!globalThis.BarcodeDetector||!navigator.mediaDevices?.getUserMedia){status.textContent=tr('اسکن دوربین در این مرورگر در دسترس نیست؛ کد را دستی وارد کنید.','Camera scanning is unavailable; enter the code manually.');return;}
    const generation=++qrGeneration;el('scan-qr').disabled=true;el('stop-qr').hidden=false;
    try{
        if(!(await BarcodeDetector.getSupportedFormats()).includes('qr_code'))throw Error('QR unavailable');
        const detector=new BarcodeDetector({formats:['qr_code']});
        const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(generation!==qrGeneration){stream.getTracks().forEach(track=>track.stop());return;}
        qrStream=stream;video.srcObject=stream;video.hidden=false;await video.play();
        let previous=0;
        const scan=async time=>{
            if(generation!==qrGeneration)return;
            if(time-previous>=150&&video.readyState>=2){
                previous=time;
                try{
                    const codes=await detector.detect(video);
                    if(generation!==qrGeneration)return;
                    const code=codes.find(v=>typeof v.rawValue==='string'&&/^[a-f0-9]{64}$/.test(v.rawValue));
                    if(code){el('check-in').elements.qr.value=code.rawValue;stopScan();status.textContent=tr('کد خوانده شد؛ برای تأیید، ورود به شعبه را بزنید.','Code scanned; confirm check-in.');return;}
                }catch{stopScan();status.textContent=tr('اسکن ناموفق؛ کد را دستی وارد کنید.','Scan failed; enter the code manually.');return;}
            }
            qrFrame=requestAnimationFrame(scan);
        };
        qrFrame=requestAnimationFrame(scan);
    }catch{if(generation===qrGeneration){stopScan();status.textContent=tr('دسترسی دوربین برقرار نشد؛ کد را دستی وارد کنید.','Camera unavailable; enter the code manually.');}}
});
