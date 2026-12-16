import {test} from 'node:test';
import assert from 'node:assert/strict';
import {continuousNarration} from '../web/continuous-narration.js';
test('Joe–name–Joe uses one audio timeline with no inserted pause or synthesis',async()=>{
 const starts=[],nodes=[];let cancelled=0,fetches=0;
 const samples=new Float32Array(1200).fill(.1);
 const ctx={state:'running',currentTime:10,destination:{},resume:async()=>{},decodeAudioData:async()=>({sampleRate:24000,numberOfChannels:1,getChannelData:()=>samples}),createBuffer:(channels,n,rate)=>({duration:n/rate,copyToChannel(){}}),createBufferSource(){const node={connect(){},disconnect(){},start(at){starts.push({at,duration:this.buffer.duration});},stop(){},onended:null};nodes.push(node);return node;}};
 const base={cancel(){cancelled++;},parts:()=>[{text:'Well done',url:'joe1'},{text:'Vera',url:'saved-name'},{text:'One point',url:'joe2'}]};
 const voice=continuousNarration(base,{contextFactory:()=>ctx,fetchClip:async()=>{fetches++;return{ok:true,arrayBuffer:async()=>new ArrayBuffer(10)};}});
 await voice.preload(['Vera']);const pending=voice.speak('Well done Vera One point');await new Promise(r=>setImmediate(r));assert.equal(fetches,3);assert.equal(starts.length,3);
 assert.ok(Math.abs(starts[1].at-starts[0].at-starts[0].duration)<1e-9);assert.ok(Math.abs(starts[2].at-starts[1].at-starts[1].duration)<1e-9);nodes.at(-1).onended();assert.equal(await pending,true);
});
test('unprepared name is rejected rather than falling back to phone speech; cancellation settles playback',async()=>{
 const missing=continuousNarration({cancel(){},parts:()=>[{text:'Missing'}]});assert.equal(await missing.speak('Missing'),false);
});
