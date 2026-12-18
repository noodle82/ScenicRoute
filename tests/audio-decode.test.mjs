import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeRecording} from '../web/audio-decode.js';
function encoded(samples){const bytes=new Uint8Array(samples.length*4),view=new DataView(bytes.buffer);samples.forEach((v,i)=>view.setFloat32(i*4,v,true));return Buffer.from(bytes).toString('base64');}
function response(channels=[[.25,-.5,.125]]){return{backend:'native-avfoundation',sampleFormat:'f32le',sampleRate:24000,frames:channels[0].length,channelData:channels.map(encoded)};}
function context(){return{createBuffer(channels,length,sampleRate){const data=Array.from({length:channels},()=>new Float32Array(length));return{numberOfChannels:channels,length,sampleRate,duration:length/sampleRate,copyToChannel(samples,ch){data[ch].set(samples);},getChannelData:ch=>data[ch]};},decodeAudioData(){throw Error('Compressed recordings must not reach WebKit');}};}
test('native bundled MP3 decoding returns little-endian stereo PCM without calling WebKit',async()=>{
 const calls=[],ctx=context(),audio=await decodeRecording(ctx,new ArrayBuffer(5),{url:'./audio/host/one-point.mp3',device:{async decodeAudio(o){calls.push(o);return response([[.25,-.5,.125],[-.125,.75,.5]]);}}});
 assert.deepEqual(calls,[{path:'./audio/host/one-point.mp3'}]);assert.equal(audio.sampleRate,24000);assert.equal(audio.numberOfChannels,2);assert.deepEqual([...audio.getChannelData(0)],[.25,-.5,.125]);assert.deepEqual([...audio.getChannelData(1)],[-.125,.75,.5]);
});
test('scoring fragments and music sharing a context never start overlapping decode jobs',async()=>{
 const ctx=context();let active=0,peak=0;const device={async decodeAudio(){active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,3));active--;return response();}};
 await Promise.all(['well-done','mum','one-point-to','music'].map(x=>decodeRecording(ctx,new ArrayBuffer(1),{url:'./audio/'+x+'.mp3',device})));assert.equal(peak,1);assert.equal(active,0);
});
test('callback completion works even when WebKit leaves its decode promise pending',async()=>{
 const result={},ctx={decodeAudioData(_bytes,success){queueMicrotask(()=>success(result));return new Promise(()=>{});}};
 assert.equal(await decodeRecording(ctx,new ArrayBuffer(1),{device:null,url:'blob:saved-name',timeoutMs:100}),result);
});
test('timed-out decode releases the queue and a late result cannot replace the next clip',async()=>{
 let complete;const first={},second={},ctx={decodeAudioData(bytes,success){if(new Uint8Array(bytes)[0]===1){complete=()=>success(first);return new Promise(()=>{});}return Promise.resolve(second);}};
 const failure=assert.rejects(decodeRecording(ctx,Uint8Array.of(1).buffer,{device:null,url:'stalled.mp3',timeoutMs:10}),/Recording did not decode: stalled.mp3/);
 const next=decodeRecording(ctx,Uint8Array.of(2).buffer,{device:null,url:'next.mp3',timeoutMs:100});await failure;assert.equal(await next,second);complete();
});
test('native decoder rejection is preserved and does not fall back to WebKit or poison the queue',async()=>{
 const ctx=context();let calls=0;const device={async decodeAudio(){if(++calls===1)throw Error('Native codec refused recording');return response();}};
 await assert.rejects(decodeRecording(ctx,new ArrayBuffer(1),{url:'./audio/bad.mp3',device}),/Native codec refused recording/);assert.equal((await decodeRecording(ctx,new ArrayBuffer(1),{url:'./audio/good.mp3',device})).length,3);
});
test('native PCM format, completeness and sample validity are checked before playback',async()=>{
 for(const row of [{...response(),sampleRate:44100},{...response(),frames:9},response([[NaN,.1,.2]]),{...response(),backend:'other'}])await assert.rejects(decodeRecording(context(),new ArrayBuffer(1),{url:'./audio/test.mp3',device:{decodeAudio:async()=>row}}),/invalid|incomplete/);
});
test('saved-name blob URLs use the local WAV decoder rather than bundled-file access',async()=>{
 const result={},ctx={decodeAudioData:async()=>result};assert.equal(await decodeRecording(ctx,new ArrayBuffer(1),{url:'blob:local-name',device:{decodeAudio(){throw Error('Blob must not be a native file path');}}}),result);
});
