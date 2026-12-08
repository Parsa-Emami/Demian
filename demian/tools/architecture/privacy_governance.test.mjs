import test from 'node:test';
import assert from 'node:assert/strict';
import {readInputs,validatePrivacy} from './privacy_governance.mjs';
test('all registered tables receive conservative provisional treatment',()=>{const {inventory,ownership}=readInputs();const r=validatePrivacy(inventory,ownership);assert.equal(r.tables,Object.keys(ownership.tables).length);assert.equal(r.productionAuthorized,false);});
for(const [name,mutate] of [
['missing table',i=>i.entries.pop()],
['duplicate table',i=>i.entries.push(i.entries[0])],
['owner drift',i=>i.entries[0].owner='unreviewed'],
['scope drift',i=>i.entries[0].scope='unreviewed'],
['public classification',i=>i.entries[0].classification='public'],
['unchecked retention',i=>i.entries[0].retention='delete-now'],
['unrestricted export',i=>i.entries[0].export='allow-all'],
['unreviewed deletion',i=>i.entries[0].disposition='erase'],
['fake approval',i=>i.entries[0].productionPolicyApproved=true],
['fake legal review',i=>i.legalReview=true]
])test('reject '+name,()=>{const {inventory,ownership}=readInputs();mutate(inventory);assert.throws(()=>validatePrivacy(inventory,ownership));});
test('new schema ownership entry needs explicit review',()=>{const {inventory,ownership}=readInputs();ownership.tables.new_table={owner:'tenancy',scope:'tenant-owned'};assert.throws(()=>validatePrivacy(inventory,ownership));});
