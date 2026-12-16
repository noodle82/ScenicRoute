import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=JSON.parse(fs.readFileSync(path.join(root,'offline-assets.json')));
const folder=path.join(root,'web/vendor/speech/models/kokoro');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const good=(file,sha,bytes)=>fs.existsSync(file)&&fs.statSync(file).size===bytes&&hash(fs.readFileSync(file))===sha;
async function get(url,sha,bytes){const r=await fetch(url);if(!r.ok)throw Error('Speech asset download failed: HTTP '+r.status);const data=Buffer.from(await r.arrayBuffer());if(data.length!==bytes||hash(data)!==sha)throw Error('Downloaded speech asset failed its integrity check.');return data;}
const modelFolder=path.join(folder,'onnx');fs.mkdirSync(modelFolder,{recursive:true});
if(!source.model.parts.every(p=>good(path.join(modelFolder,p.file),p.sha256,p.bytes))){
 const url='https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/'+source.revision+'/onnx/model_quantized.onnx';
 const data=await get(url,source.model.sha256,source.model.bytes);let at=0;
 for(const p of source.model.parts){const bytes=data.subarray(at,at+p.bytes);if(hash(bytes)!==p.sha256)throw Error('Invalid offline model part.');fs.writeFileSync(path.join(modelFolder,p.file),bytes);at+=p.bytes;}
}
const voice=path.join(folder,'voices',source.voice.file);fs.mkdirSync(path.dirname(voice),{recursive:true});
if(!good(voice,source.voice.sha256,source.voice.bytes))fs.writeFileSync(voice,await get('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/'+source.revision+'/voices/'+source.voice.file,source.voice.sha256,source.voice.bytes));
const sdk=gunzipSync(fs.readFileSync(path.join(root,'web/vendor/speech/kokoro.web.js.gz')));
if(hash(sdk)!==source.sdkSHA256)throw Error('Offline pronunciation library integrity check failed.');
fs.writeFileSync(path.join(root,'web/vendor/speech/kokoro.web.js'),sdk);
// Joe names are a single verified archive split into small uploadable source files.
const packFile=path.join(root,'bundled-names/pack.json');
if(fs.existsSync(packFile)){
 const pack=JSON.parse(fs.readFileSync(packFile)),compressed=Buffer.concat(pack.parts.map(p=>{const data=fs.readFileSync(path.join(root,'bundled-names',p.file));if(data.length!==p.bytes||hash(data)!==p.sha256)throw Error('Joe name-pack part integrity check failed.');return data;}));
 if(hash(compressed)!==pack.sha256)throw Error('Joe name-pack integrity check failed.');
 const data=gunzipSync(compressed);let at=0,files=0;
 const target=path.join(root,'web/audio/names');fs.mkdirSync(target,{recursive:true});
 while(at<data.length){const length=data.readUInt16LE(at);at+=2;const name=data.subarray(at,at+length).toString('utf8');at+=length;const bytes=data.readUInt32LE(at);at+=4;if(!/^[a-f0-9]{24}\.mp3$/.test(name)||bytes<100||at+bytes>data.length)throw Error('Malformed Joe name-pack entry.');fs.writeFileSync(path.join(target,name),data.subarray(at,at+bytes));at+=bytes;files++;}
 if(files!==pack.files)throw Error('Joe name-pack is incomplete.');
}
console.log('Offline model, British male voice, pronunciation tools and Joe names verified.');
