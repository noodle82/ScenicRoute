import {showDialog} from './dialog-focus.js';
const settingsMarkup=`
<dialog id="gameSettings" class="journey-settings" aria-labelledby="settingsTitle">
 <div class="settings-heading"><h2 id="settingsTitle">Game settings</h2><button type="button" class="settings-done" data-close="gameSettings">Done</button></div>
 <p class="settings-intro">Our recommended settings. Tweak them to suit your crew.</p>
 <p class="settings-group-label">PLAY YOUR WAY</p>
 <div class="settings-card">
  <label class="setting-switch"><span class="setting-copy"><strong>Hands-free play</strong><small>Tell Joe who earned the points after the beep.</small></span><span data-control="autoVoice"></span></label>
  <label class="setting-switch"><span class="setting-copy"><strong>Automatic play</strong><small>Joe moves on to the next question for you.</small></span><span data-control="autoplay"></span></label>
  <label class="setting-switch"><span class="setting-copy"><strong>Spotter Challenge</strong><small>Things to spot while the games roll on.</small></span><span data-control="enableSpotter"></span></label>
 </div>
 <p class="settings-group-label">SOUNDTRACK</p>
 <div class="settings-card"><div class="music-setting"><div class="music-setting-top"><strong id="musicSettingLabel">Background music</strong><output id="musicValue" for="musicLevel">25%</output></div><div class="music-range"><span>Off</span><span class="music-range-slot" data-control="musicLevel"></span><span>Louder</span></div><span data-control="testMusic"></span><span data-control="musicHint"></span></div></div>
 <div class="settings-links"><button type="button" class="settings-link" id="openListeningHelp"><span>Help with listening</span><span aria-hidden="true">›</span></button><button type="button" class="settings-link" id="openPrivacySettings"><span>Privacy &amp; saved data</span><span aria-hidden="true">›</span></button><div data-credits></div></div>
</dialog>
<dialog id="listeningHelp" class="listening-help" aria-labelledby="listeningHelpTitle">
 <div class="settings-heading"><h2 id="listeningHelpTitle">Help with listening</h2><button type="button" class="settings-done" data-close="listeningHelp">Back</button></div>
 <p>Let’s make sure everyone gets heard.</p><ol><li>Allow microphone and speech recognition access when the app asks.</li><li>Wait until the beep finishes, then speak clearly.</li><li>When Joe asks who earned a point, have one person say the name.</li></ol>
 <div class="help-name"><h3>A name getting missed?</h3><p>You can check a player’s name and help Joe recognise how you say it. Most people won’t need this.</p><label id="nameCheckLabel" class="sr" for="nameToTest">Player name to check</label><span data-control="nameToTest"></span><span data-control="testMic"></span><span data-control="learnName"></span><span data-control="micHint"></span></div>
</dialog>
<dialog id="privacySettings" class="privacy-help" aria-labelledby="privacySettingsTitle">
 <div class="settings-heading"><h2 id="privacySettingsTitle">Privacy &amp; saved data</h2><button type="button" class="settings-done" data-close="privacySettings">Back</button></div>
 <p>Player details and prepared name audio are saved on this device.</p><p><a href="./privacy/index.html">Read our privacy policy</a> · <a href="./support/index.html">Help and support</a></p><h3>Start with a clean slate</h3><p>Clear saved players, name audio and preferences from this device.</p><span data-control="deleteSavedData"></span>
</dialog>`;
const proMarkup=`<dialog class="pro-sheet" id="proDetails" aria-labelledby="proDetailsTitle"><div class="pro-sheet-top"><div class="pro-sheet-brand">Scenic Route <span class="pro-badge">PRO</span></div><button class="close-pro" type="button" data-close="proDetails">Close</button></div><span class="pro-coming">A bigger adventure is coming</span><h2 id="proDetailsTitle">Take the fun<br><em>a little further.</em></h2><p class="pro-sheet-intro">More reasons to go the long way. Here’s what we’re planning for Pro.</p><ul class="pro-benefits"><li><span class="pro-feature-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h8c3 0 5 9 3 10-2 1-3-2-4-2H9c-1 0-2 3-4 2-2-1 0-10 3-10Z"/><path d="M8 10v4m-2-2h4m6-1h.01m2 2h.01"/></svg></span><div><h3>More games for the road</h3><p>New challenges and fresh ways to get the whole car laughing.</p></div></li><li><span class="pro-feature-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="15" height="16" rx="3"/><path d="M3 16V5a3 3 0 0 1 3-3h10m-6 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2m0 2h.01"/></svg></span><div><h3>Keep the surprises coming</h3><p>More questions and new packs for the games you already love.</p></div></li><li><span class="pro-feature-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8"/></svg></span><div><h3>Meet a whole new cast</h3><p>Choose new hosts, each with their own voice, charm and personality.</p></div></li></ul><button class="pro-cta" type="button" disabled aria-describedby="proAvailability">Upgrade to Pro</button><p class="pro-note" id="proAvailability">Coming soon. You’ll be able to upgrade here when Pro launches.</p></dialog>`;
function mountHome(){
 const old=document.getElementById('advancedSettings');if(!old)return;
 const byId=id=>{const node=document.getElementById(id);if(!node)throw Error('Home control missing: '+id);return node;};
 document.body.insertAdjacentHTML('beforeend',settingsMarkup+proMarkup);
 // Move the real controls, preserving their saved state and existing handlers.
 for(const id of ['autoVoice','autoplay','enableSpotter','musicLevel','testMusic','musicHint','nameToTest','testMic','learnName','micHint','deleteSavedData'])document.querySelector('[data-control="'+id+'"]').replaceWith(byId(id));
 for(const [id,label] of [['autoVoice','Hands-free play'],['autoplay','Automatic play'],['enableSpotter','Spotter Challenge']]){byId(id).setAttribute('role','switch');byId(id).setAttribute('aria-label',label);}
 const music=byId('musicLevel'),musicHint=byId('musicHint');music.setAttribute('aria-labelledby','musicSettingLabel');musicHint.textContent='';musicHint.className='music-status';
 const showLevel=()=>{byId('musicValue').textContent=Math.round(Number(music.value))+'%';};music.addEventListener('input',showLevel);showLevel();
 byId('testMusic').className='music-preview';byId('testMusic').innerHTML='<span aria-hidden="true">▶</span>Hear a little music';
 byId('testMic').className='name-check-button';byId('testMic').textContent='Check this name';byId('learnName').className='name-check-button';byId('deleteSavedData').className='erase-data';byId('deleteSavedData').textContent='Clear saved data';
 byId('nameToTest').setAttribute('aria-labelledby','nameCheckLabel');byId('micHint').className='name-check-status';if(!byId('testMic').disabled)byId('micHint').textContent='';
 // Keep compatibility nodes used by the existing app without presenting them as settings.
 const compatibility=document.createElement('div');compatibility.hidden=true;compatibility.id='legacyHostSettings';
 for(const id of ['allowMic','hostVoice','voiceHint','recordedHost','hostChoiceHint'])compatibility.append(byId(id));document.body.append(compatibility);
 const credits=document.querySelector('footer .credits');if(!credits)throw Error('Recording credits missing');credits.classList.add('settings-credits');credits.querySelector('summary').textContent='Music & recording credits';document.querySelector('[data-credits]').replaceWith(credits);
 const settingsButton=document.createElement('button');settingsButton.id='openGameSettings';settingsButton.type='button';settingsButton.className='settings-entry';settingsButton.innerHTML='<span>Game settings</span><span aria-hidden="true">›</span>';settingsButton.setAttribute('aria-haspopup','dialog');settingsButton.setAttribute('aria-controls','gameSettings');old.replaceWith(settingsButton);
 const pro=document.querySelector('.pro-preview');if(!pro)throw Error('Pro preview missing');const proButton=document.createElement('button');proButton.id='openPro';proButton.type='button';proButton.className='pro-entry';proButton.setAttribute('aria-haspopup','dialog');proButton.setAttribute('aria-controls','proDetails');proButton.innerHTML='<span class="pro-entry-label">Scenic Route <span class="pro-badge">PRO</span></span><span class="pro-entry-arrow" aria-hidden="true">›</span>';pro.replaceWith(proButton);
 const host=byId('voicePreview');host.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m11 5-6 4H2v6h3l6 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg><span>Meet the host</span>';byId('howItWorks').textContent='How does it work?';
 document.querySelector('footer').childNodes.forEach(node=>{if(node.nodeType===Node.TEXT_NODE)node.textContent='';});
 const stopPreview=()=>{window.stopRecognition?.();window.cancelAudio?.();musicHint.textContent='';};
 const open=(button,id)=>button.addEventListener('click',()=>{stopPreview();showDialog(byId(id),button);});
 open(settingsButton,'gameSettings');open(proButton,'proDetails');open(byId('openListeningHelp'),'listeningHelp');open(byId('openPrivacySettings'),'privacySettings');
 document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{stopPreview();byId(button.dataset.close).close();}));
 for(const id of ['gameSettings','listeningHelp','privacySettings','proDetails'])for(const event of ['close','cancel'])byId(id).addEventListener(event,stopPreview);
 document.documentElement.classList.add('home-ready');
}
window.ScenicHomeReady=new Promise((resolve,reject)=>{const mount=()=>{try{mountHome();resolve();}catch(error){reject(error);}};if(document.readyState==='complete')mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});});
