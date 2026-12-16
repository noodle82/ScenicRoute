import {NameAudio,indexedNameStore} from './name-audio.js';
import {NativeSpeechEngine} from './native-speech.js';
import {trimmedSpeech} from './audio-trim.js';
import {continuousNarration} from './continuous-narration.js';
const engine=new NativeSpeechEngine();
const names=new NameAudio({store:indexedNameStore(),library:()=>({...globalThis.SCENIC_HOST_AUDIO?.assets,...globalThis.SCENIC_NAME_AUDIO}),
 changed:()=>window.dispatchEvent(new Event('name-audio-changed')),
 offline:async name=>{const audio=await engine.generate(name+'.','bm_george');return {...audio,samples:trimmedSpeech(audio.samples,audio.sampleRate)};}});
window.ScenicNames=names;
window.ScenicNarration=continuousNarration(window.ScenicNarration);
window.dispatchEvent(new Event('name-audio-ready'));
