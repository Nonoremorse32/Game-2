import {readFile,readdir,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import path from 'node:path';
const html=await readFile('asset-studio.html','utf8');
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)) if(m[1].trim()) new Script(m[1]);
await mkdir('asset-dist/props',{recursive:true});
await copyFile('asset-studio.html','asset-dist/index.html');
let files=[];try{files=await readdir('assets/props')}catch(e){if(e.code!=='ENOENT')throw e;}
const manifest=[];
for(const name of files.filter(x=>x.endsWith('.json')).sort()){
 const config=JSON.parse(await readFile(path.join('assets/props',name),'utf8'));
 const id=name.slice(0,-5);
 if(!/^[a-z0-9_-]+$/i.test(id)||config.name!==id||config.schema!==1)throw Error('Invalid asset config: '+name);
 if(!['Prop','Character'].includes(config.kind)||!['pickup-hold','pickup-water','pickup-throw','static'].includes(config.behavior))throw Error('Invalid preset: '+id);
 if(!Number.isFinite(config.size)||config.size<.05||config.size>2.5)throw Error('Invalid size: '+id);
 for(const key of ['grip','nozzle','rotationDegrees','sprayDirection'])if(!Array.isArray(config[key])||config[key].length!==3||!config[key].every(Number.isFinite))throw Error('Invalid '+key+': '+id);
 const glb=await readFile('assets/props/'+id+'.glb');
 if(glb.length<20||glb.length>25*1024*1024||glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(4)!==2||glb.readUInt32LE(8)!==glb.length)throw Error('Invalid GLB: '+id);
 const n=glb.readUInt32LE(12);if(n+20>glb.length||glb.readUInt32LE(16)!==0x4e4f534a)throw Error('Invalid JSON chunk: '+id);
 const model=JSON.parse(glb.subarray(20,20+n).toString('utf8'));
 if(!model.meshes?.length)throw Error('No mesh: '+id);
 if([...model.buffers||[],...model.images||[]].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('External asset dependency: '+id);
 const hash=createHash('sha256').update(glb).digest('hex');
 const file=id+'.'+hash.slice(0,12)+'.glb';
 await writeFile('asset-dist/props/'+file,glb);
 manifest.push({...config,model:'props/'+file,sha256:hash,bytes:glb.length});
}
for(const file of files.filter(x=>x.endsWith('.glb')))if(!files.includes(file.slice(0,-4)+'.json'))throw Error('Missing config: '+file);
await writeFile('asset-dist/manifest.json',JSON.stringify({schema:1,assets:manifest},null,2));
console.log('Asset Studio syntax valid; packaged '+manifest.length+' asset(s).');
