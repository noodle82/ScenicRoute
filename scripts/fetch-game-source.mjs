import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=JSON.parse(fs.readFileSync(path.join(root,'game-source.json')));
if(source.repository!=='https://github.com/noodle82/Bluffle.git'||!/^[a-f0-9]{40}$/.test(source.commit)||source.directory!=='scenicroute')throw Error('Unexpected game source configuration.');
const folder=path.join(root,'build/game-source');fs.mkdirSync(folder,{recursive:true});
const git=args=>execFileSync('git',args,{cwd:folder,stdio:'inherit'});
if(!fs.existsSync(path.join(folder,'.git'))){git(['init']);git(['remote','add','origin',source.repository]);git(['config','core.sparseCheckout','true']);fs.writeFileSync(path.join(folder,'.git/info/sparse-checkout'),'/scenicroute/\n');}
const remote=execFileSync('git',['remote','get-url','origin'],{cwd:folder,encoding:'utf8'}).trim();if(remote!==source.repository)throw Error('Unexpected source repository remote.');
let current;try{current=execFileSync('git',['rev-parse','HEAD'],{cwd:folder,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
if(current!==source.commit){git(['fetch','--depth','1','--filter=blob:none','origin',source.commit]);git(['checkout','--detach','FETCH_HEAD']);}
if(!fs.existsSync(path.join(folder,source.directory,'host-audio.js')))throw Error('Pinned game source did not contain the existing Joe recordings.');
console.log('Existing Scenic Route source ready at pinned commit',source.commit);
