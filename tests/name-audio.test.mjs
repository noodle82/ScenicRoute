import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NameAudio,pcmWav} from '../web/name-audio.js';
import {trimmedSpeech} from '../web/audio-trim.js';
function setup({library={},failure=false}={}){
 const clips=new Map(),calls=[];let id=0;
 const store={get:async key=>clips.get(key),put:async(key,value)=>{if(failure)throw Error('Disk full');clips.set(key,value);}};
 const options={store,library:()=>library,url:()=> 'blob:'+(++id),offline:async name=>{calls.push(name);return{samples:Float32Array.of(.1,.2,.1),sampleRate:24000};}};
 return{clips,calls,options,names:new NameAudio(options)};
}
test('bundled Joe always wins, with zero synthesis or network work',async()=>{
 const {names,calls}=setup({library:{simon:'./simon.mp3'}});assert.equal((await names.prepare('Simon')).source,'joe');assert.deepEqual(calls,[]);
});
test('extra names generate once, save, survive a new session and never call a network service',async()=>{
 const {names,calls,options}=setup();const [a,b]=await Promise.all([names.prepare('Vera'),names.prepare('VERA')]);assert.equal(a.source,'offline');assert.equal(a.url,b.url);assert.deepEqual(calls,['Vera']);
 const fresh=new NameAudio(options);assert.equal((await fresh.prepare('Vera')).state,'ready');assert.deepEqual(calls,['Vera']);
});
test('failed save never displays a green ready state and can be retried explicitly',async()=>{
 const {names,calls}=setup({failure:true});assert.equal((await names.prepare('Annie')).state,'error');await names.prepare('Annie');assert.equal(calls.length,1);await names.prepare('Annie',{retry:true});assert.equal(calls.length,2);
});
test('silent or invalid synthesis fails; silence padding is removed without cutting voiced samples',()=>{
 assert.throws(()=>pcmWav(new Float32Array(50)),/silent/);assert.throws(()=>pcmWav(Float32Array.of(NaN)),/Invalid/);
 const samples=new Float32Array(24000);for(let i=8000;i<16000;i++)samples[i]=.2*Math.sin(i*.08);
 const trimmed=trimmedSpeech(samples,24000);assert.ok(trimmed.length<10000&&trimmed.length>8000);assert.ok(trimmed.some(v=>Math.abs(v)>.19));
});
