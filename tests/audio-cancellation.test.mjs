import {test} from 'node:test';import assert from 'node:assert/strict';import {continuousNarration} from '../web/continuous-narration.js';
test('preloading and completing a canceled decode cannot resume audio after Pause',async()=>{
 let release,resumes=0,starts=0;const samples=new Float32Array(100).fill(.1);
 const decoded={sampleRate:24000,numberOfChannels:1,getChannelData:()=>samples};
 const ctx={state:'suspended',resume:async()=>{resumes++;},decodeAudioData:()=>new Promise(r=>release=()=>r(decoded)),createBuffer:()=>({duration:.01,copyToChannel(){}}),createBufferSource:()=>({connect(){},start(){starts++;}})};
 const narrator=continuousNarration({cancel(){},parts:()=>[{url:'./joe.mp3'}]},{contextFactory:()=>ctx,fetchClip:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(10)})});
 const playing=narrator.speak('Joe');await new Promise(r=>setImmediate(r));narrator.cancel();release();assert.equal(await playing,false);assert.equal(resumes,0);assert.equal(starts,0);
 const loading=narrator.preload(['Joe']);await loading;assert.equal(resumes,0);
});

test('scoring playback preserves the underlying decoder failure and context state',async()=>{
 const ctx={state:'suspended',currentTime:0,decodeAudioData:async()=>{throw new Error('Codec refused this recording');}};
 const narrator=continuousNarration({cancel(){},parts:()=>[{url:'./joe.mp3'}]},{contextFactory:()=>ctx,fetchClip:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(10)})});
 assert.equal(await narrator.speak('Joe'),false);assert.equal(narrator.getFailure().message,'Codec refused this recording');assert.equal(narrator.getFailure().contextState,'suspended');assert.equal(narrator.getFailure().contextTime,0);
});
