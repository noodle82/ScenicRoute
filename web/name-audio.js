// Names are prepared at setup time. Nothing synthesises during gameplay.
export const JOE_VOICE='0lp4RIz96WD1RUtvEu3Q';
export const normalName=value=>String(value).normalize('NFKC').toLocaleLowerCase('en-GB').replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim();
export function pcmWav(samples,rate=24000){
 if(!samples?.length||samples.length>rate*15)throw Error('Invalid name audio length.');
 const bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes);let peak=0;
 const text=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
 text(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);text(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const x=samples[i];if(!Number.isFinite(x))throw Error('Invalid name audio.');peak=Math.max(peak,Math.abs(x));v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,x))*32767),true);}
 if(peak<.0001)throw Error('Name audio is silent.');return new Blob([bytes],{type:'audio/wav'});
}
export class NameAudio {
 constructor({store,offline,library=()=>({}),changed=()=>{},url=blob=>URL.createObjectURL(blob)}){Object.assign(this,{store,offline,library,changed,url});this.rows=new Map();this.pending=new Map();this.tail=Promise.resolve();}
 status(name){return this.rows.get(normalName(name))||{state:'waiting',label:'Preparing name…'};}
 set(name,row){this.rows.set(normalName(name),row);this.changed();return row;}
 key(name,voice){return 'name-v2:'+voice+':'+normalName(name);}
 async saved(name,voice){return this.store.get(this.key(name,voice));}
 async keep(name,voice,blob){await this.store.put(this.key(name,voice),blob);const saved=await this.saved(name,voice);if(!saved?.size)throw Error('Name audio could not be saved.');return saved;}
 ready(name,blob,source){return this.set(name,{state:'ready',source,label:source==='joe'?'Joe · ready offline':'Offline voice · ready',url:this.url(blob)});}
 prepare(name,{retry=false}={}){
  name=String(name).trim();const key=normalName(name);if(!key||[...name].length>24||!/[\p{L}\p{N}]/u.test(name))return Promise.reject(Error('Enter a name of up to 24 characters.'));
  if(this.pending.has(key))return this.pending.get(key);
  const existing=this.rows.get(key);if(existing?.state==='ready'||existing?.state==='error'&&!retry)return Promise.resolve(existing);
  const pending=this.tail.catch(()=>{}).then(()=>this.load(name));this.pending.set(key,pending);this.tail=pending;
  pending.finally(()=>this.pending.delete(key)).catch(()=>{});return pending;
 }
 async load(name){
  this.set(name,{state:'loading',label:'Loading name…'});
  try{
   const library=this.library()[normalName(name)];if(library)return this.set(name,{state:'ready',source:'joe',label:'Joe · ready offline',url:library});
   const offline=await this.saved(name,'bm_george');if(offline)return this.ready(name,offline,'offline');
   this.set(name,{state:'loading',label:'Preparing offline voice…'});
   const generated=await this.offline(name);const blob=pcmWav(generated.samples,generated.sampleRate);
   return this.ready(name,await this.keep(name,'bm_george',blob),'offline');
  }catch(error){return this.set(name,{state:'error',label:'Name needs another try',error:error.message});}
 }
 async prepareAll(names,options){return Promise.all(names.map(name=>this.prepare(name,options)));}
 assets(){return Object.fromEntries([...this.rows].filter(([,r])=>r.state==='ready').map(([name,r])=>[name,r.url]));}
}
export function indexedNameStore(){
 let opening;const db=()=>opening??=new Promise((resolve,reject)=>{const r=indexedDB.open('scenic-name-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips');r.onsuccess=()=>resolve(r.result);r.onerror=()=>{opening=null;reject(r.error);};});
 return {async clear(){const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction('clips','readwrite');t.objectStore('clips').clear();t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Deletion did not finish.'));});},async get(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('clips').objectStore('clips').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});},async put(key,blob){const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction('clips','readwrite');t.objectStore('clips').put(blob,key);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Name save cancelled.'));});}};
}
