// Test Island cliff archive. Exact originals, no decimation; independent of gameplay.
(function(){
 const url=new URL(location.href);
 if(url.searchParams.get('island')!=='test'||url.searchParams.get('cliffs')!=='1')return;
 const ids=[27,28,29,30,31,33];
 const hashes=['eabb3df969c1892290bd7244c5c05f9a145ff3924baa9b619b7794952489c095','c2af200745c6d4d56b0035a45863d74c44108228e942ba4245a7c1dea2c1250b','94d4bb9ceefa9b38f30f88efccc435bc49e65f7d235945be64e4b889536f9528','e01e6854bcad0bfef0ea8ee6007a9fbb0dc8e1e1985252baf83a434be1750f88','3959fed94882c701ab07e697efc5b1b6d967c4746da7816fa37ffd6c0c508716','2da58d76ae575164ff29da078657ce802b15915168d795f97ef74e85219b2c39'];
 const gallery=new B.TransformNode('Test Island · Cliff sculpt library',s);
 for(const node of testIslandRoot.getChildren())node.setEnabled(false);
 gallery.parent=testIslandRoot;
 const floor=B.MeshBuilder.CreateGround('Cliff archive floor',{width:32,height:32},s);floor.parent=gallery;floor.material=mat('Gallery stone floor','#59605c');
 const platformMat=mat('Cliff specimen platform','#343d40');
 const material=mat('Cliff archive neutral stone','#8c8982');material.specularColor.set(.035,.035,.035);
 const slots=ids.map((id,i)=>{
  const x=(i%3-1)*9,z=i<3?5:-4;
  const base=B.MeshBuilder.CreateBox('Cliff '+id+' display base',{width:6.8,depth:6.8,height:.16},s);base.parent=gallery;base.position.set(x,.08,z);base.material=platformMat;
  const label=citySignFace(B,s,'CLIFF '+id,2.6,.46,'#e4e8d8','wayfinding');
  label.parent=gallery;label.position.set(x,.8,z-3.25);label.billboardMode=B.Mesh.BILLBOARDMODE_Y;
  return {id,x,z,root:null};
 });
 if(firstPerson)setCameraMode(false);
 player.position.set(0,0,-11.6);player.rotation.y=0;cam.alpha=-Math.PI/2;cam.beta=1.15;cam.radius=9;cam.target.copyFrom(player.position.add(new B.Vector3(0,1.5,0)));
 const panel=document.createElement('div');panel.id='cliff-library-panel';panel.style.cssText='position:fixed;top:90px;left:12px;z-index:12;max-width:calc(100vw - 24px);background:#14251dee;color:white;border:1px solid #91a19a;border-radius:9px;padding:9px;font:13px system-ui;touch-action:auto';
 const status=document.createElement('div');status.textContent='Cliff sculpt library · checking stored originals';panel.append(status);
 const importButton=document.createElement('button');importButton.textContent='Import six original cliffs';panel.append(importButton);
 const file=document.createElement('input');file.type='file';file.accept='.cliffpack,application/octet-stream,.glb';file.multiple=true;file.style.display='none';panel.append(file);importButton.onclick=()=>file.click();
 const exit=document.createElement('button');exit.textContent='Return to Test Island';exit.style.marginLeft='6px';exit.onclick=()=>{const u=new URL(location.href);u.searchParams.delete('cliffs');location.href=u.href;};panel.append(exit);
 document.body.append(panel);
 function database(){return new Promise((resolve,reject)=>{const r=indexedDB.open('Game2CliffLibrary',1);r.onupgradeneeded=()=>r.result.createObjectStore('packs');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async function stored(write){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('packs',write?'readwrite':'readonly'),st=tx.objectStore('packs'),r=write?st.put(write,'originals'):st.get('originals');tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
 async function validate(buf){
  const data=new DataView(buf),bytes=new Uint8Array(buf);if(bytes.length<12||new TextDecoder().decode(bytes.slice(0,8))!=='CLIFFS01'||data.getUint32(8,true)!==6)throw Error('Not the six-cliff archive');
  const models=new Map();let at=12;
  for(let i=0;i<6;i++){if(at+8>bytes.length)throw Error('Truncated archive');const id=data.getUint32(at,true),len=data.getUint32(at+4,true);at+=8;if(!ids.includes(id)||models.has(id)||len<20||at+len>bytes.length)throw Error('Invalid specimen');const glb=buf.slice(at,at+len),v=new DataView(glb);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(8,true)!==len)throw Error('Invalid GLB');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',glb)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==hashes[ids.indexOf(id)])throw Error('Original checksum mismatch: '+id);models.set(id,glb);at+=len;}
  if(at!==bytes.length)throw Error('Unexpected archive bytes');return models;
 }
 let busy=false;
 async function populate(buf,save){
  const models=await validate(buf);
  for(const slot of slots){
   if(slot.root)continue;
   const blobUrl=URL.createObjectURL(new Blob([models.get(slot.id)],{type:'model/gltf-binary'}));
   let result;
   try{result=await B.SceneLoader.ImportMeshAsync(null,'',blobUrl,s,undefined,'.glb');}finally{URL.revokeObjectURL(blobUrl);}
   const holder=new B.TransformNode('Original cliff '+slot.id,s);holder.parent=gallery;
   const nodes=[...new Set([...result.meshes,...(result.transformNodes||[])])];for(const node of nodes)if(!node.parent)node.parent=holder;
   const meshes=result.meshes.filter(m=>m.getTotalVertices()>0);let lo=new B.Vector3(Infinity,Infinity,Infinity),hi=new B.Vector3(-Infinity,-Infinity,-Infinity);
   for(const m of meshes){m.computeWorldMatrix(true);const bb=m.getBoundingInfo().boundingBox;lo=B.Vector3.Minimize(lo,bb.minimumWorld);hi=B.Vector3.Maximize(hi,bb.maximumWorld);if(!m.material)m.material=material;m.isPickable=false;}
   const size=hi.subtract(lo),scale=5.5/Math.max(size.x,size.y,size.z);
   if(!Number.isFinite(scale)||scale<=0){holder.dispose();throw Error('Invalid cliff geometry '+slot.id);}
   holder.scaling.setAll(scale);holder.position.set(slot.x-(lo.x+hi.x)*scale/2,.17-lo.y*scale,slot.z-(lo.z+hi.z)*scale/2);slot.root=holder;
   status.textContent='Cliff sculpt library · '+slots.filter(s=>s.root).length+'/6 original models';
  }
  if(save){try{await stored(buf);}catch(e){status.textContent='6/6 originals displayed · browser storage unavailable';return;}}
  status.textContent='6/6 original cliff sculpts · '+(save?'saved on this browser':'loaded from project archive');
 }
 async function load(buf,save){if(busy)return;busy=true;importButton.disabled=true;try{await populate(buf,save);}catch(e){status.textContent='Cliff library: '+e.message;}finally{busy=false;importButton.disabled=false;}}
 file.onchange=async()=>{try{
  const chosen=Array.from(file.files);if(!chosen.length)return;
  if(chosen.length===1){await load(await chosen[0].arrayBuffer(),true);return;}
  if(chosen.length!==6)throw Error('Select the archive or all six original GLBs');
  const byHash=new Map();for(const f of chosen){const data=await f.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');if(!hashes.includes(hash)||byHash.has(hash))throw Error('Unexpected or duplicate original');byHash.set(hash,data);}
  const total=12+ids.reduce((n,id,i)=>n+8+byHash.get(hashes[i]).byteLength,0),pack=new ArrayBuffer(total),u8=new Uint8Array(pack),dv=new DataView(pack);u8.set(new TextEncoder().encode('CLIFFS01'));dv.setUint32(8,6,true);let at=12;for(let i=0;i<6;i++){const b=byHash.get(hashes[i]);dv.setUint32(at,ids[i],true);dv.setUint32(at+4,b.byteLength,true);at+=8;u8.set(new Uint8Array(b),at);at+=b.byteLength;}await load(pack,true);
 }catch(e){status.textContent='Cliff library: '+e.message;}finally{file.value='';}};
 (async()=>{try{const r=await fetch('assets/cliff-library.cliffpack',{cache:'no-store'});if(r.ok&&(await r.clone().arrayBuffer()).byteLength===4325484){await load(await r.arrayBuffer(),false);return;}}catch{}
 try{const buf=await stored();if(buf){await load(buf,true);return;}}catch{}
 status.textContent='0/6 models — archive missing from server. Import the cliff pack or all six GLBs.';})();
})();
