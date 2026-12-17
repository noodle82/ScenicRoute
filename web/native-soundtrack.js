import {recordingBytes} from './continuous-narration.js';
export function nativeSoundtrack(previous,{getContext,read=recordingBytes,nativeOutput=null}={}){
 const tracks=previous.tracks,cache=new Map(),tones=new Set();let index=0,last=-1,level=previous.status().level,serial=0,job,source,gain,playing=false,error='',lastDeadline=0;
 const url=()=>tracks[index].url;
 const arm=()=>{const ctx=getContext();if(!nativeOutput&&ctx.state!=='running')ctx.resume().catch(()=>{});return ctx;};
 function decode(path){if(!cache.has(path)){const pending=(async()=>{const bytes=await read(path),buffer=await getContext().decodeAudioData(bytes);
  if(tracks.some(track=>track.url===path)){
   // These files already contain a heavily attenuated bed. Avoid applying a
   // second near-silent level before the user's music slider. Keep embedded cues.
   let energy=0,count=0;const end=Math.min(buffer.length,Math.floor(buffer.sampleRate*25));
   for(let ch=0;ch<buffer.numberOfChannels;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<end;i++){energy+=data[i]*data[i];count++;}}
   const rms=count?Math.sqrt(energy/count):0,factor=rms?Math.min(16,.063/rms):1;
   for(let ch=0;ch<buffer.numberOfChannels;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<data.length;i++){const x=data[i]*factor,a=Math.abs(x);data[i]=a<=.9?x:Math.sign(x)*(.9+.08*Math.tanh((a-.9)/.08));}}
  }
  return buffer;})();cache.set(path,pending);pending.catch(()=>cache.delete(path));}return cache.get(path);}
 function stop(){serial++;clearTimeout(job);job=null;playing=false;try{source?.stop();}catch{}source?.disconnect();gain?.disconnect();source=gain=null;for(const tone of tones){try{tone.stop();}catch{}}tones.clear();}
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
 function ending(){if(Math.abs(Date.now()-lastDeadline)<400)return 150;tone(arm(),554.365,.38,.08);return 430;}
 function countdown(_ctx,deadline,isValid,onIssue=()=>{}){
  stop();const token=serial,chosen=url();error='';const prepared=decode(chosen);prepared.catch(()=>{});
  job=setTimeout(async()=>{if(token!==serial||!isValid()||!level)return;
   try{const buffer=await prepared,ctx=arm();if(!nativeOutput)await ctx.resume();if(token!==serial||!isValid()||!level)return;
    const remaining=(deadline-Date.now())/1000;if(remaining<=.08)return;
    const end=Math.min(30,buffer.duration),offset=Math.max(0,end-remaining),duration=end-offset;
    if(nativeOutput){const task=nativeOutput.playBuffers('music',[buffer],{offset,volume:level,deadlineMs:deadline});source={stop:()=>task.stop().catch(()=>{}),disconnect(){}};await task.started;if(token!==serial)return;playing=true;lastDeadline=deadline;task.done.then(result=>{if(token===serial){playing=false;if(result.error)onIssue(result.error.message);}});return;}
    source=ctx.createBufferSource();gain=ctx.createGain();source.buffer=buffer;gain.gain.value=level;source.connect(gain).connect(ctx.destination);source.start(ctx.currentTime+.015,offset,duration);playing=true;lastDeadline=deadline;
    source.onended=()=>{if(token===serial)playing=false;};
   }catch(e){if(token!==serial)return;error='Music could not play. '+e.message;onIssue(error);}
  },Math.max(0,deadline-Date.now()-30000));
 }
 return {tracks,arm,preload,stop,setLevel,nextTrack,setTrack:id=>select(Math.max(0,tracks.findIndex(t=>t.id===id))),countdown,signal,theme,ending,get url(){return url();},status:()=>({level,track:tracks[index].id,error,playing})};
}
