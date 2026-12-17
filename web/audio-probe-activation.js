// The simulator probe must activate audio like the app's Start button does.
// Native WKWebView.evaluateJavaScript supplies the interaction for this hook.
export function activatePlaybackProbe({createContext,notify,onState=()=>{},scope=globalThis,timeoutMs=10000}){
 return new Promise((resolve,reject)=>{
  let context,settled=false;
  const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);delete scope.__scenicActivateAudioProbe;if(error)reject(error);else resolve(context);};
  const timer=setTimeout(()=>finish(Error('Native playback activation did not finish; context='+(context?.state||'not-created'))),timeoutMs);
  scope.__scenicActivateAudioProbe=()=>{
   if(context)return true;
   try{
    context=createContext();onState(context);context.addEventListener('statechange',()=>onState(context));
    // Keep construction and resume inside the interaction, before any await.
    const resumed=context.state==='running'?Promise.resolve():context.resume();
    Promise.resolve(resumed).then(()=>finish(context.state==='running'?null:Error('Audio activation returned with context='+context.state)),finish);
   }catch(error){finish(error);}
   return true;
  };
  try{notify();}catch(error){finish(error);}
 });
}
