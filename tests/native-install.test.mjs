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
  assert.match(fs.readFileSync(path.join(app,'SceneDelegate.swift'),'utf8'),/ScenicViewController\(\)/);assert.match(first,/ScenicDevicePlugin.swift in Sources/);
  const pods=fs.readFileSync(path.join(root,'ios/App/Podfile'),'utf8');
  assert.match(pods,/onnxruntime-objc', :path => '\.\.\/\.\.\/build\/native-runtime\/onnxruntime-objc'/);
  assert.match(pods,/onnxruntime-c', :path => '\.\.\/\.\.\/build\/native-runtime\/onnxruntime-c'/);
  assert.equal((pods.match(/pod 'onnxruntime-objc'/g)||[]).length,1);assert.equal((pods.match(/pod 'onnxruntime-c'/g)||[]).length,1);
 }finally{if(!path.resolve(root).startsWith(path.join(os.tmpdir(),'scenic-native-')))throw Error('Unexpected temporary path');fs.rmSync(root,{recursive:true,force:true});}
});
test('native runtime stays at 1.22.0 with a verified official NuGet package and matching wrapper source',()=>{
 const base=new URL('../native/runtime/',import.meta.url),lock=JSON.parse(fs.readFileSync(new URL('sources.json',base)));
 const c=JSON.parse(fs.readFileSync(new URL('onnxruntime-c.podspec.json',base))),objc=JSON.parse(fs.readFileSync(new URL('onnxruntime-objc.podspec.json',base)));
 assert.equal(c.version,'1.22.0');assert.equal(objc.version,c.version);assert.equal(lock.version,c.version);
 assert.match(lock.package.url,/^https:\/\/api\.nuget\.org\/v3-flatcontainer\/microsoft\.ml\.onnxruntime\/1\.22\.0\//);assert.equal(Buffer.from(lock.package.sha512,'base64').length,64);
 assert.equal(lock.sourceCommit,'f217402897f40ebba457e2421bc0a4702771968e');
 assert.ok(lock.objectiveCFiles.length>=25);for(const entry of lock.objectiveCFiles){assert.ok(entry.url.startsWith('https://raw.githubusercontent.com/microsoft/onnxruntime/'+lock.sourceCommit+'/'));assert.match(entry.sha256,/^[a-f0-9]{64}$/);}
 assert.doesNotMatch(JSON.stringify([c.source,objc.source]),/download\.onnxruntime\.ai/);
});
test('native name generation cannot call ElevenLabs or the phone voice',()=>{
 const source=fs.readFileSync(new URL('../web/native-names.js',import.meta.url),'utf8');assert.doesNotMatch(source,/generateJoeName|fetch\(|speechSynthesis/);
 const swift=fs.readFileSync(new URL('../native/ScenicDevicePlugin.swift',import.meta.url),'utf8');assert.doesNotMatch(swift,/URLSession|setCategory\(.+allowBluetoothHFP|xi-api-key/);assert.match(swift,/requiresOnDeviceRecognition=true/);
});
