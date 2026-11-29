import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canClaimMoney} from '../src/social/claims.ts';
const now=Date.parse('2026-11-29T12:00:00Z');
const job={id:'job',servicio:'Gas',created_at:'',usuario_id:'customer',custodia:{estado:'retenido',reclamo_hasta:new Date(now+1000).toISOString()}};
test('money claims require the customer and retained custody',()=>{
 assert.equal(canClaimMoney(job,'customer',now),true);
 assert.equal(canClaimMoney(job,'provider',now),false);
 assert.equal(canClaimMoney(job,undefined,now),false);
 assert.equal(canClaimMoney(undefined,'customer',now),false);
 assert.equal(canClaimMoney({...job,custodia:{...job.custodia,estado:'liberado'}},'customer',now),false);
});
test('money claim period excludes expired, exact deadline and invalid dates',()=>{
 for(const deadline of [new Date(now).toISOString(),new Date(now-1).toISOString(),'invalid',undefined]){
 assert.equal(canClaimMoney({...job,custodia:{estado:'retenido',reclamo_hasta:deadline}},'customer',now),false);
 }
});
