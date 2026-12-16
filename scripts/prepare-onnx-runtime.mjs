import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const lock=JSON.parse(fs.readFileSync(path.join(root,'native/runtime/sources.json')));
const target=path.join(root,'build/native-runtime');fs.mkdirSync(target,{recursive:true});
const digest=(bytes,algorithm='sha256',encoding='hex')=>createHash(algorithm).update(bytes).digest(encoding);
async function download(url){const response=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!response.ok)throw Error('Native runtime download failed: HTTP '+response.status+' from '+new URL(url).hostname);return Buffer.from(await response.arrayBuffer());}
const packageFile=path.join(target,'onnxruntime-'+lock.version+'.nupkg');
let bytes=fs.existsSync(packageFile)?fs.readFileSync(packageFile):null;
if(!bytes||bytes.length!==lock.package.bytes||digest(bytes,'sha512','base64')!==lock.package.sha512){
 bytes=await download(lock.package.url);
 if(bytes.length!==lock.package.bytes||digest(bytes,'sha512','base64')!==lock.package.sha512)throw Error('Microsoft ONNX package failed its pinned SHA-512 integrity check.');
 fs.writeFileSync(packageFile+'.part',bytes);fs.renameSync(packageFile+'.part',packageFile);
}
const objc=path.join(target,'onnxruntime-objc');fs.mkdirSync(objc,{recursive:true});
for(let at=0;at<lock.objectiveCFiles.length;at+=4){
 await Promise.all(lock.objectiveCFiles.slice(at,at+4).map(async entry=>{
  if(!/^(LICENSE|objectivec\/[a-zA-Z0-9_/.+-]+)$/.test(entry.path)||entry.path.includes('..'))throw Error('Invalid Objective-C source path.');
  const file=path.join(objc,entry.path);let data=fs.existsSync(file)?fs.readFileSync(file):null;
  if(!data||data.length!==entry.bytes||digest(data)!==entry.sha256){
   data=await download(entry.url);if(data.length!==entry.bytes||digest(data)!==entry.sha256)throw Error('Native Objective-C source integrity check failed: '+entry.path);
   fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);
  }
 }));
}
const python=process.env.SCENIC_PYTHON||'python3';
execFileSync(python,[path.join(root,'scripts/unpack-onnx-runtime.py'),packageFile,path.join(target,'onnxruntime-c')],{stdio:'inherit'});
for(const name of ['onnxruntime-c','onnxruntime-objc'])fs.copyFileSync(path.join(root,'native/runtime',name+'.podspec.json'),path.join(target,name,name+'.podspec.json'));
console.log('Prepared official Microsoft ONNX Runtime '+lock.version+' locally; package and wrapper hashes verified, HTTPS checks enabled.');
