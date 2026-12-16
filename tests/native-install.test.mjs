import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {configureNativeSpeech} from '../scripts/install-native-speech.mjs';
test('the native project registers all plugins through SceneDelegate and storyboard, idempotently',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'scenic-native-'));
 try{
  const app=path.join(root,'ios/App/App'),project=path.join(root,'ios/App/App.xcodeproj/project.pbxproj');fs.mkdirSync(path.join(app,'Base.lproj'),{recursive:true});fs.mkdirSync(path.dirname(project),{recursive:true});fs.mkdirSync(path.join(root,'native'));
  for(const n of ['ScenicOfflineVoicePlugin.swift','ScenicViewController.swift','ScenicDevicePlugin.swift'])fs.copyFileSync(new URL('../native/'+n,import.meta.url),path.join(root,'native',n));
  fs.writeFileSync(project,'IPHONEOS_DEPLOYMENT_TARGET = 15.0;\n/* End PBXFileReference section */\n/* End PBXBuildFile section */\nABC /* App */ = { isa = PBXGroup; children = (\n); };\nisa = PBXSourcesBuildPhase; files = (\n);');
  fs.writeFileSync(path.join(root,'ios/App/Podfile'),"platform :ios, '15.0'\ntarget 'App' do\nend\n");fs.writeFileSync(path.join(app,'SceneDelegate.swift'),'rootViewController = CAPBridgeViewController()');fs.writeFileSync(path.join(app,'Base.lproj/Main.storyboard'),'<viewController customClass="CAPBridgeViewController" customModule="Capacitor"/>');
  configureNativeSpeech(root);const first=fs.readFileSync(project,'utf8');configureNativeSpeech(root);assert.equal(fs.readFileSync(project,'utf8'),first);
  assert.match(fs.readFileSync(path.join(app,'SceneDelegate.swift'),'utf8'),/ScenicViewController\(\)/);assert.match(first,/ScenicDevicePlugin.swift in Sources/);assert.match(fs.readFileSync(path.join(root,'ios/App/Podfile'),'utf8'),/onnxruntime-objc', '1.22.0'/);
 }finally{if(!path.resolve(root).startsWith(path.join(os.tmpdir(),'scenic-native-')))throw Error('Unexpected temporary path');fs.rmSync(root,{recursive:true,force:true});}
});
test('native name generation cannot call ElevenLabs or the phone voice',()=>{
 const source=fs.readFileSync(new URL('../web/native-names.js',import.meta.url),'utf8');assert.doesNotMatch(source,/generateJoeName|fetch\(|speechSynthesis/);
 const swift=fs.readFileSync(new URL('../native/ScenicDevicePlugin.swift',import.meta.url),'utf8');assert.doesNotMatch(swift,/URLSession|setCategory\(.+allowBluetoothHFP|xi-api-key/);assert.match(swift,/requiresOnDeviceRecognition=true/);
});
