import {test} from 'node:test';import assert from 'node:assert/strict';import {matchedSpeech,speechRMS} from '../web/audio-level.js';import {nativeSoundtrack} from '../web/native-soundtrack.js';
test('generated speech matches Joe reference loudness with finite bounded output',()=>{
 const soft=Float32Array.from({length:24000},(_,i)=>Math.sin(i*.1)*.04),loud=Float32Array.from(soft,v=>v*10);
 const reference=speechRMS(loud,24000)/2;
 for(const samples of [soft,loud]){const matched=matchedSpeech(samples,24000,reference);assert.ok(Math.abs(speechRMS(matched,24000)-reference)<.005);assert.ok(matched.every(v=>Number.isFinite(v)&&Math.abs(v)<.99));}
});
test('music starts at the beginning immediately and runs until the thinking deadline',async()=>{
 const starts=[],tones=[],musicSamples=new Float32Array(3000).fill(.01);const ctx={state:'running',currentTime:12,destination:{},resume:async()=>{},decodeAudioData:async()=>({duration:30,length:3000,sampleRate:100,numberOfChannels:1,getChannelData:()=>musicSamples}),createGain:()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){}},connect(){return this;},disconnect(){}}),createBufferSource(){return{connect(){return this;},disconnect(){},stop(){},start(...args){starts.push(args);}};},createOscillator(){return{frequency:{value:0},connect(){return this;},start(){tones.push(this.frequency.value);},stop(){},disconnect(){}};}};
 const music=nativeSoundtrack({tracks:[{id:'a',url:'./music.mp3'}],status:()=>({level:.25})},{getContext:()=>ctx,read:async()=>new ArrayBuffer(10)});
 music.countdown(ctx,Date.now()+6000,()=>true);await new Promise(r=>setTimeout(r,20));
 assert.ok(Math.abs(musicSamples[0]-.063)<.001,'The baked quiet music bed must be levelled before the slider');assert.equal(starts.length,1);assert.equal(starts[0][1],0);assert.ok(starts[0][2]>5.9);assert.equal(music.status().playing,true);
 assert.equal(music.signal(),530);assert.ok(tones.includes(740));music.stop();assert.equal(music.status().playing,false);
});




test('native music requests looping immediately for the whole long thinking period',async()=>{
 let options,finish;const buffer={duration:30,length:24000,sampleRate:800,numberOfChannels:1,getChannelData:()=>new Float32Array(24000).fill(.063)};
 const ctx={decodeAudioData:async()=>buffer,resume:()=>{throw Error('No live WebKit');}},deadline=Date.now()+90000;
 const output={playBuffers(channel,buffers,config){assert.equal(channel,'music');options=config;return{started:Promise.resolve(),done:new Promise(r=>finish=r),stop(){finish({completed:false});return Promise.resolve();}};}};
 const music=nativeSoundtrack({tracks:[{id:'test',url:'./test.mp3'}],status:()=>({level:.25})},{getContext:()=>ctx,read:async()=>new ArrayBuffer(1),nativeOutput:output});
 music.countdown(ctx,deadline,()=>true);await new Promise(r=>setTimeout(r,15));assert.equal(options.loopUntilMs,deadline);assert.equal(options.offset,undefined);assert.equal(music.status().playing,true);music.stop();assert.equal(music.status().playing,false);
});
