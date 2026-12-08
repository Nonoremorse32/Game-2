// Game 2 .152: offline physical surface correction. No color/material edits.
// Fit local quadratic patches on connected geometry, with feathered boundaries.
export function fairHarleyPosterior(input) {
 const b=Buffer.from(input),l=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+l).toString('utf8'));
 if(j.extras?.posteriorFairingRevision===187)return b;
 if(j.extras?.sculptRevision!==37)throw Error('Unexpected Harley sculpt revision');
 const bin=Buffer.from(b.subarray(28+l)),original=Buffer.from(bin),d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 const p=j.meshes[0].primitives.find(p=>j.materials[p.material]?.name==='Fitted body skin');
 function A(id){let a=j.accessors[id],v=j.bufferViews[a.bufferView],sz={5121:1,5123:2,5125:4,5126:4}[a.componentType],w={VEC3:3,VEC4:4,SCALAR:1,VEC2:2}[a.type],off=(v.byteOffset||0)+(a.byteOffset||0),st=v.byteStride||w*sz;return {a,off,st,w,sz,get(i,k=0){let o=off+i*st+k*sz;return a.componentType===5126?d.getFloat32(o,true):a.componentType===5125?d.getUint32(o,true):a.componentType===5123?d.getUint16(o,true):d.getUint8(o)},set(i,k,x){d.setFloat32(off+i*st+k*sz,x,true)}}}
 const P=A(p.attributes.POSITION),N=A(p.attributes.NORMAL),J=A(p.attributes.JOINTS_0),W=A(p.attributes.WEIGHTS_0),I=A(p.indices),names=j.skins[0].joints.map(i=>j.nodes[i].name);
 const plus=(a,b)=>a.map((x,k)=>x+b[k]),sub=(a,b)=>a.map((x,k)=>x-b[k]),mul=(a,t)=>a.map(x=>x*t),dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(...a),unit=a=>mul(a,1/Math.max(len(a),1e-15)),smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)},band=(x,a,b,f)=>smooth((x-a)/f)*smooth((b-x)/f);
 const lookup=new Map(),pts=[],members=[],ids=new Uint32Array(P.a.count);
 for(let i=0;i<P.a.count;i++){let v=[P.get(i,0),P.get(i,1),P.get(i,2)],key=v.map(x=>Math.round(x*1e6)).join(':');if(!lookup.has(key)){lookup.set(key,pts.length);pts.push(v);members.push([])}ids[i]=lookup.get(key);members[ids[i]].push(i)}
 let adj=pts.map(()=>new Set()),faces=[];for(let i=0;i<I.a.count;i+=3){let f=[ids[I.get(i)],ids[I.get(i+1)],ids[I.get(i+2)]];if(new Set(f).size!==3)continue;faces.push(f);for(let k=0;k<3;k++){adj[f[k]].add(f[(k+1)%3]);adj[f[k]].add(f[(k+2)%3])}}
 function normals(q){let n=q.map(()=>[0,0,0]);for(let [a,b,c] of faces){let v=cross(sub(q[b],q[a]),sub(q[c],q[a]));for(let k of [a,b,c])n[k]=plus(n[k],v)}return n.map(unit)}
 const n0=normals(pts);
 const weights=pts.map(([x,y,z],i)=>{let w=0;for(let v of members[i])for(let k=0;k<4;k++)if(/^(Pelvis|Thigh|HipSoft)/.test(names[J.get(v,k)]||''))w+=W.get(v,k)/members[i].length;return smooth((w-.12)/.55)*band(y,-.235,.19,.065)*smooth((-.035-z)/.055)*smooth((Math.abs(x+.008)-.012)/.026)*smooth((.225-Math.abs(x+.008))/.055)*smooth((-n0[i][2]+.05)/.45)});
 const targets=weights.map((w,i)=>w>.005?i:-1).filter(i=>i>=0);if(targets.length<300)throw Error('Too few vertices');
 const R=.048,near=new Map();
 for(let i of targets){let seen=new Set([i]),queue=[i],ns=[];for(let a=0;a<queue.length;a++){for(let k of adj[queue[a]]){if(seen.has(k))continue;seen.add(k);if(len(sub(pts[k],pts[i]))>R)continue;queue.push(k);if(dot(n0[i],n0[k])>.24)ns.push(k)}}near.set(i,ns)}
 function solve(A,b){let m=A.map((r,i)=>[...r,b[i]]);for(let k=0;k<6;k++){let max=k;for(let q=k+1;q<6;q++)if(Math.abs(m[q][k])>Math.abs(m[max][k]))max=q;[m[max],m[k]]=[m[k],m[max]];let f=m[k][k];if(Math.abs(f)<1e-9)return null;for(let q=k;q<=6;q++)m[k][q]/=f;for(let i=0;i<6;i++)if(i!==k){let t=m[i][k];for(let q=k;q<=6;q++)m[i][q]-=t*m[k][q]}}return m.map(r=>r[6])}
 function residual(i,q,n){let nn=n[i],t=unit(cross(Math.abs(nn[1])<.85?[0,1,0]:[1,0,0],nn)),u=cross(nn,t),M=Array.from({length:6},()=>Array(6).fill(0)),rhs=Array(6).fill(0),count=0;for(let k of near.get(i)){let v=sub(q[k],q[i]),r=len(v)/R;if(r>=1.15)continue;let a=dot(v,t)/R,b=dot(v,u)/R,z=dot(v,nn),w=(1-Math.min(.999,r/1.15)**2)**2*Math.max(0,dot(nn,n[k]));let f=[1,a,b,a*a,a*b,b*b];for(let m=0;m<6;m++){rhs[m]+=w*f[m]*z;for(let l=0;l<6;l++)M[m][l]+=w*f[m]*f[l]}count++}if(count<12)return 0;for(let k=1;k<6;k++)M[k][k]+=.0003;return solve(M,rhs)?.[0]||0}
 let q=pts.map(v=>v.slice());function rough(q){let n=normals(q);return Math.sqrt(targets.reduce((s,i)=>s+weights[i]*residual(i,q,n)**2,0)/targets.reduce((s,i)=>s+weights[i],0))}
 const before=rough(q),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 for(let pass=0;pass<5;pass++){let n=normals(q),delta=targets.map(i=>clamp(residual(i,q,n),-.009,.009)*weights[i]*.82),mean=[0,0],ww=[0,0];targets.forEach((i,k)=>{let s=pts[i][0]+.008<0?0:1;mean[s]+=delta[k];ww[s]+=weights[i]});let next=q.map(v=>v.slice());targets.forEach((i,k)=>{let s=pts[i][0]+.008<0?0:1,dd=delta[k]-weights[i]*mean[s]/Math.max(ww[s],1);let v=plus(q[i],mul(n[i],dd)),diff=sub(v,pts[i]);let cap=.018*weights[i];next[i]=plus(pts[i],mul(diff,Math.min(1,cap/Math.max(len(diff),1e-15))))});q=next}
 const faceCross=(p,f)=>cross(sub(p[f[1]],p[f[0]]),sub(p[f[2]],p[f[0]]));let bad=0;
 for(let t=0;t<12;t++){let unsafe=new Set();for(let f of faces){if(!f.some(i=>weights[i]>.005))continue;let a=faceCross(pts,f),c=faceCross(q,f);if(len(a)>1e-10&&(dot(a,c)<.20*dot(a,a)||len(c)<.25*len(a)))for(let i of f)if(weights[i]>.005)unsafe.add(i)}bad=unsafe.size;if(!bad)break;for(let i of unsafe)q[i]=plus(pts[i],mul(sub(q[i],pts[i]),.45))}
 if(bad)throw Error('Geometry quality gate failed: '+bad);
 const after=rough(q),moved=targets.filter(i=>len(sub(q[i],pts[i]))>1e-6),max=Math.max(...moved.map(i=>len(sub(q[i],pts[i])))),rms=Math.sqrt(moved.reduce((s,i)=>s+len(sub(q[i],pts[i]))**2,0)/moved.length);if(!(after<before*.94&&moved.length>250&&max<=.0181))throw Error(JSON.stringify({before,after,moved:moved.length,max}));
 // Restore a shallow center contour through actual vertex displacement only.
 const preCrease=q.map(v=>v.slice()), crease=new Map();
 for(let i=0;i<q.length;i++){
   const [x,y,z]=preCrease[i], side=Math.abs(x+.008);
   const w=(1-smooth(side/.021))*band(y,-.205,.145,.065)*smooth((-.045-z)/.045)*smooth((-n0[i][2]+.25)/.50);
   if(w>.005){crease.set(i,.005*w);q[i][2]+=.005*w;}
 }
 // Reject any local face inversion or excessive compression before export.
 for(let pass=0;pass<12;pass++){
   const unsafe=new Set();
   for(const face of faces){
     if(!face.some(i=>crease.has(i)))continue;
     const a=faceCross(preCrease,face),b=faceCross(q,face);
     if(len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a)))
       for(const i of face)if(crease.has(i))unsafe.add(i);
   }
   if(!unsafe.size)break;
   for(const i of unsafe)q[i][2]=preCrease[i][2]+.4*(q[i][2]-preCrease[i][2]);
 }
 for(const face of faces){
   if(!face.some(i=>crease.has(i)))continue;
   const a=faceCross(preCrease,face),b=faceCross(q,face);
   if(len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a)))throw Error('Center contour quality gate failed');
 }
 for(const i of crease.keys())if(len(sub(q[i],preCrease[i]))>1e-6&&!moved.includes(i))moved.push(i);
 console.log(JSON.stringify({centerContour153:{vertices:crease.size,maxDepth:.005}}));
 // Second geometry-only regional fairing; preserve the center contour and small joints.
 const base=q.map(v=>v.slice()), baseNormals=normals(base);
 function jointWeight(i,rx){let w=0;for(const v of members[i])for(let k=0;k<4;k++)if(rx.test(names[J.get(v,k)]||''))w+=W.get(v,k)/members[i].length;return smooth((w-.12)/.55)}
 const regional=base.map(([x,y,z],i)=>{
   const side=Math.abs(x+.008);
   const leg=jointWeight(i,/^(Thigh|Shin)/)*band(y,-.90,-.12,.08);
   const torso=jointWeight(i,/^(Spine|Chest|ChestSoft)/)*band(y,.19,.43,.05)*smooth((side-.095)/.045)*smooth((.235-side)/.04)*smooth((z+.065)/.075);
   const hip=jointWeight(i,/^(Pelvis|Thigh|HipSoft)/)*band(y,-.24,.19,.06)*smooth((-.025-z)/.055)*smooth((side-.023)/.022)*smooth((.245-side)/.045);
   return Math.max(.78*leg,.70*torso,hip);
 });
 const selected=regional.map((w,i)=>w>.015?i:-1).filter(i=>i>=0);
 for(const i of selected){
   const seen=new Set([i]),queue=[i],ns=[];
   for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
     if(seen.has(k))continue;seen.add(k);
     if(len(sub(base[k],base[i]))>R)continue;
     queue.push(k);if(dot(baseNormals[i],baseNormals[k])>.35)ns.push(k);
   }
   near.set(i,ns);
 }
 const regionalRough=v=>{const n=normals(v);return Math.sqrt(selected.reduce((s,i)=>s+regional[i]*residual(i,v,n)**2,0)/Math.max(1,selected.reduce((s,i)=>s+regional[i],0)))};
 const roughBefore=regionalRough(q);
 for(let pass=0;pass<4;pass++){
   const n=normals(q),next=q.map(v=>v.slice());
   for(const i of selected){
     const delta=clamp(residual(i,q,n),-.004,.004)*regional[i]*.67;
     const d=sub(plus(q[i],mul(n[i],delta)),base[i]);
     next[i]=plus(base[i],mul(d,Math.min(1,.007*regional[i]/Math.max(len(d),1e-15))));
   }
   q=next;
 }
 for(let pass=0;pass<12;pass++){
   const unsafe=new Set();
   for(const f of faces){if(!f.some(i=>regional[i]>.015))continue;const a=faceCross(base,f),b=faceCross(q,f);if(len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a)))for(const i of f)if(regional[i]>.015)unsafe.add(i)}
   if(!unsafe.size)break;for(const i of unsafe)q[i]=plus(base[i],mul(sub(q[i],base[i]),.4));
 }
 let unsafeCount=0;for(const f of faces){if(!f.some(i=>regional[i]>.015))continue;const a=faceCross(base,f),b=faceCross(q,f);if(len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a)))unsafeCount++}
 const roughAfter=regionalRough(q);
 if(unsafeCount||!Number.isFinite(roughAfter)||roughAfter>roughBefore)q=base;
 const changed=selected.filter(i=>len(sub(q[i],base[i]))>1e-6);
 const already=new Set(moved);for(const i of changed)if(!already.has(i))moved.push(i);
 console.log(JSON.stringify({regionalFairing154:{selected:selected.length,moved:changed.length,roughBefore,roughAfter,unsafeCount,accepted:q!==base}}));
 // Local seam and surface refinement, using the same physical quadratic fit.
 const touchBase=q.map(v=>v.slice()), touchNormals=normals(touchBase);
 const regionNames=['hipThighTransition','legs','shoulderJoin','upperBack','elbows','waist','ankles'];
 const touchMasks=touchBase.map(([x,y,z],i)=>{
   const side=Math.abs(x+.008);
   const hip=jointWeight(i,/^(Pelvis|Thigh|HipSoft)/)*band(y,-.38,-.065,.07)*smooth((-.008-z)/.06)*smooth((side-.024)/.035);
   const leg=jointWeight(i,/^(Thigh|Shin)/)*band(y,-.88,-.17,.07);
   const shoulder=jointWeight(i,/^(Spine|Chest|Shoulder|UpperArm|Neck)/)*band(y,.32,.535,.045)*smooth((side-.085)/.05)*smooth((.28-side)/.055);
   const back=jointWeight(i,/^(Spine|Chest|Neck)/)*band(y,.22,.48,.065)*smooth((-.015-z)/.07);
   const elbow=jointWeight(i,/^(UpperArm|Forearm)/)*band(y,.12,.35,.055);
   const waist=jointWeight(i,/^(Pelvis|Spine)/)*band(y,.015,.22,.045)*smooth((side-.065)/.045)*smooth((z+.055)/.09);
   const ankle=jointWeight(i,/^(Shin|Foot)/)*band(y,-.96,-.70,.045);
   return [hip,leg,shoulder,.65*back,.65*elbow,.65*waist,.62*ankle];
 });
 const touch=touchMasks.map(w=>Math.max(...w)), chosen=touch.map((w,i)=>w>.012?i:-1).filter(i=>i>=0);
 for(const i of chosen){
   const seen=new Set([i]),queue=[i],ns=[];
   for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
     if(seen.has(k))continue;seen.add(k);
     if(len(sub(touchBase[k],touchBase[i]))>R)continue;
     queue.push(k);if(dot(touchNormals[i],touchNormals[k])>.22)ns.push(k);
   }
   near.set(i,ns);
 }
 function touchMetrics(v){
   const n=normals(v),sum=Array(7).fill(0),den=Array(7).fill(0);
   for(const i of chosen){const e=residual(i,v,n)**2;for(let k=0;k<7;k++){sum[k]+=e*touchMasks[i][k];den[k]+=touchMasks[i][k]}}
   return sum.map((s,k)=>Math.sqrt(s/Math.max(1,den[k])));
 }
 const touchBefore=touchMetrics(q);
 for(let pass=0;pass<6;pass++){
   const n=normals(q),next=q.map(v=>v.slice());
   for(const i of chosen){
     const w=touch[i], amount=clamp(residual(i,q,n),-.006,.006)*w*.84;
     const d=sub(plus(q[i],mul(n[i],amount)),touchBase[i]);
     const cap=(.006+.005*Math.max(touchMasks[i][0],touchMasks[i][2]))*w;
     next[i]=plus(touchBase[i],mul(d,Math.min(1,cap/Math.max(len(d),1e-15))));
   }
   q=next;
 }
 const badFace=f=>{const a=faceCross(touchBase,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a))};
 for(let pass=0;pass<14;pass++){
   const unsafe=new Set();
   for(const f of faces)if(f.some(i=>touch[i]>.012)&&badFace(f))for(const i of f)if(touch[i]>.012)unsafe.add(i);
   if(!unsafe.size)break;
   for(const i of unsafe)q[i]=plus(touchBase[i],mul(sub(q[i],touchBase[i]),.35));
 }
 const touchUnsafe=faces.filter(f=>f.some(i=>touch[i]>.012)&&badFace(f)).length;
 const touchAfter=touchMetrics(q);
 if(touchUnsafe||touchAfter.some((v,k)=>!Number.isFinite(v)||v>touchBefore[k]*1.025+1e-8))q=touchBase;
 const touchMoved=chosen.filter(i=>len(sub(q[i],touchBase[i]))>1e-6), prior=new Set(moved);
 for(const i of touchMoved)if(!prior.has(i))moved.push(i);
 console.log(JSON.stringify({touchups155:{regions:regionNames.map((name,k)=>({name,vertices:touchMoved.filter(i=>touchMasks[i][k]>.012).length,before:touchBefore[k],after:q===touchBase?touchBefore[k]:touchAfter[k]})),unsafeFaces:touchUnsafe,accepted:q!==touchBase}}));
 // Shoulder crack treatment: find boundary edges in the welded position mesh,
 // pair close, oppositely directed boundary edges, and make coincident rims.
 const seamBase=q.map(v=>v.slice()), edges=new Map();
 for(const f of faces)for(let k=0;k<3;k++){
   const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;
   const old=edges.get(key);if(old)old.count++;else edges.set(key,{a,b,count:1});
 }
 const isShoulder=i=>{const [x,y]=seamBase[i];return y>.32&&y<.55&&Math.abs(x+.008)>.085&&Math.abs(x+.008)<.29};
 const rim=[...edges.values()].filter(e=>e.count===1&&isShoulder(e.a)&&isShoulder(e.b));
 const pairs=[];
 for(let i=0;i<rim.length;i++)for(let k=i+1;k<rim.length;k++){
   const a=rim[i],b=rim[k];if([a.a,a.b].some(v=>v===b.a||v===b.b))continue;
   const p=seamBase[a.a],r=seamBase[a.b],u=seamBase[b.b],v=seamBase[b.a];
   if(Math.sign(p[0]+.008)!==Math.sign(u[0]+.008))continue;
   const d1=len(sub(p,u)),d2=len(sub(r,v)),la=len(sub(p,r)),lb=len(sub(u,v));
   if(d1>.006||d2>.006||Math.min(la,lb)<1e-6||Math.max(la,lb)>1.8*Math.min(la,lb))continue;
   if(dot(unit(sub(r,p)),unit(sub(v,u)))<.8)continue;
   pairs.push({a,b,cost:d1+d2});
 }
 pairs.sort((a,b)=>a.cost-b.cost);
 const paired=new Map(),usedEdges=new Set();
 for(const {a,b} of pairs){
   if(usedEdges.has(a)||usedEdges.has(b))continue;
   if([[a.a,b.b],[a.b,b.a]].some(([u,v])=>(paired.has(u)&&paired.get(u)!==v)||(paired.has(v)&&paired.get(v)!==u)))continue;
   for(const [u,v] of [[a.a,b.b],[a.b,b.a]]){paired.set(u,v);paired.set(v,u)}
   usedEdges.add(a);usedEdges.add(b);
 }
 for(const [u,v] of paired)if(u<v){const center=mul(plus(seamBase[u],seamBase[v]),.5);q[u]=center.slice();q[v]=center.slice()}
 const seamBad=faces.some(f=>f.some(i=>paired.has(i))&&(()=>{const a=faceCross(seamBase,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a))})());
 if(seamBad){q=seamBase;paired.clear()}
 const movedSet=new Set(moved);
 for(const i of paired.keys())if(!movedSet.has(i))moved.push(i);
 console.log(JSON.stringify({shoulderRim156:{boundaryEdges:rim.length,matchedVertices:paired.size,rejected:seamBad}}));
 // Local outlier removal on the rear hip surface. Keep the established contour
 // and use a connected quadratic fit; never average across the center seam.
 const detailBase=q.map(v=>v.slice()), detailNormals=normals(detailBase);
 const detailWeights=detailBase.map(([x,y,z],i)=>{
   const side=Math.abs(x+.008),right=x<-.008?1:.60;
   return right*jointWeight(i,/^(Pelvis|Thigh|HipSoft)/)*band(y,-.36,.18,.065)*smooth((-.025-z)/.055)*smooth((side-.025)/.03)*smooth((.25-side)/.04);
 });
 const detailTargets=detailWeights.map((w,i)=>w>.02?i:-1).filter(i=>i>=0);
 for(const i of detailTargets){
   const seen=new Set([i]),queue=[i],ns=[];
   for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
     if(seen.has(k))continue;seen.add(k);
     if((detailBase[k][0]+.008)*(detailBase[i][0]+.008)<0||len(sub(detailBase[k],detailBase[i]))>R)continue;
     queue.push(k);if(dot(detailNormals[i],detailNormals[k])>.30)ns.push(k);
   }
   near.set(i,ns);
 }
 const detailError=v=>{const n=normals(v);return Math.sqrt(detailTargets.reduce((s,i)=>s+detailWeights[i]*residual(i,v,n)**2,0)/Math.max(1,detailTargets.reduce((s,i)=>s+detailWeights[i],0)))};
 const detailBefore=detailError(q);
 for(let pass=0;pass<8;pass++){
   const n=normals(q),next=q.map(v=>v.slice());
   for(const i of detailTargets){
     const w=detailWeights[i],r=residual(i,q,n);
     const delta=clamp(r,-.005,.005)*w*.82;
     const d=sub(plus(q[i],mul(n[i],delta)),detailBase[i]);
     next[i]=plus(detailBase[i],mul(d,Math.min(1,.008*w/Math.max(len(d),1e-15))));
   }
   q=next;
 }
 const detailBad=f=>{const a=faceCross(detailBase,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.35*dot(a,a)||len(b)<.35*len(a))};
 for(let pass=0;pass<12;pass++){
   const unsafe=new Set();
   for(const f of faces)if(f.some(i=>detailWeights[i]>.02)&&detailBad(f))for(const i of f)if(detailWeights[i]>.02)unsafe.add(i);
   if(!unsafe.size)break;
   for(const i of unsafe)q[i]=plus(detailBase[i],mul(sub(q[i],detailBase[i]),.4));
 }
 const detailUnsafe=faces.filter(f=>f.some(i=>detailWeights[i]>.02)&&detailBad(f)).length,detailAfter=detailError(q);
 if(detailUnsafe||!Number.isFinite(detailAfter)||detailAfter>detailBefore)q=detailBase;
 const detailMoved=detailTargets.filter(i=>len(sub(q[i],detailBase[i]))>1e-6),known=new Set(moved);
 for(const i of detailMoved)if(!known.has(i))moved.push(i);
 console.log(JSON.stringify({localSurface157:{moved:detailMoved.length,before:detailBefore,after:q===detailBase?detailBefore:detailAfter,unsafeFaces:detailUnsafe,accepted:q!==detailBase}}));
 // Small anatomical surface refinements, retaining toe silhouettes and joint positions.
 const anatomyBase=q.map(v=>v.slice()), anatomyNormals=normals(anatomyBase);
 const masks=anatomyBase.map(([x,y,z],i)=>{
   const side=Math.abs(x+.008);
   const feet=jointWeight(i,/^(Foot|Toe)/)*band(y,-1.08,-.76,.035)*(.55+.45*smooth((anatomyNormals[i][1]+.3)/.8));
   const collar=jointWeight(i,/^(Spine|Neck|Chest|UpperArm)/)*band(y,.405,.535,.025)*band(side,.025,.175,.035)*smooth((z+.025)/.055);
   const ribs=jointWeight(i,/^(Spine|Chest)/)*band(y,.12,.285,.035)*band(side,.09,.20,.04)*smooth((z+.035)/.055);
   return [feet,collar,ribs];
 });
 const anatomyWeight=masks.map(w=>Math.max(...w)), anatomyTargets=anatomyWeight.map((w,i)=>w>.015?i:-1).filter(i=>i>=0);
 for(const i of anatomyTargets){
   const seen=new Set([i]),queue=[i],ns=[];
   const radius=masks[i][0]>.015?.024:R;
   for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
     if(seen.has(k))continue;seen.add(k);
     if(len(sub(anatomyBase[k],anatomyBase[i]))>radius)continue;
     queue.push(k);if(dot(anatomyNormals[i],anatomyNormals[k])>.45)ns.push(k);
   }
   near.set(i,ns);
 }
 for(let pass=0;pass<4;pass++){
   const n=normals(q),next=q.map(v=>v.slice());
   for(const i of anatomyTargets){
     const w=anatomyWeight[i],r=residual(i,q,n);
     const d=sub(plus(q[i],mul(n[i],clamp(r,-.003,.003)*w*.65)),anatomyBase[i]);
     next[i]=plus(anatomyBase[i],mul(d,Math.min(1,.0035*w/Math.max(len(d),1e-15))));
   }
   q=next;
 }
 // Low-relief collarbone and rib-cage contours, entirely in vertex positions.
 for(const i of anatomyTargets){
   const [x,y,z]=anatomyBase[i],side=Math.abs(x+.008),[,collar,ribs]=masks[i];
   const clavicleY=.475-.13*(side-.06);
   const ridge=Math.exp(-(((y-clavicleY)/.013)**2));
   const ribY=.20+.12*(side-.12),ribWave=Math.exp(-(((y-ribY)/.018)**2))+.50*Math.exp(-(((y-ribY+.034)/.015)**2));
   const amount=.0028*collar*ridge+.0013*ribs*ribWave;
   q[i]=plus(q[i],mul(anatomyNormals[i],amount));
 }
 const anatomyBad=f=>{const a=faceCross(anatomyBase,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.40*dot(a,a)||len(b)<.40*len(a))};
 for(let pass=0;pass<14;pass++){
   const unsafe=new Set();
   for(const f of faces)if(f.some(i=>anatomyWeight[i]>.015)&&anatomyBad(f))for(const i of f)if(anatomyWeight[i]>.015)unsafe.add(i);
   if(!unsafe.size)break;
   for(const i of unsafe)q[i]=plus(anatomyBase[i],mul(sub(q[i],anatomyBase[i]),.35));
 }
 const anatomyUnsafe=faces.filter(f=>f.some(i=>anatomyWeight[i]>.015)&&anatomyBad(f)).length;
 if(anatomyUnsafe)q=anatomyBase;
 const anatomyMoved=anatomyTargets.filter(i=>len(sub(q[i],anatomyBase[i]))>1e-6),existing=new Set(moved);
 for(const i of anatomyMoved)if(!existing.has(i))moved.push(i);
 console.log(JSON.stringify({anatomy162:{feet:anatomyMoved.filter(i=>masks[i][0]>.015).length,collar:anatomyMoved.filter(i=>masks[i][1]>.015).length,ribs:anatomyMoved.filter(i=>masks[i][2]>.015).length,unsafeFaces:anatomyUnsafe,accepted:q!==anatomyBase}}));
 // Rear-leg wrinkle fairing: move welded vertices, not textures or
 // lighting. Preserve the silhouette and the natural knee articulation.
 const legBase=q.map(v=>v.slice()),legNormals=normals(legBase);
 const legMask=legBase.map(([x,y,z],i)=>jointWeight(i,/^(Thigh|Shin)/)*band(y,-.91,-.19,.065)*smooth((-legNormals[i][2]-.10)/.55));
 const legTargets=legMask.map((w,i)=>w>.025?i:-1).filter(i=>i>=0);
 for(const i of legTargets){
   const seen=new Set([i]),queue=[i],ns=[];
   for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
     if(seen.has(k))continue;seen.add(k);
     if((legBase[k][0]+.008)*(legBase[i][0]+.008)<0||len(sub(legBase[k],legBase[i]))>.032)continue;
     queue.push(k);if(dot(legNormals[i],legNormals[k])>.45)ns.push(k);
   }
   near.set(i,ns);
 }
 const legError=v=>{const n=normals(v);return Math.sqrt(legTargets.reduce((s,i)=>s+legMask[i]*residual(i,v,n)**2,0)/Math.max(1,legTargets.reduce((s,i)=>s+legMask[i],0)))};
 const legBefore=legError(q);
 for(let pass=0;pass<8;pass++){
   const n=normals(q),next=q.map(v=>v.slice());
   for(const i of legTargets){
     const w=legMask[i],d=sub(plus(q[i],mul(n[i],clamp(residual(i,q,n),-.004,.004)*w*.80)),legBase[i]);
     next[i]=plus(legBase[i],mul(d,Math.min(1,.007*w/Math.max(len(d),1e-15))));
   }
   q=next;
 }
 const legBad=f=>{const a=faceCross(legBase,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.40*dot(a,a)||len(b)<.40*len(a))};
 for(let pass=0;pass<14;pass++){
   const unsafe=new Set();
   for(const f of faces)if(f.some(i=>legMask[i]>.025)&&legBad(f))for(const i of f)if(legMask[i]>.025)unsafe.add(i);
   if(!unsafe.size)break;
   for(const i of unsafe)q[i]=plus(legBase[i],mul(sub(q[i],legBase[i]),.35));
 }
 const legUnsafe=faces.filter(f=>f.some(i=>legMask[i]>.025)&&legBad(f)).length,legAfter=legError(q);
 if(legUnsafe||!Number.isFinite(legAfter)||legAfter>=legBefore)q=legBase;
 const legMoved=legTargets.filter(i=>len(sub(q[i],legBase[i]))>1e-6),legKnown=new Set(moved);
 for(const i of legMoved)if(!legKnown.has(i))moved.push(i);
 console.log(JSON.stringify({rearLegFairing176:{moved:legMoved.length,before:legBefore,after:q===legBase?legBefore:legAfter,unsafeFaces:legUnsafe,accepted:q!==legBase}}));
 // Five regional sculpt passes, in model coordinates. The skeleton,
 // materials, vertex colors, UVs and clothing design remain untouched.
 const sculptNames=['proportions','shoulderTransition','abdomen','waistHipTransition','thighs'];
 const sculptReport=[];
 const gauss=(x,c,r)=>Math.exp(-(((x-c)/r)**2));
 for(let region=0;region<5;region++){
   const start=q.map(v=>v.slice()),nn=normals(start);
   const mask=start.map(([x,y,z],i)=>{
     const a=Math.abs(x+.008);
     const trunk=jointWeight(i,/^(Pelvis|Spine|Chest)/);
     const shoulder=jointWeight(i,/^(Spine|Chest|Neck|Shoulder|UpperArm)/);
     const thigh=jointWeight(i,/^(Thigh)/);
     if(region===0)return Math.max(.72*shoulder*band(y,.30,.535,.055)*band(a,.085,.285,.05),.65*trunk*band(y,-.02,.36,.07)*smooth((a-.07)/.07),.55*thigh*band(y,-.46,-.19,.06));
     if(region===1)return shoulder*band(y,.29,.55,.045)*band(a,.065,.30,.055);
     if(region===2)return trunk*band(y,.025,.25,.04)*band(a,.00,.145,.035)*smooth((nn[i][2]-.10)/.60);
     if(region===3)return trunk*band(y,-.065,.235,.045)*band(a,.085,.235,.035)*smooth((Math.abs(nn[i][0])-.15)/.55);
     return thigh*band(y,-.52,-.20,.045)*smooth((a-.035)/.035);
   });
   const selected=mask.map((w,i)=>w>.018?i:-1).filter(i=>i>=0);
   for(const i of selected){
     const seen=new Set([i]),queue=[i],ns=[];
     for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
       if(seen.has(k))continue;seen.add(k);
       if(len(sub(start[k],start[i]))>(region===4?.039:.048))continue;
       if(region===4&&(start[i][0]+.008)*(start[k][0]+.008)<0)continue;
       queue.push(k);if(dot(nn[i],nn[k])>.30)ns.push(k);
     }
     near.set(i,ns);
   }
   const error=v=>{const n=normals(v);return Math.sqrt(selected.reduce((s,i)=>s+mask[i]*residual(i,v,n)**2,0)/Math.max(1,selected.reduce((s,i)=>s+mask[i],0)))};
   const before=error(q),cap=[.006,.008,.006,.007,.008][region];
   for(let pass=0;pass<6;pass++){
     const n=normals(q),next=q.map(v=>v.slice());
     for(const i of selected){
       const delta=clamp(residual(i,q,n),-.005,.005)*mask[i]*.80;
       const d=sub(plus(q[i],mul(n[i],delta)),start[i]);
       next[i]=plus(start[i],mul(d,Math.min(1,cap*mask[i]/Math.max(len(d),1e-15))));
     }
     q=next;
   }
   // Broad, modest silhouette refinements rather than sharp grooves or
   // exaggerated local features. Taper to zero at the mask boundaries.
   for(const i of selected){
     const [x,y,z]=start[i],a=Math.abs(x+.008),sign=x<-.008?-1:1,w=mask[i];
     let delta=[0,0,0];
     if(region===0){
       // Balance shoulder and upper-leg width without changing limb lengths.
       delta[0]=sign*w*(.004*gauss(y,.42,.10)-.0025*gauss(y,-.32,.14));
     }else if(region===1){
       // Round the shoulder cap and soften its transition into the upper arm.
       delta=mul(nn[i],w*.0035*gauss(a,.175,.067)*gauss(y,.435,.095));
     }else if(region===2){
       // Soft abdominal wall curvature, no painted lines or deep grooves.
       delta=mul(nn[i],w*(.0038*gauss(y,.115,.071)-.0015*gauss(y,.225,.042)));
     }else if(region===3){
       // Blend the flank into the waist using a broad continuous contour.
       delta[0]=sign*w*(.0032*gauss(y,.11,.10)-.0012*gauss(y,.22,.06));
     }else{
       // Maintain a gentle quadriceps/hamstring envelope and taper at knee.
       delta=mul(nn[i],w*.0028*gauss(y,-.32,.12)*(.65+.35*Math.abs(nn[i][2])));
     }
     const d=sub(plus(q[i],delta),start[i]);
     q[i]=plus(start[i],mul(d,Math.min(1,cap*w/Math.max(len(d),1e-15))));
   }
   const bad=f=>{const a=faceCross(start,f),b=faceCross(q,f);return len(a)>1e-10&&(dot(a,b)<.40*dot(a,a)||len(b)<.40*len(a))};
   for(let pass=0;pass<16;pass++){
     const unsafe=new Set();
     for(const f of faces)if(f.some(i=>mask[i]>.018)&&bad(f))for(const i of f)if(mask[i]>.018)unsafe.add(i);
     if(!unsafe.size)break;
     for(const i of unsafe)q[i]=plus(start[i],mul(sub(q[i],start[i]),.35));
   }
   const unsafeFaces=faces.filter(f=>f.some(i=>mask[i]>.018)&&bad(f)).length,after=error(q);
   if(unsafeFaces||!Number.isFinite(after)||after>before*1.10+1e-8)q=start;
   const changed=selected.filter(i=>len(sub(q[i],start[i]))>1e-6),known=new Set(moved);
   for(const i of changed)if(!known.has(i))moved.push(i);
   sculptReport.push({region:sculptNames[region],selected:selected.length,moved:changed.length,before,after:q===start?before:after,unsafeFaces,accepted:q!==start});
 }
 console.log(JSON.stringify({bodySculpt184:sculptReport}));
 // Second-pass geometry repair for regions rejected by the roughness gate.
 // Separate surface fairing from silhouette changes; line search each
 // candidate against the original regional curvature and face quality.
 const polishReport=[];
 for(const region of [1,3,4]){
   const start=q.map(v=>v.slice()),n0p=normals(start);
   const masks=start.map(([x,y,z],i)=>{
     const a=Math.abs(x+.008);
     if(region===1)return jointWeight(i,/^(Spine|Chest|Neck|Shoulder|UpperArm)/)*band(y,.29,.55,.05)*band(a,.065,.30,.055);
     if(region===3)return jointWeight(i,/^(Pelvis|Spine|Chest)/)*band(y,-.065,.235,.045)*band(a,.085,.235,.035)*smooth((Math.abs(n0p[i][0])-.15)/.55);
     return jointWeight(i,/^Thigh/)*band(y,-.52,-.20,.045)*smooth((a-.035)/.035);
   });
   const selected=masks.map((w,i)=>w>.018?i:-1).filter(i=>i>=0);
   for(const i of selected){
     const seen=new Set([i]),queue=[i],ns=[];
     for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
       if(seen.has(k))continue;seen.add(k);
       if(len(sub(start[k],start[i]))>R)continue;
       if(region===4&&(start[k][0]+.008)*(start[i][0]+.008)<0)continue;
       queue.push(k);if(dot(n0p[i],n0p[k])>.35)ns.push(k);
     }
     near.set(i,ns);
   }
   const metric=v=>{const n=normals(v);return Math.sqrt(selected.reduce((s,i)=>s+masks[i]*residual(i,v,n)**2,0)/Math.max(1,selected.reduce((s,i)=>s+masks[i],0)))};
   const touched=faces.filter(f=>f.some(i=>masks[i]>.018));
   const safe=v=>!touched.some(f=>{const a=faceCross(start,f),b=faceCross(v,f);return len(a)>1e-10&&(dot(a,b)<.4*dot(a,a)||len(b)<.4*len(a));});
   const before=metric(start);let best=before,accepted=0;
   // Prefer a verified reduction in physical surface irregularity.
   for(let pass=0;pass<10;pass++){
     const n=normals(q),current=q;
     const steps=selected.map(i=>mul(n[i],clamp(residual(i,current,n),-.003,.003)*masks[i]));
     let improved=false;
     for(const gain of [.8,.4,.2,.1]){
       const trial=current.map(v=>v.slice());
       for(let k=0;k<selected.length;k++){
         const i=selected[k],d=sub(plus(current[i],mul(steps[k],gain)),start[i]),cap=.005*masks[i];
         trial[i]=plus(start[i],mul(d,Math.min(1,cap/Math.max(len(d),1e-15))));
       }
       if(!safe(trial))continue;
       const err=metric(trial);
       if(Number.isFinite(err)&&err<best-1e-9){q=trial;best=err;accepted++;improved=true;break;}
     }
     if(!improved)break;
   }
   // Try a very broad shape correction only after the fairing is stable.
   // Scale it back if it reintroduces folds or surface irregularities.
   const fair=q;let shapeGain=0;
   for(const gain of [1,.5,.25,.125]){
     const trial=fair.map(v=>v.slice());
     for(const i of selected){
       const [x,y]=start[i],a=Math.abs(x+.008),sign=x<-.008?-1:1,w=masks[i];
       let d=region===1?mul(n0p[i],.0016*w*gauss(a,.175,.08)*gauss(y,.435,.10)):
         region===3?[sign*.0013*w*gauss(y,.11,.12),0,0]:
         mul(n0p[i],.0012*w*gauss(y,-.34,.15));
       trial[i]=plus(fair[i],mul(d,gain));
     }
     if(!safe(trial))continue;
     const err=metric(trial);
     if(Number.isFinite(err)&&err<=before*1.015+1e-9){q=trial;best=err;shapeGain=gain;break;}
   }
   const changed=selected.filter(i=>len(sub(q[i],start[i]))>1e-6),known=new Set(moved);
   for(const i of changed)if(!known.has(i))moved.push(i);
   polishReport.push({region:sculptNames[region],selected:selected.length,moved:changed.length,before,after:best,fairingPasses:accepted,shapeGain,safe:safe(q)});
 }
 console.log(JSON.stringify({bodyPolish185:polishReport}));
 // Anatomy 6-9: connected-mesh sculpting, preserving joint centers.
 // Preserve attachment boundaries between replacement hands and the body.
 const bodyBoundary=new Set(),bodyEdges=new Map();
 for(const f of faces)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;bodyEdges.set(key,(bodyEdges.get(key)||0)+1);}
 for(const [key,count] of bodyEdges)if(count===1)for(const i of key.split(':'))bodyBoundary.add(Number(i));
 const wristGuard=pts.map(()=>1),wristRim=[...bodyBoundary].filter(i=>jointWeight(i,/^(Forearm|Hand)/)>.15);
 for(let i=0;i<pts.length;i++){
   if(jointWeight(i,/^(Forearm|Hand)/)<.02)continue;
   let distance=.025;for(const k of wristRim)distance=Math.min(distance,len(sub(pts[i],pts[k])));
   wristGuard[i]=smooth(distance/.025);
 }
 const anatomy186=[];
 for(const region of ['knees','calves','back','wrists']){
   const start=q.map(v=>v.slice()),nn=normals(start);
   const mask=start.map(([x,y,z],i)=>{
     const a=Math.abs(x+.008);
     if(region==='knees')return jointWeight(i,/^(Thigh|Shin)/)*band(y,-.65,-.41,.055);
     if(region==='calves')return jointWeight(i,/^(Shin|Foot)/)*band(y,-.91,-.56,.06);
     if(region==='back')return jointWeight(i,/^(Spine|Chest|Neck)/)*band(y,.02,.49,.06)*smooth((-nn[i][2]-.12)/.55)*band(a,0,.23,.04);
     return jointWeight(i,/^(Forearm|Hand)/)*smooth((a-.22)/.07)*band(y,-.30,.20,.055)*wristGuard[i];
   });
   const selected=mask.map((w,i)=>w>.02?i:-1).filter(i=>i>=0);
   for(const i of selected){
     const seen=new Set([i]),queue=[i],ns=[],radius=region==='wrists'?.027:.048;
     for(let a=0;a<queue.length;a++)for(const k of adj[queue[a]]){
       if(seen.has(k))continue;seen.add(k);
       if(len(sub(start[k],start[i]))>radius)continue;
       if(region!=='back'&&(start[k][0]+.008)*(start[i][0]+.008)<0)continue;
       queue.push(k);if(dot(nn[i],nn[k])>.38)ns.push(k);
     }
     near.set(i,ns);
   }
   const metric=v=>{const n=normals(v);return Math.sqrt(selected.reduce((s,i)=>s+mask[i]*residual(i,v,n)**2,0)/Math.max(1,selected.reduce((s,i)=>s+mask[i],0)))};
   const touched=faces.filter(f=>f.some(i=>mask[i]>.02));
   const safe=v=>!touched.some(f=>{const a=faceCross(start,f),b=faceCross(v,f);return len(a)>1e-10&&(dot(a,b)<.45*dot(a,a)||len(b)<.45*len(a))});
   const before=metric(start);let best=before,passes=0,shape=0;
   for(let pass=0;pass<8;pass++){
     const n=normals(q),current=q,steps=selected.map(i=>mul(n[i],clamp(residual(i,current,n),-.003,.003)*mask[i]));
     let improved=false;
     for(const gain of [.8,.4,.2]){
       const trial=current.map(v=>v.slice());
       for(let k=0;k<selected.length;k++){
         const i=selected[k],d=sub(plus(current[i],mul(steps[k],gain)),start[i]),cap=(region==='wrists'?.003:.006)*mask[i];
         trial[i]=plus(start[i],mul(d,Math.min(1,cap/Math.max(len(d),1e-15))));
       }
       if(!safe(trial))continue;const err=metric(trial);
       if(Number.isFinite(err)&&err<best-1e-9){q=trial;best=err;passes++;improved=true;break;}
     }
     if(!improved)break;
   }
   const fair=q;
   for(const gain of [1,.5,.25,.125]){
     const trial=fair.map(v=>v.slice());
     for(const i of selected){
       const [x,y,z]=start[i],a=Math.abs(x+.008),n=nn[i],w=mask[i];
       let d=0;
       if(region==='knees')d=.0022*gauss(y,-.53,.045)*Math.max(0,n[2])-.0009*gauss(y,-.56,.035)*Math.max(0,-n[2]);
       if(region==='calves')d=.0028*gauss(y,-.66,.09)*(.6+.4*Math.max(0,-n[2]))-.0010*gauss(y,-.83,.055);
       if(region==='back')d=.0018*gauss(y,.35,.075)*gauss(a,.105,.045)-.0009*gauss(a,0,.028)*gauss(y,.21,.13);
       if(region==='wrists')d=.0011*gauss(y,.045,.11)*Math.abs(n[2]);
       trial[i]=plus(fair[i],mul(n,d*w*gain));
     }
     if(!safe(trial))continue;const err=metric(trial);
     if(Number.isFinite(err)&&err<=before*1.02+1e-9){q=trial;best=err;shape=gain;break;}
   }
   const changed=selected.filter(i=>len(sub(q[i],start[i]))>1e-6),known=new Set(moved);
   for(const i of changed)if(!known.has(i))moved.push(i);
   anatomy186.push({region,selected:selected.length,moved:changed.length,before,after:best,passes,shape,safe:safe(q)});
 }
 // Replacement hand meshes are separate primitives. Fair each connected
 // mesh independently, retaining fingertip shape and finger separation.
 const handReport=[],handRanges=[];
 for(const prim of j.meshes[0].primitives){
   if(prim===p||!prim.attributes.JOINTS_0||!prim.attributes.WEIGHTS_0||!prim.attributes.NORMAL||prim.indices===undefined)continue;
   const hp=A(prim.attributes.POSITION),hn=A(prim.attributes.NORMAL),hj=A(prim.attributes.JOINTS_0),hw=A(prim.attributes.WEIGHTS_0),hi=A(prim.indices);
   const active=Array.from({length:hp.a.count},(_,i)=>Array.from({length:4},(_,k)=>/^(Hand|Thumb|Index|Middle|Ring|Little|Forearm)/.test(names[hj.get(i,k)]||'')?hw.get(i,k):0).reduce((a,b)=>a+b,0));
   if(active.filter(v=>v>.65).length<hp.a.count*.75)continue;
   const pts=Array.from({length:hp.a.count},(_,i)=>[hp.get(i,0),hp.get(i,1),hp.get(i,2)]),map=new Map(),unique=[],groups=[],ids=[];
   for(let i=0;i<pts.length;i++){const key=pts[i].map(v=>Math.round(v*1e6)).join(':');if(!map.has(key)){map.set(key,unique.length);unique.push(pts[i]);groups.push([]);}ids[i]=map.get(key);groups[ids[i]].push(i);}
   const ff=[],adj=unique.map(()=>new Set());
   for(let k=0;k<hi.a.count;k+=3){const f=[ids[hi.get(k)],ids[hi.get(k+1)],ids[hi.get(k+2)]];if(new Set(f).size!==3)continue;ff.push(f);for(let t=0;t<3;t++){adj[f[t]].add(f[(t+1)%3]);adj[f[t]].add(f[(t+2)%3]);}}
   function hnrm(v){const n=v.map(()=>[0,0,0]);for(const f of ff){const a=faceCross(v,f);for(const i of f)n[i]=plus(n[i],a);}return n.map(unit)}
   // Lock open wrist rims and feather the next two edge rings.
   const edges=new Map(),rim=new Set();
   for(const f of ff)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;edges.set(key,(edges.get(key)||0)+1);}
   for(const [key,count] of edges)if(count===1)for(const i of key.split(':'))rim.add(Number(i));
   const guard=unique.map(()=>1);
   for(const i of rim){guard[i]=0;for(const k of adj[i]){guard[k]=Math.min(guard[k],.25);for(const m of adj[k])guard[m]=Math.min(guard[m],.65);}}
   // Avoid smoothing across distinct finger influences at the webbing.
   const digit=groups.map(group=>{
     const sums=new Map();for(const v of group)for(let k=0;k<4;k++){const name=names[hj.get(v,k)]||'',key=/^(Thumb|Index|Middle|Ring|Little)/.exec(name)?.[1]||'palm';sums.set(key,(sums.get(key)||0)+hw.get(v,k));}
     return [...sums].sort((a,b)=>b[1]-a[1])[0]?.[0]||'palm';
   });
   const n=hnrm(unique);let cur=unique.map(v=>v.slice());
   const w=groups.map(g=>g.reduce((s,i)=>s+active[i],0)/g.length);
   for(const gain of [.30,-.27,.30,-.27,.24]){
     const next=cur.map(v=>v.slice());
     for(let i=0;i<cur.length;i++){if(w[i]<.65||adj[i].size<3||!guard[i])continue;const near=[...adj[i]].filter(k=>dot(n[i],n[k])>.45&&(digit[i]===digit[k]||digit[k]==='palm'||digit[i]==='palm'));if(near.length<3)continue;
       const avg=mul(near.reduce((s,k)=>plus(s,cur[k]),[0,0,0]),1/near.length),d=sub(plus(cur[i],mul(n[i],dot(sub(avg,cur[i]),n[i])*gain*guard[i])),unique[i]);next[i]=plus(unique[i],mul(d,Math.min(1,.0018*guard[i]/Math.max(len(d),1e-15))));
     }
     cur=next;
   }
   const unsafe=ff.some(f=>{const a=faceCross(unique,f),b=faceCross(cur,f);return len(a)>1e-11&&(dot(a,b)<.45*dot(a,a)||len(b)<.45*len(a));});
   if(unsafe){handReport.push({accepted:false,moved:0});continue;}
   const normals=hnrm(cur);let count=0;
   for(let i=0;i<cur.length;i++)if(len(sub(cur[i],unique[i]))>1e-6){count++;for(const v of groups[i])for(let k=0;k<3;k++)hp.set(v,k,cur[i][k]);}
   for(let i=0;i<cur.length;i++)if(len(sub(cur[i],unique[i]))>1e-6||[...adj[i]].some(k=>len(sub(cur[k],unique[k]))>1e-6))for(const v of groups[i]){const old=[hn.get(v,0),hn.get(v,1),hn.get(v,2)];if(dot(old,n[i])>.4)for(let k=0;k<3;k++)hn.set(v,k,normals[i][k]);}
   hp.a.min=[Infinity,Infinity,Infinity];hp.a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<hp.a.count;i++)for(let k=0;k<3;k++){const v=hp.get(i,k);hp.a.min[k]=Math.min(hp.a.min[k],v);hp.a.max[k]=Math.max(hp.a.max[k],v);}
   handRanges.push(hp,hn);handReport.push({accepted:true,moved:count,pinnedRim:rim.size,unchangedRim:[...rim].every(i=>len(sub(cur[i],unique[i]))<1e-10)});
 }
 console.log(JSON.stringify({anatomy186,handReport}));
 const n=normals(q),affected=new Set(moved);for(let i of moved)for(let k of adj[i])affected.add(k);
 // Only geometry is edited; derive lighting normals from the final triangles.
 for(let i of moved)for(let v of members[i])for(let k=0;k<3;k++)P.set(v,k,q[i][k]);
 for(let i of affected)for(let v of members[i]){let old=[N.get(v,0),N.get(v,1),N.get(v,2)];if(dot(old,n0[i])>.4)for(let k=0;k<3;k++)N.set(v,k,n[i][k]);}
 P.a.min=[Infinity,Infinity,Infinity];P.a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<P.a.count;i++)for(let k=0;k<3;k++){let v=P.get(i,k);P.a.min[k]=Math.min(P.a.min[k],v);P.a.max[k]=Math.max(P.a.max[k],v)}
 const ranges=[P,N,...handRanges].map(a=>[a.off,a.off+(a.a.count-1)*a.st+a.w*a.sz]);for(let i=0;i<bin.length;i++)if(bin[i]!==original[i]&&!ranges.some(([a,b])=>i>=a&&i<b))throw Error('Non geometry bytes changed');
 j.extras.posteriorFairingRevision=187;const raw=Buffer.from(JSON.stringify(j),'utf8'),jl=(raw.length+3)&~3,out=Buffer.alloc(28+jl+bin.length);b.copy(out,0,0,12);out.writeUInt32LE(out.length,8);out.writeUInt32LE(jl,12);out.writeUInt32LE(0x4e4f534a,16);out.fill(32,20,20+jl);raw.copy(out,20);out.writeUInt32LE(bin.length,20+jl);out.writeUInt32LE(0x004e4942,24+jl);bin.copy(out,28+jl);
 console.log(JSON.stringify({posteriorFairing152:{moved:moved.length,before,after,rms,max,flippedOrCollapsedFaces:bad,otherBinaryDataUnchanged:true}}));return out;
}
