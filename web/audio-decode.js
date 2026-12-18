// Keep compressed-file decoding in AVFoundation on iOS. WebKit only receives PCM.
// All consumers share one queue per context, including narration and music preload.
const queues=new WeakMap();
function bounded(operation,ms,label){return new Promise((resolve,reject)=>{let settled=false;const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};const timer=setTimeout(()=>finish(Error(label)),ms);try{Promise.resolve(operation()).then(value=>finish(null,value),error=>finish(error||Error(label)));}catch(error){finish(error);}});}
function nativeBuffer(context,row){
 if(row?.backend!=='native-avfoundation'||row.sampleFormat!=='f32le'||row.sampleRate!==24000||!Number.isInteger(row.frames)||row.frames<1||row.frames>24000*90||!Array.isArray(row.channelData)||row.channelData.length<1||row.channelData.length>2)throw Error('Native audio decoder returned an invalid format.');
 const output=context.createBuffer(row.channelData.length,row.frames,row.sampleRate);
 for(let ch=0;ch<row.channelData.length;ch++){
  const binary=atob(row.channelData[ch]);if(binary.length!==row.frames*4)throw Error('Native audio decoder returned incomplete samples.');
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer),samples=new Float32Array(row.frames);
  for(let i=0;i<samples.length;i++){const sample=view.getFloat32(i*4,true);if(!Number.isFinite(sample))throw Error('Native audio decoder returned invalid samples.');samples[i]=sample;}
  output.copyToChannel(samples,ch);
 }
 return output;
}
export function decodeRecording(context,bytes,{url='',device=globalThis.Capacitor?.Plugins?.ScenicDevice,timeoutMs=8000}={}){
 const previous=queues.get(context)||Promise.resolve();
 const pending=previous.catch(()=>{}).then(()=>bounded(async()=>{
  if(typeof device?.decodeAudio==='function'&&/^\.\/audio\//.test(url))return nativeBuffer(context,await device.decodeAudio({path:url}));
  // Use both completion forms: older WebKit builds may only call the callbacks.
  return new Promise((resolve,reject)=>{try{const result=context.decodeAudioData(bytes,resolve,reject);result?.then(resolve,reject);}catch(error){reject(error);}});
 },timeoutMs,'Recording did not decode: '+url));
 queues.set(context,pending.catch(()=>{}));return pending;
}
