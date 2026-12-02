import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatDate} from '../src/dates.ts';
test('dates stay Argentine when device timezone changes and birth dates do not shift',()=>{
 const previous=process.env.TZ;
 try{for(const tz of ['UTC','America/Los_Angeles','Asia/Tokyo']){
 process.env.TZ=tz;
 assert.equal(formatDate('2026-12-03T01:05:00Z','datetime'),'02/12/2026 22:05');
 assert.equal(formatDate('2026-12-03T03:00:00Z','time'),'00:00');
 assert.equal(formatDate('2006-06-07'),'07/06/2006');
 assert.equal(formatDate(null),'—');
 }}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
