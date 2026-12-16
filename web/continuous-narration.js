import {speechBounds} from './audio-trim.js';
export function continuousNarration(base,{contextFactory=()=>new (window.AudioContext||window.webkitAudioContext)(),fetchClip=url=>fetch(url)}={}){
 let context,serial=0,sources=[],finishPending;
 const cache=new Map();
 const arm=()=>{context??=contextFactory();if(context.state!=='running')context.resume().catch(()=>{});};
 async function decode(url){
  if(cache.has(url)){const value=cache.get(url);cache.delete(url);cache.set(url,value);return value;}
  const pending=(async()=>{arm();const r=await fetchClip(url);if(!r.ok)throw Error('Name or host recording is unavailable.');const raw=await r.arrayBuffer(),decoded=await context.decodeAudioData(raw);let bounds;
   // Treat silence as padding; keep breath/word endings rather than clipping to a fixed length.
   bounds=speechBounds(decoded.getChannelData(0),decoded.sampleRate);
   const output=context.createBuffer(decoded.numberOfChannels,bounds.end-bounds.start,decoded.sampleRate);
   for(let ch=0;ch<decoded.numberOfChannels;ch++)output.copyToChannel(decoded.getChannelData(ch).subarray(bounds.start,bounds.end),ch);
   return output;
  })();cache.set(url,pending);try{const result=await pending;while(cache.size>48)cache.delete(cache.keys().next().value);return result;}catch(e){cache.delete(url);throw e;}
 }
 function cancel(){serial++;base.cancel();for(const source of sources){try{source.stop();}catch{}}sources=[];finishPending?.(false);finishPending=null;}
 async function preload(texts){arm();for(const text of texts)for(const part of base.parts(text)){if(!part.url)throw Error('Name audio is not ready: '+text);await decode(part.url);}}
 async function speak(text){
  cancel();const current=serial;const parts=base.parts(text);if(!parts.length)return true;
  // No live speech generation and no phone voice. Preparation must finish first.
  if(parts.some(p=>!p.url))return false;
  let buffers;try{buffers=await Promise.all(parts.map(p=>decode(p.url)));await context.resume();}catch{return false;}
  if(current!==serial)return false;
  return new Promise(resolve=>{finishPending=resolve;let at=context.currentTime+.025;const scheduled=[];
   buffers.forEach((buffer,i)=>{const node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination);node.start(at);at+=buffer.duration;scheduled.push(node);if(i===buffers.length-1)node.onended=()=>{scheduled.forEach(s=>s.disconnect());if(current===serial){sources=[];finishPending=null;resolve(true);}};});sources=scheduled;
  });
 }
 return {...base,arm,cancel,speak,preload};
}
