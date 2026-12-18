import {POLISH_LINES as L} from '../web/journey-polish.js';
export function polishApp(input){let app=input;const change=(a,b)=>{if(!app.includes(a))throw Error('Journey polish missing: '+a.slice(0,85));app=app.replace(a,b);};
 change("game.id==='wrong'?5:undefined", "game.id==='wrong'?7:game.id==='trivia'?10:undefined");
 change("['riddles','debate','defend'].includes(game.id)?20", "game.id==='riddles'?15:['debate','defend'].includes(game.id)?20");
 change('questionIndex,sec:5','questionIndex,sec:7');
 change('(_,turn)=>pickTrivia(players[turn%playerCount]))','(_,turn)=>({...pickTrivia(players[turn%playerCount]),sec:10}))');
 change('of 3 · 5 seconds','of 3 · 7 seconds');
 change("if(['finale','wrong'].includes(game.id))count=3;", "if(['finale','wrong'].includes(game.id))count=3;\n if(game.id==='tennis')count=tripMode==='playlist'&&longer?5:3;");
 change('const focused=document.activeElement?.dataset?.action;','const focused=document.activeElement?.matches(":focus-visible")?document.activeElement?.dataset?.action:null;');
 change('if(line?.trim()&&await say(line)===false)return false;', 'for(const step of ScenicJourneyPolish.narrationSteps(line||"")){if(!valid(serial))return false;if(typeof step==="number")await hold(step);else if(step?.trim()&&await say(step)===false)return false;}');
 change('const answer=(result||currentCard().a||"Time’s up!")', 'const answer=(result||currentCard().a||"Time’s up!")');
 change('return window.ScenicSoundAnswer(answer);', 'const plain=window.ScenicSoundAnswer(answer).replace(/^The answer is /,"");const index=(run.revealVariant??=Math.floor(Math.random()*4))+run.ci;return ScenicJourneyPolish.POLISH_LINES.revealPrefixes[index%4]+" "+plain;');
 change('return answer;\n}\nfunction reveal', 'if(current().game.id==="riddles")return currentCard().q+" The answer is "+answer;\n return answer;\n}\nfunction reveal');
 change('if(c.repeat&&!await narrate(serial,"Here it is once more.",c.q))return;', 'if(current().game.id==="debate"&&!await narrate(serial,ScenicJourneyPolish.POLISH_LINES.debateReminder))return;\n if(c.repeat&&!await narrate(serial,"Here it is once more.",c.q))return;');
 change('const serial=transition("answer");\n if(!await narrate(serial,answer))return;', 'const serial=transition("answer");\n if(current().game.id==="debate"){const reactions=ScenicJourneyPolish.POLISH_LINES.debateReactions;const n=(run.debateReaction??=Math.floor(Math.random()*reactions.length))+run.ci;answer=reactions[n%reactions.length];}\n if(!await narrate(serial,answer))return;');
 app=app.replaceAll('winners.join(" and ")','ScenicJourneyPolish.naturalNames(winners)');
 change('const names=group.map(player=>player.name).join(" and ");','const names=ScenicJourneyPolish.naturalNames(group.map(player=>player.name));');
 change('lines.push(hostLine("goodbye"));','const champions=board.filter(p=>p.points===Math.max(...board.map(row=>row.points)));\n lines.push(champions.length>1?ScenicJourneyPolish.POLISH_LINES.tieCheer:ScenicJourneyPolish.POLISH_LINES.winnerCheers[Math.floor(Math.random()*3)]);\n lines.push(ScenicJourneyPolish.POLISH_LINES.closing);');
 change('await hold(playSound("theme"));','await hold(ScenicSoundtrack.celebrate());');
 change('class="stage-panel" aria-label="${run.panel}"','class="stage-panel ${run.panel===\'spot\'?\'spot-panel\':\'\'}" aria-label="${run.panel}"');
 change('run.panel==="spot"?"Spotter":"Options"','run.panel==="spot"?"Spotter Challenge":"Options"');
 const start=app.indexOf('function spotPanel() {'),end=app.indexOf('\nconst firstAnswerGames',start);
 if(start<0||end<0)throw Error('Spotter panel missing');
 app=app.slice(0,start)+`function spotPanel() {
 return '<div class="spot-target-card">'+ScenicSpotterArt.render(activeSpot(),"spot-panel-art")+'<p class="eyebrow">KEEP AN EYE OUT FOR</p><h3>Spot '+escapeHtml(activeSpot())+'</h3><p>First to spot it earns '+spotPoints+' points.</p></div><p class="spot-award-label">Who spotted it first?</p><div class="spot-player-grid">'+run.names.map((name,i)=>'<button class="button yellow" data-action="found'+i+'">'+escapeHtml(name)+'</button>').join('')+'</div><div class="spot-panel-actions"><button type="button" class="outline" data-action="skipSpot">Try a different target</button><button type="button" class="spot-disable" data-action="disableSpot">Turn off Spotter for this journey</button></div>';
}
`+app.slice(end);
 change('if(a==="pause"){run.panel=null;pause();return;}','if(a==="disableSpot"){disableSpotter();return;}\n if(a==="pause"){run.panel=null;pause();return;}');
 app+=`\nfunction disableSpotter(){
 if(!run?.spotEnabled)return;const standalone=run.spotOnly,wasCheck=["spot","spotResult"].includes(run.phase),resume=run.spotResume;
 run.spotEnabled=false;run.spotNotice="";run.panel=null;run.spotCheckAt=Date.now();run.spotResume=null;
 announce("Spotter is off for this journey.");
 if(standalone){clearInterval(timer);stopRecognition();cancelAudio();goHome();return;}
 if(wasCheck){clearInterval(timer);stopRecognition();cancelAudio();if(run.paused){run.phase="spotResult";run.spotResume=resume;paint();}else resume?.();return;}
 paint();
}\n`;
 return app+'\nfor(const game of GAMES){const intros='+JSON.stringify({wrong:L.wrongIntro,riddles:L.riddleIntro,match:L.matchIntro,story:L.storyIntro,debate:L.debateIntro})+';if(intros[game.id])game.intro=intros[game.id];}\n';
}
export function polishHTML(html){return html.replace('<script defer src="./native-adapter.js">','<script type="module" src="./journey-overview.js"></script><script defer src="./native-adapter.js">').replace('<button class="button yellow" id="voicePreview" type="button">♫ Meet the host</button>','<div class="welcome-actions"><button class="button yellow" id="voicePreview" type="button">♫ Meet the host</button><button class="outline" id="howItWorks" type="button">How to play</button></div>');}
