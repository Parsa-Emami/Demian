import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLocale, readLocale, formatInstant, formatNumber, formatMinor } from '../../../resources/js/ui/TenantLocale.mjs';
const london={locale:'en',timezone:'Europe/London',revision:2,direction:'ltr'};
const tehran={locale:'fa',timezone:'Asia/Tehran',revision:3,direction:'rtl'};
test('locale profile validation rejects arbitrary directions, timezone offsets and extra fields',()=>{
    for(const patch of [{locale:'fr'},{direction:'rtl'},{timezone:'+03:30'},{timezone:'Unknown/Zone'},{revision:0},{tenant_id:'other'}])assert.throws(()=>validateLocale({...london,...patch}));
    assert.equal(readLocale({querySelector:()=>({content:'invalid'})}).locale,'fa');
    assert.deepEqual(readLocale({querySelector:()=>({content:JSON.stringify(london)})}),london);
});
test('format dates using tenant timezone, never implicit browser timezone',()=>{
    const first=formatInstant(london,'2026-10-25T00:30:00Z'),second=formatInstant(london,'2026-10-25T01:30:00Z');
    assert.notEqual(first,second);
    assert.match(first,/01:30:00/);assert.match(second,/01:30:00/);
    assert.notEqual(formatInstant(london,'2026-12-08T06:30:00Z'),formatInstant(tehran,'2026-12-08T06:30:00Z'));
    for(const invalid of ['2026-02-30T00:00:00Z','2026-10-25T01:30:00','2026-10-25T01:30:00+00:00'])assert.throws(()=>formatInstant(london,invalid));
});
test('integer and currency formatting does not round minor units or convert currency',()=>{
    assert.equal(formatNumber(london,1000),'1,000');
    assert.equal(formatMinor(london,12345,'GBP',2),'£123.45');
    assert.equal(formatMinor(london,9007199254740991,'GBP',2),'£90,071,992,547,409.91');
    assert.throws(()=>formatMinor(london,1.5,'GBP',2));assert.throws(()=>formatMinor(london,123,'gbp',2));
});
