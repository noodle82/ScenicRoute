import fs from'node:fs';import path from'node:path';import{execFileSync,spawnSync}from'node:child_process';
if(process.platform!=='darwin')throw Error('The native speech integration check requires Codemagic macOS/Xcode. It is not a browser test.');
const run=(command,args,options={})=>execFileSync(command,args,{encoding:'utf8',maxBuffer:12*1024*1024,...options});
const out=path.resolve('build/speech-diagnostics');fs.mkdirSync(out,{recursive:true});
const hostOutputFile=path.join(out,'host-audio-output.txt');
if(process.env.CM_BUILD_DIR&&(!fs.existsSync(hostOutputFile)||fs.readFileSync(hostOutputFile,'utf8').trim()!=='BlackHole 2ch'))throw Error('Clocked simulator audio output was not prepared. Run scripts/prepare-simulator-audio.sh before this check.');
const devices=JSON.parse(run('xcrun',['simctl','list','devices','available','--json'])).devices;
const available=Object.entries(devices).filter(([runtime])=>runtime.includes('iOS')).reverse().flatMap(([,items])=>items.filter(d=>d.isAvailable!==false));
const simulator=available.find(d=>d.name.includes('iPhone'))||available.find(d=>d.name.includes('iPad'));
if(!simulator)throw Error('No iOS simulator runtime is installed on this Mac; native speech has not been validated.');
const derive=path.resolve('build/speech-simulator');
const result=spawnSync('xcodebuild',['-workspace','ios/App/App.xcworkspace','-scheme','App','-configuration','Debug','-sdk','iphonesimulator','-destination','id='+simulator.udid,'-derivedDataPath',derive,'CODE_SIGNING_ALLOWED=NO','build'],{encoding:'utf8',maxBuffer:32*1024*1024,timeout:900000});
fs.writeFileSync(out+'/simulator-build.log',(result.stdout||'')+'\n'+(result.stderr||''));
if(result.status!==0){
 const lines=((result.stdout||'')+'\n'+(result.stderr||'')).split(/\r?\n/);
 const diagnostics=lines.flatMap((line,index)=>/^(?:\/.*:\d+:\d+: (?:fatal )?error:|xcodebuild: error:|error:)/.test(line)?[{line,index}]:[]);
 const unique=[...new Map(diagnostics.map(item=>[item.line,item])).values()].slice(0,6);
 console.error('Xcode compilation diagnostics:');
 if(unique.length)for(const item of unique)console.error(lines.slice(Math.max(0,item.index-1),item.index+4).join('\n'));
 else console.error(lines.slice(-35).join('\n'));
 if(result.error)console.error('Build process error:',result.error.message);
 throw Error('Native simulator compilation failed: '+(unique[0]?.line||result.error?.message||'see speech-diagnostics/simulator-build.log'));
}
const app=derive+'/Build/Products/Debug-iphonesimulator/App.app';if(!fs.existsSync(app))throw Error('Simulator app not found');
if(simulator.state!=='Booted')run('xcrun',['simctl','boot',simulator.udid]);
run('xcrun',['simctl','bootstatus',simulator.udid,'-b']);
// Use an isolated simulator app container, never a child's real save.
spawnSync('xcrun',['simctl','uninstall',simulator.udid,'uk.co.bluffle.scenicroute'],{encoding:'utf8'});
run('xcrun',['simctl','install',simulator.udid,app]);
run('xcrun',['simctl','launch',simulator.udid,'uk.co.bluffle.scenicroute','--scenic-speech-self-test']);
const container=run('xcrun',['simctl','get_app_container',simulator.udid,'uk.co.bluffle.scenicroute','data']).trim(),reportPath=path.join(container,'Documents/scenic-speech-self-test.json');
let report;for(let second=0;second<330;second++){if(fs.existsSync(reportPath)){try{report=JSON.parse(fs.readFileSync(reportPath,'utf8'));if(report.finished===true)break;}catch{}}await new Promise(r=>setTimeout(r,1000));}
spawnSync('xcrun',['simctl','io',simulator.udid,'screenshot',out+'/simulator.png'],{encoding:'utf8'});
const runtimeLog=spawnSync('xcrun',['simctl','spawn',simulator.udid,'log','show','--last','7m','--style','compact','--predicate','process == \"App\"'],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:30000});fs.writeFileSync(out+'/simulator-runtime.log',(runtimeLog.stdout||'')+'\n'+(runtimeLog.stderr||''));
if(report&&report.finished!==true){report.pass=false;report.error='Simulator stopped before diagnostic completion at '+report.stage;}
if(!report)report={pass:false,error:'The running app did not produce a native speech report. Verify that SceneDelegate starts ScenicViewController.'};
report.simulator=simulator.name;report.physicalIPadVerified=false;
if(fs.existsSync(hostOutputFile))report.hostAudioOutput=fs.readFileSync(hostOutputFile,'utf8').trim();
fs.writeFileSync(out+'/speech-report.json',JSON.stringify(report,null,2));
if(!report.pass)console.error('Native audio diagnostic report:\n'+JSON.stringify(report,null,2));
if(!report.pass||!report.registered||!report.nativeAudioRecovery||!report.nativePlaybackActivation||!(report.audioClock?.elapsed>=.02)||!['score','savedName','answer','cancelAndRestart'].every(key=>report.playbackChecks?.[key]===true)||report.musicRecordings?.length!==3||report.musicRecordings.some(c=>c.decoded!==true)||report.bundledJoeNames?.length!==2||report.bundledJoeNames.some(c=>c.decoded!==true)||report.clips?.length!==2||report.clips.some(c=>c.ready!==true))throw Error('Native speech integration failed: '+(report.error||'incomplete audio')+'. See speech-report.json; no TestFlight upload should proceed.');
console.log('PASS running iOS app: both native bridges registered; two new names generated, saved and read back. '+JSON.stringify(report));
