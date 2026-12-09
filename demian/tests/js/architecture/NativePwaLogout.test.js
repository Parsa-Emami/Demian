import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeRuntimeClient } from '../../../resources/js/game/leaderboard/NativeRuntimeClient.mjs';

test('revocation clears the local credential before network completion', async()=>{
    let finish;
    const client=new NativeRuntimeClient({transport:()=>new Promise(resolve=>{finish=resolve;})});
    client.useToken('a'.repeat(64));
    const pending=client.revoke();
    assert.equal(client.connected,false);
    await assert.rejects(client.command('catalog'),/unavailable/);
    finish(new Response('{}',{headers:{'content-type':'application/json'}}));
    await pending;
    assert.equal(client.connected,false);
});
test('failed or stale revocation never clears a newer session',async()=>{
    let finish;
    const client=new NativeRuntimeClient({transport:()=>new Promise(resolve=>{finish=resolve;})});
    client.useToken('a'.repeat(64));
    const pending=client.revoke();
    client.useToken('b'.repeat(64));
    finish(new Response('{}',{headers:{'content-type':'application/json'}}));
    await assert.rejects(pending,/session changed/);
    assert.equal(client.connected,true);
});
