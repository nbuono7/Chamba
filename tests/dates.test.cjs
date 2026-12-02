const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('assets/shared/chamba.js','utf8');const helpers=source.slice(source.indexOf('function argentinaParts'),source.indexOf(' const callbacks='));
const dates=vm.runInNewContext(helpers+';({formatDate,dateKey,dateInput,argentinaInput})',{Intl,Date});
test('Argentine presentation, filters and campaign input agree across midnight',()=>{
 assert.equal(dates.formatDate('2026-12-03T01:05:00Z','datetime'),'02/12/2026 22:05');
 assert.equal(dates.formatDate('2026-12-03T03:00:00Z','time'),'00:00');
 assert.equal(dates.dateKey('2026-12-03T01:05:00Z'),'2026-12-02');
 assert.equal(dates.dateInput('2026-12-03T01:05:00Z'),'2026-12-02T22:05');
 assert.equal(dates.argentinaInput('2026-12-02T22:05'),'2026-12-03T01:05:00.000Z');
 assert.equal(dates.formatDate('2006-06-07'),'07/06/2006');assert.equal(dates.formatDate(null),'—');assert.equal(dates.formatDate('invalid'),'—');
});
