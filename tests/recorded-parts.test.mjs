import {test} from 'node:test';import assert from 'node:assert/strict';import {recordedParts} from '../web/recorded-parts.js';
const normal=s=>s.toLowerCase().replace(/[^a-z0-9 ]/g,'').trim();
test('answer prefix preserves a complete recorded answer instead of stranding its words',()=>{
 const catalogue={'the answer is':'prefix','the answer is a':'longer-prefix','a creaking door':'door','hen':'hen'};
 assert.deepEqual(recordedParts('The answer is a creaking door.',catalogue,normal,()=>{throw Error('Greedy prefix lost the recording');}).map(x=>x.url),['prefix','door']);
 assert.deepEqual(recordedParts('The answer is a hen.',catalogue,normal,()=>[]).map(x=>x.url),['longer-prefix','hen']);
});
test('scoring retains name clips and reports an uncovered fragment',()=>{
 const catalogue={'well done':'joe','one point to':'points','mum':'mum'};
 assert.deepEqual(recordedParts('Well done Mum one point to Mum',catalogue,normal,()=>[]).map(x=>x.url),['joe','mum','points','mum']);
 assert.deepEqual(recordedParts('Missing word',catalogue,normal,text=>[{text}]),[{text:'Missing word'}]);
});
