import {speechBounds} from './audio-trim.js';
import {speechRMS,matchedSpeech} from './audio-level.js';
export async function recordingBytes(url,{fetchClip=value=>fetch(value),baseURL=globalThis.location?.href}={}){
 const response=await fetchClip(url);
 // Capacitor's iOS media handler returns URLResponse, not HTTPURLResponse.
 // Its bundled MP3s have status 0 and ok=false despite containing valid bytes.
 let localMedia=false;
 if(response.status===0&&baseURL){
  const page=new URL(baseURL),requested=new URL(url,page),returned=response.url?new URL(response.url,page):requested;
  localMedia=page.protocol==='capacitor:'&&requested.protocol===page.protocol&&requested.host===page.host&&returned.protocol===page.protocol&&returned.host===page.host;
 }
 if(!response.ok&&!localMedia)throw Error('Name or host recording is unavailable: '+url+' (status '+response.status+').');
 const bytes=await response.arrayBuffer();
 if(!bytes.byteLength)throw Error('Name or host recording is empty: '+url);
 return bytes;
}
export function continuousNarration(base,{contextFactory=()=>new (window.AudioContext||window.webkitAudioContext)(),fetchClip=url=>fetch(url),baseURL=globalThis.location?.href}={}){
 let context,serial=0,sources=[],finishPending,lastFailure=null;
 const cache=new Map();
 const ensure=()=>context??=contextFactory();
 const arm=()=>{ensure();if(context.state!=='running')context.resume().catch(()=>{});};
 const failure=error=>{lastFailure={message:error.message,name:error.name,contextState:context?.state??'not-created',contextTime:context?.currentTime??null};if(typeof globalThis.CustomEvent==='function')globalThis.dispatchEvent?.(new CustomEvent('scenic-audio-failure',{detail:lastFailure}));};
 const bounded=(promise,ms,label)=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error(label)),ms);Promise.resolve(promise).then(value=>{clearTimeout(timeout);resolve(value);},error=>{clearTimeout(timeout);reject(error);});});
 async function decode(url){
  if(cache.has(url)){const value=cache.get(url);cache.delete(url);cache.set(url,value);return value;}
  const pending=(async()=>{ensure();const raw=await bounded(recordingBytes(url,{fetchClip,baseURL}),8000,'Recording did not load: '+url),decoded=await bounded(context.decodeAudioData(raw),8000,'Recording did not decode: '+url);let bounds;
   // Treat silence as padding; keep breath/word endings rather than clipping to a fixed length.
   bounds=speechBounds(decoded.getChannelData(0),decoded.sampleRate);
   const output=context.createBuffer(decoded.numberOfChannels,bounds.end-bounds.start,decoded.sampleRate);
   let target;
   if(String(url).startsWith('blob:')){
    const reference=globalThis.SCENIC_NAME_AUDIO?.mum;
    if(reference){const joe=await decode(reference);target=speechRMS(joe.getChannelData(0),joe.sampleRate);}
   }
   for(let ch=0;ch<decoded.numberOfChannels;ch++){
    const samples=decoded.getChannelData(ch).subarray(bounds.start,bounds.end);
    output.copyToChannel(target?matchedSpeech(samples,decoded.sampleRate,target):samples,ch);
   }
   return output;
  })();cache.set(url,pending);try{const result=await pending;while(cache.size>48)cache.delete(cache.keys().next().value);return result;}catch(e){cache.delete(url);throw e;}
 }
 function cancel(){serial++;base.cancel();for(const source of sources){try{source.stop();}catch{}}sources=[];finishPending?.(false);finishPending=null;}
 async function preload(texts){ensure();for(const text of texts)for(const part of base.parts(text)){if(!part.url)throw Error('Name audio is not ready: '+text);await decode(part.url);}}
 async function speak(text){
  cancel();lastFailure=null;const current=serial;const parts=base.parts(text);if(!parts.length)return true;
  // No live speech generation and no phone voice. Preparation must finish first.
  if(parts.some(p=>!p.url)){failure(Error('Missing Joe recording: '+parts.filter(p=>!p.url).map(p=>p.text).join(' / ')));return false;}
  let buffers;try{buffers=await Promise.all(parts.map(p=>decode(p.url)));if(current!==serial)return false;if(context.state!=='running')await bounded(context.resume(),3000,'Audio could not resume.');}catch(error){if(current===serial)failure(error);return false;}
  if(current!==serial)return false;
  return new Promise(resolve=>{let done=false,guard;const scheduled=[];
   const finish=(ok,error)=>{if(done)return;done=true;clearTimeout(guard);for(const source of scheduled){source.onended=null;try{source.stop();source.disconnect();}catch{}}if(current===serial){sources=[];finishPending=null;if(error)failure(error);}resolve(ok);};
   finishPending=()=>finish(false);let at=context.currentTime+.025;
   try{buffers.forEach((buffer,i)=>{const node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination);scheduled.push(node);if(i===buffers.length-1)node.onended=()=>finish(true);node.start(at);at+=buffer.duration;});sources=scheduled;
    guard=setTimeout(()=>finish(false,Error('Audio stopped before the host finished. Tap Play to retry.')),Math.ceil((at-context.currentTime)*1000)+2500);
   }catch(error){finish(false,error);}
  });
 }
 return {...base,arm,cancel,speak,preload,getFailure:()=>lastFailure};
}
