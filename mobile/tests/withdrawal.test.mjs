import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withdrawalAmount,withdrawalPayload} from '../src/social/withdrawal.ts';
test('withdrawal uses integer cents with comma or point decimals',()=>{
 assert.equal(withdrawalAmount('1000,50'),100050);
 assert.equal(withdrawalAmount('0.01'),1);
 assert.equal(withdrawalAmount(' 12,1 '),1210);
});
test('withdrawal rejects ambiguous thousands, negative and malformed amounts',()=>{
 for(const value of ['0','-1','1.000','1,234','1e3','Infinity','1.000,50','','999999999999999']) assert.throws(()=>withdrawalAmount(value));
});
test('withdrawal only sends valid trimmed transaction fields',()=>{
 assert.deepEqual(withdrawalPayload('10',' alias ',' prueba '),{centavos:1000,destino:'alias',motivo:'prueba'});
 for(const [destination,reason] of [['','ok'],['ok',''],['x'.repeat(301),'ok'],['ok','x'.repeat(2001)]]) assert.throws(()=>withdrawalPayload('10',destination,reason));
});
