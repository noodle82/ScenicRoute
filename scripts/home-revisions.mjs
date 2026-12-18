import * as introduction from '../web/spotter-introduction.js';
export function homeApp(input){let app=input;const change=(a,b)=>{if(!app.includes(a))throw Error('Home revision missing: '+a.slice(0,90));app=app.replace(a,b);};
 change('spotterEnabled:p.spotterEnabled!==false,audio:', 'auto:p.auto!==false,spotterEnabled:p.spotterEnabled!==false,audio:');
 change('JSON.stringify({spotterEnabled,players,ages:', 'JSON.stringify({auto:$("autoplay").checked,spotterEnabled,players,ages:');
 change('$("autoplay").checked=true;', '$("autoplay").checked=prefs.auto!==false;\n$("autoplay").addEventListener("change",savePrefs);');
 change('const jump = id => {const el=$(id);el.scrollIntoView({block:"start"});el.focus({preventScroll:true});};','const jump = id => {const el=$(id);el.scrollIntoView({block:"start"});el.querySelector("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]")?.focus({preventScroll:true});};');
 change('const spotButton=run.spotEnabled&&!final', 'const spotButton=run.spotEnabled&&run.spotIntroduced&&!final');
 change('document.body.classList.add("playing");$("setup").hidden=true;', 'run.spotIntroduced=false;run.spotIntroText=run.spotNotice;\n document.body.classList.add("playing");$("setup").hidden=true;');
 change('const notices=[run.scoreNotice,run.spotNotice].filter(Boolean);', 'const notices=[run.scoreNotice,ScenicSpotterIntro.pendingNotice(run)].filter(Boolean);');
 change('async function say(text,{force=false}={}) {', 'async function say(text,{force=false}={}) {\n const spotSpeech=ScenicSpotterIntro.speechTicket(run,text,speechToken);');
 change('if(token===speechToken)updateHostStatus(!played);', 'if(ScenicSpotterIntro.completeIntroduction(spotSpeech,run,{played,token:speechToken}))paint();\n if(token===speechToken)updateHostStatus(!played);');
 change('function testMicrophone() {', 'async function testMicrophone() {');
 change('if(!Recognition){$("micHint").textContent=ScenicSpeech.errorMessage(\'unsupported\');return;}\n cancelAudio();', 'if(!Recognition){$("micHint").textContent=ScenicSpeech.errorMessage(\'unsupported\');return;}\n cancelAudio();\n if(window.ScenicNative?.present){try{const p=await ScenicNative.permissions();if(!p.microphone||!p.speech){$("micHint").textContent="Allow microphone and speech recognition access in iPhone Settings, then try again.";return;}if(!p.onDevice){$("micHint").textContent="Offline listening is unavailable on this iPhone. You can still play using the buttons.";return;}}catch{$("micHint").textContent="Microphone access could not be checked. Please try again.";return;}}');
 change('$("micHint").textContent=ScenicSpeech.errorMessage(reason)+(lastSpeechError?\' (\'+lastSpeechError+\')\':\'\');','$("micHint").textContent=ScenicSpeech.errorMessage(reason);');
 // Music previews respect the saved slider, including Off, rather than changing it.
 change('if(!musicLevel){musicLevel=.25;$("musicLevel").value=\'25\';ScenicSoundtrack.setLevel(musicLevel);savePrefs();}', 'if(!musicLevel){$("musicHint").textContent="Music is off. Move the slider up to hear a preview.";return;}');
 change("$(\"musicHint\").textContent='Listen for three warm pulses as the music fades, then a soft finishing tone.';", "$(\"musicHint\").textContent='Playing a short music preview.';");
 change('message=>{$("musicHint").textContent=message;});','()=>{$("musicHint").textContent="Music couldn’t play. Please try again.";});');
 // Available before any tap or preview, independent of deferred module ordering.
 return 'window.ScenicSpotterIntro={'+Object.entries(introduction).map(([name,fn])=>name+':'+fn.toString()).join(',')+'};\n'+app;
}
export function homeHTML(html){
 for(const [from,to] of [
  ['<h3>App audio checks</h3>',''],
  ['<button class="outline" type="button" id="nativeRoute">Check car audio route</button>',''],
  ['<p id="nativeRouteStatus" class="small" role="status"></p>',''],
  ['<button class="outline" type="button" id="retryNames">Prepare player names again</button>',''],
  ['<p class="small">Joe’s common names are included. Other names prepare on this device before play. No player names or ages are sent to a speech service.</p>','']
 ]){if(!html.includes(from))throw Error('Home HTML revision missing '+from.slice(0,70));html=html.replace(from,to);}
 return html.replace('id="planner" tabindex="-1"','id="planner"').replace('id="gamePanel" tabindex="-1"','id="gamePanel"').replace('src="./journey-overview.js"','src="./journey-overview.js?ui=2"').replace('src="./app.js?v=57"','src="./app.js?v=58"').replace('</head>','<link rel="stylesheet" href="./home-ui.css"></head>');
}
