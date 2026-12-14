// Gotham uses the same metre scale as The Gates. Survey coordinates follow the city map.
function createGotham(B, scene, origin) {
  const root = new B.TransformNode('Gotham harbor district', scene);
  root.position.x = origin;
  root.setEnabled(false);
  const toCity = (x, z) => [-86 - x, z + 657.4];
  const toWorld = (u, v) => [-86 - u, v - 657.4];
  const main = [[109,366],[168,311],[254,278],[360,268],[429,265],[481,268],
    [566,275],[650,288],[730,310],[844,350],[886,388],[916,443],[904,489],
    [930,538],[906,600],[915,648],[930,695],[892,746],[889,791],[860,835],
    [804,864],[776,901],[706,930],[630,946],[537,959],[492,965],[419,959],
    [347,942],[256,914],[190,881],[145,840],[117,793],[101,744],[80,695],
    [88,644],[84,603],[111,547],[97,499],[83,454]];
  const manor = [[389,104],[403,68],[450,43],[523,37],[586,52],[627,90],[639,134],
    [610,178],[567,202],[507,207],[459,193],[418,172],[394,141]];
  const arkham = [[1015,464],[1058,448],[1098,462],[1122,491],[1125,535],[1109,581],
    [1070,610],[1029,610],[1004,588],[988,548],[984,518],[991,488]];
  const islands = [main,manor,arkham];
  const bridges = [
    { name:'Storage Causeway', path:[[-16,647],[33,648],[91,654]], width:15, brass:true },
    { name:'Manor Bridge', path:[[508,272],[508,239],[510,222],[510,196]], width:15, brass:true },
    { name:'Arkham Bridge', path:[[901,514],[938,520],[972,522],[1001,531]], width:15 },
  ];
  const roads = [
    [[[490,924],[490,876],[500,730],[500,504],[500,339],[507,303],[508,267]],19],
    [[[118,503],[261,504],[393,505],[500,504],[681,504],[870,505],[907,515]],18],
    [[[117,728],[256,730],[394,729],[500,730],[685,727],[855,727],[901,698]],18],
    [[[150,816],[244,883],[397,878],[490,876],[701,879],[828,854],[857,807],[870,727],[871,597],[870,505]],13],
    [[[393,505],[393,624],[394,729],[397,878]],12],
    [[[680,385],[681,504],[683,617],[685,727],[701,879]],13],
    [[[125,503],[132,621],[134,728],[150,816]],12],
    [[[140,622],[266,623],[393,624],[500,624]],11],
    [[[500,603],[615,603],[683,617],[871,597]],12],
    [[[500,339],[578,321],[635,341],[680,385],[747,371],[843,390],[881,432]],13],
    [[[145,397],[200,350],[304,334],[396,339],[500,339]],13],
    [[[84,654],[133,659]],15],
    [[[510,201],[511,174],[505,156],[500,130]],10],
    [[[994,527],[1023,539],[1058,560]],10],
  ];
  // The height describes the exterior envelope. Ground-floor rooms are what this release opens.
  const buildings = [
    ['old-1','8 Kane Street',177,548,12,22,8,'brick','home','south'],
    ['old-2','14 Kane Street',250,548,15,24,11,'brickRed','home','south'],
    ['old-3','37 Finger Avenue',205,652,12,24,11,'stone','home','north'],
    ['old-4','45 Finger Avenue',286,652,19,24,8,'brickRed','home','north'],
    ['hill-1','6 Burnside Lane',190,375,20,18,8,'plaster','home','north'],
    ['hill-2','12 Burnside Lane',281,365,23,22,10,'brick','home','north'],
    ['hill-3','Hilltop Villa',366,374,29,25,11,'plaster','home','north'],
    ['hill-4','Garden Estate',437,366,35,28,13,'stone','home','north'],
    ['wayne','Wayne Tower',552,543,48,42,108,'tower','tower','north'],
    ['police','GCPD Headquarters',749,638,54,38,29,'stone','police','south'],
    ['theatre','Monarch Theatre',434,773,43,30,19,'brickRed','theatre','north'],
    ['cityhall','Gotham City Hall',583,759,58,35,32,'plaster','civic','north'],
    ['iceberg','Iceberg Lounge',739,804,44,30,13,'slate','club','west'],
    ['manor','Wayne Manor',466,86,66,44,22,'stone','manor','south'],
    ['asylum','Arkham Asylum',1038,531,45,30,23,'slate','asylum','west'],
  ].map(([id,name,u,v,w,d,h,skin,kind,face])=>({id,name,u,v,w,d,h,skin,kind,face,open:false,detail:null,proxy:null}));
  const parks = [
    [164,435,206,48],[520,378,143,104],[743,406,84,64],[323,538,56,61],
    [150,755,203,76],[277,890,153,30],[520,894,110,40],[719,531,119,52]
  ];
  const alleyLots=[[161,537,60,60],[233,537,62,60],[184,643,66,59],[266,642,77,59],
    [532,522,119,78],[726,622,115,86],[421,750,76,100],[559,747,108,104],[721,754,126,103]];
  const colors={
    bed:'#233236', foreshore:'#3a434b', loam:'#323d34', sod:'#384e3e', hedge:'#394d40',
    leaf:'#405847', bark:'#554540', walk:'#666873', asphalt:'#343947', mortar:'#34313b',
    brick:'#605354', brickRed:'#744b4a', stone:'#6a6b74', plaster:'#a19a8d',
    tower:'#4b5c71', slate:'#344858', metal:'#283640', tin:'#627178', roof:'#303849',
    grit:'#4d5359', ivory:'#a29378', brass:'#9a6e48', yellow:'#bf9c56', paint:'#c4c6ba',
    dark:'#202635', glass:'#30465c', dusk:'#233950', white:'#ffe8b2',
    amber:'#edb565', cold:'#82c7e4', red:'#eb5948', pink:'#eb7fa7', green:'#80c6b0',
    timber:'#594238', tile:'#6a666a', rug:'#653c44', velvet:'#343b56',
    rock:'#3b4656', shale:'#566277', pool:'#225769', fence:'#313e46'
  };
  const materials={};
  for(const [name,hex] of Object.entries(colors)){
    const m=new B.StandardMaterial('Gotham '+name,scene);
    m.diffuseColor=B.Color3.FromHexString(hex);
    m.specularColor.set(.08,.079,.094);
    if(['white','amber','cold','red','pink','green'].includes(name)){
      m.emissiveColor=m.diffuseColor.scale(.72);
      m.specularColor.set(0,0,0);
    }
    if(['asphalt','glass','pool','tile','tin'].includes(name)){
      m.specularColor.set(.28,.30,.38);m.specularPower=48;
    }
    materials[name]=m;
  }
  let rng=91210;
  function random(){
    rng=(Math.imul(1664525,rng)+1013904223)>>>0;
    return rng/4294967296;
  }
  function texture(key,masonry){
    const tex=new B.DynamicTexture('Gotham '+key+' grain',{width:128,height:128},scene,true);
    const c=tex.getContext();c.fillStyle='#d0ced0';c.fillRect(0,0,128,128);
    for(let i=0;i<1600;i++){
      c.fillStyle=i%2?'rgba(16,14,24,.12)':'rgba(252,244,241,.16)';
      c.fillRect(random()*128,random()*128,1+random()*3,1+random()*2);
    }
    if(masonry){
      c.strokeStyle='rgba(55,48,56,.36)';
      for(let row=0;row<8;row++){
        const y=row*16;
        c.beginPath();c.moveTo(0,y);c.lineTo(128,y);c.stroke();
        for(let x=(row%2)*16;x<128;x+=32){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+16);c.stroke();}
      }
    }
    tex.wrapU=B.Texture.WRAP_ADDRESSMODE;tex.wrapV=B.Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel=4;tex.update();
    materials[key].diffuseTexture=tex;
  }
  for(const k of ['asphalt','walk','stone','brick','brickRed','plaster','tile','roof'])texture(k,k==='stone'||k.startsWith('brick'));

  function node(name,parent=root){
    const t=new B.TransformNode(name,scene);t.parent=parent;return t;
  }
  function group(name,parent=root){return {root:node(name,parent),by:new Map(),signs:[]};}
  function add(g,mesh,u,y,v,key,batched=true){
    const [x,z]=toWorld(u,v);
    mesh.parent=g.root;mesh.position.set(x,y,z);mesh.material=materials[key];mesh.isPickable=false;
    if(batched){if(!g.by.has(key))g.by.set(key,[]);g.by.get(key).push(mesh);}
    return mesh;
  }
  function finish(g){
    for(const list of g.by.values()){
      if(list.length<2)continue;
      const merged=B.Mesh.MergeMeshes(list,true,true);
      if(!merged)continue;
      merged.bakeTransformIntoVertices(g.root.computeWorldMatrix(true).clone().invert());
      merged.parent=g.root;merged.isPickable=false;
    }
    g.by.clear();
  }
  function release(g){
    if(!g)return;
    for(const m of g.signs)m.dispose(false,true);
    g.root.dispose(false,false);
  }
  function box(g,name,u,y,v,w,h,d,key,batched=true){
    const m=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
    if(materials[key].diffuseTexture&&key!=='lightPatch'){
      const p=m.getVerticesData(B.VertexBuffer.PositionKind);
      const n=m.getVerticesData(B.VertexBuffer.NormalKind),uv=[];
      const scale=key==='asphalt'?7:key==='walk'?4.3:2.6;
      for(let i=0;i<p.length;i+=3){
        const a=p[i]+u,b=p[i+1]+y,c=p[i+2]+v;
        if(Math.abs(n[i+1])>.6)uv.push(a/scale,c/scale);
        else if(Math.abs(n[i])>.6)uv.push(c/scale,b/scale);
        else uv.push(a/scale,b/scale);
      }
      m.setVerticesData(B.VertexBuffer.UVKind,uv);
    }
    return add(g,m,u,y,v,key,batched);
  }
  function cylinder(g,name,u,y,v,width,height,key,top=width){
    return add(g,B.MeshBuilder.CreateCylinder(name,{height,diameterTop:top,diameterBottom:width,tessellation:8},scene),u,y,v,key);
  }
  function rock(g,name,u,y,v,w,h,d,key){
    const m=add(g,B.MeshBuilder.CreatePolyhedron(name,{type:1,size:1,flat:true},scene),u,y,v,key);
    m.scaling.set(w/2,h/2,d/2);m.rotation.y=random()*6;
    return m;
  }
  function beam(g,name,a,b,width,height,key){
    const [u,y,v]=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
    const dx=-(b[0]-a[0]),dy=b[1]-a[1],dz=b[2]-a[2];
    const t=new B.Vector3(dx,dy,dz).normalize();
    const ref=Math.abs(t.y)>.91?new B.Vector3(1,0,0):B.Vector3.Up();
    const x=B.Vector3.Cross(ref,t).normalize(),z=B.Vector3.Cross(x,t).normalize();
    const m=box(g,name,u,y,v,width,Math.hypot(dx,dy,dz),height,key);
    m.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(x,t,z);
    return m;
  }
  function lines(points,key,g,w,y,h=.025){
    for(let i=0;i<points.length-1;i++){
      const [u,v]=points[i],[a,b]=points[i+1];
      const length=Math.hypot(a-u,b-v);
      const m=box(g,key+' strip',(u+a)/2,y,(v+b)/2,w,h,length,key);
      m.rotation.y=Math.atan2(u-a,b-v);
    }
  }
  function surface(g,name,polygon,y,key){
    const center=polygon.reduce((p,q)=>[p[0]+q[0]/polygon.length,p[1]+q[1]/polygon.length],[0,0]);
    const points=[center,...polygon], pos=[], uv=[], idx=[], normal=[];
    for(const [u,v] of points){const [x,z]=toWorld(u,v);pos.push(x,y,z);uv.push(u/8,v/8);normal.push(0,1,0);}
    for(let i=1;i<points.length;i++){
      const next=i===points.length-1?1:i+1;
      const a=points[i],b=points[next], winding=(a[0]-center[0])*(b[1]-center[1])-(a[1]-center[1])*(b[0]-center[0]);
      idx.push(...(winding>=0?[0,next,i]:[0,i,next]));
    }
    const m=new B.Mesh(name,scene),data=new B.VertexData();
    Object.assign(data,{positions:pos,indices:idx,normals:normal,uvs:uv});data.applyToMesh(m);
    return add(g,m,-86,y-y,657.4,key);
  }
  function sign(g,label,u,y,v,width,height,face='south',color='#ffdf95'){
    const tx=new B.DynamicTexture('Gotham sign '+label,{width:width>10?512:256,height:96},scene,false);
    const c=tx.getContext(),sz=tx.getSize();
    c.fillStyle='#181e2a';c.fillRect(0,0,sz.width,sz.height);
    c.strokeStyle=color;c.lineWidth=3;c.strokeRect(5,5,sz.width-10,sz.height-10);
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.font='bold 47px Georgia';
    c.fillText(label,sz.width/2,sz.height/2,sz.width-29);tx.update();
    const m=new B.StandardMaterial('Gotham sign '+label,scene);
    m.diffuseTexture=tx;m.emissiveTexture=tx;m.emissiveColor.set(.61,.61,.61);
    m.backFaceCulling=false;g.signs.push(m);
    const p=add(g,B.MeshBuilder.CreatePlane(label,{width,height},scene),u,y,v,'amber',false);
    p.material=m;p.rotation.y=({south:Math.PI,north:0,east:Math.PI*.5,west:-Math.PI*.5})[face];
  }
  function inside(u,v,p){
    let value=false;
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const [a,b]=p[i],[c,d]=p[j];
      if((b>v)!==(d>v)&&u<(c-a)*(v-b)/(d-b)+a)value=!value;
    }
    return value;
  }
  function distance(u,v,a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz)));
    return Math.hypot(u-a[0]-t*dx,v-a[1]-t*dz);
  }
  function onBridge(u,v,w=0){
    return bridges.some(b=>b.path.slice(1).some((p,i)=>distance(u,v,b.path[i],p)<b.width/2-w));
  }
  function land(u,v,w=0){
    if(onBridge(u,v,w))return true;
    return islands.some(p=>inside(u,v,p)&&(!w||p.every((q,i)=>distance(u,v,q,p[(i+1)%p.length])>=w)));
  }
  const landGroup=group('Gotham islands, boulevards and causeways');
  for(const [j,p] of islands.entries()){
    surface(landGroup,'Gotham ground '+j,p,-.02,'bed');
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length];
      const q=box(landGroup,'harbor retaining blocks',(a[0]+b[0])/2,-1.21,(a[1]+b[1])/2,
        1.6,2.30,Math.hypot(a[0]-b[0],a[1]-b[1])+.6,'stone');
      q.rotation.y=Math.atan2(a[0]-b[0],b[1]-a[1]);
      if(i%2===0)rock(landGroup,'riprap',a[0],-.94,a[1],2.8,1.3,3.7,'rock');
    }
  }
  function paved(path,w,bridge=false){
    for(let i=0;i<path.length-1;i++){
      const a=path[i],b=path[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const angle=Math.atan2(a[0]-b[0],b[1]-a[1]),middle=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      const deck=box(landGroup,'pavement edge',middle[0],bridge?-.22:-.055,middle[1],
        bridge?w+.16:w+4.1,bridge?.47:.11,len+1.4,bridge?'stone':'walk');
      deck.rotation.y=angle;
      const road=box(landGroup,'wet asphalt',middle[0],.006+i*.0007,middle[1],w,.045,len+.7,'asphalt');
      road.rotation.y=angle;
      if(w>=14){
        for(let k=4;k<len-2;k+=12){
          const t=k/len;
          const dash=box(landGroup,'lane reflector',a[0]+(b[0]-a[0])*t,.033,a[1]+(b[1]-a[1])*t,.089,.017,4.7,'yellow');
          dash.rotation.y=angle;
        }
      }
      if(bridge){
        const nx=(b[1]-a[1])/len,nz=(a[0]-b[0])/len;
        for(const side of [-1,1]){
          const u=nx*side*w/2,v=nz*side*w/2;
          for(const y of [.29,1.06])lines([[a[0]+u,a[1]+v],[b[0]+u,b[1]+v]],'metal',landGroup,.17,y,.14);
          for(let k=2;k<len;k+=5.2){
            const t=k/len;
            const x=a[0]+(b[0]-a[0])*t+u,z=a[1]+(b[1]-a[1])*t+v;
            box(landGroup,'bridge baluster',x,.54,z,.14,1.08,.14,'tin');
            if(k%4<1)box(landGroup,'rail reflector',x,1.13,z,.13,.12,.13,'amber');
          }
        }
        for(let k=5;k<len;k+=20){
          const t=k/len;
          box(landGroup,'bridge pier',a[0]+(b[0]-a[0])*t,-1.52,a[1]+(b[1]-a[1])*t,2.6,2.48,3.1,'stone');
        }
      }
    }
  }
  for(const [p,w] of roads)paved(p,w);
  for(const b of bridges)paved(b.path,b.width,true);
  for(const [u,v,w,d] of alleyLots)box(landGroup,'paved courtyard',u+w/2,.001,v+d/2,w,.035,d,'walk');
  for(const [u,v,w,d] of parks)box(landGroup,'park lawn',u+w/2,.004,v+d/2,w,.048,d,'sod');
  for(const [u,v,axis] of [[133,648,'x'],[487,496,'x'],[671,495,'x'],[692,724,'z'],[486,721,'x'],[398,722,'z']]){
    for(let k=-3;k<=3;k++){
      box(landGroup,'crosswalk',u+(axis==='x'?k*1.14:0),.040,v+(axis==='z'?k*1.14:0),
        axis==='x'?.49:2.0,.012,axis==='z'?.49:2.0,'paint');
    }
  }
  for(const [u,v] of [[892,815],[844,858],[811,892]]){
    box(landGroup,'harbor cargo pier',u+20,-.25,v,42,.45,8.1,'stone');
    for(let i=0;i<5;i++)cylinder(landGroup,'mooring capstan',u+i*8,.25,v-3.5,.37,.58,'metal');
  }
  finish(landGroup);

  const faceInfo={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]};
  function basis(b){
    const d=faceInfo[b.face], side=[d[1],-d[0]];
    const mid=[b.u+b.w/2,b.v+b.d/2];
    const depth=d[0]?b.w:b.d, span=d[0]?b.d:b.w;
    const pos=(s,t)=>[mid[0]+side[0]*s+d[0]*t,mid[1]+side[1]*s+d[1]*t];
    return {d,side,mid,depth,span,pos,door:pos(0,depth/2)};
  }
  for(const b of buildings)b.plan=basis(b);

  function farBuilding(b){
    const g=group('Distant '+b.name);
    const center=b.plan.mid;
    box(g,b.name,...[center[0],b.h*.46,center[1]],b.w*.98,b.h*.92,b.d*.98,b.skin);
    box(g,'silhouette parapet',center[0],b.h*.93,center[1],b.w*.83,b.h*.13,b.d*.82,'roof');
    if(b.kind==='tower'){
      box(g,'spire base',center[0],b.h*1.03,center[1],b.w*.44,b.h*.14,b.d*.44,'stone');
      cylinder(g,'Wayne Tower spire',center[0],b.h*1.18,center[1],3.4,b.h*.18,'tin',.12);
    }
    if(b.h>18){
      for(const y of [b.h*.29,b.h*.57,b.h*.75]){
        box(g,'far window glow',center[0],y,b.v-.04,b.w*.47,.70,.10,'amber');
        box(g,'far window glow',b.u-.05,y,center[1],.10,.66,b.d*.43,'cold');
      }
    }
    finish(g);return g;
  }
  for(const b of buildings)b.proxy=farBuilding(b);
  const skyline=group('Harbor skyline silhouettes');
  for(let i=0;i<30;i++){
    const u=166+i*25.7,v=1025+random()*92,h=16+random()*83,w=9+random()*17;
    box(skyline,'distant Gotham silhouette',u,h/2-3,v,w,h,12+random()*8,i%3?'tower':'dark');
    box(skyline,'stepped skyline crown',u,h-2.3,v,w*.56,6.8,10,'slate');
    if(i%4===0)cylinder(skyline,'city antenna',u,h+3,v,.42,12,'tin',.07);
    for(let n=0;n<4;n++)box(skyline,'skyline glowing window',u+(n%2?1:-1)*w*.24,h*.27+(n>>1)*h*.31,v-8.8,.65,1.6,.10,n%3?'amber':'cold');
  }
  finish(skyline);

  function facade(b,outer,upper){
    const f=b.plan,d=f.d, mid=f.mid;
    const ground=4.15, door=b.kind==='home'?1.26:2.9;
    const jamb=(f.span-door)/2;
    const put=(g,label,s,y,t,w,h,a,m)=>{
      const [u,v]=f.pos(s,t);
      return box(g,label,u,y,v,d[0]?a:w,h,d[0]?w:a,m);
    };
    for(const side of [-1,1]){
      put(outer,'ground floor masonry',side*(jamb+door)/2,ground/2,f.depth/2,jamb,ground,.35,b.skin);
      put(outer,'foundation course',side*(jamb+door)/2,.34,f.depth/2+.14,jamb,.68,.30,'stone');
      put(outer,'stone entrance surround',side*(door/2+.20),1.58,f.depth/2+.22,.37,3.16,.36,'ivory');
    }
    put(outer,'entrance lintel',0,3.52,f.depth/2,door+.14,1.29,.42,b.skin);
    put(outer,'entrance pediment',0,3.16,f.depth/2+.24,door+.89,.24,.48,'ivory');
    const [rearX,rearZ]=f.pos(0,-f.depth/2);
    box(outer,'rear wall',rearX,ground/2,rearZ,d[0]?.38:f.span,ground,d[0]?f.span:.38,b.skin);
    for(const side of [-1,1]){
      const [u,v]=f.pos(side*f.span/2,0);
      box(outer,'party wall',u,ground/2,v,d[0]?f.depth:.38,ground,d[0]?.38:f.depth,b.skin);
    }
    const doorMesh=put(outer,'street entrance',0,1.42,f.depth/2+.08,door,2.84,.105,'metal');
    // Keep the operable door separate from the merged facade.
    const list=outer.by.get('metal');if(list&&list.at(-1)===doorMesh)list.pop();
    doorMesh.setEnabled(!b.open);
    put(outer,'threshold step',0,.06,f.depth/2+.52,door+.55,.12,1.04,'stone');
    const frontage=[[-1,0],[1,0],[0,-1],[0,1]];
    for(const [fx,fz] of frontage){
      const len=fx?b.d:b.w, center=b.plan.mid;
      const isFront=fx===d[0]&&fz===d[1];
      const near=fx?b.w/2:b.d/2;
      const paint=b.kind==='tower'?'tin':'ivory';
      for(let u=-len/2+1.32;u<len/2-1;u+=b.kind==='home'?2.6:3.7){
        if(isFront&&Math.abs(u)<door/2+1.0)continue;
        const x=center[0]+fx*(near+.241)+(fx?0:u);
        const z=center[1]+fz*(near+.241)+(fx?u:0);
        box(outer,'recessed opening surround',x,2.16,z,fx?.16:1.51,1.84,fx?1.51:.16,'dark');
        const light=(Math.floor(u*2)+Math.round(b.u))%4===0?'amber':b.kind==='club'?'cold':'glass';
        box(outer,'ground glazing',x+fx*.095,2.18,z+fz*.095,fx?.045:1.24,1.53,fx?1.24:.045,light);
        box(outer,'bronze glazing mullion',x+fx*.13,2.18,z+fz*.13,fx?.06:.105,1.55,fx?.105:.06,paint);
        box(outer,'projecting sill',x+fx*.135,1.34,z+fz*.135,fx?.34:1.66,.11,fx?1.66:.34,'stone');
      }
    }
    box(upper,'upper masonry envelope',mid[0],(ground+b.h)/2,mid[1],b.w,b.h-ground,b.d,b.skin);
    for(const y of [ground+.33,b.h-.52]){
      box(upper,'stone string course',mid[0],y,mid[1],b.w+.48,.23,b.d+.49,'ivory');
    }
    const step=b.kind==='tower'?4.2:3.5,windowHeight=b.kind==='tower'?2.5:1.64;
    for(let y=ground+1.69;y<b.h-1.30;y+=step){
      for(const [dx,dz] of frontage){
        const extent=dx?b.w/2:b.d/2, length=dx?b.d:b.w;
        const windowStep=b.kind==='tower'?3.75:b.kind==='home'?2.9:4.15;
        for(let t=-length/2+1.6;t<length/2-.9;t+=windowStep){
          const u=mid[0]+dx*(extent+.092)+(dz?t:0),v=mid[1]+dz*(extent+.092)+(dx?t:0);
          if(b.kind!=='tower'){
            box(upper,'upper masonry reveal',u,y,v,dx?.109:1.60,windowHeight+.29,dx?1.60:.109,'dark');
          }
          const lit=Math.abs(Math.round(t*4+y*13+b.u))%9;
          const tone=lit<2?'amber':lit===2?'cold':'glass';
          box(upper,'upper glazing',u+dx*.085,y,v+dz*.085,dx?.05:1.36,windowHeight,dx?1.36:.05,tone);
          if(b.kind!=='tower')box(upper,'upper sill',u+dx*.101,y-windowHeight/2-.09,v+dz*.10,dx?.30:1.74,.12,dx?1.74:.3,'stone');
        }
      }
    }
    if(['tower','manor','asylum','police','civic'].includes(b.kind)){
      for(const side of [-1,1]){
        for(const offset of [-.39,-.21,.21,.39]){
          box(upper,'projecting masonry pier',mid[0]+b.w*offset,(b.h+ground)/2,mid[1]+side*(b.d/2+.38),
            b.kind==='tower'?1.16:.85,(b.h-ground)*.98,.81,b.kind==='tower'?'tin':'stone');
          box(upper,'pillaster capital',mid[0]+b.w*offset,b.h-1.15,mid[1]+side*(b.d/2+.56),
            1.50,.34,1.13,'ivory');
        }
        box(upper,'pressed stone facade wing',mid[0]+side*(b.w*.48),b.h*.66,mid[1],.85,b.h*.53,1.91,
          b.kind==='tower'?'tower':'stone');
        if(b.kind==='asylum'){
          cylinder(upper,'Arkham slate turret',mid[0]+side*b.w*.41,b.h+3.8,mid[1]-b.d*.33,
            7.2,7.6,'roof',.21);
        }
        if(b.kind==='police'||b.kind==='civic'){
          for(let j=-2;j<=2;j++){
            box(upper,'crenellated stone parapet',mid[0]+side*b.w*.39,b.h+1.32,mid[1]+j*2.22,
              2.4,.74,1.22,'stone');
          }
        }
      }
      if(b.kind==='tower')for(const side of [-1,1]){
        box(upper,'crown vertical brass inset',mid[0]+side*b.w*.21,b.h+9.0,mid[1]+b.d*.265,.36,13.4,.22,'brass');
      }
    }
    if(b.kind==='home'||b.kind==='manor'){
      const ridge=b.kind==='manor'?3.0:1.6;
      const near=box(upper,'standing seam pitched roof',mid[0],b.h+ridge*.48,mid[1]-b.d*.25,b.w+.45,.21,Math.hypot(b.d/2,ridge)+.3,'roof');
      near.rotation.x=-Math.atan2(ridge,b.d/2);
      const far=box(upper,'opposite mansard roof',mid[0],b.h+ridge*.48,mid[1]+b.d*.25,b.w+.45,.21,Math.hypot(b.d/2,ridge)+.3,'roof');
      far.rotation.x=Math.atan2(ridge,b.d/2);
      box(upper,'stone chimney',mid[0]+b.w*.30,b.h+ridge,mid[1]+b.d*.12,1.12,2.25,1.18,'brickRed');
      if(b.kind==='manor'){
        for(const k of [-1,1]){
          box(upper,'manor corner tower',mid[0]+k*(b.w*.40),b.h+1.5,mid[1]+b.d*.32,7.5,7.5,7.5,'stone');
          cylinder(upper,'manor slate pavilion',mid[0]+k*(b.w*.40),b.h+7.2,mid[1]+b.d*.32,9.3,7.0,'roof',.3);
        }
      }
    }else{
      box(upper,'flat roof',mid[0],b.h,mid[1],b.w+.54,.42,b.d+.54,'roof');
      for(const x of [-1,1])box(upper,'parapet',mid[0]+x*b.w/2,b.h+.50,mid[1],.32,1.0,b.d+.4,b.skin);
      for(const z of [-1,1])box(upper,'coping',mid[0],b.h+.50,mid[1]+z*b.d/2,b.w+.4,1.0,.30,b.skin);
      box(upper,'glass clerestory',mid[0]+b.w*.16,b.h+1.20,mid[1],b.w*.32,2.2,b.d*.36,'glass');
      box(upper,'steel service roof',mid[0]+b.w*.16,b.h+2.36,mid[1],b.w*.34,.33,b.d*.38,'tin');
      if(b.kind==='tower'){
        for(const [h,w,dep] of [[4, .85,.80],[8,.65,.63],[12,.49,.44],[17,.24,.29]]){
          box(upper,'Art Deco crown setback',mid[0],b.h+h,mid[1],b.w*w,5.52,b.d*dep,'stone');
          box(upper,'Wayne crown beacon strip',mid[0],b.h+h+2.13,mid[1]-b.d*dep/2,b.w*w*.78,.26,.21,'amber');
        }
        cylinder(upper,'Wayne tower mast',mid[0],b.h+25,mid[1],1.7,12,'tin',.18);
        cylinder(upper,'aviation obstruction light',mid[0],b.h+31,mid[1],.65,.56,'red');
      }
      if(b.kind==='police'||b.kind==='civic'||b.kind==='asylum'){
        const y=b.h+3.0;
        box(upper,'clock tower base',mid[0],y,mid[1],8.8,6.0,7.7,'stone');
        cylinder(upper,'civic rooftop cap',mid[0],y+5.8,mid[1],10.7,6.2,'roof',.65);
      }
    }
    return doorMesh;
  }

  function interior(b,g){
    const {mid,d,pos,depth,span}=b.plan;
    const home=b.kind==='home'||b.kind==='manor';
    const floor=home?'timber':b.kind==='club'?'slate':'tile';
    box(g,'walkable interior flooring',mid[0],.006,mid[1],b.w-.33,.048,b.d-.33,floor);
    function item(name,s,y,t,w,h,l,key) {
      const [u,v]=pos(s,t);
      return box(g,name,u,y,v,d[0]?l:w,h,d[0]?w:l,key);
    }
    for(const side of [-1,1]){
      item('interior wainscot',side*(span/2-.205),.44,0,.12,.88,depth-.38,home?'timber':'stone');
      item('trim cap',side*(span/2-.24),.92,0,.13,.11,depth-.37,'brass');
    }
    item('back panelling',0,.48,-depth/2+.22,span-.35,.96,.12,'timber');
    item('ceiling lighting',0,3.94,depth*.19,Math.min(3.3,span*.37),.075,.37,'white');
    item('ceiling lighting',0,3.94,-depth*.22,Math.min(3.3,span*.37),.075,.37,'white');
    const furniture=[];
    function furnitureItem(name,s,h,t,w,l,k){
      const [u,v]=pos(s,t);
      item(name,s,h/2,t,w,h,l,k);
      furniture.push({u,v,w:(d[0]?l:w)/2,d:(d[0]?w:l)/2});
    }
    if(home){
      const s=span*.24,t=-depth*.04;
      furnitureItem('upholstered couch',-s,.68,t,2.36,.93,'velvet');
      item('sofa cushions',-s,.73,t+.14,2.23,.22,.63,'rug');
      item('sofa back',-s,1.03,t-.34,2.4,.64,.29,'velvet');
      item('woven area rug',-s,.037,t+1.55,Math.min(3.9,span*.40),.025,3.46,'rug');
      furnitureItem('walnut dining table',s,.76,t-.12,Math.min(2.55,span*.23),1.27,'timber');
      for(const k of [-1,1])item('wooden dining chair',s+k*.71,.48,t-1.15,.52,.22,.47,'timber');
      furnitureItem('bookshelves',-s,2.25,-depth*.43,Math.min(3.7,span*.31),.55,'timber');
      for(let j=0;j<8;j++)item('stacked books',-s-1.12+j*.28,.40+(j%3)*.60,-depth*.405,
        .12+(j%2)*.08,.26,.13,j%2?'rug':'ivory');
      furnitureItem('kitchen worktop',s,.95,-depth*.42,Math.min(4.5,span*.34),.68,'ivory');
      item('upper kitchen cabinets',s,2.01,-depth*.47,Math.min(4.5,span*.34),.66,.38,'timber');
      if(b.kind==='home'){
        // Separate the kitchen from the street-facing living area with a walk-through opening.
        const passage=1.7, partition=(span-passage)/2;
        for(const side of [-1,1]){
          furnitureItem('plaster interior partition',side*(partition+passage)/2,3.05,-depth*.20,partition,.17,'plaster');
          item('door casing',side*(passage/2+.08),1.25,-depth*.20,.16,2.50,.35,'timber');
        }
        item('interior doorway head',0,2.69,-depth*.20,passage+.24,.28,.29,'timber');
        furnitureItem('bedstead',-s,.65,-depth*.33,1.66,1.76,'velvet');
        item('folded coverlet',-s,.72,-depth*.28,1.58,.14,.74,'rug');
      }
      if(b.kind==='manor'){
        item('marble entry runner',0,.039,depth*.24,5.2,.025,depth*.46,'rug');
        for(const k of [-1,1])furnitureItem('manor entry column',k*8.5,3.9,depth*.12,.61,.65,'ivory');
        const [x,v]=pos(0,-depth*.25);
        sign(g,'ESTATE ARCHIVES',x,2.78,v,5.4,.56,b.face);
      }
    }else if(b.kind==='theatre'){
      const stageWidth=span*.61;
      furnitureItem('auditorium stage',0,.54,-depth*.38,stageWidth,3.5,'timber');
      item('movie screen',0,2.48,-depth*.43,stageWidth-1,2.82,.19,'white');
      for(let j=0;j<4;j++)for(let k=-3;k<=3;k++){
        if(k===0)continue;
        furnitureItem('cinema seating',k*1.27,.65,-depth*.11+j*1.63,.82,.62,'rug');
        item('cinema seat back',k*1.27,.89,-depth*.11+j*1.63+.30,.81,.48,.16,'rug');
      }
      furnitureItem('ticket counter',span*.27,1.09,depth*.20,4.4,.85,'timber');
    }else if(b.kind==='club'){
      item('dance platform',0,.042,0,span*.48,.057,depth*.39,'glass');
      furnitureItem('back bar',0,1.11,-depth*.42,span*.71,1.15,'timber');
      item('underlit bar front',0,1.21,-depth*.36,span*.71,.07,.18,'cold');
      for(const side of [-1,1])for(let k=0;k<3;k++){
        furnitureItem('lounge booth',side*span*.37,.72,-depth*.19+k*4.6,2.5,1.10,'velvet');
        furnitureItem('lounge table',side*span*.30,.73,-depth*.19+k*4.6-1.36,1.24,.83,'timber');
      }
    }else{
      furnitureItem('reception desk',0,1.09,depth*.17,Math.min(10,span*.45),1.35,'timber');
      item('counter worktop',0,1.14,depth*.17,Math.min(10,span*.45)+.18,.125,1.52,'stone');
      for(const side of [-1,1]){
        for(let k=0;k<3;k++){
          const s=side*span*.30,t=-depth*.19+k*3.9;
          furnitureItem(b.kind==='asylum'?'bench and examination station':'desk and equipment',s,.82,t,2.35,1.01,b.kind==='asylum'?'tin':'timber');
          item('desktop terminal',s,.98,t-.16,.48,.42,.20,'cold');
          item('desk chair',s,.48,t+1.07,.62,.23,.64,'velvet');
        }
        furnitureItem('records cabinet',side*span*.28,1.75,-depth*.42,3.9,.62,'tin');
      }
      item('lobby stone runner',0,.034,depth*.34,span*.22,.024,depth*.28,'ivory');
    }
    return furniture;
  }

  function detailed(b){
    const shell=group(b.name+' street level');
    const upper=group(b.name+' upper facade',shell.root);
    const rooms=group(b.name+' ground floor interior',shell.root);
    const door=facade(b,shell,upper);
    const fixtures=interior(b,rooms);
    const label=b.name.toUpperCase();
    const [u,v]=b.plan.pos(0,b.plan.depth/2+.62);
    sign(shell,label,u,b.kind==='home'?3.58:3.64,v,b.kind==='home'?Math.min(8,b.w*.75):Math.min(21,b.plan.span*.79),
      b.kind==='home'?.56:.87,b.face,b.kind==='club'?'#8ddcf9':b.kind==='theatre'?'#ffc2cf':'#ffde97');
    const marquee=[];
    if(b.kind==='theatre'||b.kind==='club'){
      const d=b.plan.d, depth=2.4;
      const mid=b.plan.pos(0,b.plan.depth/2+depth/2);
      box(shell,'illuminated marquee canopy',mid[0],3.10,mid[1],d[0]?depth:12,.20,d[0]?12:depth,'tin');
      for(let k=-8;k<=8;k++){
        const p=b.plan.pos(k*.65,b.plan.depth/2+depth);
        const bulb=box(shell,'marquee chase bulb',p[0],3.19,p[1],.18,.22,.18,k%3===0?'pink':'amber',false);
        marquee.push(bulb);
      }
    }
    [shell,upper,rooms].forEach(finish);
    rooms.root.setEnabled(false);
    return {shell,upper,rooms,door,fixtures,marquee};
  }

  const streetTiles=new Map();
  function streetTree(g,u,v,scale){
    cylinder(g,'plane tree trunk',u,1.03*scale,v,.27*scale,2.06*scale,'bark',.16*scale);
    beam(g,'plane tree branch',[u,1.3*scale,v],[u-.56*scale,2.23*scale,v+.24],.16*scale,.16*scale,'bark');
    for(const [x,y,z] of [[0,3.06,0],[-.63,2.46,.49],[.68,2.56,.34],[.24,2.82,-.57]]){
      rock(g,'street foliage',u+x*scale,y*scale,v+z*scale,2.55*scale,2.24*scale,2.52*scale,'leaf');
    }
  }
  function lamp(g,u,v,cold=false){
    cylinder(g,'cast iron lamp',u,1.76,v,.14,3.52,'metal',.077);
    cylinder(g,'streetlight lens',u,3.67,v,.32,.28,cold?'cold':'amber',.22);
    cylinder(g,'streetlight crown',u,3.87,v,.44,.16,'metal',.19);
    cylinder(g,'lamp plinth',u,.17,v,.29,.34,'stone');
    const wash=box(g,'light reflected on wet footpath',u,.037,v,1.46,.006,2.51,'lightPatch');
    wash.rotation.y=.18;
  }
  const glow=new B.DynamicTexture('Amber pools on paving',{width:64,height:64},scene,true);
  const gc=glow.getContext(),gradient=gc.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(222,168,97,.30)');
  gradient.addColorStop(1,'rgba(222,168,97,0)');
  gc.fillStyle=gradient;gc.fillRect(0,0,64,64);glow.hasAlpha=true;glow.update();
  const glowMaterial=new B.StandardMaterial('Street pools',scene);
  glowMaterial.diffuseTexture=glow;glowMaterial.useAlphaFromDiffuseTexture=true;
  glowMaterial.disableLighting=true;glowMaterial.disableDepthWrite=true;
  materials.lightPatch=glowMaterial;

  function curbProps(g,u,v,turn){
    box(g,'parking meter',u,.62,v,.095,1.24,.095,'tin');
    box(g,'meter head',u,1.21,v,.25,.29,.16,'tin');
    box(g,'fire hydrant',u+turn*3,.30,v,.27,.61,.26,'red');
    cylinder(g,'fire hydrant cap',u+turn*3,.64,v,.38,.14,'red',.24);
    box(g,'storm drain frame',u,.029,v-.65,.73,.043,.43,'metal');
    for(let i=0;i<4;i++)box(g,'drain grate',u-.26+i*.17,.052,v-.65,.064,.025,.40,'tin');
    cylinder(g,'cast manhole',u+turn*2,.029,v+1.1,.65,.043,'grit');
  }
  function buildStreet(key,ux,vx){
    const g=group('Street detail '+key);
    const inCell=(u,v)=>Math.floor(u/115)===ux&&Math.floor(v/115)===vx;
    for(const [path,w] of roads){
      if(w<12)continue;
      for(let i=0;i<path.length-1;i++){
        const a=path[i],b=path[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<18)continue;
        const nx=(b[1]-a[1])/len,nz=(a[0]-b[0])/len;
        for(let k=10;k<len-6;k+=19){
          const p=k/len;
          for(const side of [-1,1]){
            const u=a[0]+p*(b[0]-a[0])+nx*side*(w/2+1.54);
            const v=a[1]+p*(b[1]-a[1])+nz*side*(w/2+1.54);
            if(inCell(u,v)&&land(u,v,2)&&!buildings.some(b=>u>b.u-2&&u<b.u+b.w+2&&v>b.v-2&&v<b.v+b.d+2)){
              lamp(g,u,v,w>16&&side===1);
              if(k%4<2)curbProps(g,u+1.63,v+1.28,side);
            }
          }
        }
      }
    }
    for(const [u,v,w,d] of parks){
      for(let i=0;i<10;i++){
        const x=u+6+(i%5)*(w-12)/4,z=v+7+Math.floor(i/5)*(d-14);
        if(inCell(x,z))streetTree(g,x,z,.84+((i*7)%5)*.13);
      }
      if(inCell(u+w*.53,v+d*.55)){
        const x=u+w*.53,z=v+d*.55;
        cylinder(g,'park fountain rim',x,.17,z,5.85,.33,'stone');
        cylinder(g,'park fountain water',x,.348,z,5.28,.04,'pool');
        cylinder(g,'park fountain pedestal',x,.62,z,.58,1.24,'ivory');
        for(const k of [-1,1]){
          box(g,'park bench seat',x+k*4.4,.49,z,1.81,.16,.54,'timber');
          box(g,'park bench iron legs',x+k*4.4,.23,z,1.55,.42,.31,'metal');
        }
      }
    }
    for(const [u,v,h] of [[117,657,'GOTHAM HARBOR'],[506,343,'BURNSIDE HEIGHTS'],[515,491,'DIAMOND DISTRICT'],
      [414,712,'OLD GOTHAM'],[510,180,'WAYNE ESTATE'],[1008,532,'ARKHAM ISLAND'],[-14,644,'THE GATES']]){
      if(!inCell(u,v))continue;
      cylinder(g,'district wayfinding pole',u,1.62,v,.15,3.24,'metal');
      sign(g,h,u,3.04,v,5.6,.63,'south','#a9d9d1');
    }
    // For the harbor blocks, silhouettes of street furniture and lit kiosks replace pedestrians.
    for(const [u,v] of [[770,870],[810,880],[853,830],[126,679],[422,494],[685,513]]){
      if(!inCell(u,v))continue;
      box(g,'closed street kiosk',u,1.30,v,2.51,2.60,1.67,'stone');
      box(g,'kiosk light',u,1.82,v+.854,1.87,.72,.052,'amber');
      box(g,'awning',u,2.38,v+.60,2.74,.12,1.76,'roof');
      box(g,'trash bin',u+1.72,.52,v+.22,.53,1.04,.55,'metal');
    }
    finish(g);return g;
  }

  const bridgeProps=group('Storage causeway lighting');
  for(const [u,v] of [[-18,653],[0,641],[19,655],[38,642],[57,659],[76,645],[96,660]]){
    lamp(bridgeProps,u,v,true);
  }
  sign(bridgeProps,'GOTHAM HARBOR',-1,3.84,647,7.5,.68,'west','#a5e1dd');
  sign(bridgeProps,'THE GATES',68,3.84,653,6.5,.68,'east','#ffd081');
  finish(bridgeProps);

  const harborMotion=group('Harbor signal boat');
  const boatBase=[884,870];
  const hull=rock(harborMotion,'low harbor tug hull',boatBase[0],-1.88,boatBase[1],9.9,1.1,4.1,'slate');
  hull.rotation.y=0;
  box(harborMotion,'tug cabin',boatBase[0],-.91,boatBase[1],3.81,1.13,2.36,'tin');
  box(harborMotion,'tug warm windows',boatBase[0],-.57,boatBase[1]+1.2,2.86,.35,.12,'amber');
  box(harborMotion,'tug beacon',boatBase[0]+1.1,-.29,boatBase[1],.29,.29,.29,'red');
  finish(harborMotion);
  // A soft projection on the cloud deck. Its silhouette is drawn for this map.
  const signalTexture=new B.DynamicTexture('Gotham cloud signal',{width:256,height:256},scene,true);
  const sc=signalTexture.getContext();
  const haze=sc.createRadialGradient(128,127,15,128,127,121);
  haze.addColorStop(0,'rgba(220,233,235,.64)');
  haze.addColorStop(.62,'rgba(216,232,237,.48)');
  haze.addColorStop(.82,'rgba(196,221,232,.26)');
  haze.addColorStop(1,'rgba(185,213,225,0)');
  sc.fillStyle=haze;sc.fillRect(0,0,256,256);
  sc.globalCompositeOperation='destination-out';sc.fillStyle='rgba(0,0,0,.93)';
  const silhouette=[[43,98],[69,105],[91,120],[106,113],[113,102],[117,87],[124,98],
    [132,98],[140,87],[142,102],[150,113],[165,120],[188,105],[213,98],
    [203,127],[178,145],[158,145],[143,154],[128,173],[112,154],
    [97,145],[78,145],[54,127]];
  sc.beginPath();sc.moveTo(...silhouette[0]);
  for(const point of silhouette.slice(1))sc.lineTo(...point);
  sc.closePath();sc.fill();sc.globalCompositeOperation='source-over';
  signalTexture.hasAlpha=true;signalTexture.update();
  const signalMat=new B.StandardMaterial('Pale cloud projection',scene);
  signalMat.diffuseTexture=signalTexture;signalMat.emissiveTexture=signalTexture;
  signalMat.emissiveColor.set(.90,.91,.89);signalMat.useAlphaFromDiffuseTexture=true;
  signalMat.disableLighting=true;signalMat.disableDepthWrite=true;signalMat.backFaceCulling=false;
  const signalGroup=group('Gotham skyline cloud signal');
  const projection=add(signalGroup,B.MeshBuilder.CreatePlane('Bat signal',{width:52,height:52,sideOrientation:B.Mesh.DOUBLESIDE},scene),747,77,594,'cold',false);
  projection.material=signalMat;projection.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
  signalGroup.root.setEnabled(false);

  let elapsed=0, underground=false, activeRegion='The Gates';
  const cave = { u:545, v:147, width:49, depth:36, y:-13 };
  const caveGroup=group('Batcave beneath Wayne Manor');
  caveGroup.root.setEnabled(false);
  box(caveGroup,'cavern floor',cave.u,cave.y-.48,cave.v,cave.width,.96,cave.depth,'rock');
  box(caveGroup,'elevated command deck',cave.u+8,cave.y+.07,cave.v-4,15,.14,13,'tin');
  box(caveGroup,'cavern ceiling',cave.u,cave.y+8.7,cave.v,cave.width+2,1.13,cave.depth+2,'rock');
  for(const side of [-1,1]){
    box(caveGroup,'cavern rock face',cave.u+side*cave.width/2,cave.y+4,cave.v,1.5,8.8,cave.depth,'rock');
    box(caveGroup,'cavern rock face',cave.u,cave.y+4,cave.v+side*cave.depth/2,cave.width,8.8,1.5,'rock');
    for(let i=0;i<13;i++){
      rock(caveGroup,'stalactite',cave.u-22+i*3.35,cave.y+7.53,cave.v+side*(14.4+i%3),
        2.4+random()*2,2.7+random()*3.0,2.5+random()*1.5,'shale');
      rock(caveGroup,'split bedrock',cave.u-22+i*3.45,cave.y+1.95,cave.v+side*16,
        3.3,5.2+random()*1.5,3.2,'shale');
    }
  }
  for(let i=0;i<5;i++){
    box(caveGroup,'command screen',cave.u+6+i*2.2,cave.y+2.4,cave.v-9,1.97,1.5,.17,'cold');
    box(caveGroup,'command desk',cave.u+6+i*2.2,cave.y+.57,cave.v-8.5,1.99,1.08,1.2,'metal');
  }
  for(const k of [-1,1]){
    box(caveGroup,'vehicle bay light',cave.u-9,cave.y+.024,cave.v+k*5.0,17.2,.039,.22,'white');
    box(caveGroup,'scaffold service beam',cave.u,cave.y+5.2,cave.v+k*8.4,43,.27,.27,'tin');
    for(let i=0;i<4;i++)box(caveGroup,'cavern practical fixture',cave.u-15+i*9.5,cave.y+5.03,cave.v+k*8.4,1.4,.17,.56,i%2?'white':'cold');
  }
  sign(caveGroup,'BATCAVE',cave.u-13,cave.y+3.8,cave.v-17.14,9.6,1.31,'south','#9ddff6');
  sign(caveGroup,'ESTATE LIFT',cave.u-16,cave.y+2.9,cave.v+17.1,5.4,.62,'north','#ffe3a4');
  finish(caveGroup);
  const caveLight=new B.PointLight('Cave practical fill',new B.Vector3(origin+toWorld(cave.u,cave.v)[0],cave.y+5.9,toWorld(cave.u,cave.v)[1]),scene);
  caveLight.range=35;caveLight.intensity=1.36;caveLight.diffuse.set(.49,.73,1);
  caveLight.includedOnlyMeshes=caveGroup.root.getChildMeshes();
  caveLight.setEnabled(false);

  function interiorPoint(u,v,b) {
    return u>b.u+.25&&u<b.u+b.w-.25&&v>b.v+.25&&v<b.v+b.d-.25;
  }
  function layout(u,v) {
    if(u < 89)return u< -18?'The Gates':'Storage Causeway';
    if(inside(u,v,manor))return 'Wayne Manor';
    if(inside(u,v,arkham))return 'Arkham Island';
    if(onBridge(u,v))return v<272?'Manor Bridge':'Arkham Bridge';
    if(v>748&&u>500)return 'Gotham Harbor';
    if(v<490&&u<501)return 'Burnside Heights';
    if(u<498)return 'Old Gotham';
    return 'Downtown Gotham';
  }
  function configureUnderground(enabled){
    underground=enabled;
    landGroup.root.setEnabled(!enabled);
    bridgeProps.root.setEnabled(!enabled);
    skyline.root.setEnabled(!enabled);
    harborMotion.root.setEnabled(!enabled);
    signalGroup.root.setEnabled(!enabled);
    for(const b of buildings){
      b.proxy.root.setEnabled(!enabled&&!b.detail);
      b.detail?.shell.root.setEnabled(!enabled);
    }
    for(const g of streetTiles.values())g.root.setEnabled(!enabled);
    caveGroup.root.setEnabled(enabled);
    caveLight.setEnabled(enabled);
  }
  function setActive(on){
    if(!on&&underground)configureUnderground(false);
    root.setEnabled(on);
    caveLight.setEnabled(on&&underground);
  }
  function nearEntrance(u,v,b,radius){
    const p=b.plan;
    const transverse=(u-p.door[0])*p.side[0]+(v-p.door[1])*p.side[1];
    const out=(u-p.door[0])*p.d[0]+(v-p.door[1])*p.d[1];
    return Math.abs(transverse)<(b.kind==='home'?.63:1.45)-radius&&Math.abs(out)<.63;
  }
  function playerCanWalk(x,z,radius=.29){
    const [u,v]=toCity(x,z);
    if(underground)return Math.abs(u-cave.u)<cave.width/2-1.25&&Math.abs(v-cave.v)<cave.depth/2-1.25;
    if(!land(u,v,radius))return false;
    for(const b of buildings){
      if(u<b.u-radius||u>b.u+b.w+radius||v<b.v-radius||v>b.v+b.d+radius)continue;
      if(b.open&&nearEntrance(u,v,b,radius))continue;
      const wellInside=u>b.u+.20+radius&&u<b.u+b.w-.20-radius&&v>b.v+.20+radius&&v<b.v+b.d-.20-radius;
      if(!wellInside)return false;
      if(b.detail?.fixtures.some(item=>Math.abs(u-item.u)<item.w+radius&&Math.abs(v-item.v)<item.d+radius))return false;
    }
    return true;
  }
  function carCanDrive(x,z,yaw,hw,hd){
    const [u,v]=toCity(x,z), sc=Math.sin(yaw),cc=Math.cos(yaw);
    for(const side of [-1,1])for(const end of [-1,1]){
      if(!land(u-side*cc*hw-end*sc*hd,v-side*sc*hw+end*cc*hd))return false;
    }
    const c=Math.abs(cc),s=Math.abs(sc),xReach=hw*c+hd*s,zReach=hw*s+hd*c;
    return !buildings.some(b=>{
      const dx=b.u+b.w/2-u,dz=b.v+b.d/2-v,w=b.w/2,d=b.d/2;
      return Math.abs(dx)<w+xReach&&Math.abs(dz)<d+zReach&&
        Math.abs(dx*cc+dz*sc)<hw+w*c+d*s&&Math.abs(-dx*sc+dz*cc)<hd+w*s+d*c;
    });
  }
  const estate=buildings.find(b=>b.kind==='manor');
  function nearby(x,z){
    const [u,v]=toCity(x,z);
    if(underground){
      if(Math.hypot(u-(cave.u-16),v-(cave.v+14.2))<3.4){
        return {title:'Return to Wayne Manor',kind:'lift',run(){
          configureUnderground(false);
          return {position:[...toWorld(estate.u+estate.w/2,estate.v+9),0],message:'Wayne Manor'};
        }};
      }
      return null;
    }
    if(interiorPoint(u,v,estate)&&Math.hypot(u-(estate.u+estate.w/2),v-(estate.v+9))<3.3){
      return {title:'Descend to the Batcave',kind:'lift',run(){
        configureUnderground(true);
        return {position:[...toWorld(cave.u-16,cave.v+13.5),cave.y],message:'Batcave'};
      }};
    }
    for(const b of buildings){
      if(Math.hypot(u-b.plan.door[0],v-b.plan.door[1])<3.2 && !b.open && b.detail){
        return {title:'Open door',kind:'door',run(){
          b.open=true;b.detail.door.setEnabled(false);return {message:b.name};
        }};
      }
    }
    return null;
  }
  function camera(x,z,dx,dz,radius){
    if(underground)return Math.min(5,radius);
    const [u,v]=toCity(x,z);
    const b=buildings.find(k=>interiorPoint(u,v,k));
    if(!b)return radius;
    const limits=[dx>0?(u-b.u)/dx:dx<0?(b.u+b.w-u)/-dx:Infinity,
      dz>0?(b.v+b.d-v)/dz:dz<0?(v-b.v)/-dz:Infinity];
    return Math.max(.82,Math.min(radius,...limits)-.27);
  }
  function step(dt,x,z,cutaway,driving=false){
    const [u,v]=toCity(x,z);
    elapsed+=dt;
    harborMotion.root.position.x=Math.sin(elapsed*.084)*24;
    harborMotion.root.position.z=Math.sin(elapsed*.14)*3.7;
    activeRegion=underground?'Batcave':layout(u,v);
    if(underground)return activeRegion;
    signalGroup.root.setEnabled(Math.hypot(u-747,v-594)<305);
    projection.position.x=toWorld(747,594)[0]+Math.sin(elapsed*.31)*9;
    projection.position.y=77+Math.sin(elapsed*.18)*4;
    projection.visibility=.76+Math.sin(elapsed*.47)*.2;
    const targets=buildings.map(b=>[b,Math.hypot(b.plan.mid[0]-u,b.plan.mid[1]-v)])
      .sort((a,b)=>a[1]-b[1]);
    let loadBudget=1;
    for(const [b,d] of targets){
      if(!b.detail&&d<142&&loadBudget){
        b.detail=detailed(b);b.proxy.root.setEnabled(false);loadBudget--;
      }else if(b.detail&&d>205){
        release(b.detail.rooms);release(b.detail.upper);release(b.detail.shell);
        b.detail=null;b.proxy.root.setEnabled(true);
      }
      if(b.detail){
        const within=interiorPoint(u,v,b);
        b.detail.upper.root.setEnabled(!within||!cutaway);
        b.detail.rooms.root.setEnabled(!driving&&(within||d<45&&b.open));
        for(let k=0;k<b.detail.marquee.length;k++){
          b.detail.marquee[k].visibility=((Math.floor(elapsed*7)+k)%7)<5?1:.32;
        }
      }
    }
    const a=Math.floor(u/115),c=Math.floor(v/115);
    if(u> -35&&loadBudget){
      outer:for(const r of [0,1])for(let x=a-r;x<=a+r;x++)for(let z=c-r;z<=c+r;z++){
        const key=x+':'+z;
        if(!streetTiles.has(key)){streetTiles.set(key,buildStreet(key,x,z));break outer;}
      }
    }
    for(const [key,g] of streetTiles){
      const [x,z]=key.split(':').map(Number);
      if(Math.abs(x-a)>1||Math.abs(z-c)>1){release(g);streetTiles.delete(key);}
    }
    return activeRegion;
  }
  return {
    setActive, playerCanWalk, carCanDrive, floorHeight:()=>underground?cave.y:0,
    nearby, step, camera, isBridge:(x,z)=>onBridge(...toCity(x,z)),
    inWorld:(x,z)=>land(...toCity(x,z)),
    get underground(){return underground;},
  };
}
