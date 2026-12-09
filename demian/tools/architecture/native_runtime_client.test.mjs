import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NativeRuntimeClient,NativeRunnerSessionAdapter,NativeTurnRehearsalAdapter} from '../../resources/js/game/leaderboard/NativeRuntimeClient.mjs';
const token='a'.repeat(64), enrollment='b'.repeat(64);
const id='12345678-1234-4abc-8def-123456789ab1', run='22345678-1234-4abc-8def-123456789ab1';
const ok=v=>new Response(JSON.stringify(v),{status:200,headers:{'Content-Type':'application/json'}});
test('same-origin transport omits cookies/cache and refuses audience crossover',async()=>{
    const calls=[];
    const client=new NativeRuntimeClient({transport:async (url,options)=>{calls.push({url,options});return ok({token});}});
    await client.exchange(enrollment);
    assert.equal(client.connected,true);
    assert.equal(calls[0].url,'/api/v1/native/player/exchange');
    assert.equal(calls[0].options.headers.Authorization,'Bearer '+enrollment);
    assert.equal(calls[0].options.credentials,'omit');
    assert.equal(calls[0].options.cache,'no-store');
    assert.equal(calls[0].options.redirect,'error');
    assert.equal(calls[0].options.body,undefined);
    await assert.rejects(()=>client.command('redeem',{}));
    assert.equal(calls.length,1);
    await client.revoke();
    assert.equal(client.connected,false);
});
test('ranked adapter sends only recorded replay, retains failed proof in memory, never falls back to legacy',async()=>{
    const calls=[];let failures=1;
    const client=new NativeRuntimeClient({transport:async (url,options)=>{
        calls.push({url,body:JSON.parse(options.body??'null')});
        if(url.endsWith('/start'))return ok({run_id:run,seed:123,track_width:420,rules_version:'fixture',content_week:null,expires_at:'2026-12-07T12:30:00Z'});
        if(failures-->0)throw new Error('offline');
        return ok({run_id:run,status:'verified',score:42});
    }});
    client.useToken(token);
    const adapter=new NativeRunnerSessionAdapter(client,id);
    const practice=await adapter.start({width:420,character:'darya',practice:true,seed:123});
    assert.equal(practice.mode,'practice');assert.equal(calls.length,0);
    const started=await adapter.start({width:420,character:'darya'});
    assert.equal(started.mode,'ranked');
    assert.deepEqual(Object.keys(calls[0].body).sort(),['character','competition','request','width']);
    const proof={ticks:100,transitions:[{tick:0,mask:1}]};
    await assert.rejects(()=>adapter.finish(started,{score:99999},{valid:true,payload:()=>proof}));
    await assert.rejects(()=>adapter.start({width:420,character:'darya'}));
    const result=await adapter.retry();
    assert.equal(result.score,42);
    assert.deepEqual(calls[1].body,{run,...proof});
    assert.deepEqual(calls[1],calls[2]);
    assert.ok(calls.every(x=>x.url.startsWith('/api/v1/native/player/')));
});
test('unverified or invalid responses are not accepted',async()=>{
    const client=new NativeRuntimeClient({transport:async()=>ok({run_id:run,seed:-1,track_width:420,rules_version:'fixture',content_week:null,expires_at:'2026-12-07T12:30:00Z'})});
    client.useToken(token);
    const adapter=new NativeRunnerSessionAdapter(client,id);
    await assert.rejects(()=>adapter.start({width:420,character:'darya'}));
    const bad=new NativeRuntimeClient({transport:async()=>new Response('not json',{status:200})});
    await assert.rejects(()=>bad.exchange(enrollment));
    assert.equal(bad.connected,false);
});

test('ambiguous start retries reuse identical request identity',async()=>{
    const bodies=[];const client=new NativeRuntimeClient({transport:async(url,options)=>{
        bodies.push(JSON.parse(options.body));if(bodies.length===1)throw new Error('lost response');
        return ok({run_id:run,seed:123,track_width:420,rules_version:'fixture',content_week:null,expires_at:'2026-12-07T12:30:00Z'});
    }});
    client.useToken(token);const adapter=new NativeRunnerSessionAdapter(client,id);
    await assert.rejects(()=>adapter.start({width:420,character:'darya'}));
    await assert.rejects(()=>adapter.start({width:500,character:'darya'}));
    assert.equal((await adapter.start({width:420,character:'darya'})).run_id,run);
    assert.deepEqual(bodies[0],bodies[1]);
});

test('late response after clearing session is discarded',async()=>{
    let respond;
    const client=new NativeRuntimeClient({transport:()=>new Promise(resolve=>{respond=resolve;})});
    client.useToken(token);
    const pending=client.command('catalog');
    client.clear();
    respond(ok({games:['dino-run']}));
    await assert.rejects(()=>pending,/session changed/);
    assert.equal(client.connected,false);
});

test('old adapter cannot submit or retry a replay under a replacement player session',async()=>{
    const calls=[];
    const client=new NativeRuntimeClient({transport:async(url,options)=>{
        calls.push(url);
        if(url.endsWith('/start'))return ok({run_id:run,seed:123,track_width:420,rules_version:'fixture',content_week:null,expires_at:'2026-12-07T12:30:00Z'});
        throw new Error('offline');
    }});
    client.useToken(token);
    const adapter=new NativeRunnerSessionAdapter(client,id);
    const started=await adapter.start({width:420,character:'darya'});
    await assert.rejects(()=>adapter.finish(started,{}, {valid:true,payload:()=>({ticks:1,transitions:[{tick:0,mask:1}]})}));
    assert.equal(adapter.pending,true);
    client.useToken(enrollment);
    assert.equal(adapter.connected,false);
    assert.equal(adapter.pending,false);
    await assert.rejects(()=>adapter.retry(),/session changed/);
    await assert.rejects(()=>adapter.start({width:420,character:'darya'}),/session changed/);
    assert.equal(calls.length,2);
});

test('native turn rehearsal never represents a ranked prize run and retains game-specific proof',async()=>{
    const calls=[];let fail=true;
    const client=new NativeRuntimeClient({transport:async(url,options)=>{
        const body=JSON.parse(options.body??'null');calls.push({url,body});
        if(url.endsWith('/turn-start'))return ok({run_id:run,game_id:'cafe-drift',seed:4096,rules_version:'cafe-drift-replay-v1',proof_kind:'frames',expires_at:'2026-12-07T12:30:00Z',reward_eligible:false,production_authorized:false});
        if(fail){fail=false;throw Error('lost response');}
        return ok({run_id:run,game_id:'cafe-drift',rules_version:'cafe-drift-replay-v1',status:'verified',verification:'server-replay',score:40,ticks:300,reward_eligible:false,production_authorized:false});
    }});
    client.useToken(token);const adapter=new NativeTurnRehearsalAdapter(client);
    const started=await adapter.start('cafe-drift');assert.equal(started.mode,'verified-practice');assert.equal(started.reward_eligible,false);
    await assert.rejects(()=>adapter.finish(started,300,[[0,0],[300,0]],'actions'));
    const proof=[[0,0],[300,0]];
    await assert.rejects(()=>adapter.finish(started,300,proof,'frames'));
    proof[0][1]=99;
    assert.equal((await adapter.retry()).score,40);
    assert.deepEqual(calls[1],calls[2]);assert.equal(calls[2].body.frames[0][1],0);
    client.clear();await assert.rejects(()=>adapter.start('coffee-crash'));
});
