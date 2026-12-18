import {NameAudio,indexedNameStore} from './name-audio.js';
import {NativeSpeechEngine} from './native-speech.js';
import {trimmedSpeech} from './audio-trim.js';
import {recordingBytes,continuousNarration} from './continuous-narration.js';
import {recordedParts} from './recorded-parts.js';
import {buffersWavBase64} from './native-audio-output.js';
import {speechBounds} from './audio-trim.js';
import {decodeRecording} from './audio-decode.js';
const report=window.__scenicSpeechProbe={stage:'starting',finished:false,pass:false,clips:[],validationMode:'offline-webkit-render',livePlaybackVerified:false};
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
 if(route.audioBackend!=='native-avplayer')throw Error('The app is missing native audio output.');
 report.nativeAudioBackend=route.audioBackend;report.nativeAudioDecodes=[];
 if(route.audioDecodeBackend!=='native-avfoundation'||typeof window.Capacitor.Plugins.ScenicDevice.decodeAudio!=='function')throw Error('The app is missing native recording decoding.');
 report.recordingDecodeBackend=route.audioDecodeBackend;
 // Exercise the same local media loader as Meet the players inside WKWebView.
 // OfflineAudioContext decodes real bundled bytes without an autoplay gesture.
 const decoder=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,24000);
 report.musicRecordings=[];
 for(const track of ['wallpaper','duck','funk','carefree']){
  update('Checking bundled music and timer: '+track);
  const url='./audio/music/'+track+'-v1.mp3';
  const decoded=await decodeRecording(decoder,await recordingBytes(url),{url});
  speechBounds(decoded.getChannelData(0),decoded.sampleRate);
  if(decoded.duration<29.9)throw Error('Music timer recording is incomplete: '+track);
  report.musicRecordings.push({track,decoded:true,duration:decoded.duration});
 }
 report.bundledJoeNames=[];
 for(const name of ['Mum','Dad']){
  update('Checking bundled Joe recording: '+name);
  const url=window.SCENIC_NAME_AUDIO?.[name.toLowerCase()];
  if(!url)throw Error('Missing bundled Joe name: '+name);
  const decoded=await decodeRecording(decoder,await recordingBytes(url),{url});
  speechBounds(decoded.getChannelData(0),decoded.sampleRate);
  report.bundledJoeNames.push({name,decoded:true,duration:decoded.duration});
 }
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
 update('Rendering Joe scoring and answer recordings');
 const original=window.ScenicNarration,catalogue={...window.SCENIC_HOST_AUDIO.assets,...window.SCENIC_NAME_AUDIO,...names.assets(),...window.SCENIC_ENGAGEMENT_AUDIO};
 const narrator=continuousNarration({...original,parts:text=>recordedParts(text,catalogue,original.normal,original.parts)},{contextFactory:()=>decoder});
 report.renderChecks={};
 for(const [key,text] of [['score','Well done, Mum. One point to Mum.'],['savedName','Well done, Vespera. One point to Vespera.'],['answer','The answer is a hen.']]){
  report.playbackStage=key;report.playbackParts=recordedParts(text,catalogue,original.normal,original.parts);
  const rendered=await narrator.render(text);
  if(!rendered){report.audioFailure=narrator.getFailure();throw Error('WebKit scoring render failed at '+key+': '+(report.audioFailure?.message||'canceled'));}
  speechBounds(rendered.getChannelData(0),rendered.sampleRate);
  const native=await window.Capacitor.Plugins.ScenicDevice.inspectAudio({wavBase64:buffersWavBase64([rendered])});
  if(native.backend!=='native-avplayer'||native.duration<=0)throw Error('Native audio could not decode '+key);
  report.nativeAudioDecodes.push({key,duration:native.duration,channels:native.channels});
  report.renderChecks[key]=true;
 }
 update('Checking audio cancellation and restart');
 let tailPeak=Infinity,frontPeak=0;
 const interrupted=narrator.render('Have you got it?',{beforeRender:output=>{
  output.suspend(.15).then(()=>{narrator.cancel();return output.resume();});
 },onRendered:audio=>{const samples=audio.getChannelData(0);tailPeak=0;for(let i=0;i<samples.length;i++){if(i<.15*audio.sampleRate)frontPeak=Math.max(frontPeak,Math.abs(samples[i]));if(i>.25*audio.sampleRate)tailPeak=Math.max(tailPeak,Math.abs(samples[i]));}}});
 if(await interrupted!==false||narrator.getFailure()||frontPeak<.0001||tailPeak>.0001)throw Error('Audio cancellation did not stop rendered samples: '+(narrator.getFailure()?.message||'incorrect rendered waveform'));
 const restarted=await narrator.render('Any guesses?');
 if(!restarted){report.audioFailure=narrator.getFailure();throw Error('Host render did not recover after cancellation: '+(report.audioFailure?.message||'canceled'));}
 speechBounds(restarted.getChannelData(0),restarted.sampleRate);
 report.renderChecks.cancelAndRestart=true;report.cancellation={frontPeak,tailPeak};
 report.nativeGenerationCalls=generated;report.pass=true;report.finished=true;update('passed');
}catch(error){report.error=error.message;report.finished=true;update('failed');}
