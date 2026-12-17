import {test} from 'node:test';import assert from 'node:assert/strict';import {activatePlaybackProbe} from '../web/audio-probe-activation.js';
test('playback probe creates and resumes the context inside the native start action',async()=>{
 const scope={},calls=[];let started=false;
 const ctx={state:'suspended',addEventListener(){},resume(){assert.equal(started,true);calls.push('resume');this.state='running';return Promise.resolve();}};
 const result=activatePlaybackProbe({scope,createContext:()=>{assert.equal(started,true);calls.push('create');return ctx;},notify:()=>calls.push('request-start')});
 assert.deepEqual(calls,['request-start']);started=true;assert.equal(scope.__scenicActivateAudioProbe(),true);assert.equal(await result,ctx);assert.deepEqual(calls,['request-start','create','resume']);assert.equal(scope.__scenicActivateAudioProbe,undefined);
});
test('missing native activation is an explicit failure and never silently skips playback',async()=>{
 const scope={};await assert.rejects(activatePlaybackProbe({scope,createContext:()=>{throw Error('Should not create outside an interaction');},notify(){},timeoutMs:10}),/activation did not finish/);assert.equal(scope.__scenicActivateAudioProbe,undefined);
});
test('native activation preserves a real context startup error',async()=>{
 const scope={};const result=activatePlaybackProbe({scope,createContext:()=>({state:'suspended',addEventListener(){},resume:()=>Promise.reject(Error('Audio output unavailable'))}),notify(){}});scope.__scenicActivateAudioProbe();await assert.rejects(result,/Audio output unavailable/);
});
