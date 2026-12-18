import {recordingBytes} from './continuous-narration.js';
import {decodeRecording} from './audio-decode.js';
export function nativeSoundtrack(previous,{getContext,read=recordingBytes,nativeOutput=null}={}){
 const tracks=globalThis.SCENIC_SELECTED_MUSIC||previous.tracks,cache=new Map(),tones=new Set(),cueTimers=new Set();let index=0,last=-1,level=previous.status().level,serial=0,job,source,gain,playing=false,error='',lastDeadline=0;
 const url=()=>tracks[index].url;
 const arm=()=>{const ctx=getContext();if(!nativeOutput&&ctx.state!=='running')ctx.resume().catch(()=>{});return ctx;};
 function decode(path){if(!cache.has(path)){const pending=(async()=>{const bytes=await read(path),buffer=await decodeRecording(getContext(),bytes,{url:path});
  if(tracks.some(track=>track.url===path)){
   // Match the bed loudness before the user’s music slider. Timer cues are
   // scheduled separately, so long turns can loop without early countdown beeps.
   let energy=0,count=0;const end=Math.min(buffer.length,Math.floor(buffer.sampleRate*25));
   for(let ch=0;ch<buffer.numberOfChannels;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<end;i++){energy+=data[i]*data[i];count++;}}
   const rms=count?Math.sqrt(energy/count):0,factor=rms?Math.min(16,.063/rms):1;
   for(let ch=0;ch<buffer.numberOfChannels;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<data.length;i++){const x=data[i]*factor,a=Math.abs(x);data[i]=a<=.9?x:Math.sign(x)*(.9+.08*Math.tanh((a-.9)/.08));}}
  }
  return buffer;})();cache.set(path,pending);pending.catch(()=>cache.delete(path));}return cache.get(path);}
 function stop(){serial++;for(const timer of cueTimers)clearTimeout(timer);cueTimers.clear();clearTimeout(job);job=null;playing=false;try{source?.stop();}catch{}source?.disconnect();gain?.disconnect();source=gain=null;for(const tone of tones){try{tone.stop();}catch{}}tones.clear();}
 function preload(){return Promise.all([decode(url()),decode('./audio/ui/listen.wav')]);}
 function setLevel(value){const next=Number(value);level=Number.isFinite(next)?Math.max(0,Math.min(1,next)):.25;if(gain)gain.gain.value=level;if(!level)stop();}
 function select(next){stop();index=next;decode(url()).catch(e=>{error=e.message;});return tracks[index].id;}
 function nextTrack(){const choices=tracks.map((_,i)=>i).filter(i=>i!==last);last=choices[Math.floor(Math.random()*choices.length)];return select(last);}
 function tone(ctx,frequency,duration,volume){
  if(nativeOutput){const rate=24000,buffer=ctx.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
   for(let i=0;i<data.length;i++){const time=i/rate,envelope=Math.max(0,Math.min(1,time/.015,(duration-time)/.035));data[i]=volume*envelope*Math.sin(2*Math.PI*frequency*time);}
   const task=nativeOutput.playBuffers('cue',[buffer]);tones.add(task);task.started.catch(()=>{});task.done.then(result=>{tones.delete(task);if(result.error){error=result.error.message;globalThis.dispatchEvent?.(new CustomEvent('scenic-audio-failure',{detail:{message:error,backend:'native-avplayer',channel:'cue'}}));}});return;
  }
  const oscillator=ctx.createOscillator(),amp=ctx.createGain(),at=ctx.currentTime+.015;tones.add(oscillator);oscillator.frequency.value=frequency;amp.gain.setValueAtTime(0,at);amp.gain.linearRampToValueAtTime(volume,at+.015);amp.gain.setValueAtTime(volume,at+duration-.035);amp.gain.linearRampToValueAtTime(0,at+duration);oscillator.connect(amp).connect(ctx.destination);oscillator.start(at);oscillator.stop(at+duration+.02);oscillator.onended=()=>{tones.delete(oscillator);oscillator.disconnect();amp.disconnect();};}
 function signal(){const ctx=arm();tone(ctx,740,.48,.42);return 530;}
 function theme(){const ctx=arm();tone(ctx,440,.55,.05);return 600;}
 function celebrate(){
  const ctx=arm(),rate=24000,duration=1.45,buffer=ctx.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
  const notes=[523.25,659.25,783.99,1046.5];
  for(let i=0;i<data.length;i++){const t=i/rate;for(let n=0;n<notes.length;n++){const at=n*.18,age=t-at,length=n===3?.72:.22;if(age<0||age>length)continue;const env=Math.min(1,age/.012,(length-age)/.09);data[i]+=.19*env*(Math.sin(2*Math.PI*notes[n]*age)+.25*Math.sin(4*Math.PI*notes[n]*age));}}
  if(nativeOutput){const task=nativeOutput.playBuffers('cue',[buffer]);tones.add(task);task.started.catch(()=>{});task.done.then(result=>{tones.delete(task);if(result.error)error=result.error.message;});}
  else {const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);tones.add(node);node.onended=()=>{tones.delete(node);node.disconnect();};node.start();}
  return duration*1000;
 }
 function ending(){if(Math.abs(Date.now()-lastDeadline)<400)return 150;tone(arm(),554.365,.38,.08);return 430;}
 function countdown(_ctx,deadline,isValid,onIssue=()=>{}){
  stop();const token=serial,chosen=url();error='';const prepared=decode(chosen);prepared.catch(()=>{});
  job=setTimeout(async()=>{if(token!==serial||!isValid()||!level)return;
   try{const buffer=await prepared,ctx=arm();if(!nativeOutput)await ctx.resume();if(token!==serial||!isValid()||!level)return;
    const remaining=(deadline-Date.now())/1000;if(remaining<=.08)return;
    for(const seconds of [3,2,1]){const delay=deadline-Date.now()-seconds*1000;if(delay<-.05*1000)continue;const timer=setTimeout(()=>{cueTimers.delete(timer);if(token===serial&&isValid())tone(ctx,660,.14,.14);},Math.max(0,delay));cueTimers.add(timer);}
    if(nativeOutput){const task=nativeOutput.playBuffers('music',[buffer],{volume:level,loopUntilMs:deadline});source={stop:()=>task.stop().catch(()=>{}),disconnect(){}};await task.started;if(token!==serial)return;playing=true;lastDeadline=deadline;task.done.then(result=>{if(token===serial){playing=false;if(result.error)onIssue(result.error.message);}});return;}
    source=ctx.createBufferSource();gain=ctx.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=level;source.connect(gain).connect(ctx.destination);source.start(ctx.currentTime+.015,0,remaining);playing=true;lastDeadline=deadline;
    source.onended=()=>{if(token===serial)playing=false;};
   }catch(e){if(token!==serial)return;error='Music could not play. '+e.message;onIssue(error);}
  },0);
 }

 return {tracks,arm,preload,stop,setLevel,nextTrack,setTrack:id=>select(Math.max(0,tracks.findIndex(t=>t.id===id))),countdown,signal,theme,celebrate,ending,get url(){return url();},status:()=>({level,track:tracks[index].id,error,playing})};
}
