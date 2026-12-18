import {privacyControls} from './privacy-controls.js';
import {oldestFirst,avoidRepeatedOpening} from './game-rules.js';
import {spokenSoundAnswer} from './answer-wording.js';
import {matchNameList} from './scoring-names.js';
import {NameAudio,indexedNameStore} from './name-audio.js';
import {NativeSpeechEngine} from './native-speech.js';
import {trimmedSpeech} from './audio-trim.js';
import {continuousNarration} from './continuous-narration.js';
import {sharedAudioContext,offlineDecodeContext} from './audio-context.js';
import {nativeAudioOutput,nativeAudioMediaClass} from './native-audio-output.js';
import {nativeSoundtrack} from './native-soundtrack.js';
import {recordedParts} from './recorded-parts.js';
const engine=new NativeSpeechEngine();
const nameStore=indexedNameStore();
const names=new NameAudio({store:nameStore,library:()=>({...globalThis.SCENIC_HOST_AUDIO?.assets,...globalThis.SCENIC_NAME_AUDIO}),
 changed:()=>window.dispatchEvent(new Event('name-audio-changed')),
 offline:async name=>{const audio=await engine.generate(name+'.','bm_george');return {...audio,samples:trimmedSpeech(audio.samples,audio.sampleRate)};}});
window.ScenicGameRules={oldestFirst,avoidRepeatedOpening};window.ScenicNames=names;window.ScenicSoundAnswer=spokenSoundAnswer;
const match=window.ScenicSpeech.match;
window.ScenicSpeech.match=(text,players,singleWinner=false,alternatives=[],aliases={})=>{
 const result=match(text,players,singleWinner,alternatives,aliases);if(result!==null||singleWinner)return result;
 const exact=matchNameList(text,players,aliases);if(exact)return exact;
 const found=alternatives.map(t=>matchNameList(t,players,aliases)).filter(Boolean),unique=new Map(found.map(v=>[[...v].sort((a,b)=>a-b).join(','),v]));return unique.size===1?[...unique.values()][0]:null;
};
const native=window.ScenicNative?.present?nativeAudioOutput(window.ScenicNative.device):null;
const getContext=native?offlineDecodeContext:sharedAudioContext;
if(native){window.ScenicNativeAudio=native;window.Audio=nativeAudioMediaClass(native);}
window.ScenicAudioContext=getContext;
window.ScenicSoundtrack=nativeSoundtrack(window.ScenicSoundtrack,{getContext,nativeOutput:native});
const original=window.ScenicNarration;
const recorded={...original,parts:text=>recordedParts(text,{...window.SCENIC_HOST_AUDIO?.assets,...names.assets(),...window.SCENIC_ENGAGEMENT_AUDIO},original.normal,original.parts)};
window.ScenicNarration=continuousNarration(recorded,{contextFactory:getContext,nativeOutput:native});
privacyControls(names,nameStore);
window.dispatchEvent(new Event('name-audio-ready'));
