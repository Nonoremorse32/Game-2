function readRigGLB(buffer){
  const bytes=new Uint8Array(buffer),d=new DataView(buffer);
  if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==bytes.length)throw Error('Invalid GLB 2.0 file');
  let json=null,bin=null;
  for(let at=12;at+8<=bytes.length;){
    const length=d.getUint32(at,true),type=d.getUint32(at+4,true);at+=8;
    if(at+length>bytes.length)throw Error('Truncated GLB chunk');
    if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(bytes.subarray(at,at+length)));
    if(type===0x004e4942)bin=bytes.subarray(at,at+length);
    at+=length;
  }
  if(!json||!bin)throw Error('GLB has no mesh buffer');
  return {json,bin};
}
function encodeRigGLB(json,bin){
  const raw=new TextEncoder().encode(JSON.stringify(json)),jlen=(raw.length+3)&~3,blen=(bin.length+3)&~3;
  const bytes=new Uint8Array(28+jlen+blen),d=new DataView(bytes.buffer);
  d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,bytes.length,true);
  d.setUint32(12,jlen,true);d.setUint32(16,0x4e4f534a,true);
  bytes.fill(32,20,20+jlen);bytes.set(raw,20);
  d.setUint32(20+jlen,blen,true);d.setUint32(24+jlen,0x004e4942,true);bytes.set(bin,28+jlen);
  return bytes;
}


function copyHarleyNeck(j,bin,body){
 const dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 const read=(id,w)=>{const a=j.accessors[id],v=j.bufferViews[a.bufferView],n={5126:4,5125:4,5123:2,5121:1}[a.componentType],fn={5126:'getFloat32',5125:'getUint32',5123:'getUint16',5121:'getUint8'}[a.componentType];return Array.from({length:a.count},(_,i)=>Array.from({length:w},(_,k)=>dv[fn]((v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||w*n)+k*n,true)));};
 const pos=read(body.attributes.POSITION,3),ji=read(body.attributes.JOINTS_0,4),jw=read(body.attributes.WEIGHTS_0,4),faces=read(body.indices,1).flat();
 const top=Math.max(...pos.filter(v=>Math.abs(v[0])<.15&&v[1]>.45).map(v=>v[1]));
 const edges=new Map();
 for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
  const a=faces[i+k],b=faces[i+(k+1)%3];
  if(pos[a][1]<top-.025||pos[b][1]<top-.025)continue;
  const key=a<b?a+':'+b:b+':'+a;
  if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
 }
 const next=new Map(edges.values()),loops=[];
 while(next.size){
  const start=next.keys().next().value,loop=[];let v=start;
  while(next.has(v)){loop.push(v);const n=next.get(v);next.delete(v);v=n;if(v===start)break;}
  if(v===start&&loop.length>=12)loops.push(loop);
 }
 const rim=loops.sort((a,b)=>b.length-a.length)[0];
 if(!rim||rim.some(i=>Math.abs(pos[i][0])>.15))throw Error('Harley original neck opening missing');
 return {pos,ji,jw,faces,rim};
}
function sculptVictoriaTopology(p,idx,neck){
 const verts=[],tag=[],map=new Map(),ids=[];
 for(let i=0;i<p.length/3;i++){const xyz=Array.from(p.slice(i*3,i*3+3)),group=i<15448?0:i<23770?1:i<24348?2:i<24926?3:i<33248?4:i<33826?5:6,key=group+":"+xyz.map(x=>Math.round(x*1e5)).join(",");if(!map.has(key)){map.set(key,verts.length);verts.push(xyz);tag.push(group)}ids.push(map.get(key))}
 const faces=Array.from({length:7},()=>[]);
 for(let i=0;i<idx.length;i+=3){const a=ids[idx[i]],b=ids[idx[i+1]],c=ids[idx[i+2]];if(a!==b&&b!==c&&c!==a)faces[tag[a]].push([a,b,c]);}
 const append=(v,g)=>{const i=verts.length;verts.push(v);tag.push(g);return i;};
 function clip(f,field,group){
  const cache=new Map(),newIds=new Set(),out=[],edges=new Map(),next=new Map();
  const cut=(a,b,fa,fb)=>{const key=a<b?a+":"+b:b+":"+a;if(cache.has(key))return cache.get(key);const t=fa/(fa-fb),v=verts[a].map((x,k)=>x+(verts[b][k]-x)*t),i=append(v,group);cache.set(key,i);newIds.add(i);return i;};
  for(const tri of f){const poly=[];for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],fa=field(verts[a]),fb=field(verts[b]);if(fa>=0)poly.push(a);if((fa>=0)!==(fb>=0))poly.push(cut(a,b,fa,fb));}if(poly.length<3)continue;for(let i=1;i<poly.length-1;i++)out.push([poly[0],poly[i],poly[i+1]]);for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length];if(!newIds.has(a)||!newIds.has(b))continue;const key=a<b?a+":"+b:b+":"+a;if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}}
  for(const [a,b] of edges.values()){if(next.has(a))throw Error("Ambiguous surgical edge");next.set(a,b);}
  const loops=[];while(next.size){const start=next.keys().next().value,loop=[];let i=start;do{loop.push(i);const n=next.get(i);if(n===undefined)throw Error("Unclosed surgical edge");next.delete(i);i=n;}while(i!==start);if(loop.length>2)loops.push(loop);}
  return {faces:out,loops};
 }
 const center=loop=>[0,1,2].map(k=>loop.reduce((s,i)=>s+verts[i][k],0)/loop.length);
 const distance=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]));
 function cap(f,l,g){const c=append(center(l),g);for(let i=0;i<l.length;i++)f.push([l[(i+1)%l.length],l[i],c]);}
 function primary(result,g){result.loops.sort((a,b)=>b.length-a.length);const l=result.loops.shift();if(!l||l.length<20)throw Error("Sculpt attachment rim missing");for(const small of result.loops)cap(result.faces,small,g);return l;}
 const sample=(loop,n)=>{const a=loop.map(i=>verts[i]),lengths=[0];for(let i=0;i<a.length;i++)lengths.push(lengths[i]+distance(a[i],a[(i+1)%a.length]));let k=0;return Array.from({length:n},(_,i)=>{const d=lengths[a.length]*i/n;while(k<a.length-1&&lengths[k+1]<d)k++;const t=(d-lengths[k])/Math.max(1e-9,lengths[k+1]-lengths[k]);return a[k].map((x,j)=>x+(a[(k+1)%a.length][j]-x)*t);});};
 function stitch(f,a,b){
  let i=0,j=0;while(i<a.length||j<b.length){const ai=a[i%a.length],bj=b[j%b.length];if(j===b.length||(i<a.length&&(i+1)/a.length<=(j+1)/b.length)){f.push([a[(i+1)%a.length],ai,bj]);i++;}else{f.push([ai,bj,b[(j+1)%b.length]]);j++;}}
 }
 function loft(f,a,b,g,bulge,grooves){
  b=[...b].reverse();const n=96,sa=sample(a,n),ta=sample(a,16);
  let best=Infinity,chosen=b;
  for(let k=0;k<b.length;k++){const candidate=b.slice(k).concat(b.slice(0,k)),sb=sample(candidate,16);let error=0;for(let q=0;q<16;q++)error+=distance(ta[q],sb[q])**2;if(error<best){best=error;chosen=candidate;}}
  b=chosen;const sb=sample(b,n),ca=center(a),cb=center(b);let prev=a;
  for(let r=1;r<=8;r++){const t=r/9,arc=Math.sin(Math.PI*t),ring=[];
   for(let q=0;q<n;q++){const mid=ca.map((x,k)=>x*(1-t)+cb[k]*t),mix=sa[q].map((x,k)=>x*(1-t)+sb[q][k]*t),ridge=1+arc*(.09+grooves*.035*Math.cos(q*2*Math.PI*12/n+t*.5));const v=mix.map((x,k)=>mid[k]+(x-mid[k])*(1+arc*(.025+grooves*.023*Math.cos(q*2*Math.PI*12/n+t*.5))));v[2]-=bulge*arc*(.55+.45*Math.cos(Math.PI*t/2));v[0]+=(cb[0]-ca[0])*.18*arc;ring.push(append(v,g));}
   stitch(f,prev,ring);prev=ring;
  }
  stitch(f,prev,b);
 }
 // Delete obsolete shoulder locks and close their cut surfaces.
 let h=clip(faces[0],([x,y,z])=>Math.max(y+.125,.205-Math.abs(x+.026),z-.17),0);
 for(const l of h.loops)cap(h.faces,l,0);
 const bridges=[];
 // Preserve the jaw/neck opening exactly. Remove the old fused scalp and
 // every old tail component; replace with one connected, newly built hair mesh.
 const jaw=clip(h.faces,([x,y,z])=>y+.32+Math.min(.045,Math.max(0,z-.19)*.15),0),jawRim=primary(jaw,0);
 // Remove old pointed side locks without cutting the forehead, nose, lips,
 // or the welded neck opening. Keep the cut above the jaw and behind the cheeks.
 const clean=clip(jaw.faces,([x,y,z])=>{
  const side=Math.abs(x+.026),front=z;
  const lowerSide=Math.max(y-.24,-.26-y,front-.285,.36-side);
  return Math.max(lowerSide, .13-front);
 },0);
 // Only adopt a trim when the measured jaw attachment is intact.
 if(jawRim.every(id=>clean.faces.some(tri=>tri.includes(id)))){
  for(const loop of clean.loops)cap(clean.faces,loop,0);
  jaw.faces=clean.faces;
 }
 for(let g=1;g<faces.length;g++)faces[g]=[];
 // Continuous crown, swept fringe and nape. All circumferential seams share
 // indices. The two tail sockets are cut from this same surface.
 const TAU=2*Math.PI,segments=240,rows=76,cx=-.026;
 // .223: recover the .219 head/neck unchanged. Refit ONLY the outer
 // crown to its actual surface with a thin cap and a swept irregular fringe.
 const skullTris=jaw.faces.map(t=>{const p=t.map(i=>[verts[i][0]-cx,verts[i][1]-.39,verts[i][2]+.025]);const lo=[0,1,2].map(k=>Math.min(...p.map(v=>v[k]))),hi=[0,1,2].map(k=>Math.max(...p.map(v=>v[k])));return {p,lo,hi,c:lo.map((x,k)=>(x+hi[k])*.5)};});
 const buildBVH=ts=>{const lo=[0,1,2].map(k=>ts.reduce((m,t)=>Math.min(m,t.lo[k]),Infinity)),hi=[0,1,2].map(k=>ts.reduce((m,t)=>Math.max(m,t.hi[k]),-Infinity));if(ts.length<=12)return {lo,hi,ts};let axis=0;for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;ts.sort((a,b)=>a.c[axis]-b.c[axis]);const mid=ts.length>>1;return {lo,hi,left:buildBVH(ts.slice(0,mid)),right:buildBVH(ts.slice(mid))};};
 const tree=buildBVH(skullTris);
 const surface=(a,theta)=>{const d=[Math.sin(theta)*Math.sin(a),Math.cos(theta),Math.sin(theta)*Math.cos(a)],todo=[tree];let hit=0;
  while(todo.length){const node=todo.pop();let near=0,far=Infinity,ok=true;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-9){if(node.lo[k]>0||node.hi[k]<0){ok=false;break;}}else{let a=node.lo[k]/d[k],b=node.hi[k]/d[k];if(a>b){const x=a;a=b;b=x;}near=Math.max(near,a);far=Math.min(far,b);if(near>far){ok=false;break;}}}if(!ok||far<hit)continue;if(node.ts){for(const tr of node.ts){const [a,b,c]=tr.p,e=b.map((x,k)=>x-a[k]),f=c.map((x,k)=>x-a[k]),h=[d[1]*f[2]-d[2]*f[1],d[2]*f[0]-d[0]*f[2],d[0]*f[1]-d[1]*f[0]],det=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];if(Math.abs(det)<1e-10)continue;const u=-(a[0]*h[0]+a[1]*h[1]+a[2]*h[2])/det;if(u<0||u>1)continue;const q=[-a[1]*e[2]+a[2]*e[1],-a[2]*e[0]+a[0]*e[2],-a[0]*e[1]+a[1]*e[0]],v=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/det;if(v<0||u+v>1)continue;const t=(f[0]*q[0]+f[1]*q[1]+f[2]*q[2])/det;if(t>hit)hit=t;}}else todo.push(node.left,node.right);
  }return hit;
 };
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 // Fit rays are smoothed to avoid copying little defects into the hair.
 // No artificial spherical minimum radius, which caused the bowl shape.
 const grid=Array.from({length:segments},(_,k)=>Array.from({length:97},(_,r)=>surface(k*TAU/segments,r*Math.PI/96)));
 const exactAt=(a,t)=>{const k=((a/TAU*segments)%segments+segments)%segments,i=Math.floor(k),u=k-i,q=Math.min(95.999,t/Math.PI*96),j=Math.floor(q),v=q-j;return (grid[i][j]*(1-v)+grid[i][j+1]*v)*(1-u)+(grid[(i+1)%segments][j]*(1-v)+grid[(i+1)%segments][j+1]*v)*u;};
 // Broad, continuous fit; never transfer the fine bumps of the old scalp.
 const fit=(a,t)=>{let sum=0,total=0;for(let k=-12;k<=12;k+=3)for(let j=-6;j<=6;j+=2){const w=Math.exp(-k*k/60-j*j/15);const q=exactAt(a+k*TAU/segments,Math.max(0,Math.min(Math.PI,t+j*Math.PI/96)));sum+=w*q;total+=w;}return sum/total;};
 const edgeAt=a=>{const front=Math.max(0,Math.cos(a)),rear=Math.max(0,-Math.cos(a)),side=Math.abs(Math.sin(a)),signed=wrap(a);
  let fringe=0;for(const [c,dep,w] of [[-.78,.10,.21],[-.38,.16,.22],[.04,.18,.21],[.46,.11,.18],[.80,.06,.15]])fringe+=dep*Math.exp(-Math.pow(wrap(signed-c)/w,2));
  const edgeY=.40+.25*front-.48*rear+.065*side+.10*Math.sin(a)*front-fringe*front;
  return Math.acos(Math.max(-.97,Math.min(.97,(edgeY-.39)/.575)));
 };
 const radiusAt=(a,theta)=>{const dx=Math.sin(theta)*Math.sin(a),dy=Math.cos(theta),dz=Math.sin(theta)*Math.cos(a),front=Math.max(0,Math.cos(a)),rear=Math.max(0,-Math.cos(a)),t=Math.min(1,theta/edgeAt(a));
  const flow=a+.54*Math.sin(theta*1.7)*Math.sin(a)+.76*theta*front+.12*Math.sin(2*a)*rear;
  let ridge=0;for(const [c,w,h] of locks)ridge+=h*Math.exp(-Math.pow(wrap(flow-c)/w,2));
  const detail=ridge*Math.pow(Math.sin(theta),.85)*(1-.70*Math.pow(t,10))+.0018*Math.cos(39*flow+2*theta)*Math.sin(theta);
  const ell=1/Math.hypot(dx/.505,dy/.53,dz/(dz>0?.56:.475));
  const root=Math.exp(-Math.pow((Math.abs(dx)-.87)/.22,2)-Math.pow((dy-.24)/.27,2)-Math.pow((dz+.22)/.36,2));
  return Math.max(ell,fit(a,theta)+.010)+detail+.012*root;
 };
 // Swept locks have unequal widths, curved trajectories, feathered tips.
 const locks=[[-2.88,.16,.013],[-2.44,.18,.017],[-1.98,.20,.017],[-1.54,.15,.016],[-1.03,.20,.018],[-.59,.14,.024],[-.22,.12,.025],[.13,.15,.023],[.49,.16,.020],[.91,.18,.017],[1.43,.19,.019],[1.93,.19,.017],[2.42,.18,.017],[2.92,.14,.014]];
 let hairFaces=[],last=null;
 // Fair ONLY old hair/scalp points underneath the replacement crown.
 // Leave the face and neck coordinates byte-identical to the .219 base.
 // The thin replacement is a real surface with room for the original head,
 // not a minimum-radius shell that gets thicker to hide defects.
 const protectedRim=new Set(jawRim);
 for(const i of new Set(jaw.faces.flat())){
  if(protectedRim.has(i))continue;
  const v=verts[i],dx=v[0]-cx,dy=v[1]-.39,dz=v[2]+.025,rad=Math.hypot(dx,dy,dz);
  if(rad<.01)continue;
  const theta=Math.atan2(Math.hypot(dx,dz),dy),az=Math.atan2(dx,dz),edge=edgeAt(az);
  // No changes to the face: the visible front cheek/eye/nose/lip surface
  // is outside this strictly upper/rear hair-only region.
  if(theta>edge-.035 || (v[2]>.25&&v[1]<.49))continue;
  const limit=radiusAt(az,theta)-.018;
  if(rad>limit){const q=limit/rad;v[0]=cx+dx*q;v[1]=.39+dy*q;v[2]=-.025+dz*q;}
 }
 // .225: A thin fitted foundation plus independently sculpted tapered locks.
 // The entire rear surface extends down to the nape and has a curved profile.
 const rearFactor=a=>{const v=Math.max(0,-Math.cos(a));return v*v*(3-2*v);};
 const edge225=a=>{const w=rearFactor(a);return edgeAt(a)*(1-w)+(2.88-.10*Math.abs(Math.sin(a)))*w;};
 const rad225=(a,theta)=>{
  const w=rearFactor(a),dx=Math.sin(theta)*Math.sin(a),dy=Math.cos(theta),dz=Math.sin(theta)*Math.cos(a);
  const ell=1/Math.hypot(dx/.50,dy/(dy>=0?.53:.705),dz/(dz>=0?.56:.51));
  const fitRear=Math.max(ell,fit(a,theta)+.021,exactAt(a,theta)+.012);
  const old=radiusAt(a,Math.min(theta,edgeAt(a)));
  return old*(1-w)+fitRear*w;
 };
 const surf225=(a,t,offset=0)=>{
   const theta=edge225(a)*t,rad=rad225(a,theta)+offset;
   return [cx+rad*Math.sin(theta)*Math.sin(a),.39+rad*Math.cos(theta),-.025+rad*Math.sin(theta)*Math.cos(a)];
 };
 const hairPaintStart=verts.length,batPaint=new Map();
 const pole=append([cx,.39+radiusAt(0,0),-.025],0);
 for(let r=1;r<=rows;r++){
  const t=r/rows,ring=[];
  for(let k=0;k<segments;k++)ring.push(append(surf225(k*TAU/segments,t),0));
  if(!last){for(let k=0;k<segments;k++)hairFaces.push([pole,ring[k],ring[(k+1)%segments]]);}
  else stitch(hairFaces,last,ring);last=ring;
 }
 const inner=last.map(i=>{const [x,y,z]=verts[i];return append([cx+(x-cx)*.95,y+.018,-.025+(z+.025)*.95],0);});
 stitch(hairFaces,last,inner);cap(hairFaces,inner,0);
 // Closed, gently flattened ribbon volumes. Each lock has its own curve,
 // width, height, taper, orientation and root; their edges overlap.
 const lockFaces=[];
 function sculptLock(path,width,height){
   const N=16,R=32,loops=[];
   for(let r=0;r<=R;r++){
     const t=r/R,mid=path(t),lo=path(Math.max(0,t-.003)),hi=path(Math.min(1,t+.003));
     const d=hi.map((x,k)=>x-lo[k]),dl=Math.hypot(...d)||1,T=d.map(x=>x/dl);
     const radial=[mid[0]-cx,mid[1]-.39,mid[2]+.025],dot=radial.reduce((v,x,k)=>v+x*T[k],0);
     let U=radial.map((x,k)=>x-dot*T[k]),ul=Math.hypot(...U)||1;U=U.map(x=>x/ul);
     const V=[T[1]*U[2]-T[2]*U[1],T[2]*U[0]-T[0]*U[2],T[0]*U[1]-T[1]*U[0]];
     const taper=(.62+.38*Math.sin(Math.PI*t))*(1-.89*Math.pow(t,7)),w=width*taper,h=height*Math.sin(Math.PI*t*.96)*taper;
     const ring=[];
     for(let k=0;k<N;k++){
       const q=k*TAU/N,c=Math.cos(q),v=Math.sin(q),ridge=1+.07*Math.cos(q*5+t*2);
       ring.push(append(mid.map((x,j)=>x+V[j]*w*c+U[j]*h*v*ridge),0));
     }
     loops.push(ring);
   }
   cap(lockFaces,[...loops[0]].reverse(),0);
   for(let i=1;i<loops.length;i++)stitch(lockFaces,loops[i-1],loops[i]);
   cap(lockFaces,loops[loops.length-1],0);
 }
 const lerp=(a,b,t)=>a+(b-a)*t;
 for(const sign of [-1,1]){
   for(let k=0;k<7;k++){
     const j=k/6,startA=sign*(Math.PI-.016-.025*j),startT=.985-.79*j;
     const endA=sign*1.81,endT=.67-.13*j;
     const path=t=>{
       const e=t*t*(3-2*t),a=lerp(startA,endA,e)+sign*.045*Math.sin(Math.PI*t)*(1-j);
       const v=lerp(startT,endT,e)-.045*Math.sin(Math.PI*t)*(1-j);
       return surf225(a,Math.max(.05,Math.min(1,v)),-.009+.006*Math.sin(Math.PI*t));
     };
     sculptLock(path,.078+.022*Math.sin(j*Math.PI),.020+.004*Math.sin(j*Math.PI));
   }
   for(let k=0;k<3;k++){
     const j=k/2,startA=sign*(2.62-.31*j),startT=.995-.045*j;
     sculptLock(t=>{const e=t*t*(3-2*t);return surf225(lerp(startA,sign*1.86,e),lerp(startT,.65+.09*j,e),-.008+.005*Math.sin(Math.PI*t));},.070,.019);
   }
 }
 // High side ties grow directly out of openings in the crown. Smooth swept
 // cross sections make each tail a broad S-wave with a tapered curling tip.
 for(const [group,sign] of [[1,-1],[4,1]]){
  const target=[cx+sign*.52,.55,-.15];
  const hole=clip(hairFaces,([x,y,z])=>Math.hypot((x-target[0])/.19,(y-target[1])/.145,(z-target[2])/.17)-1,0);
  const root=primary(hole,0);hairFaces=hole.faces;
  const rootCenter=center(root),origin=[rootCenter[0]+sign*.035,rootCenter[1]+.008,rootCenter[2]-.018],N=144,R=112;
  let prev=root;
  const path=t=>{
   const reach=.13*(1-Math.exp(-t*9))+.085*Math.sin(t*TAU*1.25)+.145*Math.pow(t,6);
   return [origin[0]+sign*reach,origin[1]-2.03*t+.095*Math.sin(Math.PI*t)*Math.exp(-t*7)+.095*Math.pow(t,12),origin[2]-.19*Math.sin(Math.PI*t*.75)-.09*Math.sin(t*TAU*1.1)+.08*Math.pow(t,8)];
  };
  let phase=0,orientation=1;
  for(let r=1;r<=R;r++){
   const t=r/(R+1),mid=path(t),a0=path(Math.max(0,t-.004)),a1=path(Math.min(1,t+.004));
   const dx=a1[0]-a0[0],dy=a1[1]-a0[1],dz=a1[2]-a0[2],len=Math.hypot(dx,dy,dz)||1;
   const tangent=[dx/len,dy/len,dz/len],sideLen=Math.hypot(dx,dy)||1,u=[-dy/sideLen,dx/sideLen,0];
   const w=[tangent[1]*u[2]-tangent[2]*u[1],tangent[2]*u[0]-tangent[0]*u[2],tangent[0]*u[1]-tangent[1]*u[0]];
   const tie=1-.31*Math.exp(-Math.pow((t-.085)/.043,2));
   const width=(.165+.095*Math.sin(Math.PI*Math.min(1,t*1.42))+.022*Math.sin(t*TAU*2+.4))*tie*Math.pow(1-t,.40);
   const depth=width*(.83+.09*Math.sin(t*TAU));
   const point=a=>{const flow=a+.20*Math.sin(t*TAU)+.12*Math.sin(3*a+t*5),lock=.5+.5*Math.cos(6*flow+2.8*t);
    const groove=1+.21*Math.pow(lock,2)-.085+.036*Math.cos(17*flow-3*t)+.018*Math.cos(37*flow+5*t);
    return mid.map((v,k)=>v+groove*(u[k]*width*Math.cos(a)+w[k]*depth*Math.sin(a)));};
   if(r===1){
    const rr=sample(root,N);let best=Infinity;
    for(const dir of [-1,1])for(let k=0;k<N;k++){let e=0;for(let q=0;q<N;q++){const b=point((k+dir*q)*TAU/N);e+=distance(rr[q],b)**2;}if(e<best){best=e;phase=k*TAU/N;orientation=dir;}}
   }
   const rootSample=sample(root,N),blend=Math.min(1,t/.068),ease=blend*blend*(3-2*blend);
   const ring=Array.from({length:N},(_,q)=>{const v=point(phase+orientation*q*TAU/N);return append(v.map((x,k)=>rootSample[q][k]*(1-ease)+x*ease),group);});
   stitch(hairFaces,prev,ring);prev=ring;
  }
  const tip=append(path(1),group);for(let k=0;k<prev.length;k++)hairFaces.push([prev[(k+1)%prev.length],prev[k],tip]);
  // Ruffled fabric scrunchie around the high tie, followed by a small
  // three-dimensional bat ornament on its outward/front-facing surface.
  const ag=8,tc=.085,at=path(tc),T=48,M=16,scr=[];
  const p0=path(tc-.005),p1=path(tc+.005),d=p1.map((v,k)=>v-p0[k]),l=Math.hypot(...d),axis=d.map(v=>v/l),ul=Math.hypot(d[0],d[1]),su=[-d[1]/ul,d[0]/ul,0],sv=[axis[1]*su[2]-axis[2]*su[1],axis[2]*su[0]-axis[0]*su[2],axis[0]*su[1]-axis[1]*su[0]];
  for(let i=0;i<T;i++){
   const a=i*TAU/T,ring=[];const pleat=.012*Math.sin(12*a)+.006*Math.sin(24*a+.7);
   for(let j=0;j<M;j++){const b=j*TAU/M,rad=.126+(.035+pleat)*Math.cos(b),axial=(.045+pleat*.55)*Math.sin(b);ring.push(append(at.map((v,k)=>v+rad*(su[k]*Math.cos(a)+sv[k]*Math.sin(a))+axis[k]*axial),ag));}
   scr.push(ring);
  }
  for(let i=0;i<T;i++)stitch(hairFaces,scr[i],scr[(i+1)%T]);
  // .228: retain the red fabric band; omit all bat ornament geometry.

 }
 for(const face of hairFaces)bridges.push(face);for(const face of lockFaces)bridges.push(face);
 // .214: align the complete head to the measured donor neck, then sculpt a
 // fresh petite neck. All head and hair vertices retain their relative shape.
 const jc=center(jawRim);
 // Seat the jaw directly on the intact Harley neck, with a small overlap.
 const headShift=[neck.cx-jc[0]*.34,neck.top-.004-(.535+(jc[1]+.37)*.34),neck.cz-(jc[2]*.34-.018)];
 // Sculpt rear crown and side roots without moving the face-facing vertices.
 const ss=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 let crownMoved=0;
 for(let i=0;i<verts.length;i++){const v=verts[i];if(tag[i]===0){const [x,y,z]=v;
 // New crown geometry is final; do not distort it with the old crown correction.
 }v[0]+=headShift[0]/.34;v[1]+=headShift[1]/.34;v[2]+=headShift[2]/.34;}
 const hairPaintEnd=verts.length;
 // Neck isolation: no donor-to-jaw bridge or jaw reshaping.
 cap(jaw.faces,jawRim,0);
 const base=[];
 faces[0]=jaw.faces;
 const all=faces.flat().concat(bridges),used=new Map(),positions=[],groups=[],paint=[],indices=[];
 for(const tri of all)for(const old of tri){if(!used.has(old)){used.set(old,groups.length);positions.push(...verts[old]);groups.push(tag[old]);paint.push(batPaint.get(old)??(tag[old]===8?2:old>=hairPaintStart&&old<hairPaintEnd?1:0));}indices.push(used.get(old));}
 const edgeCounts=new Map();for(let i=0;i<indices.length;i+=3){for(let k=0;k<3;k++){const a=indices[i+k],b=indices[i+(k+1)%3],key=a<b?a+":"+b:b+":"+a;edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}}
 const seam=base.map(i=>used.get(i)),seamEdges=new Set(seam.map((a,k)=>{const b=seam[(k+1)%seam.length];return a<b?a+":"+b:b+":"+a;}));
 if(positions.some(v=>!Number.isFinite(v))||indices.some(i=>i>=groups.length)||[...edgeCounts].some(([k,n])=>n!==(seamEdges.has(k)?1:2)))throw Error("Invalid sculpt geometry");
 return {positions:new Float32Array(positions),indices:new Uint32Array(indices),groups,paint,headShift,seam,crownMoved,jawOpening:jawRim.map(i=>[verts[i][0]*.34,.535+(verts[i][1]+.37)*.34,verts[i][2]*.34-.018])};
}
function buildVictoriaRig(donor,head){
  const {json:j,bin}=readRigGLB(donor),raw=readRigGLB(head);
  const body=j.meshes[0].primitives.find(p=>j.materials[p.material]?.name==='Fitted body skin');
  const source=raw.json.meshes?.[0]?.primitives?.[0];
  const joint=j.skins[0].joints.findIndex(i=>j.nodes[i].name==='Head');
  if(!body||!source||joint<0)throw Error('Victoria requires the Harley rig and head sculpt');
  const read=(id,Type,width)=>{
    const a=raw.json.accessors[id],v=raw.json.bufferViews[a.bufferView],n=Type.BYTES_PER_ELEMENT;
    if(a.sparse)throw Error('Unsupported sculpt accessor');
    const offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||width*n,out=new Type(a.count*width);
    for(let i=0;i<a.count;i++)out.set(new Type(raw.bin.buffer,raw.bin.byteOffset+offset+i*stride,width),i*width);
    return out;
  };
  const p=read(source.attributes.POSITION,Float32Array,3);
  // Preserve the approved full-detail Victoria face and long pigtail topology.
  const ia=raw.json.accessors[source.indices],idx=read(source.indices,ia.componentType===5125?Uint32Array:ia.componentType===5123?Uint16Array:Uint8Array,1);
  if(p.length/3<12000||idx.length%3!==0||idx.some(i=>i>=p.length/3))throw Error('Victoria full-detail sculpt is required');
  // .209: retain the approved facial sculpt. Fair only the obsolete low side
  // locks and the new pigtail attachment zones, never the eyes, mouth or nose.
  const approvedLayout=p.length/3===34404;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const jointByName=name=>j.skins[0].joints.findIndex(i=>j.nodes[i].name===name);
  const neckJoint=jointByName('Neck');
  const chainFor=side=>['Hair.','HairMid.','HairTip.'].map(n=>jointByName(n+side));
  const chains={R:chainFor('R'),L:chainFor('L')};
  if(neckJoint<0||Object.values(chains).some(c=>c.some(k=>k<0)))throw Error('Victoria hair and neck joints missing');
  const pa=j.accessors[body.attributes.POSITION];
  if(!approvedLayout)throw Error('Chloe approved sculpt required');
  const donorCut=copyHarleyNeck(j,bin,body);
  const rim=donorCut.rim.map(i=>donorCut.pos[i]),bounds=k=>[Math.min(...rim.map(v=>v[k])),Math.max(...rim.map(v=>v[k]))];
  const xb=bounds(0),yb=bounds(1),zb=bounds(2);
  const neck={cx:(xb[0]+xb[1])/2,cz:(zb[0]+zb[1])/2,top:yb[1],y:(yb[0]+yb[1])/2,rim};
  const sculpt=sculptVictoriaTopology(p,idx,neck);
  const P=new Float32Array(sculpt.positions.length),C=new Float32Array(sculpt.groups.length*4);
  const weights=new Float32Array(sculpt.groups.length*4),joints=new Uint16Array(weights.length),UV=new Float32Array(sculpt.groups.length*2);
  // .227: high-resolution surface texture for facial details. Vertex
  // colors only separate the skin, hair, cloth and solid-white accessories.
  const linear=n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);};
  const rgb=(r,g,b)=>[linear(r),linear(g),linear(b),1];
  const skin=rgb(241,231,235),hair=rgb(25,24,33),hairLight=rgb(48,48,61),band=rgb(183,25,49),bat=rgb(250,248,245);
  const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
  const unshift=(x,y,z)=>[x-(sculpt.headShift?.[0]||0)/.34+.026,y-(sculpt.headShift?.[1]||0)/.34,z-(sculpt.headShift?.[2]||0)/.34];
  const oldHair=(X,Y,Z)=>{const A=Math.abs(X);return (Z<.075&&Y>-.24)||(A>.385&&Y>.24)||(Y>.60&&Z<.51)||(A>.30&&Y>.48&&Z<.45)||(A>.34&&Y<.15&&Z<.27);};
  const palette=(v,x,y,z)=>{
   const role=sculpt.paint[v],g=sculpt.groups[v];
   if(role===2)return band;if(role===3||role===4)return bat;
   if(role===1)return mix(hair,hairLight,.22+.18*(.5+.5*Math.sin(16*x+9*y+5*z)));
   if(g===7)return skin;
   const [X,Y,Z]=unshift(x,y,z);
   return oldHair(X,Y,Z)?hair:skin;
  };
  const facialUV=(v,x,y,z)=>{
   const [X,Y,Z]=unshift(x,y,z);
   if(sculpt.paint[v]!==0||sculpt.groups[v]===7||Z<.245||oldHair(X,Y,Z))return [.995,.995];
   return [Math.max(.005,Math.min(.955,(X+.60)/1.20*.96)),Math.max(.005,Math.min(.955,(.85-Y)/1.30*.96))];
  };
  // Texture is a white multiplier outside each accurately bounded feature.
  // Every pixel is independent of the original coarse facial triangulation.
  const makeFaceTexture=()=>{
    const N=1024,canvas=document.createElement('canvas');canvas.width=canvas.height=N;
    const ctx=canvas.getContext('2d'),im=ctx.createImageData(N,N),D=im.data;
    const clamp=t=>Math.max(0,Math.min(1,t)),ss=t=>{t=clamp(t);return t*t*(3-2*t);};
    const mask=(d,w)=>1-ss((d-1+w)/(2*w));
    const gauss=(x,y,rx,ry)=>Math.exp(-((x/rx)**2+(y/ry)**2));
    const freckles=[];let seed=71;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let k=0;k<68;k++){const side=k%2?1:-1;freckles.push([side*(.055+.25*rand()),.105+.045*(rand()-.5)-.08*rand(),.0023+.0027*rand(),.13+.12*rand()]);}
    for(let py=0;py<N;py++)for(let px=0;px<N;px++){
      const i=(py*N+px)*4,X=px/(N*.96)*1.2-.60,Y=.85-py/(N*.96)*1.30,A=Math.abs(X);
      let c=[255,255,255];
      const tint=(t,r,g,b)=>{t=clamp(t);c[0]+=(r-c[0])*t;c[1]+=(g-c[1])*t;c[2]+=(b-c[2])*t;};
      if(px<N*.96&&py<N*.96){
        const cheek=gauss(A-.254,Y-.095,.105,.062),nose=gauss(X,Y-.014,.059,.048);
        tint(.24*cheek+.12*nose,244,180,190);
        if(Y>.025&&Y<.155&&A<.33)for(const [fx,fy,r,a] of freckles){const d=((X-fx)/r)**2+((Y-fy)/r)**2;if(d<2)tint(a*Math.exp(-d*1.4),161,108,115);}
        // Eye mask follows the sculpted almond rim; the iris is entirely
        // inside the sclera, with small pupils and a pinpoint catchlight.
        const ex=A-.227,ey=Y-.260,tilt=ey-.065*ex;
        const ed=Math.hypot(ex/.137,tilt/.104),eye=mask(ed,.032);
        if(ed<1.05){
          tint(eye,250,254,254);
          const id=Math.hypot((ex+.004)/.069,(ey+.002)/.076);
          const ring=mask(id,.035)*eye;
          const radial=.5+.5*Math.cos(Math.atan2(ey+.002,ex+.004)*21+id*17);
          const edge=ss((id-.72)/.28);
          tint(ring,73-29*edge+9*radial,147-54*edge+8*radial,159-47*edge+7*radial);
          tint(mask(id/.48,.075)*eye,16,22,31);
          tint(gauss(ex+.027,ey-.032,.010,.012)*eye,255,255,255);
          const lash=gauss(ed-1,0,.028,1)*ss((ey+.018)/.09);
          tint(.76*lash,49,39,49);
        }
        const bx=(A-.219)/.137,arch=.433+.027*(1-bx*bx)+.011*bx;
        if(Math.abs(bx)<1){const w=.0135*Math.pow(1-bx*bx,.55);tint(.89*mask(Math.abs(Y-arch)/Math.max(w,.0001),.17),48,41,50);}
        const mx=A/.168,smile=-.073+.050*mx*mx;
        if(mx<1){
          const dy=Y-smile,w=.017*Math.pow(1-mx*mx,.62);
          const lip=mask(Math.abs(dy)/Math.max(w,.0001),.20);
          tint(lip*.83,184,66,91);
          tint(lip*.28*gauss(X,dy+.006,.11,.009),236,144,160);
          tint(.32*gauss(dy,0,.0028,1)*Math.pow(1-mx*mx,.5),113,40,63);
        }
      }
      D[i]=Math.round(c[0]);D[i+1]=Math.round(c[1]);D[i+2]=Math.round(c[2]);D[i+3]=255;
    }
    ctx.putImageData(im,0,0);const raw=atob(canvas.toDataURL('image/png').split(',')[1]);
    return Uint8Array.from(raw,c=>c.charCodeAt(0));
  };
  for(let v=0;v<sculpt.groups.length;v++){
    const i=v*3,x=sculpt.positions[i],y=sculpt.positions[i+1],z=sculpt.positions[i+2],g=sculpt.groups[v];
    P[i]=x*.34;P[i+1]=.535+(y+.37)*.34;P[i+2]=z*.34-.018;
    C.set(palette(v,x,y,z),v*4);UV.set(facialUV(v,x,y,z),v*2);
    let a=joint,b=joint,t=0;
    if(g===7){a=neckJoint;b=joint;t=smooth((P[i+1]-neck.y)/.038);}
    else if(g>0&&g!==8){
      const [root,mid,tip]=chains[g<=3?'R':'L'];
      const originalY=y-(sculpt.headShift?.[1]||0)/.34;
      if(originalY>-.20){a=joint;b=root;t=smooth((.41-originalY)/.61);}
      else if(originalY>-.94){a=root;b=mid;t=smooth((-.20-originalY)/.74);}
      else {a=mid;b=tip;t=smooth((-.94-originalY)/.62);}
    }
    joints[v*4]=a;joints[v*4+1]=b;weights[v*4]=1-t;weights[v*4+1]=t;
  }
  // Shared indices along the seam; no overlapping cap or duplicated ring.
 // Discard the previous combined body completely. The new head primitive
 // contains only the head and hair; the complete donor body is copied separately.
 if(sculpt.groups.includes(7))throw Error('Unexpected generated neck');
 const pos=P,colors=C,indices=sculpt.indices,normals=new Float32Array(P.length),mergedJoints=joints,mergedWeights=weights,uvList=UV;
 const seamIds=new Set();
  B.VertexData.ComputeNormals(pos,indices,normals);
  const chunks=[{at:0,bytes:bin}];let end=bin.length;
  function add(array,type,componentType,width,bounds=false){
    const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    end=(end+3)&~3;const at=end;end+=bytes.length;chunks.push({at,bytes});
    const bufferView=j.bufferViews.push({buffer:0,byteOffset:at,byteLength:bytes.length})-1;
    const a={bufferView,componentType,type,count:array.length/width};
    if(bounds){a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity);for(let i=0;i<array.length;i++){const k=i%width;a.min[k]=Math.min(a.min[k],array[i]);a.max[k]=Math.max(a.max[k],array[i]);}}
    return j.accessors.push(a)-1;
  }
  // Rebind the actual three hair pivots to the center of Victoria's sculpted tails.
  // Harley's original pivots are far outside these lower-back pigtails.
  if(approvedLayout){
    const sk=j.skins[0],ma=j.accessors[sk.inverseBindMatrices],mv=j.bufferViews[ma.bufferView];
    const start=(mv.byteOffset||0)+(ma.byteOffset||0);
    if(ma.componentType!==5126||ma.type!=='MAT4'||(mv.byteStride&&mv.byteStride!==64))throw Error('Unsupported Victoria bind matrices');
    const inverse=new Float32Array(bin.slice(start,start+ma.count*64).buffer);
    const headWorld=[-inverse[joint*16+12],-inverse[joint*16+13],-inverse[joint*16+14]];
    for(const side of ['R','L']){
      let parent=headWorld;
      const range=side==='R'?[15448,24926]:[24926,p.length/3];
      const targets=[.41,-.20,-.94];
      for(let k=0;k<3;k++){
        let world=[0,0,0],count=0;
        for(let v=0;v<sculpt.groups.length;v++){
          if(sculpt.groups[v] !== (side==='R'?1:4) || Math.abs(sculpt.positions[v*3+1]-(targets[k]+(sculpt.headShift?.[1]||0)/.34))>.065)continue;
          world[0]+=P[v*3];world[1]+=P[v*3+1];world[2]+=P[v*3+2];count++;
        }
        if(!count)throw Error('Victoria tail cross-section missing');
        world=world.map(x=>x/count);
        const ji=chains[side][k],node=j.nodes[sk.joints[ji]];
        node.translation=world.map((x,a)=>x-parent[a]);
        inverse.set(world.map(x=>-x),ji*16+12);
        parent=world;
      }
    }
    sk.inverseBindMatrices=add(inverse,'MAT4',5126,16);
  }
  const imageBytes=makeFaceTexture();end=(end+3)&~3;const textureAt=end;end+=imageBytes.length;chunks.push({at:textureAt,bytes:imageBytes});
  const textureView=j.bufferViews.push({buffer:0,byteOffset:textureAt,byteLength:imageBytes.length})-1;
  j.images??=[];j.textures??=[];j.samplers??=[];
  const imageIndex=j.images.push({bufferView:textureView,mimeType:'image/png',name:'Chloe facial detail .227'})-1;
  const sampler=j.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071})-1;
  const texture=j.textures.push({source:imageIndex,sampler})-1;
  const face=j.materials.push({name:'Victoria original full-detail clay sculpt',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],baseColorTexture:{index:texture,texCoord:0},metallicFactor:0,roughnessFactor:.64}})-1;
  const suit=j.materials.push({name:'Victoria crimson and midnight vampire suit',doubleSided:true,alphaMode:'OPAQUE',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.75}})-1;
  const clothes={...body,attributes:{...body.attributes},material:suit};
  // Neutral opaque sculpt-stage outfit, with no colored collar or trim.
  
  const costumeColors=new Float32Array(pa.count*4);
  for(let i=0;i<pa.count;i++)costumeColors.set([.70,.70,.70,1],i*4);
  clothes.attributes.COLOR_0=add(costumeColors,'VEC4',5126,4);delete clothes.targets;
  j.meshes[0].primitives=[];
  const duplicateHarleyBody={...body,attributes:{...body.attributes}};
  j.meshes[0].primitives=[duplicateHarleyBody,{attributes:{POSITION:add(pos,'VEC3',5126,3,true),NORMAL:add(normals,'VEC3',5126,3),COLOR_0:add(colors,'VEC4',5126,4),TEXCOORD_0:add(new Float32Array(uvList),'VEC2',5126,2),JOINTS_0:add(mergedJoints,'VEC4',5123,4),WEIGHTS_0:add(mergedWeights,'VEC4',5126,4)},indices:add(indices,'SCALAR',5125,1),material:face}];
  delete j.meshes[0].weights;
  j.extras={...j.extras,victoria:true,chloeBody237:{source:'Complete Harley donor body with upper neck rim aligned to Chloe jaw; no new faces',customNeckVertices:0,headShift:sculpt.headShift||null,neckBase:neck.y,bodyTop:neck.top,neckVertices:sculpt.groups.filter(g=>g===7).length,weldedRim:seamIds.size,crownMoved:sculpt.crownMoved,mergedVertices:pos.length/3}};
  const bytes=new Uint8Array(end);for(const item of chunks)bytes.set(item.bytes,item.at);
  j.buffers[0].byteLength=end;return encodeRigGLB(j,bytes).buffer;
}
