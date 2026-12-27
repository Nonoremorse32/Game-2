import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { polishChloeLook } from './chloe-look349.mjs';
import { repairChloeNeck } from './chloe-neck242.mjs';
import { finishHarley25 } from './harley-finish25.mjs';
import { fairHarleyPosterior } from './harley-fair152.mjs';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const digestName = (name, extension, bytes) =>
  `${name}.${digest(bytes).slice(0, 20)}.${extension}`;
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const [sourceModel, motion, characterSource, htmlSource, buildSource, islandOne, gotham] = await Promise.all([
  readFile('assets/character.glb'),
  readFile('motion.js'),
  readFile('characters.js', 'utf8'),
  readFile('index.html', 'utf8'),
  readFile('BUILD_VERSION', 'utf8'),
  readFile('island-one.js'),
  readFile('gotham.js'),
]);

function recolorSkin(j,bin) {
  const p=j.meshes.flatMap(m=>m.primitives).find(p=>j.materials[p.material]?.name==='Fitted body skin');
  if(!p)throw Error('Expected Harley body material');
  const a=j.accessors[p.attributes.COLOR_0],pos=j.accessors[p.attributes.POSITION];
  if(a.componentType!==5126||a.type!=='VEC4'||pos.componentType!==5126||pos.type!=='VEC3'||a.count!==pos.count)throw Error('Unexpected body color layout');
  const av=j.bufferViews[a.bufferView],pv=j.bufferViews[pos.bufferView];
  const ao=(av.byteOffset||0)+(a.byteOffset||0),po=(pv.byteOffset||0)+(pos.byteOffset||0),as=av.byteStride||16,ps=pv.byteStride||12;
  if(ao+(a.count-1)*as+16>bin.length||po+(pos.count-1)*ps+12>bin.length)throw Error('Invalid accessor bounds');
  const d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const min=[Infinity,Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=0;i<a.count;i++){
    const pp=po+i*ps,cp=ao+i*as;
    const x=d.getFloat32(pp,true),y=d.getFloat32(pp+4,true),z=d.getFloat32(pp+8,true);
    const r=d.getFloat32(cp,true),g=d.getFloat32(cp+4,true),b=d.getFloat32(cp+8,true);
    if(![x,y,z,r,g,b].every(Number.isFinite))throw Error('Nonfinite vertex data');
    const broad=.55*Math.sin(12*x+4*y)*Math.cos(7*z-4*y)+.30*Math.sin(17*y+5*z)+.15*Math.cos(23*x-11*z);
    const fine=Math.sin(95*x+48*y)*Math.sin(79*z-37*y)*.004;
    const warmth=.012*Math.exp(-(((y+.48)/.095)**2))+.009*broad;
    const light=.011*broad+fine;
    const rgb=[clamp(r-.018+warmth+light),clamp(g+.027-.3*warmth+light),clamp(b+.035-.2*warmth+light)];
    for(let k=0;k<4;k++){
      if(k<3)d.setFloat32(cp+4*k,rgb[k],true);
      const v=d.getFloat32(cp+4*k,true);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);
    }
  }
  a.min=min;a.max=max;
  j.materials[p.material].pbrMetallicRoughness.roughnessFactor=.73;
  j.extras={...j.extras,skinFinishRevision:1};
  return {ao,as,count:a.count,min,max};
}

function finishHarleySkinAsset(source){
  const jsonSize=source.readUInt32LE(12);
  if(source.readUInt32LE(0)!==0x46546c67||source.readUInt32LE(16)!==0x4e4f534a||source.readUInt32LE(24+jsonSize)!==0x004e4942)throw Error('Invalid Harley GLB');
  const j=JSON.parse(source.subarray(20,20+jsonSize).toString('utf8'));
  if(j.extras?.skinFinishRevision===1)return source;
  const bin=Buffer.from(source.subarray(28+jsonSize,28+jsonSize+source.readUInt32LE(20+jsonSize)));
  recolorSkin(j,bin);
  const raw=Buffer.from(JSON.stringify(j),'utf8'),size=(raw.length+3)&~3;
  const out=Buffer.alloc(28+size+bin.length);
  source.copy(out,0,0,12);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(size,12);out.writeUInt32LE(0x4e4f534a,16);
  out.fill(32,20,20+size);raw.copy(out,20);
  out.writeUInt32LE(bin.length,20+size);out.writeUInt32LE(0x004e4942,24+size);bin.copy(out,28+size);
  return out;
}

const model = finishHarley25(sourceModel);
const version = buildSource.trim();
if (!/^\.\d{2,}$/.test(version)) throw new Error('Invalid BUILD_VERSION');

function replaceMarker(source, marker, replacement) {
  if (source.split(marker).length !== 2) throw new Error(`Expected one build marker: ${marker}`);
  return source.replace(marker, () => replacement);
}

const modelPath = 'assets/' + digestName('character', 'glb', model);
let characters = replaceMarker(characterSource,
  "loadCharacters('assets/character.glb');", `loadCharacters('${modelPath}');`);
const ivy = await readFile('assets/ivy.glb').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const ivyPath = ivy ? 'assets/' + digestName('ivy','glb',ivy) : null;
if(ivyPath) characters = replaceMarker(characters,"'assets/ivy.glb'",`'${ivyPath}'`);
const oldHarleyV2 = await readFile('assets/harley-v2.glb');
const harleyV2 = fairHarleyPosterior(finishHarleySkinAsset(oldHarleyV2));
characters = replaceMarker(characters, 'const previousHarleyDefaults = new Set([', `const previousHarleyDefaults = new Set(['${digest(oldHarleyV2)}',`);
const harleyV2Path = 'assets/' + digestName('harley-v2', 'glb', harleyV2);
characters = replaceMarker(characters, "'assets/harley-v2.glb'", `'${harleyV2Path}'`);
const barbaraHead = await readFile('assets/barbara-head.glb');
const barbaraHeadPath = 'assets/' + digestName('barbara-head', 'glb', barbaraHead);
characters = replaceMarker(characters, "'assets/barbara-head.glb'", `'${barbaraHeadPath}'`);
const victoriaHead = await readFile('assets/victoria-head.glb').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const victoriaHeadPath = victoriaHead ? 'assets/' + digestName('victoria-head','glb',victoriaHead) : null;
if(victoriaHeadPath)characters=replaceMarker(characters,"'assets/victoria-head.glb'",`'${victoriaHeadPath}'`);
const chloeBlender = polishChloeLook(repairChloeNeck(await readFile('assets/chloe-blender.glb'),oldHarleyV2),
  await readFile('assets/chloe-expression-atlas.png'));
const chloeBlenderPath = 'assets/' + digestName('chloe-blender','glb',chloeBlender);
characters = replaceMarker(characters, "'assets/chloe-blender.glb'", "'"+chloeBlenderPath+"'");
const swimDraft = await readFile('assets/swim-draft.glb');
const swimDraftPath = 'assets/' + digestName('swim-draft','glb',swimDraft);
characters = replaceMarker(characters,"'assets/swim-draft.glb'", "'"+swimDraftPath+"'");
const wardrobeThumbs=await readFile('assets/wardrobe-thumbs.png');
const wardrobeThumbsPath='assets/'+digestName('wardrobe-thumbs','png',wardrobeThumbs);
const characterPath = digestName('characters', 'js', characters);
const motionPath = digestName('motion', 'js', motion);
const islandPath = digestName('island-one', 'js', islandOne);
let storageFurnitureSource=await readFile('home-furniture.js','utf8')+'\n'+await readFile('storage-furniture.js','utf8');
const storageSources=[...storageFurnitureSource.matchAll(/"(assets\/(?:storage-furniture\/storage-[1-3]|home-furniture\/home-[1-5])\.glb\.gz)"/g)].map(match=>match[1]);
if(storageSources.length!==8||new Set(storageSources).size!==8)throw Error('Expected eight furniture packs');
const storageFurniture=await Promise.all(storageSources.map(async source=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Invalid storage furniture GLB '+source);
  return {source,bytes,path:'assets/'+digestName(source.split('/').pop().split('.')[0]+'-furniture','glb',bytes),sha256:digest(bytes)};
}));
for(const model of storageFurniture)storageFurnitureSource=replaceMarker(storageFurnitureSource,model.source,model.path);
let electronicsSource=await readFile('electronics-catalog.js','utf8')+'\n'+await readFile('electronics.js','utf8');
const electricalSources=[...electronicsSource.matchAll(/"(assets\/electronics\/pack-[1-5]\.glb\.gz)"/g)].map(match=>match[1]);
if(electricalSources.length!==5||new Set(electricalSources).size!==5)throw Error('Expected five electronics packs');
const electronics=await Promise.all(electricalSources.map(async source=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Invalid electronics GLB '+source);
  const number=source.match(/pack-(\d)/)[1];
  return {source,bytes,path:'assets/'+digestName('electronics-'+number,'glb',bytes),sha256:digest(bytes)};
}));
for(const model of electronics)electronicsSource=replaceMarker(electronicsSource,model.source,model.path);
let arcadeCatalog=await readFile('arcade-decor-catalog.js','utf8');
const arcadeSources=[...arcadeCatalog.matchAll(/"(assets\/arcade-decor\/pack-[1-7]\.glb\.gz)"/g)].map(match=>match[1]);
if(arcadeSources.length!==7||new Set(arcadeSources).size!==7)throw Error('Expected seven cartridge and decor packs');
const arcadeDecor=await Promise.all(arcadeSources.map(async (source,index)=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Invalid cartridge and decor GLB '+source);
  return {source,bytes,path:'assets/'+digestName('arcade-decor-'+(index+1),'glb',bytes),sha256:digest(bytes)};
}));
for(const model of arcadeDecor)arcadeCatalog=replaceMarker(arcadeCatalog,model.source,model.path);
let relicCatalog=await readFile('gotham-relics.js','utf8');
const relicSources=[...relicCatalog.matchAll(/"(assets\/gotham-relics\/(?:relics-[1-6]|motorcar)\.glb\.gz)"/g)].map(match=>match[1]);
if(relicSources.length!==7||new Set(relicSources).size!==7)throw Error('Expected six Gotham relic packs and a motorcar');
const gothamRelics=await Promise.all(relicSources.map(async source=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Invalid Gotham sculpt '+source);
  const name=source.split('/').pop().split('.')[0];
  return {source,name,bytes,path:'assets/'+digestName('gotham-'+name,'glb',bytes),sha256:digest(bytes)};
}));
for(const model of gothamRelics)relicCatalog=replaceMarker(relicCatalog,model.source,model.path);
const lockerLoot = relicCatalog+'\n'+await readFile('cutie-cards.js','utf8')+'\n'+arcadeCatalog+'\n'+await readFile('wall-portraits.js','utf8')+'\n'+await readFile('arcade.js','utf8')+'\n'+electronicsSource+'\n'+storageFurnitureSource+'\n'+await readFile('locker-loot.js','utf8');
const lockerLootPath = digestName('locker-loot', 'js', lockerLoot);
let lootShowcase = await readFile('loot-showcase.js','utf8');
const showcaseSources = [...lootShowcase.matchAll(/'((?:assets\/loot-showcase\/)[a-z-]+\.glb)'/g)].map(match => match[1]);
if (showcaseSources.length!==9 || new Set(showcaseSources).size!==9) throw new Error('Expected nine distinct gallery models');
const showcaseModels = await Promise.all(showcaseSources.map(async source=>{
  const bytes=await readFile(source);
  if(bytes.readUInt32LE(0)!==0x46546c67)throw new Error('Invalid gallery model: '+source);
  const name=source.split('/').at(-1).slice(0,-4);
  return {name,source,bytes,path:'assets/'+digestName(name,'glb',bytes),sha256:digest(bytes)};
}));
for(const model of showcaseModels)lootShowcase=replaceMarker(lootShowcase,model.source,model.path);
const showcasePath=digestName('loot-showcase','js',lootShowcase);
let interactiveCatalog=await readFile('interactive-loot-catalog.js','utf8');
const compactControls=replaceMarker(await readFile('compact-controls.js','utf8'),'assets/wardrobe-thumbs.png',wardrobeThumbsPath);
const compactPath=digestName('compact-controls','js',compactControls);
const interactiveSource=await readFile('interactive-loot.js');
const interactivePath=digestName('interactive-loot','js',interactiveSource);
const interactivePaths=[...interactiveCatalog.matchAll(/"(assets\/interactive-loot\/set-[1-5]\.glb\.gz)"/g)].map(match=>match[1]);
if(interactivePaths.length!==5 || new Set(interactivePaths).size!==5)throw new Error('Expected five interactive gallery packs');
const interactiveModels=await Promise.all(interactivePaths.map(async (source,index)=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw new Error('Invalid interactive gallery GLB '+source);
  return {source,bytes,path:'assets/'+digestName('collectibles-'+(index+1),'glb',bytes),sha256:digest(bytes)};
}));
for(const model of interactiveModels)interactiveCatalog=replaceMarker(interactiveCatalog,model.source,model.path);
const interactiveCatalogPath=digestName('interactive-loot-catalog','js',interactiveCatalog);
let playroomCatalog=await readFile('playroom-catalog.js','utf8');
const playroomLogic=await readFile('playroom-toys.js');
const playroomLogicPath=digestName('playroom-toys','js',playroomLogic);
const playroomSources=[...playroomCatalog.matchAll(/"(assets\/playroom\/set-[1-4]\.glb\.gz)"/g)].map(match=>match[1]);
if(playroomSources.length!==4||new Set(playroomSources).size!==4)throw Error('Expected four playroom toy packs');
const playroomModels=await Promise.all(playroomSources.map(async (source,index)=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw Error('Invalid playroom GLB '+source);
  return {source,bytes,path:'assets/'+digestName('playroom-'+(index+1),'glb',bytes),sha256:digest(bytes)};
}));
for(const model of playroomModels)playroomCatalog=replaceMarker(playroomCatalog,model.source,model.path);
const playroomCatalogPath=digestName('playroom-catalog','js',playroomCatalog);
let wardrobeCatalog=await readFile('wardrobe-catalog.js','utf8');
let wardrobeLogic=await readFile('gotham-wardrobe.js','utf8');
const tailoringPacks=await Promise.all(['signature','dresses','swim'].map(async group=>{
  const source='assets/wardrobe/fit-'+group+'.json.gz';
  const bytes=gunzipSync(await readFile(source));
  const recipe=JSON.parse(bytes);
  if(!recipe.joints?.length||!Object.keys(recipe.fits??{}).length)throw Error('Empty tailored wardrobe pack '+group);
  return {source,bytes,path:'assets/'+digestName('wardrobe-fit-'+group,'json',bytes),sha256:digest(bytes)};
}));
for(const pack of tailoringPacks)wardrobeLogic=replaceMarker(wardrobeLogic,pack.source,pack.path);
const wardrobePath=digestName('gotham-wardrobe','js',wardrobeLogic);
const wardrobeSources=[...wardrobeCatalog.matchAll(/"(assets\/wardrobe\/rack-[1-6]\.glb\.gz)"/g)].map(match=>match[1]);
if(wardrobeSources.length!==6||new Set(wardrobeSources).size!==6)throw Error('Expected six Gotham wardrobe racks');
const wardrobeModels=await Promise.all(wardrobeSources.map(async (source,index)=>{
  const bytes=gunzipSync(await readFile(source));
  if(bytes.readUInt32LE(0)!==0x46546c67)throw new Error('Invalid wardrobe GLB '+source);
  return {source,bytes,path:'assets/'+digestName('wardrobe-'+(index+1),'glb',bytes),sha256:digest(bytes)};
}));
for(const model of wardrobeModels)wardrobeCatalog=replaceMarker(wardrobeCatalog,model.source,model.path);
const wardrobeCatalogPath=digestName('wardrobe-catalog','js',wardrobeCatalog);
// Preserve the original sculpture proportions. Only the temporary window and door
// openings are cut from the original panel; distant versions share reduced geometry.
const wallModels={};
function packWall(id,verts,faces,size,normals=null){
  const p=Buffer.alloc(verts.length*4),ix=Buffer.alloc(faces.length*2);
  verts.forEach((x,i)=>p.writeFloatLE(x,i*4));faces.forEach((x,i)=>ix.writeUInt16LE(x,i*2));
  wallModels[id]={p:p.toString('base64'),ix:ix.toString('base64'),size};
  if(normals){const n=Buffer.alloc(normals.length*4);normals.forEach((x,i)=>n.writeFloatLE(x,i*4));wallModels[id].normals=n.toString('base64');}
}
function wallNormals(p,f){
  const n=new Float64Array(p.length);
  for(let i=0;i<f.length;i+=3){const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    const nx=z*v-y*w,ny=x*w-z*u,nz=y*u-x*v;
    for(const k of [a,b,c]){n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz;}
  }
  for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let k=0;k<3;k++)n[i+k]/=l;}
  return n;
}
// Orthographic image of the actual carved panel for the far skyline facade.
function projectWall(p,f){
  const n=192,z=new Float32Array(n*n).fill(-Infinity),shade=new Uint8Array(n*n),normal=wallNormals(p,f);
  for(let k=0;k<f.length;k+=3){
    const ids=f.slice(k,k+3),a=ids.map(i=>[(p[i*3]+.5)*(n-1),(.5-p[i*3+1])*(n-1),p[i*3+2]]);
    const [A,B,C]=a,den=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
    if(Math.abs(den)<1e-8)continue;
    for(let y=Math.max(0,Math.ceil(Math.min(A[1],B[1],C[1])));y<=Math.min(n-1,Math.floor(Math.max(A[1],B[1],C[1])));y++)
    for(let x=Math.max(0,Math.ceil(Math.min(A[0],B[0],C[0])));x<=Math.min(n-1,Math.floor(Math.max(A[0],B[0],C[0])));x++){
      const u=((B[1]-C[1])*(x-C[0])+(C[0]-B[0])*(y-C[1]))/den,v=((C[1]-A[1])*(x-C[0])+(A[0]-C[0])*(y-C[1]))/den,w=1-u-v;
      if(Math.min(u,v,w)<-1e-6)continue;const depth=u*A[2]+v*B[2]+w*C[2],i=y*n+x;
      if(depth<=z[i])continue;z[i]=depth;
      const nx=normal[ids[0]*3]*u+normal[ids[1]*3]*v+normal[ids[2]*3]*w,ny=normal[ids[0]*3+1]*u+normal[ids[1]*3+1]*v+normal[ids[2]*3+1]*w;
      shade[i]=Math.round(Math.min(255,Math.max(55,170+ny*27-nx*18+depth*38)));
    }
  }
  return {n,shade,z};
}
// Keep the source stone triangles. Trim the hidden end caps and anchor the
// outer faces to a common mortar plane so the fitted modules can touch.
function clipMasonryFace(face,distance){
  const out=[];
  for(let i=0;i<face.length;i++){
    const a=face[i],b=face[(i+1)%face.length],da=distance(a),db=distance(b);
    if(da>=0)out.push(a);
    if((da>0&&db<0)||(da<0&&db>0)){
      const t=da/(da-db);
      out.push(a.map((v,k)=>v+(b[k]-v)*t));
    }
  }
  return out;
}
function fitMasonry(id,points,indices,size,corner){
  const positions=[],faces=[],vertices=new Map();
  const limits=[v=>v[0]+.47,v=>.47-v[0],v=>v[1]+.481,v=>.481-v[1]];
  const centerDepth=(p,f)=>{
    const {n,z}=projectWall(p,f),sample=[];
    for(let y=15;y<n-15;y++)for(let x=15;x<n-15;x++){
      const value=z[y*n+x];
      if(Number.isFinite(value))sample.push(value);
    }
    sample.sort((a,b)=>a-b);
    return sample[Math.floor(sample.length*.49)];
  };
  const zPlane=centerDepth(points,indices);
  const xPlane=corner?centerDepth(points.flatMap((v,i)=>i%3===0?[-points[i+2],points[i+1],v]:[]),indices):0;
  const cut=corner?[
    [...limits.slice(2),v=>v[0]+.47,v=>v[2]+.47,v=>v[2]-zPlane+.16,v=>v[2]-zPlane-v[0]+xPlane],
    [...limits.slice(2),v=>v[0]+.47,v=>v[2]+.47,v=>v[0]-xPlane+.16,v=>v[0]-xPlane-v[2]+zPlane]
  ]:[[...limits,v=>v[2]-zPlane+.17]];
  const ramp=value=>Math.min(1,Math.max(0,value));
  const surface=(value,plane,edge)=>{
    const inner=plane-.115;
    if(value<=inner)return -.5+(value+.47)*(.999-.115*.44)/(inner+.47);
    return .5+(value-plane)*.44*edge;
  };
  const put=([x,y,z])=>{
    const edgeY=ramp((.481-Math.abs(y))/.013);
    const fixed=corner
      ?[surface(x,xPlane,edgeY*ramp((z+.47)/.034)),y/.962,surface(z,zPlane,edgeY*ramp((x+.47)/.034))]
      :[x/.94,y/.962,(z-zPlane)*ramp((.47-Math.abs(x))/.018)*edgeY];
    const key=fixed.map(v=>Math.round(v*1e6)).join(',');
    if(!vertices.has(key)){vertices.set(key,positions.length/3);positions.push(...fixed);}
    return vertices.get(key);
  };
  for(let i=0;i<indices.length;i+=3){
    const original=indices.slice(i,i+3).map(k=>points.slice(k*3,k*3+3));
    const [a,b,c]=original;
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
    const normal=[y*u-x*v,z*v-y*w];
    for(const [side,planes] of cut.entries()){
      if(normal[side]<=0)continue;
      let face=original;
      for(const plane of planes){
        face=clipMasonryFace(face,plane);
        if(face.length<3)break;
      }
      if(face.length<3)continue;
      const v=face.map(put);
      for(let k=1;k+1<v.length;k++){
        if(new Set([v[0],v[k],v[k+1]]).size===3)faces.push(v[0],v[k],v[k+1]);
      }
    }
  }
  packWall(id,positions,faces,size,wallNormals(positions,faces));
}
function encodeProjection(projection,strength=1){
  const {n,shade}=projection;
  const pixels=Uint8Array.from(shade,s=>s?Math.round(170+(s-170)*strength):170);
  return {n,pixels:Buffer.from(pixels).toString('base64')};
}

async function readWallSculpt(path){
  const bytes=await readFile(path);
  const jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+jsonLength).toString('utf8'));
  const bin=28+jsonLength,prim=doc.meshes[0].primitives[0],pa=doc.accessors[prim.attributes.POSITION],ia=doc.accessors[prim.indices];
  const pv=doc.bufferViews[pa.bufferView],iv=doc.bufferViews[ia.bufferView],verts=[],faces=[];
  const size=pa.max.map((x,k)=>x-pa.min[k]);
  for(let i=0;i<pa.count;i++)for(let k=0;k<3;k++){
    const x=bytes.readFloatLE(bin+(pv.byteOffset||0)+(pa.byteOffset||0)+i*(pv.byteStride||12)+k*4);
    verts.push((x-(pa.max[k]+pa.min[k])/2)/size[k]*(k===2?-1:1));
  }
  for(let i=0;i<ia.count;i++){const offset=bin+(iv.byteOffset||0)+(ia.byteOffset||0)+i*(ia.componentType===5125?4:2);faces.push(ia.componentType===5125?bytes.readUInt32LE(offset):bytes.readUInt16LE(offset));}
  return {verts,faces,size,center:pa.max.map((x,k)=>(x+pa.min[k])/2)};
}

wallModels.bakes={};
for(const id of [44,46,47,48,49]){
  const {verts,faces,size,center}=await readWallSculpt('hy3d-model ('+id+').glb');
  // Custom structures still use the original compact mesh instances.
  if(id===44||id===46){
    const compact=await readFile('assets/gotham-wall-'+id+'.bin');
    const vertexCount=compact.readUInt32LE(0),indexCount=compact.readUInt32LE(4);
    const indexStart=8+vertexCount*12;
    if(compact.length!==indexStart+indexCount*2||indexCount%3)throw Error('Invalid Gotham wall mesh '+id);
    const positions=Array.from({length:vertexCount*3},(_,i)=>{
      const axis=i%3;
      return (compact.readFloatLE(8+i*4)-center[axis])/size[axis]*(axis===2?-1:1);
    });
    const indices=Array.from({length:indexCount},(_,i)=>compact.readUInt16LE(indexStart+i*2));
    packWall(id+'m',positions,indices,size,wallNormals(positions,indices));
  }
  if(id===46)wallModels.legacyPanelSize=size;
  if(id===47)wallModels.legacyCornerSize=size;
  if(id===48)wallModels.bakes.brickCorner=encodeProjection(projectWall(verts,faces),.72);
  if(id===49)wallModels.bakes.brick=encodeProjection(projectWall(verts,faces),.78);
}
for(const [path,parts] of [
  ['fitted-input.bin',[[50,'slateCorner',true],[51,'slateWall',false],[52,'basaltCorner',true],[53,'basaltWall',false]]],
  ['brick-input.bin',[[48,'brickQuoin',true],[49,'brickBlock',false]]]
]){
  const input=await readFile('assets/gotham-masonry/'+path);
  if(input.toString('ascii',0,4)!=='GMS1')throw Error('Invalid Gotham masonry kit '+path);
  let offset=4;
  for(const [id,name,corner] of parts){
    const count=input.readUInt32LE(offset+4),length=input.readUInt32LE(offset+8);
    if(input.readUInt32LE(offset)!==id||length%3)throw Error('Invalid masonry part '+id);
    offset+=12;
    const raw=Array.from({length:count*3},(_,i)=>input.readFloatLE(offset+i*4));
    offset+=count*12;
    const faces=Array.from({length},(_,i)=>input.readUInt16LE(offset+i*2));
    offset+=length*2;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    raw.forEach((v,i)=>{const k=i%3;min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);});
    const size=max.map((v,k)=>v-min[k]);
    const points=raw.map((v,i)=>{const k=i%3;return (v-(min[k]+max[k])/2)/size[k]*(k===2?-1:1);});
    fitMasonry(name,points,faces,size,corner);
    if(id>=50){
      wallModels.bakes[name]=encodeProjection(projectWall(points,faces),.52);
      if(corner){
        const side=points.flatMap((v,i)=>i%3===0?[-points[i+2],points[i+1],v]:[]);
        wallModels.bakes[name+'Side']=encodeProjection(projectWall(side,faces),.52);
      }
    }
  }
  if(offset!==input.length)throw Error('Trailing bytes in Gotham masonry kit '+path);
}
// The opening pack contains the original front relief, with the rear trimmed
// to the mounting plane. Styles and assignments are chosen by the city.
const openings=await readFile('assets/gotham-openings/storefronts.bin');
if(openings.toString('ascii',0,4)!=='GOP1')throw Error('Invalid Gotham opening kit');
let openingOffset=4;
for(const [id,name] of [[56,'retailDoor'],[57,'retailWindow'],[59,'homeWindow'],
  [60,'retailBay'],[62,'retailWindowAlt'],[63,'homeDoor']]){
  const number=openings.readUInt32LE(openingOffset);
  const vertexCount=openings.readUInt32LE(openingOffset+4);
  const indexCount=openings.readUInt32LE(openingOffset+8);
  const size=[12,16,20].map(i=>openings.readFloatLE(openingOffset+i));
  openingOffset+=24;
  if(number!==id||indexCount%3||!vertexCount||size.some(v=>!Number.isFinite(v)||v<=0)||
     openingOffset+vertexCount*12+indexCount*2>openings.length)throw Error('Invalid opening '+name);
  const points=Array.from({length:vertexCount*3},(_,i)=>openings.readFloatLE(openingOffset+i*4));
  openingOffset+=vertexCount*12;
  const faces=Array.from({length:indexCount},(_,i)=>openings.readUInt16LE(openingOffset+i*2));
  openingOffset+=indexCount*2;
  if(faces.some(i=>i>=vertexCount))throw Error('Invalid opening index '+name);
  const normals=wallNormals(points,faces);
  packWall(name,points,faces,size,normals);
}
if(openingOffset!==openings.length)throw Error('Unexpected bytes in Gotham opening kit');
const wallKit='window.GothamWallKit='+JSON.stringify(wallModels)+';';
const wallComparison={backing:{depth:.23,offset:.125}};
function cutWallBack(verts,faces,size,normals){
  const fitted=Buffer.from(wallComparison.fitted5k.p,'base64');
  const {depth,offset}=wallComparison.backing;
  const sectionHeight=1.22;
  let front=-Infinity,rear=-(offset+depth/2)/sectionHeight;
  for(let i=8;i<fitted.length;i+=12){
    const z=fitted.readFloatLE(i);
    front=Math.max(front,z);
    rear=Math.min(rear,z);
  }
  // Depth on the fitted wall is measured in section heights. Convert to the
  // original mesh's depth units and cut from its existing front-most point.
  const cut=.5-(front-rear)*size[1]/size[2];
  const positions=[],indices=[],lighting=[],vertices=new Map();
  const append=point=>{
    const key=point.slice(0,3).map(x=>Math.round(x*1e8)).join(',');
    if(!vertices.has(key)){
      vertices.set(key,positions.length/3);
      positions.push(...point.slice(0,3));
      const n=point.slice(3);
      const length=Math.hypot(...n)||1;
      lighting.push(...n.map(x=>x/length));
    }
    return vertices.get(key);
  };
  for(let i=0;i<faces.length;i+=3){
    const triangle=faces.slice(i,i+3).map(vertex=>{
      const start=3*vertex;
      return [...verts.slice(start,start+3),...normals.slice(start,start+3)];
    });
    const clipped=clipMasonryFace(triangle,point=>point[2]-cut);
    const corners=clipped.map(append);
    for(let j=1;j+1<corners.length;j++){
      if(new Set([corners[0],corners[j],corners[j+1]]).size===3)indices.push(corners[0],corners[j],corners[j+1]);
    }
  }
  if(!indices.length||indices.length>=faces.length)throw Error('Unexpected straight-cut test wall');
  packWall('comparison',positions,indices,size,lighting);
  wallComparison.straightCut=wallModels.comparison;
}
for(const count of [5000,40000]){
  const {verts,faces,size,center}=await readWallSculpt('assets/test-walls/source-'+count/1000+'k.glb');
  if(faces.length!==count*3)throw Error('Unexpected test wall triangle count for '+count);
  const normals=wallNormals(verts,faces);
  packWall('comparison',verts,faces,size,normals);
  wallComparison[count]=wallModels.comparison;
  if(count===5000){
    // This export already meets the donor budget. Only apply the Island 1 fit.
    fitMasonry('comparison',verts,faces,size,false);
    wallComparison.fitted5k=wallModels.comparison;
    cutWallBack(verts,faces,size,normals);
  }else{
    // Use the same close-up front-face fit as Island 1, with a simplified 5k donor.
    const donor=await readFile('assets/test-walls/fitted-input.bin');
    const pointCount=donor.readUInt32LE(0)*3,indexCount=donor.readUInt32LE(4);
    const indexStart=8+pointCount*4;
    if(donor.length!==indexStart+indexCount*2||indexCount!==15000)throw Error('Invalid fitted test wall donor');
    const points=Array.from({length:pointCount},(_,i)=>{
      const axis=i%3;
      return (donor.readFloatLE(8+i*4)-center[axis])/size[axis]*(axis===2?-1:1);
    });
    const faces=Array.from({length:indexCount},(_,i)=>donor.readUInt16LE(indexStart+i*2));
    fitMasonry('comparison',points,faces,size,false);
    wallComparison.fitted=wallModels.comparison;
  }
}
// These two mesh copies were simplified from the same open-backed straight cut.
for(const count of [1623,1000]){
  const mesh=await readFile('assets/test-walls/sliced-'+count+'.bin');
  const vertexCount=mesh.readUInt32LE(0),indexCount=mesh.readUInt32LE(4);
  const indexStart=8+vertexCount*12;
  if(indexCount!==count*3||mesh.length!==indexStart+indexCount*2)throw Error('Invalid reduced slice '+count);
  const points=Array.from({length:vertexCount*3},(_,i)=>mesh.readFloatLE(8+i*4));
  const faces=Array.from({length:indexCount},(_,i)=>mesh.readUInt16LE(indexStart+i*2));
  if(faces.some(i=>i>=vertexCount))throw Error('Out-of-range index in reduced slice '+count);
  packWall('comparison',points,faces,wallComparison.straightCut.size,wallNormals(points,faces));
  wallComparison['slice'+count]=wallModels.comparison;
}
delete wallModels.comparison;
const comparisonData=JSON.stringify(wallComparison);
const comparisonDataPath='assets/'+digestName('wall-comparison','json',comparisonData);
const comparisonScript=replaceMarker(await readFile('wall-comparison.js','utf8'),
  "'assets/wall-comparison.json'", "'"+comparisonDataPath+"'");
const comparisonPath=digestName('wall-comparison','js',comparisonScript);
const gothamBundled = wallKit+'\n'+gotham;
const gothamPath = digestName('gotham', 'js', gothamBundled);
let html = replaceMarker(htmlSource, 'src="characters.js"', `src="${characterPath}"`);
html = replaceMarker(html, 'src="gotham.js"', `src="${gothamPath}"`);
html = replaceMarker(html, 'src="locker-loot.js"', `src="${lockerLootPath}"`);
html = replaceMarker(html, 'src="loot-showcase.js"', `src="${showcasePath}"`);
html = replaceMarker(html, 'src="interactive-loot.js"', `src="${interactivePath}"`);
html = replaceMarker(html, 'src="gotham-wardrobe.js"', `src="${wardrobePath}"`);
html = replaceMarker(html, 'src="wardrobe-catalog.js"', `src="${wardrobeCatalogPath}"`);
html = replaceMarker(html, 'src="playroom-catalog.js"', `src="${playroomCatalogPath}"`);
html = replaceMarker(html, 'src="playroom-toys.js"', `src="${playroomLogicPath}"`);
html = replaceMarker(html, 'src="interactive-loot-catalog.js"', `src="${interactiveCatalogPath}"`);
html = replaceMarker(html, 'src="island-one.js"', `src="${islandPath}"`);
html = replaceMarker(html, 'src="compact-controls.js"', `src="${compactPath}"`);
html = replaceMarker(html, 'src="motion.js"', `src="${motionPath}"`);
html = replaceMarker(html, 'src="wall-comparison.js"', `src="${comparisonPath}"`);
html = replaceMarker(html, '<button id="release" type="button" aria-label="Game version; tap for controls" aria-expanded="false" aria-controls="hud"></button>',
  `<button id="release" type="button" aria-label="Game version; tap for controls" aria-expanded="false" aria-controls="hud" data-commit="${commit}" data-model="${digest(model)}" data-barbara="${digest(barbaraHead)}">${version}</button>`);

const release = { version, commit, harleyPlayerDuplicate:true, wardrobeThumbsPath, wardrobeThumbsSha256:digest(wardrobeThumbs), gothamRelics:gothamRelics.map(({name,path,sha256})=>({name,path,sha256})), arcadeDecor:arcadeDecor.map(({path,sha256})=>({path,sha256})), electronics:electronics.map(({path,sha256})=>({path,sha256})), storageFurniture:storageFurniture.map(({path,sha256})=>({path,sha256})), tailoring:tailoringPacks.map(({path,sha256})=>({path,sha256})), wardrobe:wardrobeModels.map(({path,sha256})=>({path,sha256})), playroom:playroomModels.map(({path,sha256})=>({path,sha256})), interactiveLoot:interactiveModels.map(({path,sha256})=>({path,sha256})), lootShowcase:showcaseModels.map(({name,path,sha256})=>({name,path,sha256})), chloeBlenderPath, chloeBlenderSha256: digest(chloeBlender), barbaraHeadPath, barbaraHeadSha256: digest(barbaraHead), modelPath, modelSha256: digest(model), harleyV2Path, harleyV2Sha256: digest(harleyV2), ...(ivyPath ? {ivyPath,ivySha256:digest(ivy)} : {}), ...(victoriaHeadPath ? {victoriaHeadPath,victoriaHeadSha256:digest(victoriaHead)} : {}) };
await rm('dist', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
const gameMusic=await readFile('assets/gothic-city-loop.mp3');
const gameMusicPath='assets/'+digestName('gothic-city-loop','mp3',gameMusic);
html=replaceMarker(html,'assets/gothic-city-loop.mp3',gameMusicPath);
const gameFoley=await readFile('assets/gothic-city-foley.mp3');
const gameFoleyPath='assets/'+digestName('gothic-city-foley','mp3',gameFoley);
html=replaceMarker(html,'assets/gothic-city-foley.mp3',gameFoleyPath);
await Promise.all([
  writeFile('dist/index.html', html),
  writeFile('dist/'+gameFoleyPath,gameFoley),
  writeFile('dist/'+gameMusicPath,gameMusic),
  writeFile('dist/'+comparisonDataPath,comparisonData),
  writeFile('dist/'+comparisonPath,comparisonScript),
  readFile('assets/waterfront-sculpts-v1.bin.gz').then(bytes=>writeFile('dist/assets/waterfront-sculpts-v1.bin.gz',bytes)),
  readFile('hy3d-model (34).glb').then(bytes=>writeFile('dist/assets/tree-sculpt-trial.glb',bytes)),
  readFile('assets/tv-test-wpt-5.mp4').then(bytes=>writeFile('dist/assets/tv-test-wpt-5.mp4',bytes)),
  readFile('assets/tv-test-wpt-1.mp4').then(bytes=>writeFile('dist/assets/tv-test-wpt-1.mp4',bytes)),
  readFile('assets/tv-test-license.txt').then(bytes=>writeFile('dist/tv-test-license.txt',bytes)),
  readFile('belly-590.js').then(bytes=>writeFile('dist/belly-590.js',bytes)),
  readFile('cliff-library.js').then(bytes=>writeFile('dist/cliff-library.js',bytes)),
  Promise.all([1,2,3].map(n=>readFile('assets/cliff-archive-'+n+'.gz.part'))).then(parts=>{const bytes=gunzipSync(Buffer.concat(parts));if(bytes.length!==4325484||digest(bytes)!=='17c377f157e19f04ed8b4f129ae0d90d11120a652a6b9f31cc97033f1329ed77')throw Error('Cliff archive integrity check failed');return writeFile('dist/assets/cliff-library.cliffpack',bytes);}),
  readFile('asset-studio.html').then(bytes => writeFile('dist/asset-studio.html', bytes)),
  readFile('chloe-lab.html').then(bytes => writeFile('dist/chloe-lab.html', bytes)),
  readFile('chloe-lab-model.js').then(bytes => writeFile('dist/chloe-lab-model.js', bytes)),
  writeFile('dist/' + characterPath, characters),
  writeFile('dist/' + motionPath, motion),
  writeFile('dist/' + compactPath, compactControls),
  writeFile('dist/' + islandPath, islandOne),
  writeFile('dist/' + lockerLootPath, lockerLoot),
  ...[...storageFurniture,...electronics,...arcadeDecor,...gothamRelics].map(model=>writeFile('dist/'+model.path,model.bytes)),
  writeFile('dist/' + showcasePath,lootShowcase),
  writeFile('dist/' + interactivePath,interactiveSource),
  writeFile('dist/' + wardrobePath,wardrobeLogic),
  ...tailoringPacks.map(pack=>writeFile('dist/'+pack.path,pack.bytes)),
  writeFile('dist/' + wardrobeCatalogPath,wardrobeCatalog),
  ...wardrobeModels.map(model=>writeFile('dist/'+model.path,model.bytes)),
  writeFile('dist/' + playroomCatalogPath,playroomCatalog),
  writeFile('dist/' + playroomLogicPath,playroomLogic),
  ...playroomModels.map(model=>writeFile('dist/'+model.path,model.bytes)),
  writeFile('dist/' + interactiveCatalogPath,interactiveCatalog),
  ...interactiveModels.map(model=>writeFile('dist/'+model.path,model.bytes)),
  ...showcaseModels.map(model=>writeFile('dist/'+model.path,model.bytes)),
  writeFile('dist/' + gothamPath, gothamBundled),
  writeFile('dist/' + modelPath, model),
  writeFile('dist/' + harleyV2Path, harleyV2),
  writeFile('dist/' + wardrobeThumbsPath, wardrobeThumbs),
  writeFile('dist/' + barbaraHeadPath, barbaraHead),
  writeFile('dist/' + chloeBlenderPath, chloeBlender),
  writeFile('dist/' + swimDraftPath, swimDraft),
  ...(ivyPath ? [writeFile('dist/' + ivyPath, ivy)] : []),
  ...(victoriaHeadPath ? [writeFile('dist/' + victoriaHeadPath, victoriaHead)] : []),
  writeFile('dist/release.json', JSON.stringify(release, null, 2) + '\n'),
  writeFile('dist/_headers', '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n'),
]);
console.log(JSON.stringify(release));
