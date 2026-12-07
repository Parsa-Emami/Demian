import DinoRunModel, { RUNNER_CONFIG } from '../games/dino-run/DinoRunModel.js';
import RunnerReplay from '../games/dino-run/RunnerReplay.js';
import { runnerWeek, WEEKLY_VERSIONS } from '../content/WeeklyContent.js';
import { NativeRunnerSessionAdapter } from './NativeRuntimeClient.mjs';

export function mountNativeRunner({client,root}) {
    const form=root.querySelector('form'), canvas=root.querySelector('canvas'), status=root.querySelector('[role=status]');
    const retry=root.querySelector('[data-retry]'), start=form.querySelector('button'), context=canvas.getContext('2d');
    let adapter=null, run=null, model=null, replay=null, frame=0, busy=false, jump=false, held=false, duck=false, prior=0, debt=0;
    let generation=0;
    const dt=1/RUNNER_CONFIG.tickRate;
    const tell=s=>{status.textContent=s;};
    function draw() {
        context.clearRect(0,0,canvas.width,canvas.height);
        context.fillStyle='#f2ece2';context.fillRect(0,0,canvas.width,canvas.height);
        const ground=canvas.height-28;
        context.fillStyle='#795b40';context.fillRect(0,ground,canvas.width,3);
        const p=model.playerBounds();
        context.fillStyle='#175b77';context.fillRect(p.x,ground-p.y-p.h,p.w,p.h);
        context.fillStyle='#a05239';
        for(const o of model.obstacles) context.fillRect(o.x,ground-o.y-o.h,o.w,o.h);
        context.fillStyle='#17202b';context.font='16px system-ui';context.fillText(String(model.score),8,20);
    }
    function stop() {cancelAnimationFrame(frame);frame=0;held=duck=jump=false;prior=debt=0;}
    function reset() {
        generation++;stop();adapter=null;run=null;model=null;replay=null;busy=false;
        start.disabled=false;retry.disabled=true;delete status.dataset.verified;
        context.clearRect(0,0,canvas.width,canvas.height);tell('آماده');
    }
    async function finish() {
        const version=generation;
        stop();busy=true;retry.disabled=true;tell('در حال اعتبارسنجی سرور');
        try {
            const result=await adapter.finish(run,model,replay);
            if(version!==generation)return;
            tell('امتیاز تأییدشده: '+result.score);status.dataset.verified=String(result.score);
            start.disabled=false;adapter=null;
        } catch {if(version===generation){tell('نتیجه تأیید نشده؛ ارسال مجدد همان Replay');retry.disabled=false;}}
        finally {if(version===generation)busy=false;}
    }
    function tick(at) {
        if(!model || busy)return;
        if(!adapter?.connected){reset();return;}
        if(prior)debt+=Math.min(100,Math.max(0,at-prior))/1000;
        prior=at;
        while(debt>=dt) {
            debt-=dt;
            const input={jump,jumpHeld:held,duck};
            if(model.status!=='ready'||jump)replay.record(input);
            model.step(dt,input);jump=false;
            if(model.status==='over'){draw();void finish();return;}
        }
        draw();frame=requestAnimationFrame(tick);
    }
    form.addEventListener('submit',async event=>{
        event.preventDefault();if(busy||frame||adapter)return;
        const version=generation,data=new FormData(form);
        busy=true;start.disabled=true;retry.disabled=true;delete status.dataset.verified;
        try {
            adapter=new NativeRunnerSessionAdapter(client,String(data.get('competition')));
            const started=await adapter.start({width:420,character:'darya'});
            if(version!==generation)return;
            run=started;
            if(run.rules_version!==RUNNER_CONFIG.version && run.rules_version!==WEEKLY_VERSIONS['dino-run'])throw Error('Unsupported runner version.');
            const profile=run.rules_version===WEEKLY_VERSIONS['dino-run']?runnerWeek(RUNNER_CONFIG,run.content_week,'darya'):RUNNER_CONFIG;
            if(run.rules_version===WEEKLY_VERSIONS['dino-run']&&!Number.isSafeInteger(run.content_week))throw Error('Missing weekly content.');
            model=new DinoRunModel({seed:run.seed,width:run.track_width});
            model.reset({seed:run.seed,width:run.track_width,profile});
            replay=new RunnerReplay();draw();tell('برای شروع بپر؛ نتیجه فقط توسط سرور تأیید می‌شود.');
            frame=requestAnimationFrame(tick);
        } catch {if(version===generation){tell('شروع تأیید نشد؛ برای جلوگیری از تداخل دورها صفحه را دوباره باز کنید.');}}
        finally {if(version===generation)busy=false;}
    });
    retry.addEventListener('click',async()=>{
        if(busy||!adapter)return;const version=generation;busy=true;retry.disabled=true;
        try {const result=await adapter.retry();if(version!==generation)return;tell('امتیاز تأییدشده: '+result.score);status.dataset.verified=String(result.score);adapter=null;start.disabled=false;}
        catch {if(version===generation){tell('نتیجه هنوز تأیید نشده است.');retry.disabled=false;}}
        finally {if(version===generation)busy=false;}
    });
    for(const [name,down,up] of [['jump',()=>{jump=true;held=true;},()=>{held=false;}],['duck',()=>{duck=true;},()=>{duck=false;}]]) {
        const button=root.querySelector('[data-input='+name+']');
        button.addEventListener('pointerdown',e=>{if(!frame)return;button.setPointerCapture(e.pointerId);down();});
        for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,up);
        button.addEventListener('keydown',e=>{if(!e.repeat && (e.key===' '||e.key==='Enter')&&frame){e.preventDefault();down();}});
        button.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();up();}});
    }
    window.addEventListener('pagehide',reset);
    document.addEventListener('visibilitychange',()=>{held=duck=jump=false;prior=debt=0;});
    return Object.freeze({reset});
}
