import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAnalysis} from '../src/requests/analysis.ts';
const valid={diagnostico:'Pérdida de agua',recomendacion:'Consultar al profesional',urgencia:'Media',precio_min:1000,precio_max:2000};
test('analysis accepts valid orientation and discards extra provider fields',()=>{
 assert.deepEqual(readAnalysis({...valid,precio_sugerido:1500,puede_solo:true}),valid);
});
test('analysis rejects malformed text, urgency and price ranges',()=>{
 for(const value of [null,{}, {...valid,urgencia:'urgente'},{...valid,diagnostico:''},{...valid,recomendacion:42},{...valid,precio_min:-1},{...valid,precio_max:500},{...valid,precio_max:Infinity}]) assert.throws(()=>readAnalysis(value));
});
