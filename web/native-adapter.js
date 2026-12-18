"use strict";
window.ScenicNative=(()=>{
 const cap=window.Capacitor,device=cap?.Plugins?.ScenicDevice;
 if(!device){
  const installed=cap?.getPlatform?.()==='ios'||location.protocol==='capacitor:';
  if(installed)window.SpeechRecognition=class {start(){this.onerror?.({error:'audio-capture'});}abort(){}};
  return {present:installed,async permissions(){throw Error('This build is missing its native audio connection.');}};
 }
 let active,serial=0,stop=Promise.resolve();
 const listeners=device.addListener('speech',event=>{if(!active||active.id!==event.id)return;const current=active;active=null;
  if(event.error)current.onerror?.({error:event.error,message:event.message});
  else current.onresult?.({resultIndex:0,results:[(event.alternatives||[]).map(transcript=>({transcript}))]});current.onend?.();});
 class Recognition {
  constructor(){this.id='listen-'+(++serial);this.phrases=[];this.canceled=false;}
  async start(){this.canceled=false;try{await listeners;await stop;if(this.canceled)return;active=this;
   const words=window.ScenicNames?.currentPlayers||[];
   await device.startListening({id:this.id,multiName:!!this.multiName,phrases:[...words,'yes','no','pause','repeat','skip','skip spotter','nobody','everyone']});if(active===this&&!this.canceled)this.onstart?.();
  }catch(e){if(active===this){active=null;this.onerror?.({error:e.code||'audio-capture',message:e.message});this.onend?.();}}}
  abort(){this.canceled=true;if(active===this){active=null;stop=device.stopListening().catch(()=>{});} }
  stop(){this.abort();}
 }
 window.SpeechRecognition=Recognition;
 device.addListener('interruption',event=>window.dispatchEvent(new CustomEvent('scenic-native-interruption',{detail:event})));
 // Stopping capture restores playback in native code. Wait for that handover
 // before requesting the next native sentence; explicit Play can retry activation.
 const preparePlayback=async()=>{await stop;};
 const resumeAudio=async()=>{await stop;return device.resumeAudio();};
 return {present:true,device,async permissions(){return device.requestPermissions();},async status(){return device.status();},resumeAudio,preparePlayback};
})();
window.ScenicNamesReady=new Promise(resolve=>window.addEventListener('name-audio-ready',resolve,{once:true}));
window.addEventListener('DOMContentLoaded',()=>{
 const native=window.ScenicNative;
 const appearance=()=>native.device?.setGameAppearance?.({playing:document.body.classList.contains('playing')}).catch(()=>{});
 new MutationObserver(appearance).observe(document.body,{attributes:true,attributeFilter:['class']});appearance();
 document.getElementById('nativeRoute')?.addEventListener('click',async()=>{
  const out=document.getElementById('nativeRouteStatus');
  try{out.textContent=JSON.stringify({route:await native.status(),audio:window.ScenicNativeAudio?.trace()});}catch(e){out.textContent=e.message;}
 });
 document.getElementById('retryNames')?.addEventListener('click',async()=>{
  await window.ScenicNamesReady;await ScenicNames.prepareAll(ScenicNames.currentPlayers||[],{retry:true});
 });
});
