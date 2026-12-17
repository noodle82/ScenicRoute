let context;
export function sharedAudioContext(){
 return context??=new (window.AudioContext||window.webkitAudioContext)();
}
