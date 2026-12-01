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
  let indices=view(primitive.indices,gltf.accessors[primitive.indices].componentType===5125?Uint32Array:Uint16Array,1);
  // Asset-specific seam repair derived from the original GLB topology.
  if(pos.length!==98238 || indices.length!==125052) throw Error('Unexpected Harley asset topology');
  const seamPatch={"remove":[3400,3402,4653,5251,35483,35484,36249,36250,38600,38603,39270,39271,39281,41228,41229,41248,41249,41250,41251,41258,41259,41266,41267,41268,41269,41274,41275,41276,41277,41290,41291,41292,41293,41294,41295,41306,41307,41308,41309,41312,41313,41314,41315,41316,41317,41318,41319,41352,41353,41356,41357,41358,41359,41388,41389,41398,41399,41400,41401,41412,41413,41422,41423,41426,41427,41428,41429,41454,41455,41462,41463,41464,41465,41466,41467,41472,41473,41474,41475,41476,41477,41478,41479,41480,41481,41482,41483,41484,41485,41487,41492,41493],"weld":[[27,29,1003,1011,1567,1589,3503,6937,6943],[137,717,998,6711,6934],[463,872,988,1026,3451,6958,13141],[3396,25167,25233,25821,25864,26223],[1664,7870,8023,12192,25906],[122,123,1682,3376,18476,25822,25863,26209],[83,85,86,1663,7923,7924,7929,8018,8021,8024,12190,12194,12197,25907],[3378,24970,25163,25226,26215],[24931,25145,25231,26218],[7948,12217,24473,25154,25235],[3302,3303,3355,3357,12335,12336,25153,25157,25243]],"add":[[7953,3304,3302],[7953,3302,3301],[26210,3378,3377],[26210,3377,122],[124,94,3218],[3440,492,510],[498,994,510]]};
  const jointData=view(attr.JOINTS_0,Uint8Array,4), weights=view(attr.WEIGHTS_0,Float32Array,4);
  for(const group of seamPatch.weld){
    const p0=[0,0,0]; for(const id of group)for(let k=0;k<3;k++)p0[k]+=pos[id*3+k]/group.length;
    const j0=jointData.slice(group[0]*4,group[0]*4+4), w0=weights.slice(group[0]*4,group[0]*4+4);
    for(const id of group){pos.set(p0,id*3);jointData.set(j0,id*4);weights.set(w0,id*4);}
  }
  const removed=new Set(seamPatch.remove);
  let write=0;
  for(let i=0;i<indices.length;i+=3){if(removed.has(i/3))continue;indices[write++]=indices[i];indices[write++]=indices[i+1];indices[write++]=indices[i+2];}
  for(const tri of seamPatch.add)for(const id of tri)indices[write++]=id;
  indices=indices.subarray(0,write);gltf.accessors[primitive.indices].count=write;
  const count=pos.length/3, map=new Uint32Array(count), keys=new Map(), points=[], originalNormals=[];
  // Weld only for processing: leave UVs, skin indices, weights and original index topology intact.
  for(let i=0;i<count;i++){
    const k=i*3, key=[pos[k],pos[k+1],pos[k+2]].map(v=>Math.round(v*100000)).join(',');
    let id=keys.get(key);
    if(id===undefined){id=points.length/3;keys.set(key,id);points.push(pos[k],pos[k+1],pos[k+2]);originalNormals.push(normals[k],normals[k+1],normals[k+2]);}
    map[i]=id;
  }
  const rest=new Float32Array(points), size=rest.length/3;
  let p=rest.slice(), q=rest.slice();
  const adj=Array.from({length:size},()=>new Set());
  for(let i=0;i<indices.length;i+=3){
    const a=map[indices[i]],b=map[indices[i+1]],c=map[indices[i+2]];
    if(a!==b){adj[a].add(b);adj[b].add(a);}
    if(b!==c){adj[b].add(c);adj[c].add(b);}
    if(c!==a){adj[c].add(a);adj[a].add(c);}
  }
  const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  // Taubin pass: alternating positive/negative Laplacian, capped displacement.
  for(let pass=0;pass<4;pass++){
    const direction=pass%2===0?.54:-.56;
    for(let i=0;i<size;i++){
      const k=i*3,y=rest[k+1],x=rest[k],z=rest[k+2],neighbors=adj[i];
      const facial=y>.60&&y<.86&&Math.abs(x+.02)<.105&&z>.015;
      const amount=facial?0:y>.48?.08:.32;
      let ax=0,ay=0,az=0,w=0;
      for(const j of neighbors){const l=j*3;const d=Math.hypot(rest[l]-x,rest[l+1]-y,rest[l+2]-z);const weight=1/Math.max(.004,d);ax+=p[l]*weight;ay+=p[l+1]*weight;az+=p[l+2]*weight;w+=weight;}
      if(!w){q[k]=p[k];q[k+1]=p[k+1];q[k+2]=p[k+2];continue;}
      const dx=p[k]+direction*amount*(ax/w-p[k])-x,dy=p[k+1]+direction*amount*(ay/w-p[k+1])-y,dz=p[k+2]+direction*amount*(az/w-p[k+2])-z;
      const maxMove=facial?0:y>.48?.001:.0025, limit=Math.min(1,maxMove/Math.max(1e-9,Math.hypot(dx,dy,dz)));
      q[k]=x+dx*limit;q[k+1]=y+dy*limit;q[k+2]=z+dz*limit;
    }
    [p,q]=[q,p];
  }
  // Repair the baked texture in its existing UV atlas, not with a full-body tint.
  const image=gltf.images[0], ib=gltf.bufferViews[image.bufferView];
  const bitmap=await createImageBitmap(new Blob([bin.subarray(ib.byteOffset,ib.byteOffset+ib.byteLength)],{type:image.mimeType}));
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();
  const w=canvas.width,h=canvas.height, pixels=ctx.getImageData(0,0,w,h), rgba=pixels.data;
  const mask=new Float32Array(w*h), seamMask=new Float32Array(w*h), used=new Uint8Array(w*h);
  function skinMask(x,y,z){
    if(y<.43)return 1;
    if(y>.625)return 0;
    // Front of the neck and shoulders: preserve the hanging pigtails behind and beside them.
    const front=smoothstep(-.005,.085,z);
    const below=1-smoothstep(.43,.53,y);
    const center=1-smoothstep(.155,.26,Math.abs(x+.012));
    return Math.max(below,front*(1-smoothstep(.56,.625,y))*(.65+.35*center));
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
        const seam=(1-smoothstep(.018,.055,Math.abs(Y-.409)))*smoothstep(.125,.158,Math.abs(X))*(1-smoothstep(-.018,.025,Z));
        seamMask[k]=Math.max(seamMask[k],seam);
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
    const blue=Math.max(smoothstep(-8,24,B-G),smoothstep(10,65,G-R));
    const red=smoothstep(47,92,R-G)*smoothstep(24,65,R-B);
    const desat=1-smoothstep(14,34,R-B);
    const dark=1-smoothstep(80,155,R);
    const pale=smoothstep(185,235,G)*smoothstep(5,32,G-B);
    const strength=Math.max(m*Math.max(blue,red*.9,desat*.85,dark*.85,pale*.65),seamMask[i]*.86);
    // Neutral warm skin palette sampled from the original clean surface.
    const lum=Math.max(-12,Math.min(12,(R*.30+G*.59+B*.11-157)*.11));
    const target=[205+lum,156+lum,136+lum];
    for(let c=0;c<3;c++)rgba[k+c]=Math.round(rgba[k+c]+strength*(target[c]-rgba[k+c]));
  }
  ctx.putImageData(pixels,0,0);
  const painted=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Texture encode failed')),'image/png'));
  const paintBytes=new Uint8Array(await painted.arrayBuffer());
  // Area-weighted normals across welded UV seams; choose orientation from original normals.
  const N=new Float32Array(rest.length);
  for(let i=0;i<indices.length;i+=3){
    const a=map[indices[i]]*3,b=map[indices[i+1]]*3,c=map[indices[i+2]]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    for(const j of [a,b,c]){N[j]+=nx;N[j+1]+=ny;N[j+2]+=nz;}
  }
  for(let i=0;i<size;i++){
    const k=i*3,L=Math.hypot(N[k],N[k+1],N[k+2]);
    if(L<1e-10){N[k]=originalNormals[k];N[k+1]=originalNormals[k+1];N[k+2]=originalNormals[k+2];continue;}
    const sign=N[k]*originalNormals[k]+N[k+1]*originalNormals[k+1]+N[k+2]*originalNormals[k+2]<0?-1:1;
    for(let c=0;c<3;c++)N[k+c]*=sign/L;
  }
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<count;i++){
    const k=i*3,j=map[i]*3;
    const seam=pos[k+1]>.36&&pos[k+1]<.46&&Math.abs(pos[k])>.125&&pos[k+2]<.025;
    for(let c=0;c<3;c++){pos[k+c]=p[j+c];if(seam)normals[k+c]=N[j+c];min[c]=Math.min(min[c],pos[k+c]);max[c]=Math.max(max[c],pos[k+c]);}
  }
  gltf.accessors[attr.POSITION].min=min;gltf.accessors[attr.POSITION].max=max;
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
      statusLine.textContent = 'Refining Harley…';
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
    statusLine.textContent = custom ? 'Imported character' : 'Harley · seam repair 7 · drag to orbit';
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
loadCharacters('assets/character.glb?v=7');
