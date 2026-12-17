// A running state alone is insufficient: a headless output can have a frozen clock.
export async function verifyAudioClock(context,{waitMs=1500}={}){
 const start=context.currentTime;
 const source=context.createBufferSource();source.buffer=context.createBuffer(1,Math.max(1,Math.ceil(context.sampleRate)),context.sampleRate);
 const samples=source.buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=.005*Math.sin(2*Math.PI*440*i/context.sampleRate);
 source.connect(context.destination);source.start();
 try{
  await new Promise(resolve=>setTimeout(resolve,waitMs));
  const elapsed=context.currentTime-start;
  if(context.state!=='running'||elapsed<.02)throw Error('Simulator audio output clock did not advance: state='+context.state+', start='+start+', end='+context.currentTime+'. Check host-audio-output.txt and host-audio-after.json.');
  return {start,end:context.currentTime,elapsed};
 }finally{try{source.stop();source.disconnect();}catch{}}
}
