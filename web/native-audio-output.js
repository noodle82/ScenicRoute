export function buffersWavBase64(buffers){
 if(!buffers.length)throw Error('No audio buffers.');
 const rate=buffers[0].sampleRate,channels=Math.max(...buffers.map(b=>b.numberOfChannels)),frames=buffers.reduce((n,b)=>n+b.length,0);
 if(!Number.isInteger(rate)||channels<1||channels>2||frames>rate*90||buffers.some(b=>b.sampleRate!==rate))throw Error('Invalid prepared audio format.');
 const bytes=new Uint8Array(44+frames*channels*2),view=new DataView(bytes.buffer);
 const text=(offset,s)=>{for(let i=0;i<s.length;i++)bytes[offset+i]=s.charCodeAt(i);};
 text(0,'RIFF');view.setUint32(4,bytes.length-8,true);text(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,bytes.length-44,true);
 let at=44;
 for(const buffer of buffers){const data=Array.from({length:channels},(_,ch)=>buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)));
  for(let i=0;i<buffer.length;i++)for(let ch=0;ch<channels;ch++){const x=data[ch][i];if(!Number.isFinite(x))throw Error('Invalid audio sample.');view.setInt16(at,Math.round(Math.max(-1,Math.min(1,x))*32767),true);at+=2;}
 }
 let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary);
}

export function nativeAudioOutput(device){
 let serial=0,commands=Promise.resolve();const active=new Map(),history=[],encoded=new WeakMap();
 const trace=(type,extra={})=>{history.push({type,...extra,time:Date.now()});if(history.length>30)history.shift();};
 const ready=device?.addListener?Promise.resolve(device.addListener('audio',event=>{
  const row=active.get(event.channel);if(!row||row.id!==event.id)return;
  finish(row,event.type==='ended',event.type==='error'?Error(event.message||'Native playback failed.'):null);
 })):Promise.reject(Error('Native audio connection is missing.'));
 ready.catch(()=>{});
 const enqueue=fn=>{const task=commands.catch(()=>{}).then(fn);commands=task.catch(()=>{});return task;};
 function finish(row,completed,error=null){if(row.finished)return;row.finished=true;clearTimeout(row.timer);if(active.get(row.channel)===row)active.delete(row.channel);trace(error?'error':completed?'ended':'stopped',{id:row.id,channel:row.channel,message:error?.message});row.resolve({completed,error});}
 function stop(channel,id){const row=active.get(channel),target=id||row?.id;if(row&&(!id||row.id===id))finish(row,false);
  if(!target)return Promise.resolve();return enqueue(()=>device.stopAudio({channel,id:target}));
 }
 function play(channel,payload,{offset=0,volume=1,deadlineMs,loopUntilMs}={}){
  const previous=active.get(channel);if(previous){finish(previous,false);enqueue(()=>device.stopAudio({channel,id:previous.id}));}
  const id='audio-'+(++serial);let resolve;const done=new Promise(r=>resolve=r),row={id,channel,resolve,finished:false};active.set(channel,row);
  trace('requested',{id,channel});
  const started=enqueue(async()=>{
   await ready;if(row.finished)return{canceled:true};
   if(typeof device.playAudio!=='function'||typeof device.stopAudio!=='function')throw Error('This app is missing its native audio output.');
   const info=await device.playAudio({id,channel,...payload,offset,volume,...(deadlineMs===undefined?{}:{deadlineMs}),...(loopUntilMs===undefined?{}:{loopUntilMs})});
   if(!row.finished){trace('started',{id,channel,duration:info.duration});row.timer=setTimeout(()=>{finish(row,false,Error('Native audio did not complete.'));enqueue(()=>device.stopAudio({channel,id}));},Math.max(3000,((info.duration||0)-(info.offset||0))*1000+4000));}
   return info;
  });
  started.catch(error=>finish(row,false,error));
  return{id,started,done,stop:()=>stop(channel,id)};
 }
 function playBuffers(channel,buffers,options){let wav;if(buffers.length===1){wav=encoded.get(buffers[0]);if(!wav){wav=buffersWavBase64(buffers);encoded.set(buffers[0],wav);}}else wav=buffersWavBase64(buffers);return play(channel,{wavBase64:wav},options);}
 return{play,playBuffers,stop,ready,trace:()=>history.map(row=>({...row}))};
}

export function nativeAudioMediaClass(output){
 return class NativeAudioMedia extends EventTarget{
  constructor(src=''){super();this._src=src;this._offset=0;this._serial=0;this.paused=true;this.duration=NaN;this.readyState=0;this.volume=1;this.muted=false;this.preload='auto';}
  get src(){return this._src;}set src(value){this.pause();this._src=String(value);this._offset=0;this.duration=NaN;this.readyState=0;}
  get currentTime(){return this._offset+(this.paused?0:(Date.now()-this._began)/1000);}set currentTime(value){this._offset=Math.max(0,Number(value)||0);this._began=Date.now();}
  load(){this.readyState=0;}
  pause(){this._serial++;this._offset=this.currentTime;this.paused=true;if(this._playback){this._playback.stop().catch(()=>{});this._playback=null;}}
  async play(){
   if(this._playback&&!this.paused)return;
   const serial=++this._serial,task=output.play('clue',{path:this._src},{offset:this._offset,volume:this.muted?0:this.volume});this._playback=task;
   try{const info=await task.started;if(serial!==this._serial||info.canceled)return;
    this.duration=info.duration;this.readyState=4;this.paused=false;this._began=Date.now();this.dispatchEvent(new Event('loadedmetadata'));this.dispatchEvent(new Event('playing'));this.onplaying?.();
    task.done.then(result=>{if(serial!==this._serial)return;this.paused=true;this._playback=null;if(result.completed){this._offset=this.duration;this.dispatchEvent(new Event('ended'));this.onended?.();}else if(result.error){this.dispatchEvent(new Event('error'));this.onerror?.();}});
   }catch(error){if(serial===this._serial){this.paused=true;this._playback=null;this.dispatchEvent(new Event('error'));this.onerror?.();}throw error;}
  }
 };
}
