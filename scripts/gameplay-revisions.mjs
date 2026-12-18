export function reviseApp(input){
 let app=input;const change=(from,to)=>{if(!app.includes(from))throw Error('Gameplay revision missing: '+from.slice(0,80));app=app.replace(from,to);};
 change('function listenForPlayCommand(serial) {','function listenForPlayCommand(serial) {\n return; // Thinking time stays on the playback route; pause with the button.');
 app=app.replaceAll('HOST_PAUSE_HELP',JSON.stringify('Pause whenever you like using the pause button.'));
 app=app.replace("Listening · you can say pause.","Listening for your answer…");
 change('if(a==="end"){requestFinish();return;}','if(a==="end"){requestFinish();return;}\n if(a==="home"){goHome();return;}\n if(a==="restart"){startShow();return;}');
 change('if(run)finish(true);','if(run)goHome();');
 change('let audioEnabled = prefs.audio,','let spotterEnabled=prefs.spotterEnabled!==false;\nlet audioEnabled = prefs.audio,');
 change('audio:p.audio!==false,','spotterEnabled:p.spotterEnabled!==false,audio:p.audio!==false,');
 change('JSON.stringify({players,ages:','JSON.stringify({spotterEnabled,players,ages:');
 change('if(plan.length&&!plan.some(game=>game.parallel))plan.unshift(DECK.get("spotter"));','if(!spotterEnabled){for(let i=plan.length-1;i>=0;i--)if(plan[i].parallel)plan.splice(i,1);}\n if(spotterEnabled&&plan.length&&!plan.some(game=>game.parallel))plan.unshift(DECK.get("spotter"));');
 change('const slider=$("journeyMinutes"),spotter=','const slider=$("journeyMinutes"),spotter=spotterEnabled&&');
 // Parenthesise the entire existing condition, so disabling Spotter controls every mode.
 app=app.replace('spotter=spotterEnabled&&mode==="random"||selected.includes("spotter")||selected.some(id=>DECK.get(id)&&!DECK.get(id).parallel);','spotter=spotterEnabled&&(mode==="random"||selected.includes("spotter")||selected.some(id=>DECK.get(id)&&!DECK.get(id).parallel));');
 change('let timerOverride;',"let timerOverride=game.id==='riddles'?20:game.id==='closest'?15:undefined;");
 change("if(game.id!=='trivia')count=Math.min(count,game.cards.length);","if(['finale','wrong'].includes(game.id))count=3;\n if(game.id!=='trivia')count=Math.min(count,game.cards.length);");
 change('["tennis","story","finale","match"].includes(current().game.id)','["tennis","finale"].includes(current().game.id)');
 change('ScenicSoundtrack.nextTrack();run.musicRound=game;','ScenicSoundtrack.setTrack(({noise:"duck",animal:"duck",defend:"funk",debate:"carefree",memory:"wallpaper",story:"carefree",closest:"wallpaper",riddles:"wallpaper",wrong:"duck",match:"funk",finale:"wallpaper",tennis:"funk",shout:"funk",threes:"funk",trivia:"wallpaper",clues:"wallpaper",spotter:"carefree"})[run.spotOnly?"spotter":current().game.id]||"wallpaper");run.musicRound=game;');
 change('run.paused=false;run.deadline=0;','run.paused=false;run.closestNudged=false;run.deadline=0;');
 change('if(!run.remaining){clearInterval(interval);','if(run.phase==="prompt"&&current().game.id==="closest"&&run.remaining<=6&&!run.closestNudged){run.closestNudged=true;clearInterval(interval);timer=null;stopClock();run.deadline=0;closestNudge(serial);return;}\n  if(!run.remaining){clearInterval(interval);');
 app+='\nasync function closestNudge(serial){if(!valid(serial))return;run.promptReading=true;paint();const lines=["Has everyone said an answer?","Everyone got a number? Here comes the answer.","Any more guesses before we find out?"];const n=run.closestNudgeIndex||0;run.closestNudgeIndex=n+1;if(!await narrate(serial,lines[n%lines.length])||!valid(serial))return;run.promptReading=false;paint();timerFor(3,()=>timeReached(currentCard()));}\n';
 change('recognition=active;active.lang=', 'recognition=active;active.multiName=!!run&&run.phase==="score"&&isMatch();active.lang=');
 change("8500);};","active.multiName?13000:8500);};");
 change('if(result===null||match&&result.length===1)failed("unclear");\n  else {run.voiceBlocked=false;award(result);}', 'if(result===null){failed("unclear");return;}\n  if(match&&result.length){for(const index of result)run.matchPicks.add(index);const picks=[...run.matchPicks];if(picks.length===1){clearInterval(timer);timer=null;run.deadline=0;paint();voiceMessage(run.names[picks[0]]+" heard. Who else matched?");say("Who else matched? Say another name after the beep.").then(()=>{if(valid(serial))requestRecognition(true);});return;}run.voiceBlocked=false;award(picks);return;}\n  run.voiceBlocked=false;award(result);');
 // Sound prompts precede playback: use an invitation, rather than asking about a sound not heard yet.
 change('const answer=result||currentCard().a||"Time’s up!";','const answer=(result||currentCard().a||"Time’s up!").replace(/^(?:that sound was|the sound was|it was)\\s+/i,"");');
 change('return prefix+answer;','return window.ScenicSoundAnswer(answer);');
 app+='\nconst spotterToggle=document.getElementById("enableSpotter");if(spotterToggle){spotterToggle.checked=spotterEnabled;spotterToggle.addEventListener("change",()=>{spotterEnabled=spotterToggle.checked;savePrefs();showPlan();});}\n';
 return 'for(const game of GAMES){if(game.id==="noise")game.intro="I’ll play a sound twice. Listen carefully, then tell me what made it. After the beep, one person says the winner’s name.";if(game.id==="riddles")game.intro="I’ll read each riddle twice. You have twenty seconds to work it out together.";}\n'+app;
}
export function reviseGames(source){
 // Transform the game catalogue without mutating the pinned website source.
 return source.replace(/"name": "Guess That Noise"/,'"name": "Guess the Sound"')+'\nfor(const game of GAMES){if(game.id==="noise"){game.name="Guess the Sound";game.intro="I’ll play a sound twice. Listen carefully, then tell me what made it. After the beep, one person says the winner’s name.";for(const card of game.cards)card.q="Guess the Sound.";}if(game.id==="riddles"){game.intro="I’ll read each riddle twice. You have twenty seconds to work it out together.";for(const card of game.cards)card.sec=20;}if(game.id==="closest")for(const card of game.cards)card.sec=15;}\n';
}
export function reviseHTML(html){return html.replace('<section class="native-settings">','<section class="native-settings"><label><input type="checkbox" id="enableSpotter" checked> Include Spotter Challenge during the journey</label>').replace('A different elevator track for each game, with three warm pulses and a soft finishing tone as the music fades. Zero turns it off.','Music plays throughout thinking time. Three pulses mark the final seconds. Zero turns music off.').replace('Lobby Time, Bossa Antigua and Local Forecast – Elevator','Wallpaper, Fluffing a Duck, Funk Game Loop and Carefree').replace('Edited to 30 seconds, level adjusted and timer beeps added.','Edited and looped, volume adjusted; Funk Game Loop slowed to 82% tempo.');}
