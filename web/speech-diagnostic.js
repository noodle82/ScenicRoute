import {NameAudio,indexedNameStore} from './name-audio.js';
import {NativeSpeechEngine} from './native-speech.js';
import {trimmedSpeech} from './audio-trim.js';
import {recordingBytes,continuousNarration} from './continuous-narration.js';
import {recordedParts} from './recorded-parts.js';
import {activatePlaybackProbe} from './audio-probe-activation.js';
import {verifyAudioClock} from './audio-clock-probe.js';
import {speechBounds} from './audio-trim.js';
const report=window.__scenicSpeechProbe={stage:'starting',finished:false,pass:false,clips:[]};
function update(stage){report.stage=stage;document.getElementById('progress').textContent=stage;window.webkit?.messageHandlers?.scenicSpeechProbe?.postMessage(JSON.stringify(report));}
try{
 report.registered=!!window.Capacitor?.Plugins?.ScenicOfflineVoice&&!!window.Capacitor?.Plugins?.ScenicDevice;
 if(!report.registered)throw Error('The installed app has not registered both native plugins.');
 update('Checking native audio recovery');
 await window.Capacitor.Plugins.ScenicDevice.resumeAudio();
 await window.Capacitor.Plugins.ScenicDevice.stopListening();
 const route=await window.Capacitor.Plugins.ScenicDevice.status();
 if(route.interrupted||route.category!=='AVAudioSessionCategoryPlayback')throw Error('Native audio did not return to playback.');
 report.nativeAudioRecovery=true;
 // Exercise the same local media loader as Meet the players inside WKWebView.
 // OfflineAudioContext decodes real bundled bytes without an autoplay gesture.
 const decoder=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,24000);
 report.musicRecordings=[];
 for(const track of ['lobby','bossa','classic']){
  update('Checking bundled music and timer: '+track);
  const decoded=await decoder.decodeAudioData(await recordingBytes('./audio/music/elevator-'+track+'-v4.mp3'));
  speechBounds(decoded.getChannelData(0),decoded.sampleRate);
  if(decoded.duration<29.9)throw Error('Music timer recording is incomplete: '+track);
  report.musicRecordings.push({track,decoded:true,duration:decoded.duration});
 }
 report.bundledJoeNames=[];
 for(const name of ['Mum','Dad']){
  update('Checking bundled Joe recording: '+name);
  const url=window.SCENIC_NAME_AUDIO?.[name.toLowerCase()];
  if(!url)throw Error('Missing bundled Joe name: '+name);
  const decoded=await decoder.decodeAudioData(await recordingBytes(url));
  speechBounds(decoded.getChannelData(0),decoded.sampleRate);
  report.bundledJoeNames.push({name,decoded:true,duration:decoded.duration});
 }
 report.audioContextStates=[];
 const context=await activatePlaybackProbe({
  createContext:()=>new (window.AudioContext||window.webkitAudioContext)(),
  notify:()=>update('awaiting-playback-activation'),
  onState:context=>report.audioContextStates.push({state:context.state,time:context.currentTime})
 });
 report.nativePlaybackActivation=true;
 update('Checking simulator output clock');
 report.audioClock=await verifyAudioClock(context);
 const engine=new NativeSpeechEngine(),store=indexedNameStore();let generated=0;
 const names=new NameAudio({store,offline:async text=>{generated++;const a=await engine.generate(text+'.','bm_george');return{...a,samples:trimmedSpeech(a.samples,a.sampleRate)};}});
 for(const text of ['Vespera','Zoravella']){
  update('Preparing '+text+' on this device');const start=performance.now(),row=await names.prepare(text);
  if(row.state!=='ready')throw Error(row.error||'Name was not saved.');
  const saved=await store.get(names.key(text,'bm_george'));if(!saved?.size)throw Error('Saved name audio missing.');
  const restored=new NameAudio({store,offline:async()=>{throw Error('Saved name tried to generate twice.');}});
  if((await restored.prepare(text)).state!=='ready')throw Error('Saved name could not be restored.');
  report.clips.push({name:text,ready:true,bytes:saved.size,ms:Math.round(performance.now()-start)});
 }
 if(generated!==2)throw Error('The native diagnostic did not generate two fresh names.');
 update('Playing Joe scoring and the next question');
 const original=window.ScenicNarration,catalogue={...window.SCENIC_HOST_AUDIO.assets,...window.SCENIC_NAME_AUDIO,...names.assets(),...window.SCENIC_ENGAGEMENT_AUDIO};
 const narrator=continuousNarration({...original,parts:text=>recordedParts(text,catalogue,original.normal,original.parts)},{contextFactory:()=>context});
 report.playbackChecks={};
 for(const [key,text] of [['score','Well done, Mum. One point to Mum.'],['savedName','Well done, Vespera. One point to Vespera.'],['answer','The answer is a hen.']]){
  report.playbackStage=key;report.playbackParts=recordedParts(text,catalogue,original.normal,original.parts);
  if(!await narrator.speak(text)){report.audioFailure=narrator.getFailure();throw Error('Native scoring audio stopped at '+key+': '+(report.audioFailure?.message||'canceled without an audio error')+'; context='+context.state+', time='+context.currentTime);}
  report.playbackChecks[key]=true;
 }
 update('Checking audio cancellation and restart');
 const interrupted=narrator.speak('Have you got it?');setTimeout(()=>narrator.cancel(),150);
 if(await interrupted!==false)throw Error('Canceled host audio reported success.');
 if(!await narrator.speak('Any guesses?')){report.audioFailure=narrator.getFailure();throw Error('Host audio did not recover after cancellation: '+(report.audioFailure?.message||'canceled'));}
 report.playbackChecks.cancelAndRestart=true;await context.close();
 report.nativeGenerationCalls=generated;report.pass=true;report.finished=true;update('passed');
}catch(error){report.error=error.message;report.finished=true;update('failed');}
