function repair(j,bin,dj,dbin){
 const W={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},S={5121:1,5123:2,5125:4,5126:4},G={5121:"getUint8",5123:"getUint16",5125:"getUint32",5126:"getFloat32"};
 const read=(j,b,id)=>{const a=j.accessors[id],v=j.bufferViews[a.bufferView],w=W[a.type],n=S[a.componentType],d=new DataView(b.buffer,b.byteOffset,b.byteLength);return Array.from({length:a.count},(_,i)=>Array.from({length:w},(_,k)=>d[G[a.componentType]]((v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||w*n)+k*n,true)));};
 const get=(j,n)=>j.meshes[0].primitives.find(p=>j.materials[p.material].name===n),body=get(j,"Fitted body skin"),head=get(j,"Victoria original full-detail clay sculpt"),old=get(j,"Chloe Blender neck"),donor=get(dj,"Fitted body skin");
 if(!body||!head||!old||!donor)throw Error("Expected original Blender and Harley assets");
 const attrs=(j,b,p)=>Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,read(j,b,v)])),BA=attrs(j,bin,body),DA=attrs(dj,dbin,donor),HA=attrs(j,bin,head),P=BA.POSITION,D=DA.POSITION,H=HA.POSITION,BI=read(j,bin,body.indices).flat(),DI=read(dj,dbin,donor.indices).flat(),HI=read(j,bin,head.indices).flat();
 if(P.length!==D.length||BI.length!==DI.length||BI.some((v,i)=>v!==DI[i]))throw Error("Donor topology changed");
 if(j.skins[0].joints.map(i=>j.nodes[i].name).join("|")!==dj.skins[0].joints.map(i=>dj.nodes[i].name).join("|"))throw Error("Donor rig changed");
 const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
 function loop(edges){const m=new Map(edges);if(m.size!==edges.length)throw Error("Nonmanifold cut");const out=[];while(m.size){const start=m.keys().next().value,r=[];let i=start;do{r.push(i);if(!m.has(i))throw Error("Open cut loop");let n=m.get(i);m.delete(i);i=n;}while(i!==start);out.push(r);}return out.sort((a,b)=>b.length-a.length);}
 const be=new Map();for(let i=0;i<DI.length;i+=3)for(let k=0;k<3;k++){let a=DI[i+k],b=DI[i+(k+1)%3];if(D[a][1]<.535||D[b][1]<.535)continue;let key=edgeKey(a,b);if(be.has(key))be.delete(key);else be.set(key,[a,b]);}
 let dr=loop([...be.values()]).find(r=>r.length>=12);if(!dr||dr.length!==40)throw Error("Original Harley neck rim missing");
 const center=(a,r)=>[0,1,2].map(k=>(Math.min(...r.map(i=>a[i][k]))+Math.max(...r.map(i=>a[i][k])))/2),dc=center(D,dr),mix=(a,b,t)=>a.map((x,k)=>x+(b[k]-x)*t),norm=a=>{let l=Math.hypot(...a)||1;return a.map(x=>x/l);},smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
 function weights(ja,wa,jb,wb,t){let m=new Map();for(let k=0;k<4;k++){m.set(ja[k],(m.get(ja[k])||0)+wa[k]*(1-t));m.set(jb[k],(m.get(jb[k])||0)+wb[k]*t);}let a=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4);while(a.length<4)a.push([0,0]);let s=a.reduce((v,p)=>v+p[1],0)||1;return [a.map(p=>p[0]),a.map(p=>p[1]/s)];}
 const adj=Array.from({length:H.length},()=>new Set());for(let i=0;i<HI.length;i+=3)for(let k=0;k<3;k++){let a=HI[i+k],b=HI[i+(k+1)%3];adj[a].add(b);adj[b].add(a);}
 const cap=14659;if(H.length!==77091||adj[cap].size!==148)throw Error("Original malformed jaw fan not found");
 // Oblique cut isolates only the connected malformed attachment. It leaves
 // the surrounding jaw, nose, eyes, scalp, and unrelated hair components intact.
 const f=H.map(p=>p[1]-.62+.22*Math.max(0,p[2]+.03)),removed=new Set([cap]),queue=[cap];
 for(let i=0;i<queue.length;i++)for(const v of adj[queue[i]])if(f[v]<0&&!removed.has(v)){removed.add(v);queue.push(v);}
 if(removed.size!==288)throw Error("Unexpected jaw cut size: "+removed.size);
 const cutMap=new Map(),cutEdges=[],I=[];
 function cut(a,b){let key=edgeKey(a,b);if(cutMap.has(key))return cutMap.get(key);let t=f[a]/(f[a]-f[b]);if(!(t>=0&&t<=1))throw Error("Invalid cut intersection");let id=HA.POSITION.length;for(const k of Object.keys(HA)){if(k==="JOINTS_0"||k==="WEIGHTS_0")continue;let p=mix(HA[k][a],HA[k][b],t);HA[k].push(k==="NORMAL"?norm(p):p);}const [jj,ww]=weights(HA.JOINTS_0[a],HA.WEIGHTS_0[a],HA.JOINTS_0[b],HA.WEIGHTS_0[b],t);HA.JOINTS_0.push(jj);HA.WEIGHTS_0.push(ww);cutMap.set(key,id);return id;}
 const newIds=new Set();
 for(let i=0;i<HI.length;i+=3){const tri=HI.slice(i,i+3);if(!tri.some(v=>removed.has(v))){I.push(...tri);continue;}const poly=[];for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3];if(!removed.has(a))poly.push(a);if(removed.has(a)!==removed.has(b)){const id=cut(a,b);newIds.add(id);poly.push(id);}}if(poly.length<3)continue;for(let k=1;k<poly.length-1;k++)I.push(poly[0],poly[k],poly[k+1]);for(let k=0;k<poly.length;k++){let a=poly[k],b=poly[(k+1)%poly.length];if(newIds.has(a)&&newIds.has(b))cutEdges.push([b,a]);}}
 const rings=loop(cutEdges);if(rings.length!==1||rings[0].length!==55)throw Error("Clean jaw opening not found");
 let hr=rings[0],hc=center(H,hr);
 // Lower the full head only enough to meet the existing donor neck;
 // the new surface is the underside of the jaw, not a replacement neck.
 const neckLift=.032;
 const shift=[dc[0]-hc[0],dc[1]+.010+neckLift-hc[1],dc[2]-hc[2]];
 if(Math.abs(shift[0])>.025||Math.abs(shift[1])>.11||Math.abs(shift[2])>.025)throw Error("Head attachment shift out of range");
 const area=(a,r)=>r.reduce((s,id,i)=>{let p=a[id],q=a[r[(i+1)%r.length]];return s+p[0]*q[2]-q[0]*p[2];},0);
 if(Math.sign(area(H,hr))!==Math.sign(area(D,dr)))throw Error("Seam orientation mismatch");
 function angular(a,r,c){const ang=r.map(i=>Math.atan2(a[i][2]-c[2],a[i][0]-c[0])),step=ang.map((v,k)=>Math.atan2(Math.sin(ang[(k+1)%ang.length]-v),Math.cos(ang[(k+1)%ang.length]-v))),total=step.reduce((s,v)=>s+v,0);if(Math.abs(Math.abs(total)-2*Math.PI)>.01||step.some(v=>v*Math.sign(total)<-.01))throw Error("Folded attachment loop");return ang;}
 const ha=angular(H,hr,hc),da=angular(D,dr,dc);let start=0,best=Infinity;for(let k=0;k<da.length;k++){let e=Math.abs(Math.atan2(Math.sin(ha[0]-da[k]),Math.cos(ha[0]-da[k])));if(e<best){best=e;start=k;}}dr=dr.slice(start).concat(dr.slice(0,start));
 const arc=(a,r)=>{let s=[0];for(let i=0;i<r.length;i++)s.push(s[i]+Math.hypot(...a[r[i]].map((v,k)=>v-a[r[(i+1)%r.length]][k])));return s.map(x=>x/s[s.length-1]);},ht=arc(H,hr),dt=arc(D,dr);
 const rimSet=new Set(dr);let restored=0,maxBodyShift=0;
 for(let i=0;i<P.length;i++){let a=P[i],b=D[i],t=rimSet.has(i)?1:smooth((b[1]-.505)/.03)*smooth((.15-Math.abs(b[0]-dc[0]))/.045);if(!t)continue;BA.POSITION[i]=mix(a,b,t); const stretch=rimSet.has(i)?1:smooth((b[1]-.505)/Math.max(.001,dc[1]-.505))*smooth((.15-Math.abs(b[0]-dc[0]))/.045); BA.POSITION[i][1]+=neckLift*stretch;BA.NORMAL[i]=norm(mix(BA.NORMAL[i],DA.NORMAL[i],t).map((v,k)=>k===1?v/(1+neckLift/Math.max(.001,dc[1]-.505)):v));if(t>.999){BA.JOINTS_0[i]=DA.JOINTS_0[i].slice();BA.WEIGHTS_0[i]=DA.WEIGHTS_0[i].slice();restored++;}maxBodyShift=Math.max(maxBodyShift,Math.hypot(...a.map((v,k)=>v-BA.POSITION[i][k])));}
 HA.POSITION=H.map(p=>p.map((v,k)=>v+shift[k]));
 // The clean head cut is preserved. Add only a narrow, measured jaw
 // transition terminating in the actual donor rim, not an artificial neck.
 const seam=[];for(const id of dr){const k=HA.POSITION.length;seam.push(k);HA.POSITION.push(BA.POSITION[id].slice());HA.NORMAL.push(BA.NORMAL[id].slice());HA.COLOR_0.push(BA.COLOR_0[id].slice());HA.TEXCOORD_0.push([.995,.995]);HA.JOINTS_0.push(BA.JOINTS_0[id].slice());HA.WEIGHTS_0.push(BA.WEIGHTS_0[id].slice());}
 let i=0,k=0,maxJoin=0;const addTri=(a,b,c)=>{I.push(a,b,c);for(const [x,y] of [[a,b],[b,c],[c,a]])maxJoin=Math.max(maxJoin,Math.hypot(...HA.POSITION[x].map((v,n)=>v-HA.POSITION[y][n])));};
 while(i<hr.length||k<seam.length){let a=hr[i%hr.length],b=seam[k%seam.length];if(k===seam.length||(i<hr.length&&ht[i+1]<=dt[k+1])){addTri(a,hr[(i+1)%hr.length],b);i++;}else{addTri(a,seam[(k+1)%seam.length],b);k++;}}
 if(maxJoin>.055)throw Error("Jaw transition contains stretched triangles: "+maxJoin);
 // Match the seam skin weights and normals exactly on both sides.
 const seamError=Math.max(...seam.map((id,k)=>Math.hypot(...HA.POSITION[id].map((v,a)=>v-BA.POSITION[dr[k]][a]))));
 const edgeCounts=new Map();for(let q=0;q<I.length;q+=3)for(let k=0;k<3;k++){let key=edgeKey(I[q+k],I[q+(k+1)%3]);edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}
 const expected=new Set(seam.map((id,k)=>edgeKey(id,seam[(k+1)%seam.length])));if([...edgeCounts].some(([key,n])=>n!==(expected.has(key)?1:2)))throw Error("Unexpected head boundary after repair");
 // Recompute the cut-ring normals from the joined triangles, retaining all
 // existing normals away from the immediate surgical surface.
 const sums=new Map(hr.map(id=>[id,[0,0,0]]));for(let q=0;q<I.length;q+=3){let [a,b,c]=I.slice(q,q+3);if(![a,b,c].some(x=>sums.has(x)))continue;let p=HA.POSITION[a],u=HA.POSITION[b].map((v,k)=>v-p[k]),v=HA.POSITION[c].map((v,k)=>v-p[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const id of [a,b,c])if(sums.has(id))for(let k=0;k<3;k++)sums.get(id)[k]+=n[k];}
 for(const [id,n] of sums)if(Math.hypot(...n)>1e-10){let nn=norm(n);HA.NORMAL[id]=nn.reduce((s,v,k)=>s+v*HA.NORMAL[id][k],0)<0?nn.map(v=>-v):nn;}
 const sk=j.skins[0],ib=read(j,bin,sk.inverseBindMatrices);for(let n=0;n<sk.joints.length;n++){let node=j.nodes[sk.joints[n]],name=node.name;if(!/^Hair(?:Mid|Tip)?\.[RL]$/.test(name))continue;let m=ib[n];for(let k=0;k<3;k++)m[12+k]-=m[k]*shift[0]+m[4+k]*shift[1]+m[8+k]*shift[2];if(/^Hair\.[RL]$/.test(name))node.translation=node.translation.map((v,k)=>v+shift[k]);}
 const remap=new Map(),used=[];for(const id of I)if(!remap.has(id)){remap.set(id,used.length);used.push(id);}const compact=Object.fromEntries(Object.entries(HA).map(([k,a])=>[k,used.map(i=>a[i])]));
 const chunks=[{at:0,b:bin}];let end=bin.length;
 function add(rows,type,component){let T=component===5126?Float32Array:component===5123?Uint16Array:Uint32Array,a=new T(rows.flat()),b=new Uint8Array(a.buffer);end=(end+3)&~3;let at=end;end+=b.length;chunks.push({at,b});let v=j.bufferViews.push({buffer:0,byteOffset:at,byteLength:b.length})-1,acc={bufferView:v,componentType:component,type,count:rows.length};if(type==="VEC3"){acc.min=[Infinity,Infinity,Infinity];acc.max=[-Infinity,-Infinity,-Infinity];for(const row of rows)for(let k=0;k<3;k++){acc.min[k]=Math.min(acc.min[k],row[k]);acc.max[k]=Math.max(acc.max[k],row[k]);}}return j.accessors.push(acc)-1;}
 for(const key of ["POSITION","NORMAL","JOINTS_0","WEIGHTS_0"]){let a=j.accessors[body.attributes[key]];body.attributes[key]=add(BA[key],a.type,a.componentType);}
 for(const key of Object.keys(compact)){let a=j.accessors[head.attributes[key]];head.attributes[key]=add(compact[key],a.type,a.componentType);}
 head.indices=add(I.map(id=>[remap.get(id)]),"SCALAR",5125);sk.inverseBindMatrices=add(ib,"MAT4",5126);j.meshes[0].primitives=j.meshes[0].primitives.filter(p=>p!==old);
 const report={removedOldNeckVertices:j.accessors[old.attributes.POSITION].count,removedMalformedJawVertices:removed.size,cleanJawRimVertices:hr.length,donorRimVertices:dr.length,headShift:shift,exactDonorNeckVertices:restored,matchedSeamError:seamError,maxJawTransitionEdge:maxJoin,maxBodyShift,remainingPrimitives:j.meshes[0].primitives.length};
 if(seamError>1e-7||compact.POSITION.some(p=>p.some(x=>!Number.isFinite(x)))||I.some(x=>!remap.has(x)))throw Error("Invalid repaired mesh");j.extras={...j.extras,chloeNeck243:{...report,neckLift}};delete j.extras.blenderNeck;const out=new Uint8Array(end);for(const c of chunks)out.set(c.b,c.at);j.buffers[0].byteLength=out.length;return {j,bin:out,report};
}
export function repairChloeNeck(chloe,harley){
 const parse=b=>{const l=b.readUInt32LE(12);return {j:JSON.parse(b.subarray(20,20+l).toString('utf8')),bin:b.subarray(28+l,28+l+b.readUInt32LE(20+l))};};
 const c=parse(chloe),d=parse(harley),r=repair(c.j,c.bin,d.j,d.bin);
 const raw=Buffer.from(JSON.stringify(r.j),'utf8'),size=(raw.length+3)&~3,binSize=(r.bin.length+3)&~3,out=Buffer.alloc(28+size+binSize);
 out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(size,12);out.writeUInt32LE(0x4e4f534a,16);out.fill(32,20,20+size);raw.copy(out,20);out.writeUInt32LE(binSize,20+size);out.writeUInt32LE(0x004e4942,24+size);out.set(r.bin,28+size);console.log('Chloe neck .243',JSON.stringify(r.report));return out;
}
