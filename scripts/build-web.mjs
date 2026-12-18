import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {reviseApp,reviseGames,reviseHTML} from './gameplay-revisions.mjs';
import {launchApp,launchHTML,launchGames} from './launch-revisions.mjs';
import {polishApp,polishHTML} from './journey-polish.mjs';
import {homeApp,homeHTML} from './home-revisions.mjs';
import {fileURLToPath} from 'node:url';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const candidates=[process.env.SCENIC_WEB_SOURCE,path.resolve(root,'build/game-source/scenicroute'),path.resolve(root,'../scenicroute'),path.resolve(root,'../scenic-route/dist')].filter(Boolean);
const source=candidates.find(p=>fs.existsSync(path.join(p,'host-audio.js')));
if(!source)throw Error('Existing Scenic Route source missing. Set SCENIC_WEB_SOURCE or keep scenicroute-app beside scenicroute in Bluffle.');
const dest=path.join(root,'dist');
fs.mkdirSync(dest,{recursive:true});fs.cpSync(source,dest,{recursive:true});
fs.cpSync(path.join(root,'web'),dest,{recursive:true});
let app=fs.readFileSync(path.join(dest,'app.js'),'utf8').replace(/\r\n/g,'\n');
function change(from,to){if(!app.includes(from))throw Error('Scenic Route changed: missing patch '+from.slice(0,65));app=app.replace(from,to);}
change('function speakLine(text,voice) {','function speakLine(text,voice) {\n return Promise.resolve(false); // Installed app never uses the phone voice.');
change('audioContext ||= new Ctx();','audioContext ||= window.ScenicAudioContext?ScenicAudioContext():new Ctx();');
change('function unlockAudio() {','function unlockAudio() {\n if(window.ScenicNative?.present){if(window.ScenicNativeAudio){audioContext=ScenicAudioContext();ScenicSoundtrack.preload().catch(()=>{});}return;}');
change('function unlockHost() {','function unlockHost() {\n if(window.ScenicNative?.present&&!window.ScenicNativeAudio)return;');
change('function playSound(name,force=false) {','function playSound(name,force=false) {\n if(window.ScenicNativeAudio){if(!audioEnabled&&!force)return 0;return name==="beep"?ScenicSoundtrack.signal():name==="theme"?ScenicSoundtrack.theme():name==="timeUp"?ScenicSoundtrack.ending():ScenicSoundtrack.signal();}');
change('const token=speechToken;\n const fallback=',`const token=speechToken;
 if(window.ScenicNative?.present){
  await window.ScenicNamesReady;
  stopRecognition();
  try{await ScenicNative.preparePlayback();}catch{return false;}
  if(token!==speechToken)return false;
 }
 const fallback=`);
change('run.finalReading?"":actions(button("Play again","restart",true),button("Plan a new trip","home"))','actions(button("Play again","restart",true),button("Create new journey","home"))');
change('run.finalLines=finalResults();','run.finalLines=finalResults();\n const finishingRun=run,finishingLines=[...run.finalLines];');
change('if(!await narrate(serial,...run.finalLines))return;','if(run!==finishingRun||!valid(serial)||!await narrate(serial,...finishingLines))return;');
// Start the microphone before the ready cue, rather than after the cue finishes.
change('if(audioEnabled){unlockAudio();await hold(playSound("beep"));}','if(audioEnabled)unlockAudio();');
change('await hold(playSound("beep"));','if(audioEnabled)unlockAudio();');
change('recognitionListening=true;micPermissionReady=true;','recognitionListening=true;micPermissionReady=true;if(audioEnabled&&["score","spot"].includes(run?.phase))playSound("beep");');
change('async function replayHost() {','async function replayHost() {\n const replayRun=run,replaySerial=run?.serial;\n if(run&&!run.paused){unlockHost();stopRecognition();try{await window.ScenicNative?.preparePlayback();}catch(e){if(run===replayRun)voiceMessage(e.message);return;}if(run!==replayRun||!valid(replaySerial))return;}');
// Keep Spotter visible at the top and both skip actions in the shared bottom row.
change("const controlIcons={","const controlIcons={\n next:'<path d=\"m5 5 10 7-10 7Zm13 0v14\"/>',\n rounds:'<path d=\"m3 5 8 7-8 7Zm9 0 8 7-8 7Zm10 0v14\"/>',");
change('const skipControl=final||run.spotOnly?"":iconButton("Skip round","skipRound","skip");','const skipControl=final||run.spotOnly?"":iconButton("Skip round","skipRound","rounds");\n const questionControl=final||run.spotOnly?"":iconButton("Skip question","skipQuestion","next");');
change('${spotButton}${repeatControl}${pauseControl}${skipControl}${scoreControl}','${repeatControl}${questionControl}${pauseControl}${skipControl}${scoreControl}');
change('${options}</div>','<div class="stage-quick-tools">${options}${spotButton}</div></div>');
change('if(a==="toggleAudio")','if(a==="skipQuestion"){if(!run.paused&&["prompt","answer","score"].includes(run.phase))advanceChallenge();return;}\n if(a==="toggleAudio")');
change('updateListeningIndicator();\n if(run.paused','updateListeningIndicator();\n const skipQuestionButton=$("stage").querySelector(\'[data-action="skipQuestion"]\');if(skipQuestionButton)skipQuestionButton.disabled=run.paused||!["prompt","answer","score"].includes(run.phase);\n if(run.paused');
change('function showPlayers() {','function showPlayers() {\n if(window.ScenicNames)ScenicNames.currentPlayers=[...players];');
change('</span></span></button></div>`;','</span></span><span class="name-audio-state ${ScenicNames?.status(p).source===\'offline\'?\'offline\':\'\'}" role="status" aria-label="${escapeHtml(ScenicNames?.status(p).label||\'Preparing name\')}" title="${escapeHtml(ScenicNames?.status(p).label||\'Preparing name\')}">${ScenicNames?.status(p).state===\'ready\'?\'✓\':ScenicNames?.status(p).state===\'error\'?\'!\':\'…\'}</span></button></div>`;');
// Use window-qualified access while the module graph is still loading.
app=app.replaceAll('ScenicNames?.','window.ScenicNames?.');
change('savePrefs(); showPlan();','savePrefs(); showPlan();\n window.ScenicNames?.prepareAll(players).catch(()=>{});');
change("const serial=transition('prepare');run.nameAudioError='';","const serial=transition('prepare');run.nameAudioError='';\n await window.ScenicNamesReady;\n await window.ScenicNames.prepareAll(run.names);\n if(!valid(serial))return;\n try{await window.ScenicNarration.preload(run.names);}catch{run.nameAudioError=run.names.find(name=>window.ScenicNames.status(name).state!==\"ready\")||run.names[0];paint();return;}");
change('async function checkMicrophoneAccess(){','async function checkMicrophoneAccess(){\n if(window.ScenicNative?.present){stopRecognition();cancelAudio();try{const p=await ScenicNative.permissions();$("micHint").textContent=p.microphone&&p.speech?(p.onDevice?"Offline voice recognition ready. Test a name before setting off.":"Offline speech recognition is unavailable on this iPhone."):"Allow both microphone and speech recognition in iPhone Settings.";}catch(e){$("micHint").textContent=e.message;}return;}');
// Do not prime or invoke Apple's synthetic voice in the installed app.
change('if(!speechPrimed&&speech&&window.SpeechSynthesisUtterance)','if(false&&!speechPrimed&&speech&&window.SpeechSynthesisUtterance)');
change('function startShow() {','async function startShow() {\n if(window.ScenicNative?.present)await window.ScenicNamesReady;\n if(window.ScenicNative?.present&&requestVoice&&!run){unlockHost();try{const p=await ScenicNative.permissions();if(!p.microphone||!p.speech||!p.onDevice){$("startError").textContent="Allow microphone and offline speech recognition, or turn voice controls off in Advanced settings.";return;}}catch(e){$("startError").textContent=e.message;return;}}');
change('if("serviceWorker" in navigator&&location.protocol!=="file:")','if(!window.ScenicNative?.present&&"serviceWorker" in navigator&&location.protocol!=="file:")');
change('function pause() {',`async function pause() {
 if(!run)return;
 if(run.paused&&window.ScenicNative?.present){
  if(run.resuming)return;
  const pausedRun=run,serial=run.serial;run.resuming=true;
  try{
   await ScenicNative.resumeAudio();
   if(run!==pausedRun||!run.paused||run.serial!==serial)return;
   unlockHost();
  }catch(error){if(run===pausedRun)voiceMessage(error.message||'Audio is still unavailable. Tap Play to try again.');return;}
  finally{pausedRun.resuming=false;}
 }
`);
change('if(a==="pause"){run.panel=null;if(run.paused&&audioEnabled)unlockHost();pause();return;}','if(a==="pause"){run.panel=null;pause();return;}');
change('function timerFor(seconds,callback) {\n if(!run)return;','function timerFor(seconds,callback) {\n if(!run||run.paused)return;');
change('function startClock(serial,deadline,seconds) {','function startClock(serial,deadline,seconds) {\n if(["animal","noise"].includes(current().game.id))return;');
change('if(played){\n  run.clipNote="";','if(played){\n  if(["animal","noise"].includes(current().game.id)){run.clipNote="Have a guess…";run.promptReading=false;paint();timerFor(1.25,()=>soundGuessNudge(run.serial));return;}\n  run.clipNote="";');
change('function challengeAnswer(result="") {\n return result||currentCard().a||"Time’s up!";','function challengeAnswer(result="") {\n const answer=result||currentCard().a||"Time’s up!";\n if(["animal","noise"].includes(current().game.id)){const prefix=/^(?:a|an|the)\\b/i.test(answer)?"The answer is ":/^[aeiou]/i.test(answer)?"The answer is an ":"The answer is a ";return prefix+answer;}\n return answer;');
change('async function prompt(lead="") {','async function soundGuessNudge(serial){\n if(!valid(serial))return;run.promptReading=true;run.deadline=0;paint();\n const lines=["Have you got it?","Any guesses?","What do you reckon?","Got an answer?","Ready for the answer?","One last guess.","Think you’ve got it?"];\n const index=run.guessNudgeIndex??Math.floor(Math.random()*lines.length);run.guessNudgeIndex=index+1;\n if(!await narrate(serial,lines[index%lines.length])||!valid(serial))return;\n run.promptReading=false;paint();timerFor(.65,()=>reveal());\n}\nasync function prompt(lead="") {');
change('function listenForPlayCommand(serial) {','function listenForPlayCommand(serial) {\n if(["animal","noise"].includes(current().game.id)&&run?.phase==="prompt")return;');
change("run?.paused?'Paused · tap play when you’re ready.'","run?.paused?(run.audioError?'Audio stopped. Tap Play to retry.':'Paused · tap play when you’re ready.')");
change('run.paused=false;paint();','run.paused=false;run.audioError="";paint();');
app+='\nwindow.addEventListener("scenic-audio-failure",event=>{if(run&&!run.paused){run.audioError=event.detail?.message||"Audio stopped";pause();voiceMessage("Audio stopped. Tap Play to retry.");}});\n';
app+='\nwindow.addEventListener("name-audio-ready",()=>showPlayers());\nwindow.addEventListener("name-audio-changed",()=>{if(!run)showPlayers();});\nwindow.addEventListener("scenic-native-interruption",event=>{if(event.detail?.state==="ended")return;if(run&&!run.paused)pause();});\n';
app=homeApp(polishApp(launchApp(reviseApp(app))));new vm.Script(app);fs.writeFileSync(path.join(dest,'app.js'),app);
const narration=path.join(dest,'narration.js');fs.writeFileSync(narration,fs.readFileSync(narration,'utf8').replace('const assets=()=>window.SCENIC_HOST_AUDIO?.assets||{};','const assets=()=>({...window.SCENIC_HOST_AUDIO?.assets,...window.ScenicNames?.assets(),...window.SCENIC_ENGAGEMENT_AUDIO});'));
const gamesFile=path.join(dest,'games.js');let gameSource=fs.readFileSync(gamesFile,'utf8');
if(!gameSource.includes('if(age===undefined)return "tween";'))throw Error('Missing trivia default patch.');
gameSource=gameSource.replace('if(age===undefined)return "tween";','if(age===undefined)return "teen";').replace('if(age<12)return "tween";','if(age<11)return "tween";');fs.writeFileSync(gamesFile,launchGames(reviseGames(gameSource)));
const index=path.join(dest,'index.html');let html=fs.readFileSync(index,'utf8');
html=html.replace('width=device-width,initial-scale=1','width=device-width,initial-scale=1,viewport-fit=cover');
html=html.replace('<script defer src="./app.js?', '<script defer src="./common-name-audio.js"></script><script defer src="./engagement-audio.js"></script><script defer src="./selected-music.js"></script><script defer src="./native-adapter.js"></script><script type="module" src="./native-names.js"></script><script defer src="./app.js?');
html=html.replace('</head>','<link rel="stylesheet" href="./native.css"></head>');
html=html.replace('<div class="voice-control"><label for="hostVoice">','<div class="voice-control native-device-voice" hidden><label for="hostVoice">');
html=html.replace('<div class="advanced-content">','<div class="advanced-content"><section class="native-settings"><h3>App audio checks</h3><button class="outline" type="button" id="nativeRoute">Check car audio route</button><p id="nativeRouteStatus" class="small" role="status"></p><button class="outline" type="button" id="retryNames">Prepare player names again</button><p class="small">Joe’s common names are included. Other names prepare on this device before play. No player names or ages are sent to a speech service.</p></section>');
fs.writeFileSync(index,homeHTML(polishHTML(launchHTML(reviseHTML(html)))));
const context={};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(dest,'host-audio.js'),'utf8'),context);
const urls=[...Object.values(context.SCENIC_HOST_AUDIO.assets),...Object.values(context.SCENIC_HOST_AUDIO.voicePacks||{}).flatMap(p=>Object.values(p.assets||{}))];
const missing=[...new Set(urls)].filter(u=>!fs.existsSync(path.join(dest,u)));
if(missing.length)throw Error('Missing Joe recordings: '+missing.join(', '));
vm.runInContext(fs.readFileSync(path.join(dest,'common-name-audio.js'),'utf8'),context);
const nameUrls=Object.values(context.SCENIC_NAME_AUDIO||{});
if(!context.SCENIC_NAME_AUDIO?.mum||!context.SCENIC_NAME_AUDIO?.dad)throw Error('Mum and Dad must be bundled Joe recordings.');
const missingNames=[...new Set(nameUrls)].filter(u=>!fs.existsSync(path.join(dest,u)));
if(missingNames.length)throw Error('Missing bundled Joe names: '+missingNames.join(', '));
vm.runInContext(fs.readFileSync(path.join(dest,'engagement-audio.js'),'utf8'),context);
for(const url of Object.values(context.SCENIC_ENGAGEMENT_AUDIO))if(!fs.existsSync(path.join(dest,url)))throw Error('Missing Joe engagement recording: '+url);
context.window=context;vm.runInContext(fs.readFileSync(path.join(dest,'soundtrack.js'),'utf8'),context);
for(const track of context.ScenicSoundtrack.tracks)if(!fs.existsSync(path.join(dest,track.url)))throw Error('Missing music and timer recording: '+track.url);
const parts=JSON.parse(fs.readFileSync(path.join(dest,'vendor/speech/models/kokoro/onnx/parts.json')));
for(const part of parts.parts)if(!fs.existsSync(path.join(dest,'vendor/speech/models/kokoro/onnx',part.file)))throw Error('Offline model part missing: '+part.file);
console.log('Built native web assets from',source,'with',new Set(urls).size,'Joe clips; no phone voice or native service worker.');
