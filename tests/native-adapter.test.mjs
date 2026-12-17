import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../web/native-adapter.js',import.meta.url),'utf8');
function adapter(device){
 const listeners={},events=[];
 const context={console,location:{protocol:'capacitor:'},Event:class{},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},setTimeout,clearTimeout};
 context.window=context;context.addEventListener=()=>{};context.dispatchEvent=e=>events.push(e);
 context.Capacitor={Plugins:{ScenicDevice:{...device,addListener:async(name,callback)=>{listeners[name]=callback;return{remove(){}};}}}};
 vm.runInNewContext(source,context);return{context,listeners,events};
}
test('native interruption beginning and ending retain their state at the shared game handler',()=>{
 const {listeners,events}=adapter({});
 listeners.interruption({reason:'audio-interruption',state:'began'});
 listeners.interruption({reason:'audio-interruption',state:'ended'});
 assert.equal(events[0].detail.state,'began');assert.equal(events[1].detail.state,'ended');
 assert.equal(events[0].type,'scenic-native-interruption');
});
test('Play waits for microphone shutdown before restoring native audio',async()=>{
 let finishStop;const calls=[];
 const {context}=adapter({startListening:async()=>calls.push('listen'),stopListening:()=>new Promise(resolve=>{finishStop=()=>{calls.push('stopped');resolve();};}),resumeAudio:async()=>calls.push('resume')});
 const recognition=new context.SpeechRecognition();await recognition.start();recognition.abort();
 const resume=context.ScenicNative.resumeAudio();await Promise.resolve();assert.deepEqual(calls,['listen']);
 finishStop();await resume;assert.deepEqual(calls,['listen','stopped','resume']);
});
test('native resume failure reaches Play so the game can remain paused and retry',async()=>{
 const {context}=adapter({resumeAudio:async()=>{throw Error('Audio unavailable');}});
 await assert.rejects(context.ScenicNative.resumeAudio(),/Audio unavailable/);
});

test('normal Joe sentences wait for capture cleanup without reactivating native audio',async()=>{
 let activations=0;const {context}=adapter({resumeAudio:async()=>{activations++;}});
 await context.ScenicNative.preparePlayback();await context.ScenicNative.preparePlayback();assert.equal(activations,0);
 await context.ScenicNative.resumeAudio();assert.equal(activations,1);
});

test('late recognition results from a canceled winner prompt cannot score the next question',async()=>{
 let finishStart;const calls=[];const {context,listeners}=adapter({startListening:({id})=>{calls.push(id);return new Promise(r=>finishStart=r);},stopListening:async()=>{}});
 const old=new context.SpeechRecognition();let staleResults=0,oldReady=0;old.onresult=()=>staleResults++;old.onstart=()=>oldReady++;
 const pending=old.start();await new Promise(r=>setImmediate(r));old.abort();finishStart();await pending;
 listeners.speech({id:old.id,alternatives:['Mum']});assert.equal(staleResults,0);assert.equal(oldReady,0);
 const current=new context.SpeechRecognition();let scores=0;current.onresult=()=>scores++;const next=current.start();await new Promise(r=>setImmediate(r));finishStart();await next;
 listeners.speech({id:old.id,alternatives:['Mum']});assert.equal(scores,0);
 listeners.speech({id:current.id,alternatives:['Dad']});assert.equal(scores,1);
 listeners.speech({id:current.id,alternatives:['Dad']});assert.equal(scores,1,'Repeated native callbacks must award once');
});
