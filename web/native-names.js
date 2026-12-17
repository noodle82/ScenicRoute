import {NameAudio,indexedNameStore} from './name-audio.js';
import {NativeSpeechEngine} from './native-speech.js';
import {trimmedSpeech} from './audio-trim.js';
import {continuousNarration} from './continuous-narration.js';
import {sharedAudioContext} from './audio-context.js';
import {nativeSoundtrack} from './native-soundtrack.js';
import {recordedParts} from './recorded-parts.js';
const engine=new NativeSpeechEngine();
const names=new NameAudio({store:indexedNameStore(),library:()=>({...globalThis.SCENIC_HOST_AUDIO?.assets,...globalThis.SCENIC_NAME_AUDIO}),
 changed:()=>window.dispatchEvent(new Event('name-audio-changed')),
 offline:async name=>{const audio=await engine.generate(name+'.','bm_george');return {...audio,samples:trimmedSpeech(audio.samples,audio.sampleRate)};}});
window.ScenicNames=names;
window.ScenicAudioContext=sharedAudioContext;
window.ScenicSoundtrack=nativeSoundtrack(window.ScenicSoundtrack,{getContext:sharedAudioContext});
const original=window.ScenicNarration;
const recorded={...original,parts:text=>recordedParts(text,{...window.SCENIC_HOST_AUDIO?.assets,...names.assets(),...window.SCENIC_ENGAGEMENT_AUDIO},original.normal,original.parts)};
window.ScenicNarration=continuousNarration(recorded,{contextFactory:sharedAudioContext});
window.dispatchEvent(new Event('name-audio-ready'));
