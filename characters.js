async function repairHarley(url) {
  const response = await fetch(url, {cache:'no-cache'});
  if (!response.ok) throw Error('Harley asset HTTP '+response.status);
  const original = await response.arrayBuffer();
  const dv = new DataView(original);
  if (dv.getUint32(0,true)!==0x46546c67 || dv.getUint32(4,true)!==2) throw Error('Not GLB v2');
  const jsonLength = dv.getUint32(12,true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(original,20,jsonLength)));
  const binStart=28+jsonLength, binLength=dv.getUint32(20+jsonLength,true);
  const bin = new Uint8Array(original.slice(binStart,binStart+binLength));
  const primitive=gltf.meshes[0].primitives[0], attr=primitive.attributes;
  const view=(id,Type,n)=>{
    const a=gltf.accessors[id], b=gltf.bufferViews[a.bufferView];
    if(b.byteStride) throw Error('Unexpected interleaved asset');
    return new Type(bin.buffer,(b.byteOffset||0)+(a.byteOffset||0),a.count*n);
  };
  const pos=view(attr.POSITION,Float32Array,3), normals=view(attr.NORMAL,Float32Array,3), uv=view(attr.TEXCOORD_0,Float32Array,2);
  const indices=view(primitive.indices,gltf.accessors[primitive.indices].componentType===5125?Uint32Array:Uint16Array,1);
  const count=pos.length/3;
  const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  // Repair the baked texture in its existing UV atlas, not with a full-body tint.
  const image=gltf.images[0], ib=gltf.bufferViews[image.bufferView];
  const bitmap=await createImageBitmap(new Blob([bin.subarray(ib.byteOffset,ib.byteOffset+ib.byteLength)],{type:image.mimeType}));
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();
  const w=canvas.width,h=canvas.height, pixels=ctx.getImageData(0,0,w,h), rgba=pixels.data;
  const mask=new Float32Array(w*h), used=new Uint8Array(w*h);
  function skinMask(x,y,z){
    return Math.max(1-smoothstep(.48,.53,y),(1-smoothstep(.56,.63,y))*smoothstep(-.04,.05,z)*(1-smoothstep(.24,.30,Math.abs(x))));
  }
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const x0=uv[2*a]*w-.5,y0=uv[2*a+1]*h-.5,x1=uv[2*b]*w-.5,y1=uv[2*b+1]*h-.5,x2=uv[2*c]*w-.5,y2=uv[2*c+1]*h-.5;
    const det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
    if(Math.abs(det)<1e-6)continue;
    for(let y=Math.max(0,Math.floor(Math.min(y0,y1,y2)));y<=Math.min(h-1,Math.ceil(Math.max(y0,y1,y2)));y++){
      for(let x=Math.max(0,Math.floor(Math.min(x0,x1,x2)));x<=Math.min(w-1,Math.ceil(Math.max(x0,x1,x2)));x++){
        const A=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/det,B=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/det,C=1-A-B;
        if(Math.min(A,B,C)<-1e-5)continue;
        const X=A*pos[a*3]+B*pos[b*3]+C*pos[c*3],Y=A*pos[a*3+1]+B*pos[b*3+1]+C*pos[c*3+1],Z=A*pos[a*3+2]+B*pos[b*3+2]+C*pos[c*3+2], k=y*w+x;
        const m=skinMask(X,Y,Z);
        mask[k]=used[k]?Math.min(mask[k],m):m;used[k]=1;
      }
    }
  }
  // Extend correction two pixels into unused atlas gutters, never over an occupied island.
  for(let pass=0;pass<2;pass++){
    const old=used.slice(), previous=mask.slice();
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const k=y*w+x;if(old[k])continue;let sum=0,n=0;
      for(const j of [k-1,k+1,k-w,k+w])if(old[j]){sum+=previous[j];n++;}
      if(n){mask[k]=sum/n;used[k]=1;}
    }
  }
  for(let i=0;i<mask.length;i++){
    const m=mask[i];if(m<.01)continue;
    const k=i*4,R=rgba[k],G=rgba[k+1],B=rgba[k+2];
    const bad=Math.max(smoothstep(0,17,G-R),smoothstep(-12,12,B-G),smoothstep(52,83,R-G)*smoothstep(45,75,R-B),smoothstep(30,65,G-B)*(1-smoothstep(12,32,R-G)));
    const strength=m*bad;
    const lum=Math.max(-8,Math.min(8,(R*.299+G*.587+B*.114-160)*.12));
    const target=[207+lum,160+lum,139+lum];
    for(let c=0;c<3;c++)rgba[k+c]=Math.round(rgba[k+c]+strength*(target[c]-rgba[k+c]));
  }
  ctx.putImageData(pixels,0,0);
  const painted=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Texture encode failed')),'image/png'));
  const paintBytes=new Uint8Array(await painted.arrayBuffer());
  // Blend existing normals only across coincident upper-arm UV seam vertices.
  // Never change positions, faces, joints, or skinning weights.
  const groups=new Map();
  for(let i=0;i<count;i++){
    const k=i*3;
    const key=[pos[k],pos[k+1],pos[k+2]].map(v=>Math.round(v*100000)).join(',');
    let group=groups.get(key);
    if(!group){group={sum:[0,0,0],ids:[]};groups.set(key,group);}
    group.ids.push(i);
    for(let c=0;c<3;c++)group.sum[c]+=normals[k+c];
  }
  for(const {sum,ids} of groups.values()){
    const l=Math.hypot(...sum);if(l<1e-8)continue;
    for(const i of ids){const k=i*3;
      if(pos[k+1]>.33&&pos[k+1]<.49&&Math.abs(pos[k])>.13)
        for(let c=0;c<3;c++)normals[k+c]=sum[c]/l;
    }
  }
  const align=n=>(n+3)&~3, offset=align(bin.length);
  const totalBin=align(offset+paintBytes.length), newBin=new Uint8Array(totalBin);
  newBin.set(bin);newBin.set(paintBytes,offset);
  image.bufferView=gltf.bufferViews.length;image.mimeType='image/png';
  gltf.bufferViews.push({buffer:0,byteOffset:offset,byteLength:paintBytes.length});gltf.buffers[0].byteLength=totalBin;
  const json=new TextEncoder().encode(JSON.stringify(gltf)), paddedJson=align(json.length);
  const out=new Uint8Array(28+paddedJson+totalBin), header=new DataView(out.buffer);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,out.length,true);
  header.setUint32(12,paddedJson,true);header.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+paddedJson);out.set(json,20);
  header.setUint32(20+paddedJson,totalBin,true);header.setUint32(24+paddedJson,0x004e4942,true);out.set(newBin,28+paddedJson);
  return URL.createObjectURL(new Blob([out],{type:'model/gltf-binary'}));
}

let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function instantiateActor(container, actor, prefix) {
  const instance = container.instantiateModelsToScene(name => prefix + name, false, {doNotInstantiate: true});
  const mount = new B.TransformNode(prefix + 'mount', s);
  for (const node of instance.rootNodes) node.parent = mount;
  mount.computeWorldMatrix(true);
  for (const mesh of mount.getChildMeshes()) mesh.computeWorldMatrix(true);
  const {min, max} = mount.getHierarchyBoundingVectors();
  const scale = 1.8 / Math.max(.001, max.y - min.y);
  mount.scaling.setAll(scale);
  mount.position.set(-(min.x + max.x) * scale / 2, -min.y * scale, -(min.z + max.z) * scale / 2);
  mount.parent = actor;
  const clips = new Map(instance.animationGroups.map(group => [group.name.slice(prefix.length).toLowerCase(), group]));
  for (const clip of clips.values()) clip.stop();
  addCharacterMotions(clips, instance, prefix);
  const playing = new Map();
  return {
    pose(state, dt = .05, cadence = 1) {
      const next = clips.get(state) || clips.get('idle') || instance.animationGroups[0];
      if (!next) return;
      if (!playing.has(next)) {
        next.start(state !== 'greet');
        next.setWeightForAllAnimatables(0);
        playing.set(next, 0);
      }
      next.speedRatio = cadence;
      for (const [clip, oldWeight] of playing) {
        const weight = clip === next ? Math.min(1, oldWeight + dt*7) : Math.max(0, oldWeight - dt*7);
        clip.setWeightForAllAnimatables(weight);
        if (weight > 0) playing.set(clip, weight);
        else { clip.stop(); playing.delete(clip); }
      }
    },
    dispose() {
      instance.dispose();
      mount.dispose();
    }
  };
}

async function loadCharacters(url, custom = false) {
  const token = ++requestId;
  let container;
  let repairedUrl;
  const instances = [];
  try {
    statusLine.textContent = 'Loading character…';
    if (!custom) {
      statusLine.textContent = 'Applying Harley color correction…';
      repairedUrl = await repairHarley(url);
    }
    container = await B.SceneLoader.LoadAssetContainerAsync('', repairedUrl || url, s, null, '.glb');
    if (token !== requestId) return;
    if (!container.meshes.some(m => m.getTotalVertices())) throw new Error('Empty model');
    for (let i = 0; i < actors.length; i++) {
      instances.push(instantiateActor(container, actors[i], i ? 'npc-' : 'player-'));
    }
    activeCharacters?.dispose();
    for (const v of visuals) {
      for (const part of v.parts) part.dispose();
      for (const limb of v.limbs) limb.dispose();
    }
    visuals = instances.map(character => ({parts: [], limbs: [], character}));
    const owned = container;
    activeCharacters = {dispose() { instances.forEach(i => i.dispose()); owned.dispose(); }};
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = custom ? 'Imported character' : 'Harley · color repair 9 · drag to orbit';
  } catch (error) {
    instances.forEach(i => i.dispose());
    if (token === requestId) statusLine.textContent = 'Character could not load · ' + error.message;
  } finally {
    container?.dispose();
    if (repairedUrl) URL.revokeObjectURL(repairedUrl);
    if (custom) URL.revokeObjectURL(url);
  }
}
document.getElementById('file').onchange = event => {
  const file = event.target.files[0];
  if (file) loadCharacters(URL.createObjectURL(file), true);
  event.target.value = '';
};
loadCharacters('assets/character.glb?v=9');
