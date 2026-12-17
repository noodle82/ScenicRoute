let context;
let decoder;
export function offlineDecodeContext(){return decoder??=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,24000);}
export function sharedAudioContext(){
 return context??=new (window.AudioContext||window.webkitAudioContext)();
}
