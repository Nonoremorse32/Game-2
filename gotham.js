const GAME_GRASS_COLOR='#405b47';
// Sign faces share small, reference-counted texture pages. The solid plate is a separate mesh.
const citySignAtlases=new WeakMap();
function citySignFace(B,scene,label,width,height,color='#ffdf95',theme='bronze'){
  let atlas=citySignAtlases.get(scene);
  if(!atlas){
    atlas={pages:[],labels:new Map()};
    citySignAtlases.set(scene,atlas);
    scene.onBeforeRenderObservable.add(()=>{
      for(const page of atlas.pages)if(page.dirty){
        page.texture.update();
        page.dirty=false;
      }
    });
  }
  const key=[label,width,height,color,theme].join('|');
  let entry=atlas.labels.get(key);
  const cellW=256,cellH=64,pageW=1024,pageH=512;
  if(!entry){
    let page=atlas.pages.find(p=>p.free.length);
    if(!page){
      const texture=new B.DynamicTexture('City signage atlas',{width:pageW,height:pageH},scene,false);
      const material=new B.StandardMaterial('One-sided city signs',scene);
      material.diffuseTexture=texture;material.emissiveTexture=texture;
      material.emissiveColor.set(.49,.47,.43);
      material.specularColor.set(0,0,0);
      material.backFaceCulling=true;
      texture.wrapU=B.Texture.CLAMP_ADDRESSMODE;texture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
      page={texture,material,free:Array.from({length:32},(_,i)=>31-i),dirty:false};
      atlas.pages.push(page);
    }
    const slot=page.free.pop(), x=slot%4*cellW,y=Math.floor(slot/4)*cellH;
    const w=248,h=Math.max(17,Math.min(60,Math.round(248*height/width)));
    const a=x+4,b=y+Math.round((64-h)*.50), c=page.texture.getContext();
    const fade=c.createLinearGradient(a,b,a,b+h);
    fade.addColorStop(0,theme==='wayfinding'?'#22444a':'#2c303c');
    fade.addColorStop(1,theme==='wayfinding'?'#132a31':'#171b25');
    c.fillStyle=fade;c.fillRect(a,b,w,h);
    c.lineWidth=1.4;c.strokeStyle=color;c.strokeRect(a+2,b+2,w-4,h-4);
    c.fillStyle='rgba(255,232,184,.18)';c.fillRect(a+5,b+5,w-10,1);
    const font=Math.min(Math.round(h*.64),Math.floor(218/Math.max(1,label.length)*1.68));
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
    c.font='bold '+font+'px '+(theme==='wayfinding'?'sans-serif':'Georgia');
    c.fillText(label,a+w/2,b+h*.52,w-16);
    page.dirty=true;
    entry={slot,page,ref:0,uv:[(a+1)/pageW,1-(b+h-1)/pageH,(a+w-1)/pageW,1-(b+1)/pageH]};
    atlas.labels.set(key,entry);
  }
  const plane=B.MeshBuilder.CreatePlane(label,{width,height,sideOrientation:B.Mesh.FRONTSIDE},scene);
  plane.material=entry.page.material;plane.isPickable=false;
  const uv=plane.getVerticesData(B.VertexBuffer.UVKind), [u1,v1,u2,v2]=entry.uv;
  for(let i=0;i<uv.length;i+=2){
    uv[i]=u1+(u2-u1)*uv[i];
    uv[i+1]=v1+(v2-v1)*uv[i+1];
  }
  plane.setVerticesData(B.VertexBuffer.UVKind,uv);
  entry.ref++;
  plane.onDisposeObservable.add(()=>{
    if(--entry.ref)return;
    entry.page.free.push(entry.slot);
    atlas.labels.delete(key);
    // Keep one reusable page warm and return empty overflow pages to the GPU.
    if(entry.page.free.length===32&&atlas.pages.length>1){
      atlas.pages.splice(atlas.pages.indexOf(entry.page),1);
      entry.page.material.dispose(false,true);
    }
  });
  return plane;
}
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
  const manor=Array.from({length:96},(_,i)=>{const a=i*Math.PI/48,r=1+.012*Math.sin(a*5)+.01*Math.cos(a*9);return [514+147*Math.cos(a)*r,107+118*Math.sin(a)*r];});
  // Surveyed shoreline and summit. The sculpted façade is independent of this terrain.
  const arkham=[[946,508],[953,491],[973,473],[1008,451],[1046,440],[1073,435],[1108,444],
    [1131,442],[1154,456],[1173,485],[1178,511],[1174,538],[1179,570],[1165,596],
    [1138,616],[1105,626],[1072,628],[1042,623],[1011,615],[989,599],[969,577],[954,567],[947,549]];
  const arkhamY=12, arkhamRoadV=534, arkhamRampStart=955, arkhamRampEnd=1011;
  const arkhamClamp=x=>Math.max(0,Math.min(1,x));
  const arkhamEase=x=>{x=arkhamClamp(x);return x*x*(3-2*x);};
  function arkhamRamp(u){
    const run=arkhamRampEnd-arkhamRampStart,t=Math.max(0,Math.min(run,u-arkhamRampStart)),e=6,g=arkhamY/(run-e);
    return t<e?g*t*t/(2*e):t>run-e?arkhamY-g*(run-t)**2/(2*e):g*(t-e/2);
  }
  function arkhamLane(u){
    const t=arkhamClamp((u-arkhamRampStart)/(arkhamRampEnd-arkhamRampStart));
    return arkhamRoadV+8.5*Math.sin(Math.PI*t)**2;
  }
  function arkhamHeight(u,v){
    const dx=(u-1063)/119,dz=(v-533)/98,a=Math.atan2(dz,dx);
    const radial=Math.hypot(dx,dz),foot=1+.026*Math.sin(a*5+.6)+.042*Math.cos(a*3-1);
    const cut=(foot-radial)/.38+.105*Math.sin(a*12+.54)+.083*Math.cos(a*19-.81);
    // The first rock bed extends farther toward the tide; upper shelves recede irregularly.
    const lower=arkhamEase((cut-.019)/.17),middle=arkhamEase((cut-.263)/.19),upper=arkhamEase((cut-.55)/.18);
    const joints=1-2*Math.abs(Math.sin(a*18.1+cut*3.4+.36*Math.sin(a*5)));
    const fissures=1-2*Math.abs(Math.sin(.21*u-.33*v+2.7*cut));
    const exposed=Math.sin(Math.PI*arkhamClamp((cut+.16)/.92));
    const flank=3.38*lower+4.21*middle+4.41*upper+
      (.92*joints+.69*fissures+.36*Math.sin(u*.67+v*.39))*exposed-.75*(1-lower);
    const pad=Math.min(arkhamEase((u-998)/13),arkhamEase((1159-u)/12),
      arkhamEase((v-481)/10),arkhamEase((590-v)/11));
    let height=flank+(arkhamY-flank)*pad;
    if(u<=1041){
      const verge=arkhamEase((Math.abs(v-arkhamLane(u))-8.8)/14);
      height=arkhamRamp(u)+(height-arkhamRamp(u))*verge;
    }
    return height;
  }
  function arkhamGrade(u,v){return Math.hypot(arkhamHeight(u+.5,v)-arkhamHeight(u-.5,v),arkhamHeight(u,v+.5)-arkhamHeight(u,v-.5));}
  const islands = [main,manor,arkham];
  const bridges = [
    { name:'Storage Causeway', path:[[-16,647],[33,648],[91,654]], width:15, brass:true },
    { name:'Manor Bridge', path:[[508,272],[508,239],[510,222],[510,213]], width:15, brass:true },
    { name:'Arkham Bridge', path:[[901,514],[926,525],[945,534],[955,534]], width:15 },
  ];
  const harborDecks=[
    {u:874,v:786,w:54,d:12,drive:false},
    {u:854,v:817,w:73,d:17,drive:true},
    {u:842,v:834,w:21,d:40,drive:true},
    {u:848,v:865,w:59,d:11,drive:true},
    {u:904,v:834,w:8,d:31,drive:false},
    {u:825,v:844,w:17,d:12,drive:true}
  ];
  const harborDeckAt=(u,v,r=0)=>harborDecks.find(d=>
    u>=d.u+r&&u<=d.u+d.w-r&&v>=d.v+r&&v<=d.v+d.d-r);
  const ridgePath=[
    [272,338.92,0],[290,310,3.2],[319,303,5.9],[348,302,6.2],
    [418,302,6.2],[447,307,5.6],[467,324,2.2],[480,339,0]
  ];
  const ridgeDeckHalf=5.2, ridgeWalkHalf=7.0;
  const ridgeSegments=ridgePath.slice(1).map((b,i)=>{
    const a=ridgePath[i], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    return {a,b,length,ux:(b[0]-a[0])/length,uz:(b[1]-a[1])/length};
  });
  function ridgeAt(u,v){
    if(u<264||u>489||v<290||v>348)return null;
    let nearest=null;
    for(const seg of ridgeSegments){
      const {a,b,length,ux,uz}=seg;
      const t=Math.max(0,Math.min(1,((u-a[0])*ux+(v-a[1])*uz)/length));
      const dist=Math.hypot(u-a[0]-t*length*ux,v-a[1]-t*length*uz);
      if((!nearest||dist<nearest.dist)&&dist<ridgeWalkHalf+1)
        nearest={dist,y:a[2]+(b[2]-a[2])*t};
    }
    return nearest;
  }
  const ridgeHouseLots=[
    {u:327,v:278,w:16,d:16,level:6.2},
    {u:346,v:278,w:19,d:16,level:6.2},
    {u:390,v:278,w:17,d:16,level:6.2},
    {u:409,v:278,w:18,d:16,level:6.2}
  ];
  const ridgeTerraces=[[322,275,365,297],[388,275,429,297]];
  const onRidgeTerrace=(u,v)=>ridgeTerraces.some(([a,b,c,d])=>u>a&&u<c&&v>b&&v<d);
  const underpassAt=(u,v)=>u>367.2&&u<382.8&&v>284&&v<340;
  const ridgeLevel=(u,v,y)=>{
    if(onRidgeTerrace(u,v)&&y>4.5)return 6.2;
    const deck=ridgeAt(u,v);
    if(!deck||deck.dist>ridgeWalkHalf)return null;
    if(underpassAt(u,v)&&y<2.5)return null;
    return deck.y+(deck.dist>ridgeDeckHalf?.115:.042);
  };
  const districtObstacles=[];
  const roads = [
    [[[490,924],[490,876],[500,730],[500,504],[500,339],[507,303],[508,272]],19],
    [[[118,503],[261,504],[393,505],[500,504],[681,504],[870,505],[907,515]],18],
    [[[117,728],[256,730],[394,729],[500,730],[685,727],[855,727],[901,698]],18],
    [[[150,816],[244,883],[397,878],[490,876],[701,879],[814,844],[851,802],[870,727],[871,597],[870,505]],13],
    [[[393,505],[393,624],[394,729],[397,878]],12],
    [[[680,385],[681,504],[683,617],[685,727],[701,879]],13],
    [[[125,503],[132,621],[134,728],[150,816]],12],
    [[[140,622],[266,623],[393,624],[500,624]],11],
    [[[500,603],[615,603],[683,617],[871,597]],12],
    [[[500,339],[578,321],[635,341],[680,385],[747,371],[843,390],[881,432]],13],
    [[[145,397],[200,350],[304,334],[396,339],[500,339]],13],
    [[[84,654],[134,658]],15],
    [[[225,504],[226,622],[226,642]],10],
    [[[317,505],[317,624],[319,728],[321,815],[326,869]],12],
    [[[391,340],[392,366]],10],
    [[[322,438],[397,438],[500,438],[567,438],[635,439],[682,437]],12],
    [[[231,350],[232,433],[232,503]],11],
    [[[568,438],[568,504]],11],
    [[[634,342],[635,438],[635,504]],12],
    [[[610,507],[610,600],[610,728]],11],
    [[[765,506],[765,599]],11],
    [[[500,662],[566,662],[610,662],[683,663]],11],
    [[[135,815],[245,814],[321,815],[396,815]],11],
    [[[500,818],[544,818],[681,819],[704,821]],12],
    [[[540,733],[544,818],[544,875]],11],
    [[[844,390],[840,467],[870,505]],10],
    [[[765,506],[765,460]],10],
    [[[374.8,337.9],[374.8,289.5]],8.0],
    [[[840.4,814],[854.5,825.5],[875,825.5]],8.3],
    [[[805,846.8],[828,848.5],[850,850]],8.0],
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
    ['asylum','Arkham Asylum',1036.8,497,51.2,74,36,'asylumStone','asylum','west'],
    ['central-terminal','Gotham Central Station',702,443,46,34,24,'limestone','station','east'],
  ].map(([id,name,u,v,w,d,h,skin,kind,face])=>({id,name,u,v,w,d,h,skin,kind,face,open:false,detail:null,proxy:null,room:null}));
  for(let i=0;i<ridgeHouseLots.length;i++){
    buildings.push({id:'ridge-'+i,name:'Burnside Terrace '+(i+1),...ridgeHouseLots[i],
      h:12+i%3,skin:i%2?'brownstone':'brickRed',kind:'home',face:'south',open:false,detail:null,proxy:null,room:null});
  }
  const originalPark=[333,562,42,37];
  const parkOutline=[[352.55,516.0],[383.7,516.0],[384.34,615.45],
    [326.95,615.45],[326.73,544.25],[352.55,544.25]];
  const parkEntryPoints=[[367.6,516.0],[384.04,567.8],[355.4,615.45],[326.81,570.65]];
  const parkContains=(u,v)=>u>326.6&&u<384.6&&v>515.8&&v<615.7&&inside(u,v,parkOutline);
  const parks = [
    [164,448,49,37],[582,390,35,35],[765,416,47,52],originalPark,
    [155,780,49,23],[283,893,66,21],[514,893,83,25],[781,532,47,41]
  ];
  const colors={
    asylumStone:'#77727a', asylumTrim:'#a39a96', asylumRoof:'#343648', foreshore:'#3a434b', loam:'#323d34', sod:GAME_GRASS_COLOR, hedge:'#394d40',
    leaf:'#405847', bark:'#554540', walk:'#666873', asphalt:'#343947', mortar:'#34313b',
    brick:'#605354', brickRed:'#744b4a', stone:'#6a6b74', plaster:'#a19a8d',
    tower:'#4b5c71', slate:'#344858', metal:'#283640', tin:'#627178', roof:'#303849',
    grit:'#4d5359', ivory:'#a29378', brass:'#9a6e48', yellow:'#bf9c56', paint:'#c4c6ba',
    dark:'#202635', glass:'#30465c', dusk:'#233950', white:'#ffe8b2',
    amber:'#edb565', cold:'#82c7e4', red:'#eb5948', pink:'#eb7fa7', green:'#80c6b0',
    timber:'#594238', tile:'#6a666a', rug:'#653c44', velvet:'#343b56',
    rock:'#3b4656', shale:'#566277', pool:'#225769', fence:'#313e46',
    brownstone:'#6f4e42', limestone:'#938678', concrete:'#676e74', zinc:'#39535c',
    oxidized:'#41685d', blueGlass:'#2e455d', blueSteel:'#32414b', canvas:'#722c40',
    terracotta:'#754d45', cream:'#bfb394', rubber:'#171e27', silver:'#919a9f',
    mint:'#56bf80', hydrantRed:'#9e392c', cobbles:'#96908b', mulch:'#65534a', streetDirt:'#51483e', yellowPaint:'#bb9b56',
    leafSun:'#667655', leafCool:'#455c49', leafDark:'#354837', copperLeaf:'#8b6b48', windowWarm:'#c88c58',
    reveal:'#242831', bronzeStatue:'#566960', copperRoof:'#426e62',
    parkBrick:'#817774', flowerCream:'#e4ba8a', flowerRose:'#c2838b',
    parkWater:'#2a5662', streamWater:'#91b9c1', conservatoryGlass:'#94b5a5',
    lilyGreen:'#537f43', lilyLight:'#78924a', lilyDeep:'#375f43', lilyVein:'#a0b56b', petalPink:'#e69bb2', petalIvory:'#fff0d5', petalGold:'#e6b34d',
    koiOrange:'#e3a15c', koiWhite:'#efe4cb', koiRed:'#a84c39', koiBlack:'#35494d', koiFin:'#c87955', fishEye:'#161d25',
    gardenLeaf:'#5d8241', gardenYoung:'#96ad56', gardenVine:'#4b6937', gardenFruit:'#b74f36', gardenGold:'#d9ae4e', gardenSoil:'#514135', floraMixed:'#ffffff', tomatoRed:'#c34831', tomatoGold:'#d6a13c', tomatoGreen:'#789343'
  };
  const materials={};
  for(const [name,hex] of Object.entries(colors)){
    const m=new B.StandardMaterial('Gotham '+name,scene);
    m.diffuseColor=B.Color3.FromHexString(hex);
    m.specularColor.set(.08,.079,.094);
    if(['white','amber','cold','red','pink','green','cyan','rose','mint'].includes(name)){
      m.emissiveColor=m.diffuseColor.scale(.72);
      m.specularColor.set(0,0,0);
    }
    if(['glass','dusk','blueGlass','pool','tile','tin','brass','silver'].includes(name)){
      const metal=['brass','tin','silver'].includes(name);
      m.specularColor.set(metal?.34:.19,metal?.27:.25,metal?.19:.34);
      m.specularPower=metal?34:72;
    }
    if(name==='asphalt'){
      m.specularColor.set(.055,.068,.084);
      m.specularPower=19;
    }
    materials[name]=m;
  }
  materials.floraMixed.backFaceCulling=false;
  materials.floraMixed.specularColor.set(.025,.025,.025);
  // Starting layout state from .249, independent of surface texture generation.
  let rng=3357028114;
  const earthScale=8;
  function random(){
    rng=(Math.imul(1664525,rng)+1013904223)>>>0;
    return rng/4294967296;
  }
  function texture(key, pattern){
    const size=256, tex=new B.DynamicTexture('Gotham '+key+' color',{width:size,height:size},scene,true);
    const c=tex.getContext(), img=c.createImageData(size,size), heights=new Float32Array(size*size);
    const isRoad=key==='asphalt', bricks=pattern==='brick', slabs=pattern==='slab', setts=pattern==='setts';
    const masonry=bricks||slabs||setts;
    const unit=bricks?16:setts?32:128;
    const mortarWidth=bricks?1.22:setts?2.4:1.7;
    function hash(x,y){
      const n=Math.imul(x+511,374761393)^Math.imul(y+819,668265263);
      return ((Math.imul(n^(n>>>13),1274126177)>>>8)&255)/255;
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=y*size+x, row=Math.floor(y/unit), tile=Math.floor((x+(row%2)*unit)/ (unit*2));
      const dx=(x+(row%2)*unit)%(unit*2),dy=y%unit;
      const seam=Math.min(dx,2*unit-dx,dy,unit-dy);
      const relief=masonry?Math.min(1,seam/mortarWidth):0;
      const broad=(Math.sin(x*Math.PI/32+Math.cos(y*Math.PI/64))*Math.cos(y*Math.PI/32))*.5;
      const weather=hash(x,y), grain=(weather-.5)*(isRoad?25:17);
      const tileTone=masonry?(hash(tile,row)-.5)*32:0;
      const crack=slabs&&Math.abs((x+Math.sin(y*.15)*6+Math.sin(y*.04)*9)%133)<.65?17:0;
      const pebbles=isRoad&&weather>.963?21:0;
      const cloud=Math.cos(x*Math.PI/128+1.7*Math.sin(y*Math.PI/128))*
        Math.sin(y*Math.PI/64-.6*Math.sin(x*Math.PI/128));
      const oil=isRoad?22*Math.max(0,cloud-.21)+9*Math.pow(Math.abs(broad),3):0;
      const dirt=masonry?9*Math.max(0,cloud+.35)+5*(1-relief)*weather:0;
      const floor=masonry?Math.round((1-relief)*(bricks?50:42)):0;
      const grassVariation=key==='sod'?18*Math.sin(x*.047+Math.cos(y*.062))*Math.cos(y*.052)+8*Math.sin(x*.19+y*.11):0;
      const shade=(isRoad?172:203)+grain+tileTone+broad*12+pebbles-floor-crack+grassVariation-oil-dirt;
      img.data[i*4]=shade;img.data[i*4+1]=shade+(key==='sod'?-2:0);img.data[i*4+2]=shade-4;img.data[i*4+3]=255;
      heights[i]=relief*(bricks?.86:.57)+weather*(isRoad?.13:.065)-(crack?.25:0);
    }
    c.putImageData(img,0,0);
    tex.wrapU=B.Texture.WRAP_ADDRESSMODE;tex.wrapV=B.Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel=8;tex.update();
    materials[key].diffuseTexture=tex;
    if(pattern==='earth'||key==='timber'||key==='plaster'||key==='roof')return;
    const bump=new B.DynamicTexture('Gotham '+key+' normal',{width:size,height:size},scene,true);
    const normalContext=bump.getContext(), normalImg=normalContext.createImageData(size,size);
    const at=(x,y)=>heights[(y&255)*size+(x&255)];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const a=(at(x-1,y)-at(x+1,y))*.69,b=(at(x,y+1)-at(x,y-1))*.69;
      const d=Math.hypot(a,b,1);
      normalImg.data[i]=128+a/d*127;normalImg.data[i+1]=128+b/d*127;
      normalImg.data[i+2]=128+127/d;normalImg.data[i+3]=255;
    }
    normalContext.putImageData(normalImg,0,0);bump.update();
    bump.anisotropicFilteringLevel=4;
    materials[key].bumpTexture=bump;
  }
  for(const k of ['asphalt','walk','stone','brick','brickRed','plaster','tile','roof','brownstone','terracotta','concrete','limestone','timber','cobbles','sod','mulch','parkBrick']){
    const pattern=['brick','brickRed','brownstone','terracotta'].includes(k)?'brick':
      ['walk','stone','concrete','limestone','tile','parkBrick'].includes(k)?'slab':k==='cobbles'?'setts':
      ['sod','mulch'].includes(k)?'earth':'grain';
    texture(k,pattern);
  }
  materials.windowWarm.emissiveColor=materials.windowWarm.diffuseColor.scale(.30);

  // All nearby panes share three small painted surface maps. Lower floors get blinds,
  // display silhouettes and reflected sky even while the actual room is streamed out.
  const glazingKeys=['paneDark','paneAmber','paneShop','paneOffice'];
  const glazingPalette=[
    ['#4d6680','#273c54','#121e2b',false,false],
    ['#856749','#d5a36b','#663c29',true,false],
    ['#6d564f','#d39b65','#53352b',true,true],
    ['#718e90','#4f7276','#223745',true,false]
  ];
  for(let i=0;i<glazingKeys.length;i++){
    const [upper,center,lower,lit,retail]=glazingPalette[i];
    const tex=new B.DynamicTexture('Gotham '+glazingKeys[i],{width:64,height:64},scene,true);
    const c=tex.getContext(), background=c.createLinearGradient(0,0,0,64);
    background.addColorStop(0,upper);background.addColorStop(.37,center);background.addColorStop(1,lower);
    c.fillStyle=background;c.fillRect(0,0,64,64);
    if(retail){
      c.fillStyle='#302832';
      c.fillRect(0,52,64,12);c.fillRect(6,42,13,10);c.fillRect(24,37,12,15);c.fillRect(45,45,14,7);
      c.fillStyle='rgba(255,219,152,.76)';c.fillRect(8,8,8,2);c.fillRect(48,8,8,2);
    }else if(lit){
      c.fillStyle='rgba(26,28,40,.28)';
      for(let j=3;j<44;j+=4)c.fillRect(0,j,64,1);
      c.fillStyle='rgba(38,28,30,.34)';c.fillRect(1,0,11,64);c.fillRect(54,0,10,64);
    }else{
      c.fillStyle='rgba(15,27,42,.46)';
      for(let j=0;j<8;j++)c.fillRect(j*8,34+(j*13)%15,8,30);
    }
    const sheen=c.createLinearGradient(0,18,64,38);
    sheen.addColorStop(0,'rgba(160,189,212,0)');sheen.addColorStop(.42,'rgba(160,189,212,0)');
    sheen.addColorStop(.52,'rgba(181,207,220,.19)');sheen.addColorStop(.67,'rgba(175,200,219,0)');
    c.fillStyle=sheen;c.fillRect(0,0,64,64);
    tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;tex.update();
    const m=new B.StandardMaterial('Gotham '+glazingKeys[i],scene);
    m.diffuseTexture=tex;m.emissiveTexture=tex;
    m.emissiveColor.set(lit?.53:.19,lit?.49:.23,lit?.46:.29);
    m.specularColor.set(.20,.25,.31);m.specularPower=63;
    materials[glazingKeys[i]]=m;
  }

  const shadowTexture=new B.DynamicTexture('Shared contact shadow',{width:64,height:64},scene,true);
  const shadowPaint=shadowTexture.getContext(), shadowFade=shadowPaint.createRadialGradient(32,32,0,32,32,31);
  shadowFade.addColorStop(0,'rgba(8,13,23,.76)');
  shadowFade.addColorStop(.36,'rgba(8,13,23,.57)');
  shadowFade.addColorStop(.68,'rgba(10,17,26,.24)');
  shadowFade.addColorStop(1,'rgba(10,17,26,0)');
  shadowPaint.fillStyle=shadowFade;shadowPaint.fillRect(0,0,64,64);
  shadowTexture.wrapU=shadowTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  shadowTexture.hasAlpha=true;shadowTexture.update();
  const shadowMaterial=new B.StandardMaterial('Paved surface contact shadows',scene);
  shadowMaterial.diffuseTexture=shadowTexture;
  shadowMaterial.useAlphaFromDiffuseTexture=true;
  shadowMaterial.disableLighting=true;shadowMaterial.disableDepthWrite=true;
  materials.contactShade=shadowMaterial;
  materials.conservatoryGlass.alpha=.29;
  materials.conservatoryGlass.backFaceCulling=false;
  materials.conservatoryGlass.disableDepthWrite=true;
  materials.conservatoryGlass.specularColor.set(.36,.43,.43);
  materials.conservatoryGlass.specularPower=75;
  materials.streamWater.emissiveColor.set(.13,.23,.27);
  materials.streamWater.specularColor.set(.40,.48,.53);
  materials.parkWater.specularColor.set(.45,.57,.61);
  materials.parkWater.specularPower=62;

  function node(name,parent=root){
    const t=new B.TransformNode(name,scene);t.parent=parent;return t;
  }
  function group(name,parent=root){return {root:node(name,parent),by:new Map()};}
  function add(g,mesh,u,y,v,key,batched=true){
    const [x,z]=toWorld(u,v);
    mesh.parent=g.root;mesh.position.set(x,y,z);mesh.material=materials[key];mesh.isPickable=false;
    if(batched){if(!g.by.has(key))g.by.set(key,[]);g.by.get(key).push(mesh);}
    return mesh;
  }
  function finish(g){
    for(const list of g.by.values()){
      if(list.length<2)continue;
      const compatible=new Map();
      for(const mesh of list){
        const format=mesh.getVerticesDataKinds().sort().join(',');
        if(!compatible.has(format))compatible.set(format,[]);
        compatible.get(format).push(mesh);
      }
      for(const meshes of compatible.values()){
        if(meshes.length<2)continue;
        const merged=B.Mesh.MergeMeshes(meshes,true,true);
        if(!merged)continue;
        merged.bakeTransformIntoVertices(g.root.computeWorldMatrix(true).clone().invert());
        merged.parent=g.root;merged.isPickable=false;
      }
    }
    g.by.clear();
  }
  function release(g){
    if(!g)return;
    g.root.dispose(false,false);
  }
  function box(g,name,u,y,v,w,h,d,key,batched=true){
    const m=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
    if(materials[key].diffuseTexture&&!glazingKeys.includes(key)&&
      !['lightPatch','entryWarm','entryCool','entryRose'].includes(key)){
      const p=m.getVerticesData(B.VertexBuffer.PositionKind);
      const n=m.getVerticesData(B.VertexBuffer.NormalKind),uv=[];
      const scale=key==='sod'?earthScale:key==='asphalt'?5:key==='walk'?3.6:key==='cobbles'?2.7:2.6;
      for(let i=0;i<p.length;i+=3){
        const a=p[i]+u,b=p[i+1]+y,c=p[i+2]+v;
        if(Math.abs(n[i+1])>.6)uv.push((key==='sod'?u-p[i]:a)/scale,c/scale);
        else if(Math.abs(n[i])>.6)uv.push(c/scale,b/scale);
        else uv.push(a/scale,b/scale);
      }
      m.setVerticesData(B.VertexBuffer.UVKind,uv);
    }
    return add(g,m,u,y,v,key,batched);
  }
  function contactShade(g,name,u,v,y,w,d,yaw=0){
    const shadow=add(g,B.MeshBuilder.CreateGround(name,{width:w,height:d},scene),u,y+.006,v,'contactShade');
    shadow.rotation.y=yaw;
    return shadow;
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
  function sign(g,label,u,y,v,width,height,face='south',color='#ffdf95',mount='wall'){
    const [du,dv]=faceInfo[face];
    const yaw={south:Math.PI,north:0,east:Math.PI*.5,west:-Math.PI*.5}[face];
    const supports=mount==='post'?(width>4.5?[-1,1]:[0]):[-1,1];
    for(const side of supports){
      const lateral=side*Math.min(width*.40,8),a=u+dv*lateral,b=v-du*lateral;
      if(mount==='post'){
        const heightToGround=y+height*.30;
        cylinder(g,'cast sign standard',a-du*.14,heightToGround/2,b-dv*.14,.14,heightToGround,'metal',.11);
        cylinder(g,'sign standard shoe',a-du*.14,.11,b-dv*.14,.245,.22,'stone',.195);
      }else{
        beam(g,'bolted sign mounting arm',[a-du*.067,y,b-dv*.067],
          [a-du*.71,y-.16,b-dv*.71],.075,.088,'metal');
      }
    }
    const backing=box(g,'opaque metal sign cabinet',u-du*.073,y,v-dv*.073,width+.12,height+.096,.115,
      mount==='post'?'zinc':'metal');
    backing.rotation.y=yaw;
    const p=citySignFace(B,scene,label,width,height,color,mount==='post'?'wayfinding':'bronze');
    const [x,z]=toWorld(u,v);
    p.parent=g.root;p.position.set(x,y,z);p.rotation.y=yaw;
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
    if(harborDeckAt(u,v))return w===0||[[-w,-w],[-w,w],[w,-w],[w,w]].every(([x,z])=>
      harborDeckAt(u+x,v+z)||inside(u+x,v+z,main));
    return islands.some(p=>inside(u,v,p)&&(!w||p.every((q,i)=>distance(u,v,q,p[(i+1)%p.length])>=w)));
  }
  const districtProfiles={
    townhouse:{skins:['brownstone','brickRed','limestone','terracotta'], width:[9,14], depth:[18,24], height:[10,21], names:['Residences','House','Terrace','Apartments']},
    midrise:{skins:['brickRed','limestone','concrete','brownstone'],width:[14,24],depth:[22,32],height:[19,40],names:['Deli','Pharmacy','Records','Bookshop','Coffee','Laundromat','Florist','Hotel']},
    loft:{skins:['terracotta','concrete','brick','blueSteel'],width:[19,32],depth:[24,41],height:[14,34],names:['Printworks','Market','Foundry','Workshop','Exchange','Lofts']},
    tower:{skins:['limestone','blueGlass','zinc','blueSteel','oxidized'],width:[24,39],depth:[25,42],height:[52,133],names:['Plaza','Center','House','Exchange','Tower','Building']},
  };
  const districtNames={
    Kane:'Kane Street', Finger:'Finger Avenue', Burnside:'Burnside Avenue', Grant:'Grant Street',
    Diamond:'Diamond Square', Sprang:'Sprang Plaza', Bristol:'Bristol Street', Trigate:'Trigate Boulevard',
    Crown:'Crown Avenue', Foundry:'Foundry Street', Pier:'Pier Avenue', Dock:'Dock Street'
  };
  // Each row defines building frontage along a street, in metres. Service yards and side alleys
  // come from the differences in parcel depth rather than oversized uniform setbacks.
  const frontages=[
    ['Kane', 'v', 514,152,385, 'north','townhouse'],
    ['Kane', 'v', 612,153,379, 'south','midrise'],
    ['Kane', 'u', 217,525,607, 'east','townhouse'],
    ['Kane', 'u', 235,529,607, 'west','townhouse'],
    ['Kane', 'u', 308,522,602, 'east','townhouse'],
    ['Kane', 'u', 327,520,607, 'west','midrise'],
    ['Finger', 'v', 633,151,382, 'north','townhouse'],
    ['Finger', 'v', 717,150,379, 'south','townhouse'],
    ['Finger', 'u', 147,665,716, 'west','midrise'],
    ['Finger', 'u', 309,637,715, 'east','townhouse'],
    ['Finger', 'u', 329,635,716, 'west','townhouse'],
    ['Burnside','v',492,151,488,'south','midrise'],
    ['Burnside','v',448,241,484,'north','townhouse'],
    ['Burnside','v',426,244,486,'south','townhouse'],
    ['Burnside','u',241,370,482,'west','townhouse'],
    ['Burnside','u',222,391,484,'east','townhouse'],
    ['Bristol','v',740,156,383,'north','midrise'],
    ['Bristol','v',805,207,381,'south','townhouse'],
    ['Bristol','v',825,170,380,'north','loft'],
    ['Bristol','v',866,211,381,'south','townhouse'],
    ['Grant','u',405,527,711,'west','midrise'],
    ['Grant','u',486,516,714,'east','midrise'],
    ['Grant','u',408,740,855,'west','midrise'],
    ['Diamond','v',492,511,859,'south','tower'],
    ['Diamond','v',516,517,865,'north','tower'],
    ['Diamond','v',450,510,674,'north','tower'],
    ['Diamond','v',424,512,674,'south','tower'],
    ['Diamond','u',513,357,483,'west','tower'],
    ['Sprang','u',601,543,595,'east','tower'],
    ['Sprang','u',619,520,594,'west','tower'],
    ['Sprang','u',669,526,598,'east','tower'],
    ['Sprang','u',696,522,582,'west','tower'],
    ['Sprang','v',587,701,859,'south','midrise'],
    ['Trigate','v',615,515,670,'north','tower'],
    ['Trigate','v',652,517,672,'south','midrise'],
    ['Trigate','v',673,518,671,'north','midrise'],
    ['Trigate','v',715,517,673,'south','tower'],
    ['Crown','v',717,702,848,'south','tower'],
    ['Crown','u',856,617,709,'east','midrise'],
    ['Crown','u',698,637,707,'west','midrise'],
    ['Crown','v',741,707,843,'north','tower'],
    ['Foundry','v',743,550,672,'north','midrise'],
    ['Foundry','v',808,555,688,'south','midrise'],
    ['Foundry','v',830,556,688,'north','loft'],
    ['Pier','v',866,559,812,'south','loft'],
    ['Pier','v',890,652,777,'north','loft'],
    ['Dock','u',843,748,820,'east','loft'],
    ['Dock','v',444,704,746,'south','midrise'],
    ['Dock','v',481,711,849,'south','midrise'],
    ['Dock','v',387,704,804,'north','tower'],
    ['Dock','u',824,400,484,'east','midrise']
  ];
  const streetSegments=roads.flatMap(([points,w])=>points.slice(1).map((end,i)=>[points[i],end,w]));
  const overlap=(a,b,clearance)=>a.u<b.u+b.w+clearance&&a.u+a.w>b.u-clearance&&
    a.v<b.v+b.d+clearance&&a.v+a.d>b.v-clearance;
  function clearLot(lot){
    const {u,v,w,d}=lot;
    const footprint=[[u,v],[u+w,v],[u,v+d],[u+w,v+d],[u+w/2,v+d/2]];
    if(footprint.some(([x,z])=>!inside(x,z,main)))return false;
    if(buildings.some(b=>overlap(lot,b,2.35)))return false;
    if(overlap(lot,{u:698,v:514,w:74,d:2.2},.13))return false;
    if(parks.some(([u,v,w,d])=>overlap(lot,{u,v,w,d},1.6)))return false;
    // Sample the footprint edges and interior so even an oblique road crossing a corner wins.
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
      const x=u+w*i*.25,z=v+d*j*.25;
      if(streetSegments.some(([a,b,width])=>distance(x,z,a,b)<width/2+2.85))return false;
    }
    return true;
  }
  function fillFrontages(){
    for(const [district,axis,line,start,end,face,style] of frontages){
      const profile=districtProfiles[style],horizontal=axis==='v';
      const positive=face==='north'||face==='west';
      for(let edge=start;edge<end-profile.width[0];){
        const span=Math.min(end-edge,profile.width[0]+(profile.width[1]-profile.width[0])*random());
        const depth=profile.depth[0]+(profile.depth[1]-profile.depth[0])*random();
        const cross=positive?line:line-depth;
        const lot=horizontal?{u:edge,v:cross,w:span,d:depth}:{u:cross,v:edge,w:depth,d:span};
        if(!clearLot(lot)){edge+=Math.max(4,span*.34);continue;}
        const id=buildings.length, skin=profile.skins[id%profile.skins.length];
        const number=Math.round(edge/3)*2+(positive?1:0);
        const street=districtNames[district], title=profile.names[id%profile.names.length];
        const shopNames=['Peregrine Coffee','Last Stop Deli','Arc & Needle Records','North Pier Pharmacy',
          'Night Owl Market','Blackstone Books','Kane Florist','Harbor Tailor','Jubilee Diner','Copper Room',
          'Rook & Co.','Bell Street Hotel','Cathedral Bakery','Crown Dry Cleaning','Bridge Street Pizza','Baltic Grocery'];
        const name=style==='townhouse'?`${number} ${street}`:style==='midrise'?shopNames[id%shopNames.length]:
          `${district} ${title} · ${number}`;
        const h=Math.round(profile.height[0]+(profile.height[1]-profile.height[0])*random()**(style==='tower'?1.12:1));
        buildings.push({id:'parcel-'+id,name,address:`${number} ${street}`,...lot,h,skin,kind:'infill',style,
          face,open:false,detail:null,proxy:null,room:null});
        edge+=span+3.4+(id%7===0?3:0);
      }
    }
  }
  fillFrontages();
  // Put taller corner buildings on the approaches, then graduate into the financial skyline.
  const highRises=buildings.filter(b=>b.kind==='tower'||b.style==='tower');
  for(const b of buildings){
    if(b.style!=='midrise'||b.w<16||b.d<20)continue;
    const downtown=b.u>492&&b.v<780;
    const gateway=b.u>247&&b.u<490&&b.v>607&&b.v<830;
    const separation=downtown?43:57;
    if(!(downtown||gateway)||highRises.some(a=>Math.hypot(a.u+a.w/2-b.u-b.w/2,a.v+a.d/2-b.v-b.d/2)<separation))continue;
    b.style='tower';
    b.skin=(downtown?['zinc','blueGlass','limestone','blueSteel']:['limestone','blueSteel','oxidized'])[highRises.length%(downtown?4:3)];
    b.h=Math.round((downtown?56:45)+(downtown?63:28)*random());
    highRises.push(b);
  }
  function buildArkhamMountain(g){
    const p=[],ix=[],uv=[],co=[],n=[],map=new Map();
    const rockMaterial=materials.rock.clone('Arkham exposed slate beds');
    rockMaterial.backFaceCulling=false;rockMaterial.diffuseColor.set(.36,.38,.43);
    rockMaterial.specularColor.set(.037,.042,.052);
    function clip(poly,axis,limit,sign){
      const out=[];
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-limit)*sign,db=(b[axis]-limit)*sign;
        if(da>=0)out.push(a);
        if((da>=0)!==(db>=0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
      }
      return out;
    }
    function vertex(u,v){
      const key=u.toFixed(4)+':'+v.toFixed(4);
      if(map.has(key))return map.get(key);
      const i=p.length/3,[x,z]=toWorld(u,v),y=arkhamHeight(u,v);
      p.push(x,y-.055,z);uv.push(u/6,v/6);map.set(key,i);
      const dx=arkhamHeight(u+.12,v)-arkhamHeight(u-.12,v),dz=arkhamHeight(u,v+.12)-arkhamHeight(u,v-.12),m=Math.hypot(dx,.24,dz);
      n.push(dx/m,.24/m,-dz/m);
      const strata=.84+.11*Math.sin(y*2.31+u*.057-v*.054)+.075*Math.sin(u*.23+v*.27)
        +.055*Math.sin(u*.97-v*.83)*Math.cos(v*1.21+u*.72);
      const wet=.72+.28*arkhamEase((y+.2)/4);
      co.push(strata*wet*.94,strata*wet*.963,strata*wet,1);
      return i;
    }
    const spacing=1.38;
    for(let u=945;u<1180;u+=spacing)for(let v=434;v<630;v+=spacing){
      let poly=clip(arkham,0,u,1);if(poly.length<3)continue;
      poly=clip(poly,0,u+spacing,-1);poly=clip(poly,1,v,1);poly=clip(poly,1,v+spacing,-1);
      for(let i=1;i<poly.length-1;i++){
        const a=poly[0],b=poly[i],c=poly[i+1],signed=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        if(Math.abs(signed)<1e-8)continue;
        ix.push(vertex(...a),...(signed>0?[vertex(...c),vertex(...b)]:[vertex(...b),vertex(...c)]));
      }
    }
    const terrain=new B.Mesh('Arkham ridgeline, cut slopes and solid summit',scene),data=new B.VertexData();
    Object.assign(data,{positions:p,indices:ix,normals:n,uvs:uv,colors:co});data.applyToMesh(terrain);
    terrain.parent=g.root;terrain.material=rockMaterial;terrain.isPickable=false;
    // A joined, layered bedrock skirt carries the slopes into the water with no sand apron.
    const coast=[];
    for(let i=0;i<arkham.length;i++){
      const a=arkham[i],b=arkham[(i+1)%arkham.length],count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.8);
      for(let j=0;j<count;j++)coast.push([a[0]+(b[0]-a[0])*j/count,a[1]+(b[1]-a[1])*j/count]);
    }
    const sp=[],si=[],su=[],sc=[],rings=6;
    for(let i=0;i<coast.length;i++){
      const [u,v]=coast[i],a=coast[(i+coast.length-1)%coast.length],b=coast[(i+1)%coast.length];
      const w=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=(b[1]-a[1])/w,nz=(a[0]-b[0])/w;
      const top=arkhamHeight(u,v)-.055;
      for(let j=0;j<rings;j++){
        const t=j/(rings-1),out=t*(j%2?.64:1.65)+Math.sin(Math.PI*t)*(Math.sin(i*.28)*.47+Math.cos(i*.82)*.17);
        const [x,z]=toWorld(u+nx*out,v+nz*out),y=top+(-3.84-top)*t;
        sp.push(x,y,z);su.push(i/4,y/4);
        const color=.68+.12*Math.cos(j*2.1+i*.075)-t*.24;
        sc.push(color*.91,color*.96,color,1);
      }
    }
    for(let i=0;i<coast.length;i++)for(let j=0;j<rings-1;j++){
      const a=i*rings+j,b=((i+1)%coast.length)*rings+j;si.push(a,b,a+1,a+1,b,b+1);
    }
    const cliff=organicMesh('Arkham wet-banded shoreline rock',sp,si,'rock',g.root);
    cliff.setVerticesData(B.VertexBuffer.UVKind,su);cliff.setVerticesData(B.VertexBuffer.ColorKind,sc);cliff.material=rockMaterial;
    function strip(name,left,right,key,lift,end=1038){
      const p=[],ix=[],uv=[];
      for(let u=955;u<=end;u++){
        for(const offset of [left,right]){
          const v=arkhamLane(u)+offset,[x,z]=toWorld(u,v);
          p.push(x,arkhamRamp(u)+lift,z);uv.push(u/5,v/5);
        }
        const i=p.length/3-2;
        if(i>=2)ix.push(i-2,i,i-1,i-1,i,i+1);
      }
      const m=organicMesh(name,p,ix,key,g.root);m.setVerticesData(B.VertexBuffer.UVKind,uv);
      if(m.getVerticesData(B.VertexBuffer.NormalKind)[1]<0)m.flipFaces(true);
    }
    strip('Arkham graded two-lane road',-5.75,5.75,'asphalt',.025);
    for(const side of [-1,1]){
      strip('Arkham raised roadside path',Math.min(side*5.75,side*7.45),Math.max(side*5.75,side*7.45),'walk',.07,1025);
      for(let u=958;u<1009;u+=3){
        const next=u+3,z=arkhamLane(u)+side*7.53,end=arkhamLane(next)+side*7.53,y=arkhamRamp(u),tip=arkhamRamp(next);
        beam(g,'Segmented rock-cut road parapet',[u,y+.32,z],[next,tip+.32,end],.38,.74,'asylumStone');
        beam(g,'Dressed parapet cap',[u,y+.72,z],[next,tip+.72,end],.53,.15,'asylumTrim');
        if(u%9!==4)continue;
        box(g,'Ramp granite lantern pier',u,y+.61,z,.62,1.22,.60,'asylumStone');
        box(g,'Ramp lantern amber glass',u,y+1.36,z,.26,.32,.26,'windowWarm');
        box(g,'Ramp lantern iron cap',u,y+1.58,z,.41,.13,.41,'metal');
      }
    }
    for(let u=961;u<1021;u+=7)
      beam(g,'Approach lane center stripe',[u,arkhamRamp(u)+.041,arkhamLane(u)],
        [u+2.3,arkhamRamp(u+2.3)+.041,arkhamLane(u+2.3)],.085,.016,'yellowPaint');
  }
  const landGroup=group('Gotham islands, boulevards and causeways');
  const arkhamTerrainGroup=group('Completely rebuilt Arkham island terrain and roadway');
  buildArkhamMountain(arkhamTerrainGroup);finish(arkhamTerrainGroup);
  for(const [j,p] of islands.entries()){
    if(p===manor||p===arkham)continue;
    surface(landGroup,'Gotham grass '+j,p,-.02,'sod');
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length];
      const q=box(landGroup,'harbor retaining blocks',(a[0]+b[0])/2,-1.21,(a[1]+b[1])/2,
        1.6,2.30,Math.hypot(a[0]-b[0],a[1]-b[1])+.6,'stone');
      q.rotation.y=Math.atan2(a[0]-b[0],b[1]-a[1]);
      if(i%2===0)rock(landGroup,'riprap',a[0],-.94,a[1],2.8,1.3,3.7,'rock');
    }
  }
  // Connect the gaps behind the Old Gotham plots and Wayne Tower with service streets.
  const garageSite={u:218.65,v:657.0,width:42.8,depth:34.9,step:3.25,entry:226.15};
  const rearLanes=[
    [[[226,642],[garageSite.entry,657.12]],10],
    [[[142,766],[319.8,766]],6.4],
    [[[319.9,767],[395.2,767]],6.4],
    [[[526,504],[526,603]],5.8]
  ];
  roads.push(...rearLanes);
  for(const [path,w] of rearLanes)streetSegments.push([path[0],path[1],w]);
  const streetNetwork=[
    ...streetSegments.map(([a,b,w])=>({a,b,w,bridge:false})),
    ...bridges.flatMap(({path,width})=>path.slice(1).map((b,i)=>({a:path[i],b,w:width,bridge:true})))
  ];
  for(const seg of streetNetwork){
    const {a,b}=seg, l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    seg.l=l;seg.dir=[(b[0]-a[0])/l,(b[1]-a[1])/l];
    seg.side=[-seg.dir[1],seg.dir[0]];
  }
  const grid=new Map(), streetCell=25;
  for(const seg of streetNetwork){
    const {a,b,w}=seg,pad=w/2+8;
    for(let x=Math.floor((Math.min(a[0],b[0])-pad)/streetCell);x<=Math.floor((Math.max(a[0],b[0])+pad)/streetCell);x++){
      for(let z=Math.floor((Math.min(a[1],b[1])-pad)/streetCell);z<=Math.floor((Math.max(a[1],b[1])+pad)/streetCell);z++){
        const key=x+':'+z;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(seg);
      }
    }
  }
  const streetsNear=(u,v)=>grid.get(Math.floor(u/streetCell)+':'+Math.floor(v/streetCell))||[];
  function streetEdge(u,v){
    let edge=Infinity;
    for(const seg of streetsNear(u,v)){
      edge=Math.min(edge,distance(u,v,seg.a,seg.b)-seg.w/2);
    }
    return edge;
  }
  function streetPoint(seg,t,offset=0){
    return [seg.a[0]+seg.dir[0]*t+seg.side[0]*offset,seg.a[1]+seg.dir[1]*t+seg.side[1]*offset];
  }
  const approaches=[];
  const junctions=new Map();
  const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
  for(let i=0;i<streetNetwork.length;i++)for(let j=i+1;j<streetNetwork.length;j++){
    const a=streetNetwork[i],b=streetNetwork[j];
    const determinant=cross(a.dir,b.dir);
    if(Math.abs(determinant)<.56||a.bridge||b.bridge)continue;
    const gap=[b.a[0]-a.a[0],b.a[1]-a.a[1]];
    const t=cross(gap,b.dir)/determinant,q=cross(gap,a.dir)/determinant;
    if(t< -1.5||q< -1.5||t>a.l+1.5||q>b.l+1.5)continue;
    const point=streetPoint(a,t);
    let junction=[...junctions.values()].find(k=>Math.hypot(k.point[0]-point[0],k.point[1]-point[1])<4);
    if(!junction){
      junction={point,approaches:[],width:Math.max(a.w,b.w)};
      junctions.set(junctions.size,junction);
    }
    for(const [seg,along,other] of [[a,t,b],[b,q,a]])for(const sign of [-1,1]){
      const advance=other.w/2/Math.abs(determinant)+2.9;
      const at=along+sign*advance;
      if(at<1||at>seg.l-1)continue;
      const [u,v]=streetPoint(seg,at),heading=[seg.dir[0]*sign,seg.dir[1]*sign];
      if(junction.approaches.some(k=>k.heading[0]*heading[0]+k.heading[1]*heading[1]>.96))continue;
      const leg={u,v,seg,at,heading,center:point};
      junction.approaches.push(leg);approaches.push(leg);
    }
  }
  const rampAt=(u,v)=>approaches.some(p=>{
    const dx=u-p.u,dz=v-p.v;
    return Math.abs(dx*p.heading[0]+dz*p.heading[1])<2.18&&Math.abs(dx*p.seg.side[0]+dz*p.seg.side[1])<p.seg.w/2+2.7;
  });
  function pavementHeight(u,v){
    if(onBridge(u,v))return bridgeTop;
    const edge=streetEdge(u,v);
    if(edge<.04||edge>2.8)return 0;
    const crown=Math.min(1,edge/.24,(2.8-edge)/.65);
    return crown*(rampAt(u,v)?.033:.154);
  }
  const streetBatches=new Map();
  function streetTriangle(key,points,wallNormal=null){
    let data=streetBatches.get(key);
    if(!data){data={positions:[],indices:[],normals:[],uvs:[]};streetBatches.set(key,data);}
    const start=data.positions.length/3;
    const [a,b,c]=points;
    const ax=a[0]-b[0],az=b[2]-a[2],bx=a[0]-c[0],bz=c[2]-a[2];
    const normal=wallNormal||[0,1,0],ay=a[1]-b[1],by=a[1]-c[1];
    const facing=(ay*bz-az*by)*normal[0]+(az*bx-ax*bz)*normal[1]+(ax*by-ay*bx)*normal[2];
    data.indices.push(...(facing<0?[start,start+1,start+2]:[start,start+2,start+1]));
    const scale=key==='asphalt'?5:key==='walk'?3.6:2.7;
    for(const [u,y,v] of points){
      const [x,z]=toWorld(u,v);
      data.positions.push(x,y,z);
      data.normals.push(...normal);
      data.uvs.push((wallNormal&&Math.abs(normal[0])>.5?v:u)/scale,(wallNormal?y:v)/scale);
    }
  }
  function streetQuad(key,a,b,c,d){
    streetTriangle(key,[a,b,c]);streetTriangle(key,[a,c,d]);
  }
  function streetPatch(key,seg,start,end,left,right,level){
    const pt=(t,s)=>{const [u,v]=streetPoint(seg,t,s);return [u,level,v];};
    streetQuad(key,pt(start,left),pt(end,left),pt(end,right),pt(start,right));
  }
  function roadEnd(seg,t){
    const [u,v]=streetPoint(seg,t),r=seg.w/2;
    const same=streetNetwork.some(k=>k!==seg&&distance(u,v,k.a,k.b)<k.w/2-.45);
    if(same&&r<=Math.max(...streetsNear(u,v).filter(k=>k!==seg&&distance(u,v,k.a,k.b)<k.w/2-.45).map(k=>k.w/2)))return;
    const p=[u,0,v];
    for(let n=0;n<20;n++){
      const a=n*Math.PI/10,b=(n+1)*Math.PI/10;
      streetTriangle('asphalt',[p,[u+Math.cos(a)*r,0,v+Math.sin(a)*r],[u+Math.cos(b)*r,0,v+Math.sin(b)*r]]);
    }
  }
  function roadMarkings(seg,length=seg.l){
    if(seg.w<11)return;
    for(let k=3.2;k<length-3;k+=10.8){
      const [u,v]=streetPoint(seg,k);
      if(streetsNear(u,v).some(other=>other!==seg&&Math.abs(cross(seg.dir,other.dir))>.28&&
        distance(u,v,other.a,other.b)<other.w/2+5.1))continue;
      streetPatch('yellowPaint',seg,k-1.46,k+1.46,-.055,.055,.010);
      if(seg.w>=17)streetPatch('yellowPaint',seg,k-1.46,k+1.46,.16,.25,.010);
    }
  }
  function pavement(seg,length=seg.l){
    const r=seg.w/2;
    const pt=(t,s,h)=>{const [u,v]=streetPoint(seg,t,s);return [u,h,v];};
    for(const sign of [-1,1]){
      for(let at=.5;at<length-.5;at+=1.05){
        const end=Math.min(length-.4,at+1.05);
        const center=streetPoint(seg,(at+end)/2,sign*(r+.83));
        const [u,v]=center;
        if(!land(u,v)||buildings.some(b=>overlap(b,{u:u-.35,v:v-.35,w:.70,d:.70},.12)))continue;
        const clearAt=(t,s)=>{
          const p=streetPoint(seg,t,sign*s);
          return streetsNear(...p).every(k=>k===seg||distance(...p,k.a,k.b)>k.w/2+.13);
        };
        if(!clearAt(at,r+.11)||!clearAt(end,r+.11))continue;
        const heightAt=t=>rampAt(...streetPoint(seg,t,sign*(r+.83)))?.033:.154;
        const a=heightAt(at),b=heightAt(end);
        const s=offset=>sign*(r+offset);
        if(clearAt(at,r+2.75)&&clearAt(end,r+2.75)){
          streetQuad('walk',pt(at,s(.29),a),pt(end,s(.29),b),pt(end,s(2.75),b-.015),pt(at,s(2.75),a-.015));
        }
        const c=pt(at,s(.035),a*.64),d=pt(end,s(.035),b*.64);
        streetQuad('stone',c,d,pt(end,s(.29),b),pt(at,s(.29),a));
        const e=[c[0],-.011,c[2]],f=[d[0],-.011,d[2]];
        const outward=[sign*seg.side[0],0,-sign*seg.side[1]];
        streetTriangle('stone',[e,f,d],outward);
        streetTriangle('stone',[e,d,c],outward);
        if(Math.floor(at/1.05)%3===1){
          const k=at+.09;
          streetQuad('mortar',pt(k,s(.06),a*.75+.009),pt(k+.046,s(.06),a*.75+.009),
            pt(k+.046,s(.342),a+.008),pt(k,s(.342),a+.008));
        }
      }
    }
  }
  // A single joined ribbon gives each bridge an uninterrupted deck and shared, mitred rail edges.
  // Its asphalt sits above the structural deck and the roads that meet it.
  const bridgeTop=.025;
  function buildBridge(bridge){
    const {path,width:w}=bridge,r=w/2;
    const segments=path.slice(1).map((b,i)=>{
      const a=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),dir=[(b[0]-a[0])/l,(b[1]-a[1])/l];
      return {a,b,l,dir,side:[-dir[1],dir[0]],w};
    });
    function border(i,offset,y){
      const old=segments[Math.max(0,i-1)].side,next=segments[Math.min(segments.length-1,i)].side;
      const dx=old[0]+next[0],dz=old[1]+next[1],div=dx*next[0]+dz*next[1];
      return [path[i][0]+dx*offset/div,y,path[i][1]+dz*offset/div];
    }
    for(let i=0;i<segments.length;i++){
      const seg=segments[i];
      const travel=r-1.62;
      streetQuad('asphalt',border(i,-travel,bridgeTop),border(i+1,-travel,bridgeTop),
        border(i+1,travel,bridgeTop),border(i,travel,bridgeTop));
      for(const sign of [-1,1]){
        const edge=sign*r,outer=sign*(r+.22),pedestrian=sign*travel;
        streetQuad('walk',border(i,pedestrian,bridgeTop),border(i+1,pedestrian,bridgeTop),
          border(i+1,edge,bridgeTop),border(i,edge,bridgeTop));
        streetQuad('stone',border(i,edge,bridgeTop),border(i+1,edge,bridgeTop),
          border(i+1,outer,.095),border(i,outer,.095));
        const a=border(i,outer,.095),b=border(i+1,outer,.095);
        const c=border(i+1,outer,-.475),d=border(i,outer,-.475);
        const outward=[-seg.side[0]*sign,0,seg.side[1]*sign];
        streetTriangle('stone',[a,b,c],outward);streetTriangle('stone',[a,c,d],outward);
        for(const y of [.38,1.08]){
          beam(landGroup,'continuous mitred bridge handrail',border(i,edge,y),border(i+1,edge,y),
            .137,.125,bridge.brass?'brass':'metal');
        }
        for(let t=2.5;t<seg.l-1.8;t+=4.8){
          const [x,z]=streetPoint(seg,t,edge);
          box(landGroup,'bridge rail stanchion',x,.55,z,.125,1.10,.13,'tin');
          const stripe=sign*(travel-.14);
          streetPatch('paint',seg,t-.43,t+.43,stripe-.048,stripe+.048,bridgeTop+.007);
        }
        if(i<segments.length-1){
          const [x,,z]=border(i+1,edge,0);
          box(landGroup,'bridge joint rail support',x,.55,z,.15,1.10,.15,'metal');
        }
      }
      for(let t=8;t<seg.l-4;t+=19){
        const [u,v]=streetPoint(seg,t);
        const footing=box(landGroup,'pier with concrete cap',u,-1.43,v,4.1,2.65,3.8,'stone');
        footing.rotation.y=Math.atan2(-seg.dir[0],seg.dir[1]);
        const cap=box(landGroup,'bridge support crosshead',u,-.41,v,w+.15,.33,2.45,'concrete');
        cap.rotation.y=footing.rotation.y;
      }
      for(let t=4;t<seg.l-2;t+=10.8)streetPatch('yellowPaint',seg,t-1.4,t+1.4,-.052,.052,bridgeTop+.01);
    }
    for(const i of [0,path.length-1]){
      const a=border(i,-r,bridgeTop+.004),b=border(i,r,bridgeTop+.004);
      beam(landGroup,'recessed end expansion strip',a,b,.118,.013,'metal');
    }
  }
  // Non-overlapping connected road and sidewalk geometry.
  function buildJoinedStreets(){
    const ar=p=>p.reduce((a,b,i)=>{const c=p[(i+1)%p.length];return a+b[0]*c[1]-b[1]*c[0];},0),cc=p=>ar(p)<0?p.slice().reverse():p,ok=p=>p.length>=3&&Math.abs(ar(p))>1e-6;
    const bb=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))],hit=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
    const ev=(p,a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    function clip(p,a,b,inside){const out=[];for(let j=0;j<p.length;j++){const x=p[j],y=p[(j+1)%p.length],f=ev(x,a,b),g=ev(y,a,b),i=inside?f>=-1e-9:f<=1e-9,k=inside?g>=-1e-9:g<=1e-9;if(i)out.push(x);if(i!==k&&Math.abs(f-g)>1e-12){const t=f/(f-g);out.push([x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t]);}}return out;}
    function sub(p,c){const out=[];for(let i=0;i<c.length&&ok(p);i++){const a=c[i],b=c[(i+1)%c.length],q=clip(p,a,b,false);if(ok(q))out.push(q);p=clip(p,a,b,true);}return out;}
    function keys(b){const a=[];for(let x=Math.floor(b[0]/24);x<=Math.floor(b[2]/24);x++)for(let z=Math.floor(b[1]/24);z<=Math.floor(b[3]/24);z++)a.push(x+':'+z);return a;}
    function put(map,p){p=cc(p);const a={p,b:bb(p)};for(const k of keys(a.b)){if(!map.has(k))map.set(k,[]);map.get(k).push(a);}}
    function remove(p,map){const b=bb(p),items=new Set();for(const k of keys(b))for(const a of map.get(k)||[])if(hit(b,a.b))items.add(a);let pieces=[cc(p)];for(const a of items){pieces=pieces.flatMap(q=>hit(bb(q),a.b)?sub(q,a.p):[q]);if(!pieces.length)break;}return pieces;}
    const shape=(s,a,b,l,r)=>cc([streetPoint(s,a,l),streetPoint(s,b,l),streetPoint(s,b,r),streetPoint(s,a,r)]);
    const disk=(u,v,r)=>Array.from({length:32},(_,i)=>[u+r*Math.cos(i*Math.PI/16),v+r*Math.sin(i*Math.PI/16)]);
    const roadsMap=new Map(),walkMap=new Map(),buildingMap=new Map(),raw=[],walks=[];
    const approach=streetNetwork.find(k=>!k.bridge&&k.b[0]===508&&k.b[1]===272),cut=approach?Math.max(0,approach.l-12):0;
    const level=(u,v)=>approach?Math.max(0,Math.min(1,((u-approach.a[0])*approach.dir[0]+(v-approach.a[1])*approach.dir[1]-cut)/12))*bridgeTop:0;
    const face=(p,key,y)=>{for(let i=1;i<p.length-1;i++)streetTriangle(key,[p[0],p[i],p[i+1]].map(([u,v])=>[u,y(u,v),v]));};
    for(const seg of streetNetwork){
      if(seg.bridge)continue;const end=seg===approach?cut:seg.l,r=seg.w/2;
      raw.push({p:shape(seg,0,end,-r,r),y:()=>0});
      for(const t of [0,end]){if(seg===approach&&t===end)continue;const [u,v]=streetPoint(seg,t);raw.push({p:disk(u,v,r),y:()=>0});walks.push({p:disk(u,v,r+2.75)});}
      if(seg===approach){
        raw.push({p:cc([streetPoint(seg,cut,-r),[502.12,272],[513.88,272],streetPoint(seg,cut,r)]),y:level});
        for(const side of [-1,1])walks.push({p:cc([streetPoint(seg,cut,side*r),[508+side*5.88,272],[508+side*7.5,272],streetPoint(seg,cut,side*(r+2.45))]),taper:true});
      }
      for(let t=0;t<end;t+=2.4)for(const side of [-1,1])walks.push({p:shape(seg,t,Math.min(end,t+2.4),Math.min(side*r,side*(r+2.75)),Math.max(side*r,side*(r+2.75)))});
    }
    let nRoad=0,nWalk=0;
    for(const {p,y} of raw){for(const q of remove(p,roadsMap)){face(q,'asphalt',y);nRoad++;}put(roadsMap,p);}
    for(const seg of streetNetwork.filter(k=>k.bridge))put(roadsMap,shape(seg,0,seg.l,-seg.w/2,seg.w/2));
    for(const b of buildings)put(buildingMap,[[b.u-.06,b.v-.06],[b.u+b.w+.06,b.v-.06],[b.u+b.w+.06,b.v+b.d+.06],[b.u-.06,b.v+b.d+.06]]);
    for(const {p,taper} of walks){
      const center=p.reduce((a,b)=>[a[0]+b[0]/p.length,a[1]+b[1]/p.length],[0,0]);
      if(!land(...center)&&!p.some(q=>land(...q)))continue;
      for(const a of remove(p,roadsMap))for(const b of remove(a,buildingMap))for(const q of remove(b,walkMap)){
        if(!q.some(k=>land(...k)))continue;
        const y=(u,v)=>taper?Math.max(bridgeTop,.145-.12*level(u,v)/bridgeTop):rampAt(u,v)?.034:.154;
        face(q,'walk',y);nWalk++;
        for(let j=0;j<q.length;j++){const a=q[j],b=q[(j+1)%q.length],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(Math.abs(streetEdge(...m))>.13||Math.hypot(a[0]-b[0],a[1]-b[1])<.035)continue;
          const normal=[b[1]-a[1],0,b[0]-a[0]],l=Math.hypot(normal[0],normal[2])||1;normal[0]/=l;normal[2]/=l;
          streetTriangle('stone',[[a[0],0,a[1]],[b[0],0,b[1]],[b[0],y(...b),b[1]]],normal);streetTriangle('stone',[[a[0],0,a[1]],[b[0],y(...b),b[1]],[a[0],y(...a),a[1]]],normal);}
      }put(walkMap,p);
    }
    for(const seg of streetNetwork){if(seg.bridge)continue;const end=seg===approach?cut:seg.l;for(let k=7;k<end-3;k+=17.3){const side=seg.w*.30*(Math.floor(k/8)%2===0?1:-1),[u,v]=streetPoint(seg,k,side);if(streetsNear(u,v).some(o=>o!==seg&&distance(u,v,o.a,o.b)<o.w/2))continue;streetPatch('grit',seg,k-.67,k+1.21,side-.39,side+.47,.003);streetPatch('roof',seg,k+.70,k+.74,side-.43,side+.49,.005);}roadMarkings(seg,end);}
    console.info('Joined Gotham road and sidewalk polygons',nRoad,nWalk);
  }
  buildJoinedStreets();
  for(const bridge of bridges)buildBridge(bridge);
  for(const p of approaches){
    const {seg,at}=p;
    if(seg.w<9||ridgeAt(...streetPoint(seg,at))?.dist<ridgeWalkHalf+1)continue;
    const width=seg.w*.5-.30,sign=p.heading[0]*seg.dir[0]+p.heading[1]*seg.dir[1]>0?1:-1;
    for(let x=-width+.30;x<width-.17;x+=.79){
      streetPatch('paint',seg,at-.94,at+.94,x-.21,x+.21,.015);
    }
    for(const side of [-1,1]){
      const [u,v]=streetPoint(seg,at,side*(seg.w*.5+.91));
      if(!land(u,v,1)||streetEdge(u,v)<.20||buildings.some(b=>u>b.u-.8&&u<b.u+b.w+.8&&v>b.v-.8&&v<b.v+b.d+.8))continue;
      const y=pavementHeight(u,v)+.006;
      const a=side*(seg.w*.5+.58),b=side*(seg.w*.5+1.30);
      streetPatch('yellowPaint',seg,at-.56,at+.56,Math.min(a,b),Math.max(a,b),y);
      for(let row=-2;row<=2;row++)for(let col=-1;col<=1;col++){
        const s=side*(seg.w*.5+.94)+col*.17,t=at+row*.19;
        streetPatch('brass',seg,t-.045,t+.045,s-.045,s+.045,y+.008);
      }
    }
    const stop=at+sign*2.1, side=sign>0?-1:1;
    streetPatch('paint',seg,stop-.12,stop+.12,Math.min(.20*side,width*side),Math.max(.20*side,width*side),.016);
  }
  for(const [key,data] of streetBatches){
    const mesh=new B.Mesh(key+' street surface',scene),vertices=new B.VertexData();
    Object.assign(vertices,data);vertices.applyToMesh(mesh);
    add(landGroup,mesh,-86,0,657.4,key,false);
  }
  streetBatches.clear();
  for(const subplot of parks){
    if(subplot===originalPark)continue;
    const [u,v,w,d]=subplot;
    box(landGroup,'park footpath',u+w*.52,.022,v+d/2,2.25,.035,d,'cobbles');
    box(landGroup,'park footpath',u+w/2,.023,v+d*.55,w,.035,2.26,'cobbles');
  }
  // Reduce the unused ground at important front doors with paved forecourts broken up by medians,
  // brick edges and planting strips. Keep the vehicular network and the pedestrian approaches connected.
  const forecourts=[
    {at:[776,689],size:[38,24],lanes:[[-8,8],[-3,3]]},
    {at:[603,743],size:[28,12],lanes:[[-5,5],[-2,2]]},
    {at:[118,670],size:[17,19],lanes:[[-3,3],[-4,4]]},
    {at:[750,835],size:[27,14],lanes:[[-3,3],[-2,2]]}
  ];
  for(const {at:[u,v],size:[w,d],lanes:[xs,zs]} of forecourts){
    for(let x=-w/2;x<w/2;x+=2.5)for(let z=-d/2;z<d/2;z+=2.5){
      const cx=u+x+1.25,cz=v+z+1.25;
      const lot={u:cx-1.25,v:cz-1.25,w:2.5,d:2.5};
      if(streetEdge(cx,cz)<2.78||!land(cx,cz,1.7)||buildings.some(b=>overlap(b,lot,.04)))continue;
      const isPath=x>xs[0]&&x<xs[1]||z>zs[0]&&z<zs[1];
      if(isPath)box(landGroup,'inlaid flagstone plaza path',cx,.026,cz,2.48,.047,2.48,'cobbles');

    }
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

  function cityDistrict(b){
    const [u,v]=b.plan.mid;
    if(v<490&&u<501)return 'burnside';
    if(v>747&&u>500)return 'harbor';
    if(u>505)return 'financial';
    return 'historic';
  }

  function districtSilhouette(b,g){
    const {mid:[u,v],pos,depth,d,span}=b.plan, district=cityDistrict(b);
    if((district==='historic'||district==='burnside') && (b.style==='townhouse'||b.kind==='home'||b.style==='midrise')){
      const signature=Math.floor(b.u+b.v)%4;
      const corner=(signature===0||signature===3)?-.30:.30;
      const [a,z]=pos(corner*span,depth*.34);
      if(b.style==='midrise'&&signature!==2){
        const w=Math.min(5.5,b.w*.47,b.d*.47);
        cylinder(g,'Old Gotham corner turret',a,b.h-1.40,z,w,5.2,'brickRed');
        cylinder(g,'limestone turret eave',a,b.h+1.30,z,w+.45,.30,'limestone');
        cylinder(g,'steep slate turret roof',a,b.h+2.9,z,w+.24,3.18,'roof',.18);
        cylinder(g,'wrought iron roof finial',a,b.h+4.58,z,.11,.66,'metal',.045);
      }else{
        const w=Math.min(span*.16,2.42);
        for(const k of [-1,1]){
          const [x,z]=pos(k*span*.24,depth/2-.34);
          box(g,'Old Gotham stepped roof gable',x,b.h+.85,z,d[0]?1.10:w,1.7,d[0]?w:1.10,'brickRed');
          box(g,'Old Gotham raised gable cap',x,b.h+1.91,z,d[0]?.93:w*.62,.52,d[0]?w*.62:.93,'limestone');
        }
      }
    }else if(district==='financial'&&(b.style==='tower'||b.kind==='tower')){
      const w=b.w*.25,l=b.d*.35,y=b.h+(b.style?2.9:17),a=u+b.w*.07;
      box(g,'financial district inset bronze crown',a,y,v,w,4.3,l,'brass');
      for(const side of [-1,1]){
        box(g,'Art Deco crown end fin',a+side*w*.43,y+.79,v,.23,5.55,l+.44,'stone');
        box(g,'illuminated high-rise cornice',a,y+1.74,v+side*l*.51,w*.84,.15,.11,'windowWarm');
      }
    }else if(district==='harbor'&&(b.style==='loft'||b.style==='midrise')){
      const [a,z]=pos(-span*.24,-b.plan.depth*.18);
      box(g,'dock loft iron roof monitor',a,b.h+.85,z,d[0]?3.75:2.73,1.7,d[0]?2.73:3.75,'metal');
      const pitch=box(g,'sloped harbor roof monitor',a,b.h+1.80,z,d[0]?4.1:2.98,.21,d[0]?2.98:4.1,'oxidized');
      pitch.rotation[d[0]?'z':'x']=.17;
      box(g,'industrial roof monitor glazing',a,b.h+1.31,z,d[0]?3.81:2.77,.39,d[0]?2.77:3.81,'glass');
    }
  }

  function facadeCharacter(b,g,full){
    const f=b.plan,{d,span,depth,pos}=f,district=cityDistrict(b);
    const out=depth/2;
    if(b.kind==='station')return;
    const oriented=(name,s,y,t,w,h,l,material)=>{
      const [u,v]=pos(s,t);
      return box(g,name,u,y,v,d[0]?l:w,h,d[0]?w:l,material);
    };
    if((district==='historic'||district==='burnside') && (b.kind==='home'||b.style==='townhouse'||b.style==='midrise')){
      const n=Math.min(3,Math.floor((b.h-4)/3.0));
      const width=Math.min(span*.20,2.35);
      if(full)for(const side of [-1,1])for(let floor=0;floor<n;floor++){
        const s=side*span*.29,y=5.72+floor*3.0;
        oriented('projecting Old Gotham oriel bay',s,y,out+.16,width,2.17,.58,'brownstone');
        oriented('deep bay window sill',s,y-1.03,out+.32,width+.26,.23,.76,'limestone');
        oriented('oriel bay pane',s,y+.10,out+.47,width*.68,1.46,.052,
          (floor+Math.round(b.u))%3===0?'paneAmber':'paneDark');
        oriented('bay window mullion',s,y+.10,out+.50,.079,1.62,.071,'metal');
        oriented('overhanging bay cornice',s,y+1.12,out+.35,width+.29,.21,.83,'roof');
      }
      if(full&&district==='burnside'){
        const w=Math.min(span-1,doorWidth(b)+2.1);
        oriented('Burnside dressed granite entrance landing',0,.091,out+.48,w,.18,.89,'limestone');
        for(const side of [-1,1]){
          oriented('Burnside wrought-iron stoop rail',side*w*.48,.91,out+.57,.078,.085,1.01,'oxidized');
          for(const at of [.15,.54,.99])oriented('Burnside square iron baluster',
            side*w*.48,.50,out+at,.065,.87,.065,'metal');
        }
      }
      for(const side of [-1,1]){
        oriented('dressed stone doorway quoin',side*(doorWidth(b)/2+.23),1.82,out+.29,.21,3.64,.34,'limestone');
      }
    }else if(district==='financial'){
      const W=Math.min(span*.85,18);
      oriented('downtown bronze entrance header',0,3.32,out+.19,W,.30,.34,'brass');
      if(full&&span>12){
        const lintel=Math.min(8.8,W*.60);
        oriented('Art Deco bronze canopy rim',0,3.42,out+.93,lintel,.20,1.59,'brass');
        oriented('art deco lobby opal light strip',0,3.30,out+1.36,lintel-.25,.045,.22,'windowWarm');
        for(const side of [-1,1]){
          const x=side*(doorWidth(b)*.5+.51);
          oriented('bronze fluted lobby door jamb',x,1.58,out+.43,.48,3.15,.35,'brass');
          for(let rib=-1;rib<=1;rib++)oriented('ribbed lobby jamb highlight',x+rib*.135,1.58,out+.62,.042,2.91,.025,'ivory');
        }
      }
      if(full&&span>12)for(const side of [-1,1]){
        oriented('dark polished stone entry pilaster',side*W*.44,1.76,out+.25,.36,3.52,.49,'dark');
        oriented('bronze entrance pilaster collar',side*W*.44,3.42,out+.30,.52,.19,.54,'brass');
      }
    }else if(b.style||b.kind==='club'){
      const W=Math.min(11,span*.62);
      oriented('riveted dock lintel',0,3.35,out+.21,W,.33,.47,'oxidized');
      if(full&&b.style==='loft'&&span>12){
        const x=span*.29,w=Math.min(3.75,span*.30);
        oriented('harbor loading door rolled steel panel',x,1.56,out+.345,w,2.52,.095,'zinc');
        for(let slot=0;slot<9;slot++)oriented('shadow between dock shutter slats',
          x,.44+slot*.276,out+.40,w-.084,.035,.028,'blueSteel');
        oriented('loading door overhead steel hood',x,2.95,out+.48,w+.31,.34,.32,'oxidized');
        oriented('dock impact bumper and loading step',x,.22,out+.56,w+.19,.28,.47,'metal');
      }
      if(full)for(let n=-2;n<=2;n++){
        oriented('harbor lintel bolt head',n*W*.17,3.35,out+.463,.105,.098,.06,'silver');
      }
    }
    const [u,v]=pos(0,out+Math.min(1.24,b.style==='townhouse'?.87:1.24));
    const [x,z]=pos(0,out+.19);
    // Shared light falloffs tint the entry, paving and nearby walls without per-building light passes.
    const warm=district!=='harbor'||b.kind==='club';
    oriented('entry wall light fixture',doorWidth(b)/2+.43,2.88,out+.31,.16,.27,.15,warm?'windowWarm':'cold');
    if(full){
      const mat=b.kind==='theatre'||b.kind==='club'?'entryRose':warm?'entryWarm':'entryCool';
      const wash=box(g,'light spilling across entrance paving',u,.183,v,Math.min(5.5,span*.53),.006,2.19,mat);
      wash.rotation.y=({south:Math.PI,north:0,east:Math.PI/2,west:-Math.PI/2})[b.face];
      const pane=add(g,B.MeshBuilder.CreatePlane('soft entry light on facade',{
        width:Math.min(5,span*.64),height:3.55,sideOrientation:B.Mesh.DOUBLESIDE
      },scene),x,1.95,z,mat);
      pane.rotation.y=wash.rotation.y;
    }
  }

  function farBuilding(b){
    if(b.kind==='asylum'){const g=group('Distant new Arkham Asylum');arkhamArchitecture(b,g,g,true);finish(g);g.root.position.y=arkhamY;return g;}
    const g=group('Distant '+b.name);g.root.position.y=b.level||0;
    if(b.style){infillUpper(b,g,0);districtSilhouette(b,g);finish(g);return g;}
    const center=b.plan.mid;
    const inheritedStyle=b.kind==='home'||b.kind==='manor'?'townhouse':b.kind==='tower'?'tower':'midrise';
    windowVolume({...b,style:inheritedStyle},g,center[0],center[1],0,b.h,b.w,b.d);
    box(g,'far cornice',center[0],b.h,center[1],b.w+.44,.48,b.d+.48,'ivory');
    box(g,'silhouette parapet',center[0],b.h+.45,center[1],b.w*.89,1.0,b.d*.88,'roof');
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
  const frontMaterials=new Map();
  function frontageMaterial(b) {
    const key=b.skin+' '+b.style;
    if(frontMaterials.has(key))return frontMaterials.get(key);
    const glass=['blueGlass','zinc','blueSteel'].includes(b.skin);
    const decorated=!glass&&b.style==='tower';
    const t=new B.DynamicTexture('Glazing and masonry · '+key,{width:256,height:256},scene,true);
    const c=t.getContext();
    c.fillStyle=colors[b.skin];c.fillRect(0,0,256,256);
    for(let y=0;y<256;y+=8){
      c.fillStyle=y%16?'rgba(12,15,24,.13)':'rgba(214,186,163,.13)';
      c.fillRect(0,y,256,1);
    }
    for(let i=0;i<420;i++){
      c.fillStyle=i%3?'rgba(20,16,19,.11)':'rgba(235,220,206,.14)';
      c.fillRect(random()*256,random()*256,1+random()*4,1+random()*4);
    }
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const x=col*64,y=row*64,w=glass?55:decorated?36:31;
      const l=x+(64-w)/2,h=glass?52:41;
      const glow=(row*7+col*13+(b.skin.charCodeAt(0)%7))%9;
      const isLit=glow<3;
      const z=c.createLinearGradient(l,y+7,l+w*.73,y+8+h);
      z.addColorStop(0,isLit?(glow===0?'#f6cd92':'#c99665'):(glass?'#6a7f92':'#566275'));
      z.addColorStop(.57,isLit?'#a16e51':'#3b4c61');
      z.addColorStop(1,isLit?'#593f3a':'#252e3e');
      c.fillStyle='rgba(18,22,28,.86)';c.fillRect(l-3,y+5,w+6,h+5);
      c.fillStyle=z;c.fillRect(l,y+8,w,h);
      c.fillStyle=isLit?'rgba(255,220,167,.46)':'rgba(164,191,208,.25)';
      c.fillRect(l+2,y+10,w-4,2);
      c.fillStyle='rgba(21,25,32,.58)';
      c.fillRect(l+w*.51,y+8,2,h);
      c.fillRect(l,y+8+h*.42,w,2);
      for(let k=0;k<3;k++){
        const low=(k*7+col*12+row*7)%16+5;
        c.fillRect(l+3+k*w*.26,y+7+h-low,5+k,low);
      }
      c.fillStyle=glass?'#818e92':decorated?'#aea291':'#b29b87';
      c.fillRect(l-3,y+9+h,w+6,2);
      if(decorated){
        c.fillRect(x+5,y+3,5,60);
        c.fillRect(x+53,y+3,3,60);
      }
      if(b.style==='loft'){
        c.fillStyle='rgba(21,25,32,.55)';
        c.fillRect(l+w*.25,y+8,1,h);c.fillRect(l+w*.76,y+8,1,h);
      }
    }
    t.wrapU=B.Texture.WRAP_ADDRESSMODE;t.wrapV=B.Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel=4;t.update();
    const m=new B.StandardMaterial('Gotham patterned frontage '+key,scene);
    m.diffuseTexture=t;m.emissiveTexture=t;
    m.emissiveColor.set(.15,.17,.22);
    m.specularColor.set(glass?.19:.03,glass?.23:.03,glass?.29:.04);
    m.specularPower=glass?64:16;
    const materialKey='facade '+key;
    materials[materialKey]=m;frontMaterials.set(key,materialKey);
    return materialKey;
  }
  function windowVolume(b,g,u,v,bottom,top,w,d,skipFace=null){
    if(top-bottom<.05)return;
    const key=frontageMaterial(b);
    const storey=b.style==='tower'?4.1:3.36,bay=b.style==='tower'?3.45:2.65;
    const rows=Math.max(1,Math.round((top-bottom)/storey));
    const vertices=new B.VertexData(), positions=[], indices=[], normals=[], uvs=[];
    const [x,z]=toWorld(u,v);
    const faces=[
      [-1,0,d,[[x-w/2,z-d/2],[x-w/2,z+d/2]]],
      [1,0,d,[[x+w/2,z+d/2],[x+w/2,z-d/2]]],
      [0,-1,w,[[x+w/2,z-d/2],[x-w/2,z-d/2]]],
      [0,1,w,[[x-w/2,z+d/2],[x+w/2,z+d/2]]]
    ];
    for(const [nx,nz,length,[a,c]] of faces){
      if(skipFace&&nx===-skipFace[0]&&nz===skipFace[1])continue;
      const base=positions.length/3,columns=Math.max(1,Math.round(length/bay));
      positions.push(a[0],bottom,a[1],c[0],bottom,c[1],c[0],top,c[1],a[0],top,a[1]);
      for(let i=0;i<4;i++)normals.push(nx,0,nz);
      indices.push(base,base+2,base+1,base,base+3,base+2);
      const q=Math.floor(b.v%4)*.25,j=Math.floor(b.u%4)*.25;
      uvs.push(q,j,q+columns/4,j,q+columns/4,j+rows/4,q,j+rows/4);
    }
    Object.assign(vertices,{positions,indices,normals,uvs});
    const m=new B.Mesh('Facade window grid with independent wall coordinates',scene);
    vertices.applyToMesh(m);add(g,m,-86,0,657.4,key);
  }
  // Reuse the cube topology for hundreds of sized masonry pieces, retaining physical edges in one mesh per material.
  const cube=B.MeshBuilder.CreateBox('Masonry geometry topology',{size:1},scene);
  const cubePosition=cube.getVerticesData(B.VertexBuffer.PositionKind);
  const cubeNormal=cube.getVerticesData(B.VertexBuffer.NormalKind),cubeIndex=cube.getIndices();
  cube.dispose();
  function facadeRelief(b,g,u,v,base,top,w,d){
    const levels=Math.max(1,Math.round((top-base)/(b.style==='tower'?4.1:3.35)));
    const height=(top-base)/levels;
    const glass=['blueGlass','zinc','blueSteel'].includes(b.skin),skin=glass?'blueSteel':b.skin;
    const trim=glass?'tin':b.skin==='limestone'?'stone':'limestone';
    const meshes=new Map();
    function piece(x,y,z,sx,sy,sz,key,normal=null){
      if(!meshes.has(key))meshes.set(key,{positions:[],indices:[],normals:[],uvs:[]});
      const out=meshes.get(key),[wx,wz]=toWorld(x,z);
      const first=out.positions.length/3;
      if(normal){
        const reverseIndex=[];
        for(let k=0;k<cubePosition.length;k+=3){
          if(cubeNormal[k]*normal[0]+cubeNormal[k+2]*normal[1]<.5)continue;
          reverseIndex[k/3]=out.positions.length/3;
          const vx=wx+cubePosition[k]*sx,vy=y+cubePosition[k+1]*sy,vz=wz+cubePosition[k+2]*sz;
          out.positions.push(vx,vy,vz);out.normals.push(cubeNormal[k],cubeNormal[k+1],cubeNormal[k+2]);
          out.uvs.push((Math.abs(cubeNormal[k])>.5?vz:vx)/2.6,vy/2.6);
        }
        for(let k=0;k<cubeIndex.length;k+=3){
          const a=reverseIndex[cubeIndex[k]],b=reverseIndex[cubeIndex[k+1]],c=reverseIndex[cubeIndex[k+2]];
          if(a!==undefined&&b!==undefined&&c!==undefined)out.indices.push(a,b,c);
        }
        return;
      }
      for(let k=0;k<cubePosition.length;k+=3){
        const vx=wx+cubePosition[k]*sx,vy=y+cubePosition[k+1]*sy,vz=wz+cubePosition[k+2]*sz;
        out.positions.push(vx,vy,vz);
        out.normals.push(cubeNormal[k],cubeNormal[k+1],cubeNormal[k+2]);
        out.uvs.push((Math.abs(cubeNormal[k])>.5?vz:vx)/2.6,(Math.abs(cubeNormal[k+1])>.5?vz:vy)/2.6);
      }
      for(const n of cubeIndex)out.indices.push(first+n);
    }
    piece(u,(base+top)/2,v,w-.55,top-base,d-.55,skin);
    const fronts=[[-1,0,d,w/2],[1,0,d,w/2],[0,-1,w,d/2],[0,1,w,d/2]];
    for(const [nx,nz,span,edge] of fronts){
      const count=Math.max(2,Math.round(span/(b.style==='tower'?3.28:2.7)));
      const bay=span/count, opening=bay*(glass?.80:b.style==='loft'?.68:.59), pier=bay-opening;
      const rowBase=height*(glass?.23:.31), winH=height-rowBase-.19;
      const put=(s,y,t,bw,bh,depth,key)=>piece(
        u+nx*(edge+t)+nz*s,y,v+nz*(edge+t)+nx*s,nx?depth:bw,bh,nx?bw:depth,key,
        ['reveal','glass','windowWarm','dusk'].includes(key)?[-nx,nz]:null);
      for(let i=0;i<=count;i++){
        const outer=i===0||i===count, pos=-span/2+i*bay;
        const column=outer?Math.max(.22,pier*.6):pier;
        put(pos,(base+top)/2,outer?.09:-.055,column,top-base+.01,.49,outer?trim:skin);
        if(glass||outer||i%3===0){
          put(pos,(base+top)/2,.19,glass?.16:outer?.26:.19,top-base,.24,trim);
        }
      }
      for(let floor=0;floor<levels;floor++){
        const y=base+floor*height;
        put(0,y+rowBase*.50,-.056,span,rowBase,.47,skin);
        put(0,y+.065,.05,span+.15,.135,.44,trim);
        for(let i=0;i<count;i++){
          const x=-span/2+(i+.5)*bay, lit=(i*7+floor*13+b.u+nx*3+nz*11)%11;
          const cy=y+rowBase+winH/2;
          put(x,cy,-.245,opening+.10,winH+.09,.10,'reveal');
          put(x,cy,-.185,opening-.12,winH-.16,.045,lit<2?'paneAmber':lit<3?'paneOffice':'paneDark');
          put(x,cy,-.104,.065,winH-.10,.09,glass?'tin':'metal');
          if(!glass)put(x,cy+winH*.15,-.10,opening-.12,.056,.076,'metal');
          if(!glass){
            put(x,y+rowBase-.033,.083,opening+.23,.14,.48,trim);
            put(x,cy+winH/2,.017,opening+.13,.159,.33,trim);
          }
          if(lit>=2&&lit<5){
            put(x+(i%2?1:-1)*opening*.24,cy-.04,-.150,opening*.27,winH*.76,.06,'blueSteel');
          }
        }
      }
    }
    for(const [key,data] of meshes){
      const m=new B.Mesh(b.name+' modeled masonry, reveals and frames',scene);
      const vertices=new B.VertexData();Object.assign(vertices,data);vertices.applyToMesh(m);
      add(g,m,-86,0,657.4,key);
    }
  }
  function infillUpper(b,g,base,detailed=false){
    const [u,v]=b.plan.mid;
    const tower=b.style==='tower';
    const podium=tower?Math.min(16,b.h*.27):b.h;
    const trim=b.skin==='blueGlass'?'tin':b.skin==='zinc'?'oxidized':'limestone';
    const mass=(x,z,from,to,w,d)=>{
      if(detailed&&from<21){
        const height=Math.min(to,from<5?22:24);
        facadeRelief(b,g,x,z,from,height,w,d);
        windowVolume(b,g,x,z,height,to,w,d);
      }else windowVolume(b,g,x,z,from,to,w,d);
    };
    mass(u,v,base,podium,b.w,b.d);
    box(g,'layered primary cornice',u,podium,v,b.w+.57,.39,b.d+.57,trim);
    if(detailed)box(g,'cornice lower bed molding',u,podium-.29,v,b.w+.34,.13,b.d+.34,b.skin);
    if(tower){
      const offset=b.id.endsWith('4')?b.w*.05:0;
      const cut=b.h*(b.id.charCodeAt(b.id.length-1)%3===0?.76:.88);
      mass(u+offset,v,podium,cut,b.w*.84,b.d*.83);
      box(g,'stepped tower shoulder',u+offset,cut,v,b.w*.86,.69,b.d*.85,trim);
      mass(u+offset,v,cut,b.h,b.w*.69,b.d*.66);
      if(detailed){
        for(const side of [-1,1])for(const slot of [-.30,-.13,.13,.30]){
          box(g,'Art Deco vertical facade rib',u+offset+slot*b.w,(cut+podium)/2,v+side*b.d*.419,
            .21,cut-podium,.29,trim);
          box(g,'Oblique side pilaster',u+offset+side*b.w*.424,(cut+podium)/2,v+slot*b.d,
            .25,cut-podium,.22,trim);
        }
      }
      const crown=b.id.charCodeAt(b.id.length-1)%4;
      if(crown===0){
        for(const side of [-1,1]){
          box(g,'split Art Deco fin',u+side*b.w*.16,b.h+2.6,v,b.w*.18,5.2,b.d*.37,trim);
        }
      }else if(crown===1){
        cylinder(g,'pointed copper crown',u,b.h+3.7,v,b.w*.47,7.4,'oxidized',.28);
      }else{
        box(g,'rooftop mechanical penthouse',u,b.h+1.35,v,b.w*.36,2.7,b.d*.26,'roof');
      }
      if(crown!==2){
        cylinder(g,'high-rise antenna',u,b.h+7.6,v,.26,5.7,'metal',.08);
        box(g,'aviation warning lamp',u,b.h+10.51,v,.38,.24,.38,'red');
      }
    }
    const roofW=tower?b.w*.69:b.w,roofD=tower?b.d*.66:b.d;
    box(g,'roof deck',u,b.h+.22,v,roofW+.26,.52,roofD+.28,'roof');
    if(b.style==='townhouse'){
      const ridge=Math.min(1.95,b.w*.14),run=b.w*.20;
      for(const side of [-1,1]){
        const mansard=box(g,'standing seam mansard plane',u+side*(b.w*.5-run*.5),b.h+ridge*.5,v,
          Math.hypot(run,ridge),.20,b.d+.41,'roof');
        mansard.rotation.z=side*Math.atan2(ridge,run);
        box(g,'mansard slate cornice at ridge',u+side*(b.w*.5-run),b.h+ridge,v,.24,.24,b.d+.41,'tin');
      }
      box(g,'attic shoulders',u,b.h+ridge*.5,v,b.w-2*run,ridge,b.d+.21,b.skin);
      box(g,'attic roof',u,b.h+ridge,v,b.w-2*run+.23,.20,b.d+.31,'roof');
      box(g,'chimney stack and cap',u+b.w*.17,b.h+ridge+.61,v-b.d*.28,.88,1.22,.78,'brickRed');
      box(g,'chimney flashing',u+b.w*.17,b.h+ridge+1.25,v-b.d*.28,1.00,.18,.89,'stone');
    }
    if(b.style==='loft'||b.style==='midrise'){
      box(g,'rooftop HVAC housing',u+b.w*.21,b.h+.98,v,2.45,1.28,2.4,'concrete');
      box(g,'rooftop air intake',u+b.w*.21,b.h+1.57,v,2.57,.18,2.5,'silver');
      cylinder(g,'roof water-tank stand',u-b.w*.25,b.h+1.20,v,.78,2.4,'metal');
      cylinder(g,'roof water tank',u-b.w*.25,b.h+2.63,v,2.06,1.69,'timber');
      cylinder(g,'roof water tank cap',u-b.w*.25,b.h+3.62,v,2.30,.37,'metal',1.12);
    }
  }
  const doorWidth=b=>b.kind==='home'||b.style==='townhouse'?1.26:b.style?1.86:2.9;
  function infillFront(b,g,upper,full){
    if(!full){
      const {mid,d,span,depth,pos}=b.plan;
      const [u,v]=mid,door=doorWidth(b), half=(span-door)/2;
      const thickness=.26,level=4.15;
      const put=(x,y,t,w,h,a,key)=>{
        const [u,v]=pos(x,t);
        return box(g,'mid-distance street detail',u,y,v,d[0]?a:w,h,d[0]?w:a,key);
      };
      windowVolume(b,g,u,v,0,level,b.w-.25,b.d-.25,d);
      for(const side of [-1,1]){
        put(side*(span/2-.14),level/2,depth/2,.28,level,.34,b.skin);
        put(side*(half+door)/2,level*.49,depth/2-.09,half,level-.18,.28,b.skin);
        put(side*(half+door)/2,2.0,depth/2+.075,half*.60,1.9,.052,'glass');
        put(side*(half+door)/2,.22,depth/2,half,.44,thickness,'stone');
      }
      put(0,3.53,depth/2,door+.54,.94,.32,b.skin);
      put(0,.06,depth/2+.23,door+.52,.12,.73,'stone');
      const panel=put(0,1.5,depth/2+.13,door,3,.11,'blueSteel');
      g.by.get('blueSteel').pop();panel.setEnabled(!b.open);
      infillUpper(b,upper,level,false);
      return panel;
    }
    const f=b.plan, ground=4.15, door=doorWidth(b), pier=b.skin==='blueGlass'?'blueSteel':b.skin;
    const put=(label,s,y,t,w,h,a,m)=>{
      const [u,v]=f.pos(s,t);
      return box(g,label,u,y,v,f.d[0]?a:w,h,f.d[0]?w:a,m);
    };
    const t=f.depth/2, solid=(f.span-door)/2;
    put('stone head above shopfront',0,3.63,t,f.span,1.04,.32,pier);
    put('rear wall',0,ground/2,-t,f.span,ground,.32,pier);
    const shop=b.style==='midrise'||b.style==='loft'||b.style==='tower';
    for(const side of [-1,1]){
      const center=side*(solid+door)/2;
      // Weathered knee walls below the glazing make up the street-level shell.
      put('party wall',side*f.span/2,ground/2,0,.29,ground,f.depth,pier);
      put('ground-level base course',center,.32,t,solid,.64,.32,'stone');
      const glazing=shop?'glass':pier;
      put('street-level frontage',center,1.88,t,solid,2.48,.32,glazing);
      const bays=Math.max(1,Math.round(solid/(shop?2.6:2.25)));
      for(let n=0;n<bays;n++){
        const x=side*(door/2+(n+.5)*solid/bays);
        const w=Math.min(solid/bays-.28,shop?2.34:1.38);
        put('recessed street window frame',x,1.96,t+.17,w+.18,2.23,.075,'dark');
        const occupancy=(n*7+Math.round(b.v)+Math.round(b.u)+side+10)%11;
        const pane=occupancy<4?(b.style==='tower'?'paneOffice':shop?'paneShop':'paneAmber'):'paneDark';
        put('street window with interior lighting',x,2.0,t+.22,w,1.95,.064,pane);
        if(full){
          const trim=b.style==='loft'?'oxidized':b.style==='tower'?'brass':'limestone';
          put('deep window head',x,3.025,t+.26,w+.18,.19,.23,trim);
          for(const edge of [-1,1]){
            put('window reveal jamb',x+edge*(w*.5+.04),2.0,t+.24,.085,1.94,.20,trim);
          }
        }
        put('window bottom rail',x,1.0,t+.28,w+.27,.14,.19,'stone');
        put('window mullion',x,2.0,t+.26,.052,1.95,.057,'metal');
        put('showroom shadow',x,1.23,t+.256,w*.76,.34,.012,'blueSteel');
      }
      put('stone door surround',side*(door/2+.143),1.54,t+.13,.3,3.08,.42,'limestone');
      for(let n=0;n<Math.floor(f.depth/4.1);n++){
        const at=-t+2.25+n*4.1;
        put('side window lintel',side*(f.span/2+.17),3.15,at,.20,.21,1.76,'stone');
        put('side window glass',side*(f.span/2+.17),2.22,at,.08,1.74,1.42,n%4===1?'amber':'glass');
        put('side window sill',side*(f.span/2+.21),1.30,at,.31,.11,1.72,'stone');
        put('side wall glazing mullion',side*(f.span/2+.23),2.22,at,.07,1.75,.075,'metal');
      }
    }
    put('stone threshold',0,.060,t+.26,door+.49,.12,.76,'stone');
    const doorPanel=put('street entrance',0,1.5,t+.018,door,3,.12,'blueSteel');
    g.by.get('blueSteel').pop();
    doorPanel.setEnabled(!b.open);
    if(shop){
      const pediment=put('cantilevered entrance canopy',0,3.17,t+.82,door+1.24,.17,1.7,b.style==='midrise'?'canvas':'metal');
      pediment.rotation.x=f.d[0]?0:.03;
      put('recessed entrance lighting',0,3.067,t+.68,door+.71,.067,.16,'white');
      if(b.style==='midrise'){
        for(const side of [-1,1]){
          const span=Math.max(1,(f.span-4.2)*.46),across=side*(f.span/2-span/2-.30);
          put('striped shop awning',across,3.30,t+.65,span,.15,1.35,b.skin==='brickRed'?'oxidized':'canvas');
          for(let i=0;i<span-.37;i+=.64){
            put('awning canvas stripe',across-span/2+i+.28,3.385,t+.65,.19,.027,1.37,'cream');
          }
          put('awning valance',across,3.22,t+1.30,span,.22,.08,'canvas');
          put('sidewalk planter',across,.31,t+1.31,.88,.62,.45,'concrete');
          put('planter foliage',across,.67,t+1.31,.85,.23,.46,'hedge');
        }
      }
    }else{
      for(const side of [-1,1]){
        put('front stoop railing',side*(door/2+.31),.75,t+.45,.065,.89,.08,'metal');
        put('front stoop handrail',side*(door/2+.31),1.19,t+.45,.095,.065,.67,'metal');
        put('house sconce',side*(door/2+.48),2.54,t+.31,.18,.31,.14,'amber');
      }
    }
    if(b.style==='townhouse'){
      const stoopHeight=.125;
      for(let n=0;n<3;n++){
        put('granite townhouse stoop tread',0,stoopHeight*.5-n*.025,t+.27+n*.19,door+.72,
          Math.max(.025,stoopHeight-n*.050),.33,'stone');
      }
      const offset=Math.min(f.span*.32,3.1);
      for(const side of [-1,1]){
        put('brownstone garden retaining curb',side*offset,.18,t+.66,Math.min(1.8,f.span*.18),.36,.18,'stone');
        put('dressed street threshold sidewall',side*(door/2+.40),.23,t+.46,.18,.47,.85,'limestone');
      }
    }
    if(b.style==='loft'||b.style==='midrise'){
      for(const side of [-1,1]){
        put('rainwater leader',side*(f.span*.48),2.15,t+.22,.095,4.30,.107,'metal');
        put('rainwater outlet',side*(f.span*.48),.36,t+.34,.113,.12,.24,'metal');
      }
    }
    infillUpper(b,upper,ground,full);
    return doorPanel;
  }
  const skyline=group('Harbor skyline silhouettes');
  for(let i=0;i<30;i++){
    const u=166+i*25.7,v=1115+random()*112,h=14+random()*42,w=11+random()*14;
    box(skyline,'distant Gotham silhouette',u,h/2-3,v,w,h,12+random()*8,i%3?'tower':'dark');
    const rear=h*.52+12*Math.sin(i*3.71)+18;
    box(skyline,'faded industrial skyline behind the piers',u+10,rear/2-3,v+65,w*.83,rear,12,'slate');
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
      if(isFront&&b.kind==='station')continue;
      const near=fx?b.w/2:b.d/2;
      const paint=b.kind==='tower'?'tin':'ivory';
      for(let u=-len/2+1.32;u<len/2-1;u+=b.kind==='home'?2.6:3.7){
        if(isFront&&Math.abs(u)<door/2+1.0)continue;
        const x=center[0]+fx*(near+.241)+(fx?0:u);
        const z=center[1]+fz*(near+.241)+(fx?u:0);
        box(outer,'recessed opening surround',x,2.16,z,fx?.16:1.51,1.84,fx?1.51:.16,'dark');
        const lit=Math.abs(Math.floor(u*2)+Math.round(b.u)+fx*3+fz*7)%9;
        const light=lit<3?(b.kind==='home'?'paneAmber':'paneShop'):lit===3?'paneOffice':'paneDark';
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
        if(b.kind==='station'&&dx===d[0]&&dz===d[1])continue;
        const extent=dx?b.w/2:b.d/2, length=dx?b.d:b.w;
        const windowStep=b.kind==='tower'?3.75:b.kind==='home'?2.9:4.15;
        for(let t=-length/2+1.6;t<length/2-.9;t+=windowStep){
          const u=mid[0]+dx*(extent+.092)+(dz?t:0),v=mid[1]+dz*(extent+.092)+(dx?t:0);
          if(b.kind!=='tower'){
            box(upper,'upper masonry reveal',u,y,v,dx?.109:1.60,windowHeight+.29,dx?1.60:.109,'dark');
          }
          const lit=Math.abs(Math.round(t*4+y*13+b.u))%9;
          const tone=lit<2?'windowWarm':lit===2?'dusk':'glass';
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
    if(b.kind==='home'){
      const residentialTrim='limestone';
      for(const sign of [-1,1]){
        put(outer,'low stone door cheek',sign*(door/2+.37),.248,f.depth/2+.42,.25,.50,.67,residentialTrim);
        put(outer,'door-side bracket lantern',sign*(door/2+.64),2.39,f.depth/2+.41,.14,.33,.18,'windowWarm');
        put(outer,'lantern iron cap',sign*(door/2+.64),2.584,f.depth/2+.41,.24,.084,.26,'metal');
        put(upper,'masonry quoin strip',sign*(f.span/2-.13),(ground+b.h)/2,f.depth/2+.13,.37,b.h-ground,.27,'stone');
        put(outer,'cast rainwater downpipe',sign*(f.span/2-.37),ground*.46,f.depth/2+.30,.096,ground*.90,.104,'metal');
      }
      put(outer,'deep stone canopy over front door',0,3.34,f.depth/2+.54,door+.69,.24,.98,residentialTrim);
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
    const home=b.kind==='home'||b.kind==='manor'||b.style==='townhouse';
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
      if(b.kind==='home'||b.style==='townhouse'){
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
        sign(g,'ESTATE ARCHIVES',x,2.78,v,5.4,.56,b.face,'#ffdf95','post');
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
    }else if(b.style==='midrise'||b.style==='loft'){
      const shop=b.style==='midrise';
      furnitureItem(shop?'shop checkout':'packing bench',span*.24,1.04,depth*.18,Math.min(span*.36,4.5),1.12,'timber');
      item('worktop',span*.24,1.12,depth*.18,Math.min(span*.36,4.5)+.14,.12,1.25,'stone');
      for(const side of [-1,1]){
        for(let row=0;row<3;row++){
          const t=-depth*.29+row*depth*.17;
          furnitureItem(shop?'display cabinet':'warehouse rack',side*span*.35,1.5,t,1.27,2.34,shop?'ivory':'metal');
          for(let j=0;j<4;j++){
            const k=(j+row+Math.round(b.u))%4;
            item(shop?'display stock':'sealed cartons',side*span*.35,.87+(j%2)*.54,t+(j-1.5)*.54,
              .59,.37,.42,['canvas','oxidized','terracotta','timber'][k]);
          }
        }
      }
      item('shop floor runner',0,.039,depth*.14,1.8,.025,depth*.36,'rug');
    }else if(b.kind==='station'){
      item('station concourse center aisle',0,.044,1,6.2,.043,depth*.82,'ivory');
      item('main ticket board',0,3.07,-depth*.40,12,1.14,.14,'glass');
      for(const side of [-1,1]){
        furnitureItem('stone ticket counter',side*8.5,1.14,-5.8,4.8,1.28,'limestone');
        item('bronze ticket counter grille',side*8.5,1.78,-6.0,4.67,1.37,.10,'brass');
        for(let k=0;k<3;k++)furnitureItem('concourse bench',side*10.5,.66,5-k*3.2,3.25,.87,'timber');
      }
    }else if(b.kind==='club'){
      item('dance platform' ,0,.042,0,span*.48,.057,depth*.39,'glass');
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

  function fireEscape(b,g){
    if(b.h<8.4||(!b.style&&b.kind!=='home')||Math.round(b.u)%3===1)return;
    const face=b.plan,side=face.side;
    const lateral=face.span/2+1.10;
    const [u,v]=face.pos(lateral,-face.depth*.13);
    if(streetEdge(u,v)<.65||garageArea(u,v,.7)||buildings.some(other=>other!==b&&
      overlap(other,{u:u-1.39,v:v-1.39,w:2.78,d:2.78},.32)))return;
    const pos=(s,y,t)=>{
      const [u,v]=face.pos(lateral+s,t-face.depth*.13);
      return [u,y,v];
    };
    const floors=Math.min(3,Math.max(1,Math.floor((b.h-1.6)/3.35)));
    for(let i=0;i<floors;i++){
      const height=4.05+i*3.27;
      for(let step=0;step<10;step++){
        const [u,y,v]=pos(.065,height,-1.32+step*.289);
        box(g,'fire escape galvanized grated landing',u,y,v,side[0]?1.50:.11,.10,side[0]?.11:1.50,'metal');
      }
      for(const y of [height+.49,height+.97]){
        beam(g,'fire escape steel rail',pos(.83,y,-1.36),pos(.83,y,1.36),.055,.055,'metal');
      }
      for(let n=0;n<=10;n++){
        const t=-1.36+n*.272;
        beam(g,'riveted fire escape baluster',pos(.83,height+.05,t),pos(.83,height+.97,t),.039,.040,'metal');
      }
      for(const t of [-1.20,1.19]){
        beam(g,'wall-anchored fire escape bracket',pos(-1.03,height-.87,t),pos(.77,height-.04,t),.088,.090,'metal');
      }
      if(i>0){
        const end=i%2?1:-1,start=height-3.27;
        for(let j=0;j<11;j++){
          const [u,y,v]=pos(.11,start+j*.298,end*(-1.05+j*.211));
          box(g,'open steel fire stair tread',u,y,v,side[0]?.69:.19,.095,side[0]?.19:.69,'metal');
        }
        for(const t of [-.28,.44])beam(g,'diagonal fire escape stringer',pos(t,start,end*-1.1),
          pos(t,height,end*1.14),.067,.15,'metal');
      }else{
        for(const t of [-1.0,-.57])beam(g,'drop ladder rail',pos(.85,1.75,t),pos(.85,height,t),.045,.045,'metal');
        for(let n=0;n<7;n++)beam(g,'drop ladder rung',pos(.85,1.87+n*.32,-1),pos(.85,1.87+n*.32,-.57),.044,.044,'metal');
      }
    }
  }


  // 73 x 43 front depth samples from hy3d-model (26).glb, SHA256 c72e3eede3b253b07db984eac9e90de46c0fa12b749b5c0f75f5943718bd3155.
  // The duplicated source rear and rocky pedestal are excluded.
  // Original uploaded GLB, clipped horizontally above its attached rock pedestal and
  // quadric-decimated for mobile. Encoded indexed vertices, not a facade height map.
  // The supplied front façade was clipped at its foundation and at the rear wall.
  // Signed fixed-point coordinates and uint16 triangles retain the uploaded silhouette.
  const arkhamSculptData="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TQATAE4ATgBQAE0AUABRAFIAUABSAE0AUABOAFMAGgAZAE0AGgBNAFIAVABPABkAVQBUABgAVAAZABgAUABWAFcAUABXAFEAWABZABgAWAAYABcAWQBYAFcAWQBXAFYAWgBbAFwAWgBcAF0AWgBdAF4AWgBeAF8AYABhAGIAYABiAFsAXABbAGIAYwBkAGAAZABlAGEAZABhAGAAZgBnAGgAZwBpAGgAagBrAGwAaABtAGwAbQBqAGwAbgBtAGgAaQBuAGgAbwBuAGkAXwBwAGkAcABvAGkAcQBwAF8AcQBfAF4AcgBwAHEAcwB0AGUAcwBlAGQAagB1AGsAbgB2AG0AdwB2AG4AeABuAHkAbwB5AG4AegB5AG8AegBvAHAAbQB7AGoAeAB3AG4AcAByAHwAcAB8AH0AcAB9AHoAdABzAH4AHwAeAH0AHwB9AHwAHAAbAH8AHAB/AIAAgAB/AH4AgAB+AHMAfQAeAIEAHgCCAIEAgACDABwAHgAoAIIAKACEAIIAHACFAB4AhQAoAB4AgwCFABwAgwCGAIUAKAAqAIcAKACHAIQAhQCIACsAhQArACgAhgCJAIgAhgCIAIUAJACKAIsAjACNACUAjgCEAIcAjgCHAI8AkAAgAJEAIQAgAJIAIQCSAJMAkwCSAC0AkwAtACwAigCUAC4AigAuAC0AlACKAJUAJAAnAJUAJACVAIoALwAlAI4ALwCOAJYAjgCPAJYAiQCGAJcAlwCGAJgAlwCYAJkAmACaAJsAmACbAJkAkQAgACMAmwCaAJwAnQCeAJwAnQCcAJoAngCdAJ8AoAChAKIAnwCdAKMAnwCjAKQAMgClAKYAMgCmADMApwCoAKkAqACnAKQAqACkAKMAqgAxADUAqgA1AKsAqgCrAKkAqgCpAKgAPgA9AKwArQCuAA0ArQANADoAPQCuAK0APQCtAKwArwCwALEAsgANAK4AsQCwAAkAsQAJAAgAswC0ADkAswA5ADgAQQC1ADgABQBBADgAsgBFAA0ASQCuAD0AOAC1ALMAAQBDAEEAtACzALYAtAC2ABAAtAAQAA8AtgCzALcAuAC5ALcAuAC3ALMAugBJAEcARwBMALoAugBMAE8AVgBQAFMAuwBVABgAWQC7ABgAVgC8AFkAWQC9ALsAvQBZALwAvgC7AFoAvQC/ALsAvwBaALsAwADBAMIAwwDBAMAAxADFAMYAxwDBAMMAwwDIAMcAvQBbAL8AWwC9AMkAxwDIAMoAWwBaAL8AyQBgAFsAwQDHAGYAygBnAMcAywBnAMoAywDKAMQAzADNAF8AWgBfAM0AZgDOAM8AZwBmAMcAZwDLAGkAywDMAGkA0ADRAGwA0ABsANIAbADRAM4AaABsAM4AZgBoAM4AXwBpAMwA0gBsAGsA0gBrANMAZADUAHMAawDVANMAagB7AHUA1gB7AHYAewBtAHYAdgB3ANYAdwDXANYA2ADXAHcA2AB3AHgA2QB1AHsA2gB7ANYAeADbANgA3ADbAHgAewDaANkAcwDdAIAA2gDeANkA3wDgANgA4QDgAN8A2wDiANgA4gDfANgA3ADiANsAgADdAIMA2gDjAN4A5ADjANoA3wDlAOEA3ADmAOIA5gDcAOcA4gCMAN8A5gCMAOIA6ACCAIQA5ACLAOMA5ADlAIsAJACLAOUA3wAkAOUAjAAkAN8ALQCSAOMAiwCKAC0A4wCLAC0AjAAlACQAjQCMAOYAjgDoAIQAjgAlAOkAJQCNAOkAmgDqAJ0A6gDrAJ0A7ADtAO4A7ADuAKEA7AChAKAA7wDtAOwA8ADxAO0A8ADtAO8A8gDxAPAApgClAPEApgDxAPIAowCdAOsAowDzAKgA9AAyADEAMQCqAPQA9QCoAPMAqAD1AKoA9ACqAPYA9QD2AKoA9wCwAK8A+AD5ALAA+ACwAPcAsgCuAPoA+gCuAEkAQQBDAPsA+wBDAPwAQwBFAPwARQCyAPwA+gD8ALIAsAD9AAkA+QD9ALAAtQD+ALMA+wC1AEEA/wD7APwA+gBJAAABtQABAf4A+wABAbUAAgEBAfsA/wACAfsAAwH/APwAAwH8APoACQD9AEsA/gC4ALMASQC6AAABSwD9AAQBBQG4AP4ABgECAf8ABgEHAQIBCAEAAboATgBLAAkBCgEGAQsBuQC4AAwBTwAIAboACQFTAE4ADQEOAQ8BDgEQAQ8BEQENAQ8BVAAIAU8AEgETARQBFQFUAFUAVgBTABYBVgAWAbwAFwEYARkBDwEXAREBGgEVARsBFQG+ABsBVQC7ABUBFQG7AL4AHAHAAB0BFwHAABwBFwEcARgBGwEeAcUAHwEgAR0BHwEdAcAAGwEhAR4BvgAhARsBvQC8AMkAyQC8AGMAHwEiASABwAAjAcMAJAElASYBxQDEACcBvgBaACEBHwEoASkBHwEpASIBHwHAAMIAwwAjASoBJAHIACUBxgDFAB4BKwHGAB4BIQErAR4BwgAoAR8BKgHIAMMAJAHKAMgAxADKACQBKwEhAc0AIQFaAM0AxgDLAMQAyQBjAGAAwQDPAMIAwQBmAM8AzADLAMYAKwHMAMYAzAArAc0A0QDPAM4AZABjACwBLQHRANAALAHUAGQAdQAuAWsALwF4AHkAegAvAXkA1QBrAC4B1QAuATABdQAxAS4BMQF1ANkA1wAyAdYAeAAzAdwAcwA0ATUBcwA1Ad0ALgE2ATAB4AAyAdcA2ADgANcAfQAvAXoAfQA3AS8B1gAyAdoAfQCBADcB2QDeADgBMQHZADgBOQE3AYEAMgHkANoA3AAzAecA4QDkADIB4ADhADIBgQCCADkB3QA6AYMA4QDlAOQA6AA7ATkBOQGCAOgAgwA6AYYAOAHeADwB5wA9AeYAPQHnADsBPgE7AegA4wA8Ad4AOgGYAIYAPAE/AUABPAGSAEEBPAFBAT8BPAHjAJIA5gA9AY0A6QA9AT4BPgGOAOkA6ACOAD4BkgAgAJAAkgCQAEEB6QCNAD0BmABCAUMBmgCYAEMBQwHqAJoAQwFEAeoA7gDtAEUB7gBFAUYBRQFHAUYBSAFFAe0ASQFIAe0A8QBJAe0ApQBJAfEASgGlADIAowDrAEsBowBLAfMASgEyAEwBTAEyAPQA8wBNAfUATAH0AE4B9AD2AE4B9gD1AE0B9gBPAU4B+gAAAQMB/wADAVABAAFQAQMB/gABAQUBAQECAQcB/wALAQYBUAELAf8AAQFRAQUBBwFRAQEBBwEGAVIBSwAEAQkBuAAFAQ4BUQFTAQUBUwEOAQUBVAFRAQcBVAEHAVIBBgEKAVIBDAG4AA4BDAEOAVUBVgFUAVIBUgEKAVYBCwFXAQoBCwFQAVcBAAEIAVgBVQEOAQ0BVQENAVkBEAEOAVMBWgEUAVMBFAEQAVMBCgFbAVYBCgFXAVsBCAFUAFgBDQFcAV0BDQERAV4BDQFeAVwBFAETAV8BEAEUAV8BEgEUAVoBVgESAVoBVgFgARIBWwFgAVYBYAETARIBVAAVAVgBXwETAWEBYAFiARMBWwEmAWABVwFjAVsBYwEmAVsBZAFjAVcBWAEVARoBEAFfAQ8BYQETAWIBJgFiAWABXgERARcBXgEXARkBXwEjARcBDwFfARcBJQFhAWIBGgEbAWUBFgFmAbwAJgElAWIBZQEbAcUAFwEjAcAAYwEnASYBZQEnAWMBxQAnAWUBJQEqAWEBvABmAWMAYwBmAWcBJgEnASQBJQHIACoBJAEnAcQAKAFoASkBZwEsAWMAKAHRAGkBKAFpAWgBwgDRACgBwgDPANEA0QAtAWkB1AA0AXMAeAAvATMBNgEuATEBNgExAWoBLwE3ATMBMQFrAWwBMQFsAWoBMQE4AWsB3QA1AW0BawFuAWwBNwE5ATMBOQE7ATMBMwE7AecA3QBtAToBQgE6AW0BawE8AUABawFAAW4BOAE8AWsBOwE+AT0BOgFCAZgA6gBvAesA6wBvAUsBRwFFAXABcAFFAXEBcgFzAXEBcgFxAUUBSAFyAUUBSQF0AUgBdQF0AUkBpQB1AUkBpQBKAXUBdgFKAUwBdgFMAXcBTQFLAXgB8wBLAU0BdwFMAU4BTgFPAXcBTwFNAXgBTQFPAfYAeQF6AXsBewF6AfkAewH5APgA+QB8Af0ABAH9AHwBAAFYAVABUQFUAVMBUwFUAVoBVAFWAVoBUAFYAWQBCQF9AVMAUAFkAVcBDQFdAVkBWAEaAWQBfQEWAVMAfgEWAX0BXwFhASMBZAEaAWUBFgF+AWYBYwFkAWUBYQEqASMBfwHUACwBbQGAAUIBQwFCAYABRAFDAYAB6gBEAW8BSwFvAYEBdQFKAYIBggFKAXYBgwGEAYUBhAGDAXMBhAFzAXIBdAF1AYYBggGGAXUBgQGHAUsBdgF3AYcBhwF3AU8BSwGHAXgBhwFPAXgBfAH5AIgBfAGJAQQBBAGJAQkBiQF9AQkBiQGKAX0BigF+AX0BiwFmAX4BZgGLAWcBfwEsAWcBjAHUAH8B1ACMATQBNAGNATUBjgE1AY0BNQGOAW0BjgGPAW0BjwGAAW0BgAGQAUQBgQFvAZEBkgGCAZMBdgGTAYIBlAGTAXYBgQGUAYcBhwGUAXYBlQGWAZcBhAGWAZUBhAGVAYUBdAFyAUgBdAGGAZgBmQGGAYIBhAGaAZYBhAFyAZoBmwFyAXQBmAGbAXQBmQGcAYYBnQGYAYYBnAGdAYYBegF5AZ4BegGIAfkAfAGfAYkBigGJAZ8BoAGLAaEBiwGgAWcBogFnAaABogF/AWcBfwGiAYwBjAGjATQBNAGjAY0BjQGjAaQBjgGNAaQBpQFEAZABRAGRAW8BpQGRAUQBpgGTAZQBgQGRAZQBkQGmAZQBggGSAZkBkgGTAacBlwGWAagBlwGoAakBqgGcAZkBmgFyAasBrAGrAXIBmwGsAXIBrQGuAZYBmgGtAZYBmgGrAa0BrwGtAasBrwGrAawBsAGbAZgBsAGdAbEBsAGYAZ0BnAGxAZ0BsgGzAa8BtAG1AbYBtwG4AbkBuAG3AXoBuAF6AZ4BtwGIAXoBugGIAbsBiAG6AXwBugG8Ab0BugG9AXwBfAG9AZ8BvgG9Ab8BnwG9Ab4BvgHAAZ8BnwHAAYoBwAF+AYoBwQF+AcABwQGLAX4BiwHBAaEBoQHCAaABwwGgAcIBoAHDAaIBogHDAcQBogHEAYwBowHFAaQBpAHFAcYBxwHGAcgBpAHHAY4BxgHHAaQBxwGPAY4ByQGPAccBjwHJAYABgAHJAcoBygGQAYABpgGnAZMBqQGoAcsBkgGqAZkBrgGoAZYBzAGsAZsBmwGwAcwBzQGxAZwBrQHOAa4BrwHOAa0BsgGvAawBzAGyAawBsAHPAcwBsAGxAc8B0AHOAa8BzwGyAcwBrwGzAdABswGyAdEB0QGyAc8B0gGzAdEB0wHQAbMB0gHTAbMB1AG1AbQB1AG0AdUB1AHVAdYBtgG1AdcB1wG1AdgB1wHYAdkBtwG7AYgB2gG8AboBvwG8AdsBvQG8Ab8B3AG/AdsBvgG/AdwBwAG+AdwBwAHcAcEB3AHdAcEB3QHeAd8B3QHfAcEBwQHfAaEBoQHfAcIB3wHgAcIBwgHgAeEB4QHiAcIBwgHiAcMB4wHDAeIBwwHjAcQB5AGMAcQBjAHkAaMBowHkAcUBxQHlAcYB5QHIAcYByAHmAccBxwHmAckB5gHnAckBygHJAecBpwGmAegBqAHpAcsBqAGuAeoBnAGqAc0B6wGxAc0BzgHqAa4BsQHrAc8B7AHOAdAB0QHPAe0BzwHrAe0B0QHtAdIB7QHuAdIB0gHvAdMB7wHSAe4B8AG3AbkBtwHwAfEBtwHxAfIB2QHYAfMBtwHyAbsB8gH0AbsBuwH0AboB9AH1AboBugH1AdoBvAHaAfYB2wG8AfYB9gH3AdsB2wH4AdwB+AH5AdwB3AH5Ad0B3QH5Ad4B+gHfAd4B+gHgAd8BxAHjAfsBxAH7AeQB5AH8AcUBxQH8AeUB5QH9AcgByAH+AeYB/gHIAf0B/wHmAf4B5gH/AecBkAEAAqUBpQEAApEBAAIBApEBpgECAugBkQEBAqYBpgEBAgIC6gHOAewB0AEDAuwBBALuAe0B0wEDAtABBQIDAtMB7wEGAtMBBgIFAtMB7gEEAu8BBAIGAu8BBAIHAgYC1AHWAQgC1AEIAgkC1AEJAgoCCwIMAg0CDgIMAgsCCgLYAbUB1AEKArUB8gEPAvQB2wH3AfgB+gHeARAC4AH6AeEB4QERAuIB4QESAhEC4gERAuMBEQL7AeMB+wETAuQB5AETAvwBFAL9AeUBFALlAfwB5wH/AcoB6AGSAacBqgGSARUCFgIXAukBFgLpAagBFgKoAeoBFgLqARgCzQEZAusB6gHsARgCGQIaAusB6wEaAu0BGgIbAu0BAwIcAuwBBALtAR0CHQLtARsCHQIeAgQCHwIDAgUCBAIeAgcCIAIfAgUCBwIhAgYCBQIhAiACBgIhAgUCIgIjAgoCIgIKAgkCDQIMAiQC2AEKAiUC9AEmAvUB9QEnAtoB9gHaASgC9gEpAvcB9wEpAvgBKQIqAvgB+AEqAvkB+QEqAt4BKgIrAt4B3gErAhACLAL6ARACLALhAfoB4QEsAhICEQItAvsB+wEtAhMC/QEUAi4C/QEuAv4BLgIvAv4B/gEvAv8BLwIwAv8B/wEwAjEC/wExAsoBkAEyAgACAAIzAgECAQI0AgICNAIBAjMCFQKSAegBNQKqARUCqgE1As0BGALsARwCHAIDAjYCNwI2AgMCAwIfAjcCNwIfAiACNwIgAjgCOAIHAh4CBwI4AiECIAIhAjgC8gHxATkC8gE5AjoC8gE6AjsCPAIjAiICDAI9Aj4CDAI+AiQCPwI9AgwCPwIMAg4C8gE7Ag8C2AFAAkEC2AFBAkIC2AFCAvMB2AElAkACJwIoAtoBKQL2ASgCKQIoAkMCKQJEAioCRAJFAioCKwIqAkUCEAJGAiwCRgISAiwCEgJHAhECRwItAhECEwJIAvwBFAL8AUkCSQL8AUgCFAJJAkoCSgIuAhQCSwIuAkoCTAIuAksCLwIuAkwCLwJMAjACMQJNApABMQKQAcoBTQIyApABAAIyAjMC6AFOAhUC6AECAk4CFgJPAlACFgJQAhcCGAJRAhYCGQLNATUCGgJSAhsCUwIdAhsCNgI3AlQCUwIeAh0CUwJUAjgCOAJUAjcCHgJTAjgCVQI7AjoCVgJXAiMCVgIjAjwCQQJAAjsCQQI7AlUCCgIjAiUCDwImAvQBJgInAvUBQwJYAikCKQJYAkQCRQJZAisCWQJaAkYCKwJZAhACRgIQAlkCWwJGAloCRgJbAhICEgJbAkcCUAJPAlwCTwIWAlECUQIYAl0CGQI1Al4CXQIYAhwCXQIcAl8CGQJeAhoCUgIaAl4CHAI2Al8CNgJgAl8CYQJTAlICUgJTAhsCYAI2AlQCUwJgAlQCPQJXAlYCPQJWAj4COwJiAg8CJQJjAkACJQJkAmMCZAIlAiMCDwJiAiYCJgJlAicCZQIoAicCQwIoAmUCZgJYAkMCWAJmAkQCZgJnAkQCRAJnAkUCRQJoAloCWgJZAkUCWgJpAlsCWwJqAkcCRwJqAi0CagJrAi0CawITAi0CEwJrAkgCSAJsAkkCSQJtAkoCbQJJAmwCSgJtAksCbQJuAksCSwJuAkwCTAJvAjACbwJMAm4CMQIwAm8CTQIxAm8CAgI0Ak4CNQIVAnACNQJwAnECUQJyAk8CcQJzAjUCcgJRAl0CcwJeAjUCXQJ0AnUCXQJ1AnICdgJ0AncCeAJ2AncCXQJfAnQCeAJ3AnkCXgJ4AlICUgJ4AnkCYAJ0Al8CeQJhAlICUwJhAmACPQJ6AlcCPQI/AnsCPQJ7AnoCOwJ8AmICOwJAAnwCfAJ9AmICfgJ9AnwCQAJ+AnwCYwJ+AkACfQJ/AmICfgJ/An0CYgJ/AiYCfgKAAn8CfwKBAiYCgQJ/AoACJgKBAmUCZQKCAkMCZgJDAoICgwJmAoICZgKDAmcChAJnAoMChQKEAoMChgKEAoUChAJoAmcChgJoAoQCaAJFAmcCaAJpAloCaQKHAlsCWwKHAmoCiAJqAocCagKIAmsCiQJrAogCSAJrAokCbAJIAokCigJuAm0CbgKLAm8CbwKLAk0CTQKMAjICjAJNAo0CMgKOAjMCMgKMAo4CMwKPAjQCkAKRAk4CNAKQAk4CjwKQAjQCXAJPApICcAKTApQCcAKUAnECkgJPApUCkgKVApYClQJPAnIClwKYAnYCeAKXAnYCcQKUAnMCcgJ1ApUCdgKYApkCmgJzApsCmQJ1AnQCdgKZAnQCcwKaAl4CmgJ4Al4CYAJ3AnQCYAJhAncCeQJ3AmECegKcAlcCnQKeAnoCnQJ6AnsCIwKfAmQCfgJjAqACoAJjAmQCgAJ+AqACgAKgAqECZQKBAqICgQKAAqICggJlAqMCogKjAmUCowKFAoIChQKDAoICogKFAqMChQKiAqQCpAKGAoUCpAKlAoYCpgJoAoYCaAKmAmkCpwJpAqYChwJpAqcCpwKoAocCiAKHAqgCiAKpAokCiQKqAmwCbAKqAqsCbQJsAooCigJsAqsCigKLAm4CrAKLAooCTQKLAo0CjwIzAq0CjgKtAjMCTgKRAhUCkQKQAq4CkAKPAq8CsAKTAnACkAKxAq4CmQKYArICswKXArQCswKUApMCmQKyAnUClwJ4ArQCmgK0AngCswK0ApsCmwK0ApoClAKbAnMCswKbApQCsgKVAnUCngKdArUCVwKfAiMCnAKfAlcCZAK2AqACoQKgArYCoQK3AoACogKAArcCtwKkAqICuAKGAqUCpgKGArgCuAK5AqYCpwKmArkCiAKoAqkCiQKpAqoCqwKsAooCiwKsAroCiwK6Ao0CjQK7AowCuwK8AowCvAKOAowCjgK8Aq0CcAIVAr0CvgK9ApECkQK9AhUCvgKRAq4CjwKtAq8CsAJwAr0CkAKvArECvwLAAsECwgLAApgCwwLCApgCxALDApcCsALFApMCxgK+Aq4CrgKxAsYClgKVAsAClgLAAr8ClQKyAsACmALAArIClwLDApgCswLEApcCxQLEApMCkwLEArMCxwKxAq8CxgKxAsgCxwLIArECxwLJAsgCegLKApwCywKeArUCnwLMAmQCZALMArYCtgLNAqECoQLNArcCtwLNAs4CzgLPArcCtwLPAqQCpALPAqUCzwLQAqUC0AK4AqUCuQKoAqcC0QKpAqgCqwKqAtICqwLTAqwCrALUAroCjQK6ArsCwwLEAtUC1gLXAtUCvQLXAtYC2ALZAtoC2ALaAsACwALaAsECwgLYAsACxQLVAsQCxQLWAtUC1gKwAr0CvQLbAtcCvgLbAr0CsALWAsUCvgLGAtsCrQLcAq8CxgLdAtsCxwKvAtwCyALdAsYC3ALeAscC3QLIAskCxwLeAskCegLfAsoC4ALfAp4C4AKeAssCngLfAnoC4QK4AtAC4gK4AuECuALiAuMCuQK4AuMCuQLjAqgC0QLkAqkCqQLkAqoCqgLkAtIC0gLTAqsC0wLUAqwCugLUAuUCuwLmArwC5wK8AuYC6ALYAukC6ALpAuoC6QLYAsICwwLpAsIC6QLDAusCwwLVAusC1wLsAtUC1QLsAusCvALnAq0C2ALoAtkC2wLtAtcCrQLnAtwC5wLuAtwC2wLdAu0C7wLtAt0C3ALuAt4C7gLwAt4C3QLJAu8C3gLvAskC8ALvAt4C8QKfApwC8QKcAvICygLzAvICygLyApwC8wLKAvQCygLfAvUCygL1AvQC9gL3At8C9gLfAuACnwL4AswCzAL4AvkCzAL5AvoCtgLMAvoCtgL7As0C+wLOAs0C/ALOAvsCzgL9As8CzwL9AtAC0AL9AuEC/gKoAuMC/gLRAqgC0wLSAv8CAAMBAwIDAwMEAwIDBQMGAwcDBQMHAwgD0wL/AtQCAAMJAwEDCgMIAwsDAgMBAwwDAwMCAwwD5QLUAg0DBQMIAw4DCQMAAw8DAQMJAxADDAMBAxADCQMPAxEDEAMJAxEDEgMQAxEDEgMMAxADEwMUAwgDEwMIAwoDDgMIAxQD5QIVA7oCugLmArsC6QIWAxcD6QIYAxYDGAPrAhkD6wIYA+kC6wLsAhkD1wIaA+wC1wIbAxoD1wLtAhsD7QIcAxsD5wIdA+4CHQMeA+4C7QLvAhwDHgMcA/AC8AIcA+8CHgPwAu4C9QLfAh8D+gL7ArYCzgL8Av0C4gLhAiAD4gIgAyEDIQPjAuICIQMiAyMD4wIhAyMDJAMlAyYDJAMnAyUDIwMlAycD4wIjA/4CJwMkAygDIwMnA/4CJwMoA/4CKQPRAv4CKQPkAtEC0gIqA/8CKwMCAywDAgMEAywDLAMEAy0DLQMEAy4DAgMrAwADKwMvAwADBgMFAzADMQMyAzADMQMwAwUDLgMEAw0DDQMEAwMD/wIuAw0D/wINA9QCCAMHAwsDBQMOAzEDAAMvAw8DDQMDA+UCDgMzAzEDDwMvAzQDDAM1AwMD5QIDAzUD5QI2AzcDMwMOAxQDOAM0AzkDDwM0AzgDOAMRAw8DNQMMAxIDNQMSAzoD5QI3AxUDOwMUAxMDFAM7AzwDFAM8Az0DMwMUAz0DOAM5Az4DEQM4Az4DOgMRAz4DEgMRAzoDugIVA+YCPwPpAhcDPwMXA0ADGANBAxYDGAMZA0ED6QI/A+oCGgMZA+wCQgMdA+cC5gJCA+cCQwMbAxwDHQNDAx4DQwMcAx4DnwLxAkQD+AKfAkQD+AJEA0UD3wL3AkYD3wJGAx8D9wL2AkcD+AJIA0kD+AJJA/kC+gJKA/sC+wJKA/wCSwP8AkoDTAP8AksD/QL8AkwDTQP9AkwD/QJNA+EC4QJNAyADTgNPA1ADTgNQA1EDIANQAyEDIgNQA08DIQNQAyIDUgMiA08DJgMlA1IDUgMlAyIDIwMiAyUDJgNTAyQDJANTAygDVAMoA1MDKQMoA1QDKAMpA/4CKQNVA+QCVQNWA+QCVgPSAuQC0gJWAyoDVwMrAywDLQNXAywDKgMtAy4D/wIqAy4DVwMvAysDMwNYAzEDNQM2A+UCOgM2AzUDWQNaA1sDPQM8A1wDPQNcA10DXQNcA1sDXQNbA1oDXgM9A10DXgMzAz0DXwM+AzkDYAM+A18DOgM+A2ADYQM6A2ADYgM6A2EDNwNjAxUDFQNjA+YCZANaA1kDXQNaAxcDFwNaA2QDFwNkA0ADXgNdA2UDZQNdAxcDYANfAxkDGQNfA0EDZgNgAxkDYQNgA2YDZgNnA2EDYwNCA+YCZQMXAxYDQQNlAxYDGgNmAxkDGgNnA2YDQgNjA0MDGwNnAxoDQwNnAxsDQgNDAx0DRgP3AkcDaANpA2oDaANqA2sDaQNoA2wDaQNsA20DbAP5Am4D+QJJA28D+QJvA24DaANrA3AD+QJsA/oCcANrA3EDcgNKA2wD+gJsA0oDcANxA3MDaANwA3MDcgNzA3QDcwN1A3YDdgN0A3MDcgN0A0sDSgNyA0sDdgN3A3QDdAN3A3gDeAN3A3kDegN0A3gDSwN0A3oDeQN3A3sDTANLA3oDfAN5A3sDfAN4A3kDfAN9A3gDegN4A30DegN9A00DTAN6A00DfAN+A30DTQN9A34DUQN/A4ADgQN/A1EDgQNRA4IDfgOBA4IDTQN+A4IDgANOA1EDUAOCA1EDIAOCA1ADTQOCAyADgAODA04DTwNOA4MDhANSA08DUgOEA4UDUgOGAyYDhgNSA4UDJgOGA1MDhgOHA1MDUwOIA1QDVAOJAykDiAOJA1QDKQOJA1UDVQOKA1YDiQOKA1UDKgNWA4sDKgOLAy0DNAOMA40DOQM0A40DjAM0Ay8DjQOOAzkDNwM2A2IDMwNeA48DOQOOA18DNgM6A2IDjwNeA5ADjgORA18DZwNiA2EDNwNiA2MDYwNiA2cDZQOQA14DQQOSA2UDZQOSA5ADQQORA5IDkQNBA18DYwNnA0MDkwNrA5QDlANrA2oDlQOWA5cDSAP4AkUDbQNsA5YDbQOWA5UDbANuA5YDawOTA5gDawOYA5kDcgNsA2gDawOZA3EDmQOaA3EDaANzA3IDdQNxA5oDcQN1A3MDmwN2A3UDdwOcA3sDfwODA4ADnQODA54DnwODA50DTwOfA4QDgwOfA08DhgOFA6ADhgOgA4cDUwOHA4gDigOhA1YDVgOhA4sDVwMtA6IDLwNXA6MDjAMvA6MDjwOQA6QDkgORA6UDkAOSA6YDpQOmA5IDdgObA3cDmwOnA3cDpwOcA3cDqAOcA6cDnAOpA3sDqQN8A3sDngODA38DnQOqA58DqgOEA58DhAOqA4UDhQOrA6ADhwOgA6wDoAOrA6wDhwOsA4gDrQOJA4gDiQOtA64DiQOuA4oDrgOvA4oDigOvA6EDsANXA6IDMgMxA7EDWAOyAzEDkAOmA7MDpQO0A6YDpgO0A7MDlgO1A5cDbgNvA7YDbgO2A7cDmgO4A3UDmwN1A7kDuQN1A7gDnAOoA6kDfgN8A7oDfgO6A4EDfwO7A7wDgQO7A38DfwO8A54DngO9A50DnQO9A6oDvQO+A6oDhQOqA74DhQO+A78DvwOrA4UDqwPAA6wDiAOsA60DLQPBA6IDiwPBAy0DVwOwA6MDpQPCA8MDpQORA8IDkAOzA6QDtAOlA8MDxAOZA5gDxAOYA8UDpwObA7kDpwPGA6gDqQO6A3wDvAPHA54DngPHA70DrAPAA60DoQPIA4sDyAPBA4sDMQPJA7EDMQOyA8oDMQPKA8kDjwNYAzMDjgPCA5EDpAOzA8sDywOzA8wDtAPDA7MDswPDA8wDzQPEA8UDzgO3A7YDbgPPA7UDbgO1A5YDtwPQA88DtwPPA24DqAPGA9EDqAPRA6kD0QPSA6kD0gO6A6kDgQPTA7sDvAPUA8cD1QPUA7wDuwPVA7wD1APWA8cDxwPWA70DvQPWA74D1gPXA74DvwPYA6sDqwPYA8AD2QOuA60D2gOvA64DogPBA9sD2wOwA6IDWAPcA7IDjAPdA40DjwOkA94DwwPCA98DywPMA+AD3wPgA8MDwwPgA8wD4QPEA80DmQPEA+IDmQPiA5oD4gPjA5oDmgPjA7gDuAPkA7kDuQPkA6cD5QO6A9IDugPTA4EDuwPTA+YD5gPVA7sD5wO+A9cDvgPnA78DyAPoA8EDyAOhA+gD2wPpA7AD2wPBA+gDsAPpA6MDygOyA+oDygPqA+sD3ANYA48DjwPeA9wDjQPdA44D3QPsA44D3gOkA+0DjgPsA8IDpAPLA+0D7QPLA+4D7gPLA+AD0AO3A+8DpwPkA/ADpwPwA8YD0QPxA9ID0gPxA+UD5wPYA78D2APyA8ADwAPyA9kDrQPAA9kD2gOuA9kDrwPzA6ED8wP0A6EDoQP1A+gDoQP0A/UD2wPoA/YD9gPoA/UD9gP1A/cD6QP4A6MD2wP2A+kD6wPqA/kD9gP6A+kDjAP7A90D+wOMA6MD4APfA+4DtwP8A+8DtwPOA/wD4wP9A7gD/QPkA7gD5AP+A/AD0QP/A/ED0QPGA/8DAAS6A+UDugMABNMD0wMABOYD1APVAwEEAgTWAwEE1gPUAwEE5wMDBNgD2AMDBPID2gPZAwQE2gMFBK8DBQTzA68D9AMGBPUD9QMGBPcDBgQHBPcD+QPqAwgE+AP7A6MD6QP6A/gD9gP3A/oDsgMJBOoD+gP3AwoE9wMHBAoE3QP7AwsE3APeAwwE7AMNBMID3wMOBO4DwgMNBN8D3wMNBA4EDwTEA+EDxAMPBBAExAMQBBEExAMRBBIEEgTiA8QD4gMSBOMDEgQTBOMDEwT9A+MD/QP+A+QDxgPwA/8D1gMCBNcDAgTnA9cDAgQDBOcDFATZA/ID2QMUBAQEFAQVBAQEFQQWBAQEBQTaAwQEBQQEBBYE9AMXBBgE9AMYBAYEGAQZBAYEBgQZBAcEGgQHBBkE6gMbBAgE6gMJBBwE6gMcBBsEHQQLBPsD+AMdBPsD+AP6Ax0EsgMeBAkE+gMKBB0EBwQfBAoEHgSyA9wDDAQeBNwD7QPuAyAEIQQiBCMEEgQRBCMEEgQjBCIEJAQSBCIEJAQTBBIEEwQkBCUE/QMTBP4D/gMTBCUE8AP+AyYE/wPwAyYEJwTxA/8DJwT/AyYE5QMnBCgE8QMnBOUD5QMoBAAEAAQpBOYDAAQoBCkE1QMqBAEE5gMqBNUDKQQqBOYDAQQqBCsEAQQrBAIEKwQsBAIEAwQCBCwEAwQUBPIDAwQtBBQELQQVBBQELgQFBBYELgQvBAUEMAQFBC8E8wMFBDAE8wMXBPQDMAQXBPMDGAQxBBkEGQQxBBoEHQQyBAsEHQQzBDIECgQzBB0EBwQaBB8ECgQ0BDMEHwQ0BAoE3gM1BAwE3gPtAzUE7gM2BCAE7gMOBDYENwQiBCEEOAQiBDcEOAQ3BDkEJAQiBCUEOAQlBCIE/gMlBCYEOgQmBCUEOgQ7BCYEJgQ7BCcEKAQnBDsEPAQ9BDsEPQQoBDsEKAQ+BCkEPgQoBD0ELAQrBCoEKQQ/BCoEPwQsBCoEPwQpBD4EPwRABCwELARABAMEAwRABC0ELQRBBBUELQRABEEEFQRBBBYEQQQuBBYEFwRCBBgEQgQxBBgEQgRDBDEEQwQaBDEECQREBEUECQRFBBwERQREBEYEMgRHBAsEMgRIBEcEQwRJBBoECQQeBEQEMwRIBDIEMwRKBEgEGgRJBB8ENARLBDMEMwRLBEoENAQfBEsESwQfBEkETATdAwsE3QNNBOwDNQTtAyAETQROBOwD7ANOBA0EIAQ2BE8EDgQNBFAEDQROBFAEUQQ2BA4EUQQOBFAEUgQ4BDkEOAQ6BCUEOgRTBDsEOwRTBDwEPARUBD0EVAQ+BD0EPgRVBD8EVQRWBD8EPwRWBEAEVwRBBFYEVgRBBEAEQQRXBFgEWARZBC4EWAQuBEEELgRZBC8ELwRZBDAEQgQXBFoEQwRCBFoEQwRaBFsEWwRJBEMEXARdBEYEXARGBEQECwRHBEwESAReBEcEXgRIBEoESQRfBEsEYAQeBAwE3QNhBE0ENgRRBGIETwQ2BGIEUARjBFEETgRjBFAEYwRiBFEEZARlBDgEZAQ4BFIEOARlBDoEZQRmBDoEOgRmBFMEUwRnBDwEPARnBFQEPgRUBGgEVQQ+BGgEWQRpBDAEWgQwBGkEWgQXBDAEXQRcBGoEWwRfBEkERwRrBEwEawRHBF4EbARgBAwE3QNMBGEEDAQ1BGwEIARPBG0EYwROBG4EYwRuBGIEbwRlBGQEcARxBGUEcARlBG8EZQRxBGYEZgRyBFMEcgRnBFMEZwRzBFQEaARUBHMEaAR0BFUEVQR0BFYEdAR1BFYEVwRWBHUEWAR2BFkEWQR2BGkEdwRaBGkEagRcBHgEWgR3BFsEdwRfBFsEeQRrBF4EeQReBEoEeQRKBHoEegRKBEsEXwR6BEsERARgBFwEHgRgBEQENQQgBG0ETQR7BE4ETwR8BG0ETwR9BHwEbgROBHsETwRiBH0EbgR9BGIEfgR/BIAEgAR/BHEEgARxBHAEfwSBBHEEcQSBBGYEZgSBBHIEgQSCBHIEZwRyBIMEgwRyBIIEcwRnBIMEaARzBIQEaASEBHQEdASEBHUEhQRXBHUEWARXBIUEdgRYBIUEeQSGBIcEegSGBHkEiASGBHoEdwSIBF8EXASJBHgEYASKBIkEYASJBFwEhwSLBGsEeQSHBGsEXwSIBHoEjARMBGsEYQRMBIwEjQSOBH8EjQR/BH4EfwSOBI8EfwSPBJAEfwSQBIEEkQSBBJAEggSBBJEEkgSTBJQEcwSTBIQEkwSSBIQElQSSBJQElgSEBJIEhASWBHUEdQSXBIUElgSXBHUElwSYBIUEmASZBIUEhQSZBHYEmQSaBHYEmgRpBHYEmwRpBJoEdwSbBJwEaQSbBHcEnQSGBJ4EiAScBIYEhgScBJ4EdwScBIgEnQSLBIcEhgSdBIcEnwRrBIsETQSgBHsEewSgBG4EoQR9BG4EoQRuBKAEogSOBI0EowSPBI4EpASjBKUEjwSjBKQEjwSkBJAEpASmBJAEkASnBJEEkQSoBIIEqQSCBKgEggSpBIMEgwSpBHMEqQSqBJMEqQSTBHMElASTBKoEqwSUBKoErASUBKsElQSUBKwErQSVBKwElQStBJIEkgStBJYElgStBK4ErgSXBJYErgSvBJcElwSvBJgEsASYBK8EmASwBJkEawSfBIwENQRtBLEEbQSyBLEEfASyBG0EoQSyBHwEfQShBHwEswSOBKIEswSiBLQEowSOBLUEowS1BKUEpQS2BKQEpgSkBLYEkASmBKcEpwS3BJEEqAS4BLkEqAS5BKkEuQSqBKkEugSsBKsErAS7BK0EuwS8BK0ErQS8BK4ErwS9BLAEmQS+BJoEmgS+BJsEYARsBL8EwASzBLQEtQSOBLMEtgTBBKYEkQS3BKgEqwTCBLoEwgSrBKoEvATDBK4ErgTDBK8EwwTEBK8ErwTEBL0EsATFBMYEmQSwBMYEmQTGBL4EmwSeBJwEnQTHBIsExwSdBJ4EmwTHBJ4EigRgBMgEyQRgBL8EYQSMBMoEbAQ1BMsENQSxBMsEsgTMBLEEsgTNBMwEzQShBKAEsgShBM0EtQSzBM4EpwSmBM8EzwS3BKcEtwTQBKgEqATQBLgEuwTRBLwE0QTDBLwEsAS9BMUEiwTHBJ8EjASfBMoEbATLBL8EYQTSBE0ETQTSBKAE0gTTBKAE0wTNBKAE1ASzBMAE1QTWBLME1QSzBNQEswTWBM4EzgTXBLUEtQTYBKUEpgTBBM8E2QS3BM8EtwTZBNAE2gS5BLgEuQTaBKoE2gTbBKoErAS6BLsEugTcBLsE3ATRBLsE3QTGBMUEvgTeBJsE3gTHBJsEyQTfBMgEyQTIBGAEvwTLBOAEYQTKBNIEywSxBOAE4ASxBOEEzAThBLEEzQTTBOIE0wTjBOIEzATNBOQE5ATNBOIEpQTYBLYE5QTQBNkE5gTQBOUE5gS4BNAEuATmBNoEwwTnBMQExATnBL0EvQTnBOgEvQToBMUExgTpBL4EygSfBOoEygTrBNIE0gTrBNME6wTjBNME7AThBMwE5ATsBMwE5ATiBO0E5ATtBOwEtQTXBNgE7gS2BNgEwQS2BO4EwQTuBM8EqgTbBO8EugTCBPAE7wTCBKoE8ATcBLoE3ATxBNEE8QTDBNEE8QTyBMME8gTnBMME6ATdBMUEvgTpBN4ExwTzBPQEnwTHBPQE9QT2BPcEyQT2BPUEyQT1BN8E9ATqBJ8EygTqBPgEygT4BOsE+QT6BOEE+wTjBPwE4QTsBPkE7QT5BOwE+QTtBPsE+wTtBOIE+wTiBOME/QTWBNUE7gT+BM8E2QTPBP4E2QT/BOUEAAXaBOYEAAUBBdoE2gQBBdsEwgTvBPAEAgXxBNwE6AQDBd0EBAXHBN4EyQS/BAUFvwTgBAUFBQXgBAYF4AThBAYF6wQHBeME4QT6BAYF4wQHBfwE+QQIBfoE+QT7BAgFCAX7BPwEzgTWBP0EzgT9BAkF1wQKBdgECgULBdgE2AQLBe4ECwX+BO4E/gT/BNkE5QT/BAwF5QQMBeYE5gQMBQAFAAUMBQ0FAAUNBQEF2wQBBQ4FDgXvBNsE8AQCBdwE8QQCBQ8F8QQPBfIEDwUQBfIE8gQQBecE5wQQBegE3QQRBcYEEQUSBekExgQRBekE6QQSBd4EBAXeBBIFxwQEBfME9gQTBRQF9gQUBfcEyQQFBfYEBgX6BBUFBwUWBfwE+gQIBRUFFwUYBRkFzgQJBRgFzgQYBRcF1wTOBBoFFwUaBc4EGgUKBdcEGwUaBRcFGgUcBQoFGwUcBRoFCgUcBQsFGwUdBRwFCwUcBf4EHQX+BBwFHgUdBRsF/gQdBf8EHQUNBf8EDQUMBf8EHwUNBR0FAQUNBR8FAQUfBSAFAQUhBQ4FIQUBBSAF8ATvBCIFDgUiBe8EIgUCBfAEIgUOBSMFJAUCBSIFAgUkBQ8FDwUlBRAFEAUDBegEEAUlBQMFJQUmBQMF3QQDBSYF3QQmBREFJwURBSYFEQUnBRIFJwUoBRIFKQUoBScFBAUSBSoFKgUSBSgFKwUsBfQEKwX0BPMEKgUrBQQFBAUrBfMEFAUTBS0F9AQsBS4F9AQuBeoE9gQFBRMFBgUVBS8FMAUVBQgFMQUwBQgFMQUIBfwEMQX8BBYFMgUXBRkFGwUXBTMFMwUeBRsFHgUfBR0FNAUgBR8FNAUfBR4FNAUhBSAFDgUhBSMFIgUjBSQFJAUjBTUFNgUkBTUFDwUkBSUFJQUkBTYFNwUlBTYFJgUlBTcFJgU3BTgFJgU4BScFKAUpBTkFKAU5BToFKAU6BSoFOwUsBTwFLAUrBTwFKwU9BTwFKgU9BSsFPQUqBT4FPgUqBToFOwUuBSwFPwVABUEFEwU/BUEFEwVBBS0FBQUGBUIFQgUGBS8FQwUvBRUFMAVDBRUFRAVFBRcFRAUXBTIFFwVFBTMFHgUzBUYFRwUeBUYFRwVIBR4FSAU0BR4FNAVJBSEFIwUhBUoFIwVKBTUFNgVLBTcFOAUpBScFOQVMBToFOgVMBU0FTgU7BTwFOgVNBU8FOgVPBT4FPQVQBTwFOwVRBS4FUAVOBTwFPgVQBT0FEwVSBT8FBQVSBRMF+ARTBesEMQUWBTAFFgVUBTAFMAVUBUMFMwVFBVUFVQVGBTMFIQVJBUoFNwVLBTgFTQVMBVYFQAU/BVcFOwVYBVEFTgVYBTsFWQVaBVcFWQVXBT8FPwVSBVkFUAU+BVsFPgVPBVsFXAVSBQUF6gRTBfgEBQVCBVwFBwVdBRYFXgUvBUMFFgVdBV8FQwVfBV4FQwVUBV8FFgVfBVQFYAVVBWEFYQVVBUUFYQVFBUQFRwViBUgFSAViBWMFSAVjBTQFYwVkBTQFNAVkBUkFZQU1BUoFNQVlBTYFZQVmBTYFSwU2BWYFZwU4BUsFOAVnBSkFZwVoBSkFKQVoBTkFOQVoBUwFVgVpBU0FagVNBWkFagVPBU0FTgVrBVgFWQVsBVoF6gQuBVMFUAVrBU4FUAVbBWsFUwVtBesEQgUvBW4FLwVeBW4FbgVeBW8FXgVfBW8FcAVVBWAFcAVgBXEFVQVwBXIFVQVyBUYFRwVGBXMFRwVzBWIFYwViBXQFSQVkBXUFSgVJBXUFSgV1BWUFZgV2BUsFSwV2BWcFaAV3BUwFVgVMBXcFeAVpBVYFeAVWBXcFeQVpBXgFeQVqBWkFWAV6BXsFeQV8BWoFfAVPBWoFUQV7BS4FewVRBVgFawV9BVgFWAV9BXoFfAV+BU8FWQV/BYAFWQWABWwFWQWBBX8FUgWBBVkFUwUuBXsFTwV+BVsFWwV+BWsFawV+BX0F6wRtBQcFXwWCBW8FXQWDBV8FXwWDBYIFhAVwBXEFcAWFBXIFhgVzBYUFcgWFBXMFcgVzBUYFhwVzBYYFiAVzBYcFYgVzBYgFiQViBYgFdAViBYkFigV0BYkFiwVjBXQFZAVjBYsFjAVkBYsFdQVkBYwFjQVlBXUFdgVmBY4FdgWPBZAFdgWQBWcFkQVoBZAFkAVoBWcFkgVoBZEFdwVoBZIFdwWSBZMFdwWTBXgFeAWTBZQFeAWUBXkFeQWUBXwFfwWVBYAFegV9BZYFlwVTBXsFbQVdBQcFmAVwBYQFmQWaBXAFmQVwBZgFhQWaBZsFhQVwBZoFmwWcBYYFhQWbBYYFnQWGBZwFhgWdBYcFiAWeBYkFngWfBYkFiQWfBYoFoAV0BYoFiwV0BaAFjAWhBXUFdQWhBY0FoQWiBY0FjQWiBWUFogWjBWUFZQWjBWYFjgVmBaMFdgWOBaQFdgWkBY8FjwWRBZAFlAWTBaUFlAWlBXwFpQWmBXwFlQV/BacFegWoBXsFqQWoBXoFqQV6BZYFfAWmBX4FpgWqBX4FfwWBBasFfwWrBacFlgV+BaoFewWsBZcFfgWWBX0FUgVcBYEFXAVCBa0FUwWXBW0FQgVuBa0FbwWuBW4FrwWuBYIFggWuBW8FggWDBbAFrwWCBbAFXQWxBYMFsgWcBZsFswWHBZ0FswWdBbQFtQWHBbMFtQWIBYcFiAW1BZ4FtQW2BZ4FngW2BZ8FnwW3BYoFigW3BbgFigW4BaAFoQW5BaIFowWiBboFugWOBaMFjgW6BbsFjgW7BaQFuwW8BaQFjwWkBb0FjwW9Bb4FkQWPBb4FkQW+BZIFvwWpBcAFvwWoBakFwAWpBZYFlgWqBcEFwAWWBcEFrAV7BagFrQVuBa4FbQWxBV0FwgWuBa8FgwWxBbAFsAWxBcMFwwWvBbAFxAXFBZoFxAWaBZkFxQWbBZoFnQWcBbQFtgW3BZ8FiwXGBYwFoQXHBbkFxwWhBYwFuwW6BcgFuwXIBbwFyQWkBbwFpAXJBb0FkgXKBZMFpQWTBcoFywXABcEFygXBBaoFpQWqBaYFygWqBaUFywW/BcAFbQXMBbEFrQWuBc0FzQWuBcIFzQXCBc4FzAXPBbEFwwXPBc4FwwWxBc8FzgXCBcMFwgWvBcMF0AXFBcQFsgWbBcUFnAXRBbQFtAXSBbMFtQWzBdIFtgW1BdMFtgXUBbcF1AXVBbcFtwXVBbgFxgXHBYwFuQXWBaIF1wW9BckFvQXXBb4FvgXYBZIF2AXZBZIFkgXZBcoFywXBBdoFwQXKBdkFqAW/BawFqwWBBVwFqwVcBdsF3AXdBdsF3AXbBVwF3gXfBVwFXAWtBd4FsgXRBZwF0QXSBbQF0wW1BdIF1AW2BdMF1QXgBbgFoAW4BeAFiwWgBeEFuQXiBdYF4gW5BccF1gW6BaIFwQXZBdoFvwXjBawF4wW/BcsFbQWXBeQFbQXkBcwFrQXNBeUFzwXmBc4F5gXPBcwFxQXQBecFxQXnBegFsgXpBdEF6gXTBdIF6wXTBeoF6wXUBdMF4QWgBeAFiwXhBcYFugXsBcgFyAXtBbwF7QXIBe4FyQW8Be8FyQXvBdcFvgXXBfAF2gXxBcsF3QXcBfIF8wWXBawF3wXcBVwFlwXzBeQF3gWtBfQFrQXlBfQF5AXmBcwFzQX1BeUFzgX1Bc0FzgXmBfUF6AWyBcUF0QXpBdIF6QXqBdIF6wX2BdQF9gX3BdQF1QXUBfcF1gXsBboF7AXuBcgFvAXtBe8F+AW+BfAFvgX4BdgF2gX5BfEF2QX5BdoF+QXZBdgFywXxBeMF8gXcBfoFrAXjBfsF8wWsBfsF3wX8BdwF/QX+Bf8FAAbmBeQF9QUBBuUFAAb1BeYFAgYDBgQG/QUCBgQGBQYCBv0F/wUFBv0FBgboBecF6AXpBbIF1QX3BeAF9wUHBuAF4QXgBQcGBwYIBuEF4QUIBsYFCAYJBsYFCQbHBcYF1gXiBQoG4gXHBQkG1gUKBgsG1gULBuwF7AULBgwGDQbXBe8FDQbwBdcF2AX4BQ4G2AUOBg8GDwb5BdgF4wXxBRAG/AURBvoF/AX6BdwF8wX7BRIGEwb8Bd8FFAbzBRIGFQYWBhcGFQYXBhgGFgYZBhcGGgbfBd4FGgYZBt8FGQYTBt8F5AXzBRsGGwbzBRQGHAb+BR0GHgb/Bf4FHwb/BR4GIAYhBiIGFwYgBiIGFwYiBhgGGQYaBhcG3gX0BRoGIwYdBgQG/QUEBh0G/gX9BR0GJAYfBiUGIAYmBicGIAYnBiEGFwYmBiAGGgblBRcGGgb0BeUF5AUbBgAGAwYABhsGIwYDBhsGBAYDBiMGHwYkBv8FFwYBBiYG5QUBBhcGJwYmBigGKQYqBigGKQYoBiYGAQYpBiYG9QUABisGAwYrBgAGKwYDBgIGJAYFBv8FKQYsBioGLQYuBiwGLQYsBikGAQYtBikG9QUtBgEGLwYtBvUFKwYvBvUFAgYvBisGMAYvBgIGBQYxBgIGMgYxBiQGMQYFBiQGMwYwBgIGMQYzBgIGNAY1BugFNAboBTYGNgboBQYGNwboBTUG6AU3BukFNwbqBekFOAbqBTcG6gU4BusF6wU4BvYF9gU4BjkG9wX2BToGOgb2BTkG9wU6BgcGCAYHBjoGCAY6BjkGOQY7BggGOwYJBggG4gUJBgoGOwY8BgkGPAYKBgkGCgY9BgsGPgY9BgoGPAY+BgoGCwY9BgwGPgY/Bj0GPwYMBj0GPgZABj8G7AUMBu4FPwbuBQwG7QXuBT8GQAZBBj8GQQZABkIG7QVDBu8FPwZDBu0FQQZDBj8GQwYNBu8FQQYNBkMGQQZEBg0GDQZEBvAF+AXwBUQGQgYOBkQGDgb4BUQG8QX5BUUGRgZFBg8GDwZFBvkFRgYPBkcGRwYPBg4GEAbxBUUGRQZGBkgG4wUQBkkG4wVJBvsFSAYcBkoGRgZLBkgGSwYcBkgGEQb8BUwGTQZOBkwGTQZMBvwFSwYeBhwGEwZNBvwFTwZQBh0GHAYdBlAGHgb+BRwGUQZSBlMGIwYbBhQGFAZPBiMGIwZPBh0GVAYkBiUGLwYwBlUGJAZUBjIGVgZXBlgGLQZXBlYGLQZWBi4GWQZXBi0GLwZZBi0GVQZZBi8GMQYyBjMGWgZbBlwGXQZeBl8GXgZbBloGXgZaBl8GXAZbBjUGXAY1BjQGWwZgBjUGYAZbBl4GNQZhBjcGYAZhBjUGYQY4BjcGYQZiBjgGYAZiBmEGOQY4BmIGYwY5BmIGOwY5BmMGPAY7BmQGZQY8BmQGPAZmBj4GZgY8BmUGPgZmBkAGZwZmBmUGZgZCBkAGQgZmBmcGQQZCBkQGQgZoBg4GaAZCBmkGRwYOBmgGEAZFBmoGSAZqBkUGawZHBmgGagZsBhAGbQZuBm8GbgZwBm8GcQZyBm4GcQZuBm0GbAZJBhAGbAZqBkoGSAZKBmoG+wVJBnMGRgZHBksGbgZ0BnAGbAZKBnUGSwZHBmsGbgZ2BncGbgZ3BnQGdgZRBngGdgZ4BncGcgZ2Bm4GTgZNBnIGTgZyBnEGeQb7BXMGUQZTBngG+wV5BhIGegZ5BnMGSgZQBnUGHAZQBkoGHgZLBmsGcgYWBnYGTQYTBhYGcgZNBhYGeQZPBhIGTwYUBhIGegZPBnkGUAZPBnoGHgYlBh8GHgZ7BiUGdgZ8BlIGdgZSBlEGFgYVBnwGFgZ8BnYGEwYZBhYGJQZ9BlQGVwZ+BlgGVwZ/BoAGVwaABn4GVwaBBn8GWQaBBlcGWQaCBoEGVQaCBlkGVQaDBoIGMAaDBlUGMwaEBjAGMAaEBoMGhQYzBjIGhQYyBlQGhgaHBl4GhgZeBl0GhwaIBl4GYAZeBogGYAaIBokGYAaJBmIGiQZjBmIGYwaKBjsGOwaKBmQGZAaLBmUGZwZlBowGjQZnBowGZwZpBkIGaQaOBmgGjgaPBmgGaAaPBmsGjwZ7BmsGcwZJBmwGbAZ1BnMGcwZ1BnoGUAZ6BnUGawZ7Bh4GkAZUBn0GfwaRBoAGkgaTBpEGkgaRBn8GkgZ/BpQGgQaUBn8GgQaVBpQGggaWBoEGgQaWBpUGggaXBpYGgwaXBoIGgwaYBpcGmQaaBpgGmQaYBoMGgwaEBpkGMwabBoQGkAaFBlQGhwaGBpwGnQaeBp8GngadBqAGngagBqEGogahBqAGngajBqQGpQahBqYGpQaeBqEGpQajBp4GpQanBqMGpwaoBqMGigapBmQGqgapBooGZAapBosGZQaLBowGqwasBq0GrAauBq0GrQavBqsGrwawBqsGrQaxBq8GjQZpBmcGrwayBrAGewaPBrMGtAYlBnsGJQa0Bn0GlgaXBrUGtQaXBpgGhAabBrYGkga3BrgGkga4BpMGlQa5BpQGugaVBpYGmAaaBrsGMwa8BpsGhQa8BjMGtwaSBr0GkgaUBr0GuQa9BpQGvga5BpUGuga+BpUGuwa6BpYGmgaZBr8GvwaZBoQGwAaHBpwGwQakBsIGwQbCBsMGnwaeBqQGnwakBsEGxAahBqIGxQamBqEGxQahBsQGxgbHBocGxgaHBsAGhwbHBogGxwbIBogGpganBqUGpwamBskGygbLBqQGqAbKBqQGowaoBqQGiAbIBokGzAanBskGpwbNBqgGzQbOBqgGzQanBswGyAbPBokGiQbPBmMGzwaKBmMGqQbQBosG0QbSBqwG0gauBqwGrgbSBtMGiwbQBowG1AarBtAGqwaMBtAGrAarBtQGjQaMBqsGrgbVBq0GqwawBo0G1QbWBq0GsQatBtYGsgavBtcG1wavBrEGjQbYBtkGjQbZBmkG2gbbBrIG1wbaBrIGaQbZBo4GuAa3BtwGmAa7BrUGtga/BoQGtgabBt0G3ga8BoUGuwaWBrUG3QabBt8G4AbhBtwG4AbcBrcG4Aa3Br0G4ga5Br4GvwbjBpoGuQbkBr0G5AbgBr0Guga7BuUGuwaaBuUGmgbjBuUG5ga6BuUG5QbnBuYGwwbCBugG6QbqBusG6QbrBuwG7QbsBusGwgbsBu0GwgbtBugG7gbvBqYG7gamBsUG6gbpBscG6gbHBsYG6QbwBscGywbsBsIGpAbLBsIGxwbwBsgGpgbvBskG8AbxBsgG8QbyBsgGqAbzBsoGqAbOBvMG9AbKBvMGyAbyBs8Gzgb1BvMG9Qb2BvMG9wb1Bs4G9gb1BtEG9wbSBvUG+AbSBvcG0gbRBvUG0wbSBvgGqQb5BtAG+Qb6BtAG0Ab6BtQGrAbUBvsG0QasBvsGrgbTBtUGsAb8Bo0GsAayBvwG2QbYBv0G/AbYBo0Gsgb+BvwG/wbaBtcG1gYAB7EG/QYBB9kGsQb/BtcG2QYBB44GAgePBgEHjwaOBgEHswaPBgIHswYDB3sGewYDB7QGBAe0BgMHBAcFB7QGtAYFB30GBQeQBn0GBgeFBpAGBwcIBwkHvwa2BgoHhQYGB94GtgbdBgoHvAbeBgsH4QbgBgcH4QYHBwkHvwYKB+MGmwa8BgsHmwYLB98GDAcHB+AGuQbiBuQGvga6Bg0HDgffBgsH5AYMB+AG4gYPB+QGDwcQB+QG5QbjBhEH5AYSBwwHEgfkBhAHDQe6BuYG5QYRB+cG5gbnBg0H6QYTB/AGFAfsBssG8QbwBhMHFQcUB8sGywb0BhUHywbKBvQGzAYWB80GzQb3Bs4GzQYXB/cGzQYWBxcHGAf3BhcHGQfPBvIG9AbzBvYGzwYZB4oGGQeqBooG+Ab3BhgH9gbRBhoHqgYbB6kGGgfRBhwH+QapBhsH0Qb7BhwH+gb7BtQGHQfWBtUGHgf9Bh8H/QbYBh8H/AYfB9gG2wb+BrIGAAcgB/8GAAf/BrEGAQf9Bh4HIQcBBx4H2gYiB9sGIAcjB/8G/wYjB9oGIwciB9oGAQchBwIHswYkBwMHAwckBwQHCgfdBiUHJgcHBycHJgcnBygHCAcHByYHJQcpBwoH3QbfBiUH3gYGBwsHJwcHBwwHKgcnBwwH4wYpBxEHKQfjBgoHJQffBisHEgcqBwwHvgYsB+IGvgYNBy0HKwffBg4HEAcPBy4H4gYuBw8HLgfiBiwHLQcNBy8HDQfnBi8HEgcQBzAHLgcxBxAHMQcwBxAHMQcuBzIHLAcyBy4HMwctBy8HNAcvB+cGEQc0B+cGLwc1BzMHNAc1By8H7wbuBjYHNwc4B+8GNwfvBjYH6QbsBhMHEwfsBhQH7wY5B8kGEwcUB/EG8QY6B/IGFAc6B/EGyQY5B8wGFQc6BxQHOQcWB8wGOwfyBjoH9gY8BxUHFQf0BvYG8gY7BxkHFwc9BxgHGQc7BzwH9gYaBzwHGQc8B6oGGgeqBjwHGgccB6oGqgY+BxsHHAc+B6oGPgc/BxsHPgccB0AH+AZBB9MGPwf5BhsH+wZABxwHQAf5Bj8H+QZAB/oG+wb6BkAH0wZCB0MHQwfVBtMGQwcdB9UGHQdEB9YGRQdGBx4HRwceBx8HRwdFBx4HRwcfB0gHSAcfB/wGHgdGByEHIQdGB0kH/gZKB/wG/gZLB0oH/gbbBksHIQdJB0wHIgdLB9sGIwcgB00HTgdLByIHTwciByMHTwdOByIHIQdMBwIHTAdQB1EHAgdMB7MGUgdRB1AHTAdRB7MGUwdRB1IHswZRByQHUQdTByQHJAdTB1QHBAdUB1UHBAckB1QHBQcEB1UHBQdVB1YHBQdWB1cHBQdXB5AGVwcGB5AGWAdZBwYHWQcLBwYHJwdaB1sHJwdbBygHWgdcB1sHJwcqB1oHKQddBxEHKQclBysHWQdeBwsHCwdeBw4HEgdfByoHLAe+Bi0HDgdgBysHDgdeB2AHXwcSBzAHLQdhBywHYQctBzMHKwdgB2IHYQczB2MHMwc1B2MHMAcxB2QHZQdkBzEHMgdlBzEHYwdlBzIHZgdlB2MHNQdmB2MHZwdmBzUHNAdnBzUHZgdoB2UHFgdpBxcHOgcVBzsHFQc8BzsHPQdBBxgHagdrB2wHGAdBB/gGbQdqB2wHagduB28HbQdwB2oHcAduB2oHPgdABz8HQQdCB9MGbwduB3EHcgdGB0UHRwdzB0UHcwdHB0gH/AZKB0gHRgdyB0kHcgd0B0kHSwd1B0oHSQd0B0wHdAd2B0wHSwdOB3UHdwcjB00HdQdOB3gHTwcjB3cHeQd4B04HTwd5B04HUAdMB3YHUgd6B1MHUwd6B3sHVAdTB3sHBgdXB3wHBgd8B1gHWAd9B1kHXQcpB2IHKQcrB2IHWQd9B34HfgdeB1kHfgd/B14HgAcqB18HgAdaByoHgQeCB18HXQeDBxEHXAdaB4QHgAeFB4QHgAeEB1oHLAdhBzIHEQeDBzQHXwcwB4EHYwcyB2EHNAeDB4YHNAeGB2cHZQeHB2QHaAeHB2UHZgeIB2gHZweIB2YHOAc5B+8GFgc5B4kHFgeJB2kHFwdpBz0HigdsB2sHiwdsB4oHjAdsB4sHbQdsB4wHQQc9B40HjgdrB2oHjwdBB44HagdvB44HjAeQB3AHbQeMB3AHcQeRB28HkgdwB5AHkweRB3EHcQduB5QHlAduB3AHkgeUB3AHRAeVB9YGRQeWB3IHcweWB0UHlQcAB9YGlweYB3IHSgeZB0gHmgcgBwAHcgeYB3QHdQeZB0oHIAeaB5sHnAeZB3UHdgd0B50HmwdNByAHTQebB3cHeAecB3UHdgeeB1AHTwefB3kHngegB1AHUgdQB6AHUgegB6EHUgehB3oHoQeiB3oHegeiB3sHVAejB1UHowekB1UHVQekB1YHVwelB3wHVwdWB6UHWAd8B6YHfQdYB6YHgwddB6cHXQeoB6cHYgeoB10HgAeCB6kHgAepB4UHqQeCB6oHXweCB4AHYgdgB6gHYAerB6gHqwdgB6wHrAdgB14HrAdeB38HrQeBBzAHMAdkB60HaAeuB4cHhweuB68HrgdoB7AHaAeIB7AHiAexB7AHsgevB64HsAeyB64HsweJBzkHtAc9B2kHiweKB7UHige2B7UHjQc9B7QHtgdrB40HigdrB7YHiwe1B7cHiwe3B4wHtwe4B4wHQQeNB44HjQdrB44HuAeQB4wHjwe5B0EHuQePB5EHjweOB5EHjgdvB5EHQQe5B0IHuge5B5EHuQe7B0IHkwe6B5EHuwe6B5MHvAeUB5IHQwdCB7sHkwdDB7sHcQe9B5MHlAe8B3EHcQe8B70HlQeaBwAHcwdIB5kHmAedB3QHmQecB74HeAe/B5wHeQe/B3gHdgedB54HwAefB08HeweiB8EHewfBB6MHVAd7B6MHfAfCB6YHpQfCB3wHwwd9B6YHwwd+B30HfgfDB8QHxAd/B34HxQfGB6oHxQeqB4IHxweCB4EHyAenB6gHfwfJB6wHyQfKB6wHqwfLB8gHqwfIB6gHzAeBB60HZAeHB60HZweGB80HiAdnB80HhwevB84HzQexB4gHrweyB84HzgeyB88HsQfQB7AHsgfQB88HsAfQB7IHOAfRBzkHjQe0B9IHjQfSB7YHkAe4B9MHuQfUB9UH1gfUB7kHkgeQB9MH1QfXB7kH1wfVB9YH1wfWB7oHugfWB7kH1wfYB7kHuQfYB7sH2AfXB7oH2Ae6B9kH2Qe6B7sH0we8B5IH2gdDB5MHkwe9B9oHlgfbB5cHcgeWB5cH3AeYB5cHmQfdB3MH3gebB5oHmQe+B90H3we+B5wHmwfgB3cHnAe/B98HdwfgB8AHdwfAB08Hnwe/B3kHnwfhB78HwAfhB58HngfiB6AHowfjB6QHVgfkB6UHpQfkB+UH5AdWB6QHpgfCB+YH5gfDB6YHyQd/B8QHgwenB+cHpwfIB+cHyAfoB+cHxgfFB+kHzAfHB4EHgwfqB4YHyAfLB+gHywesB8oHywerB6wHhwfOB60HrQfOB+sHzgfsB+sHzQftB7EH7QfuB7EHzgfPB+wH7AfPB+8HsQfuB9AHzwfQB+8H0Qc4BzcH0Qc3B/AHtgfxB7UHtAfyB9IHtgfSB/MH8Qe2B/MHtQfxB7cHtwf0B7gHtwfxB/QH9QfzB9IH0gfyB/UH9QfyB9QHuAf2B9MH9Af2B7gH9QfUB9YH1gf3B/UH1Af4B9UH2AfVB/gH1QfYB9YH2Af5B9YH+Qf3B9YH9gf6B9MH2QfaB9gH2gf5B9gHvQf5B9oHvQe8B/oH0wf6B7wH2Af4B/sHuwfYB/sH+wfZB7sH2Qf7B9oHQwfaB/sHQwf7Bx0Hcwf8B5YH/AdzB90H/Qf8B90HlQf+B5oH3Af/B5gHnQeYB/8H/QfdB74H/Qe+BwAIvgffBwAI3wcBCAAI4AebB94HnQfiB54HvwcBCN8H4AcCCMAHAgjhB8AH4QcDCL8HoAfiB6EHoQcECKIHBAgFCKIHogcFCMEH4wfkB6QHBgjmB8IH5QfCB6UH5QcGCMIHBwjmBwYI5gcHCMMHxAfDBwcIxAcHCAgIxAcICMkHCAgJCMkH5wfoBwoIggcLCMUHCwiCB8cHDAiDB+cHyQcJCMoHCQgNCMoHgwcMCOoHywcOCOgHDgjLB8oHDgjKBw0IDwjNB4YH7AcQCOsHEAjsBxEI7QcQCO4H7gcQCBEIEQjsB+8H7gcRCNAH0AcRCO8HiQcSCGkHaQcSCLQHEggTCLQH8QfzB/QH9AfzBxQItAcTCPIH9QcUCPMH8gcTCNQHEwgVCNQHFAgWCPQH9AcWCPYH9wcXCPUH1AcVCPgHFggXCPYHFwj3B/oH+gf3B/kH9gcXCPoH+gf5B70H+wcYCB0HHQcYCBkIHQcZCEQHRAcaCJUHlgf8B9sHGgj+B5UHlwfbB9wHmgf+BxsI3geaBxsIHAj9BwAIHAgACB0I/wceCJ0HAAgBCB0IAQgfCB0I4AfeByAInQceCOIH4AchCAIIAQi/ByIIAwgiCL8H4gcjCKEHIwgECKEHBgjlByQIBggkCAcIJAgICAcICAglCAkIJQgNCAkI5wcmCAwI5wcKCCYICwgnCCgICwgoCMUH6QfFBygICgjoBykI6AcqCCkI6AcOCCoIKggOCA0IKwjqBwwILAiGB+oHzAetBy0I6wctCK0HLAgPCIYH6wcuCC0I6wcQCC4IEAjtBy4ILgjtBy8IzQcPCO0H7QcPCC8IMAgxCDIIMwg0CDUIMggxCNEHMgjRB/AHNgg3CNEH0Qc3CDkHOQc3CLMH9QcXCBQIFAgXCBYIFQg4CPgH+Ac4CBgI+wf4BxgIGQgaCEQH/Ac5CNsH2wc6CNwH/Qc7CPwHOwj9BxwI3Ac8CP8HHQg9CBwIPgggCN4HGwg+CN4HHwg9CB0IIAg9CB8IIAgfCOAHHwgBCD8IHwhACOAHAQgiCD8IPwgiCEEI4AdACCEIHggjCOIHIghCCEEIIggDCEIIIQhDCAIIAwjhB0QIAghDCOEHAwhFCEIIRAhFCAMIRgjBBwUIowfBB0YIowdGCOMHRwgICEgISAgICCQIJQgICEcIKgglCEcICggpCEkIJQgqCA0ISghLCCcISggnCAsIxwdMCAsIKwgMCCYITAjHB00IzAdNCMcH6gcrCE4ILQhNCMwHTggsCOoHNQg0CE8IUAhRCFIIUwhUCFUIVAgxCDAIVAgwCFUITwg0CFQITwhUCFMIUQhQCDQIUQg0CDMINAhQCFYIVAhXCFgIVAg0CFcIVwg0CFYIMQg2CNEHWQhaCFcIiQezB1sIiQdbCBIIEghbCBMIXAgVCBMI/AddCDkIOwheCF0IOwhdCPwH2wc5CDoI3Ac6CDwIHAg9CF8IYAhhCD4IGwhgCD4IPQhiCF8IIAg+CGMIYgg9CGMIPQggCGMI/wc8CB4IPAhkCB4IPwhACB8IPwhBCGUIQAg/CGUIHghkCCMIQAhmCCEIQQhCCGcIZghDCCEIaAhnCEIIRQhoCEIIBQgECGkIaggFCGkIBQhqCEYI5QdrCEgIJAjlB0gIbAhtCG4ISQgpCG8IRwhvCCoIKghvCCkISghtCGwISghsCEsIJggKCEkIJghJCHAICwhMCEoIcAgrCCYITAhNCHEIcggPCCwIcggvCA8IVAhYCDEIMQhYCDYIVghZCFcIcwhZCFYIWgh0CFcIWghZCHUIdQhZCHMIdgizB3cIswc3CHcIdAhaCHgIeAhaCHUIeQh6CHsIdgh6CFsIswd2CFsIfAh5CH0IWwh6CH4Iegh5CHwIegh8CH8Ifgh6CH8IWwh+CBMIfQiACIEIgQh8CH0Ifwh8CIEIgQiCCH8Ifgh/CFwIEwh+CFwIfwiCCIMIXAh/CIMIggiECIMIXAg4CBUIOAhcCIUIGAiFCIYIGAg4CIUIGQgYCIYIhgiHCBkIGQiHCBoIiAg7CIkIOwiICF4Iigg5CF0Iiwj+BxoIjAg5CIoIiQg7CBwIHAhfCIkIYQiNCI4IjQhhCI8IjwhhCGAIYAgbCJAIGwj+B5AIkAj+B4sIOQiRCDoIYQiOCD4IYwiOCGIIjghjCD4IZQhmCEAIQQhnCGUIaQgjCGQIQwhmCJIIIwhpCAQI4QdDCJMIQwiSCJMI4QeTCEQI5QfkB5QISAhrCJUIlAhrCOUHlQhHCEgIlQiWCEcIlwiWCJgIlgiZCJgImQiaCJgIlgiXCEcImgibCJgIRwiXCG8IbwiXCJwImAicCJcInQicCJgImwidCJgInghtCEoInwhJCG8InAifCG8InQigCJwIoQigCJ0IcAhJCJ8ITAieCEoIoggsCE4IoghyCCwILwijCC4IowgvCHIIpAhQCFIIUAikCKUIUAilCKYIUAimCKcIWAioCDYIVghQCKcIqQhYCFcINwg2CKoIVginCHMIpwirCHMIqgh3CDcIVwh0CKkIqQh0CKwIrQh2CHcIqwh1CHMIrgh1CKsIrwiwCHsIeAisCHQIdQiuCHgIewiwCHkIdgh7CHoIeQiwCLEIeQixCH0IsQiACH0IgQiACLIIgQiyCIIIhAiCCLIIsgizCIQItAiECLMIgwiFCFwItAi1CIQIhAi1CIMIhQiDCLUIhQi1CLYIhQi3CIYIhgi3CIcIuAheCIgIXgiKCF0IuAiKCF4IiAi5CLgIiAiJCLkItwiQCIsIhwi3CIsIGgiHCIsIiQi6CLkIiQi7CLoIiQhfCLsIjgiNCLwIkAiPCGAIOQiMCJEIuwhfCL0IYgi9CF8IYgiOCL4IvwiOCLwIvgiOCL8IOgjACDwIOgiRCMAIwQhiCMIIwghiCL4IPAjACGQIZAjDCGkIZAjACMMIxAjFCGUIZghlCMUIZwjECGUIkghmCMUIkwiSCMYIRQjHCGgIRAjHCEUIaQjDCGoIagjDCMgIagjICEYIRgjICOMH4wfICMkI4wfJCOQHygiUCOQHywiVCGsIlAjLCGsIywiWCJUIywjKCJYIzAjNCJkImQjNCJoIbghtCM4IbgjOCM8InQibCKEIzgjQCM8IzghtCJ4I0QifCNIInwjTCNIInAjTCJ8I0wicCKAIcAifCNEIoQjUCKAI1QjWCNcI1gjYCNcI2QjVCNcI2gjXCNgI2wjcCN0I1wjeCNkI2gjeCNcI3wjaCNgI3wjYCOAI4QjiCNwI4wjeCOQI2gjkCN4I5QjkCNoI5QjaCN8I5gjnCOgI5gjoCOkI6QjoCOoI6wjsCO0I6wjtCKgIpwimCO4I6gjoCKoI6giqCO8IqgjoCK0IqAiqCDYIqAjtCO8IqAjvCKoIpwjuCPAI8QjoCOcIqAhYCPII8ghYCKkI8gipCPMI9AjoCPEIrQjoCPQI8wipCPUIpwjwCKsI8Aj2CKsIqgitCHcIqQisCPUI9QisCPcI9AjxCPgI9giuCKsIrwj4CPkI9Aj4CK8IrQj0CHYIsAivCPkIrwh7CPQIdgj0CHsI9wisCHgI+giwCPkIeAj7CPcIrgj7CHgIsAj6CLEI+gj8CLEIsQj8CIAI/Aj9CIAIgAj+CLIIgAj9CP4Iswj/CLQIAAm0CP8ItAgACbUIAQm2CLUItgi3CIUIAgm2CAEJtwi2CAIJAwkCCQEJjwgCCQMJkAgCCY8ItwgCCZAIuQgECbgIuQgFCQQJuQi6CAUJAwmNCI8IBgmNCAMJiggHCYwIuAgHCYoIugi7CAUJjQgGCbwIBAkHCbgICAmRCIwIwQi9CGIIwAiRCAkJkQgICQkJvggKCcIIwggLCcEIwgjFCAsJCgkMCcIIDAnFCMIICQnDCMAIDQkJCQgJDgkLCcQIxQjECAsJDAmSCMUIDAkPCZIICQkQCcMIDQkQCQkJxAhnCBEJkggPCRIJaAgRCWcIkggSCcYIkwjGCEQIEAnICMMIRAgTCccIxggTCUQIyAgQCckIyQjMCOQHygjkB8wIywiUCMoIzAjJCM0ImQiWCMoIzAiZCMoIoQibCBQJFQkWCdAIFQnQCM4IoQgUCRcJ1AihCBcJFgkVCRgJTAgZCZ4IoAgaCdMI1AgaCaAIFwkbCdQIKwhwCBwJKwgcCU4ILQgdCU0IHgkdCS0IcgiiCKMILggeCS0ILgijCB4JHwkgCSEJIgnVCCMJHwnWCCIJ1gjVCCIJIQnWCB8JJAklCSYJJAkmCScJJQkoCSYJKQklCSQJKgkjCdUIIQnYCNYIIQngCNgIKAklCSsJ2wjdCCsJ2wgrCSUJKQnbCCUJKgnVCNkILAnbCCkJ3AjbCC0JLAktCdsILgktCSwJLwktCS4JMAkvCS4J2QgvCTAJ4AgxCd8I3AgtCeEIMgnhCC0JLwkyCS0J2QgzCS8JMwkyCS8J2QjeCDMJ4gjhCDQJ4gg0CTUJNgk0CeEIMgk2CeEIMwk3CTIJ4wg3CTMJ3gjjCDMJ3wg4CeUI3wgxCTgJNAk5CToJNAk6CTUJOwk2CTIJNwk7CTIJ5Qg4CTwJPQnjCOQI5Ag+CT0J5Qg+CeQIPAk+CeUIPwnnCEAJPwlACUEJQAnnCOYI7AjrCEIJQwmmCKUIQwmlCEQJQwlECUUJRQlECUYJqAjyCOsIRwnwCO4I5wg/CfEIRwnyCPMIRwnzCPYI8AhHCfYI+wj1CPcIrgj2CPsI+Aj6CPkI+ghICfwISAn9CPwIsgj+CLMIAQm1CAAJSQkDCQEJBAkFCUoJBglLCbwIBQm7CEwJTAm7CL0IBAlKCQcJvAhLCb8ISglNCQcJTAm9CE4JjAgHCQgJTQkICQcJvQjBCE4JTgnBCE8JvwhQCb4ITQlRCQgJUAkKCb4ICwlSCcEICwlTCVIJUQlUCQgJUwkOCVEJDglUCVEJCwkOCVMJCglVCQwJDQkICVQJDgkRCVYJDAlVCQ8JDgnECBEJVwkNCVQJxwgRCWgIDQlXCRAJVwlYCckIEAlXCckIyQhYCc0IzQhYCVkJzQhZCZoIzgieCBkJFQnOCBkJWgnSCNMI0wgaCVoJWwnUCBsJXAkbCRcJFQldCRgJXglfCV0JXgldCRUJGQlMCGAJ1AhbCRoJYAlMCHEIYQlaCRoJGgliCWEJWwliCRoJHQlxCE0IHAmiCE4IWwljCWIJGwljCVsJHglkCWUJHgllCR0JZglkCR4JZgkeCaMIZAlnCWUJYgloCWEJIAloCWIJYwkgCWIJaQlqCWsJaQlsCWoJbQluCWwJbQlsCWkJbwlwCXEJaAlyCWEJcwl0CW4JcwluCW0Jbwl1CXAJIAkfCWgJdgkkCScJcwkkCXYJcwl2CXQJJAlzCXcJbwl4CXUJeAl5CXoJewl5CXgJcgkiCSMJaAkiCXIJHwkiCWgJIQkgCXwJeAl9CXUJfQl4CXoJdwkpCSQJegl+CX0JIQl8CX8JIQl/CeAIMAkqCdkILgksCYAJLgmACYEJLgmBCYIJMAkuCYIJMQmDCTgJhAk5CTQJNgmECTQJOwmECTYJ4wiFCTcJPAk4CYMJhAmGCTkJ4wiHCYUJPQmHCeMIOgk5CYgJiQmHCT0JPQk+CYoJPQmKCYkJOQmLCYgJjAmHCYkJpghDCY0JpgiNCY4JjgmNCY8JjgmPCZAJkQnrCPIIRwnuCJIJRwmSCZMJkQlHCZMJkQmTCZQJpgiVCZIJpgiSCe4IjgmWCZUJjgmVCaYIkQnyCEcJPwmXCfEI8QiXCfgI8wj1CPYI9Qj7CPYI+AiXCfoI+giXCUgJ/QiYCf4ImAmZCf4I/gj/CLMI/wj+CJkJAQkACUkJAwlJCQYJSQmaCQYJBgmaCUsJSwmbCZwJSwmcCb8ISgmdCU0JTglKCZ4JTgmdCUoJUAmcCZ8JUAm/CJwJnQlOCU8JoAlNCZ0JoQlQCZ8JTQmgCVEJUgmgCZ0JUglPCcEIUAmhCQoJUQmgCVMJUglTCaAJCgmiCVUJVAkOCVYJowlUCVYJVAmjCVcJDwmkCRIJpQkRCccIEgmmCcYIowmnCVcJVwmnCVgJpwlZCVgJFwkUCagJ0QipCXAIqgnRCNIIqgnSCFoJqAlcCRcJFQkZCV4JcAipCRwJGQmrCV4JqwkZCWAJrAlgCXEIqQmtCRwJcQiuCawJcQgdCa4JWglhCa8JXAmwCRsJGwmwCWMJoghmCaMIXglpCWsJXglrCV8JsQleCasJaQleCbEJZAlmCbIJswllCWcJsglxCWQJtAljCbAJZAlwCWcJcQlwCWQJbQlpCbEJYQlyCa8JtQltCbEJcAmzCWcJtglxCbIJbwlxCbYJcgm3Ca8JYwm0CSAJcwltCbUJbwm2CXgJcwm1CXcJswl1CbgJcAl1CbMJeAm2CXsJewm2CbkJugl5CXsJuwl5CboJeQm7CbwJIwm9CXIJtAl8CSAJegl5Cb4JvwnACXcJuAl1CcEJdwnCCSkJdwnACcIJfQnDCXUJwwl9CX4JxAkjCSoJxQnGCYEJxgmCCYEJxAkqCccJxwkqCTAJKQnCCSwJgAksCcIJxQmACcIJgQmACcUJxwkwCYIJ4AjICTEJyAmDCTEJhAnJCYYJOwnJCYQJOwnKCckJNwnKCTsJNwmFCcoJOQmGCcsJhwnMCYUJOQnLCc0JOQnNCc4JPAnPCT4JjAnMCYcJiwk5Cc4Jigk+CdAJ0Ak+Cc8JignRCYkJ0QmKCdAJjAmJCdIJ0QnSCYkJQgnrCJEJQgmRCdMJ0wmRCdQJ1Qk/CUEJ1AmRCZQJlgmOCdYJjgmQCdcJjgnXCdgJjgnYCdYJ2QmQCY8J2gnbCT8J2gk/CdUJPwnbCZcJ2wncCZcJlwncCUgJ3AndCUgJSAndCf0ImAn9CN0JmQneCf8I/wjeCd8J/wjfCQAJSQngCZoJBQmeCUoJBQlMCZ4JmgngCUsJSwngCZsJTAlOCZ4JnwmcCeEJnQlPCeIJnwnhCaEJUgniCU8JoQnjCeQJCgmhCeQJ5AmiCQoJVQmkCQ8JVgnlCaMJ5QmnCaMJEQnmCVYJEQmlCeYJxgjnCRMJxgimCecJmghZCegJmgjoCZsI6AkUCZsIqQnRCKoJYAmsCekJYAnpCasJ6QnqCasJoggcCesJ6wkcCa0JqQnsCa0J7AmpCe0JogjrCe4J7AnvCa0JqglaCfAJHQnxCa4JWgmvCfAJZQnyCfEJZQnxCR0JZgnuCfMJogjuCWYJ7An0Ce8JqwnqCbEJZgnzCbIJ7An1CfQJ9QnsCe0JswnyCWUJsAn2CbQJ8wn3CbIJ+AnvCfQJ8AmvCbcJ+Qm1CbEJ9Am7CfgJswm4CfIJ9wn6CbYJsgn3CbYJ9Qm8CfQJvAm7CfQJvAn1CfsJ/AnyCbgJtgn6CbkJuQn9CboJuwm6Cf0JtwlyCf4J/Am4Cf8Jugl7CbkJvQm+Cf4JvQn+CXIJtAn2CQAKAAp8CbQJ/wnACb8JuAnBCf8Jegm+CQEKAgoBCr4JvQkjCQIKvgm9CQIKwQnACf8JwQl1CcMJfgl6CQEKIwnECQIKwQkDCsAJAwrCCcAJwwkDCsEJAwrFCcIJxgnFCQMKwwnGCQMKfgnGCcMJggnGCX4JAQqCCX4JxwmCCQEKAgrHCQEKxAnHCQIK4Ah/CcgJyQkECoYJyQkFCgQKygkFCskJygkGCgUKygmFCQYKgwnPCTwJzQnLCQcKzQkHCggKCQoKCswJCQrMCYwJCwoJCowJCAoHCgwKDQoLCowJjAnSCQ0K0QnQCQ4K0gkPCg0K0QkPCtIJDgoPCtEJkAnZCdcJ2wnaCRAK2wkQChEK2wkRCtwJEgoTChQK3AkTCt0JFAoTCtwJ3QkTCpgJmAkVCpkJAAnfCRYKAAkWCkkJSQkXCuAJmwnhCZwJ4QnjCaEJUgmdCeIJVQkYCqQJGQqkCRgK5QlWCeYJpAkZChIJ5QkaCqcJpgkSCRkKxwgbCqUJEwkbCscIWQkcCugJXAmoCR0KXAkdCh4K6QkfCuoJrAkfCukJIAofCqwJqgntCakJrAmuCSAKrQkhCusJ6wkhCiIKrgkjCiAK7gnrCSIKqgkkCu0JqgnwCSQKsAlcCSUK8QkjCq4JJgruCSIK7wkhCq0J8QnyCSMK8gknCiMKJgooCu4JKArzCe4JKAomCikK+AkpCiEKIQrvCfgJ6gn5CbEJ6gkfCvkJsAklCvYJKAr3CfMJ7Qn7CfUJJAr7Ce0JJwryCfwJ8Am3CSQK+QkqCrUJ+gn3CSgKKQr9CSgK/Qn6CSgK+Am7Cf0JKQr4Cf0JJAorCvsJKwosCvsJJAq3CSsKJQotCvYJLgovCicK/AkuCicK+wksCrwJ/Qm5CfoJLAq+CbwJKwr+CSwK/gm+CSwKKwq3Cf4JLQoACvYJtQkqCncJvwl3CSoKvwkqCi4K/An/CS4KvAm+CXkJ/wm/CS4KAAowCnwJMQp/CXwJMQoyCn8JfwkyCsgJhgkECjMKNAoFCgYKzAkKCgYKzAkGCoUJNQrPCYMJMwrLCYYJNQo2Cs8JNgrQCc8JCwoNCjcK0Ak2Cg4KNgo4Cg4KDwo3Cg0KDgo4Cg8KDwo4CjcKOQoRChAKEQo5CjoKEQo6CjsKEQo7ChQKEQoUCtwJPAo7Cj0KFAo7CjwKPAo9Cj4KEgo+Cj8KPAo+ChIKPAoSChQKEwoSCkAKQAoVChMKEwoVCpgJmQkVCt4J3wlBChYKQgoWCkEKFwoWCkIKSQkWChcKQwrgCRcKQwpECuAJ4AlECpsJmwnjCeEJogkYClUJ5QlFChoKRQrlCeYJRgpFCuYJpQlGCuYJpglHCucJEwlIChsK5wlIChMJpwlJClkJWQlJChwKFAlKCqgJIAovCh8KIQomCiIKXAkeCiUKIAojCi8KIQopCiYKJwovCiMKHwovCvkJ+QkvCioKKgovCi4KgwlLCjUKMwoECkwKBAoFCkwKTAoFCk0KNAoGCk4KNQpPClAKMwpRCssJNApNCgUKTgoGClIKBgoKClIKBwpRClMKBwpTClQKUQoHCssJCgoJClUKNQpQCjYKDAoHClQKCQoLClUKVQoLClYKNgpQClcKVgoLCjcKOAo2ClcKOApWCjcKPQpYClkKWgo9ClkKWgpZClsKWAo9ClwKXAo9CjsKXAo7CjoKPQpaCl0KPQpdCj4KPgpdCl4KPwo+Cl4KEgo/CkAKQAo/Cl8KQApgChUKYQoVCmAKYQreCRUK3gliCt8JYgpjCt8J3wljCkEKQgpBCmQKQQpjCmQKZAoXCkIKFwpkCmUKFwplCkMKRApDCmYKZwrjCZsJZwqbCUQK4wlnCuQJaAppCqIJaQoYCqIJGQoYCmoKagprChkKpgkZCmsKpglrCkcKpwkaCmwKGgptCmwKRwpuCucJbwobCkgKbgpICucJbApJCqcJ6AlwChQJFAlwCkoKLQpxCgAKAApxCjAKMAoxCnwJMgpyCsgJgwnICXIKcgpLCoMJTwo1CksKcwo0Ck4KdApRCjMKdQpNCjQKcwpOClIKCgp2ClIKVQp2CgoKdgpVCncKTAp0CjMKVgp3ClUKeAp3ClYKeApXCnkKTwp5ClcKTwpXClAKVwp4ClYKOApXClYKWgpbCnoKewp8CloKWgp8Cl0KXgp8Cn0KXgpdCnwKfQp+Cl4KPwpeCn4KXwo/Cn4KQApfCmAKYQp/Ct4J3gl/CmIKRAqACmcKZwqBCuQJaAqiCYEKgQqiCeQJaQpqChgKawqCCkcKRQqDCm0KRQptChoKhAqDCkUKRgqECkUKRwqFCm4KGwqECqUJhAobCm8KSAqGCm8KbgqGCkgK6AkcCocK6AmHCnAKqAlKCh0KiAqJCooKHgqKCiUKiAqKCh4KJQqLCi0KigqLCiUKLQqMCnEKiwqMCi0KcQqMCo0KjQowCnEKjgpLCnIKSwp5Ck8KjwpRCpAKjwqQCpEKkgpRCo8KUQqSClMKdAqQClEKkwqQCnQKlAo0CnMKUgp2CpUKUgqWCnMKlQqWClIKlwp7CloKlwpaCnoKewqYCnwKfQp8CpgKmQp+Cn0KmQpfCn4KmgpfCpkKmgqbCl8KmwpgCl8KYAqcCmEKYQqcCp0KYwqeCmQKZAqeCmUKZQqeCp8KQwplCp8KQwqfCmYKZgqACkQKgAqBCmcKawpqCoIKagqgCoIKRgqlCYQKbAptCqEKSQqhCqIKSQpsCqEKbwqjCoQKpApJCqIKSQqkChwKpAqlChwKHAqlCocKSgqmCh0KiAqnCqgKiAoeCh0KiAodCqYKiAqoCokKiQqoCqkKqgqJCqkKqwqJCqoKigqJCqsKigqrCosKrAqrCqoKrQqsCqoKqwqsCosKrAqMCosKjAqsCq0KrgqMCq0KjAquCo0KMQowCq8KrwowCo0KsAoxCq8KsAoyCjEKjgpyCrAKsApyCjIKeAqxCrIKeAp5CrEKeQqzCrEKswp5CksKsgp3CngKkQqQCrQKdwqyCnYKsgq1CnYKtgq3CrQKtgq0CpAKkAqTCrYKkwp0CrgKuAp0CkwKTApNCrkKdQo0CroKlAq6CjQKcwqWCpQKuwqWCpUKvAqTCrgKlAq9Cr4Klgq9CpQKmAp7CpcKmAqXCr8KmArACn0KfQrACpkKYAqbCpwKfwphCp0KYwrBCp4KwgqfCp4KwgqeCsEKwwpqCmkKoArECoIKhQpHCoIKhQqCCsQKbQrFCqEKxQptCoMKxQqiCqEKhArGCoMKogrHCqQKyArJCscKpArHCqUKpQrHCskKpQrKCocKhwrKCnAKcArKCkoKygrLCkoKSgrLCqYKpwrMCqgKqArMCs0KpgqnCogKqArNCqkKzQrOCqkKqQrOCqoKzgrPCqoKzwrQCqoKqgrQCq0KrQrQCtEKrgrRCtIKrgqtCtEKrgrSCo0K0wqNCtIKrwqNCtMK1ArTCtUK0wrUCq8K1AqwCq8K1gqOCrAKSwrXCrMKjgrXCksKsQrYCrIK2QqxCrMKsgrYCtoKsgraCrUKlQp2CrUKtgqTCrwKugqUCr4KlQq1CrsKTAq5CrgKvQqWCrsK2wrcCrwK2wq8CrgK2wq4CrkK3Qq6Cr4Kvgq9Ct4KmwqaCt8KnAqbCt8KnwrCCuAKZgqfCuEKZgrhCoAKgAriCoEKaArjCmkKaQrjCuQKwwppCuQKagrDCqAKxQqDCsYK5QqGCm4K5QpuCoUKogrmCscKyQrICucKyQroCqUKyQrnCukK6ArJCukK6ArKCqUK6QrnCuoKywroCukKygroCssK6QrqCqcKywrpCqYKpwrqCswKpgrpCqcKzArrCs0KzQrrCs4K7ArQCs8K7QrRCuwK0QrQCuwK7grRCu0K0QruCtIK7wrSCu4K7wrTCtIK0wrvCvAK1QrwCvEK1QrTCvAK1QrxCtQK1grUCvEK1ArWCrAK1grXCo4K2QryCrEK8wrYCrEK8grzCrEKtwq2CvQKtwr0CvUK9gq2CrwKuwq1CvcKvQq7CvcKvArcCvYK+Aq5Ck0KdQr4Ck0K+Qr4CnUKugr5CnUK+grbCrkK3Qq+CvsK+wreCvwK+wq+Ct4K/Qr+Cv8K/Qr/CgALAQuYCr8KAQu/CgALAQsAC/8K3wqaCpkKAgucCt8KnQqcCgILYgp/CmMKfwoDC2MK4ArCCsEK4ArBCgQLnwrgCuEKBQuACuEKBQviCoAKgQriCmgK5AoGC8MKoArDCgcLoAoHC8QKBwsIC8QKCQuFCsQKCQvECggL5gqiCsUKowrGCoQKhgoKC28K5QoKC4YKCwvHCuYKxwoLC8gKCwsMC8gKyAoMC+cK5woNC+oK6goOC8wKzAoOC+sKDgsPC+sK6woPC84KDwsQC84KzgoQC88KEAsRC88KzwoRC+wKEgvvCu4KEwsUC/AKFAvxCvAK8QoVCxYL8QoWC9YK1goWC9cKFwsWCxUL1woWC7MKswoWC9kKFgsYC9kK8grZChgL9AoZC/UK8woaC9gKtgr2CvQKvQr3CvwK+Qq6Ct0KvQr8Ct4K2wobC9wK+Ar6CrkKHAv5Ch0LHgsdC/kKHgv5Ct0K2wofCxsL+gofC9sKwAogCyELwAohC5kKIAsiCyELmQojC98K3wojCyQLAgvfCiQLJQt/Cp0KfwolCwMLwQpjCgQL4woGC+QKhQoJC+UKxQomC+YKxgomC8UKbwonC6MKJwtvCgoLKAsKC+UKKAvlCgkL5gopCwsLJgspC+YK5woMCyoLDQsqCysLKgsNC+cKLAvqCg0LLAsOC+oKLQsuCywLDgsuCw8LLAsuCw4LLwsuCy0LLwsPCy4LLwsQCw8L7AoRC+0K7QoRCzALMAvuCu0K7woSCzELEwvvCjEL8ArvChMLFAsTCzILFAsVC/EKGgvaCtgK9AozCzQL9Ao0CxkL2gr3CrUK9grcCjUL/Ar3CjYLNQvcChsL+Ar5ChwL3Qr7Ch4LHQs3CxwL+wo4Cx4L+wr8CjgLOQsfC/oKOgs3CzsLHgs7Cx0LOws4CzwLOwseCzgLOgs5CzcLOQs9Cz4LOgs9CzkLOws/CzoLPws9CzoLPwtACz0LQAtBCz0LIwuZCiELIwshC0ILIQsiC0ILJQudCgILAwtDC0QLAwtEC2MKQwtFC0QL4QrgCkYL4QpGC0cLRgtIC0cL4gpJC0oL4gpKC2gKSQtLC0oLaApKC0wLaApMC+MKSgtLC0wLTQvjCkwLSwtOC00LSwtNC0wL4wpNC08L4wpPCwYLTQtOC08LUAvDCgYLwwpQCwcLUQsICwcLUgsIC1ELCQsIC1ILUwsmC8YKUwvGClQLVQtTC1QLowpWC1QLowpUC8YKVgtVC1QLDQsrCywLVwssCysLLQssC1cLLwstC1cLLwtYCxALWAsRCxALMAsSC+4KFAtZC1oLFAtaCxULWQtbC1oLXAsXCxULFgtdCxgLMwteCzQLGgtfC9oKYAsaC/MKYAvzCmELYgtgC2EL8wryCmMLYQvzCmMLYQtjC2QLYgthC2QL8goYC2ML9Ar2CjML9wplC2YL9wpmCzYLZQtnC2YLXwv3CtoKZQv3Cl8LZQtfC2gLZwtlC2gLNQsbC2kLNQtpC2oLaQtrC2oL/Ao2C2wL/ApsC20LbAtuC20L/AptC28L/ApvCzgLbQtuC28L+Ao3C/oK+AocCzcLcAsfC3ELHws5C3EL+go3CzkLHQs7CzcLOQs+C3ELPAtyCzsLcQs+C3MLOwtyCz8LPQtBCz4LPwtyC3QLdAtACz8LmAp1C3YLmAp2C8AKIAvACnYLdwsiCyALdwsgC3gLYwpEC3kLYwp5CwQLRAtFC3kLegsEC3kLRQt7C3oLRQt6C3kLBQt8C30LfAtIC34LfAt+C30LBQvhCkcLBQtHC3wLRwtIC3wLfwviCoALgQt/C4ALgQuAC34L4goFC30L4gp9C4ALfQt+C4ALSQviCn8LgQtLC0kLgQtJC38LggsGC08LTguDC4ILTguCC08LUAsGC4ILUAuCC4QLgguDC4QLUAuFC4YLUAuGCwcLhQuHC4YLBwuGC4gLBwuIC1ELhguHC4gLiQtRC4oLiwuJC4oLiwuKC4wLVgujCo0LjgtVC1YLjgtWC40LJwuPC40LJwuNC6MKjwuOC40LCQtSCygLUguQC5ELUguRCygLkAuSC5ELJguTC5QLJguUCykLkwuVC5QLJgtTC5MLUwtVC5ULUwuVC5MLKguWC5cLKguXCysLlguYC5cLmQsrC5cLmAuaC5kLmAuZC5cLKwuZC5sLKwubC1cLmQuaC5sLnAtXC5sLmgudC5wLmgucC5sLVwucC54LVwueCy8LnAudC54LLwueC58LLwufC1gLngudC58LoAtYC58LnQuhC6ALnQugC58LEQtYC6ILEQuiC6MLogukC6MLWAugC6ILoAuhC6QLoAukC6ILEQujC6ULEQulCzALowukC6ULEwumC6cLEwunCzILpguoC6cLWQsUCzILWQsyC6kLWwtZC6kLqQsyC6oLWwupC6oLWwuqC6sLFQtaC6wLFQusC1wLWgtbC6wLrQsXC1wLrQtcC64LrwutC64LFwutC7ALFwuwCxYLrQuvC7ALFguwC7ELFguxC10LsAuvC7ELGAtdC7ILGAuyC7MLsgu0C7MLGAuzC7ULGAu1C2MLswu0C7ULtgtfCxoLtgsaC7cLuAu2C7cLaQsbCx8LaQsfC7kLawtpC7kLOAtvC7oLbwtuC7sLbwu7C7oLOAu6C7wLOAu8CzwLugu7C7wLPgu9C74LPgu+C3MLvQu/C74LQQvAC70LQQu9Cz4LwAu/C70LdQuYCgELwQvCCyILwQsiC3cLwwsjC0ILIgvCC8MLIgvDC0ILxAsjC8MLxQvEC8MLxQvDC8ILJAsjC8YLJAvGC8cLxgvIC8cLAgskC8kLAgvJC8oLyQvLC8oLAgvKC8wLAgvMCyULygvLC8wLzQsDCyULzQslC84LzwvNC84LAwvNC0MLzQvPC0ULzQtFC0ML4AoEC3oL4Ap6C9ALegt7C9AL0QtQC4QLgwvSC9ELgwvRC4QLhQtQC9ELhwuFC9ELhwvRC9ILigtRC4gLhwuMC4oLhwuKC4gLUgtRC4kLUguJC9MLiQuLC9MLUgvTC5AL0wuLC5IL0wuSC5ALDAsLC9QLDAvUC9UL1AvWC9ULjgvXC9gLJwvZC48L2QvXC44L2QuOC48LCgvaC9kLCgvZCycL2gvXC9kLDAvbC9wLDAvcCyoL2wvdC9wLlgsqC94LmAuWC94LmAveC98LKgvcC94L3AvdC98L3AvfC94L3wvgC5gL4AuaC5gL4AudC5oL4AvhC50LnQvhC6ELpAuhC+ELpAvhC+IL4wswC6ULpAviC+MLpAvjC6UL5AswC+ML4gvlC+QL4gvkC+MLMAvkC+YLMAvmCxIL5AvlC+YL5wsSC+YL5QvoC+cL5QvnC+YLMQsSC+cLMQvnC+kL5wvoC+kL6gtcC6wLWwvrC+oLWwvqC6wL7AtcC+0L7gvsC+0L7gvtC+8L7QtcC+oL7wvtC+oL7wvqC+sLXAvsC64L7AvuC68L7AuvC64LXQuxC/ALsQuvC/ELsQvxC/ALXQvwC/IL8AvxC/ML8AvzC/ILsgtdC/IL8wu0C7IL8wuyC/ILaAtfC7YLuAtnC2gLuAtoC7YL9AtjC7ULtAv1C/QLtAv0C7UL9gv3C/gL9gv4C/kLMwv6C/sLMwv7C14L+gv2C/kL+gv5C/sLNQv8C/0LNQv9C/YK/Av+C/0LZAtjC/8LAAxiC2QLAAxkC/8LHwtwCwEMHwsBDLkLAQxrC7kLcQtzCwIMcQsCDAMMAgwEDAMMPAsFDAYMPAsGDHILBQwHDAYMcgsGDAgMcgsIDHQLBgwHDAgMCQx0CwgMBwwKDAkMBwwJDAgMQAt0CwsMQAsLDAwMCwwNDAwMdAsJDAsMCQwKDA0MCQwNDAsMwAtBCw4MDwy/C8ALDwzACw4MDgxBCxAMDwwODBAMDwwQDA0MEAxBC0ALEAxACwwMDQwQDAwMxQvCCxEMxgsjC8QLyAvGC8QLyAvEC8ULEgwkC8cLyAsTDBIMyAsSDMcLJAsSDMkLEgwTDMsLEgzLC8kLzgslC8wLzwvOC8wLzwvMC8sLFAwVDEULFgzgCtALewsXDBYMewsWDNAL4AoWDEYLFgwXDEgLFgxIC0YLGAx+C0gLfgsYDIELGQxLC4ELSwsZDE4LTgsaDIMLGgzSC4MLhwsbDIwLiwuMCxwMHAyMCxsMiwscDJILKQsdDB4MHQwfDCAMHQwgDB4MCwspCx4MCwseDCEMHgwgDCEMKQuUCx0MlAuVCx8MlAsfDB0MjgvYC1ULIgwoC5ELkgsjDCIMkgsiDJELCwshDNQLIQwgDNYLIQzWC9QLCgsoCyQMCgskDCUMJAwmDCUMDAvVC9sL1QvWC90L1QvdC9sLCgsnDNoLJwwoDNcLJwzXC9oLJwwKCyUMKAwnDCUMKAwlDCYMKQzhC+AL4QspDOILMQsqDCsMMQsrDBMLKgwsDCsMEwsrDKYLKwwsDKgLKwyoC6YLqgsyC6cLqAurC6oLqAuqC6cLrwvuC/EL9Qu0C/MLMwv2Cv0LMwv9Cy0M/Qv+Cy0M+gszCy0M9gv6Cy0M9gstDP4LuAsuDGcLtwsaC2ALuAu3C2ALuAtgC2ILZwsuDC8MYwv0C/8L9Av1CwAM9AsADP8LNQswDPwLMAwxDP4LMAz+C/wLNgsyDDMMMgwvDDQMMgw0DDMMNgtmCzIMZgtnCy8MZgsvDDIMMAw1C2oLawsxDDAMawswDGoLNgszDGwLMww0DG4LMwxuC2wLbgs0DLsLcAtxCzUMcAs1DDYMNQw3DDYMOAw8C7wLuws5DDgMuws4DLwLOgwNDAoMDQw6DDsMDQw7DDwMDwwNDDwMDww8DD0MPQw+DA8MPAw/DD0M/gr9CkAMFAxFC88LewtFCxUMSAsXDBgMGQxBDE4LTgtBDBoMGgxCDNILhwvSC0IMQgwbDIcLGwwjDBwMkgscDCMMQwwfDJULlQtVC0MMVQvYC0MM1wtEDNgL1wsoDEQM3QtFDN8L4AtGDCkMKQzlC+IL5QtHDOgL6AtHDCwMKgwxC+kL6AssDCoM6AsqDOkL7wvrC0gM7gvvC0gM7gtIDEkM8QvuC0kMSQzzC/EL8wtJDEoM9QvzC0oM9gtLDPcLSwz2C0wMSwxMDE0M/gtODPYL9gtODEwMYgsuDLgLAAwuDGILAAz1C08M/gsxDE4McAtQDAEMUAwxDGsLUAxrCwEMUAxwC1EMUgwxDFAMUgxQDFEMcAs2DFEMNgw3DFIMNgxSDFEMcQsDDDUMAwwEDDcMAww3DDUMPAs4DAUMOAw5DAcMOAwHDAUMOQxTDAcMBwxTDAoMUwxUDAoMBAxVDFYMcwtXDAIMVwxVDAQMVwwEDAIMVwxzC74LVQxXDL4LVQy+C78LCgxUDDoMvwtYDFUMWAy/Cw8MWAwPDD4MPgxZDFgMPAw7DD8MPgxaDFkMPQxaDD4MPwxaDD0MxQsRDMgLEwzIC1sMXAx7CxUMewtcDBcMXAxdDBcMGAxeDIELQgwaDF8MXwxgDEIMQgxgDBsMGwxhDCMMIwxhDGIMYwwoCyIMYgxjDCIMYgwiDCMM2AtkDEMMZAzYC0QMJAwoC2MMYgwmDCQMYgwkDGMMZQzdC9YLZQxFDN0L3wtFDOALRQxGDOALRgxmDCkMKQxmDOULZgxnDOULZwxoDOUL5QtoDEcMLAxpDKgLqwvrC1sLSQxIDGoMSQxqDGsMSgxPDPULLgxsDG0MTQxMDG4MbQwvDC4MAAxvDC4MLgxvDGwMTwxwDHEMbQw0DC8MAAxxDG8McQwADE8Muws0DHIMcgw5DLsLWAxzDFUMcwxYDHQMWAxZDHQMdAxZDHUMOwx2DD8MdQxZDFoMPwx2DHcMWgx3DHUMdwxaDD8Mwgt4DBEMeQzICxEMeQxbDMgLEwxbDHoMywsTDHoMywt6DHsMewzPC8sLzwt7DBQMFwxdDHwMGAwXDHwMfAxeDBgMGQx9DEEMfgwbDGAMGwx+DGEMHwxDDH8M1gsgDGUMRAwoDIAMgAwoDCYMRQyBDIIMRQyDDEYMRgyDDGYMaAyEDEcMLAxHDIQMqAuFDKsL6wuGDEgMagyHDGsMSQyIDEoMawyIDEkMiAyJDEoMSgyJDE8MigyLDG4MigxuDEwMTAxODIoMMQyMDE4MjQyODHMMdAyNDHMMOgyODI8MOgyPDDsMOwyPDHYMdAx1DI0MjwyNDHcMdwyNDHUMdgyPDHcMkAzCC8ELwguQDJEMwguRDHgMGQyBC14MQQx9DBoMYAySDH4MfgyTDGEMYQyUDGIMYQyTDJQMlAyVDGIMlgxDDGQMlwxkDEQMRAyADJcMgAwmDJUMlQwmDGIMgQxFDGUMggyBDJgMggyYDIMMRQyCDIMMgwyYDJkMmQxmDIMMmQyaDGYMZwxmDJoMLAyEDGkMaQybDKgLmwyFDKgLnAzrC6sLnAyGDOsLnQyHDEgMhgydDEgMhwydDJ4MSAyHDGoMawyfDIgMhwyfDGsMnwyJDIgMbQxsDKAMoAxsDKEMiQxwDE8MogxxDKMMcAyjDHEMbQykDKUMogxsDG8McQyiDG8MpQw0DG0MjAwxDFIMNAylDHIMNwwEDFYMVQymDFYMVQxzDKYMpgxzDKcMcwyODKcMjgw6DKgMqAw6DFQMjwyODI0MqQx7DHoMewyqDBQMqwwZDF4MGQyrDH0MfQysDBoMrAxfDBoMrQxfDK4MXwytDGAMYAytDJIMkgyTDH4MQwyWDK8MQwyvDH8MlgxkDJcMsAyYDIEMmAywDLEMmAyxDJkMsQyyDJkMsgyaDJkMmgyyDLMMZwyaDLQMmgyzDLQMtAxoDGcMaAy0DIQMtAy1DIQMhAy1DGkMtQy2DGkMaQy2DJsMiQy3DHAMcAy3DKMMuAyKDLkMigy4DIsMigxODLoMoAykDG0MTgyMDLoMuwyMDFIMUgw3DLsMvAw5DHIMvAy9DDkMvQy+DDkMOQy+DFMMVAxTDL4MqAynDI4MvwwRDHgMvwx5DBEMwAxbDHkMWwzADHoMewypDKoMqgwVDBQMXAzBDF0MrAyuDF8MrQzCDJIMkgzCDJMMkwzCDJQMfwyvDMMMrwyWDMMMxAzFDLEMsQzFDLIMsgzFDMYMsgzGDLMMtgzHDJsMmwzHDIUMxwzIDIUMyAycDIUMhQycDKsLhgzJDMoMnAzJDIYMngydDMoMygydDIYMhwyeDJ8MngzLDJ8MnwzLDIkMywy3DIkMuQyKDMwMuQzMDM0MzgyjDLcMigy6DMwMoQxsDKIMzgyiDKMMpQy8DHIMNwxWDLsMVgzPDLsMVgymDM8MvgzQDFQMpwzRDKYMqAzRDKcM0QyoDFQM0gzTDNQM1QzSDNQM1QzUDHgM1Qx4DJEM1AzTDNYMeAzUDNYMeAzWDL8MvwzXDHkM2Ax6DMAMqQx6DNgM2QxcDBUMXAzZDMEMwQx8DF0M2gx8DMEMXgx8DNoMqwysDH0MrAzbDK4MwwyWDNwM3AyWDJcMfwzdDN4MIAzeDN8M3gwfDH8M3gwgDB8MgAzgDJcM4QziDOMM4gzgDIAM4gyADOMM5AzhDOMMlQzkDOMMlQzjDIAMIAzfDGUMsAyBDOUM3wyBDGUM5QyBDN8MsAzmDLEMsQzmDMQM5wzEDOYM5wzGDMUMxAznDMUMtAyzDOgMtAzpDLUMtQzpDLYM6QzqDLYMtgzqDMcMxwzqDOsMxwzrDMgMtwzLDOwMtwzsDM4MzQzMDO0MpAzuDKUMjAzvDPAMpQzuDLwM7wyMDLsM8QzyDPMM9Ay8DO4M8wzvDLsMuwz1DPMM8wz1DPEM9gy9DPQMvQy8DPQM9wzxDPgM+Qz3DPgM9gz3DPkMvQz2DPkM9Qy7DM8M8Qz1DPgM+Az1DM8MvQz5DL4M+AzPDPoM0Az4DPoM+Qz4DNAM+QzQDL4Mpgz6DM8M0Qz6DKYM0Az6DNEM0AzRDFQM+wz8DP0M/Az+DP0M/wzTDNIMAA3SDNUMeQzXDMAMAQ0CDQMN2gwBDQMN2gwDDV4MAw0CDQQNXgwDDQQNXgwEDasMqwwFDawMBQ3bDKwMBg0HDQgNrgwGDQgNrgwIDa0MrQwJDcIMlAzCDAkNCg2UDAkNfwzDDN0MCw0MDQ0N3QzDDAsN3QwLDQ0N4AzcDJcMDg0PDRANlQwKDQ4NlQwODRANlQyUDAoNEQ0SDRMN3gzdDBEN3gwRDRMNsAzlDOYM5QwUDeYM5gwVDecMFQ0WDecM5wwWDcYMFg0XDcYMxgwXDbMM6AyzDBcNtAzoDOkM6QwYDeoM6gwYDesMnAzIDBkNyQycDBkNGg3KDMkMGg2eDMoMngwaDcsMGw3sDMsMHA0dDR4NoAwcDR4NoAweDaQMHw0dDRwNIA0fDRwNIA0cDaAMIA2gDKEMogwgDaEM8Ay6DIwMIQ0iDSMNpAwhDSMNpAwjDe4MJA0lDSYN8gzxDCQN8gwkDSYNJw0oDSkN7wwnDSkN7wwpDfAMKg0oDScN7wzzDCoN7wwqDScNJQ0kDSsNJA3xDPcMJA33DCsN9gwsDfcMLQ0sDfQM9AwsDfYMLQ30DO4MLg0vDTAN1wwuDTAN1wwwDcAMMA0vDTENwAwwDTENwAwxDdgMMg0zDTQNMg00DTUNNA2qDDUNMw02DTQNNg0VDKoMNg2qDDQNNg0zDTcNFQw2DTcNFQw3DdkMOA05DToNwQw4DToNwQw6DdoMOw08DToNOw06DTkNPA3aDDoNPA07DQINPA0CDQEN2gw8DQENPQ0+DT8N2ww9DT8N2ww/Da4MPg0HDQYNPg0GDT8NBg2uDD8NCA0HDUANCQ2tDAgNCQ0IDUANDA0LDUENDA1BDUINCw3DDEENQw1CDUENwwzcDEMNwwxDDUEN4QzkDBAN4QwQDQ8N5AyVDBANEw0SDUQNEw1EDUUN3gwTDUUNRQ1EDUYN3gxFDUYN3gxGDd8MRg1EDUcNSA3fDEYNSA1GDUcNSA3lDN8MSA0UDeUMSQ0UDUgNFA1KDeYMSQ1LDRQNTA1LDUkNSw1KDRQN5gxKDRUNSw1NDUoNTQ1LDUwNTg1PDVANTA1ODVANTA1QDU0NUQ1SDVMNUg0XDRYNUg0WDVMNVA1VDegM6AxVDekM6QxVDRgNVg1XDVgNVw3rDBgNVw0YDVgNVg1ZDVcNWQ1aDesMWQ3rDFcN6wxaDcgMyAxaDRkNGg3JDBkNWw1cDV0NGg0ZDVsNGg1bDV0NXA1eDV8NXA1fDV0NXw0aDV0NXg1gDV8NYA1hDRoNYA0aDV8NGg1hDcsMywxhDRsNIA2iDM4MYg1jDWQN7QzMDGIN7QxiDWQN7QxkDWUNZg1jDWINzAy6DGYNzAxmDWINHg0dDSINHg0iDSENpAweDSENZw1oDWkNugzwDGcNugxnDWkNag1rDWwNLA0tDWoNLA1qDWwNJQ1tDW4NJQ1uDSYNbg3yDCYNbw0lDSsNLA1vDSsNLA0rDfcMaw1wDSMNaw0jDSINcA3uDCMNcQ0oDSoN8wzyDHEN8wxxDSoNcA1rDWoN7gxwDWoN7gxqDS0Ncg38DPsMcg37DHMNdA11DfwM/Ax1DXYN/Ax2Df4Mdg11DdMMdg3TDP8M0wx3DXgN0wx4DdYMeA2/DNYMLg15DS8NLw16DXsNLw17DTENew3YDDENew16DXwN2Ax7DXwN2Ax8DakMeg0yDX0Neg19DXwNfQ2pDHwNfQ0yDTUNqQx9DTUNqQw1DaoMMw1+DX8NMw1/DTcNfw3ZDDcNgA2BDX8NgA1/DX4NgQ3ZDH8NgQ2ADYIN2QyBDYIN2QyCDcEMgA2DDYQNgA2EDYINhA3BDIINOQ04DYQNOQ2EDYMNOA3BDIQNQA0HDYUNQA2FDYYNCQ1ADYYNhQ2HDYgNhQ2IDYYNiA0JDYYNiA2HDYkNCQ2IDYkNCQ2JDQoNig1CDUMNig1DDYsNQw3cDIsNDA2MDY0NDA2NDQ0NjQ3dDA0NjQ2MDRINjQ0SDREN3QyNDRENjg2PDZAN4AyODZAN4AyQDdwM4gzhDI8N4gyPDY4N4AziDI4NkQ1EDRINkQ2SDUcNkQ1HDUQNkg1IDUcNkQ2TDZINkw1JDUgNkw1IDZINkQ2UDZUNkQ2VDZMNlQ1JDZMNlg2XDZUNlg2VDZQNlw1JDZUNlw2WDZgNSQ2XDZgNSQ2YDUwNlg2ZDZoNlg2aDZgNmg1MDZgNmg2ZDU8Nmg1PDU4NTA2aDU4Nmw2cDZ0NSg2bDZ0NSg2dDRUNng2cDZsNTQ2eDZsNTQ2bDUoNnw2cDZ4Nnw2eDaANng1NDaANUQ1TDaENUw0WDRUNUw0VDaENUg1RDaINUg2iDaMNFw1SDaMNow2iDaQNFw2jDaQNFw2kDegMpA2iDaUN6AykDaUN6AylDVQNog2mDacNog2nDaUNpw1UDaUNpw2mDagNpw2oDakNVA2nDakNqQ2oDaoNVA2pDaoNVA2qDVUNqw1WDVgNGA1VDasNGA2rDVgNqg2oDVYNqg1WDasNVQ2qDasNVg2sDa0NVg2tDa4NVg2uDVkNrg1aDVkNrw1cDVsNWg2vDVsNWg1bDRkNrQ1cDa8NrQ2vDa4Nrw1aDa4NsA1cDa0NsA2xDV4NsA1eDVwNsg1eDbENYA1eDbINYA2yDbMNYQ1gDbMNsw2yDbQNsw20DbUNYQ2zDbUNtg23DbgNGw1hDbYNGw22DbgNtw22DbUNtw21DbQNtg1hDbUNtw25DboNuQ3ODOwMuQ3sDLoNtw26DbgNug3sDBsNug0bDbgNuw0dDR8Nuw0fDbwNHw0gDbwNvQ27DbwNzgy9DbwNzgy8DSANtw27Db0Ntw29DbkNvQ3ODLkNZA1jDb4NZA2+Db8NZQ1kDb8NwA1jDcENHQ3CDSINwQ1jDWYNwQ1mDcMNZg26DMMNaQ1oDcENaQ3BDcMNugxpDcMNwQ1oDcQNaA0oDcQNbQ0oDXENbQ1xDW4NcQ3yDG4Naw3FDcYNaw3GDWwNxg0sDWwNaw0iDccNaA1nDSkNaA0pDSgNZw3wDCkNyA10DfwMyA38DHINdQ3JDdMMyQ13DdMMeA13DdcMvwx4DdcM1wx3DXkN1wx5DS4Nyg0vDXkNLw3KDXoNyw0yDXoNzA3NDQQNzA0EDQINzQ2rDAQNzA3ODc0Nzg0FDasMzg2rDM0NzA3PDdANzA3QDc4N0A0FDc4N0A3PDdENBQ3QDdENBQ3RDdsMzw0+DT0Nzw09DdENPQ3bDNENhw3SDdMNhw3TDYkN0w0KDYkN1A0MDUIN0w3SDQ8N0w0PDQ4NCg3TDQ4NDA3UDYwNjA3VDRINEg3VDZENkQ3VDZQNmQ3WDU8NTw2fDaANTw2gDVANoA1NDVANnQ2cDVENnQ1RDaENFQ2dDaENTw3XDZ8NUQ3YDaINnA3YDVEN2Q3YDZ8N2A2cDZ8N2A3aDaIN2Q3bDdgN2w3aDdgNog3aDaYN2g2oDaYN3A2oDdoNVg2oDdwNVg3cDawNrQ2sDd0NsA2tDd0NsA3dDbEN3g2yDbENsg3fDbQNtw3gDbsNtw20DeANwA3hDeIN4w0dDbsNYw3ADeINYw3iDb4N5A1tDSUN5Q0lDW8N5Q1vDeYNbw0sDeYNxQ3lDeYNxQ3mDcYN5g0sDcYNxw3nDcUN6A0iDcINxw0iDegNbQ3pDSgNaw3HDcUN6Q3EDSgNdA3qDXUNdQ3qDesNdQ3rDckN7A3JDesNyQ3sDXcNeQ13DewN7Q15DewNyg15De0N7g3KDe0Nyg3LDXoNMw3vDX4N8A0CDTsNAg3wDcwNPg3xDQcNhQ0HDfENhw2FDfENQg3yDfMN8g1CDYoNQg3zDdQNig2LDZANig2QDY8Niw3cDJAN1A3zDfQNDw31DfYNDw3SDfUN9A2MDdQN4Qz2DY8N9g3hDA8NjA30DdUNlA33DZYNlg33DZkN9w34DZkN+Q2fDdcN+g2fDfkNnw36DdkN+g37DdkN+w3bDdkN2g3bDdwN/A3bDfsN3A3bDfwN3A38DawN/A39DawNrA39Dd0N3Q3+DbENsQ3+Dd4N3g3/DbIN/w3fDbIN3w0ADrQNuw3gDQEOAQ7gDQIOtA0ADuAN4w27DQEO4w0BDgIOwA0DDgQOwA0EDuEN4w3CDR0NAw7ADQUOBQ7ADcEN5Q0GDiUN5w3lDcUN6A3CDQcOxA0FDsEN6Q0FDsQN5A3pDW0N6A3nDccNCA4JDgoOCQ4IDnQNCQ50DcgNCw4IDgoOCw4KDgwOdA0IDuoNDQ4IDgsOCA4NDuoN6g0NDusNDQ4ODusN6w0ODuwNDw4QDg4OEA7sDQ4OEA7tDewN7g3tDRAOyw3KDe4N7w0RDn4NgA1+DREOgA0SDoMNgA0RDhIOEw7wDTsN8Q0+DRQOFQ7xDRQO8g2KDRYOhw3xDRUO8g0XDvMNhw0VDtINlA0YDvcNTw3WDRkO1w1PDRkO+Q0aDvoN+g0aDvsNGg4bDvsN+w0bDvwN/g3dDf0NHA7fDf8N5w0dDh4OBw4fDh0Owg3jDSAOHw4HDiAOBA4DDiEOIQ4DDiIOIw4DDgUO5A0jDgUO6A0dDucNBw4dDugNBw7CDSAOIA7jDSQOAg4lDuMNAg7gDSUOJQ7gDSYOJg7gDQAO5A0FDukNJQ4kDuMNJw4oDikOKg4LDgwOKA4rDiwOKA4sDikOLQ4uDgsOLQ4LDioOKw4uDi0OKw4tDiwOLw4NDgsOLg4vDgsOLw4uDisODw4vDjAOLw4PDg0OMQ4PDjAODw4ODg0OMQ4QDg8O7g0QDjEOMg7uDTEOMg7LDe4NMg3vDTMNEg4zDoMNgw0zDjkNMw4TDjkNOw05DRMO8A00DswNNA41DswNzw3MDTUOPg3PDTUOPg01DjYOFA4+DTYOFg4XDvINNw4VDhQOFQ43DjgO0g0VDjgOig2PDTkOmQ34DdYNGQ75DdcNOg47DjwOPA47Dj0OPg4/DkAOGw5BDvwNQQ79DfwN/g1CDt4NAA7fDUMOQw7fDRwOIw7kDQYOHQ5EDh4ORA4dDh8OAA5DDkUOIw5GDgMOAw5GDkcOAw5HDiIOSA5GDiMOBg7kDSUNHg7lDecNSQ4fDiAOAA5FDiYOIA4kDkkOJA4lDkoOJQ5LDkoOJg5MDiUOTA5LDiUOTA4mDkUOTQ4oDicOTQ4nDk4OTQ5PDigOKA5PDisOKw5PDlAOLw4rDjAOMA4rDlAOUQ4wDlAOMQ4wDlEOUQ4yDjEOyw0yDlIOUg5TDssNyw1TDjIN7w0yDVQO7w1UDhEOEw5VDlYOEw5WDvANVg40DvANNg43DhQOFg6KDVcOVw6KDTkOjw32DTkO9A0YDtUN1Q0YDpQNWA5ZDloOGQ5bDvkNWw5cDvkNXQ5eDj8OXw5dDj8OYA46DjwOWQ5hDmIOPw5eDmMOGg75DVwOXw4/DmQOZA5lDl8OOw5gDmYOOw46DmAOWQ5iDmcOZw5aDlkOaA5aDmcOPw5jDkAOZw5iDmkOZA4/Dj4OOw5mDmoOZw5pDmsOaw5oDmcOGg5cDhsObA5kDj4ObQ5lDmQObA5tDmQObg5oDmsOOw5qDm8Obw5qDnAObw49DjsOPg5xDnIOPg5ADnEObA4+DnIOcw5tDmwOaw5pDnQOdA5pDnUOdA5uDmsOdg5yDnEObA5yDnMOdw5uDnQOQQ54Dv0NeA7+Df0N/g14DkIOQg7/Dd4NeQ56DkQOBg7lDXoORA56DuUNHg5EDuUNBg5IDiMOQw57DkUORg58Dn0ORg59DkcOfQ58Dn4Ofg58Dn8OJA5KDkkORQ57DoAOSQ5KDoEORQ6ADkwOSw6BDkoOTA6ADksOgA6BDksOgg5NDk4Ogw6EDk0Ogw5NDoIOTQ6EDk8OhA6FDk8OhQ5QDk8OUg6GDlMOUw6HDjINVA4yDYcOVA6IDhEOiA4SDhEOEg6IDjMOEw4zDokOiQ5VDhMOig6LDowOVg6NDjQOjQ6ODjQONA6ODjUOjw4XDhYOjw4WDlcOFw6QDvMN8w2QDvQN9A2QDhgOGA6RDvcN9w2SDvgNkg6TDvgNkw7WDfgNGQ7WDZQOXg5dDpUOWA5hDlkOWA6WDmEOWA5aDpcOlA5bDhkOlQ6YDl4OXg6YDmMOmQ5dDl8Omg5gDjwOPA6bDpoOYQ6bDpwOYQ6cDmIOlw5aDp0Omw48Dp4OnA6bDp4OXw5lDp8OPA49Dp4OmA6gDmMOoQ6fDmUOog5mDmAOWg5oDp0OYw6gDkAOog6jDmYOYg6cDmkOXA5BDhsOZQ5tDqEOZg6jDmoOaA5uDqQOoQ5tDqUOpg5qDqMOQA6gDnEObw6nDj0Ong49DqcOnA6eDqcOcQ6gDnYObQ5zDqUOcA5qDqYOnA6nDqgOaQ6oDnUOnA6oDmkOcA6pDm8OqQ6nDm8Opw6qDqgObg53DqQOpA53DqsOcg6sDnMOrA6lDnMOqQ5wDq0Org6oDqoOqA6uDnUOdQ53DnQOrw5yDnYOrw52DrAOrw6sDnIOsQ53Dq4Org53DnUOrw6yDqwOsw6sDrIOtA6sDrMOrg61DrYOtw6xDq4Otg63Dq4OuA60DrMOtA64DrkOuQ64DroOuw6zDrIOuA6zDrsOvA61DroOtg61DrwOSA4GDr0Ovg56DnkORA6/DnkOSA69DsAOvg69DgYOeg6+DgYORA4fDr8OwQ6/Dh8Owg5DDhwOSA7ADkYOQw7CDnsORg7ADnwOwA7DDsQOwA7EDnwOwg7FDnsOHw5JDsEOwQ5JDsYOfA7EDscOew7FDsgOfw58DscOyQ7GDoEOxg5JDoEOgA57DsgOgA7JDoEOyA7JDoAOyg7LDswOyg7MDs0Ozg7LDsoOzw7QDlEO0A4yDlEO0A7RDjIOMg7RDlIO0g5TDoYOUw7SDocO0g7TDocOhw7UDlQO1A6HDtMOiA5UDtQOiA7VDjMOMw7VDokO1g6MDtcOVg5VDo0O1g7YDtkO1g7ZDtoOjA7WDtsO1g7aDtsOjA7bDooO2g7ZDtwO2w7aDt0O2g7cDt0O3g7bDt0O3w7gDt0O3w7dDtwOjg7hDjUONQ7hDjYOjw7iDhcONg7hDjcOjw5XDuMOOA43DuEO5A44DuEOVw45DuUOOA7kDtINFw7iDpAO0g3kDvUN5A7mDvUN4g7nDpAO9g31DeYO5w7oDpAOkA7oDhgO6A6RDhgO1g2TDpQOlg5YDukOWA6XDukO6g6VDusOXQ7rDpUOlg7sDmEOWw6UDu0O7g7vDuoOlQ7vDpgO6g7vDpUO8A7rDl0O8A5dDpkOmw7sDpoOmw5hDuwO8Q5gDpoO7Q7yDlsO8w7vDu4OmQ5fDp8O9A6XDp0OoA7vDvMO7w6gDpgO9Q6fDqEO8Q6iDmAOXA5bDvIO9g6jDqIOnQ5oDqQOpA70Dp0OXA7yDkEOoQ73DvUOpg6jDvYO+A6mDvYO+Q7yDvoO9w6hDqUO8w77DqAO/A6mDvgO8g79DkEOoA77DnYO/g70DqQO9w6lDv8OqQ6qDqcOqw7+DqQOsA52DvsOpQ6sDv8OcA6mDvwOrQ5wDvwOqQ6tDqoOQQ79DngOqg4AD64Odw6xDqsOtA7/DqwOrg4AD7UOsg6vDrAOAQ+0DrkOAg8BD7kOAA8CD7UOsA4DD7IOAg+5DroOtQ4CD7oOBA+yDgMPsg4ED7sOuw4FD7gOuA4FD7oOBQ8GD7oOug4GD7wOtw62DrwOBQ+7DgQPBg8FDwcPCA8GDwcPCQ//DUIO/w0JDxwOHA4JDwoPvQ4LDwwPvg4LD70Ovg4NDwsPeQ4ND74OeQ4ODw0Pvw4OD3kOvw4PDw4PDA/ADr0OHA4KD8IOww7ADhAPww4QDxEPEg/FDsIOwQ7GDhMPEA8UDxEPEg8VD8UOFQ8TD8YOxQ4VD8gOyQ4VD8YOyA4VD8kOFg+EDoMOhA4XD4UOhQ4YDxkPhQ4XDxgPhQ4ZD1AOGQ8aD1AOUA4aD1EOUg7RDoYO0w4bD9QO1A7VDogOHA+JDtUOHQ/XDowOHQ+MDosOHQ+LDh4PHw8gD9gOig4eD4sOiQ4hD1UO1g7XDtgOVQ4hD40O2A4gD9kOig7bDiIPIg/bDt4O3A7ZDt8O3w7ZDiMP3Q7gDt4OJA/fDiMPjg4lD+EOjw7fDuIO4A7fDo8O4g7fDiQP4A6PDuMO4w5XDuUOJg/iDiQP5w7iDiYP5w4nD+gOkQ6SDvcNKA+WDukO6w4pD+oOKA/sDpYOlw4qD+kO7g7qDisP7g4rDywP7g4sDy0P7Q4uD/oO7g4tDy8PLg8qDzAP+g4uDzAP7Q76DvIO7g4vDzEP7g4xD/MOnw4yD5kOlw70DioPnw71DjIP9Q72DjIPMg/2DjMP9g6iDjMPMw+iDvEOMA8qD/QO9g73DvgO9Q73DvYO+g4wDzQP+Q76DjQP8w4xDzUP8w41D/sO+w41DzYP+Q79DvIONw/4DvcO+A43D/wOMA/0DjQPNA/0Dv4ONw/3Dv8O/g6rDjgPNA/+DjgP+Q40DzgP+w42DzkP+w45DzoP+w46D7AO/Q75DngOrQ78DjcPAA+tDjcPqg6tDgAPqw6xDjsPOA+rDjsPPA84DzsP+Q44Dz0P+Q49D3gONw//DrQOtA4BDzcPAA83DwEPAA8BDwIPOw+xDrcOeA49D0IOPQ8+D0IOCQ9CDj4PPw8EDwMPvA5AD7cOtw5AD0EPBQ8EDwcPvA4GDwgPQA+8DggPCg8JD0IPCw9DDwwPDQ9DDwsPDQ9ED0MPDg9FDw0PDQ9FD0QPDg8PD0UPRg8PD78ODA8QD8AOwQ5GD78OwQ5HD0YPSA/CDgoPRw/BDhMPSA9HDxIPEg9HDxMPSA8SD8IOEg8TDxUPSQ8XD0oPSw8XD0kPSw9JD0wPTQ9LD0wPTQ9MD04PTw9QD1EPUA9SD1MPUA9TD1EPzA7LDlAPzA5QD08PSg8XD4QOSg+EDhYPyw5UD1APVQ9UD8sOVQ/LDs4OVg9UD1UPSw9XDxcPVw8YDxcPWA9LD00PWA9XD0sPWQ9XD1gPGQ8YD1oPVw9aDxgPWw9aD1cPWw9XD1kPWg9cDxkPzw5RDhoPXQ/QDs8OXQ9eD9AO0Q7QDl4Phg7RDl8PXw/SDoYO0g5fDxsP0g4bD9MOYA9hD2IPYw9gD2IPGw9hD9QO1Q7UDmEPYA/VDmEPYA9kD9UOZQ9gD2MPZg9kD2APZQ9mD2APZw9oDx8PZw8dD2kPaA9nD2kPaQ8dDx4PZA8cD9UOHQ9nD9cOIQ8cD2oPIQ+JDhwPZw8fD9gO1w5nD9gOag9rDyEPIQ9rD40OIA9sD9kOjQ5rD44OIw9sD20P2Q5sDyMP4A5uD94Oaw9vD44OJQ+ODm8PcA9uD+AOJQ9vD24PcA8lD24PcQ9wD+AOJQ9wD3IP4A7jDnEPcw/hDnIPcg/hDiUPIw9tD3QPJA8jD3QP4Q5zD+QOcw91D+QOJA90DyYP5g7kDnUP5Q45DnYPOQ72DXYPdg/2DeYOJg90D3cPdw94DyYPJg94D+cOeQ8nD3gPeA8nD+cOeQ96DycPew96D3kPJw96D3wPJw+RDugOJw98D5EOeg97D30PKQ9+D38PKQ9/DysPKQ8rD+oOgA8pD+sOgQ+AD+sOgg+UDpMOKw9/DywPgw/sDigP6Q4qD4QPLg+EDyoPLg+FD4QPhQ/tDoIPgg/tDpQOgQ/rDvAO7Q6FDy4P7A6DD5oOhg/wDpkOhw/xDpoOiA/xDocPmQ4yD4YPiQ86DzkPPQ84DzwPPA87D0EPOg+JD4oPOg+KDwMPAw+KD4sPsA46DwMPOw+3DkEPPQ88D4wPjA88D0EPPg89D4wPPg+MD40PPw8DD4sPPw+LD44Pjw+MD0EPjQ+MD48PCQ8+D40PPw+QDwQPBA+QDwcPkQ+QD5IPBw+QD5EPkw8HD5EPCA8HD5MPlA8ID5MPQA8ID5QPjQ9CDwkPlQ+SD5APkw+RD5YPlg+RD5IPlA+TD5cPlw+TD5YPmA+UD5cPlQ8MD0MPkg+VD0MPlg+SD0MPRA+WD0MPRQ+WD0QPlw+WD0UPmA+XDw8PDw+XD0UPRg+YDw8PCg9CD5kPmg8QDwwPRg9HD5sPEA+aD5wPEA+cD50PSA+bD0cPmQ+bD0gPCg+ZD0gPFA8QD50PTQ9OD54PUg+fD1MPoA+hD6IPUg9QD6MPpA+jD1APUA9UD6QPoQ9UD1YPoQ9WD6IPTQ+lD1gPpQ+mD1gPWA+mD1kPXA9aD6cPpw9aD1sPWQ+oD1sPGQ9cDxoPGg9cD6kPGg+pD88Ozw6pD10PXg+qD9EOXw/RDqoPqg+rD18Pqw8bD18PrA8bD6sPrQ9jD2IPYQ8bD6wPrA9iD2EPrg9oD68PZQ9jD7APaA9pD68PZg9lD7EPaA+uDx8PHA9kD7IPsg9kD2YPaQ8eD7MPsg9qDxwPtA9sDyAPHg+KDrMPsw+KDrUPag+2D2sPig4iD7UPbQ9sD7cPIg/eDrgPuQ9tD7cPuA/eDm4PuA9uD28PuQ+6D20PcA+7D7wPcA9xD7sPcA+8D3IPbQ+6D3QP4w7lDr0Pug++D3QPvg+/D3QPvw93D3QPeA93D8APwQ94D8APwQ95D3gPwg95D8MPwQ/DD3kPxA97D8IPeQ/CD3sPew/ED30PxA/FD30Peg/GD3wPfA/GD5EOkQ7GD5IOxw99D8UPeg99D8cPyA96D8cPxg96D8gPkg7GD8kPkw6SDskPKQ/KD34Pyg8pD4APyg+AD8sPhA/MD+kO6Q7MD80PzA+ED84PhA+FD84PhQ+CD88Pgg+TDskPzw+CD8kP0A+AD4EPKA/RD4MPzQ8oD+kO0Q8oD80Pgw+HD5oOMw/SDzIPiA8zD/EO0g8zD4gP0w8/D44PQA/UD0EPjw9BD9QPlQ8/D9MPlQ/TD9UPPw+VD5APlA/UD0AP1g/UD5QPjw/UD9YPjQ+PD9cPQg+ND9cP1g+UD5gPjw/WD5sP1w+PD5sPmg/YD9kPlQ/VD9gPlQ/YD5oPDA+VD5oPRg/WD5gPmw/WD0YP1w+bD5kPQg/XD5kPnA+aD9kP2g+hD6AP2g+gD9sP3A/dD00P3A9ND54PUg/dD9wPUg/cD58PVA+hD6QPpA+hD94P3w9ND90Pow/dD1IPow/gD90PTQ/fD6UPpg+oD1kPpw9bD+EPWw+oD+EPpw/iD1wP4Q/jD6cP4g/kD6kPXA/iD6kP4w/iD6cP4Q/lD+MP4w/mD+IPqQ/kD10P4g/nD+QP5g/nD+IP5A9eD10P5w9eD+QP5g/jD+UP6A/mD+UP5g+tD+cPXg/pD6oP5w/pD14P5w+tD+kP5g/oD60Pqg/pD6sPrA+rD+kPrQ+sD+kP6g+tD+gPrQ9iD6wP6g9jD60PsA9jD+oP6w+uD68Prg/rD+wPrg/sDx8P7Q/rD68PZQ/uD7EPsA/uD2UPrw9pD+0PHw/sDyAPaQ/vD+0Psg9mD/APsQ/wD2YPIA/sD7QPsw/vD2kPtg9qD7IPtw9sD7QPtQ8iD7gPtg/xD2sPaw/xD28Ptw/yD7kPvA+7D/MP8w/0D7wPuQ/yD7oP9A9yD7wPcg/1D3MPcg/0D/UP9Q/2D3MPuw9xD70Pcw/2D3UPcQ/jDr0P9w+9D+UOdg91D/gPug/5D74P+Q/6D74PdQ92D+YOvg/6D78Pdw+/D/sP/A93D/sPdw/8D8APwA/9D8EPwg/DD/4P/Q/DD8EP/w/ED/4P/g/ED8IPxQ/ED/8PABDHD8UPxg/ID8kPARDODwAQABDOD8cPyA/HD88Pzw/HD84PyQ/ID88PgA8CEMsPzA8BEM0Pzg8BEMwPzw/OD4UP8A6GD4EPMg8DEIYPMg/SDwMQBBChD9oPoQ8EEAUQoQ8FEN4P3Q8GEN8P3Q8HEAYQ4A8HEN0P4A+jD6QP4Q8IEOUP5Q8JEOgPCRDlDwgQ6A8JEAoQChALEOgP6g/oDwsQDBDqDwsQ6g8MELAPDBANELAPDhDsDw8Q7Q8PEOsP6w8PEOwPEBDuD7AP7A8OELQP7Q/vDxEQEhCxD+4Psg8TELYPExCyD/APEhDwD7EPsw+1D+8PtA8UELcP7w+1DxUQExDxD7YP8A8WEBMQFRC1D7gPtw8UEPIPuA8XEBUQ8Q8XEG8Pbw8XELgPuw8YEPMP9A8ZEPUPGBC7D70P8g8aELoP+A91D/YPGhD5D7oPdg/3D+UO+Q8bEPoPGxAcEPoP+g8cEB0Qvw/6Dx0QHRD7D78PHhDFD/8PxQ8eEAAQABAeEB8QAhCADyAQAhAgECEQgA/QDyAQzQ8BECIQIxDNDyIQABAiEAEQIxDRD80PgQ8kENAPgQ+GDyQQhg8lECQQ3w8GECYQBxAnEAYQpA8oEOAPpA/eDygQKBDeDykQ3w8mEKUPpQ8qEKYPBxDgDysQKxAoECwQKxDgDygQLRArECwQpg8uEKgP4Q+oDy4QLRAvEDAQMRAvEC0Q4Q8yEAgQEBCwDw0QDhAzEDQQDxAzEA4QNRDuDxAQDhA0ELQPDxDtDxEQNRASEO4PtA80EBQQ7w8VEBEQExA2EPEPNhATEBYQERAVEDcQFxDxDzYQFxA4EBUQOBA3EBUQOBAXEDYQ8w85EDcQOBD0DzcQ9A/zDzcQFBA6EPIP9A84EBkQOhAaEPIPGRD2D/UPGBC9D/cPOxD5DxoQOxAbEPkPww88EP4P/g89EP8P/g88ED0Q/w89EB4QIhAAED4QABAfED4QPhAfED8QIBBAECEQ0Q9BEIMPQhAjECIQIhA+EEIQ0A8kEEMQQRBEEIMPAxBFEIYP0g9GEAMQiA9GENIPRxBGEIgPSBApEN4PSBDeDwUQKRBIEEkQKRBJEEoQBhAnECYQJhBLEKUPKBApEEwQpQ9LECoQTRAnEAcQKBBMECwQKxBNEAcQMBBNECsQKhAuEKYPKxAtEDAQLBAxEC0QMhDhDy4QThAwEC8QThAvEE8QMRBQEC8QUBBPEC8QURBSEFMQUhBUEFMQVBBVEFMQVBBSEFYQVxBYEAkQUxBVEFkQVBBaEFUQVhBaEFQQCRBYEAoQWxBZEFUQWhBbEFUQChAMEAsQXBA1EBAQDxBdEDMQERBdEA8QXhDwDxIQ8A9eEBYQERA3EF8QNxA5EF8QFhBgEDYQYBA4EDYQYRBgEBYQORDzDxgQGRA4EGAQGRBgEPYPYBD4D/YPGhA6EGIQ9w92D2MQdg/4D2MQGhBiEDsQZBA7EGIQOxBkEBsQZRDAD/wPPBDDD/0PHhA9EGYQHhBmEB8QZhA/EB8QIBDQD0MQQxBnEEAQQxBAECAQaBAjEEIQaRBCED4QRBCHD4MPhw9qEIgPiA9qEEcQAxBrEEUQRhBrEAMQbBApEEoQJhAnEG0QbhAmEG0QbRAnEG8QKRBwEHEQKRBxEHIQcBApEGwQKRByEEwQJxBNEG8QLBBMEHMQTRB0EG8QTRAwEHQQdBAwEHUQLBBzEDEQcxB2EDEQdRAwEE4QMRB2EFAQMhB3EAgQeBBXEAgQeRBSEFEQeRB6EFIQVxAJEAgQURBTEFcQVhBSEHoQUxBYEFcQWBBTEFkQWBBZEAoQVhB7EFoQWRB8EAoQWRBbEH0QWhB7EFsQWxB7EH4QWRB9EHwQfhB9EFsQfBB/EAwQChB8EAwQDBB/EA0QMxCAEDQQgBCBEDQQNBCBEBQQgRCCEBQQXxBdEBEQghA6EBQQORCDEF8QORCEEIMQhBA5EBgQYRCFEGAQYBCFEPgPYhA6EIYQhBAYEPcPYxCEEPcPhRBjEPgPhxAbEGQQGxCHEBwQHBCIEB0QwA+JEP0P/Q+KEDwQihD9D4kQixA9EIwQPRA8EIwQjRA9EIsQPRCNEGYQZhCNEI4QZhCOED8QQRBoEEQQ0Q9oEEEQIxBoENEPjhCPED8QZxBDEJAQPxCPED4QQhCREGgQQhBpEJEQjxBpED4Qhw9EEGoQkhCGD0UQaxCTEEUQRhCUEGsQlBBGEEcQlBCTEGsQlRBuEJYQlhBuEG0QlhBtEJcQbRCYEJcQJhBuEEsQbRBvEJkQmhByEJsQcxBMEJoQTBByEJoQcxCaEJwQbxB0EJkQmRB0EJ0QdBB1EJ0QcxCcEHYQdRCeEJ0QdRBOEJ4QUBB2EJ8QMhCgEHcQThBPEJ8QnxBPEFAQCBB3EHgQeRChEHoQohB6EKEQeBB5EFEQeBBREFcQehCiEFYQohCjEFYQVhCjEHsQoxCkEHsQpBB+EHsQpRB+EKQQpRB9EH4QfBCmEH8QfRCmEHwQpRCmEH0QpxCAEDMQqBBeEBIQXRBfEKkQFhBeEGEQgxCpEF8QXhCqEGEQhBCrEIMQhRBhEKoQhBBjEKsQhxCIEBwQrBCMEDwQixCMEK0QixCuEI0QjRCuEI4QaBCvEEQQQxCwELEQQxCxEJAQJBCwEEMQshCwECQQJRCyECQQsxBHEGoQRRC0EJIQtBBFEJMQRxCzEJQQkxC1ELQQsxC2EJQQkxC3ELUQlBC3EJMQlBC2ELcQbhCVELgQbhC4ELkQbhC5EEsQmxByELoQuhByEHEQuhBxELsQmBBtELwQmBC8EL0QvBBtEJkQmxC+EL0QmxC9ELwQuRC/EEsQmxC8EJoQSxC/ECoQvBCZEJwQnBCZEJ0QmhC8EJwQnBCdEJ8QnxCdEJ4QnBCfEHYQnxCeEE4QeRDAEKEQeRDBEMAQoRDAEMIQwhCiEKEQwxB4EHcQeBDDEMEQeBDBEHkQoxCiEMIQxBClEKQQxRDGEMcQyBDGEKYQphDFEH8QphDGEMUQfxDFEA0QgRDJEIIQXRCpEMoQyxCCEMkQghDLEDoQyxCGEDoQzBCpEIMQzRCFEKoQqxBjEM0QzRBjEIUQzhDPEGIQYhDPEGQQzxCHEGQQ0BCHEM8QhxDQEIgQHRDRENIQ+w8dENIQ0hD8D/sP/A/SEGUQZRCJEMAPrRDTEIsQ0xCuEIsQjhCuENQQ1RCOENQQaBDWEK8QjhDVEI8Q1RDXEI8QsRCwENgQaBDZENYQkRDZEGgQaRCPENcQhg+SECUQsxDaENsQsxDbELYQtBC1ENwQtRC3ENwQ3RC6EN4QuhDdEL4QuhC+EJsQ3xC6ELsQvxDgECoQ4BAuECoQMhAuEKAQdxDhEMMQwRDiEMAQwxDjEMEQ4hDBEOMQoxDCEOIQ5BDDEOEQ4xDDEOQQxhDjEOQQ5RCkEKMQxhDkEMcQxhDIEOMQxxDmEMUQyBClEMQQxRDmEOcQpRDIEKYQxRDnEA0QDRDnEBAQ5xDoEBAQpxDpEOoQ6BBcEBAQ6hCAEKcQpxDrEOkQyRCBEOoQgRCAEOoQ6xCnEDMQyhDrEF0Q6xAzEF0QEhA1EKgQzBDKEKkQqxDMEIMQ7BDMEKsQqxDNEOwQhhDOEGIQ0BDtEIgQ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ixEpESgRjxHgEL8QkBGLESgRXREqEVwRKBErEWERkBEoEWERZhFdEVwRYxGQEWERYBGQEWMRoBBgES0RXRFmES4RYBFjEWQRYBFkEWgRZBFpEWgRZRGRETIRaRFkEZIRkhFkEWcRkhFnEWsRNBFqEWwRahGTEWwRbRE1EQsRaRFuEQkROhE3EZQRcBGVEW8RlhFxEZcRcxFxET8RlxFxEXMRQBGXEXMRPBGXEUARlBGXETwROhGUETwRbxGVEXIRdBGYEUMRQxGYERcRmRFHEUYRdxF2EZoReBF9EZsReBGbEXkRfRGcEZsReRGdEXoRehGdEX4RGhFHEXsRSxF7EZwRSxGcEX0RRxGeEXsRmRGeEUcRdhGAEZ8RShGAEXYRhRGGEaARSxF9ESERmRGhEZ4RghGgEYYRfxGiEYMRfxGjEaIRfhGjEX8RpBGcEXsRnhGkEXsRgBGBEYURpBGeEaUR9BB/EYQRpRGeEaERphGnEagRqREAEYcRpxGmEaoRqxGOEY0RpxGqEYwRpxGMEYsRjxGsEa0RjxGtEa4RrBGPEQARrBEAEakRpxGLEZARrxGnEZARrhFeEY8RjxFeEeAQXxGvEZARXhGvEV8RXxGQEWARkRFqETIRahGwEZMRNRFtEbERNRGxEWsRaxGyEZIRsRGyEWsRkhGyEWkRsxGTEbARbBGxEW0RkxGxEWwRaRGyEW4RtBGTEbMRsRGTEbQRshG1EW4RbhG1EegQthGxEbQR6BC1EVwQNxG1EbcRtRE3EVwQcBG4EZURcBE7EbgRlhG4ETsRlhGUEbcRNxG3EZQRlhE7EXERlBGWEZcRlRG5EXIRdBFyEboRuhFyEbkRuhGYEXQRFxGYEUQRRhFFEbsReRGbEbwRmRFGEbsRdhGfEb0RdhG9EZoRvhG/EYMRvhGDEaIRwBG+EaIRmxGcEcERoBHCEYURgxG/EYIRoxHDEcARoxHAEaIRwxF+EZ0RnxGAEcIRwxGjEX4RmRHEEaERgBGFEcIRnBGkEcERwRGkEcURxBHGEaERpBGlEcURoRHGEaURpRHHEcURxhHHEaURqBGnEcgRyRGuEcoRyhGuEa0RyBGnEa8RyBGvEcsRrhHJEcsRrhHLEa8RrhGvEV4RjhHMEVwRXBHMEWYRZhHMEWURzBHNEWURZRHNEZERsBFqEZERzhGzEbARthGyEbERtxGyEbYRshG3EbURtBHPEbgRtBG4EbYRuBHPEZURthG4EZYRtxG2EZYRlRHPEbkR0BHREZgRRBGYEdERRBHSEUURuxFFEdIR0xGgEdQR1BGgEb8R1BG/EdURvxG+EdURvhHAEdYRmxHXEbwR2BHZEdoR0xHZEcIRghG/EaAR2xHWEcAR2xGdEbwRnRF5EbwR1xGbEdwRmRG7EcQRuxHdEcQR2RHYEb0R2RG9EZ8RwhHZEZ8R2xHAEcMRnRHbEcMR3BGbEcERoBHTEcIRwRHFEdwR3BHFEd4RxBHdEcYR3RHfEcYRxxHeEcURxxHGEd8RjhGrEeARjhHgEeER4RHiEY4RjhHiEcwR4hHjEcwRzRHMEeMRzRHkEZER5BHOEZERkRHOEbARsxHOEbQRtBHlEc8RzhHlEbQRzxHmEbkRuRHmEecRuRHnEboRuhHnEZgR5xHQEZgR6BHpEeoR6xHpEegR0RHSEUQR1BHVEewR2hHZEe0R2hHtEe4R0xHtEdkR0xHUEe0R1hHVEb4R1hHvEdUR1hHbEfAR1hHwEe8R2xG8EfAR1xHcEfER3RHxEfIR8RHcEd4R8hHxEd4R3RHyEd8R3hHHEfIR3xHyEccR8xH0EfUR9RH0EeER9RHhEfYR9hHhEeAR9xH4EfkR9BH4EfoR4RH0EfoR+hH4EfcR4RH6EeIR4hH6EfsR+xH6EfcR4hH7EfwR4hH8EeMR/RH8Ef4R4xH8Ef0R/xHjEf0R4xH/Ec0R5BHNEf8R5BEAEgESzhHkEQESAhIBEgASARLlEc4R5REDEs8RzxEDEuYRAxIEEuYRBRLmEQQSBhIHEggSBhIIEgkSCRIKEgYS6RHrEQcS6xEIEgcSCRIIEgsSCxIIEusRDBINEg4SDxIQEg4SDxIOEg0SEBIPEhESEBIREhISBxITEuoRBxLqEekRDRIMEhQSCxLrEegR0BHnERUSFhLQERUSDxINEhcSDRIUEhgSDRIYEhcSDxIXEhkSERIPEhkSGhITEhsSExIaEuoR6hEaEhwS6BHqERwSHRLoERwSFxIeEhkSGRIfEhES0RHQESASIRIZEh4SHxIZEiESIhIjEiQS7REjEiIS7REiEu4R1BEjEu0R1BHsESMS1RHvEewRvBElEvAR1xElErwRJRLXESYSJhK7EScS0hEnErsRJhLXEfERuxEmEt0R3REmEvERKBL0EfMRKRIqEvQRKRL0ESgSKxL0ESoSKxL4EfQR+RH4ESsS+REsEvcRLRL3ESwSLRL7EfcR/BEuEv4RLxL+ES4S/hEvEjASMBL9Ef4RMBL/Ef0RMRL/ETAS/xExEjISMxLkETIS5BH/ETISABIzEjQS5BEzEgASNRIAEjQSABI1EgISAhI2EgESNhLlEQESAxI2EjcS5RE2EgMSNxI4EgMSAxI4EjkSAxI5EgQSBRI6EuYR5hE6EucRBhIKEjsSChIVEjoSOhIVEucRPBI9Ej4SPxI9EjwSChIJEhUSCRILEhUSQBJBEj0SQBI9Ej8SQRJAEhISQRISEhESFRILEhYSQhIXEhgSERIfEkESQRIfEkMSHRILEugRHRJEEgsSFhILEkQSRRIXEkISFxJFEkYSFxJGEh4SIBLQERYSGhIbEkcSGhJHEhwSHRIcEkgSRxIbEkkSSBIcEkcSShLRESAS0RFKEtIR7BFLEkwSJBIjEk0S7BFMEiMS7xFLEuwRThJLEu8R8BFOEu8RJRJOEvARJRJPEk4SJhJPEiUSJhInEk8SKxJQElESKxJREvkR+RFREiwSLRIsElIS+xEtEvwRLRJTEvwR/BFTEi4SVBIwEi8SVRIwElQSMRIwElUSNBJWElcSNBIzElYSNBJXEjUSVxJYEjUSWRI1ElgSNRI2EgISNhI1ElkSWhI2ElkSNhJaEjcSNxJbEjgSOBJcEjkSBBI5ElwSBBJcEl0SXRIFEgQSBhI7El4SXxIHEgYSExIHEmASYRJBEkMSYhIhEh4SYhIeEkYSIRJjEh8SYxJDEh8SSRIbEmQSSBJlEh0SHRJlEkQSFhJEEmUSIBIWEmUSIRJiEmYSIRJmEmcSZxJmEmgSYxIhEmcSSRJpEkcSRxJpEkgSaRJlEkgSZxJqEmMSSRJkEmsSbBJtEm4SbxJqEmwSbxJsEnAScRJyEnMSShInEtIRTBJuEiMSbBJuEkwSbBJMEnAScBJLEnEScBJMEksSchJxEksSThJyEksSTxJyEk4SdBJyEk8SJxJ0Ek8SbhJ1Ek0SbhJNEiMSKhJQEisSUxItElISUxJ2Ei4SLhJ2Ei8SdhJUEi8SdxIzEjISVhIzEncSNxJaElsSeBI4ElsSOBJ4ElwSeBJ5ElwSehIFEl0SehJ7EgUSBRJ7EjoSexJ8EjoSfRI6EnwSChJ+EjsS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0RL7EgET5xIQE/wS/xL+EhETABMSE/4SExMSEwATEBPnEv0SExMAE9YSARPXEmAS6BLqEhQTAxMVEwQTBBMWE+oS6hIWExQTBBMVExYTFxMGEwgTBhMXExgTBhMYExkTChMGExkTGRMaEwoTGhPxEgoTGxPxEhoT8RIbEwsTHBMLExsTHBMMEwsTDRMdE/cS9xIdEw4THRMeEw4TDhMeE/kSHhMfE/kS+RIfE/oSHxMgE/oSIRP7EiIT+xL8EiITEBMjEyITEBMiE/wS/hISEyQTEBP9EiUTJhMkEycT/hIkEyYT/hImExETEhMoEyQTKRMjExAT1hIqExMTKhPWEr4SKRMQEyUTAhMrE78SvxIrEwMTKxMsEwMT6BIUEy0TAxMsExUTLhMvExkTLxMaExkTDBMwEw0TMBMdEw0T+hIgEw8TDxMgEzET/RIPEzET/RIxEzIT+xIhEwETIRMzEwETMhMlE/0SKBMSExMT1xIBEzQTNBMBEzMTNRMhEyITJBMoEzYTJBM2EzcTJxMkEzcTIxMpEzgTKRM5EzgTvhLoEi0TFhM6ExQTFhMVEzoTOxMuEzwTPBMuExkTPBMZExgTMBM9Ex0THRM9Ex4TIRM1EzMTKBM+Ez8TPhMoExMTNhMoE0ATPxNBE0ATPxNAEygTPhMTEyoT1xI0E0ITIhNDEzUTQxMiEyMTOBM5E0QTOBNEEyMTIxNEE0MTRRNEEzkTJRM5EykTRRM5EyUTvhJGEyoTQhMCE9cSvhItE0YTLRMUE0cTLBNIExUTOhMVE0gTLhM7E0kTLhNJE0oTLhNKE0sTLhNLEy8TSxNMEy8TTBNNEy8TLxNNExoTGhNOExsTTRNOExoTThNPExsTHBMbE08THBNPEwwTUBMME08TDBNQEzATUBNREzATURM9EzATPRMfEx4THxNSEyATUhNTEyATIBNTEzETVBM0EzMTMxM1E1UTVRM1E0MTRRMlEzITVhNHExQTSBNXEzoTFBM6E1YTVxNWEzoTWBNLE0oTSxNYE1kTSxNZE1oTWhNbE1wTXBNME1oTWhNME0sTXRNME1wTTBNdE00TXRNeE00TTRNeE04TXhNfE04TYBNOE18TTxNOE2ATYBNhE08TUBNPE2ETURNQE2ETYhNRE2ETYxM9E1ETUhM9E2MTPRNSEx8TMRNTE2QTMhMxE2QTZRM/E2YTZRNmE2cTPxNlE0ETZhM/Ez4TVBNoEzQTVRNpE1QTVRNUEzMTQxNqE1UTMhNqE0QTMhNEE0UTNBNoE0ITRBNqE0MTaxM+EyoTAhNsEysTLRNHE20TVxNuE28TSBNuE1cTbxNHE1YTVhNXE28TcBNxE3ITcRNzE1oTcRNaE1kTcRNZE3ITdBN1E3MTWhNzE3UTWxN1E3YTWhN1E1sTdxNbE3YTWxN3E1wTdxN4E1wTeRNcE3gTXRNcE3kTeRN6E3sTXRN5E3sTehN8E3sTXhN7E3wTfBN9E14TXRN7E14TfRNfE14TfhNfE30TfhN/E4ATfhOAE18TXxOAE2ATgBN/E4ETghOAE4ETYBOAE4ITYBOCE2ETYROCE4MTYRODE4QThROGE4QTYROEE2ITYhOEE4YTYhNjE1ETYhOGE4cTYhOHE2MTiBNSE2MTUhOIE1MTiRNpE4oTaROJE1QTihNpE2oTZBOKE2oTMhNkE2oTiRNoE1QTahNpE1UTbBMCE0ITKxOLEywTbRNHE4wTLBOLE0gTixONE0gTjhNuE40TjRNuE0gTjBNHE44TbhOOE28TRxNvE44TjxNxE3ATkBORE3ETkBNxE48TkRNzE3ETdRN0E5ITdROSE3YTeBOTE3kTkxN6E3kTgRN/E5QTfhOVE38TgROWE4ITlhOXE4ITghOXE4MTlxOYE4MTgxOYE4QTmBOFE4QThROZE4YTmhOGE5kThxOGE5oThxOIE2MTiBObE1MTUxObE5wTihOdE4kTnROKE54TnhNkE1MTnhNTE5wTnhOKE2QTZxNmE58TPhNrE2YTKhNGE2sTjhOgE4wTjBOgE6ETjhONE6ATdhOiE3cTeBN3E6MTeBOjE5MToxOkE5MTpBOlE5MTehOTE6UTehOmE3wTpROmE3oTfBOmE30TfxOVE5QTlBOVE6cTlBOoE4ETgROoE5YTqROWE6gTqhOWE6kTlhOqE5cTmBOXE6oThROYE6sThROrE5kTqxOsE5kThxOaE60TrROIE4cTmxOIE60TnxNmE64TRhMtE20TbROME6ETixOvE40TjROvE6ATcxOwE7ETdBNzE7ETsBNzE5ETdBOxE5ITkhOyE3YTdhOyE6IToxN3E6ITsxOlE6QTtBN+E30TtBOVE34TtROVE7QTlBOnE6gTthOYE6oTmBO2E6sTmROsE5oTnhO3E50TRhO4E2sTbBO5EysTKxO5E4sTixO6E68ToROgE7sTuxOgE68TohO8E6MTpROzE70TpRO9E6YTpxOVE7UTthO+E6sTvhOsE6sTrBO/E5oTvxOtE5oTwBOtE78TmxPBE5wTrhNmE8ITnRPDE4kTnRO3E8MTiRPDE2gTaxPEE8ITaxPCE2YTQhNoE8UTQhPGE2wTRhNtE7gTbBPGE7kTbROhE8cTuRO6E4sTyBPHE6EToRO7E8gTrxPJE8oTuxOvE8oTyROvE7oTuxPKE8gTyxORE5ATzBPNE5ETzBORE8sTzROwE5ETkhOxE84TkhPOE7ITshPPE6ITohPPE7wToxO8E6QTsxOkE7wTvRPQE6YTphPQE9ETfROmE9ET0RO0E30TqBPSE6kTqhOpE9MT0xOpE9ITthOqE9MTthPTE9QTthPUE74TxRNoE8MTxhNCE8UT1RPHE8gT1hPVE8oTyhPVE8gTyRPWE8oTsRPXE84T1xOxE7ATzhPPE7IT2BOzE7wT2BO9E7MT2RO0E9ETpxPaE6gTqBPaE9ITvhPbE6wTrBPbE78TrRPAE5sTwBPBE5sTnBPcE54TnhPcE7cTwxPdE8UTuBPeE2sTbRPHE98TuRPgE7oTxxPVE98TuhPgE8kT4BPhE8kT1RPWE98T1hPJE+ET4hO9E9gTvRPiE9ATtBPZE7UT0hPaE+MT1BPTE+QT0xPSE+QT5RPUE+QT1BPlE74T2xO+E+UTwRPcE5wT5hPFE90TaxPnE+gTaxPoE8QT6RPGE8UT6RPFE+YTxhPpE7kTbRPfE7gT6hPrE98T6hPfE9YT7BPWE+ET7RPNE8wT7hOwE80T7hPNE+0TzhPvE88TzxPvE7wTvBPvE9gT0BPZE9ET2RPwE7UTtRPxE6cT8BPxE7UT8RPyE6cTpxPyE9oT8hPzE9oT2hPzE+MT0hPjE+QTwRP0E9wTwxO3E/UT9RPdE8MT6BPnE/YT6RP3E7kTuBPfE+sTuRP3E+AT9xP4E+AT4BP4E+ET4RP4E+wT+RPrE+oT1hP5E+oT+RPWE+wTsBPuE/oTsBP6E/sT1xOwE/sT1xP8E84T+xP8E9cT/BP7E/0T/BP+E+8TzhP8E+8T/RP/E/4T/hPYE+8T/xPYE/4T/xMAFNgTABTQE+ITABTiE9gTARTQEwAU2RPQEwEU2RMBFPAT8BMBFAIU8RPwEwMU8BMCFAMU8hPxEwQUBBTxEwMU8xPyEwQUBRTzEwMU4xPzEwUU4xMFFOQT5BMFFOUTBRQGFOUT2xPlEwYUBhS/E9sTvxMGFAcUBxTAE78TwRPAEwgUCBTAEwcUwRMIFPQT9BMJFNwT3BMJFLcTChTdE/UT3RMKFOYTaxMLFOcT3hMLFGsT+BMMFOwT7BMMFPkTDRTrE/kTDhQPFBAUERQPFA4UEBQPFPsTEBT7E/oTDxT9E/sT/BP9E/4TAhQSFAMUBBQDFPMTEhQFFAMUExQFFBIUFBQFFBMUBRQUFAYUFBQHFAYUBxQUFBUUBxQVFAgUFRQWFAgU9BMIFBcUCRT0ExcU9hPnExgU9RMZFAoUGRT1ExoU9RO3ExoUCRQaFLcT5hMKFBsU5xMLFBwU5hMdFOkT3hO4Ex4UuBPrEx4U9xMfFPgTHhTrEw0UHxQMFPgTDBQgFPkTIBQNFPkTIRQiFCMUDxQRFCIUDxQiFCEU/RMPFCQUDxQhFCQUJBQlFP0T/RMlFP8TJRQmFAAUJRQAFP8TABQmFAEUJxQBFCYUJxQCFAEUAhQnFBIUKBQTFBIUExQVFBQUFRQTFCkUFRQpFBYUFhQqFAgUCBQqFBcUFxQrFAkUCRQrFBoUGRQsFAoUGRQaFC0UGhQuFC0ULhQaFCsULxQLFN4THRTmExsUHhQNFDAUHxQxFAwUDRQgFDAUMhQhFCMUMxQhFDIUMxQyFDQUIRQzFCQUNRQnFCYUNhQSFCcUEhQ2FCgUKBQ3FBMUNxQpFBMUFhQ4FCoUKhQ5FBcUFxQ6FCsUFxQ5FDoUOxQ8FD0UOxQ9FBgUOxQYFOcTHBQ7FOcTLBQbFAoULBQZFC0UKxQ6FC4UOhQ+FC4UCxQ/FBwUQBQsFC0ULhQ+FEEUCxQvFD8UQhQtFC4UQRRCFC4UQxQdFBsU3hNEFC8U6RMdFPcTIBRFFDAUDBQxFCAUIBQxFEUUJBQzFEYUJBRGFCUUNRRHFCcUJxRHFDYUKRRIFBYUSBQ4FBYUKhQ4FDkUPBQ7FEkUShQ7FBwUOhRLFD4USRQ7FEoUSRRKFEwUHBQ/FEoUGxRNFEMULBROFBsUThRNFBsUQBQtFEIUTxQvFEQUHhQwFFAUUBQwFFEUHxRSFDEURRRRFDAUUxRUFFUUMxQ0FFUUMxRVFFQUVBRWFDMUMxRWFEYURhRXFCUUVxQmFCUUVxQ1FCYUNhRYFCgUKBRYFDcUWBRZFDcUNxRZFCkUSBQpFFkUOBRIFFoUSxRbFFwUSxQ6FFsUXRRLFFwUXRReFEsUSxReFD4UPxRfFEoUYBRhFEwUYBRMFEoULxRfFD8UPhReFEEUXhRiFEEUQBROFCwUQBRCFGMUQhRBFGMUQRRiFGMU3hMeFGQUHRRlFPcTHhRQFGQU9xNlFB8UZRRSFB8URRQxFGYUZhQxFFIURRRnFFEUUhRoFGYUZhRnFEUUVBRTFGkUVhRqFEYUahRrFEYURhRrFFcUbBRXFGsUbRRuFFcUbhQ1FFcUNhRHFG8UcBQ2FG8UWBQ2FHAUWBRxFFkUchRZFHEUWRRyFHMUSBRZFHMUSBRzFFoUOhQ5FHQUXBR1FF0UdRReFF0UShRfFGAUYhReFHUUQxRNFHYUThR3FE0UYBR4FGEUThR5FHcUQBR6FHkUQBR5FE4UYhR7FGMUehRAFGMUehRjFHsU3hNkFEQUUBRRFHwUURRnFHwUZhRoFH0UZhR9FGcUfhRUFGkUfxRUFH4UfxR+FIAUVhRUFH8UgRRWFIIUghRWFH8UahRWFIMUVhSBFIMUhBSFFGsUhBRrFIMUgxRrFGoUbBRrFIUUbBRtFFcUbRRsFIYUhxRuFIYUhhRuFG0UiBRuFIcUbhSIFDUUiBRHFDUURxSIFG8UiRRvFIoUihRvFIgUbxSJFIsUbxSLFHAUcBSLFIwUcBSMFFgUcRRYFIwUjRRxFIwUchSNFI4UcRSNFHIUORSPFHQUORQ4FI8UOhR0FFsUWxR0FJAUXBRbFJAUTRR3FHYUeBRgFJEUYhSSFHsUkxQdFEMUehSUFHkUlBR6FHsUZBRQFJUUZRSWFFIUlRRQFHwUlxRoFJYUaBRSFJYUmBR8FGcUlxSYFGgUmBRnFH0UaBSYFH0UgRSCFJkUgRSZFIMUmRSEFIMUhBSaFIUUmhSbFIUUhRSbFGwUbBSbFJwUnBSGFGwUnBSdFIYUhxSGFJ0UhxSdFJ4UhxSeFJ8UnxSIFIcUihSIFJ8UiRSgFIsUixSgFIwUoBShFIwUohSMFKEUjRSMFKIUjhSNFKMUjhSkFHIUpBRzFHIUpBSlFHMUcxSlFFoUjxRaFKUUWhSPFDgUXBSQFKYUXBSmFHUUYhR1FKYUYhSmFJIUXxSnFGAULxSnFF8UdxSoFHYUdhSoFKkUdxSqFKgUdxR5FKoUYBSnFKsUYBSrFJEUqxSnFKwUQxR2FJMUqhR5FJQUHRSTFGUUkxStFGUUZRStFJYUfBSuFJUUfBSYFK4UrxSwFH8UrxR/FIAUsBSCFH8UmhSEFLEUmhSyFJsUmxSyFJwUshSzFJwUoBS0FKEUtBSiFKEUoxS1FI4UpBSOFLUUthSPFLcUtxSPFKUUuBSPFLYUuBR0FI8UdBS4FJAUkBS4FKYUqBS5FKkUqBSqFLoUuhSqFLsUvBS9FKwUvBSsFKcUTxSnFC8UvhR7FJIUdhSpFJMUvhSqFJQUexS+FJQUrRS/FJYUlxTAFJgUvxSXFJYUwBSXFL8UwRSCFLAUghTCFJkUwhSCFMEUmRTDFIQUsRSyFJoUsxTEFJwUnBTEFJ0UxBTFFJ0UnRTFFJ4UihTGFIkUihTHFMYUxxSKFJ8UoBTIFLQUyRSNFKIUjRTJFKMUpRSkFMoUpRTKFLcUphS4FMsUzBSmFMsUphTMFJIUuxTNFLkUvBSnFM4UuRS6FLsUvBTPFL0UuRSoFLoUqhS+FLsUzBS+FJIUpxRPFM4U0BRPFEQUmBTRFK4UmBTAFNEUwxSxFIQU0hSyFLEU0hSzFLIUsxTSFMQUxRTTFJ4UoBSJFNQUoBTUFMgUohS0FMkU1RS7FNYU1hS7FMwU1hTMFMsUvBTXFM8U1xS8FNgU1RTNFLsUvhTMFLsU2BS8FM4U2BTOFNkUZBSVFNoUlRSuFNoU2hSuFNsU0RTbFK4UmRTcFMMU3RTSFLEUiRTeFNQU3hSJFMYUtRTKFKQU1RTWFN8U1hTgFN8U1hTLFOAU4RRPFNAU2hTbFOIU4xTbFNEU4xTRFMAU5BTjFMAUsBSvFOUUsBTlFOYU5xTmFOUUsBTmFMEU5hToFMEU6BTCFMEU3BTpFMMUwxTpFLEU6RTdFLEU0hTdFOoU6xTSFOoU0hTrFMQU6xTsFMQU7BTFFMQUtBTIFO0U7RTJFLQUyRTuFO8UyRTvFKMU7xTwFKMUyhTxFLcU8RTyFLcUtxTyFLYUuBTzFMsU1RTfFPQUyxTzFOAU9BTNFNUU2RTOFPUUuRT2FKkU4RTOFE8U9xTQFEQURBRkFPcU9xRkFNoUrRT4FL8U2hTiFPkU2xTjFOIUvxT4FMAU5BTAFPgU4hTjFPoU+hTjFOQU5hT7FOgUmRTCFNwU7RTuFMkUoxTwFPwUtRSjFPwUyhS1FPwUuRTNFPYUkxSpFP0U+RTiFP4U/hTiFPoU/xT+FPoU5BT/FPoUABXdFOkU7BTTFMUUnhQBFZ8UnxQBFccU3hTGFAIVxhTHFAIV1BTeFAMV1BQDFcgUAxXtFMgUBBXuFO0U7hQEFe8U7xQFFfAUthTzFLgU3xQGFfQU3xTgFAYVzRQHFfYUBxXNFPQUzhQIFQkVzhQJFfUUCBXOFOEU9xTaFAoV2hT5FAoVCxX5FP4UDBUNFfgUDhULFf4UDhXkFA0V5BT4FA0V/xQOFf4U5BQOFf8UDxX7FOYUDxXmFOcUEBURFRIVExUUFREVExURFRAV3BQAFekUABUVFeoU6hTdFAAV6hQVFesUFRUWFesU7BQWFRcV7BTrFBYV7BQXFdMUGBWeFNMUnhQYFQEVARUCFccUBBUZFe8UGRUFFe8U/BQaFRsV/BTwFBoV/BQcFfEUyhT8FPEU8hTzFLYU8hQdFfMUHhWpFPYUqRQeFf0UkxT9FK0UrRQMFfgU+RQLFQoVCxUOFR8VDRUfFQ4V+xQPFSAVIRUiFSMVExUhFSMVExUjFSQVFBUTFSQVJRUmFScVEBUSFSYVEBUmFSUVwhQoFdwUKBXCFOgUExUQFSkVKRUQFSoVKhUQFSUVKBUAFdwUIRUTFSsVKRUrFRMVLBUhFS0VKxUtFSEVLhUtFSsVLhUpFSoVLhUrFSkVLxUtFTAVLhUwFS0VFxUxFdMULhUyFTAVMRUYFdMUMxUvFTQVMBU0FS8VNRU0FTAVMhU1FTAVNhUzFTQVMhU3FTUVARU4FQIVORU2FTQVNRU5FTQVNxU6FTUVNRU7FTkVOxU1FToVAxU8Fe0UPBU9Fe0UPRUEFe0UBRUaFfAUGxUcFfwUPhU/FUAVQRVAFT8VQhU/FT4VQxVBFT8VQRUdFfIUHRVBFUMVQhVDFT8VQxVCFUQVQxVFFR0VRBVGFUMV4BRHFQYV4BTzFEcVSBXhFNAU/RQeFUkVSBX3FEoVSBXQFPcUrRT9FEsVTBVNFU4VShX3FAoVSxUMFa0UTBVPFU0VTxVQFU0VChULFVEVSxVSFQwVTxVMFVMVVBVVFVYVVBVWFVcVHxVYFQsVCxVYFVEVDRVZFR8VHxVZFVgVUhUNFQwVUhVZFQ0VUBVPFVoVWxVcFfsUWxX7FCAVXRVcFVsVXhVfFWAVYRViFVwVYRVcFWMVIhUhFWIVIhViFWEVZBUlFScVZRVmFWcVZhVoFWkVZhVpFWcVXhVmFWUVXhVlFV8V6BT7FFwVaBVmFWoVXhVrFWYVKBXoFGwVXBVsFegUaxVqFWYVXBViFWwVbBVtFSgVYhVtFWwVYhUhFSwVbhUqFSUVbRUAFSgVbRVvFQAVLBVtFWIVABVvFRUVcBVvFW0VcBVtFSwVKhVxFS4VcRUqFW4VbxVwFRYVFRVvFRYVcBVyFRYVFhVyFRcVLxUsFS0VMxUsFS8VcxUuFXEVFxVyFTEVchV0FTEVLhVzFTIVMhVzFXUVGBUxFXQVGBV0FXYVdxUzFXYVMxU2FXYVNxUyFXUVdhU4FQEVGBV2FQEVNhU4FXYVOBV4FQIVAxXeFDwVeBXeFAIVeBU8Fd4UORV5FTYVORU7FXkVeBU2FXkVOxV6FXkVOhV6FTsVBBU9FXsVfBV5FXoVBBV7FRkVGRV7FQUVexV9FQUVBRV9FRoVfhV/FXwVfhV8FYAVgRV+FYAVghV+FYEVgRVAFYIVgRU+FUAVHBWDFfEU8RSDFYQVhRWCFYQVghVAFYQVQhU+FYYV8RSEFfIU8hSEFUEVQRWEFUAVRRVDFUYVCBWHFQkV8xSIFUcViBXzFB0ViRVFFUYV4RSKFQgV9hQHFYsV9hSLFR4VThWMFUwV/RSNFUsV/RRJFY0VjhVNFY8VThVNFY4VkBVLFY0VkBWRFZIVkhWRFZMVkRWPFZMVTRWTFY8VUxVMFZQVlRVKFVEVURVKFQoVlhVLFZAVkhWWFZAVlxWSFZMVUBWXFZMVkxVNFVAVVRVUFZgVmRVVFZgVmRWYFZoVmxVVFZkVlRVVFZsVlhVSFUsVkhWXFZYVUxWcFU8VnRVVFZUVURVYFZUVWRVSFZ4VlhWeFVIVlxWeFZYVUBWfFZcVUBWgFZ8VoBVQFVoVVxVWFaEVohWjFaEVohWhFVYVpBWeFZcVnxWkFZcVWhVPFZwVWhWlFaAVYxVcFV0VaRVoFaYVJRVkFacVJRWnFagVXhWpFWsVaxWqFWoVqhVrFakVJRWoFasVbhUlFasVcBV3FXIVLBUzFXAVrBVzFa0VrRVzFXEVMxV3FXAVcxWsFXUVdxV0FXIVdxV2FXQVrhV1FawVNxV1Fa4VrxU3Fa4VNxWvFToVPBV4FbAVOBU2FXgVrxWxFToVPBWwFT0VexU9FbAVexWwFbIVeBWyFbAVeRWyFXgVehU6FbMVOhWxFbMVshV5FX8VfBV6FbQVtBV6FbMVshW1FXsVthW1FbIVfxW2FbIVeRV8FX8VexW1FX0VtBWAFXwVfRW1FbcVtxW1FbgVtRW2FbgVfxV+FbYVfhW4FbYVtxW4FYUVfRW5FRoVuRV9FbcVhRW4FYIVfhWCFbgVgBW6FYEVGhW5FRsVGxW5FRwVgRW6FT4VuhWGFT4VHBW7FYMVuxWFFYMVhRWEFYMVvBVCFYYVRBVCFbwVhxUIFb0V9BQGFb4ViBUdFUUVRBW/FUYVvhUHFfQURRXAFYgVRRWJFcAVihXBFb0VihW9FQgVRhXCFYkVwhVOFYkV4RTDFYoVjhXEFcAViRWOFcAVThWOFYkVwhWMFU4V4RRIFcMVxBWOFcUVxhXHFZkVxhWZFZoVyBXHFcYVShXJFUgVyhWNFUkVyhXLFZEVyxXMFZEVkRXFFY8VjhWPFcUVjBWUFUwVmxWZFccVyRVKFZsVyhWQFY0VkRWQFcoVShWVFZsVUxXNFZwVVhVVFZ0VnRWVFc4VlRVYFc4VohVWFc8VnRXPFVYVnhXQFVkVWRXQFVgVnhWkFdAVnxXRFaQVoBXRFZ8VoxWiFdIVpRXTFaAV0xWlFdQV1RVaFZwVpRVaFdUVphVoFdYV1xWpFV4V1xVeFWAVahWqFdgVahXYFdkVcRVuFdoVcRXaFa0VsxXbFbQV2xWAFbQVgBXcFboV2xXcFYAVuRW3FbsVhRW7FbcVuRW7FRwV3RW+FQYVRxXdFQYViBXeFUcVRxXeFd0VRBXfFb8VvBXfFUQViBXAFd4VRhW/FeAV4RXiFeMV4hXkFeMV5RXmFeIV5RXiFeEVwRWKFeYVwRXmFeUVBxW+FecVihXoFeYV6RXeFcAVBxXqFYsVBxXnFeoVixXqFesVxBXpFcAV7BXCFeAV4hXHFcgV4hXIFeQVxxXiFe0VwxXuFegVwxXoFYoVixXrFR4VwhXsFYwVxxXtFe4VwxXJFe4VwxVIFckVSRUeFcsV6xXLFR4VyxXrFcwVxBXFFe8VjBXsFZQV7hWbFccVyRWbFe4VyxXKFUkVkRXMFe8V7xXFFZEVlBXsFfAV8BVTFZQV8BXNFVMVzhVYFfEVnRXyFc8VzxXyFfMVzhXyFZ0V8RXyFc4VWBX0FfEV0BX0FVgV0BX1FfQV0BX2FfUVpBX2FdAVpBX3FfYV0RX3FaQV8xX4FdIV8xXSFaIV8xWiFc8V0RX5FfcVoBXTFdEV0RXTFfkVnBX6FdUVnBXNFfoV1BX7FdMV1BWlFfwVpRXVFfwV/BXVFf0V/BX+FdQV/xX+FfwVABb8Ff0V/xX8FQAWARaoFacVAhYDFqgVAhaoFQEWaBUEFtYVBBZoFWoVBBZqFdkVBRYGFgcWBxYGFqkVBxapFdcVqRUGFqoV2BWqFQgW2BUIFgkWqBUDFqsV2hVuFasVrRUKFqwVChYLFqwVrBULFq4VrhULFq8VrxUMFrEVsxWxFQ0WDRaxFQwWsxUNFtsV3BUOFroVhhW6FQ4WhhUOFrwV3hUPFt0VvxXfFeAVvhXdFecVDxbnFd0V3hXpFQ8W6RUQFg8WRhXgFcIV5hXtFeIV5hXoFe0V6xXqFREW5xURFuoVDxYRFucVEBYRFg8W6BXuFe0VEBbvFREW6RXvFRAW6RXEFe8VERbMFesV7xXMFREWEhbwFewV8BUTFs0V9RX2FRQWFRb2FRYW9hX3FRYWFhb3FfkV9BUXFvEVGBYXFvQVGBb0FfUVFRYUFvYV0xX7FfkV1RX6FRkW9RUaFhgWFBYaFvUVGxb7FdQVGRb9FdUVGxbUFRwW1BX+FRwWHRYcFv4VHhYcFh0W/hX/FR0WHRYfFh4WHxYgFiEWHxYdFiAWHRb/FSAWIBb/FSIWABYiFv8VBhYjFggWBhYFFiQWBhYkFiMWIxYkFiUWCBaqFQYWAxYmFqsVrRXaFScWChatFScWCxYoFq8VrxUoFgwWDRbcFdsV4BUpFuwV7BUpFhIWzRUTFvoVKhbyFSsW8hXxFSsW8xUsFi0W8xUtFvgVLhYsFvMV8hUqFvMVFxYrFvEVFRYWFi8WFhb5FS8WLxb5FfsVLRYsFjAWGhYUFjEW+xUyFi8WGBYzFhcWMxYYFhoWNBYyFvsVNBb7FRsWNBYbFjUWNhb9FRkWGxYcFjUW/RU2FgAWNhY3FgAWNRYcFjgWOBYcFh4WHxYhFjkWHxY5Fh4WIRYgFiIWIRYiFjkWORYiFjcWNxYiFgAWCBY6FgkWCBYjFjsWCBY7FjoWPBY9FgMWPBYDFgIWPRYmFgMW2hWrFT4WPharFSYWJxbaFT4WPxYKFicWPxYLFgoWPxYoFgsWDRYMFkAWQRYNFkAWQRbcFQ0WQhbcFUEW3BVCFg4WQhZDFg4WvBUOFkQWvBVEFt8V3xVEFkUW3xVFFuAV4BVFFikWKRZGFhIWEhYTFvAVExZHFvoV8xUqFi4WRxYZFvoVLBZIFkkWLBZJFjAWLBZKFkgWLhZKFiwWFxZLFisWFBZMFjEWLxYyFk0WRxZOFhkWTxZKFi4WKhZQFi4WUBZPFi4WURZQFioWMxZLFhcWFRZMFhQWUhYVFlMWLxZTFhUWNRZUFlUWNRZVFjQWNhYZFk4WGhZWFjMWGhYxFlYWVhYxFlcWWBYxFkwWWBZXFjEWNhZOFjcWVBY1FjgWWRZUFjgWWRY4FloWThZZFjcWNxZZFloWHhZaFjgWHhY5FloWNxZaFjkWWxY9FjwWXBY9FlsWXBZbFl0WXhZfFmAWXhZgFmEWIxZfFl4WIxZeFjsWYhYjFiUWPRZcFiYWYxYmFlwWJhZjFj4WPhZkFicWJxZkFj8WKBY/FmUWKBZmFgwWZhZAFgwWQRZnFkIWQxZoFg4WDhZoFkQWRBZpFkUWRRZpFikWaRZGFikWRhZqFmsWEhZGFmsWEhZrFmwWbBYTFhIWExZsFkcWSRZIFm0WShZuFkgWbxZwFk4WbxZOFkcWShZPFm4WbhZPFnEWKhYrFlEWLxZNFlMWNBZyFnMWVRZyFjQWcBZVFlkWWRZVFlQWdBZRFisWMxZ1FksWdRYzFlYWTBYVFlIWMhY0FnMWcBZZFk4WTxZ2FnEWUBZ2Fk8WdhZQFncWdxZQFlEWVxZ4FlYWTRYyFnkWMhZzFnkWUxZNFnkWehZcFnsWehZ7FnwWexZcFl0WfRZ+FiMWfRYjFmIWYxZcFnoWfxZjFnoWYxZ/Fj4WfxZkFj4WZBZ/FoAWZBaAFoEWZRaBFoIWZBaBFmUWZBZlFj8WZRaCFmYWZRZmFigWZhaCFoMWZhaDFkAWhBZAFoMWhBZBFkAWZxZBFoQWQxZnFoUWQxZCFmcWaBZDFoUWhhZoFoUWhxZEFmgWhxaIFmkWRBaHFmkWahZpFogWRhZpFmoWaxZqFokWRxZsFooWbxZHFooWchZVFosWVRZwFosWbxaLFnAWKxZLFnQWdBZLFnUWcRZ2FowWdxZRFnQWVhaNFnUWjhZSFo8WjxZSFlMWeRZzFpAWdxaMFnYWjBZ3FpEWdBaRFncWeBaNFlYWTBaOFlgWTBZSFo4WjxZTFpIWUxaTFpIWUxZ5FpMWlBZYFo4WeRaVFpMWeRaQFpUWeBZXFpYWVxZYFpYWehaXFpgWehaYFpkWehZ8FpcWmhabFpwWXxadFmAWfhZfFiMWfhadFl8WmRaeFnoWnhZ/FnoWfxaeFp8WfxafFoAWgBafFqAWoBaBFoAWoBahFoEWgRahFoIWoRaiFoIWgxaCFqIWoxaDFqIWpBaDFqMWgxakFoQWhBalFmcWpRamFmcWphanFmcWpxaFFmcWqBaFFqcWhRaoFoYWhxaGFqkWqhaHFqkWhhaHFmgWiBaqFqsWhxaqFogWrBaIFqsWiBasFmoWiRZqFqwWaxaJFq0WrRZsFmsWbBatFooWbxaKFq4WrxaLFrAWrhawFm8WsBaLFm8WSBaxFrIWSBayFm0WrxZyFosWSBZuFrEWcRazFm4Wcha0FnMWsxZxFowWdBZ1FrUWtRZ1FrYWdRaNFrYWkBZzFrQWkRa3FowWtRaRFnQWlBaOFrgWjhaPFrgWuRaRFrUWkha4Fo8WuRa3FpEWlha6FrsWlha7FngWWBaUFpYWkxa8FpIWvBa4FpIWkxaVFrwWuhaWFr0WlBa9FpYWuBa9FpQWvBa9FrgWuha9Fr4Wvxa+FrwWvha9FrwWmRaYFsAWmRbAFsEWwhZ+Fn0WwhZ9FsMWYRZgFpsWYRabFpoWnxbEFqAWoBbFFqEWxRaiFqEWpBbGFoQWpRaEFsYWqBbHFqkWqBapFoYWyBaqFqkWqhbIFqsWyBbJFqsWyRbKFqsWqxbKFqwWrBbKFokWyhbLFokWiRbLFq0WshaxFswWtBZyFq8WzRaQFrQWsxaMFrcWzha1FrYWzxaNFngW0BaQFs0WeBa7Fs8WkBbQFpUWuRbRFrcWzha5FrUWuRbOFtIW0Ra5FtMW0hbTFrkW1Ba7FroWvBaVFtUWlRbQFtUWvBbWFr8W1ha8FtUWuhbXFtQW1xa6Fr4W1xa+FtgW2Ra/FtYWvxbYFr4W2hbbFsEW2hbBFsAW3BbbFtoW3RbCFsMWYBbeFpsWmRbfFp4WnhbfFsQWnxaeFsQWxBbgFqAWoBbgFsUWxRbhFqIWoxaiFuEW4RbiFqMW4xalFsYWpRbjFqYWpxbkFqgW5BblFqgWqBblFscWqRbHFsgWyBbHFskWyhbJFuYW5hbLFsoWyxbnFq0WrxawFugWzBaxFukWzRa0Fq8WbhbqFrEWsxbqFm4Wsxa3FusWzha2FuwWthaNFuwWjRbPFuwWtxbRFusW7RbPFrsW0hbOFu4WuxbUFu0W0BbvFtUW0hbuFtMW1RbwFtYW8RbUFtcW1xbyFvEW2BbyFtcW2Ba/FvMW8xa/FtkW9Bb1FvYW9Rb0FpwW9RacFpsW9RabFt4WYBadFt4Wfhb3Fp0W9xZ+FsIWmRb4Ft8W4Bb5FsUWxRb5FuEW+Rb6FuEW+hbiFuEW4hb7FqMWoxb7FqQW+xb8FqQW/BbGFqQWxhb9FuMWxhb8Fv0Wphb+FqcWpxb+FuQWxxb/FskW/xbmFskWABfLFuYWARetFucW6BbNFq8WAhfNFugWsRbqFgMX6xbqFrMWAhfQFs0WzhbsFgQX7hbOFgQXBRcGF+0W0RbTFgcX7RbUFgUX7xbwFtUWBxfTFggX0xbuFggX8BYJF9YWCRfZFtYWChfzFtkWCxcMF/IW8hbYFgsX2BbzFgsXDRcLFw4X8xYPFwsXDxcOFwsXDxfzFgoXEBcRF9sWEBfbFtwW9hb1FhEX9hYRFxAX3hadFhIXwRYTF5kW3hYSF/UWmRYTF/gWxBYUF+AW4BYUF/kWFBcVF/kWFRf6FvkW+hYWF+IW/Bb7Fv0WFxcYF/0W/RYYF+MWGBcZF+MW4xYZF6YWphYZF/4W/xblFhoX/xbHFuUWGhfmFv8WGxcAF+YWHBcAFxsX5xYAFxwXyxYAF+cWrRYdF4oWihYdF64WHRceF64WHhcfF64WsRYDFyAXsRYgF+kWIBcDFyEX6xYiF+oWIxfQFgIXIxckF9AW0RYHF+sW7hYEFwgX0BYkF+8W7xYlF/AW1BbxFiYXJxcmF/EW2RYJFygX8hYnF/EW8hYMFycX2RYoFwoXCxcNFwwXChcpFw8XKRcOFw8XKhcrF8IWKhfCFt0W2xYTF8EWnRYsFxIX9xbCFisX3xYtF8QW3xb4Fi0XLRcUF8QW+hYVFxYXFhcuF+IW4hYuF/sWFxf7Fi4X/Rb7FhcXLxcwFxkXGRcwF/4WGhcxF+YW5hYxFxsXHBcyF+cW5xYyFwEXrRYBFx0X6BawFjMXHxewFq4W6hY0FwMXNRcCF+gWNhfrFgcX7BY3FwQXBBc3FzgXzxY3F+wWNxfPFu0WBhc3F+0WJBclF+8WBxcIFzkXBRfUFiYXJRc6F/AW8BY6FwkXChcoFzsXChc7FzwXChc8FykXDBcNFz0XDRc+Fz0XPBc+FykXDRcOFz4XKRc+Fw4XPxcrFyoXPxcqF0AX2xZBFxMXnRb3FiwX9RYSFxEXExdBF/gWQhf4FkEXLRf4FkIXLRdDFxQXLRdCF0MXQxdEFxQXFBdEFxUXRBdFFxUXFRdFFxYXRRdGF0cXFhdFFy4XLhdFF0cXRxcXFy4XGBcvFxkX/hYwF+QW5RbkFkgXGhflFkkX5RZIF0kXSRdIF0oXGhdJFzEXSRdLFzEXTBccFxsXMhccF0wXARdNFx0XHRdNFx4X6BYzFzUXsBYfFzMXAxdOF08XAxdPFyEX6hZQFzQX6hYiF1AXIhfrFjYXIxdRFyQXUhc4FzcXUhc3FwYXJBdRF1MXOBcIFwQXJBdTFyUXUxc6FyUXCRc6F1QXJxdVFyYXCRdUFygXKBdUFzsXJxcMF1YXOxdWFzwXPRdWFwwXPBdWFz0XPBc9Fz4XERdBF9sWVxdCF0EXWBdDF0IXWRdYF0IXWBdEF0MXWBdZF1oXRhdFF0QXWBdGF0QXWhdGF1gXWxdGF1oXRxdGF1sXRxdcFxcXFxdcFxgXGBdcFy8X5BYwF10X5BZdF14XXhdfF0gX5BZeF0gXXxdeF2AXSBdfF0oXShdfF2EXSxdJF0oXSxdMFzEXMRdMFxsXTBdiFzIXMhdjFwEXTRcBF2QXARdjF2QXZRdNF2YXTRdlFx4XZRdnFx4XHxdnFzMXZxcfFx4XNBdOFwMXAhc1F2gXaBcjFwIXaRciFzYXOBdSF2oXORc2FwcXORcIFzgXUxdrFzoXBRcmF1UXVBc6F2sXVBdsFzsXVRcnF20XbRcnF1YXERduF0EXbhcRF28XEhdvFxEXEhdwF28XEhcsF3AXcBcsF3EXchcrFz8XQRduF1cXQhdXF1kXcxdZF3QXWhdZF3MXdRdaF3MXWhd1F1sXRxd2F1wXWxd2F0cXXBd2F3cXXBd4Fy8Xdxd4F1wXeBcwFy8XeBd5FzAXXRcwF3kXXxdgF3oXehdhF18XYRd7F0oXShd7F0sXexdhF3wXexdiF0wXSxd7F0wXfRdiF3sXYhd9FzIXYxcyF30XZBdmF00XZxdlF34XTxdOF38XgBc1FzMXgReAFzMXZxeBFzMXfheBF2cXNReCF2gXgxc0F1AXIxdoF4QXaBeCF4QXUBciF4MXURcjF4QXNheFF2kXhRc4F2oXBhcFF1IXhheHF4gXiReGF4gXihdTF1EXNhc5F4UXOBeFFzkXixeIF4wXiReIF4sXihdrF1MXBRdVF40XjheNF1UXjBeNF44XixeMF44XaxeJF4sXbReOF1UXaxeLF1QXixeOF2wXbBeOF20XVBeLF2wXbBdtF1YXOxdsF1YXbhdvF48XKxeQF/cWKxdyF5EXKxeRF5AXjxeSF24XbheSF1cXVxeSF3QXVxd0F1kXdRd2F1sXdxd5F3gXXRd5F5MXXhddF5MXkxdgF14XYRd6F3wXlBd9F3sXfReUF2MXYxeUF2QXZBeVF2YXZRdmF5YXlxeYF5kXgBeaFzUXNReaF4IXgRebF4AXgxciF5wXIhdpF5wXahedF54XnRdqF1IXnxegF4cXhhefF4cXUReEF6EXjReiF1IXiBeHF4wXoReGF4kXihdRF6EXaReFF6MXoxeFF6QXnhekF4UXnheFF2oXjRdSFwUXhxeNF4wXiheJF2sXihehF4kXpRemF6cXqBdvF3AXqBdwF6kXcReqF6sXcRerF3AXcResF6oXLBetF3EX9xatFywX9xaQF60XrheQF5EXrheRF6YXrhemF6UXdBevF3MXcxewF3UXdRexF3YXdhexF7IXshd3F3YXehdgF5MXfBezF3sXexezF5QXZBeUF5UXlRe0F2YXZhe0F5YXlhd+F2UXfxdOF5cXfxeXF5kXmBeXF7UXThc0F7YXnRe3F7gXmheAF5sXthc0F4MXgxecF7YXtxedF6IXuReGF7oXuRe6F7sXuheCF7wXvBeCF5oXgRe9F5sXvReBF34XaRe4F5wXuheEF4IXnRe4F54XohedF1IXoBeiF4cXuheGF6EXhBe6F6EXoxe4F2kXnhe4F6MXhxeiF40Xmxe9F74XoxekF54XvxdvF6gXbxe/F8AXbxfAF8EXbxfBF48XqRdwF6sXcRetF8IXcRfCF6wXkBeuF8MXkBfDF60XjxfEF5IXxBfFF5IXxhfHF8gXyBfHF8kXyhfLF8wXzRfOF88XzhfNF9AX0RfSF8oXyBfJF9MX0RfKF9QX1RfWF9EX1xfYF9kX0RfUF9oX0RfaF9UX2xfcF90X2BfXF9sXdRewF7EX3hfaF9QX2BffF9kX2xfdF+AX2BfbF+AX4BffF9gX3hfhF9oX4hfjF90X4BfdF+MXshfkF3cXdxfkF3kX5BflF3kX5hfnF+gX6Rd5F+UXeRfpF5MX6hfrF+wXfBd6F+0XfBftF7MX6xfqF+4X7xfrF+4XlBfwF5UXlRfxF7QXthfyF/MX8he2F/QXfheWF/UX9heXF/MX8xeXF04X8xdOF7YXnBf0F7YXlxf2F/cXlxf3F7UX+Bf0F5wX+Rf0F/gXtxf4F7gXtxf5F/gXtxf6F/kXnxf7F6AX/Be7F7wXuBf4F5wXvBe7F7oXmhf9F7wXmhebF/0Xfhf+F70Xvhf9F5sX9xf2F/8Xvhe9FwAYvRcBGAAYARi9F/4XrRcCGMIXAhitF8MXjxfBFwMYjxcDGMQXxhcEGAUYdBeSF8UXBhgHGAgYCBgHGAkYxRevF3QXChgLGAwYBxgGGA0YDhgHGA0YzBcEGMYXChgEGMwXDxjOFxAYEBjOF9AXBhgRGA0YChjMF8sXCxgKGMsX0hcLGMsX0hcSGAsYDxgTGM8XzhcPGM8XDhgNGBQYxhfIF8wX0hfLF8oXExgSGBUYFRgSGNIXzxcTGBUYFhgNGBEYDRgWGBQYDhgUGBcYxxcYGMkX0hfRF9YXzxcVGBkYzRcaGNAXGBgbGMkXzBfIFxwY1BfMFxwYzBfUF8oXHRjSF9YXFRjSFx0YzxcZGNcXHhhzF68XGRgVGB0YzRfPF9cXcxceGLAXHxjJFxsY0xcgGMgXHBjIFyAYHRjWFyEY1xcZGNwX2RfNF9cX2RcaGM0XFBgWGCIYIhgXGBQYIxjJFx8Y0xfJFyMYIRjWF9UXGRgdGCQYJBgdGCEY3BcZGCQY2xfXF9wXGhjZFyUYJhgWGCcYIhgWGCYYKBgmGCcYIhgmGCkYIBgqGBwYKhjUFxwYJBghGCsY1BcqGN4XIRjVFywYKxghGCwY3BckGN0X3RckGCsY2RffFyUYKRgmGC0Y0xcjGC4Y3xcvGCUYLhgjGDAYMRggGNMXLBjVF9oXMhgmGCgYLRgmGDIYKhgzGN4XLBjaFzQYNBjaF+EXKxgsGDQYNRgrGDQY3RcrGOIX4hcrGDUYNhgvGN8X4Bc2GN8XLRgyGDcY5BeyFzgY0xcuGDkYORgxGNMX4RfeFzMY4BfjFzYYOhgvGDsYKBg6GDsYKBg7GDIYPBjhFzMYPRjiFzUY4hc9GOMXOxgvGD4YMhg7GD8YPxg7GOYXNxgyGD8YQBguGEEYORguGEAYQhgxGDkYNBjhFzwY4xc9GEMYOxg+GOcX5hc7GOcXORhAGEQYRBhCGDkYPRg1GEUYRhhHGDcY5Bc4GOUXNxg/GEYYQRhIGEAY6BfnF0kYShjmF+gXPxjmF0oYSxg/GEoYSxhGGD8YRBhAGEgYTBiTF+kXkxdMGHoXTRhOGE8YUBjsF1EYTxhOGFIYUxhUGFUYVBhTGFYYUBhXGOwX7BdXGOoX7BfrF1EYURjrF1gYUhhOGFkYWhhZGE4YUhhZGFsYVhhTGFwY7xdYGOsX7RddGLMXXhjqF18YWxhZGGAYYBhZGGEYXBhTGGIY6hdeGO4X7xfuF2MYZBhgGGEYZRhmGGcYXhhoGO4XYxjuF2gYsxddGJQXZBhhGGkYahhgGGQY8BeUF10YZBhpGGsYZxhmGGwYYxhoGG0YlRfwF/EXtBduGJYXnxe5F28YcBifF28Ybxi5F3EY8hf0F3IYchj0F/kXcxhyGPkX+hdzGPkXnxdwGPsXlhduGPUX8xd0GPYX+xf6F6AXuRefF4YXuxdxGLkXuxf8F3EYohf6F7cXoBf6F6IXvBf9F/wXfhf1F/4X9Rd1GP4X/Rd2GPwX9hd0GHcY9hd3GP8X/Re+F3YYdxh0GHgYdhi+F3kY/hd1GAEYdRh6GAEYABh5GL4Xexh8GH0Yfhh8GHsYfBjEFwMYfBgDGH0YxBd/GMUXBRgEGAwYgBjHF4EYxheCGMcXghiBGMcXBRiCGMYXDBgEGAoYgxgMGIQYhBiFGIYYgxiEGIYYBhiHGIgYhxgGGAgYBxiJGAkYihivF38YfxivF8UXCxiEGAwYEhiEGAsYhRiEGBIYhhiFGA8YDxgQGIsYBxgOGIkYhRgSGBMYDxiFGBMYixgQGNAXiBiLGIwYjBiLGNAXiBgRGAYYGBjHF4AYiBiMGBEYihiNGK8XjBjQFxoYjRgeGK8XjBgaGI4YERiMGI4YERgnGBYYERiOGCcYFxgiGI8YGhglGDoYjhgaGDoYIhgpGI8YHxgwGCMYLRiPGCkYsRewF5AYJxiOGCgYkRiSGC0YKBiOGDoYsheQGJMYsReQGLIXOhglGC8YkxiUGDgYsheTGDgYKhggGDEYLRg3GJUYkRgtGJUYMBhBGC4YKhgxGDMYNhg+GC8YMxgxGEIYMxhCGJYYlhg8GDMYNhjjF5cYlxjjF0MYPhg2GJcYlhg0GDwYNBhFGDUYRRhDGD0Y5xc+GJcYlRg3GEcYOBiYGOUXQhhEGJkYmhg0GJYYRRg0GJoYlxibGEkY5xeXGEkYmBicGOUXSBidGJ4YSBhBGJ0YSBifGEQYnxiZGEQYSRibGKAYoBibGKEYShjoF6IYShijGEsYRxhGGKQY5RecGOkXoBihGKUY6BdJGKAYohjoF6AYSxijGKYYRhhLGKYYpBhGGKYYpxhUGKgYqBhUGKkYqhirGFAYUBisGKoYUBhRGKwYTBitGHoXrhhOGE0YUhivGE8YVBhWGKkYsBixGLIYshhXGLAYUBirGFcYehetGO0XsxixGLQYtRixGLMYshixGLUYthhXGLIYURhYGKwYWhhOGK4YWxivGFIYtxi4GLkYtRi6GLIYuhi2GLIYVxhfGOoXtxhTGFUYXBipGFYYtRizGLsYvBi6GLUYvRjtF74YvRhdGO0XvxipGFwYZRi6GLwYWBjvF8AYwBjBGFgYYBjCGFsYUxi3GGIYZRi2GLoYWRhaGGEYZhhlGLwYXxi2GMMYXxjDGF4Y7xdjGMAYaRhaGMQYWhhpGGEYxRjCGGAYtxjGGGIYthhlGMcYxxhlGGcYwxi2GMcYwxhoGF4YahjFGGAYZhi8GMgYZhjIGMkYaBjDGMcYYxhtGMAYyhjwF10YaxhpGMQYyxhrGMQYbBhmGMkYzBhsGMkYZxhsGMcYaBjHGM0YzRjHGGwYaBjNGG0YZBhrGGoYaxjOGGoYbBjMGM8YbBjPGNAYzRhsGNAY0RhtGM0Y8RfSGLQX0hhuGLQX0xj7F3AYcxj6F9MY+xfTGPoX/BfUGHEY1Bj8F9UYdRj1F9YY/Bd2GNUYdRjWGNcY1Rh2GNgYdBjZGHgY2Bh2GHkYehh1GNcY2hjYGHkY1xjaGHoYehjaGAEYeRgAGNoYARjaGAAY2xh8GH4YxBd8GNwY3RjEF9wY3hjfGIEYghjgGIEY4BjeGIEYghjhGOAY3Rh/GMQX4RiCGAUY4hgFGAwYgRjfGIAYDBiDGOIYCBgJGOMYiRjkGAkY5RjkGIkY3xjmGOcY3xjnGIAYiBiHGOgYCBjjGIcY6RjqGOUYiRjpGOUY6xiKGH8YhhgPGOwYixjtGA8YixjoGO0YiBjoGIsYiRgOGOkYDhgXGOkY6xiNGIoYGBjuGO8Y7hgYGIAY7hiAGOcY6RgXGPAY8RiNGPIY8xgYGO8YGBjzGPQYGBj0GBsY8RgeGI0Y9RgeGPEYjxjwGBcYHhj1GLAXHxgbGPYYHxj2GPcY+BgfGPcY9RiQGLAXMBgfGPgYMBj4GPkYkhiPGC0Y9Rj6GJAYMBj5GPsYlBiSGJEY+hiSGJMYkxiSGJQYkBj6GJMY/BgwGPsYlBiRGJUYMBj8GP0YMBj9GEEYlBiVGJgYlBiYGDgY/hhBGP0YQxibGJcYmBiVGEcYlhhCGJkYmhiWGJkYmxhDGEUYmBhHGJwYRRiaGP8YmxhFGKEYABmdGEEYABlBGP4YnxgBGZkYAhmZGAEZmhiZGAIZ/xiaGAIZoRhFGP8YShiiGKMY6RecGAMZnhifGEgY/xgCGaUYoRj/GKUYohirGKMYTRieGJ0YBBmfGJ4YARmfGAQZAhkBGQUZBRkBGQQZpRgCGacYpxgCGQUZBhmlGKcYoBilGAYZsBigGAYZohigGLAYqxiiGLAYoxirGKoYphijGKoYTBjpFwMZBBmeGE0YBBlNGE8YrxgEGU8YBxkEGa8YBRkEGQcZuBgFGQcZVBinGLgYpxgFGbgYtBinGKgYBhmnGLQYsBgGGbEYrBimGKoYCBlMGAMZuBhVGFQYqRi0GKgYsRgGGbQYqxiwGFcYrBgJGaYYrRhMGAgZuBgHGbkYBxmvGLkYtBipGLsYtBi7GLMYrBhYGAkZChkJGVgYVRi4GLcYwRgKGVgYrRi+GO0XrxhbGMIYrxjCGLkYuxi8GLUYVxi2GF8YvhjBGAsZuRjCGAwZuxipGL8YCxnBGMAYvhgLGb0YWhgNGQ4ZWhgOGcQYuRgMGbcYDBnGGLcYCxnAGA8Zuxi/GMgYCxkPGRAZvRgLGRAZvBi7GMgYvRjKGF0YDBnCGBEZERnCGMUYxhgMGREZyBi/GMkYEhnGGBEZExnGGBIZYhjGGBMZYhgTGVwYXBgTGb8YExkUGb8YyRi/GMwYzBi/GBQZyhi9GBAZFBkTGRIZwBhtGBUZDxnAGBUZ8BfKGBYZaxjLGM4YahjOGBcZxRhqGBcZzRjQGBgZzRgYGdEYbRjRGBUZ8RfwFxYZFhnSGPEXGRluGNIYchgaGfIX8hcaGRsZcxgaGXIYcxjTGBoZcBgcGdMYbxgcGXAYcRjUGG8Y9RduGBkZ8xcbGR0Z8xcdGR4ZGxnzF/IXGRnWGPUX8xceGdkY8xfZGHQY1BjVGB8ZHxnVGNgYIBkfGdgY1hghGdcYIRkgGdcY2hggGdgY1xggGdoYIhkjGSQZJBkjGSUZJBklGSYZJxkoGSYZJxkmGSUZ3Bh8GCkZ3BgpGSoZKxl8GNsY3hgsGd8YLBktGS4ZLBkuGd8YLBneGC8Z4BgvGd4Y4RgvGeAYJRkjGeQYJxklGeoYJRnkGOUY6hglGeUYBRjiGOEY3RjqGOsY3RjrGH8Y5hjfGDAZgxgxGeIY4xgJGOQY6hjyGOsYgxiGGDEZhhjsGDEZ8hjqGOkY7RjsGA8Y6xjyGI0Y6RjwGPIY8hjwGPEY9hgbGPQY8RjwGDIZ9RjxGDIZ8BiPGDIZjxiSGDIZ9RgyGfoY+hgyGZIYRxikGDMZRxgzGZwYnRgAGTQZnBgzGQMZNRmdGDQZTRidGDUZTRg1GTYZpBimGAkZCRkzGaQYMxkIGQMZTRg2GTcZTRg3Ga4YMxkJGQoZCBkzGQoZrhg3GTgZrhg4GQ0ZrhgNGVoYCBkKGcEYvhgIGcEYrRgIGb4YORnEGA4ZOhnEGDkZFRkQGQ8ZxBg6GTsZyxjEGDsZyxg7GTwZxRg9GREZFxk9GcUYERk9GRIZEhk+GRQZzBg/Gc8YFBk/GcwYzxg/GdAY0Bg/GRgZQBkVGdEYEBkVGUAZyhgQGUAZFhnKGEAZQRnOGMsYFxnOGEEZPRkXGUEZEhk9GT4ZPxkUGT4ZFhlCGdIY0hhCGRkZQxkbGUQZQxlEGUUZRhlEGRoZRBkbGRoZGhlHGUYZ0xhHGRoZHBlHGdMYHBlIGUcZbxhIGRwZ1BhIGW8YSBnUGEkZGxlDGR0ZHxlJGdQY1hgZGSEZSRkfGSAZIRlJGSAZLBlKGUsZLBlLGS0ZShksGUwZTRncGCoZLBkvGU4ZLBlOGUwZIxkiGU8ZIxlPGVAZJxlRGSgZ3BhNGVEZ3BhRGScZfBgrGSkZ3BgnGd0YMBnfGC4ZIxlSGeQY4RhTGS8ZJxnqGN0Y4RjiGFMZ4xjkGFIZ4hgxGVQZ6BhVGVYZVRnoGIcY4xhVGYcY7BhXGVgZ7RhXGewY7RhWGVcZ6BhWGe0Yyxg8GVkZyxhZGUEZQRlZGVoZPhlbGT8ZPxlbGRgZWxlcGRgZGBlcGdEYQBnRGFwZFhlAGUIZXRlBGVoZXhlBGV0ZXhldGV8ZPRlBGV4ZPhk9GWAZWxk+GWAZYRlbGWAZXBlbGWEZYhlcGWEZQBlcGWIZXhlfGWMZXhljGUQZRhleGUQZPRleGWAZYBleGUYZRxlgGUYZYRlgGUcZSBlhGUcZYhlhGUgZSRliGUgZQBliGUkZQhlAGUkZGRlCGUkZRBljGUUZIRkZGUkZThkvGWQZUBlPGWUZUxlmGWQZUxlkGS8ZUBlnGSMZaBlSGWcZZxlSGSMZUxniGFQZaRlVGWgZUhloGVUZUhlVGeMY7BhqGTEZ7BhYGWoZaRlrGVYZaRlWGVUZbBlQGWUZbRluGW8ZcBluGW0ZcBltGXEZbxluGXIZbhlnGXMZbhlzGXIZcxlnGVAZcxlQGWwZUxlUGXQZUxl0GXUZUxl1GWYZZxluGWgZbhlwGWgZaBlwGWkZaxlpGXAZdhkxGWoZdhlqGXcZaxlXGVYZdBl4GXkZdBl5GXUZehl7GXwZexl6GX0Zexl9GXAZexlwGXEZdBlUGX4ZdBl+GX8ZVBkxGXYZVBl2GYAZVBmAGX4ZWBmBGYIZgxlXGWsZgxlrGYQZhBlrGYUZcBl9GYUZcBmFGWsZhhlqGVgZhhlYGYcZVxmDGYEZVxmBGVgZdxlqGYYZeBl0GYgZiBl0GX8ZhxlYGYIZ";
  const arkhamGateU=1019;
  materials.arkhamSculptStone=materials.asylumStone.clone('Clipped Arkham sculpt masonry');
  materials.arkhamSculptStone.diffuseTexture=materials.stone.diffuseTexture;
  materials.arkhamSculptStone.backFaceCulling=false;
  materials.arkhamRoofTwoSided=materials.asylumRoof.clone('Sculpt-matched dark slate roof');
  materials.arkhamRoofTwoSided.backFaceCulling=false;
  materials.arkhamGlass=materials.glass.clone('Arkham shaded glass');
  materials.arkhamAmber=materials.windowWarm.clone('Arkham warm window and clock glass');
  materials.arkhamAmber.emissiveColor.set(.43,.251,.087);
  function arkhamArchitecture(b,g,upper,far=false){
    const raw=Uint8Array.from(atob(arkhamSculptData),c=>c.charCodeAt(0)),data=new DataView(raw.buffer);
    const count=data.getUint16(0,true),indexCount=data.getUint32(2,true),source=[],points=[];
    for(let i=0;i<count;i++){
      const offset=6+i*6;
      const a=[0,2,4].map(j=>data.getInt16(offset+j,true)/10000);
      const [x,y,z]=a;source.push(a);
      const [wx,wz]=toWorld(1043.8-z*30,534+x*47);
      points.push([wx,(y+.306)*43,wz]);
    }
    const low=[],high=[],offset=6+count*6;
    for(let i=0;i<indexCount;i+=3){
      const tri=[0,2,4].map(j=>data.getUint16(offset+2*i+j,true));
      // The imported front has +Z facing out. Survey X is inverted in world space.
      const target=tri.reduce((y,j)=>y+points[j][1],0)<12.5?low:high;
      target.push(tri[0],tri[1],tri[2]);
    }
    function skin(name,faces,target){
      const p=[],ix=[],uv=[],color=[],map=new Map();
      for(const j of faces){
        if(!map.has(j)){
          map.set(j,p.length/3);const [x,y,z]=points[j],[sx,sy,sz]=source[j];
          p.push(x,y,z);uv.push(z/3.4+sz*.45,y/3.4);
          const central=Math.abs(sx)<.154,corner=Math.abs(sx)>.635;
          const roofStart=central?.34:corner?.145:.048;
          const slate=arkhamEase((sy-roofStart)/.049);
          const pale=.91+.05*Math.sin(z*.54+y*.72)+.044*Math.sin(y*.88+x);
          color.push(pale*(1-.43*slate),pale*(.96-.30*slate),pale*(.91-.10*slate),1);
        }
        ix.push(map.get(j));
      }
      const m=organicMesh(name,p,ix,'arkhamSculptStone',target.root);
      m.setVerticesData(B.VertexBuffer.UVKind,uv);m.setVerticesData(B.VertexBuffer.ColorKind,color);
    }
    skin('Uploaded sculpt · masonry, plinths and lower arches',low,g);
    skin('Uploaded sculpt · clock tower, turrets and upper masonry',high,upper);
    const mid=b.plan.mid[1];
    function archGlazing(target,u,y,v,width,height,face,key){
      const p=[],ix=[],curve=[[-width/2,0],[width/2,0]];
      for(let j=0;j<=10;j++){
        const a=j*Math.PI/10;
        curve.push([width*.5*Math.cos(a),height*.66+height*.34*Math.sin(a)]);
      }
      for(const [x,z] of curve){
        const [wx,wz]=toWorld(face==='front'||face==='rear'?u:u+x,v+(face==='front'||face==='rear'?x:0));
        p.push(wx,y+z,wz);
      }
      for(let j=1;j<curve.length-1;j++)ix.push(0,j,j+1);
      const m=organicMesh('Recessed Arkham arch glazing',p,ix,key,target.root);
      m.material.backFaceCulling=false;
    }
    function roof(u,v,w,d,eave,rise){
      const [x1,z1]=toWorld(u-w/2,v-d/2),[x2,z2]=toWorld(u+w/2,v+d/2),z=(z1+z2)/2;
      const p=[x1,eave,z1,x2,eave,z1,x2,eave,z2,x1,eave,z2,x1,eave+rise,z,x2,eave+rise,z];
      organicMesh('Joined slate roof over rebuilt rear wing',p,[0,4,1,1,4,5,4,3,5,5,3,2,0,3,4,1,5,2],
        'arkhamRoofTwoSided',upper.root);
      for(const side of [-1,1])box(upper,'Slate eave and copper gutter',u,eave-.01,v+side*d*.50,w+.12,.20,.29,'asylumTrim');
      for(let x=u-w/2+.7;x<u+w/2;x+=1.12)for(const side of [-1,1])
        beam(upper,'Raised slate roof seam',[x,eave+rise+.025,v],[x,eave+.055,v+side*d/2],.036,.046,'blueSteel');
    }
    // Independent rear wall volumes overlap the cut only within the masonry seam.
    for(const side of [-1,1]){
      const v=mid+side*23.3;
      box(upper,'Full-depth slate-roofed asylum ward',1064.7,6.7,v,44.9,13.4,27.2,'asylumStone');
      roof(1064.6,v,45.3,27.8,13.53,4.0);
      for(const y of [.52,4.96,9.6,13.15]){
        box(upper,'Ward continuous dressed string course',1064.7,y,v+side*13.62,44.93,.24,.41,'asylumTrim');
        box(upper,'Rear ward dressed string course',1087.2,y,v,.34,.24,27.45,'asylumTrim');
      }
      for(let j=0;j<8;j++){
        const u=1045.3+j*5.42,z=v+side*13.66;
        if(j%2===0)box(upper,'Rear ward buttress carved masonry',u,4.48,z,.83,8.95,1.08,'asylumTrim');
        for(const y of [2.71,7.1,11.25]){
          if(far&&y<4)continue;
          const x=u+1.7;
          archGlazing(upper,x,y-1.22,z+side*.095,1.33,2.35,'side',j%4===0?'arkhamAmber':'arkhamGlass');
          box(upper,'Dressed sill under tall ward window',x,y-1.2,z+side*.15,1.68,.14,.52,'asylumTrim');
          for(const k of [-.44,0,.44])box(upper,'Recessed iron ward glazing bar',x+k,y-.22,z+side*.17,.08,1.97,.10,'metal');
        }
      }
      for(const k of [-1,1]){
        const z=v+k*12.6;
        box(upper,'Rear projecting ashlar corner quoin',1087.31,6.75,z,.63,13.5,.93,'asylumTrim');
        for(let layer=0;layer<9;layer++)
          box(upper,'Alternating dressed stone corner block',1087.69,.74+layer*1.42,z,.17,.26,layer%2?.82:1.12,'asylumStone');
      }
      for(const k of [-1,0,1])for(const y of [2.3,7,11]){
        const z=v+k*6.2;
        archGlazing(upper,1087.25,y-1.04,z,1.55,2.40,'rear',k===0?'arkhamAmber':'arkhamGlass');
        box(upper,'Rear stone lintel and sill',1087.33,y-1.04,z,.42,.20,1.93,'asylumTrim');
        for(const j of [-.42,0,.42])box(upper,'Rear window iron grille',1087.40,y-.06,z+j,.095,1.9,.075,'metal');
      }
    }
    // The upper tower and its rear stonework continue into a lower central hall and secure sally port.
    box(upper,'Clock tower structural spine',1047.8,12.4,mid,13.3,24.8,12.9,'asylumStone');
    roof(1046.6,mid,11.8,13.3,24.9,7.2);
    for(const y of [12.7,18.8,24.3])box(upper,'Clock tower carved rear cornice',1048,y,mid,13.2,.51,13.5,'asylumTrim');
    box(upper,'Central service hall above secure sally port',1069.3,9.4,mid,37.9,11.1,20.3,'asylumStone');
    roof(1071.9,mid,32.3,20.5,15.25,4.2);
    for(const side of [-1,1]){
      box(g,'Deep sally port masonry jamb',1087.03,2.05,mid+side*6.2,2.0,4.1,8.45,'asylumStone');
      box(g,'Rear reinforced gate trim',1088.18,1.94,mid+side*1.92,.42,3.88,.34,'asylumTrim');
    }
    box(g,'Rear threshold under the steel gate',1088.0,.048,mid,2.29,.096,4.55,'stone');
    box(g,'Rear reinforced gate lintel',1088.18,3.81,mid,.49,.34,4.40,'asylumTrim');
    if(far)return null;
    // Window depths were sampled on the actual clipped sculpture before placing the inset glazing.
    const windows=[
      [506.18,1041.36,1041.54],[512.38,1041.19,1041.23],[517.60,1040.84,1040.93],
      [549.04,1040.25,1040.22],[554.21,1040.39,1040.54],[560.09,1040.34,1040.40]
    ];
    for(const [v,a,c] of windows)for(const [u,y] of [[a,1.52],[c,6.49]]){
      archGlazing(g,u,y,v,1.19,1.95,'front','arkhamAmber');
      box(g,'Original façade projecting window sill',u-.06,y-.028,v,.42,.14,1.57,'asylumTrim');
      for(const k of [-.33,0,.33])box(g,'Vertical iron window bars',u-.094,y+.77,v+k,.093,1.54,.073,'metal');
    }
    const clock=(name,u,r,t,key)=>{
      const m=add(upper,B.MeshBuilder.CreateCylinder(name,{height:t,diameter:r*2,tessellation:48},scene),u,25.75,mid,key);
      m.rotation.z=Math.PI/2;
    };
    clock('Sculpted tower clock bronze frame',1040.28,1.83,.36,'brass');
    clock('Warm opal clock dial',1040.04,1.59,.14,'arkhamAmber');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      beam(upper,'Clock dial incised hour marker',[1039.944,25.75+1.18*Math.cos(a),mid+1.18*Math.sin(a)],
        [1039.944,25.75+1.40*Math.cos(a),mid+1.40*Math.sin(a)],.075,.085,'metal');
    }
    beam(upper,'Clock hour hand',[1039.902,25.75,mid],[1039.902,26.29,mid-.54],.10,.095,'metal');
    beam(upper,'Clock minute hand',[1039.89,25.75,mid],[1039.89,26.68,mid+.68],.072,.074,'metal');
    for(const side of [-1,1]){
      box(g,'Entrance bronze wall lantern',1034.0,3.21,mid+side*3.48,.38,.62,.36,'arkhamAmber');
      box(g,'Gothic entry lantern cap',1033.96,3.57,mid+side*3.48,.52,.17,.54,'metal');
    }
    const door=group('Operable Arkham entrance grille',g.root);
    const doorX=b.u+.22;
    for(const y of [.22,1.93,3.57])box(door,'Entrance gate horizontal iron frame',doorX,y,mid,.22,.14,3.82,'metal');
    for(let i=-7;i<=7;i++){
      const top=3.58+(1-(i/8)**2)*1.10;
      box(door,'Entrance gate vertical barred leaf',doorX,top*.50,mid+i*.247,.12,top,.082,'metal');
    }
    finish(door);
    const rearDoor=box(g,'Operable rear sally port steel gate',1088.18,1.8,mid,.27,3.60,3.64,'metal',false);
    rearDoor.setEnabled(!b.rearOpen);
    return {door:door.root,rearDoor};
  }
  function arkhamCourtyard(g){
    const a=1088,b=1147,c=495,d=573,m=534;
    box(g,'Arkham paved secure exercise courtyard',(a+b)/2,.025,m,b-a,.09,d-c,'concrete');
    function fence(x1,z1,x2,z2){
      const l=Math.hypot(x2-x1,z2-z1),n=Math.ceil(l/2.65),dx=(x2-x1)/n,dz=(z2-z1)/n,ax=Math.abs(x2-x1)>Math.abs(z2-z1);
      districtObstacles.push({u:Math.min(x1,x2)-.20,v:Math.min(z1,z2)-.20,w:Math.abs(x2-x1)+.40,d:Math.abs(z2-z1)+.40,bottom:0,top:5.3});
      box(g,'Arkham security fence concrete footing',(x1+x2)/2,.28,(z1+z2)/2,ax?l:.48,.56,ax?.48:l,'stone');
      for(const y of [.7,2.35,4.4,5.05])beam(g,'Arkham fence horizontal rails',[x1,y,z1],[x2,y,z2],.10,.12,'metal');
      for(let i=0;i<=n;i++){
        const u=x1+dx*i,v=z1+dz*i;
        box(g,'Arkham fence heavy post',u,2.7,v,.23,5.4,.23,'metal');
        beam(g,'Arkham fence crown',[u,4.6,v],[u+(ax?0:-.65),5.4,v+(ax?(z1===c?.65:-.65):0)],.09,.09,'tin');
      }
      for(let i=0;i<n;i++)for(let k=1;k<6;k++){const t=i+k/6;box(g,'Arkham vertical steel bars',x1+dx*t,2.78,z1+dz*t,.075,4.45,.075,'metal');}
    }
    fence(a,c,b,c);fence(a,d,b,d);fence(b,c,b,d);fence(a,c,a,497);fence(a,571,a,d);
    // The ward rear wall closes the west edge of the fenced yard.
    for(const v of [m-16,m+16]){
      box(g,'Exercise yard gravel rectangle',(a+b)/2,.082,v,30,.025,16.8,'grit');
      for(const q of [-1,1]){
        box(g,'Recessed courtyard drain edge',(a+b)/2,.099,v+q*8.2,30,.014,.12,'metal');
        box(g,'Court observation walkway',(a+b)/2,.080,v+q*10.0,37,.022,2.55,'walk');
      }
    }
    box(g,'Rear yard central supervised pedestrian path',(a+b)/2,.088,m,54,.030,4.8,'cobbles');
    for(const v of [c+2,d-2]){
      box(g,'Arkham yard observation post',b-2,2.6,v,3.6,5.2,3.6,'asylumStone');
      box(g,'Arkham observation post roof',b-2,5.35,v,4.2,.45,4.2,'asylumRoof');
      box(g,'Arkham observation glazing',b-3.85,3.9,v,.12,1.1,2.4,'paneDark');
    }
    for(const v of [m-16,m+16]){
      box(g,'Arkham exercise yard stone bench',(a+b)/2,.51,v,4.3,.16,.64,'stone');
      for(const k of [-1,1])box(g,'Arkham bench support',(a+b)/2+k*1.6,.26,v,.32,.52,.52,'stone');
    }
    for(const [u,v] of [[a+3,c+3],[a+3,d-3],[b-5,c+7],[b-5,d-7]]){
      cylinder(g,'Arkham courtyard floodlight pole',u,3.5,v,.23,7,'metal');
      box(g,'Arkham floodlight casing',u,7,v,.70,.37,.55,'metal');
      box(g,'Arkham floodlight lens',u-.38,7,v,.08,.25,.40,'white');
    }
    for(const v of [c+7,d-7]){
      box(g,'Cantilevered yard inspection shelter',b-9,3.7,v,7.2,.21,3.9,'asylumRoof');
      for(const x of [b-12,b-6])box(g,'Yard shelter iron upright',x,1.84,v,.19,3.69,.19,'metal');
    }
  }

  // The main entry is distinct from the high-security rear courtyard.
  function arkhamArrival(g){
    const u=arkhamGateU,v=arkhamRoadV;
    // Level paved forecourt and a deliberately wide, open vehicle passage.
    box(g,'Arkham granite arrival forecourt',1029.6,.008,v,17.9,.055,22.3,'cobbles');
    for(const side of [-1,1])box(g,'Arkham facade footway stone flags',1039,.032,v+side*23.2,5.5,.10,31.9,'walk');
    for(const side of [-1,1]){
      const z=v+side*5.85;
      districtBarrier(g,'Arkham gate masonry pier',u,z,1.8,1.8,0,5.0,'asylumStone');
      box(g,'Arkham gateway stone base',u,.36,z,2.3,.72,2.3,'asylumTrim');
      box(g,'Arkham gateway carved capital',u,4.88,z,2.25,.48,2.25,'asylumTrim');
      cylinder(g,'Arkham gothic gate pier spire',u,5.83,z,1.9,1.6,'asylumRoof',.14);
      box(g,'Arkham lantern bracket',u-.89,3.15,z,.62,.14,.26,'metal');
      box(g,'Arkham gate lantern warm glass',u-1.23,3.05,z,.38,.54,.38,'windowWarm');
      box(g,'Arkham gate lantern cap',u-1.23,3.39,z,.52,.17,.52,'metal');
      // The iron gate leaves are visibly folded open along the approaches, keeping the road clear.
      const end=u+4.1;
      for(const y of [.45,2.9,3.25])beam(g,'Open wrought iron gate leaf rail',[u+.9,y,z],[end,y,z],.12,.13,'metal');
      for(let i=0;i<=8;i++){
        const x=u+.9+i*.4;
        box(g,'Open wrought iron gate leaf spindle',x,1.89,z,.10,2.95,.11,'metal');
        cylinder(g,'Open gate spear finial',x,3.48,z,.22,.3,'metal',.025);
      }
      districtObstacles.push({u:u+.8,v:z-.17,w:3.6,d:.34,bottom:0,top:3.65});
      for(const dz of [0,1]){
        const a=z+side*.9,b=z+side*(4.0+dz*2.5);
        if(!land(u,b,.5))continue;
        for(const y of [.5,2.2,3.1])beam(g,'Front approach ornamental fence rail',[u,y,a],[u,y,b],.09,.11,'metal');
        for(let j=0;j<=6;j++){const zz=a+(b-a)*j/6;box(g,'Front approach ornamental iron bar',u,1.81,zz,.10,2.7,.10,'metal');}
      }
    }
    // Tall arch with room for the Batmobile and a clean, straight approach.
    for(let i=0;i<16;i++){
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
      beam(g,'Arkham main gate curved arch',[u,4.65+2.2*Math.sin(a),v+5.85*Math.cos(a)],[u,4.65+2.2*Math.sin(b),v+5.85*Math.cos(b)],.54,.65,'asylumTrim');
    }
    box(g,'Arkham main gate sign support',u,6.30,v,.38,.93,5.7,'asylumStone');
    sign(g,'ARKHAM ASYLUM',u-.27,6.30,v,5.4,.65,'west','#f0d9a6');
    // Low landscaping outside the clear driving lane, no sand and no road obstacles.
    for(const side of [-1,1]){
      const z=v+side*12;
      if(land(1028,z,2)){
        box(g,'Arkham stone planter',1028,.28,z,4.6,.56,2.8,'stone');
        box(g,'Arkham planter soil',1028,.57,z,4.2,.06,2.4,'mulch');
        for(let i=0;i<3;i++)shrub(g,1026.6+i*1.4,z,.64,.60);
      }
    }
  }
  function detailed(b,full){
    if(b.kind==='asylum'){const shell=group('New Arkham street level'),upper=group('New Arkham upper and roof',shell.root);const {door,rearDoor}=arkhamArchitecture(b,shell,upper);finish(shell);finish(upper);shell.root.position.y=arkhamY;return {shell,upper,door,rearDoor,marquee:[],full};}
    const shell=group(b.name+' street level');
    const upper=group(b.name+' upper facade',shell.root);
    const door=b.style?infillFront(b,shell,upper,full):facade(b,shell,upper);
    if(b.kind==='station')terminalFacade(b,shell,upper);
    if(b.level){
      shell.root.position.y=b.level;
      const [x,z]=b.plan.mid;
      box(shell,'raised brownstone basement foundation',x,-2.86,z,b.w+.16,5.7,b.d+.16,'brownstone');
    }
    const residential=b.kind==='home'||b.style==='townhouse';
    const label=(b.style==='townhouse'?b.address:b.name).toUpperCase();
    const [u,v]=b.plan.pos(0,b.plan.depth/2+.62);
    sign(shell,label,u,residential?3.58:3.71,v,residential?Math.min(6,b.w*.75):Math.min(17,b.plan.span*.78),
      residential?.43:.83,b.face,b.kind==='club'||b.style==='tower'?'#8ddcf9':b.kind==='theatre'?'#ffc2cf':'#ffde97');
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
    districtSilhouette(b,upper);
    facadeCharacter(b,shell,full);
    if(full)fireEscape(b,upper);
    [shell,upper].forEach(finish);
    return {shell,upper,door,marquee,full};
  }

  function loadInterior(b){
    if(b.room)return;
    const groupForRoom=group(b.name+' ground floor interior',b.detail.shell.root);
    const fixtures=interior(b,groupForRoom);
    finish(groupForRoom);
    b.room={group:groupForRoom,fixtures};
  }

  function unloadInterior(b){
    if(!b.room)return;
    release(b.room.group);
    b.room=null;
  }

  const streetTiles=new Map();
  function foliage(g,name,u,y,v,w,h,d,key){
    const mesh=add(g,B.MeshBuilder.CreateIcoSphere(name,{radius:1,subdivisions:2,flat:false},scene),u,y,v,key);
    mesh.scaling.set(w*.5,h*.5,d*.5);
    const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind), colors=[];
    for(let i=0;i<positions.length;i+=3){
      const leaf=Math.sin(positions[i]*13+positions[i+1]*11+positions[i+2]*9+u*.9)*.14;
      const shade=.77+Math.max(-.38,positions[i+1])*.17+leaf;
      colors.push(shade,shade+.032,shade*.95,1);
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind,colors);
    return mesh;
  }
  function streetTree(g,u,v,scale,base=.04){
    const lean=Math.sin(u*8.4+v)*.22;
    const crown=3.52*scale;
    contactShade(g,'shadow under hardwood',u-.24*scale,v+.20*scale,base,3.7*scale,3.15*scale,.35);
    const trunk=cylinder(g,'tapered mature tree trunk',u,base+scale*1.29,v,.34*scale,2.58*scale,'bark',.125*scale);
    trunk.rotation.z=lean*.3;
    for(let i=0;i<6;i++){
      const a=i*2.4+u*.24,reach=(.6+(i%3)*.23)*scale;
      const dx=Math.cos(a)*reach,dz=Math.sin(a)*reach;
      beam(g,'visible forked hardwood branch',[u,base+scale*(1.42+i*.12),v],[u+dx,base+crown+scale*(i%3-1)*.52,v+dz],
        .12*scale,.13*scale,'bark');
      foliage(g,'shaped outer leaf cluster',u+dx,base+crown+scale*(i%3-1)*.46,v+dz,
        (1.50+(i%3)*.24)*scale,(1.57+(i%2)*.42)*scale,(1.41+(i%4)*.15)*scale,
        ['leafDark','leafCool','leafSun','leaf','leafCool','leafSun'][i]).rotation.y=a;
    }
    foliage(g,'crown center',u+lean,base+crown+.36*scale,v,1.91*scale,1.97*scale,1.94*scale,'leaf');
    for(let i=0;i<3;i++){
      const a=i*2.1+v,dx=Math.cos(a)*.43*scale,dz=Math.sin(a)*.43*scale;
      beam(g,'exposed tree root',[u,base+.13*scale,v],[u+dx,base+.035,v+dz],
        .10*scale,.10*scale,'bark');
    }
  }
  function shrub(g,u,v,scale,base=.02,autumn=false){
    for(const [x,y,z,k] of [[-.26,.33,0,0],[.25,.36,.11,1],[0,.52,-.16,2]]){
      foliage(g,'pruned shrub mass',u+x*scale,base+y*scale,v+z*scale,scale,.82*scale,.89*scale,
        autumn&&k===2?'copperLeaf':['leafDark','leafCool','leafSun'][k]);
    }
  }
  function planter(g,u,v,tree,scale=.9){
    const y=pavementHeight(u,v),w=tree?1.67:1.24;
    box(g,'inset planting bed',u,y+.034,v,w,.07,w,'mulch');
    for(const k of [-1,1]){
      box(g,'protective planter edge',u+k*w/2,y+.103,v,.085,.13,w+.09,'stone');
      box(g,'protective planter edge',u,y+.103,v+k*w/2,w+.09,.13,.085,'stone');
    }
    if(tree)streetTree(g,u,v,scale,y+.058);
    else shrub(g,u,v,scale,y+.053);
  }
  function lamp(g,u,v,cold=false){
    const y=pavementHeight(u,v);
    cylinder(g,'cast iron lamp',u,y+1.76,v,.14,3.52,'metal',.077);
    cylinder(g,'streetlight lens',u,y+3.67,v,.32,.28,cold?'cold':'amber',.22);
    cylinder(g,'streetlight crown',u,y+3.87,v,.44,.16,'metal',.19);
    cylinder(g,'lamp plinth',u,y+.17,v,.29,.34,'stone');
    contactShade(g,'lamp plinth contact',u,v,y,.68,.72);
    const wash=box(g,'streetlight spilling across paving',u,y+.017,v,3.7,.006,3.9,cold?'entryCool':'lightPatch');
    wash.rotation.y=.18;
  }
  const glow=new B.DynamicTexture('Amber pools on paving',{width:64,height:64},scene,true);
  const gc=glow.getContext(),gradient=gc.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(222,168,97,.30)');
  gradient.addColorStop(1,'rgba(222,168,97,0)');
  gc.fillStyle=gradient;gc.fillRect(0,0,64,64);glow.hasAlpha=true;glow.update();
  const glowMaterial=new B.StandardMaterial('Street pools',scene);
  glowMaterial.diffuseTexture=glow;glowMaterial.useAlphaFromDiffuseTexture=true;
  glowMaterial.emissiveColor.set(.98,.83,.66);
  glowMaterial.disableLighting=true;glowMaterial.disableDepthWrite=true;
  materials.lightPatch=glowMaterial;

  for(const [key,rgb] of [['entryWarm','246,174,97'],['entryCool','119,190,236'],['entryRose','242,108,161']]){
    const texture=new B.DynamicTexture('City reflected '+key,{width:64,height:64},scene,true);
    const ctx=texture.getContext(),fade=ctx.createRadialGradient(32,32,3,32,32,31);
    fade.addColorStop(0,'rgba('+rgb+',.48)');fade.addColorStop(.48,'rgba('+rgb+',.19)');
    fade.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);texture.hasAlpha=true;texture.update();
    const m=new B.StandardMaterial('City '+key,scene);
    m.diffuseTexture=texture;m.useAlphaFromDiffuseTexture=true;
    m.disableLighting=true;m.disableDepthWrite=true;
    m.emissiveColor.set(.79,.78,.76);
    materials[key]=m;
  }

  function hydrant(g,u,v){
    const y=pavementHeight(u,v);
    cylinder(g,'hydrant cast iron shoe',u,y+.066,v,.31,.13,'metal');
    cylinder(g,'valve body',u,y+.35,v,.23,.55,'hydrantRed',.205);
    cylinder(g,'hydrant upper flange',u,y+.605,v,.29,.075,'terracotta');
    cylinder(g,'domed hydrant cap',u,y+.657,v,.254,.091,'hydrantRed',.18);
    cylinder(g,'pentagonal operating nut',u,y+.726,v,.097,.066,'metal',.090);
    for(const side of [-1,1]){
      const cap=cylinder(g,'hydrant hose nozzle with cap',u+side*.146,y+.42,v,.134,.113,'hydrantRed');
      cap.rotation.z=Math.PI/2;
      const nut=cylinder(g,'hydrant hose cap nut',u+side*.207,y+.42,v,.06,.028,'metal');
      nut.rotation.z=Math.PI/2;
    }
  }
  function curbProps(g,u,v,seg,side){
    const y=pavementHeight(u,v);
    cylinder(g,'bent curbside parking-meter stem',u,y+.58,v,.069,1.16,'metal');
    box(g,'slotted parking meter head',u,y+1.17,v,.19,.26,.16,'zinc');
    const [x,z]=[u-seg.side[0]*side*1.49,v-seg.side[1]*side*1.49];
    const outline=box(g,'storm drain iron surround',x,.013,z,.566,.022,.33,'metal');
    const angle=Math.atan2(seg.dir[0],seg.dir[1])+Math.PI/2;
    outline.rotation.y=angle;
    for(let i=-2;i<=2;i++){
      const drain=box(g,'storm grate slot',(x+seg.dir[0]*i*.089),.028,(z+seg.dir[1]*i*.089),
        .041,.008,.287,'tin');
      drain.rotation.y=angle;
    }
    cylinder(g,'cast manhole cover',x-seg.side[0]*side*.84,.014,z-seg.side[1]*side*.84,.64,.03,'grit');
  }
  function trafficSignal(g,leg){
    const {u,v,seg,heading}=leg,[dx,dz]=heading;
    const right=[dz,-dx], span=seg.w/2;
    const lightAt=(a,b)=>[u+right[0]*a+dx*b,v+right[1]*a+dz*b];
    const [x,z]=lightAt(span+1.10,-1.31), poleY=pavementHeight(x,z);
    if(!land(x,z)||streetEdge(x,z)<.38||buildings.some(b=>overlap(b,{u:x,v:z,w:0,d:0},.55)))return;
    cylinder(g,'traffic mast shoulder base',x,poleY+.137,z,.38,.27,'stone');
    cylinder(g,'tapered traffic mast',x,poleY+2.62,z,.19,5.05,'metal',.123);
    const [tipX,tipZ]=lightAt(Math.min(span*.21,1.4),-1.31);
    beam(g,'outreach traffic mast arm',[x,4.98,z],[tipX,4.76,tipZ],.17,.16,'metal');
    const makeHead=(s,offset,y)=>{
      const [a,b]=lightAt(s,offset);
      const theta=Math.atan2(-dx,dz);
      const casing=box(g,'driver-facing traffic signal case',a,y,b,.34,.88,.32,'metal');
      casing.rotation.y=theta;
      for(let index=0;index<3;index++){
        const h=y+.277-index*.269;
        const visor=cylinder(g,'traffic signal visor',a+dx*.20,h,b+dz*.20,.215,.146,'rubber',.195);
        visor.rotation.set(Math.PI/2,theta,0);
        const light=add(g,B.MeshBuilder.CreateCylinder('outward traffic signal lens',{
          height:.023,diameter:.155,tessellation:16
        },scene),a+dx*.27,h,b+dz*.27,'rubber',false);
        light.rotationQuaternion=B.Quaternion.RotationYawPitchRoll(theta,Math.PI/2,0);
        g.signalsOnStreet.push({mesh:light,index,across:Math.abs(dx)>Math.abs(dz)});
      }
    };
    makeHead(Math.min(span*.21,1.4),-1.31,4.30);
    makeHead(span+.95,-1.10,2.74);
  }
  function batchSignalFaces(g){
    const channels=new Map();
    for(const face of g.signalsOnStreet){
      const key=Number(face.across)*3+face.index;
      if(!channels.has(key))channels.set(key,[]);
      channels.get(key).push(face);
    }
    g.signalsOnStreet=[];
    for(const faces of channels.values()){
      const {across,index}=faces[0];
      if(faces.length===1){g.signalsOnStreet.push(faces[0]);continue;}
      const mesh=B.Mesh.MergeMeshes(faces.map(face=>face.mesh),true,true);
      if(!mesh)continue;
      mesh.bakeTransformIntoVertices(g.root.computeWorldMatrix(true).clone().invert());
      mesh.parent=g.root;mesh.isPickable=false;
      g.signalsOnStreet.push({mesh,across,index});
    }
  }
  function streetVehicle(g,u,v,model,color){
    const long=model==='van',w=long?1.95:1.78, length=long?4.64:4.25;
    contactShade(g,'vehicle tire and chassis shadow',u,v,.008,w*1.48,length*1.21);
    box(g,'vehicle main body',u,.66,v,w,.59,length,color);
    box(g,'vehicle sill',u,.38,v,w*.976,.28,length*.89,'rubber');
    const hood=box(g,'sculpted bonnet',u,.91,v+length*.29,w*.93,.20,length*.32,color);
    hood.rotation.x=.069;
    box(g,'passenger cabin',u,long?1.40:1.22,v-.38,w*.90,long?.99:.65,long?2.75:2.17,'blueGlass');
    box(g,'painted cabin roof',u,long?1.94:1.59,v-.52,w*.95,.11,long?2.77:2.12,color);
    box(g,'grille',u,.63,v+length*.5,.79,.24,.11,'metal');
    for(const side of [-1,1]){
      box(g,'door glazing divider',u+side*w*.46,1.29,v-.28,.08,.56,.12,'metal');
      box(g,'vehicle mirror',u+side*w*.527,1.18,v+.55,.20,.13,.13,color);
      for(const end of [-1,1]){
        const tire=cylinder(g,'rubber road wheel',u+side*w*.47,.33,v+end*length*.315,.64,.22,'rubber');
        tire.rotation.z=Math.PI/2;
        const cap=cylinder(g,'alloy wheel hub',u+side*w*.533,.33,v+end*length*.315,.36,.053,'silver');
        cap.rotation.z=Math.PI/2;
      }
      box(g,'headlamp',u+side*w*.34,.75,v+length*.51,.315,.122,.071,'white');
      box(g,'tail lamp',u+side*w*.36,.75,v-length*.512,.275,.12,.062,'red');
    }
  }

  const parked=[
    [176,509.7,false,'terracotta'],[289,511,false,'concrete'],
    [282,616.4,false,'oxidized'],[338,635.1,false,'ivory'],
    [155,723,false,'slate'],[344,734.6,false,'brownstone'],
    [517,513.4,false,'blueSteel'],[713,513.5,false,'terracotta'],
    [754,592.2,false,'limestone'],[653,616,false,'oxidized'],
    [616,704,true,'ivory'],[401,768,true,'terracotta'],
    [472,870.4,false,'blueSteel'],[736,872.2,false,'concrete']
  ];
  function parkingBounds([u,v,north]){
    const w=north?1.95:4.68,d=north?4.68:1.95;
    return {u:u-w/2,v:v-d/2,w,d};
  }
  function parkVehicle(g,u,v,north,color,i){
    const parkedCar=group('Parked Gotham vehicle',g.root);
    streetVehicle(parkedCar,-86,657.4,i%4===0?'van':'car',color);
    finish(parkedCar);
    // The staging parcel converts to zero before the instance is placed on its assigned curb.
    const [x,z]=toWorld(u,v);
    parkedCar.root.position.set(x,0,z);
    parkedCar.root.rotation.y=north?0:Math.PI/2;
  }

  const freightLots=[[815,842],[801,856],[839,813],[808,877],[760,883]];
  function freight(g,u,v){
    for(let i=0;i<4;i++){
      const x=u+i%2*3.0,z=v+Math.floor(i/2)*6.3;
      const top=i%3===0?2:1;
      for(let n=0;n<top;n++){
        const y=1.18+n*2.38,skin=['terracotta','oxidized','blueSteel','concrete'][i];
        box(g,'corrugated intermodal container',x,y,z,2.45,2.36,5.92,skin);
        for(const k of [-1,1]){
          for(let j=0;j<9;j++)box(g,'container side ribs',x+k*1.25,y,z-2.54+j*.63,.075,2.19,.071,skin);
          box(g,'container cargo door bar',x+k*.52,y,z+3.0,.067,2.12,.068,'metal');
        }
        box(g,'container number plate',x-.52,y+.78,z+3.031,.36,.18,.04,'cream');
      }
    }
  }
  function shelter(g,u,v){
    for(const k of [-1,1]){
      box(g,'bus stop powder coated column',u+k*1.72,1.35,v-.60,.13,2.70,.15,'metal');
      box(g,'bus shelter side glazing',u+k*1.79,1.45,v-.05,.09,2.21,1.23,'dusk');
    }
    box(g,'transit shelter roof',u,2.74,v-.03,3.89,.17,1.71,'zinc');
    box(g,'bus shelter interior light',u,2.62,v-.31,2.23,.044,.16,'cold');
    box(g,'bus shelter waiting bench',u,.51,v-.38,2.83,.15,.56,'timber');
    sign(g,'GOTHAM TRANSIT',u,2.83,v+.85,2.73,.31,'south','#9cd8e4');
  }

  function apron(g,b){
    if(b.level||b.kind==='station')return;
    const {door,d,side,span}=b.plan;
    let length=1.2;
    const home=b.kind==='home'||b.style==='townhouse';
    // A short path from the door replaces the single concrete slab that used to fill the whole parcel.
    for(let k=1.3;k<(home?22:13);k+=.68){
      const x=door[0]+d[0]*k,z=door[1]+d[1]*k;
      if(!land(x,z)||streetEdge(x,z)<2.13||buildings.some(other=>other!==b&&overlap(other,{u:x-.78,v:z-.78,w:1.56,d:1.56},.04)))break;
      length=k;
    }
    const hallway=home?1.93:Math.min(5,span*.29);
    if(home&&length>3.4){
      const border=Math.min(length-.70,7.5),wing=Math.min(5.9,(span-2.78)*.48);
      for(const sign of [-1,1]){
        const pathOffset=sign*(hallway*.5+wing*.56);
        const [px,pz]=b.plan.pos(pathOffset,b.plan.depth/2+border*.5);
        if(streetEdge(px,pz)<2.6||buildings.some(k=>k!==b&&overlap(k,{u:px-1,v:pz-1,w:2,d:2},.75)))continue;
        box(g,'planted front garden bed',px,.027,pz,d[0]?border:wing,.049,d[0]?wing:border,'sod');
        const [a,c]=b.plan.pos(pathOffset,b.plan.depth/2+border);
        box(g,'low masonry garden enclosure',a,.18,c,d[0]?.31:wing,.36,d[0]?wing:.31,'brick');
        box(g,'garden wall dressed cap',a,.375,c,d[0]?.42:wing+.13,.091,d[0]?wing+.13:.42,'stone');
        for(let k=0;k<wing;k+=.34){
          const [ix,iz]=b.plan.pos(pathOffset+k-wing*.5,b.plan.depth/2+border);
          box(g,'wrought iron garden fence spindle',ix,.56,iz,.045,.41,.045,'metal');
        }
        box(g,'garden fence top rail',a,.773,c,d[0]?.055:wing,.043,d[0]?wing:.055,'metal');
        shrub(g,a-d[0]*1.1,c-d[1]*1.1,1.12,.054,sign===1);
        const [tx,tz]=b.plan.pos(pathOffset,b.plan.depth/2+border*.49);
        if(wing>2.2&&b.u%4<2)streetTree(g,tx,tz,.67,.034);
      }
    }
    const [u,v]=b.plan.pos(0,b.plan.depth/2+length*.5);
    box(g,'setted front approach',u,.018,v,d[0]?length:hallway,.037,d[0]?hallway:length,'cobbles');
    const apronShade=b.plan.pos(0,b.plan.depth/2+Math.min(length*.39,.76));
    contactShade(g,'stoop shading on the setts',...apronShade,.04,
      d[0]?1.42:hallway+.35,d[0]?hallway+.35:1.42);
    for(const sign of [-1,1]){
      const offset=Math.min(span*.34,hallway*.78+.57)*sign;
      const x=door[0]+side[0]*offset+d[0]*Math.min(length*.54,1.48);
      const z=door[1]+side[1]*offset+d[1]*Math.min(length*.54,1.48);
      if(streetEdge(x,z)<.60||!land(x,z))continue;
      if(home){
        shrub(g,x,z,.83,.037,sign>0);
        box(g,'brownstone garden soil',x,.016,z,1.22,.035,1.38,'mulch');
      }else if(b.style==='loft'&&sign>0&&length>3.0){
        box(g,'loading frontage oak pallet',x,.10,z,.85,.16,1.08,'timber');
        box(g,'sealed freight crate',x,.44,z,.66,.53,.82,'brownstone');
        for(const rail of [-1,1])box(g,'steel shipping strap',x+rail*.22,.717,z,.034,.027,.84,'metal');
      }else if(b.style==='midrise'){
        const y=.07;
        box(g,'cast aluminum litter bin',x,y+.46,z,.42,.92,.42,'metal');
        box(g,'domed litter bin lid',x,y+.95,z,.46,.10,.46,'zinc');
      }else if(span>=20){
        planter(g,x,z,false,1.04);
      }
    }
  }
  function squareFurnishings(g,inCell){
    for(const [u,v] of [[730,687],[748,685],[798,685],[819,685],[805,701],[750,701],[544,799],[610,806],
      [669,804],[713,848],[764,852],[111,631],[110,684],[143,676],[174,686],[225,695],[300,695]]){
      if(!inCell(u,v)||streetEdge(u,v)<1.04||!land(u,v,2)||buildings.some(b=>overlap(b,{u:u-1.16,v:v-1.16,w:2.32,d:2.32},.45)))continue;
      box(g,'raised square garden wall',u,.22,v,2.45,.44,2.45,'stone');
      box(g,'raised garden topsoil',u,.449,v,2.21,.04,2.21,'mulch');
      for(const side of [-1,1])shrub(g,u+side*.55,v-.38,.75,.46,side===1);
      streetTree(g,u,v+.24,.83,.46);
      const bz=v+2.15;
      if(streetEdge(u,bz)>1.23&&!buildings.some(b=>overlap(b,{u:u-.99,v:bz-.31,w:1.98,d:.62},.30))){
        for(const k of [-1,1])box(g,'cast iron bench supports',u+k*.68,.23,bz,.11,.49,.50,'metal');
        for(let i=0;i<4;i++){
          box(g,'wooden park bench seat slat',u,.48,bz-.21+i*.132,1.93,.078,.101,'timber');
          box(g,'wooden park bench back slat',u,.60+i*.125,bz+.232,1.93,.094,.071,'timber');
        }
      }
    }
  }

  const wetTex=new B.DynamicTexture('Irregular wet pavement reflection',{width:128,height:64},scene,true);
  const wetPaint=wetTex.getContext(), wetGradient=wetPaint.createRadialGradient(64,32,3,64,32,32);
  wetGradient.addColorStop(0,'rgba(150,171,189,.52)');
  wetGradient.addColorStop(.23,'rgba(92,115,139,.43)');
  wetGradient.addColorStop(.6,'rgba(47,68,89,.39)');
  wetGradient.addColorStop(1,'rgba(23,43,66,0)');
  wetPaint.save();wetPaint.translate(64,0);wetPaint.scale(1.94,1);wetPaint.translate(-64,0);
  wetPaint.fillStyle=wetGradient;wetPaint.fillRect(0,0,128,64);wetPaint.restore();
  wetTex.hasAlpha=true;wetTex.update();
  const wetMaterial=new B.StandardMaterial('Shallow rain puddle',scene);
  wetMaterial.diffuseTexture=wetTex;
  wetMaterial.useAlphaFromDiffuseTexture=true;wetMaterial.disableLighting=true;
  wetMaterial.emissiveColor.set(.37,.49,.64);
  wetMaterial.disableDepthWrite=true;
  materials.streetWet=wetMaterial;

  function wetCurb(g,u,v,seg,side,index){
    const shift=seg.w/2-.88;
    const x=u+seg.side[0]*side*shift,z=v+seg.side[1]*side*shift;
    if(streetEdge(x,z)>-.32||rampAt(x,z)||onBridge(x,z))return;
    const p=add(g,B.MeshBuilder.CreateGround('standing water at street gutter',{
      width:1.42+index%3*.10,height:2.75+(index%4)*.44,subdivisions:1
    },scene),x,.014,z,'streetWet');
    p.rotation.y=Math.atan2(-seg.dir[0],seg.dir[1])+.095*(side<0?-1:1);
  }

  const serviceSites=[[238.4,645],[255.5,655],[242,687],[273,662],[342,607],[372,600],[536,571],[513,574],
    [593,647],[699,749],[795,694],[713,851]];
  function deliveryBay(g,u,v){
    const w=3.35,d=6.8;
    if(parkContains(u,v)||!land(u,v,4)||streetEdge(u,v)<3.50||garageArea(u,v,3.8)||
      buildings.some(b=>overlap(b,{u:u-w/2,v:v-d/2,w,d},.22)))return;
    box(g,'recessed brick service apron',u,.018,v,w,.036,d,'cobbles');
    const du=u-.63,dv=v+1.44;
    box(g,'commercial roll-away dumpster body',du,.62,dv,1.37,1.10,.93,'oxidized');
    const lid=box(g,'hinged ribbed steel dumpster lid',du,1.21,dv,1.43,.105,1.04,'metal');
    lid.rotation.x=-.055;
    for(let i=0;i<6;i++)box(g,'pressed steel dumpster lid rib',du-.57+i*.225,1.276,dv,.061,.028,.91,'zinc');
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const tire=cylinder(g,'industrial dumpster caster',du+side*.55,.125,dv+end*.34,.23,.105,'rubber');
        tire.rotation.z=Math.PI/2;
      }
      box(g,'service yard safety bollard',u+side*1.48,.41,v-2.47,.122,.79,.122,'yellowPaint');
    }
    box(g,'weatherproof power cabinet',u+.80,.56,v+1.8,.72,1.11,.39,'zinc');
    box(g,'louvered breaker cabinet door',u+.80,.71,v+1.59,.61,.54,.048,'metal');
    for(let i=0;i<5;i++)box(g,'breaker ventilation slots',u+.80,.53+i*.082,v+1.556,.44,.040,.031,'tin');
    for(let i=0;i<3;i++)box(g,'used wooden delivery pallet',u+.75,.078+i*.103,v+.88,1.20,.083,.88,'timber');
  }

  const cityViewpoints=[
    {u:878,v:781,width:13,depth:14,name:'HARBOR OVERLOOK',face:'west'},
    {u:898,v:667,width:13,depth:13,name:'EAST HARBOR WALK',face:'west'}
  ].filter(({u,v,width,depth})=>{
    const rect={u:u-width/2,v:v-depth/2,w:width,d:depth};
    return [[rect.u,rect.v],[rect.u+width,rect.v],[rect.u,rect.v+depth],[rect.u+width,rect.v+depth]]
      .every(([a,b])=>land(a,b,1.4)&&streetEdge(a,b)>2.9)&&!buildings.some(b=>overlap(rect,b,1.8));
  });

  function dressViewpoint(g,p){
    const {u,v,width,depth,name,face}=p,edge=u+width/2-.52;
    box(g,'waterfront stone overlook floor',u,.021,v,width,.071,depth,'parkBrick');
    box(g,'shoreline low granite base',edge,.23,v,.37,.45,depth,'stone');
    for(const h of [.75,1.14])beam(g,'harbor overlook patinated railing',[edge,h,v-depth/2],
      [edge,h,v+depth/2],.073,.081,'oxidized');
    for(let z=v-depth/2;z<v+depth/2+.1;z+=.58){
      cylinder(g,'overlook railing upright',edge,.77,z,.079,.76,'metal',.072);
    }
    for(const side of [-1,1]){
      bench(g,u-1.1,v+side*3.4,u+8,v+side*3.4);
      lamp(g,u-width*.36,v+side*(depth/2-.62),true);
      box(g,'low dock timber planter',u-1, .26,v+side*(depth/2-.64),3,.50,.83,'timber');
      shrub(g,u-1,v+side*(depth/2-.64),.84,.50);
    }
    sign(g,name,u-width/2+.57,2.3,v-2.4,3.04,.41,face,'#d1e1d8','post');
  }

  function buildStreet(key,ux,vx){
    const g=group('Street detail '+key);
    g.signalsOnStreet=[];
    const inCell=(u,v)=>Math.floor(u/115)===ux&&Math.floor(v/115)===vx;
    for(const seg of streetNetwork){
      if(seg.bridge||seg.l<13)continue;
      for(let k=5;k<seg.l-5;k+=9.4){
        for(const side of [-1,1]){
          const [u,v]=streetPoint(seg,k,side*(seg.w/2+1.45));
          const clear=(x,z,r)=>inCell(x,z)&&land(x,z,1.0)&&streetEdge(x,z)>.60&&!rampAt(x,z)&&
            !buildings.some(b=>overlap(b,{u:x-r,v:z-r,w:r*2,d:r*2},.36));
          if(!clear(u,v,.76)||garageArea(u,v,1.6)||
             (u>700&&u<770&&v>512.8&&v<517.3)||
             (u>748&&u<760&&v>443&&v<477))continue;
          const n=Math.round(k/9.4);
          if(n%2===1){
            const [x,z]=streetPoint(seg,k);
            wetCurb(g,x,z,seg,side,n);
          }
          if(n%4===0){
            lamp(g,u,v,seg.w>16&&side===1);
            curbProps(g,u,v,seg,side);
          }else if(n%4===2){
            // Leave each Robinson Park gate approach free of street furniture.
            const gateClear=(x,z)=>parkEntryPoints.every(([a,b])=>Math.hypot(x-a,z-b)>4.25);
            if(gateClear(u,v))hydrant(g,u,v);
            else {
              for(const shift of [4.6,-4.6,6.0,-6.0]){
                if(k+shift<2||k+shift>seg.l-2)continue;
                const [x,z]=streetPoint(seg,k+shift,side*(seg.w/2+1.45));
                if(gateClear(x,z)&&clear(x,z,.76)&&!garageArea(x,z,1.6)){
                  hydrant(g,x,z);break;
                }
              }
            }
          }else{
            planter(g,u,v,n%3!==0,.83+((n+ux+vx)%4)*.12);
          }
        }
      }
    }
    for(const b of buildings)if(inCell(...b.plan.door))apron(g,b);
    squareFurnishings(g,inCell);
    for(const view of cityViewpoints)if(inCell(view.u,view.v))dressViewpoint(g,view);
    for(const court of alleyCourts)if(inCell(court.u,court.v))decorateAlley(g,court);
    for(const court of residentialCourts)if(inCell(court.u,court.v))decorateResidentialCourt(g,court);
    for(const [u,v] of serviceSites)if(inCell(u,v))deliveryBay(g,u,v);
    for(const subplot of parks){
      if(subplot===originalPark)continue;
      const [u,v,w,d]=subplot;
      for(const side of [-1,1])for(let n=0;n<Math.floor(w/1.7);n++){
        const x=u+1+n*1.7,z=v+d/2+side*(d/2-1.05);
        if(Math.abs(x-u-w*.52)>1.9&&inCell(x,z))shrub(g,x,z,.91,.052,n%5===2);
      }
      for(let i=0;i<10;i++){
        const x=u+6+(i%5)*(w-12)/4,z=v+7+Math.floor(i/5)*(d-14);
        if(inCell(x,z))streetTree(g,x,z,.84+((i*7)%5)*.13);
      }
      if(inCell(u+w*.53,v+d*.55)){
        const x=u+w*.53,z=v+d*.55;
        cylinder(g,'park fountain rim',x,.17,z,5.85,.33,'stone');
        cylinder(g,'park fountain water',x,.348,z,5.28,.04,'pool');
        cylinder(g,'park fountain pedestal',x,.62,z,.58,1.24,'ivory');
        for(let j=0;j<3;j++)makeFish(g,x,z,1.05+j*.40,1.05+j*.40,.368,j*2.399,.48,['koiOrange','koiWhite','koiRed'][j]);
        for(const k of [-1,1])bench(g,x+k*4.7,z+k*3.0,x,z);
      }
    }
    for(const [u,v,h] of [[117,645.3,'GOTHAM HARBOR'],[516.7,350,'BURNSIDE HEIGHTS'],[518,491,'DIAMOND DISTRICT'],
      [414,712,'OLD GOTHAM']]){
      if(!inCell(u,v))continue;
      sign(g,h,u,3.04,v,4.65,.57,'south','#bee3dc','post');
    }
    for(const junction of junctions.values()){
      if(junction.width<11||junction.approaches.length<3)continue;
      for(const leg of junction.approaches){
        const [dx,dz]=leg.heading,side=leg.seg.w/2+1.1;
        if(inCell(leg.u+dz*side-dx*1.31,leg.v-dx*side-dz*1.31))trafficSignal(g,leg);
      }
    }
    parked.forEach(([u,v,north,color],i)=>{if(inCell(u,v))parkVehicle(g,u,v,north,color,i);});
    for(const [u,v] of freightLots){
      if(inCell(u,v)&&!buildings.some(b=>overlap(b,{u:u-2,v:v-3,w:8,d:13},1)))freight(g,u,v);
    }
    for(const [u,v] of [[150,511.2],[303,632.7],[417,720],[521,593],[845,735]]){
      if(inCell(u,v))shelter(g,u,v);
    }
    batchSignalFaces(g);
    finish(g);return g;
  }

  // Low-poly organic surface meshes: shared vertex layouts batch with the city geometry.
  function organicMesh(name,positions,indices,material,parent){
    const m=new B.Mesh(name,scene),data=new B.VertexData(),normals=[],uvs=[];
    B.VertexData.ComputeNormals(positions,indices,normals);
    for(let i=0;i<positions.length;i+=3)uvs.push(positions[i]+.5,positions[i+2]+.5);
    Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
    m.material=materials[material];m.parent=parent;m.isPickable=false;return m;
  }
  function organicLeaf(g,name,u,y,v,length,width,angle,key,pitch=0){
    const p=[0,0,-length*.5,-width*.36,.025,-length*.18,-width*.5,.02,length*.13,0,.03,length*.5,
      width*.5,.02,length*.13,width*.36,.025,-length*.18,0,.10*length,0];
    const ix=[];
    const back=p.slice();p.push(...back);
    for(let i=0;i<6;i++)ix.push(6,(i+1)%6,i,13,i+7,(i+1)%6+7);
    const m=organicMesh(name,p,ix,key,g.root);
    add(g,m,u,y,v,key);m.rotation.y=angle;m.rotation.x=pitch;
    return m;
  }
  // Packed colored geometry: a flower is one connected visual asset, rather than a sphere.
  const plantColor={
    stem:[.20,.39,.15],leaf:[.32,.56,.19],young:[.47,.65,.25],
    pink:[.94,.49,.64],rose:[.77,.25,.43],white:[.96,.92,.80],gold:[.96,.70,.20],
    violet:[.58,.42,.83],center:[.78,.43,.095],grass:[.33,.51,.27],
    grassLight:[.46,.62,.30],grassDark:[.24,.40,.23],stemTan:[.76,.67,.51],
    cap:[.67,.35,.18],capLight:[.86,.62,.35],fungus:[.72,.56,.37]
  };
  function plantBatch(){return {p:[],ix:[],c:[],wind:[]};}
  function plantVertex(q,x,y,z,color,weight=0,phase=0){
    const i=q.p.length/3;q.p.push(x,y,z);q.c.push(...color,1);q.wind.push(weight,phase);return i;
  }
  function plantFace(q,points,color,weights,phase){
    const a=q.p.length/3;
    points.forEach((p,i)=>plantVertex(q,...p,color,weights?.[i]||0,phase));
    for(let i=1;i<points.length-1;i++)q.ix.push(a,a+i,a+i+1);
  }
  function plantStem(q,x,y,z,h,r,phase,lean=.045){
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,b=(i+1)*Math.PI/2;
      plantFace(q,[[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],
        [x+lean+Math.cos(b)*r*.62,y+h,z+Math.sin(b)*r*.62],[x+lean+Math.cos(a)*r*.62,y+h,z+Math.sin(a)*r*.62]],plantColor.stem,[0,0,h*.72,h*.72],phase);
    }
  }
  function plantLeaf(q,x,y,z,a,len,w,phase,weight){
    const dx=Math.cos(a),dz=Math.sin(a),ox=-dz*w*.5,oz=dx*w*.5;
    const base=[x,y,z],left=[x+dx*len*.48+ox,y+len*.19,z+dz*len*.48+oz],
      right=[x+dx*len*.48-ox,y+len*.19,z+dz*len*.48-oz],
      tip=[x+dx*len,y+len*.26,z+dz*len],rib=[x+dx*len*.50,y+len*.26,z+dz*len*.50];
    plantFace(q,[base,left,tip,rib],plantColor.leaf,[weight,weight,weight,weight],phase);
    plantFace(q,[base,rib,tip,right],plantColor.young,[weight,weight,weight,weight],phase);
  }
  function flowerGeometry(q,x,y,z,h,r,kind,seed,animated=true){
    const phase=seed*1.73,wt=animated?h*.75:0,lean=.045,top=x+lean,ty=y+h;
    plantStem(q,x,y,z,h,.018,phase,lean);
    plantLeaf(q,x+.014,y+h*.35,z,seed,.22,.095,phase,animated?h*.20:0);
    plantLeaf(q,x+.025,y+h*.61,z,seed+2.8,.19,.085,phase,animated?h*.38:0);
    const petal=[plantColor.white,plantColor.pink,plantColor.gold,plantColor.violet,plantColor.rose][kind%5];
    const count=kind===2?10:kind===4?7:8;
    for(let k=0;k<count;k++){
      const a=k*Math.PI*2/count+seed*.21,dx=Math.cos(a),dz=Math.sin(a),ox=-dz,oz=dx;
      const p=(distance,side,height)=>[top+dx*distance+ox*side,ty+height,z+dz*distance+oz*side];
      const base=p(r*.15,0,0),left=p(r*.60,r*.25,r*.12),tip=p(r,0,r*(kind===4?.40:.16)),right=p(r*.60,-r*.25,r*.12),ridge=p(r*.65,0,r*.22);
      plantFace(q,[base,left,tip,ridge],petal,[wt,wt,wt,wt],phase);
      plantFace(q,[base,ridge,tip,right],petal.map(c=>c*.90),[wt,wt,wt,wt],phase);
    }
    if(kind===4)for(let k=0;k<5;k++){
      const a=k*1.256+seed,dx=Math.cos(a),dz=Math.sin(a);
      plantFace(q,[[top,ty+.015,z],[top+dx*r*.48-dz*r*.16,ty+r*.42,z+dz*r*.48+dx*r*.16],
        [top+dx*r*.52,ty+r*.67,z+dz*r*.52],[top+dx*r*.48+dz*r*.16,ty+r*.42,z+dz*r*.48-dx*r*.16]],plantColor.pink,[wt,wt,wt,wt],phase);
    }
    for(let k=0;k<10;k++){
      const a=k*Math.PI/5,b=(k+1)*Math.PI/5,rr=r*.26;
      plantFace(q,[[top,ty+r*.14,z],[top+Math.cos(a)*rr,ty+r*.045,z+Math.sin(a)*rr],
        [top+Math.cos(b)*rr,ty+r*.045,z+Math.sin(b)*rr]],kind===2?plantColor.center:plantColor.gold,[wt,wt,wt],phase);
    }
    if(!animated)q.wind.fill(0);
  }
  function coloredPlantMesh(name,q,parent,updatable=false){
    if(!q.ix.length)return null;
    const m=new B.Mesh(name,scene),data=new B.VertexData(),normals=[],uvs=[];
    B.VertexData.ComputeNormals(q.p,q.ix,normals);
    for(let i=0;i<q.p.length;i+=3)uvs.push(0,0);
    Object.assign(data,{positions:q.p,indices:q.ix,normals,uvs,colors:q.c});data.applyToMesh(m,updatable);
    m.material=materials.floraMixed;m.parent=parent;m.isPickable=false;return m;
  }
  function modeledFlower(g,u,y,v,h,r,kind,seed){
    const q=plantBatch();flowerGeometry(q,0,0,0,h,r,kind,seed,false);
    return add(g,coloredPlantMesh('individual sculpted flower with petals and leaves',q,g.root),u,y,v,'floraMixed');
  }
  function modeledTomato(g,u,y,v,r,key,seed){
    const pos=[],ix=[],rings=[[-.78,.18],[-.66,.65],[-.32,.97],[.13,1],[.49,.91],[.68,.60],[.60,.15]],n=12;
    for(const [height,width] of rings)for(let j=0;j<n;j++){
      const a=j*Math.PI*2/n,rr=r*width*(1+.075*Math.cos(a*5+seed));
      pos.push(rr*Math.cos(a),height*r,rr*Math.sin(a));
    }
    for(let j=0;j<rings.length-1;j++)for(let k=0;k<n;k++){
      const a=j*n+k,b=j*n+(k+1)%n,c=a+n,d=b+n;ix.push(a,b,c,b,d,c);
    }
    const m=organicMesh('lobed tomato with recessed stem crown',pos,ix,key,g.root);
    add(g,m,u,y,v,key);
    const q=plantBatch();
    for(let k=0;k<5;k++)plantLeaf(q,0,r*.67,0,k*1.256+seed,r*.73,r*.28,0,0);
    const top=coloredPlantMesh('tomato green star calyx',q,g.root);
    add(g,top,u,y,v,'floraMixed');
    beam(g,'tomato attached fruit stem',[u,y+r*.63,v],[u-.04,y+r+.045,v+.025],.018,.018,'gardenVine');
  }
  function sculptedLily(g,u,v,y,r,angle,key,flower){
    const pos=[0,.012,0],ind=[],n=24;
    for(let i=0;i<=n;i++){
      const a=.30+(Math.PI*2-.60)*i/n,rr=r*(1+.028*Math.sin(i*2.1));
      pos.push(rr*Math.sin(a),.014*Math.cos(a*2),rr*Math.cos(a));
    }
    for(let i=1;i<=n;i++)ind.push(0,i+1,i);
    const leaf=organicMesh('notched floating water lily leaf',pos,ind,key,g.root);
    add(g,leaf,u,y,v,key);leaf.rotation.y=angle;
    for(let k=0;k<5;k++){
      const a=angle+.70+k*1.04;
      beam(g,'fine radial lily vein',[u,y+.025,v],[u-Math.sin(a)*r*.82,y+.023,v+Math.cos(a)*r*.82],.016,.012,'lilyVein');
    }
    if(!flower)return;
    const petal=flower===1?'petalPink':'petalIvory';
    for(let ring=0;ring<2;ring++){
      const count=ring?7:10,reach=r*(ring?.21:.40);
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count+ring*.3;
        organicLeaf(g,'sculpted lotus petal',u-Math.sin(a)*reach,y+.055+ring*.055,v+Math.cos(a)*reach,
          r*(ring?.48:.72),r*(ring?.19:.25),a,petal,-.37-ring*.20);
      }
    }
    cylinder(g,'golden water lily stamen',u,y+.12,v,r*.28,.065,'petalGold');
  }
  // Fish use tapered cross-section rings, forked tails and independent tail motion.
  // Bodies ride just below/through the opaque stylized water surface so they are readable from overhead.
  function makeFish(g,cu,cv,rx,rz,waterY,phase,scale,key){
    const f=new B.TransformNode('swimming ornamental koi',scene);f.parent=g.root;
    const rings=[[-.46,.025,.035],[-.32,.082,.078],[-.10,.137,.112],[.15,.143,.113],[.33,.092,.072],[.43,.018,.024]];
    const p=[],ix=[],n=10;
    for(const [z,w,h] of rings)for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n;p.push(Math.cos(a)*w*scale,Math.sin(a)*h*scale,z*scale);
    }
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;ix.push(a,c,b,b,c,d);
    }
    organicMesh('tapered koi body',p,ix,key,f);
    const tail=new B.TransformNode('flexing forked koi tail',scene);tail.parent=f;tail.position.z=-.43*scale;
    function fin(name,coords,tri,mat,parent){
      const two=tri.slice(),count=coords.length/3;
      for(let i=0;i<tri.length;i+=3)two.push(tri[i]+count,tri[i+2]+count,tri[i+1]+count);
      return organicMesh(name,coords.concat(coords).map(x=>x*scale),two,mat,parent);
    }
    fin('forked translucent-looking tail',[0,0,0,-.19,.014,-.27,0,.01,-.18,.19,.014,-.27],[0,1,2,0,2,3],'koiFin',tail);
    for(const k of [-1,1]){
      fin('pectoral swimming fin',[k*.10,.018,.12,k*.24,.01,-.08,k*.09,.01,-.17],[0,1,2],'koiFin',f);
      const eye=B.MeshBuilder.CreateSphere('tiny koi eye',{diameter:.036*scale,segments:4},scene);
      eye.parent=f;eye.position.set(k*.071*scale,.052*scale,.33*scale);eye.material=materials.fishEye;eye.isPickable=false;
    }
    const marking=B.MeshBuilder.CreateSphere('koi dorsal color patch',{diameter:1,segments:6},scene);
    marking.parent=f;marking.scaling.set(.17*scale,.036*scale,.23*scale);
    marking.position.set(0,.105*scale,.04*scale);marking.material=materials[key==='koiWhite'?'koiRed':'koiWhite'];marking.isPickable=false;
    const fish={f,tail,cu,cv,rx,rz,waterY,phase,scale,speed:.16+.055*(phase%3)};
    (g.fish||(g.fish=[])).push(fish);poseFish(fish,0);return fish;
  }
  function poseFish(o,t){
    const a=o.phase+t*o.speed,r=1+.065*Math.sin(t*.55+o.phase*2);
    const u=o.cu+Math.cos(a)*o.rx*r,v=o.cv+Math.sin(a)*o.rz*r;
    const [x,z]=toWorld(u,v);
    o.f.position.set(x,o.waterY+.025*o.scale+Math.sin(t*1.7+o.phase)*.012,z);
    o.f.rotation.y=Math.atan2(Math.sin(a)*o.rx,Math.cos(a)*o.rz);
    o.tail.rotation.y=Math.sin(t*5.6+o.phase)*.32;
  }

  const pondTexture=new B.DynamicTexture('Robinson Park wind ripples',{width:256,height:128},scene,true);
  const pondPaint=pondTexture.getContext(), pondPixels=pondPaint.createImageData(256,128);
  for(let z=0;z<128;z++)for(let x=0;x<256;x++){
    const u=x/256*Math.PI*2,v=z/128*Math.PI*2;
    const low=Math.cos(2*u+v)*Math.sin(3*v-u);
    const thread=Math.pow(.5+.5*Math.sin(9*v+3*u+1.45*Math.sin(2*u-v)),10)*(0.50+.28*Math.sin(5*u-2*v));
    const i=(z*256+x)*4;
    const gray=143+low*22+thread*75;
    pondPixels.data[i]=gray*.89;
    pondPixels.data[i+1]=gray*.98;
    pondPixels.data[i+2]=gray;
    pondPixels.data[i+3]=255;
  }
  pondPaint.putImageData(pondPixels,0,0);pondTexture.update();
  pondTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;
  pondTexture.wrapV=B.Texture.WRAP_ADDRESSMODE;
  pondTexture.anisotropicFilteringLevel=4;
  materials.parkWater.diffuseTexture=pondTexture;
  materials.parkWater.emissiveTexture=pondTexture;
  materials.parkWater.emissiveColor.set(.035,.071,.083);
  materials.parkWater.specularColor.set(.19,.26,.28);
  materials.parkWater.specularPower=42;

  const robinson=group('Robinson Park');
  const parkFences=[], parkFurniture=[], parkPaths=[];
  const fountain=[355.5,568], pond={u:340.3,v:593.4,rx:9.15,rz:10.4};
  const greenhouse={u:367.6,v:535.0,w:14,d:20};
  const stage={u:372.45,v:593.1,r:4.05};
  const pondBridge={west:328.2,east:352.6,halfWidth:1.63};
  function ellipse(u,v,rx,rz,count=48,offset=0){
    return Array.from({length:count},(_,i)=>{
      const a=offset+(i/count)*Math.PI*2;
      return [u+Math.cos(a)*rx,v+Math.sin(a)*rz];
    });
  }
  function parkRing(name,u,v,inner,outer,y,key){
    const first=ellipse(u,v,inner,inner,48),second=ellipse(u,v,outer,outer,48);
    const m=new B.Mesh(name,scene), data=new B.VertexData(),positions=[],indices=[],uvs=[],normals=[];
    for(let i=0;i<48;i++){
      const j=(i+1)%48,base=positions.length/3;
      for(const [a,b] of [first[i],second[i],second[j],first[j]]){
        positions.push(toWorld(a,b)[0],y,toWorld(a,b)[1]);normals.push(0,1,0);uvs.push(a/2.7,b/2.7);
      }
      indices.push(base,base+2,base+1,base,base+3,base+2);
    }
    Object.assign(data,{positions,indices,normals,uvs});
    data.applyToMesh(m);add(robinson,m,-86,0,657.4,key);
  }
  // Generate a single non-overlapping paved network. Keep curbs only on its exposed edges.
  const parkQuads=[],parkEdges=[];
  const area2=p=>p.reduce((a,b,i)=>{const c=p[(i+1)%p.length];return a+b[0]*c[1]-b[1]*c[0];},0);
  const ccw=p=>area2(p)<0?[...p].reverse():p;
  const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
  const overlaps=(a,b,pad=0)=>a[0]<=b[2]+pad&&a[2]+pad>=b[0]&&a[1]<=b[3]+pad&&a[3]+pad>=b[1];
  const edgeValue=(p,a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  function halfPlane(poly,a,b,keepInside){
    const result=[];
    for(let i=0;i<poly.length;i++){
      const p=poly[i],q=poly[(i+1)%poly.length];
      const vp=edgeValue(p,a,b),vq=edgeValue(q,a,b);
      const ip=keepInside?vp>=-1e-9:vp<=1e-9,iq=keepInside?vq>=-1e-9:vq<=1e-9;
      if(ip)result.push(p);
      if(ip!==iq&&Math.abs(vp-vq)>1e-12){
        const t=vp/(vp-vq);result.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
      }
    }
    return result;
  }
  const goodPoly=p=>p.length>=3&&Math.abs(area2(p))>1e-7;
  function subtractConvex(poly,clip){
    const result=[];let remainder=poly;
    for(let i=0;i<clip.length&&goodPoly(remainder);i++){
      const a=clip[i],b=clip[(i+1)%clip.length];
      const outside=halfPlane(remainder,a,b,false);
      if(goodPoly(outside))result.push(outside);
      remainder=halfPlane(remainder,a,b,true);
    }
    return result;
  }
  function parkPath(points,width){
    const control=points.map(([u,v])=>new B.Vector3(u,0,v));
    const spline=B.Curve3.CreateCatmullRomSpline(control,10,false).getPoints().map(p=>[p.x,p.z]);
    const id=parkPaths.length;
    parkPaths.push({points:spline,width});
    const left=[],right=[];
    for(let i=0;i<spline.length;i++){
      const a=spline[Math.max(0,i-1)],b=spline[Math.min(spline.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)||1,p=spline[i];
      left.push([p[0]-dz/d*width/2,p[1]+dx/d*width/2]);
      right.push([p[0]+dz/d*width/2,p[1]-dx/d*width/2]);
    }
    for(let i=1;i<left.length;i++){
      const poly=ccw([left[i-1],right[i-1],right[i],left[i]]);
      if(!goodPoly(poly))continue;
      parkQuads.push({poly,bb:bounds(poly),id});
      parkEdges.push({a:left[i-1],b:left[i],id},{a:right[i-1],b:right[i],id});
    }
  }
  parkPath([[367.6,514.95],[367.6,525.5],[367.6,543.2],[365.3,550],[358.1,559.4]],3.65);
  parkPath([[325.25,570.65],[333.3,570.7],[340.4,569.5],[347.2,567.9]],3.45);
  parkPath([[385.3,567.8],[379.1,567.8],[370.4,567.3],[364.0,567.4]],3.65);
  parkPath([[355.4,616.35],[355.4,605.5],[355.0,591.7],[355.7,579.6],[355.7,577.1]],3.65);
  parkPath([[355.0,594.0],[362.5,591.0],[367.1,588.6],[372.5,587.2],[376.6,579.8],[377.7,567.7]],2.55);
  parkPath([[332.7,570.6],[330.5,577],[329.15,584],[328.0,590.5],[328.2,593.4]],2.48);
  parkPath([[352.4,593.4],[354.1,593.9],[355.1,594.0]],2.36);
  parkPath([[355.4,605.5],[347.2,611.0],[337.0,611.0],[331.2,605.6],[330.9,601.3],[328.2,593.4]],2.15);
  parkPath([[365.5,548.7],[377.1,548.8],[378.7,556.0],[377.7,567.7]],2.55);
  parkPath([[332.7,570.6],[333.0,561.3],[336.5,552.3],[344.7,550.5],[355.4,552.4],[365.0,550.4]],2.35);

  const parkFountainOutline=ellipse(...fountain,10.42,10.42,48);
  const parkStageOutline=ellipse(stage.u,stage.v,10.15,9.1,42);
  const parkPondOutline=ellipse(pond.u,pond.v,pond.rx+1.02,pond.rz+1.02,54);
  const parkGreenhouseOutline=[
    [greenhouse.u-greenhouse.w/2-.11,greenhouse.v-greenhouse.d/2-.11],
    [greenhouse.u+greenhouse.w/2+.11,greenhouse.v-greenhouse.d/2-.11],
    [greenhouse.u+greenhouse.w/2+.11,greenhouse.v+greenhouse.d/2+.11],
    [greenhouse.u-greenhouse.w/2-.11,greenhouse.v+greenhouse.d/2+.11]
  ];
  const parkBridgeOutline=[[pondBridge.west,pond.v-pondBridge.halfWidth],[pondBridge.east,pond.v-pondBridge.halfWidth],
    [pondBridge.east,pond.v+pondBridge.halfWidth],[pondBridge.west,pond.v+pondBridge.halfWidth]];
  const parkPavedDestinations=[parkFountainOutline,parkStageOutline,parkPondOutline,parkGreenhouseOutline,parkBridgeOutline]
    .map(p=>({poly:ccw(p),bb:bounds(p),id:-1}));
  function buildParkWalks(){
    const positions=[],indices=[],uvs=[],normals=[],occupied=[...parkPavedDestinations];
    for(const q of parkQuads){
      let pieces=[q.poly];
      for(const c of occupied){
        if(!overlaps(q.bb,c.bb))continue;
        pieces=pieces.flatMap(p=>overlaps(bounds(p),c.bb)?subtractConvex(p,c.poly):[p]);
        if(!pieces.length)break;
      }
      for(const p of pieces){
        if(!goodPoly(p))continue;
        const poly=ccw(p),base=positions.length/3;
        for(const [u,v] of poly){
          const [x,z]=toWorld(u,v);positions.push(x,.049,z);normals.push(0,1,0);uvs.push(u/2.7,v/2.7);
        }
        for(let i=1;i<poly.length-1;i++)indices.push(base,base+i+1,base+i);
      }
      occupied.push(q);
    }
    if(indices.length){
      const m=new B.Mesh('joined Robinson Park paving',scene),data=new B.VertexData();
      Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
      add(robinson,m,-86,0,657.4,'cobbles');
    }
  }
  // Convex segment clipping with a curb-width margin; no trim survives inside another walk or plaza.
  function exposedParkEdge(a,b,blockers,margin=.10){
    let spans=[[0,1]],bb=bounds([a,b]);
    for(const c of blockers){
      if(!overlaps(bb,c.bb,margin))continue;
      let lo=0,hi=1;
      for(let i=0;i<c.poly.length;i++){
        const p=c.poly[i],q=c.poly[(i+1)%c.poly.length],m=margin*Math.hypot(q[0]-p[0],q[1]-p[1]);
        const f=edgeValue(a,p,q)+m,g=edgeValue(b,p,q)+m,d=g-f;
        if(Math.abs(d)<1e-10){if(f<0){lo=1;hi=0;break;}continue;}
        const t=-f/d;if(d>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
        if(lo>=hi)break;
      }
      if(lo>=hi)continue;
      spans=spans.flatMap(([x,y])=>hi<=x||lo>=y?[[x,y]]:[[x,Math.max(x,lo)],[Math.min(y,hi),y]].filter(([j,k])=>k-j>1e-5));
      if(!spans.length)break;
    }
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    return spans.filter(([x,y])=>(y-x)*length>.035).map(([x,y])=>[at(x),at(y)]);
  }
  buildParkWalks();
  for(const e of parkEdges){
    const blockers=parkPavedDestinations.concat(parkQuads.filter(q=>q.id!==e.id));
    for(const span of exposedParkEdge(e.a,e.b,blockers))lines(span,'stone',robinson,.17,.050,.083);
  }
  function parkTrim(outline,blockers,width,y,height){
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      for(const span of exposedParkEdge(a,b,blockers,width/2))lines(span,'stone',robinson,width,y,height);
    }
  }

  function parkFence(a,b){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.6)return;
    parkFences.push([a,b]);
    for(const y of [.22,.88,1.28])beam(robinson,'wrought iron park fence rail',
      [a[0],y,a[1]],[b[0],y,b[1]],y===.22?.16:.058,y===.22?.28:.058,y===.22?'stone':'fence');
    const poles=Math.ceil(len/.42);
    for(let i=0;i<=poles;i++){
      const t=i/poles,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
      box(robinson,'fence upright with pointed finial',u,.84,v,.035,1.25,.035,'metal');
      if(i%8===0)box(robinson,'fence anchor',u,.77,v,.105,1.49,.105,'fence');
    }
  }
  for(let i=0;i<parkOutline.length;i++){
    const a=parkOutline[i],b=parkOutline[(i+1)%parkOutline.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const gate=parkEntryPoints.find(p=>distance(...p,a,b)<.11);
    if(!gate){parkFence(a,b);continue;}
    const du=(b[0]-a[0])/len,dv=(b[1]-a[1])/len;
    const s=[gate[0]-du*2.65,gate[1]-dv*2.65],t=[gate[0]+du*2.65,gate[1]+dv*2.65];
    parkFence(a,s);parkFence(t,b);
    for(const [u,v] of [s,t]){
      box(robinson,'dressed stone garden gate pier',u,1.41,v,.82,2.82,.82,'stone');
      box(robinson,'gate pier plinth',u,.26,v,1.04,.52,1.04,'parkBrick');
      box(robinson,'gate pier capital',u,2.68,v,1.06,.22,1.06,'ivory');
      cylinder(robinson,'ornamental gate lantern',u,2.97,v,.39,.42,'amber',.31);
      cylinder(robinson,'lantern crown',u,3.25,v,.58,.15,'metal',.18);
    }
    beam(robinson,'park gateway lintel',[s[0],3.37,s[1]],[t[0],3.37,t[1]],.17,.30,'metal');
    const face=i===0?'north':i===1?'east':i===2?'south':'west';
    sign(robinson,'ROBINSON PARK',gate[0]+(face==='east'?.16:face==='west'?-.16:0),3.38,
      gate[1]+(face==='south'?.16:face==='north'?-.16:0),4.68,.48,face,'#e7d3a6');
  }

  function bench(g,u,v,lookU,lookV,y=.008){
    const angle=Math.atan2(u-lookU,lookV-v),dx=Math.sin(angle),dz=Math.cos(angle);
    const part=(s,h,t,w,height,d,key)=>{
      const m=box(g,'park bench '+key,u+s*dz-t*dx,y+h,v+s*dx+t*dz,w,height,d,key);
      m.rotation.y=angle;
    };
    contactShade(g,'shade beneath the park bench',u,v,y,2.27,1.10,angle);
    for(const arm of [-1,1]){
      part(arm*.804,.21,-.037,.084,.42,.562,'fence');
      part(arm*.865,.67,-.047,.104,.07,.516,'metal');
    }
    for(let i=0;i<5;i++)part(0,.442,.241-i*.108,1.92,.075,.091,'timber');
    for(let i=0;i<4;i++)part(0,.556+i*.112,-.255,1.92,.086,.074,'timber');
  }
  const mainBenches=[
    [346.9,562.1,...fountain],[363.6,573.8,...fountain],
    [365.1,582.8,stage.u,stage.v],[378.2,585.7,stage.u,stage.v],
    [335.2,607.2,pond.u,pond.v],[345.6,606.2,pond.u,pond.v],
    [376.8,542.9,greenhouse.u,greenhouse.v],[357.9,521.5,greenhouse.u,greenhouse.v],
    [376.1,608.0,stage.u,stage.v],[332.8,550.8,...fountain]
  ];
  const parkSeats=mainBenches.filter(([u,v])=>!parkPaths.some(p=>
    p.points.slice(1).some((b,i)=>distance(u,v,p.points[i],b)<p.width/2+1.22)));
  for(const [u,v,lookU,lookV] of parkSeats){
    bench(robinson,u,v,lookU,lookV);
    parkFurniture.push([u,v,.83]);
    box(robinson,'bench recess stone pad',u,.014,v,2.43,.028,1.66,'parkBrick');
  }

  const [fu,fv]=fountain;
  parkRing('octagonal fountain plaza inlaid stone',fu,fv,6.62,10.42,.055,'parkBrick');
  parkRing('fountain coping ring',fu,fv,6.4,6.81,.37,'ivory');
  parkTrim(ellipse(fu,fv,10.48,10.48,48),parkQuads,.18,.060,.024);
  add(robinson,B.MeshBuilder.CreateCylinder('sculpted fountain outer base',{
    height:.352,diameter:13.44,tessellation:48
  },scene),fu,.174,fv,'stone');
  surface(robinson,'animated central fountain surface',ellipse(fu,fv,6.47,6.47),.357,'parkWater');
  cylinder(robinson,'stepped fountain pediment',fu,.56,fv,2.56,.44,'parkBrick',2.24);
  cylinder(robinson,'molded fountain column',fu,1.39,fv,.92,1.42,'limestone',.64);
  cylinder(robinson,'lower scalloped bowl',fu,2.26,fv,3.74,.40,'bronzeStatue',3.94);
  cylinder(robinson,'upper tier stem',fu,2.70,fv,.68,.61,'ivory',.54);
  cylinder(robinson,'cast bronze crown bowl',fu,3.11,fv,1.77,.33,'bronzeStatue',2.23);
  cylinder(robinson,'fountain crown finial',fu,3.56,fv,.32,.63,'bronzeStatue',.085);
  const fountainDrops=[];
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6,dx=Math.cos(a),dz=Math.sin(a),start=[fu+5.66*dx,.45,fv+5.66*dz];
    cylinder(robinson,'fountain nozzle',start[0],.40,start[2],.17,.16,'bronzeStatue',.11);
    const points=Array.from({length:13},(_,i)=>{
      const t=i/12;
      return new B.Vector3(toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz)[0],
        .454+Math.sin(t*Math.PI)*1.16,toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz)[1]);
    });
    const jet=B.MeshBuilder.CreateTube('curved fountain jet',{path:points,radius:.025,tessellation:5},scene);
    add(robinson,jet,-86,0,657.4,'streamWater');
    for(let i=0;i<2;i++){
      const drop=add(robinson,B.MeshBuilder.CreateSphere('traveling fountain droplets',{diameter:.075,segments:3},scene),
        ...start,'streamWater',false);
      fountainDrops.push({drop,start,dx,dz,phase:n*.21+i*.49});
    }
  }

  const pondBank=ellipse(pond.u,pond.v,pond.rx+1.02,pond.rz+1.02,54);
  surface(robinson,'reflection pond stone shoreline',pondBank,.047,'parkBrick');
  surface(robinson,'reflection pond water',ellipse(pond.u,pond.v,pond.rx,pond.rz,54),.060,'parkWater');
  parkTrim(pondBank,parkQuads.concat([parkPavedDestinations[4]]),.19,.089,.141);
  // Keep the original RNG sequence for unrelated city geometry.
  for(let i=0;i<30;i++){const a=i*2.4;if(Math.abs(pond.rz*Math.sin(a)*(1-.32/pond.rz))>=2.4)random();}
  for(let i=0;i<19;i++){const a=2.399*i,r=.38+(i%4)*.13;if(Math.abs(Math.sin(a)*pond.rz*r)>=2&&i%3===0)for(let j=0;j<5;j++)random();}
  // Natural clusters, no angular rock bases or rigid square reed blocks.
  for(let i=0;i<12;i++){
    const a=i*2.399, u=pond.u+(pond.rx-.48)*Math.cos(a),v=pond.v+(pond.rz-.5)*Math.sin(a);
    if(Math.abs(v-pond.v)<2.35)continue;
    for(let k=0;k<4;k++){
      const x=u+Math.sin(i+k*1.7)*.20,z=v+Math.cos(i+k*1.7)*.20,h=.28+(k%3)*.10;
      beam(robinson,'slender curved aquatic stem',[x,.069,z],[x+.08,h,z+.07],.025,.025,'gardenVine');
      organicLeaf(robinson,'tapered aquatic leaf',x+.045,h*.61,z,.34,.085,a+k,'lilyGreen',-1.02);
    }
  }
  for(let i=0;i<40;i++){
    const a=i*2.399963,r=.25+.69*((i*17%41)/40);
    const u=pond.u+Math.cos(a)*pond.rx*r,v=pond.v+Math.sin(a)*pond.rz*r;
    if(Math.abs(v-pond.v)<pondBridge.halfWidth+.55)continue;
    const radius=.29+(i%5)*.057;
    sculptedLily(robinson,u,v,.083,radius,a,['lilyGreen','lilyLight','lilyDeep'][i%3],i%4===0?1+(Math.floor(i/4)%2):0);
  }
  for(let i=0;i<12;i++)makeFish(robinson,pond.u,pond.v,3.4+(i%3)*1.75,4.4+(i%3)*1.65,.060,
    i*2.399,.74+(i%4)*.12,['koiOrange','koiWhite','koiRed','koiBlack'][i%4]);
  for(let i=0;i<6;i++)makeFish(robinson,fu,fv,2.55+(i%3)*1.05,2.55+(i%3)*1.05,.357,
    i*2.399,.60+(i%3)*.08,['koiOrange','koiWhite','koiRed'][i%3]);
  function parkBridgeHeight(u){
    const t=Math.max(0,Math.min(1,(u-pondBridge.west)/(pondBridge.east-pondBridge.west)));
    return .042+Math.sin(Math.PI*t)*1.12;
  }
  for(let i=0;i<30;i++){
    const a=pondBridge.west+i*(pondBridge.east-pondBridge.west)/30;
    const b=a+(pondBridge.east-pondBridge.west)/30,center=(a+b)/2,h=parkBridgeHeight(center);
    const step=box(robinson,'arched footbridge wearing course',center,h-.13,pond.v,(b-a)+.038,.26,
      pondBridge.halfWidth*2,'cobbles');
    step.rotation.z=-Math.atan2(parkBridgeHeight(b)-parkBridgeHeight(a),b-a);
    for(const side of [-1,1]){
      const z=pond.v+side*pondBridge.halfWidth;
      beam(robinson,'curved iron bridge handrail',[a,parkBridgeHeight(a)+.83,z],[b,parkBridgeHeight(b)+.83,z],.11,.092,'fence');
      beam(robinson,'bridge stone edge course',[a,parkBridgeHeight(a)+.075,z],[b,parkBridgeHeight(b)+.075,z],.21,.17,'stone');
      if(i%2===0)box(robinson,'bridge iron baluster',center,h+.43,z,.062,.82,.077,'metal');
    }
  }

  const {u:gu,v:gv,w:gw,d:gd}=greenhouse, gx=gw/2,gz=gd/2;
  box(robinson,'conservatory tiled foundation',gu,.035,gv,gw+.22,.086,gd+.22,'tile');
  for(const k of [-1,1]){
    box(robinson,'conservatory masonry dwarf wall',gu+k*gx,.43,gv,.38,.86,gd,'parkBrick');
    const pane=box(robinson,'conservatory sage glass side wall',gu+k*gx,2.48,gv,.039,3.26,gd,'conservatoryGlass');
    pane.material.needDepthPrePass=false;
    for(let t=-gz;t<=gz+.01;t+=2.5){
      const z=gv+t,u=gu+k*gx;
      box(robinson,'decorative cast-iron conservatory column',u,2.27,z,.165,4.56,.165,'metal');
      box(robinson,'conservatory column stone base',u,.22,z,.39,.44,.40,'stone');
      beam(robinson,'arched pitched conservatory roof rib',[u,4.22,z],[gu,6.78,z],.145,.145,'metal');
      if(t<gz)for(const level of [1.15,2.59,3.70]){
        beam(robinson,'window sash mullion',[u,level,z],[u,level,Math.min(gv+gz,z+2.5)],.072,.069,'fence');
      }
    }
    const roof=box(robinson,'glazed Gothic roof panel',gu+k*gx*.5,5.50,gv,Math.hypot(gx,2.56),.037,gd,'conservatoryGlass');
    roof.rotation.z=k*Math.atan2(2.56,gx);
    for(const t of [-gz+.03,gz-.03]){
      box(robinson,'conservatory fixed entry glazing',gu+k*(gx+1.82)/2,1.99,gv+t,gx-1.82,3.98,.040,'conservatoryGlass');
      box(robinson,'conservatory upright door surround',gu+k*1.79,1.64,gv+t,.20,3.29,.25,'metal');
      beam(robinson,'arched doorway crown',[gu+k*1.78,3.18,gv+t],[gu,4.10,gv+t],.20,.20,'metal');
    }
    for(let i=0;i<5;i++){
      const u=gu+k*4.65,v=gv-7.0+i*3.48;
      cylinder(robinson,'ceramic conservatory urn',u,.50,v,1.15,.88,'parkBrick',1.41);
      if(i===1||i===3){
        streetTree(robinson,u,v,.58,.87);
      }else{
        shrub(robinson,u,v,1.26,.91,i%2===0);
        for(let j=0;j<7;j++){
          const a=j*2.4,dx=Math.cos(a)*.46,dz=Math.sin(a)*.47;
          const y=1.35+(j%4)*.102;
          beam(robinson,'conservatory flower stalk',[u,.90,v],[u+dx,y,v+dz],.022,.026,'leafDark');
          modeledFlower(robinson,u+dx,y-.065,v+dz,.12,.12,j%3,j);
        }
      }
      parkFurniture.push([u,v,.64]);
    }
    box(robinson,'conservatory string course',gu+k*gx,4.18,gv,.23,.16,gd+.21,'metal');
  }
  box(robinson,'oxidized copper conservatory ridge',gu,6.81,gv,.145,.21,gd+.26,'copperRoof');
  sign(robinson,'BOTANICAL CONSERVATORY',gu,4.17,gv+gz+.15,5.44,.48,'south','#cbe7cb');
  sign(robinson,'BOTANICAL CONSERVATORY',gu,4.17,gv-gz-.15,5.44,.48,'north','#cbe7cb');

  const stageOuter=ellipse(stage.u,stage.v,stage.r,stage.r,8,Math.PI/8);
  surface(robinson,'performance plaza flagstones',parkStageOutline,.043,'parkBrick');
  surface(robinson,'bandstand timber floor',stageOuter,.402,'timber');
  const oct=B.MeshBuilder.CreateCylinder('octagonal bandshell raised platform',{
    diameter:stage.r*2,height:.388,tessellation:8
  },scene);
  add(robinson,oct,stage.u,.194,stage.v,'stone').rotation.y=Math.PI/8;
  for(let i=0;i<3;i++){
    box(robinson,'broad performance pavilion stair tread',stage.u,.061+i*.066,stage.v-4.38+i*.33,3.25,.122+i*.13,.38,'limestone');
  }
  for(let i=0;i<8;i++){
    const [u,v]=stageOuter[i];
    cylinder(robinson,'cast iron pavilion column',u,2.26,v,.20,3.72,'metal',.136);
    cylinder(robinson,'stone column shoe',u,.57,v,.41,.32,'ivory',.34);
    cylinder(robinson,'brass pavilion capital',u,4.01,v,.33,.27,'brass',.47);
    parkFurniture.push([u,v,.18]);
    const [a,b]=stageOuter[(i+1)%8];
    beam(robinson,'ornamental fascia below copper roof',[u,4.06,v],[a,4.06,b],.22,.32,'copperRoof');
  }
  const roof=add(robinson,B.MeshBuilder.CreateCylinder('standing seam octagonal copper pavilion roof',{
    diameterBottom:8.98,diameterTop:.29,height:2.35,tessellation:8
  },scene),stage.u,5.32,stage.v,'copperRoof');
  roof.rotation.y=Math.PI/8;
  cylinder(robinson,'pavilion bronze roof apex finial',stage.u,6.65,stage.v,.24,.67,'brass',.075);
  for(const [u,v] of ellipse(stage.u,stage.v,4.45,4.45,8,Math.PI/8)){
    beam(robinson,'hand-seamed copper roof rib',[u,4.17,v],[stage.u,6.50,stage.v],.081,.081,'oxidized');
  }
  cylinder(robinson,'suspended bandstand lamp',stage.u,3.85,stage.v,.54,.30,'amber',.36);

  const grove=[[330.25,550.95,1.22],[337.15,555.9,1.28],[343.9,547.6,.98],[350.7,554.8,1.11],
    [330.4,564.4,1.0],[333.2,575.1,1.13],[339.4,577.8,1.20],[347.1,578.0,.97],
    [332.2,608.6,1.18],[344.4,613.1,1.32],[351.2,608.9,.95],[363.4,610.9,1.26],
    [380.7,610.0,1.17],[381.2,593.1,.88],[381.2,578.0,.98],[380.3,562.2,1.04],[380.3,546.1,1.02],
    [379.0,527.35,1.05],[355.65,537.0,.93]];
  for(const [u,v,s] of grove){
    streetTree(robinson,u,v,s);
    parkFurniture.push([u,v,.22]);
  }
  for(const [u,v] of [[331.3,548],[335.6,549],[344,548],[358.2,547],[373.2,552],[380.8,548],
    [381.4,571.5],[380.1,583.0],[376.8,612.1],[363.9,613],[348.6,613.7],[333.3,605.1],[333.2,578.9]]){
    for(let j=0;j<5;j++){
      const x=u+(j-2)*.66,z=v+Math.sin(j*1.41)*.28;
      shrub(robinson,x,z,.72,.02,j===2);
      if(j%2===0)for(let k=0;k<3;k++)modeledFlower(robinson,x+(k-1)*.15,.25,z+.22,.40+k*.065,.13,(j+k)%5,u+k);
    }
  }
  for(const [u,v] of [[359.2,611.7],[351.6,596.6],[360.7,581.9],[368.7,572.2],[342.7,572.6],
    [332.5,567.9],[370.65,520.2],[371.5,546.3],[371.9,586.5],[378.6,603.7]])lamp(robinson,u,v);
  finish(robinson);

  function parkHeight(u,v){
    if(u>=pondBridge.west&&u<=pondBridge.east&&Math.abs(v-pond.v)<pondBridge.halfWidth)return parkBridgeHeight(u);
    const front=stage.v-4.59,back=stage.v-3.60;
    if(Math.abs(u-stage.u)<1.64&&v>front&&v<back)return .402*Math.min(1,(v-front)/(back-front));
    if(inside(u,v,stageOuter))return .402;
    if(Math.abs(u-gu)<gx&&Math.abs(v-gv)<gz)return .078;
    return null;
  }
  function parkWalkBlocked(u,v,radius,y=0,air=false){
    if(!parkContains(u,v)&&!(u>326&&u<385&&v>515&&v<616))return false;
    if((!air||y<1.53)&&parkFences.some(([a,b])=>distance(u,v,a,b)<radius+.095))return true;
    if(parkFurniture.some(([a,b,r])=>Math.hypot(u-a,v-b)<radius+r))return true;
    if(Math.hypot(u-fu,v-fv)<6.71+radius)return true;
    const onBridge=u>pondBridge.west&&u<pondBridge.east&&Math.abs(v-pond.v)<pondBridge.halfWidth-radius;
    if(!onBridge&&Math.hypot((u-pond.u)/(pond.rx+radius),(v-pond.v)/(pond.rz+radius))<1)return true;
    if(Math.abs(v-gv)<gz+radius&&Math.abs(Math.abs(u-gu)-gx)<radius+.20)return true;
    return Math.abs(u-gu)<gx+radius&&Math.abs(u-gu)>1.69-radius&&Math.abs(Math.abs(v-gv)-gz)<radius+.10;
  }
  function animatePark(u,v){
    const visible=Math.hypot(u-fu,v-fv)<285&&!underground;
    robinson.root.setEnabled(visible);
    if(!visible||Math.hypot(u-fu,v-fv)>95)return;
    pondTexture.uOffset=(elapsed*.014)%1;
    pondTexture.vOffset=(elapsed*.008)%1;
    for(const fish of robinson.fish||[])poseFish(fish,elapsed);
    for(const {drop,start,dx,dz,phase} of fountainDrops){
      const t=(elapsed*.71+phase)%1;
      const [x,z]=toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz);
      drop.position.set(x,.454+Math.sin(t*Math.PI)*1.16,z);
    }
  }

  const bridgeProps=group('Storage causeway lighting');
  for(const [u,v] of [[-18,653],[0,641],[19,655],[38,642],[57,659],[76,645],[96,660]]){
    lamp(bridgeProps,u,v,true);
  }
  sign(bridgeProps,'GOTHAM HARBOR',-4,3.2,653.75,4.25,.61,'west','#bee3dc','post');
  sign(bridgeProps,'THE GATES',67,3.2,644.9,4.05,.61,'east','#ffd081','post');
  finish(bridgeProps);

  const parkingGarage=group('Finger Avenue municipal parking garage');
  const ceilingMaterial=new B.StandardMaterial('Garage soffit with bounced light',scene);
  ceilingMaterial.diffuseColor.copyFrom(materials.concrete.diffuseColor);
  ceilingMaterial.diffuseTexture=materials.concrete.diffuseTexture;
  ceilingMaterial.bumpTexture=materials.concrete.bumpTexture;
  ceilingMaterial.emissiveColor.set(.102,.098,.102);
  materials.soffit=ceilingMaterial;
  const garageObstacles=[],garageFloors=[],garageRamps=[];
  const gl=garageSite.u,gr=gl+garageSite.width,gn=garageSite.v,gs=gn+garageSite.depth;
  const garageBase=.022,deck=garageSite.step,e1=garageBase+deck,e2=garageBase+2*deck;
  const entrance=[220.1,233.35];
  const rampEnds=[665.45,682.4],rampA=[241.6,249.25],rampB=[251.85,259.6];
  const garageArea=(u,v,r=0)=>u>gl-r&&u<gr+r&&v>gn-r&&v<gs+r;
  function barrier(name,a,b,c,d,bottom,top,mat){
    box(parkingGarage,name,(a+b)/2,(bottom+top)/2,(c+d)/2,b-a,top-bottom,d-c,mat);
    garageObstacles.push({u:a,v:c,w:b-a,d:d-c,bottom,top});
  }
  function parkingFloor(a,b,c,d,y,color){
    garageFloors.push({a,b,c,d,y});
    box(parkingGarage,'parking slab and soffit',(a+b)/2,y-.14,(c+d)/2,b-a,.28,d-c,color);
  }
  function floorAcross(c,d,y,openings){
    let edge=gl+.19;
    for(const [a,b] of openings){
      parkingFloor(edge,a,c,d,y,'soffit');
      edge=b;
    }
    parkingFloor(edge,gr-.19,c,d,y,'soffit');
  }
  for(const [floor,y] of [[1,garageBase],[2,e1],[3,e2]]){
    const gaps=floor===1?[rampA]:floor===2?[rampA,rampB]:[rampB];
    floorAcross(gn,rampEnds[0],y,[]);
    floorAcross(rampEnds[0],rampEnds[1],y,gaps);
    floorAcross(rampEnds[1],gs,y,[]);
    const color=['green','amber','cold'][floor-1];
    for(const [a,b,c,d] of [[gl,gl+.30,gn,gs],[gr-.30,gr,gn,gs],[gl,gr,gs-.30,gs]]){
      barrier('reinforced parking perimeter',a,b,c,d,y-.26,y+.98,'concrete');
      box(parkingGarage,'steel parapet coping',(a+b)/2,y+1.04,(c+d)/2,b-a+.06,.09,d-c+.06,'metal');
    }
    if(floor===1){
      barrier('entrance return wall',gl,entrance[0],gn,gn+.27,y,y+2.80,'stone');
      barrier('entrance return wall',entrance[1],gr,gn,gn+.27,y,y+2.80,'stone');
    }else barrier('street-facing safety parapet',gl,gr,gn,gn+.27,y-.17,y+1.02,'concrete');
    for(const u of [gl+.45,235.9,gr-.45]){
      for(const v of [gn+.39,gs-.55]){
        barrier('board-formed structural column',u-.36,u+.36,v-.38,v+.38,y-.08,y+(floor===3?1.12:3.25),'concrete');
        box(parkingGarage,'column impact jacket',u,y+.46,v,.78,.9,.81,color);
      }
    }
    for(const side of [-1,1]){
      const u=side<0?gl+.145:gr-.145;
      for(let v=gn+2;v<gs-1;v+=2.45){
        // Upper stories remain visibly open through the steel sunshade.
        if(floor<3)box(parkingGarage,'open side fin at parking bay',u,y+2.06,v,.36,2.08,.125,'metal');
      }
    }
    for(let v=667.1;v<682.8;v+=2.65){
      const u=gl+3.22;
      box(parkingGarage,'painted parking stall divider',u,y+.009,v,5.7,.012,.095,'paint');
      box(parkingGarage,'reflective rubber wheel stop',gl+1.28,y+.097,v+.78,.18,.19,1.36,'metal');
      box(parkingGarage,'yellow wheel stop cap',gl+1.28,y+.203,v+.78,.15,.022,1.19,'yellowPaint');
    }
    if(floor<3){
      for(const u of [226.0,239.1]){
        for(const v of [661.5,671.8,685.6]){
          box(parkingGarage,'caged ceiling luminaire',u,y+3.018,v,1.67,.098,.264,'metal');
          box(parkingGarage,'warm parking light diffuser',u,y+2.95,v,1.44,.062,.153,'white');
          const wash=box(parkingGarage,'soft light spill on garage floor',u,y+.018,v,3.6,.004,4.3,'lightPatch');
          wash.rotation.y=.1;
        }
      }
    }
    for(const v of [664.1,670.9,678.0,684.5]){
      const head=v+1.17;
      box(parkingGarage,'floor directional lane stripe',233.1,y+.014,v,.13,.012,1.88,'paint');
      for(const side of [-1,1])beam(parkingGarage,'painted driving arrow wing',
        [233.1+side*.38,y+.021,head-.45],[233.1,y+.021,head],.107,.011,'paint');
    }
    for(let k=0;k<8;k++){
      box(parkingGarage,'walkway paint at parking entrance',235.4+k*.30,y+.017,gn+1.77,.142,.012,.91,color);
    }
    for(const v of [659.6,687.8]){
      box(parkingGarage,'traffic flow stripe',238.2,y+.009,v,.15,.014,2.21,color);
    }
    sign(parkingGarage,'LEVEL '+floor,gl+5.0,y+2.41,gs-.46,4.15,.64,'north');
    sign(parkingGarage,floor===3?'ROOF PARKING':'PARKING  ·  LEVEL '+floor,246.0,y+(floor===3?.68:2.52),gn-.19,
      9.0,.64,'north','#cce9eb');
  }
  function garageRamp(bounds,from,to){
    const [a,b]=bounds,[c,d]=rampEnds;
    const height=v=>from+(to-from)*(v-c)/(d-c);
    garageRamps.push({a,b,c,d,height});
    const slab=box(parkingGarage,'ribbed inclined reinforced ramp',(a+b)/2,(from+to)/2-.13,(c+d)/2,
      b-a,.26,Math.hypot(to-from,d-c),'concrete');
    slab.rotation.x=-Math.atan2(to-from,d-c);
    for(const side of [a,b]){
      beam(parkingGarage,'ramp crash rail',[side,from+.63,c],[side,to+.63,d],.14,.16,'metal');
      for(let v=c+.48;v<d;v+=2.22){
        box(parkingGarage,'ramp perimeter post',side,height(v)+.37,v,.14,.73,.14,'metal');
      }
    }
    for(let v=c+1;v<d;v+=1.28){
      const groove=box(parkingGarage,'molded ramp traction channel',(a+b)/2,height(v)+.016,v,b-a-.45,.011,.10,'grit');
      groove.rotation.x=slab.rotation.x;
    }
    for(let v=c+1.2;v<d-1;v+=4.25){
      const k=from<to?1:-1,u=(a+b)/2;
      for(const face of [-1,1])beam(parkingGarage,'retroreflective incline direction chevron',
        [u+face*.67,height(v-k*.50)+.024,v-k*.50],[u,height(v+k*.26)+.024,v+k*.26],.097,.018,'paint');
    }
  }
  garageRamp(rampA,garageBase,e1);
  garageRamp(rampB,e2,e1);
  for(const [left,right,y] of [[...rampA,e1],[...rampB,e1],[...rampB,e2]]){
    for(const u of [left,right]){
      beam(parkingGarage,'ramp opening edge guard',[u,y+.68,rampEnds[0]],[u,y+.68,rampEnds[1]],.12,.13,'metal');
    }
  }
  for(const [u,v,y,color] of [[222.4,672.3,garageBase,'terracotta'],[222.4,680.2,e1,'blueSteel'],
    [222.4,674.9,e2,'ivory'],[222.4,677.4,e2,'zinc']]){
    const display=group('parked garage car',parkingGarage.root);
    streetVehicle(display,-86,657.4,'car',color);
    finish(display);
    const [x,z]=toWorld(u,v);
    display.root.position.set(x,y,z);
    display.root.rotation.y=Math.PI/2;
    garageObstacles.push({u:u-2.32,v:v-.99,w:4.64,d:1.98,bottom:y,top:y+1.65});
  }
  for(const side of [-1,1]){
    const u=garageSite.entry+side*4.82;
    cylinder(parkingGarage,'bollard at driveway',u,.52,gn-.63,.17,1.04,'yellowPaint');
  }
  box(parkingGarage,'roll-up gate beam and clearance indicator',garageSite.entry,2.92,gn-.08,12.98,.28,.5,'metal');
  sign(parkingGarage,'FINGER AVENUE  ·  MUNICIPAL PARKING',garageSite.entry+5.8,3.61,gn-.30,22.4,.82,'north','#fce1a8');
  sign(parkingGarage,'ENTRANCE  ·  2.7 M',garageSite.entry,2.885,gn-.368,7.7,.25,'north','#fce1a8');
  for(const u of [235.0,259.95]){
    box(parkingGarage,'vertical parking sign blade',u,4.27,gn-.61,1.31,2.2,.35,'metal');
    sign(parkingGarage,'P',u,4.29,gn-.823,1.08,1.78,'north','#86d3ec');
  }
  finish(parkingGarage);

  function garageHeight(u,v,y=0){
    if(!garageArea(u,v))return parkHeight(u,v)??pavementHeight(u,v);
    let best=Infinity,chosen=garageBase;
    for(const p of garageFloors){
      if(u<p.a-.005||u>p.b+.005||v<p.c-.005||v>p.d+.005)continue;
      const d=Math.abs(y-p.y);
      if(d<best){best=d;chosen=p.y;}
    }
    for(const p of garageRamps){
      if(u<p.a||u>p.b||v<p.c||v>p.d)continue;
      const top=p.height(v),d=Math.abs(y-top);
      if(d<=best){best=d;chosen=top;}
    }
    return chosen;
  }
  function garageWall(u,v,r,y){
    if(!garageArea(u,v,r))return false;
    if(u<gl+.19+r||u>gr-.19-r||v>gs-.19-r)return true;
    if(v<gn+r&&!(u>entrance[0]+r&&u<entrance[1]-r&&y<.3))return true;
    return garageObstacles.some(b=>y+.42<b.top&&y+.24>=b.bottom&&
      u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r);
  }
  function parkingStatus(u,v,y,threshold){
    const height=garageHeight(u,v,y);
    return Math.abs(y-height)<=threshold?height:null;
  }

  const alleyCourts=[];
  function planAlleyCourts(){
    for(const [index,b] of buildings.entries()){
      if(b.u<102||b.u>904||b.v<286||b.v>912||b.kind==='asylum')continue;
      const f=b.plan,kind=index%4;
      const candidates=[
        [f.pos(0,-f.depth/2-4.4),f.d],
        [f.pos(-f.span/2-4.45,-f.depth*.19),f.side],
        [f.pos(f.span/2+4.45,-f.depth*.16),f.side]
      ];
      for(const [[u,v],axis] of candidates){
        const w=axis[0]?6.25:7.8,d=axis[0]?7.8:6.25;
        const rect={u:u-w/2,v:v-d/2,w,d};
        const corners=[[rect.u,rect.v],[rect.u+w,rect.v],[rect.u,rect.v+d],[rect.u+w,rect.v+d]];
        if(corners.some(([x,z])=>!land(x,z,1.55)||streetEdge(x,z)<3.34||parkContains(x,z)||garageArea(x,z,3)))continue;
        if(buildings.some(other=>overlap(rect,other,other===b?.16:1.35)))continue;
        if(parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},2.2)))continue;
        if(alleyCourts.some(c=>Math.hypot(c.u-u,c.v-v)<14.5||overlap(rect,c.rect,2)))continue;
        if(parked.some(p=>overlap(rect,parkingBounds(p),1.3)))continue;
        const doorClear=buildings.every(other=>Math.hypot(other.plan.door[0]-u,other.plan.door[1]-v)>6.2);
        if(!doorClear)continue;
        const item={u,v,w,d,rect,kind,blockers:[]};
        const hard=(x,z,w,d)=>item.blockers.push({u:x-w/2,v:z-d/2,w,d});
        if(kind===0){hard(u-.92,v+.83,1.15,1.25);hard(u+1.25,v+.83,1.15,1.25);}
        if(kind===1){hard(u+1.25,v+.42,1.72,2.44);hard(u-1.48,v+1.65,1.57,1.11);}
        if(kind===2){hard(u-1.63,v,1.26,3.19);hard(u+1.63,v,1.26,3.19);}
        if(kind===3){hard(u-.84,v,1.35,1.35);hard(u+1.40,v+1.24,1.30,.88);}
        alleyCourts.push(item);break;
      }
    }
  }
  // Expand existing garden sites only where their surrounding city geometry allows it.
  function gardenDimensions(c){
    const bw=Math.min(3.25,(c.w-2.4)/2),bd=Math.min(c.d-1.8,8.5),offset=.94+bw/2;
    return {bw,bd,offset};
  }
  function expandGardenCourts(){
    for(const c of alleyCourts.filter(c=>c.kind===2)){
      for(const [w,d] of [[Math.max(c.w,12),Math.max(c.d,13)],[Math.max(c.w,9.4),Math.max(c.d,10.8)],
        [Math.max(c.w,7.8),Math.max(c.d,9.5)],[c.w,c.d]]){
        const rect={u:c.u-w/2,v:c.v-d/2,w,d};
        const samples=[];
        for(let x=0;x<=4;x++)for(let z=0;z<=4;z++)samples.push([rect.u+w*x/4,rect.v+d*z/4]);
        if(samples.some(([x,z])=>!land(x,z,1.55)||streetEdge(x,z)<3.34||parkContains(x,z)||garageArea(x,z,3)))continue;
        if(buildings.some(b=>overlap(rect,b,.36))||parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},2.2))
          ||alleyCourts.some(o=>o!==c&&overlap(rect,o.rect,1.6))||parked.some(p=>overlap(rect,parkingBounds(p),1.3)))continue;
        c.w=w;c.d=d;c.rect=rect;break;
      }
      const {bw,bd,offset}=gardenDimensions(c);
      c.blockers=[-1,1].map(side=>({u:c.u+side*offset-bw/2,v:c.v-bd/2,w:bw,d:bd}));
      for(const side of [-1,1])c.blockers.push({u:c.u+side*offset-.13,v:c.v-c.d/2+.47,w:.26,d:.26});
    }
  }
  function gardenVine(g,u,v,height,seed){
    const stem=[];
    for(let i=0;i<=9;i++){
      const t=i/9,a=t*Math.PI*3.7+seed;
      stem.push([u+Math.sin(a)*.15,.50+t*height,v+Math.cos(a)*.13]);
    }
    for(let i=1;i<stem.length;i++){
      beam(g,'twisting climbing vine',stem[i-1],stem[i],.052,.052,'gardenVine');
      const [x,y,z]=stem[i],a=i*2.4+seed;
      for(const k of [-1,1])organicLeaf(g,'pointed sculpted climbing leaf',x+k*.14,y,z,.42+(i%3)*.08,.20,a+k*.8,
        i%3?'gardenLeaf':'gardenYoung',-.32);
      if(i%3===1){
        modeledTomato(g,x+.15,y-.10,z,.078,i%2?'tomatoRed':'tomatoGreen',seed+i);
      }
    }
  }
  function gardenPlot(g,x,v,bw,bd,side){
    // Hollow stacked cedar planks with real caps, recessed soil, corner joints and planted rows.
    box(g,'recessed fertile garden soil',x,.37,v,bw-.15,.18,bd-.15,'gardenSoil');
    for(const k of [-1,1]){
      for(let row=0;row<2;row++){
        box(g,'raised garden cedar long board',x+k*(bw/2-.075),.14+row*.24,v,.15,.235,bd,'timber');
        box(g,'raised garden cedar end board',x,.14+row*.24,v+k*(bd/2-.075),bw-.18,.235,.15,'timber');
      }
      box(g,'rounded cedar planter cap',x+k*(bw/2-.075),.49,v,.22,.08,bd+.03,'brownstone');
      box(g,'planter end cap',x,.49,v+k*(bd/2-.075),bw-.20,.08,.22,'brownstone');
      for(const end of [-1,1])box(g,'cedar corner joinery',x+k*(bw/2-.12),.28,v+end*(bd/2-.12),.21,.56,.21,'timber');
    }
    // A tall timber-and-iron trellis sits wholly within the bed footprint.
    const tx=x+side*(bw/2-.28),span=bd-.58;
    for(const end of [-1,1]){
      box(g,'tall garden trellis upright',tx,1.63,v+end*span/2,.15,3.26,.15,'timber');
      box(g,'trellis post cap',tx,3.29,v+end*span/2,.25,.12,.25,'brass');
    }
    for(let j=0;j<4;j++)box(g,'trellis horizontal lattice',tx,.86+j*.67,v,.075,.075,span,'timber');
    const count=Math.max(3,Math.floor(span/.83));
    for(let i=0;i<count;i++){
      const z=v-span*.42+i*span*.84/(count-1);
      box(g,'trellis slender vertical lattice',tx,1.98,z,.055,2.55,.055,'fence');
      gardenVine(g,tx-side*.08,z,2.57,i*1.73+side);
    }
    for(let i=0;i<Math.floor(bd/.64);i++){
      const z=v-bd/2+.39+i*.64;
      const cx=x-side*bw*.20;
      if(side===-1){
        const q=plantBatch();
        for(let ring=0;ring<3;ring++)for(let j=0;j<6;j++){
          const a=j*Math.PI/3+ring*.48+i*.41,rr=.085+ring*.045;
          plantLeaf(q,Math.cos(a)*rr,.05+(2-ring)*.045,Math.sin(a)*rr,a,.12+ring*.075,.16+ring*.025,0,0);
        }
        add(g,coloredPlantMesh('layered cabbage rosette',q,g.root),cx,.46,z,'floraMixed');
      }else{
        const h=.42+(i%3)*.11;
        beam(g,'tomato plant stalk',[cx,.46,z],[cx,.46+h,z],.035,.035,'gardenVine');
        for(let j=0;j<5;j++){
          const a=j*2.399+i;
          organicLeaf(g,'tomato foliage',cx+Math.sin(a)*.12,.53+j*h/6,z+Math.cos(a)*.12,.34,.15,a,'gardenLeaf',-.25);
        }
        for(let j=0;j<3;j++){
          const a=j*2.1+i;
          modeledTomato(g,cx+Math.sin(a)*.13,.62+j*.07,z+Math.cos(a)*.13,.089,j===2?'tomatoGold':'tomatoRed',a);
        }
      }
    }
  }
  function decorateGarden(g,c){
    const {u,v,w,d}=c,{bw,bd,offset}=gardenDimensions(c);
    box(g,'garden continuous gravel forecourt',u,.009,v,w,.042,d,'parkBrick');
    box(g,'garden central accessible stone walkway',u,.039,v,1.75,.041,d,'cobbles');
    for(const side of [-1,1]){
      const x=u+side*offset;
      gardenPlot(g,x,v,bw,bd,side);
      const edge=u+side*(w/2-.12);
      box(g,'garden low perimeter curb',edge,.091,v,.15,.15,d,'stone');
      for(const end of [-1,1]){
        const z=v+end*(d/2-.39);
        box(g,'garden entry border planter',x,.16,z,Math.min(bw,.95),.31,.47,'brick');
        for(let j=0;j<3;j++){
          const fx=x+(j-1)*.26;
          modeledFlower(g,fx,.31,z,.31+j*.045,.12,(j+2)%5,j);
        }
      }
    }
    // Entrance arch: tall curved overhead canopy, with unobstructed walking clearance.
    const entrance=v-d/2+.60,span=offset*2;
    for(const side of [-1,1]){
      const x=u+side*offset;
      box(g,'garden pergola heavy timber upright',x,1.59,entrance,.19,3.18,.19,'timber');
      gardenVine(g,x,entrance,2.51,side*2.2);
    }
    for(let i=0;i<12;i++){
      const t=i/12,t2=(i+1)/12,x=u-span/2+t*span,z=u-span/2+t2*span;
      const y=3.10+Math.sin(t*Math.PI)*.65,y2=3.10+Math.sin(t2*Math.PI)*.65;
      beam(g,'arched garden entrance pergola',[x,y,entrance],[z,y2,entrance],.19,.21,'timber');
      organicLeaf(g,'overhead climbing vine canopy',x,y+.05,entrance,.49,.26,i*2.4,i%2?'gardenLeaf':'gardenYoung',.22);
    }
    // Water barrel and tools are tucked into the planting footprint, not the walkway.
    const bx=u+offset,bz=v+bd/2-.40;
    cylinder(g,'rainwater collection barrel',bx,.87,bz,.43,.75,'oxidized',.45);
    cylinder(g,'rain barrel rim',bx,1.24,bz,.49,.08,'metal');
    cylinder(g,'rain barrel closed lid',bx,1.29,bz,.45,.055,'timber');
    beam(g,'garden hose spigot',[bx,.82,bz],[bx-.31,.82,bz],.06,.06,'brass');
  }
  // Old Gotham's larger shared courts are surveyed separately from tiny service yards.
  // The existing city layout and building footprints remain unchanged.
  const residentialCourts=[];
  const surveyedCourts=[
    [156,537,34.4,34.4],[462,831,28.4,34.4],[366,678,22.4,22.4],
    [366,534,22.4,28.4],[462,756,28.4,22.4],[192,670.5,16.4,19.4],
    [222,835.5,22.4,19.4],[270,528,16.4,16.4]
  ];
  const courtReserved=[[111,631],[110,684],[143,676],[174,686],[225,695],[300,695],
    [238.4,645],[255.5,655],[242,687],[273,662],[342,607],[372,600],
    [117,645.3],[414,712],[150,511.2],[303,632.7],[417,720],[118,670]];
  function courtFree(x,z,r=.85,streetBuffer=3.05){
    const rect={u:x-r,v:z-r,w:r*2,d:r*2};
    return land(x,z,r)&&streetEdge(x,z)>=streetBuffer&&!garageArea(x,z,3+r)
      &&!parkContains(x,z)&&!parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},.7))
      &&!buildings.some(b=>overlap(rect,b,.20))
      &&!parked.some(p=>overlap(rect,parkingBounds(p),.55))
      &&!alleyCourts.some(c=>overlap(rect,c.rect,.4))
      &&!courtReserved.some(([u,v])=>Math.abs(x-u)<r+3&&Math.abs(z-v)<r+3);
  }
  function courtConnectionClear(a,b,width,streetBuffer=2.0){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.max(1,Math.ceil(length/.55));
    for(let i=0;i<=steps;i++){
      const t=i/steps,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
      if(!courtFree(x,z,width*.50,streetBuffer))return false;
    }
    return true;
  }
  function courtLayout(c){
    const {u,v,w,d}=c,hw=w/2,hd=d/2,p=Math.min(4.6,Math.min(hw,hd)*.46),
      loop=1.72,halfWalk=.94,gap=.20;
    const blocks=[],paths=[],beds=[],benches=[],trees=[],lamps=[];
    const path=(x,z,a,b)=>{if(a>.10&&b>.10)paths.push({u:x-a/2,v:z-b/2,w:a,d:b});};
    const hard=(x,z,a,b)=>blocks.push({u:x-a/2,v:z-b/2,w:a,d:b});
    path(u,v,2*p,2*p);
    // Four cross-axis walks meet the central plaza and a continuous rectangular promenade.
    path(u,v-(hd+p)/2,halfWalk*2,hd-p);path(u,v+(hd+p)/2,halfWalk*2,hd-p);
    path(u-(hw+p)/2,v,hw-p,halfWalk*2);path(u+(hw+p)/2,v,hw-p,halfWalk*2);
    for(const sign of [-1,1]){
      path(u,v+sign*(hd-loop/2),w,loop);
      path(u+sign*(hw-loop/2),v,loop,d-2*loop);
    }
    const r=Math.min(2.15,p*.49);
    hard(u,v,r*2,r*2);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      // Keep the central square unobstructed: L-shaped planting surrounds it, not the reverse.
      const near=p+gap,farX=hw-loop-gap,farZ=hd-loop-gap;
      const inner=halfWalk+gap;
      if(farX>inner+1.25&&farZ>near+1.25){
        const bw=farX-inner,bd=farZ-near,x=u+sx*(inner+bw/2),z=v+sz*(near+bd/2);
        beds.push({x,z,w:bw,d:bd});hard(x,z,bw,bd);
      }
      if(farX>near+1.25&&Math.min(near,farZ)>inner+1.25){
        const bw=farX-near,bd=Math.min(near,farZ)-inner,x=u+sx*(near+bw/2),z=v+sz*(inner+bd/2);
        beds.push({x,z,w:bw,d:bd});hard(x,z,bw,bd);
      }
      const bx=u+sx*(p-.64),bz=v+sz*(p-.67);
      benches.push([bx,bz,u,v]);hard(bx,bz,1.65,1.65);
      const tx=u+sx*(hw-loop-.9),tz=v+sz*(hd-loop-.9);
      // Trees stand within the outer beds, not in entrances or on the central path.
      const treeBed=beds.find(b=>Math.abs(tx-b.x)<b.w*.5-.22&&Math.abs(tz-b.z)<b.d*.5-.22);
      if(treeBed)trees.push([tx,tz,Math.min(1.95,1.23+Math.min(w,d)*.019)]);
      else {
        const fallback=beds.filter(b=>(b.x-u)*sx>0&&(b.z-v)*sz>0).sort((a,b)=>b.w*b.d-a.w*a.d)[0];
        if(fallback)trees.push([fallback.x,fallback.z,Math.min(1.68,1.05+Math.min(w,d)*.019)]);
      }
      const lx=u+sx*(hw-loop-.24),lz=v+sz*(hd-loop-.24);
      lamps.push([lx,lz]);hard(lx,lz,.32,.32);
    }
    // In tight courts the central square leaves four green pockets. Fill each deliberately.
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x0=halfWalk+.22,x1=Math.min(p-.15,hw-loop-.22);
      const z0=halfWalk+.22,z1=Math.min(p-.15,hd-loop-.22);
      if(x1<=x0||z1<=z0)continue;
      // These pockets lie within the central plaza, so keep them open for seating.
    }
    c.blockers=blocks;c.paths=paths;c.beds=beds;c.benches=benches;c.trees=trees;c.lamps=lamps;c.fountainRadius=r;
  }
  function planResidentialCourts(){
    for(const [u,v,w,d] of surveyedCourts){
      const rect={u:u-w/2,v:v-d/2,w,d};
      if(buildings.some(b=>overlap(rect,b,1.0))||alleyCourts.some(c=>overlap(rect,c.rect,.50))
        ||residentialCourts.some(c=>overlap(rect,c.rect,4)))continue;
      let safe=true;
      for(let i=0;i<=Math.ceil(w/1.4)&&safe;i++)for(let j=0;j<=Math.ceil(d/1.4)&&safe;j++){
        const x=rect.u+w*i/Math.ceil(w/1.4),z=rect.v+d*j/Math.ceil(d/1.4);
        if(!courtFree(x,z,.08,3.03))safe=false;
      }
      if(!safe)continue;
      const c={u,v,w,d,rect,kind:4,blockers:[],links:[]};courtLayout(c);
      // Axial pedestrian links seek real city sidewalks; never extend onto the asphalt.
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const half=dx?w/2:d/2,a=[u+dx*half,v+dz*half];
        for(let t=.45;t<=38;t+=.45){
          const b=[a[0]+dx*t,a[1]+dz*t];
          if(!courtConnectionClear(a,b,1.72,1.75))break;
          if(streetEdge(...b)<=2.68){c.links.push([a,b]);break;}
        }
      }
      // Connect unobstructed nearby front-door approaches to the perimeter promenade.
      for(const b of buildings){
        const [du,dv]=b.plan.d,door=b.plan.door,a=[door[0]+du*1.45,door[1]+dv*1.45];
        if(Math.hypot(a[0]-u,a[1]-v)>Math.hypot(w,d)*.5+23)continue;
        const q=[Math.max(rect.u,Math.min(rect.u+w,a[0])),Math.max(rect.v,Math.min(rect.v+d,a[1]))];
        const len=Math.hypot(q[0]-a[0],q[1]-a[1]);
        if(len<.25||len>22||(q[0]-a[0])*du+(q[1]-a[1])*dv<-.1)continue;
        if(q[0]>rect.u+.01&&q[0]<rect.u+w-.01&&q[1]>rect.v+.01&&q[1]<rect.v+d-.01)continue;
        if(courtConnectionClear(a,q,1.55,2.8))c.links.push([q,a]);
        if(c.links.length>=8)break;
      }
      residentialCourts.push(c);
    }
  }
  function drawCourtPaths(g,c){
    // A union of convex strips eliminates overlapping tiles at every path junction.
    const shapes=c.paths.map(p=>[[p.u,p.v],[p.u+p.w,p.v],[p.u+p.w,p.v+p.d],[p.u,p.v+p.d]]);
    for(const [a,b] of c.links){
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<.05)continue;
      const ox=-dz/len*.80,oz=dx/len*.80;
      shapes.push([[a[0]+ox,a[1]+oz],[a[0]-ox,a[1]-oz],[b[0]-ox,b[1]-oz],[b[0]+ox,b[1]+oz]]);
    }
    const positions=[],indices=[],normals=[],uvs=[],occupied=[];
    for(const shape of shapes){
      const poly=ccw(shape),bb=bounds(poly);let pieces=[poly];
      for(const prior of occupied){
        if(!overlaps(bb,prior.bb))continue;
        pieces=pieces.flatMap(p=>overlaps(bounds(p),prior.bb)?subtractConvex(p,prior.poly):[p]);
        if(!pieces.length)break;
      }
      for(const p of pieces){
        if(!goodPoly(p))continue;
        const q=ccw(p),base=positions.length/3;
        for(const [u,v] of q){const [x,z]=toWorld(u,v);positions.push(x,.052,z);normals.push(0,1,0);uvs.push(u/2.7,v/2.7);}
        for(let i=1;i<q.length-1;i++)indices.push(base,base+i+1,base+i);
      }
      occupied.push({poly,bb});
    }
    if(indices.length){
      const m=new B.Mesh('continuous Old Gotham courtyard walking paths',scene),data=new B.VertexData();
      Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
      add(g,m,-86,0,657.4,'cobbles');
    }
  }
  function residentialFountain(g,c){
    const {u,v,fountainRadius:r}=c;
    const round=(name,y,h,diameter,key,top=diameter)=>add(g,B.MeshBuilder.CreateCylinder(name,
      {height:h,diameterBottom:diameter,diameterTop:top,tessellation:28},scene),u,y,v,key);
    round('Gotham courtyard fountain stepped stone base',.10,.20,r*2.18,'stone');
    round('carved circular fountain basin',.27,.35,r*2,'parkBrick');
    round('blue-green fountain water',.453,.028,r*1.78,'parkWater');
    // A true hollow circular coping ring, with alternating shaped rim blocks.
    const outer=ellipse(u,v,r,r,28),inner=ellipse(u,v,r*.87,r*.87,28);
    for(let i=0;i<28;i++){
      const j=(i+1)%28;
      surface(g,'dressed fountain coping',[outer[i],outer[j],inner[j],inner[i]],.565,i%7===0?'ivory':'limestone');
      beam(g,'outer fountain moulding',[outer[i][0],.47,outer[i][1]],[outer[j][0],.47,outer[j][1]],.14,.16,'stone');
    }
    round('fountain pedestal plinth',.55,.22,r*.55,'ivory');
    round('tapered cast bronze fountain column',.94,.65,r*.29,'bronzeStatue',r*.19);
    round('sculpted upper fountain bowl',1.35,.21,r*.85,'bronzeStatue',r*.96);
    round('scalloped upper bowl rim',1.46,.08,r*.98,'brass');
    round('fountain crown finial',1.67,.37,r*.17,'bronzeStatue',r*.05);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3,pts=Array.from({length:10},(_,j)=>{
        const t=j/9,rr=r*(.19+.49*t),[x,z]=toWorld(u+Math.cos(a)*rr,v+Math.sin(a)*rr);
        return new B.Vector3(x,1.44+Math.sin(t*Math.PI)*.16-t*.95,z);
      });
      add(g,B.MeshBuilder.CreateTube('graceful courtyard fountain stream',{path:pts,radius:.024,tessellation:5},scene),-86,0,657.4,'streamWater');
    }
    for(let k=0;k<3;k++)makeFish(g,u,v,r*(.51+k*.09),r*(.51+k*.09),.47,k*2.399,.48,['koiOrange','koiWhite','koiRed'][k]);
  }
  function residentialBed(g,b,index){
    const {x,z,w,d}=b;
    // Real raised soil beds with masonry side walls, caps, flower borders and layered greenery.
    box(g,'large recessed garden soil bed',x,.105,z,w-.23,.20,d-.23,'gardenSoil');
    for(const k of [-1,1]){
      box(g,'garden limestone retaining wall',x+k*(w/2-.09),.17,z,.18,.34,d,'parkBrick');
      box(g,'garden limestone retaining wall',x,.17,z+k*(d/2-.09),w-.36,.34,.18,'parkBrick');
      box(g,'dressed stone garden cap',x+k*(w/2-.09),.35,z,.24,.085,d+.04,'limestone');
      box(g,'dressed stone garden cap',x,.35,z+k*(d/2-.09),w-.40,.085,.24,'limestone');
    }
    // Plant around the edge and leave the tree's center root zone open.
    const rows=Math.max(2,Math.min(8,Math.floor(d/.86))),cols=Math.max(2,Math.min(8,Math.floor(w/.86)));
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      if(i!==0&&i!==cols-1&&j!==0&&j!==rows-1)continue;
      const u=x-w/2+.44+i*(w-.88)/(cols-1),v=z-d/2+.44+j*(d-.88)/(rows-1);
      const n=i*11+j+index*3;
      if(n%3===0){
        for(let k=0;k<3;k++)modeledFlower(g,u+(k-1)*.17,.22,v+Math.sin(k*2.1)*.10,.31+k*.08,.125+(k%2)*.025,(n+k)%5,n+k);
      }else shrub(g,u,v,.52+(n%3)*.10,.22,n%7===0);
    }
    if(w>3.4&&d>3.4)for(const side of [-1,1]){
      const u=x+side*(w*.20);
      for(let j=0;j<3;j++)shrub(g,u,z+(j-1)*d*.21,.73,.22,index%3===0);
    }
  }
  function decorateResidentialCourt(g,c){
    drawCourtPaths(g,c);residentialFountain(g,c);
    for(const [i,b] of c.beds.entries())residentialBed(g,b,i);
    for(const [u,v,scale] of c.trees)streetTree(g,u,v,scale,.22);
    for(const [u,v,x,z] of c.benches)bench(g,u,v,x,z,.055);
    for(const [u,v] of c.lamps)lamp(g,u,v);
    // Bronze litter baskets and entrance nameplates, aligned to the main approach.
    for(const side of [-1,1]){
      const x=c.u+side*(c.w/2-2.1),z=c.v-c.d/2+1.12;
      cylinder(g,'ornamental courtyard litter basket',x,.39,z,.38,.69,'metal',.44);
      cylinder(g,'litter basket rim',x,.76,z,.49,.075,'brass');
    }
  }

  function decorateAlley(g,c){
    const {u,v,w,d,kind}=c;
    if(kind===2){decorateGarden(g,c);return;}
    box(g,'alley court setted apron',u,.013,v,w,.045,d,'cobbles');
    for(const sign of [-1,1]){
      box(g,'court edging stone',u+sign*w/2,.059,v,.14,.10,d,'stone');
      planter(g,u+sign*(w/2-.51),v-d*.38,false,.70);
    }
    if(kind===0){
      for(const x of [u-.92,u+1.25]){
        cylinder(g,'café bistro pedestal',x,.385,v+.83,.115,.77,'metal',.105);
        cylinder(g,'café round hardwood table',x,.81,v+.83,1.07,.15,'timber');
        for(const side of [-1,1]){
          box(g,'café chair seat',x,.43,v+.83+side*.75,.40,.118,.41,'oxidized');
          box(g,'café chair backrest',x,.68,v+.83+side*.92,.42,.52,.073,'fence');
          for(const tip of [-1,1])box(g,'café chair legs',x+tip*.15,.21,v+.83+side*.73,.045,.42,.30,'metal');
        }
      }
      for(const x of [u-w*.40,u+w*.40]){
        cylinder(g,'patio string-light upright',x,1.51,v+d*.35,.12,3.02,'fence');
        cylinder(g,'patio upright foot',x,.128,v+d*.35,.30,.255,'stone');
      }
      for(let n=0;n<9;n++){
        const x=u-w*.40+n*w*.10,y=3-Math.sin(n*Math.PI/8)*.37;
        cylinder(g,'warm alley patio bulb',x,y,v+d*.35,.126,.16,'amber',.087);
        if(n>0)beam(g,'sagging bistro cable',[x-w*.10,3-Math.sin((n-1)*Math.PI/8)*.37,v+d*.35],
          [x,y,v+d*.35],.031,.031,'metal');
      }
    }else if(kind===1){
      for(let row=0;row<3;row++)for(let k=0;k<2;k++){
        const x=u+.84+k*.74,z=v-.41+row*.80;
        box(g,'delivery cage steel frame',x,.37,z,.69,.74,.74,'tin');
        box(g,'stack of wrapped cartons',x,.687,z,.57,.41,.60,k?'brownstone':'cream');
        box(g,'shipping band',x,.908,z,.061,.034,.60,'metal');
      }
      box(g,'alley skip body',u-1.48,.54,v+1.65,1.57,1.04,1.11,'oxidized');
      box(g,'alley skip hinged cap',u-1.48,1.086,v+1.65,1.65,.16,1.18,'metal');
    }else{
      cylinder(g,'checker-table granite foot',u-.84,.36,v,.28,.72,'stone');
      box(g,'checker-table stone slab',u-.84,.776,v,1.23,.14,1.23,'stone');
      for(let x=0;x<8;x++)for(let z=0;z<8;z++){
        box(g,'inlaid court checker square',u-1.325+x*.138,.849,v-.485+z*.138,
          .135,.011,.135,(x+z)%2?'dark':'ivory');
      }
      bench(g,u+1.28,v+1.23,u-.84,v);
      cylinder(g,'courtyard reading lamp',u+w*.36,1.33,v-d*.34,.118,2.66,'fence',.077);
      cylinder(g,'courtyard lamp globe',u+w*.36,2.77,v-d*.34,.216,.239,'amber');
    }
  }

  planAlleyCourts();
  expandGardenCourts();
  planResidentialCourts();

  // Stream a dense, non-colliding living groundcover around the player.
  // Each 24m cell is ONE colored mesh. Only nearby cells bend in the wind.
  const vegetationCells=new Map(),vegetationSize=24;
  function vegetationRand(a,b,k){
    let n=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(k|0,1597334677);
    n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
  }
  function inPlantRect(x,z,p,pad=0){return x>=p.u-pad&&x<=p.u+p.w+pad&&z>=p.v-pad&&z<=p.v+p.d+pad;}
  function vegetationGround(x,z){
    if(harborDeckAt(x,z)||ridgeAt(x,z)?.dist<7.15||onRidgeTerrace(x,z)||
      (x>748&&x<760.5&&z>444.7&&z<475.3)||
      cutThroughs.some(path=>distance(x,z,path.a,path.b)<path.w*.5+.32))return false;
    if(inside(x,z,manor))return false;
    if(!land(x,z,.32)||onBridge(x,z)||streetEdge(x,z)<3.15||garageArea(x,z,.65))return false;
    if(buildings.some(b=>inPlantRect(x,z,b,.55)))return false;
    if(alleyCourts.some(c=>inPlantRect(x,z,c.rect,.42)))return false;
    if(cityViewpoints.some(p=>Math.abs(x-p.u)<p.width/2+.25&&Math.abs(z-p.v)<p.depth/2+.25))return false;
    if(residentialCourts.some(c=>inPlantRect(x,z,c.rect,.30)||c.links.some(([a,b])=>distance(x,z,a,b)<1.1)))return false;
    if(parkContains(x,z)){
      if(parkPavedDestinations.some(p=>inside(x,z,p.poly)||p.poly.some((a,i)=>distance(x,z,a,p.poly[(i+1)%p.poly.length])<.32)))return false;
      if(parkPaths.some(p=>p.points.slice(1).some((b,i)=>distance(x,z,p.points[i],b)<p.width/2+.38)))return false;
      if(parkFurniture.some(([u,v,r])=>Math.hypot(x-u,z-v)<r+.36))return false;
    }
    for(const p of parks){
      if(p===originalPark)continue;
      const [u,v,w,d]=p;
      if(inPlantRect(x,z,{u,v,w,d},.1)&&
         (Math.abs(x-(u+w*.52))<1.5||Math.abs(z-(v+d*.55))<1.5||Math.hypot(x-u-w*.53,z-v-d*.55)<6.1))return false;
    }
    if(forecourts.some(f=>Math.abs(x-f.at[0])<f.size[0]/2+.3&&Math.abs(z-f.at[1])<f.size[1]/2+.3))return false;
    if(courtReserved.some(([u,v])=>Math.hypot(x-u,z-v)<3.4))return false;
    if(parked.some(p=>inPlantRect(x,z,parkingBounds(p),.55)))return false;
    if(freightLots.some(([u,v])=>x>u-2&&x<u+8&&z>v-3&&z<v+13))return false;
    for(const b of buildings){
      const [u,v]=b.plan.door,dx=x-u,dz=z-v,along=dx*b.plan.d[0]+dz*b.plan.d[1],across=dx*b.plan.side[0]+dz*b.plan.side[1];
      if(along>-.4&&along<23&&Math.abs(across)<Math.max(1.6,Math.min(3,b.plan.span*.17)))return false;
    }
    return true;
  }
  function shadedGround(x,z){
    if(buildings.some(b=>{const dx=Math.max(b.u-x,0,x-b.u-b.w),dz=Math.max(b.v-z,0,z-b.v-b.d);return Math.hypot(dx,dz)<3.5;}))return true;
    if(grove.some(([u,v,s])=>Math.hypot(x-u,z-v)<s*2.0))return true;
    return parks.some(p=>p!==originalPark&&inPlantRect(x,z,{u:p[0],v:p[1],w:p[2],d:p[3]},0)&&
      Array.from({length:10},(_,i)=>[p[0]+6+(i%5)*(p[2]-12)/4,p[1]+7+Math.floor(i/5)*(p[3]-14)]).some(([u,v])=>Math.hypot(x-u,z-v)<2.2));
  }
  function grassBlade(q,x,z,h,w,a,color,phase){
    const dx=Math.cos(a),dz=Math.sin(a),ox=-dz*w/2,oz=dx*w/2;
    const root=[x,.005,z],middle=[x+dx*h*.12,h*.48,z+dz*h*.12],tip=[x+dx*h*.48,h,z+dz*h*.48];
    plantFace(q,[[root[0]+ox,root[1],root[2]+oz],[root[0]-ox,root[1],root[2]-oz],
      [middle[0]-ox*.66,middle[1],middle[2]-oz*.66],[middle[0]+ox*.66,middle[1],middle[2]+oz*.66]],color,[0,0,h*.24,h*.24],phase);
    plantFace(q,[[middle[0]+ox*.66,middle[1],middle[2]+oz*.66],[middle[0]-ox*.66,middle[1],middle[2]-oz*.66],tip],color.map(c=>c*1.08),[h*.24,h*.24,h],phase);
  }
  function mushroomGeometry(q,x,y,z,h,r,variant){
    const n=10,cap=variant?plantColor.capLight:plantColor.cap;
    const rings=[[y, r*.17,plantColor.stemTan],[y+h*.68,r*.13,plantColor.stemTan],[y+h*.70,r*.83,plantColor.fungus],
      [y+h*.78,r,cap],[y+h*.96,r*.66,cap],[y+h*1.08,r*.045,cap]];
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,[y1,r1]=rings[j],[y2,r2,col]=rings[j+1];
      plantFace(q,[[x+r1*Math.cos(a),y1,z+r1*Math.sin(a)],[x+r1*Math.cos(b),y1,z+r1*Math.sin(b)],
        [x+r2*Math.cos(b),y2,z+r2*Math.sin(b)],[x+r2*Math.cos(a),y2,z+r2*Math.sin(a)]],col);
    }
  }
  function createVegetationCell(a,b){
    const q=plantBatch(),originU=a*vegetationSize,originV=b*vegetationSize;
    const [wx,wz]=toWorld(originU,originV);
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      const seed=i*16+j,rr=k=>vegetationRand(a,b,seed*43+k);
      const u=originU+(i+.19+rr(1)*.62)*1.5,v=originV+(j+.19+rr(2)*.62)*1.5;
      if(!vegetationGround(u,v))continue;
      const patch=.5+.5*Math.sin(u*.24+Math.cos(v*.31))*Math.cos(v*.21);
      const count=patch>.40?7:3;
      for(let k=0;k<count;k++){
        const angle=rr(3+k)*Math.PI*2,du=Math.cos(angle)*rr(14+k)*.54,dv=Math.sin(angle)*rr(23+k)*.54;
        if(!vegetationGround(u+du,v+dv))continue;
        const h=.13+rr(31+k)*(.29+patch*.17);
        grassBlade(q,-(u+du-originU),v+dv-originV,h,.035+rr(11+k)*.032,angle,
          [plantColor.grass,plantColor.grassLight,plantColor.grassDark][k%3],u*.21+v*.13);
      }
      if(rr(42)<.14&&patch>.28){
        for(let k=0;k<2;k++)flowerGeometry(q,-(u-originU)+k*.17,.006,v-originV+k*.11,.28+rr(5+k)*.26,.075+rr(8+k)*.035,
          Math.floor(rr(10+k)*5),u*.31+v*.17+k,true);
      }
      if(rr(40)<.09&&shadedGround(u,v))for(let k=0;k<3;k++)mushroomGeometry(q,-(u-originU)+Math.cos(k*2.4)*.19,.008,
        v-originV+Math.sin(k*2.4)*.19,.14+rr(6+k)*.22,.10+rr(9+k)*.075,k%2);
    }
    const m=coloredPlantMesh('wind-swept grass, wildflowers and woodland fungi',q,root,true);
    if(m){m.position.set(wx,0,wz);m.alwaysSelectAsActiveMesh=false;}
    return {m,p:new Float32Array(q.p),work:new Float32Array(q.p),wind:new Float32Array(q.wind),u:originU+12,v:originV+12,last:0};
  }
  function clearVegetation(){for(const c of vegetationCells.values())c.m?.dispose();vegetationCells.clear();}
  function updateVegetation(u,v,t){
    const a=Math.floor(u/vegetationSize),b=Math.floor(v/vegetationSize),wanted=[];
    for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++){
      const d=Math.hypot(i*24+12-u,j*24+12-v);
      if(d<49)wanted.push({i,j,d,key:i+':'+j});
    }
    wanted.sort((a,b)=>a.d-b.d);
    const selected=wanted.slice(0,12),keep=new Set(selected.map(c=>c.key));
    for(const [key,c] of vegetationCells)if(!keep.has(key)){c.m?.dispose();vegetationCells.delete(key);}
    const next=selected.find(c=>!vegetationCells.has(c.key));
    if(next)vegetationCells.set(next.key,createVegetationCell(next.i,next.j));
    for(const c of vegetationCells.values()){
      if(!c.m)continue;
      const d=Math.hypot(c.u-u,c.v-v),interval=d<25?.085:.24;
      if(t-c.last<interval)continue;c.last=t;
      for(let i=0,j=0;i<c.p.length;i+=3,j+=2){
        const w=c.wind[j],phase=c.wind[j+1];
        c.work[i]=c.p[i]+w*(.24*Math.sin(t*2.0+phase)+.10*Math.sin(t*3.5+phase*.7));
        c.work[i+2]=c.p[i+2]+w*.18*Math.cos(t*1.7+phase);
      }
      c.m.updateVerticesData(B.VertexBuffer.PositionKind,c.work,false,false);
    }
  }

  const actorShadows=group('Gotham moving contact shadows');
  const playerShadow=contactShade(actorShadows,'Chloe contact shadow',-86,657.4,0,.94,.81);
  const dogShadow=contactShade(actorShadows,'Bruce contact shadow',-86,657.4,0,.76,.98);
  function positionActorShadow(shadow,x,y,z,enabled){
    const [u,v]=toCity(x,z);
    const floor=cityFloor(u,v,y);
    const lift=Math.max(0,y-floor);
    shadow.setEnabled(enabled&&land(u,v)&&lift<4&&y>=floor-.25);
    shadow.position.set(x,floor+.012,z);
    shadow.visibility=.84*Math.max(0,1-lift*.24);
    shadow.scaling.set(1+lift*.22,1,1+lift*.22);
  }
  const harborMotion=group('Harbor signal boat');
  const boatBase=[884,870];
  const hull=rock(harborMotion,'low harbor tug hull',boatBase[0],-1.88,boatBase[1],9.9,1.1,4.1,'slate');
  hull.rotation.y=0;
  box(harborMotion,'tug cabin',boatBase[0],-.91,boatBase[1],3.81,1.13,2.36,'tin');
  box(harborMotion,'tug warm windows',boatBase[0],-.57,boatBase[1]+1.2,2.86,.35,.12,'amber');
  box(harborMotion,'tug beacon',boatBase[0]+1.1,-.29,boatBase[1],.29,.29,.29,'red');
  finish(harborMotion);
  const cityMotion=group('Gotham harbor and avenue traffic');
  const sunset=new B.DynamicTexture('Cloud deck at Gotham Harbor',{width:1024,height:256},scene,true);
  const horizon=sunset.getContext(),gradientSky=horizon.createLinearGradient(0,0,0,256);
  for(const [a,color] of [[0,'#192138'],[.31,'#354760'],[.43,'#737692'],[.49,'#ca877c'],[.555,'#efae83'],[.65,'#716272'],[1,'#252c45']])gradientSky.addColorStop(a,color);
  horizon.fillStyle=gradientSky;horizon.fillRect(0,0,1024,256);
  for(let n=0;n<110;n++){
    const x=random()*1024,y=56+random()*62,w=10+random()*133,h=1.1+random()*4.7;
    const cloud=horizon.createRadialGradient(x,y,.5,x,y,w);
    cloud.addColorStop(0,y>105?'rgba(101,66,91,.31)':'rgba(49,51,74,.44)');
    cloud.addColorStop(1,'rgba(82,62,78,0)');
    horizon.save();horizon.translate(0,y);horizon.scale(1,h/w);horizon.translate(0,-y);
    horizon.fillStyle=cloud;horizon.fillRect(x-w,y-w,w*2,w*2);horizon.restore();
  }
  sunset.update();
  const sunsetMaterial=new B.StandardMaterial('Gotham twilight horizon',scene);
  sunsetMaterial.emissiveTexture=sunset;sunsetMaterial.emissiveColor.set(1,1,1);
  sunsetMaterial.disableLighting=true;sunsetMaterial.disableDepthWrite=true;sunsetMaterial.fogEnabled=false;
  const skydome=B.MeshBuilder.CreateSphere('Gotham twilight sky',{diameter:1520,segments:18,sideOrientation:B.Mesh.BACKSIDE},scene);
  skydome.material=sunsetMaterial;skydome.parent=cityMotion.root;skydome.isPickable=false;
  skydome.infiniteDistance=true;skydome.position.x=-origin;
  skydome.renderingGroupId=0;

  const trafficPaths=[
    [[155,501],[389,503],[496,501],[680,501],[864,502],[868,596],[867,723],[687,724],[504,727],[393,727],[137,725],[130,626],[126,508],[155,501]],
    [[733,730],[687,731],[503,734],[395,733],[143,734],[154,815],[246,879],[398,875],[491,873],[698,876],[814,843],[851,800],[869,731],[733,730]],
    [[507,344],[503,437],[503,498],[504,601],[504,658],[507,728],[608,731],[614,659],[613,607],[613,512],[681,508],[678,387],[633,344],[577,324],[507,344]]
  ].map(path=>{
    const lengths=path.slice(1).map((p,i)=>Math.hypot(p[0]-path[i][0],p[1]-path[i][1]));
    return {path,lengths,total:lengths.reduce((a,b)=>a+b,0)};
  });
  const traffic=[];
  for(let i=0;i<10;i++){
    const g=group('Ambient city vehicle',cityMotion.root);
    streetVehicle(g,-86,657.4,i%5===0?'van':'car',['terracotta','ivory','oxidized','blueSteel','concrete'][i%5]);
    finish(g);g.root.setEnabled(false);
    const route=trafficPaths[i%trafficPaths.length];
    traffic.push({g,route,progress:(i*.316%1)*route.total,speed:10+(i%4)*1.8});
  }
  function progressOn(route,p){
    let length=p%route.total,i=0;
    while(i<route.lengths.length-1&&length>route.lengths[i])length-=route.lengths[i++];
    const a=route.path[i],b=route.path[i+1],t=length/route.lengths[i];
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(a[0]-b[0],b[1]-a[1])];
  }
  function updateCityMotion(dt,u,v,indoors){
    const show=u>20;
    skydome.setEnabled(show);
    for(const car of traffic){
      const {g,route}=car;
      const [a,b]=progressOn(route,car.progress);
      const [c,d]=progressOn(route,car.progress+11);
      if(distance(u,v,[a,b],[c,d])>4.7)car.progress=(car.progress+dt*car.speed)%route.total;
      const [x,z,yaw]=progressOn(route,car.progress);
      g.root.setEnabled(show&&!indoors&&Math.hypot(u-x,v-z)<150);
      const point=toWorld(x,z);
      g.root.position.set(point[0],.025,point[1]);
      g.root.rotation.y=yaw;
    }
    const direction=Math.floor(elapsed/10)%2,phase=elapsed%10;
    for(const g of streetTiles.values())for(const {mesh,across,index} of g.signalsOnStreet){
      const active=Number(across)===direction?(phase<8.2?2:phase<9.4?1:0):0;
      mesh.material=materials[index===active?['red','amber','mint'][index]:'rubber'];
    }
  }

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

  let elapsed=0, activeRegion='The Gates';
  // Entirely new Wayne estate island reconstructed from uploaded maquette.
  const manorGateway=group('Gotham entrance to Wayne Manor');
  for(const k of [-1,1]){
    const u=508+k*12.5;
    box(manorGateway,'manor approach granite gate pier',u,2.26,275.5,.99,4.51,1.03,'stone');
    box(manorGateway,'manor approach dressed cap',u,4.57,275.5,1.41,.26,1.44,'limestone');
    cylinder(manorGateway,'gate pier amber lantern',u,4.94,275.5,.52,.50,'windowWarm',.38);
    cylinder(manorGateway,'etched iron gate lantern cap',u,5.29,275.5,.68,.23,'metal',.18);
    lamp(manorGateway,u,279.5,true);
  }
  for(let n=0;n<21;n++){
    const arch=k=>[495.5+25*k,4.6+Math.sin(k*Math.PI)*2.75,275.5];
    beam(manorGateway,'arched manor city gateway',arch(n/21),arch((n+1)/21),.22,.32,'metal');
  }
  beam(manorGateway,'wayfinding suspension beam',[503,6.76,275.5],[513,6.76,275.5],.21,.20,'metal');
  sign(manorGateway,'WAYNE MANOR',508,6.75,275.65,8.1,.75,'south','#f5d9a4');
  for(const v of [229.8,242.5,255.5,269.0]){
    const u=508+(v<239?(239-v)*.1176:0);
    for(const side of [-1,1]){
      const edge=u+side*7.27;
      cylinder(manorGateway,'bridge lantern iron base',edge,.185,v,.31,.32,'stone');
      cylinder(manorGateway,'bridge lantern post',edge,1.42,v,.125,2.79,'metal',.079);
      cylinder(manorGateway,'bridge lantern amber glass',edge,2.93,v,.39,.34,'windowWarm',.28);
      cylinder(manorGateway,'bridge lantern bronze hood',edge,3.16,v,.49,.16,'brass',.08);
      if(v<264)for(let j=0;j<3;j++){
        const glow=add(manorGateway,B.MeshBuilder.CreateGround('broken bridge light reflection',{
          width:.91-j*.17,height:3.8+j*.63
        },scene),edge+side*(2.5+j*.78),-2.568+j*.002,v+j*.59,'entryWarm');
        glow.rotation.y=side*.28;
      }
    }
  }
  finish(manorGateway);

  const estateGroup=group('Wayne Manor mountain and coastal drive');
  const estateY=24, estateU=514, estateV=107, roadHalf=5.1;
  const em={estateStone:'#66616e',estateTrim:'#928795',estateRoof:'#2b3d60',estateGold:'#d0a14e',estateDark:'#25242e',estateGlass:'#edb45c',estateDoor:'#514035',estateRock:'#575466',estateRock2:'#656174',estateSand:'#a99f8d',estateWet:'#827d77',estatePaving:'#77727e',estateWater:'#438b9b'};
  for(const [key,hex] of Object.entries(em)){const m=new B.StandardMaterial('Wayne estate '+key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.09,.08,.10);m.backFaceCulling=false;if(key==='estateGlass')m.emissiveColor.set(.82,.43,.09);if(key==='estateGold')m.specularColor.set(.35,.27,.13);if(key==='estateWater')m.specularColor.set(.4,.55,.6);materials[key]=m;}
  materials.estatePaving.diffuseTexture=materials.cobbles.diffuseTexture;
  materials.estateStone.diffuseTexture=materials.stone.diffuseTexture;
  materials.estateRoof.diffuseTexture=materials.roof.diffuseTexture;
  const ecl=(n,a,b)=>Math.max(a,Math.min(b,n)),esmooth=t=>{t=ecl(t,0,1);return t*t*(3-2*t);};
  // Radius-controlled turns keep the two lanes and shoulders separated through both hairpins.
  const estatePath=[[510,213]];
  function roadLine(u,v){
    const [a,b]=estatePath.at(-1),n=Math.ceil(Math.hypot(u-a,v-b)/1.25);
    for(let i=1;i<=n;i++)estatePath.push([a+(u-a)*i/n,b+(v-b)*i/n]);
  }
  function roadArc(u,v,radius,start,end){
    for(let i=1;i<=32;i++){
      const a=start+(end-start)*i/32;
      estatePath.push([u+radius*Math.cos(a),v+radius*Math.sin(a)]);
    }
  }
  roadLine(510,205);
  roadArc(522,205,12,Math.PI,3*Math.PI/2);
  roadLine(558,193);
  roadArc(558,181,12,Math.PI/2,-Math.PI/2);
  roadLine(469,169);
  roadArc(469,159,10,Math.PI/2,3*Math.PI/2);
  roadLine(502,149);
  roadArc(502,141,8,Math.PI/2,0);
  const ed=[0];
  for(let j=1;j<estatePath.length;j++)ed.push(ed[j-1]+Math.hypot(estatePath[j][0]-estatePath[j-1][0],estatePath[j][1]-estatePath[j-1][1]));
  const el=ed.at(-1);
  const eh=ed.map(d=>bridgeTop+(estateY-bridgeTop)*esmooth((d-25)/(el-39)));
  function estateRoadAt(u,v){let best={d:Infinity,y:0};for(let j=1;j<estatePath.length;j++){const a=estatePath[j-1],b=estatePath[j],dx=b[0]-a[0],dz=b[1]-a[1],t=ecl(((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(u-a[0]-t*dx,v-a[1]-t*dz);if(d<best.d)best={d,y:eh[j-1]+(eh[j]-eh[j-1])*t};}return best;}
  const estateIsHere=(u,v)=>inside(u,v,manor);
  const estatePlaza=(u,v)=>u>=451&&u<=577&&v>=42&&v<=141;
  function estateNatural(u,v){const dx=Math.max(451-u,0,u-577),dz=Math.max(42-v,0,v-141),d=Math.hypot(dx/27,dz/22);if(d>=1)return 0;const coast=Math.hypot((u-514)/147,(v-107)/118);return Math.max(0,estateY*(1-esmooth(d))+(Math.sin(u*.29+v*.15)*Math.cos(v*.31-u*.14)*2.0+1.15*Math.sin(u*.76+v*.39)*Math.sin(v*.54-u*.31))*Math.sin(Math.PI*d))*(1-esmooth((coast-.73)/.12));}
  // Front-facing right side of manor (world +X, decreasing city U).
  const caveV=108,caveMouth=437,caveEnd=474,caveHalf=6.45,caveFloor=.045;
  const hqEnd=577,hqHalf=25,hqDeck=4.15,hqFixtures=[];
  const lakeAt=(u,v,r=0)=>Math.hypot((u-565)/(10.7+r),(v-91.5)/(6.9+r))<1;
  const lakeBridge=(u,v,r=0)=>u>553-r&&u<577+r&&Math.abs(v-91.5)<1.55-r;
  const liftAt=(u,v,r=0)=>Math.abs(u-535)<3.6-r&&Math.abs(v-127.7)<2.15-r;
  let serviceLiftHeight=0;
  const hqWidth=u=>u<=474?caveHalf:u<486?caveHalf+(hqHalf-caveHalf)*(u-474)/12:hqHalf;
  const caveLow=(u,v,y=0)=>y<15&&u>=caveMouth-5&&u<=hqEnd+2&&Math.abs(v-caveV)<hqWidth(u)+1.75;
  const cavePass=(u,v,r=0)=>u>=400&&u<=hqEnd-r-.55&&Math.abs(v-caveV)<hqWidth(u)-r;
  const hqStair=(u,v,r=0)=>u>=488-r&&u<=500+r&&Math.abs(Math.abs(v-caveV)-20)<1.8+r;
  const hqUpper=(u,v,r=0)=>u>=500-r&&u<=545+r&&Math.abs(v-caveV)>=15-r&&Math.abs(v-caveV)<=23.6+r;
  function hqFloor(u,v,y=0){
    if(liftAt(u,v)&&serviceLiftHeight>.05)return caveFloor+serviceLiftHeight;
    if(hqStair(u,v))return caveFloor+hqDeck*Math.max(0,Math.min(1,(u-488)/12));
    if(y>2.6&&hqUpper(u,v))return caveFloor+hqDeck;
    return caveFloor;
  }
  function hqFree(u,v,r,car,y,air=false){
    if(!cavePass(u,v,r))return false;
    const high=y>2.6;
    if(high&&!air&&!hqStair(u,v)&&!hqUpper(u,v))return false;
    if(u>551&&lakeAt(u,v,r)&&!lakeBridge(u,v,r))return false;
    if(car&&(hqStair(u,v,r+.1)||(Math.abs(v-caveV)>14.4&&u>486&&!(u>529&&u<541&&v>108&&v<131))||u>550))return false;
    const floor=hqFloor(u,v,y);
    if(!car&&!air&&Math.abs(floor-y)>1.55&&u>474)return false;
    return !hqFixtures.some(b=>(air?y:floor)>=b.bottom-.20&&(air?y:floor)<b.top&&u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r);
  }
  const cavePool=(u,v,r=0)=>[95.1,120.9].some(z=>Math.hypot((u-429)/(7.0+r),(v-z)/(5.7+r))<1);
  function estateGround(u,v){const road=estateRoadAt(u,v),nat=estateNatural(u,v);
    // Flatten the beach approach, sculpt the stream's collection basins into the foot.
    if(u<437&&u>400&&Math.abs(v-caveV)<7.5)return 0;
    if(u>=420&&u<437&&cavePool(u,v))return 0;
    if(u>=caveMouth&&u<=450&&Math.abs(v-caveV)<=7.5)return Math.max(10.4,nat);if(estatePlaza(u,v)&&road.d>roadHalf+3.5)return estateY-.30;
    const cut=Math.max(-.014,road.y-.62);
    if(road.d<=roadHalf+3.5)return cut;
    const t=esmooth((road.d-roadHalf-3.5)/4.5);
    return Math.max(0,cut*(1-t)+nat*t);}
  function caveLayer(u,v,y){
    if(!cavePass(u,v))return false;
    if(u<437)return y<5;
    const surface=estateGround(u,v);
    return y<15&&y<surface-2.1;
  }
  function estateFloor(u,v,y=0){
    if(caveLayer(u,v,y))return hqFloor(u,v,y);
    if(v>=213&&onBridge(u,v))return bridgeTop;
    const road=estateRoadAt(u,v);if(road.d<=roadHalf+.12)return road.y;
    if(estatePlaza(u,v))return estateY;
    return Math.max(0,estateGround(u,v));
  }
  const estateWalls=[],estateFixtures=[],estateDoorway={u:514,v:102.57,w:5.5},estateRooms=[
    {u:485,v:50.5,w:58,d:49},{u:462.5,v:54.5,w:25,d:43},{u:540.5,v:54.5,w:25,d:43},{u:506,v:98.9,w:16,d:3.75}
  ];
  let estateDoorOpen=false;
  const estateInside=(u,v)=>estateRooms.some(b=>u>b.u+.20&&u<b.u+b.w-.20&&v>b.v+.20&&v<b.v+b.d+.20);
  const estateHits=(u,v,r,b)=>u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r;
  function estateFree(u,v,r=0,car=false,y=0,air=false){
    if(!land(u,v,r))return false;
    if(caveLayer(u,v,y)&&cavePass(u,v,r))return hqFree(u,v,r,car,y,air);
    if(y<15&&cavePool(u,v,r))return false;
    const terrain=estateGround(u,v);
    if(y<terrain-2.1&&(caveLow(u,v,y)||(u>=474&&u<=579&&v>=80&&v<=136)))return false;
    const road=estateRoadAt(u,v);
    if(road.d<=roadHalf-r+.05)return true;
    if(estatePlaza(u,v)&&u>=452+r&&u<=576-r&&v>=43+r&&v<=140-r){
      if(estateWalls.some(b=>estateHits(u,v,r,b))||((!air||y<estateY+1.55)&&estateFixtures.some(b=>estateHits(u,v,r,b))))return false;
      if(!estateDoorOpen&&Math.abs(u-514)<2.8+r&&Math.abs(v-102.57)<.22+r)return false;
      if(car&&(estateInside(u,v)||Math.abs(u-514)<3.5+r&&v>98.8-r&&v<103.1+r))return false;
      if(Math.hypot(u-514,v-122)<5.7+r)return false;
      return true;
    }
    if(car)return terrain<.11;
    // Actual terrain slope rather than a blanket mountain collision wall.
    if(estatePlaza(u,v)&&estateWalls.some(b=>estateHits(u,v,r,b)))return false;
    if(terrain>y+(air?.48:.75))return false;
    return air||Math.abs(terrain-y)<1.25;
  }
  function estateMesh(name,points,indices,key,flat=false){
    const p=[],ix=[],uv=[],n=[],scale=key==='asphalt'?5:3;
    if(flat){for(let j=0;j<indices.length;j+=3){const base=p.length/3;for(let k=0;k<3;k++){const q=points[indices[j+k]],[x,z]=toWorld(q[0],q[2]);p.push(x,q[1],z);uv.push(q[0]/scale,q[2]/scale);}ix.push(base,base+1,base+2);}}
    else{for(const q of points){const [x,z]=toWorld(q[0],q[2]);p.push(x,q[1],z);uv.push(q[0]/scale,q[2]/scale);}ix.push(...indices);}
    B.VertexData.ComputeNormals(p,ix,n);const m=new B.Mesh(name,scene),data=new B.VertexData();Object.assign(data,{positions:p,indices:ix,normals:n,uvs:uv});data.applyToMesh(m);return add(estateGroup,m,-86,0,657.4,key);
  }
  const eb=(name,u,y,v,w,h,d,key)=>box(estateGroup,name,u,y,v,w,h,d,key),ec=(name,u,y,v,d,h,key,top=d)=>cylinder(estateGroup,name,u,y,v,d,h,key,top),eBeam=(name,a,b,w,h,key)=>beam(estateGroup,name,a,b,w,h,key);
  function estateRing(name,inner,outer,key){const p=[],ix=[];for(let j=0;j<inner.length;j++)p.push(inner[j],outer[j]);for(let j=0;j<inner.length;j++){const k=(j+1)%inner.length;ix.push(j*2,k*2,j*2+1,j*2+1,k*2,k*2+1);}return estateMesh(name,p,ix,key);}
  surface(estateGroup,'full drivable dry sand shoreline',manor,-.015,'estateSand');
  estateRing('wet tidal beach slope',manor.map(([u,v])=>[u,-.015,v]),manor.map(([u,v])=>[514+(u-514)*1.035,-.55,107+(v-107)*1.035]),'estateWet');
  const tp=[],nu=98,nv=80,rockIndices=[[],[]];
  for(let j=0;j<nv;j++)for(let k=0;k<nu;k++){const u=392+k*2.5,v=8+j*2.5;tp.push([u,estateGround(u,v),v]);}
  for(let j=0;j<nv-1;j++)for(let k=0;k<nu-1;k++){const a=j*nu+k,b=a+1,c=a+nu,d=c+1;if(tp[b][0]===caveMouth&&tp[a][2]>=100.5&&tp[c][2]<=115.5)continue; // OPEN portal, no heightfield face across its mouth
    if([a,b,c,d].some(n=>!estateIsHere(tp[n][0],tp[n][2]))||Math.max(...[a,b,c,d].map(n=>tp[n][1]))<.075)continue;rockIndices[(Math.floor(k/3)+Math.floor(j/4))%5===0?1:0].push(a,c,b,b,c,d);}
  estateMesh('continuous faceted sculpted mountain',tp,rockIndices[0],'estateRock',true);estateMesh('alternate mountain strata',tp,rockIndices[1],'estateRock2',true);
  function estateBorder(j,off,dy=0){
    const p=estatePath[j];
    if(j===0||j===estatePath.length-1)return [p[0]+off,eh[j]+dy,p[1]];
    const a=estatePath[j-1],b=estatePath[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    return [p[0]-dz/l*off,eh[j]+dy,p[1]+dx/l*off];
  }
  function estateStrip(name,left,right,dy,key,start=0,end=estatePath.length-1){
    const p=[],ix=[];
    for(let j=start;j<=end;j++){
      const width=1+Math.max(0,1-ed[j]/11)*((7.5-1.62)/roadHalf-1);
      p.push(estateBorder(j,left*width,dy),estateBorder(j,right*width,dy));
    }
    for(let j=0;j<end-start;j++){const a=j*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}
    estateMesh(name,p,ix,key);
  }
  estateStrip('Wayne Manor two-lane asphalt',-roadHalf,roadHalf,0,'asphalt');
  for(let j=1;j<estatePath.length-4;j++){
    if(ed[j]%9>ed[j]-ed[j-1])continue;
    let k=j+1;
    while(k<estatePath.length-2&&ed[k]-ed[j]<2.65)k++;
    estateStrip('painted lane divider',-.065,.065,.011,'yellowPaint',j,k);
  }
  function estateLantern(u,y,v,scale=1){eb('stone lantern pedestal',u,y+.54*scale,v,.84*scale,1.08*scale,.84*scale,'estateStone');eb('gold pedestal cap',u,y+1.1*scale,v,.98*scale,.16*scale,.98*scale,'estateGold');eb('amber lantern glazing',u,y+1.46*scale,v,.47*scale,.63*scale,.47*scale,'estateGlass');for(const dx of [-1,1])for(const dz of [-1,1])eb('brass lamp frame',u+dx*.24*scale,y+1.46*scale,v+dz*.24*scale,.055*scale,.67*scale,.055*scale,'estateGold');ec('lantern pointed cap',u,y+1.9*scale,v,.8*scale,.3*scale,'estateGold',.12*scale);}
  for(const side of [-1,1]){
    estateStrip('white estate road edge',side*(roadHalf-.30),side*(roadHalf-.18),.015,'paint');
    estateStrip('stone shoulder beyond asphalt',side*roadHalf,side*(roadHalf+.52),-.02,'estatePaving');
    const p=[],ix=[];for(let j=0;j<estatePath.length;j++){const a=estateBorder(j,side*roadHalf,.05);p.push(a,[a[0],Math.min(a[1]-.25,estateGround(a[0],a[2])-.38),a[2]]);}for(let j=0;j<estatePath.length-1;j++){const a=j*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}estateMesh('solid retaining walls below driveway',p,ix,'estateStone');
    let lamp=31;for(let j=0;j<estatePath.length-1;j++){const a=estateBorder(j,side*(roadHalf+.12),.43),b=estateBorder(j+1,side*(roadHalf+.12),.43);if(ed[j]>29&&ed[j]<el-6)eBeam('continuous curved stone parapet',a,b,.28,.66,'estateTrim');if(ed[j]>=lamp&&ed[j]<el-10){const [u,y,v]=estateBorder(j,side*(roadHalf+.48));estateLantern(u,y,v,.72);lamp+=12;}}
    const u=510+side*6.45;eb('open estate gate pillar',u,2.15,209,1.7,4.3,1.7,'estateStone');eb('gate pillar cap',u,4.30,209,2,.24,2,'estateTrim');estateLantern(u,4.43,209,.78);eb('gate wing stone wall',u+side*4,.75,209,6.1,1.5,.7,'estateStone');
  }
  const EY=estateY;
  eb('broad summit courtyard terrace',514,EY-.36,91.5,126,.72,99,'estatePaving');
  ec('circular courtyard inset',514,EY+.025,122,34,.05,'estatePaving');
  for(let j=0;j<64;j++){const a=j*Math.PI/32,b=(j+1)*Math.PI/32;eBeam('gold circular courtyard inlay',[514+Math.cos(a)*14.5,EY+.057,122+Math.sin(a)*14.5],[514+Math.cos(b)*14.5,EY+.057,122+Math.sin(b)*14.5],.085,.022,'estateGold');}
  ec('fountain stone base',514,EY+.23,122,10.9,.46,'estateTrim');
  const outer=Array.from({length:48},(_,j)=>{const a=j*Math.PI/24;return [514+5.4*Math.cos(a),EY+.75,122+5.4*Math.sin(a)];});
  estateRing('gold fountain rim',outer.map(([u,y,v])=>[514+(u-514)*.88,y,122+(v-122)*.88]),outer,'estateGold');
  estateRing('fountain stone basin wall',outer.map(([u,y,v])=>[u,EY+.23,v]),outer,'estateStone');
  // The fountain basin is circular, with animated water independent of the stone model.
  materials.estateWater.diffuseTexture=pondTexture.clone();materials.estateWater.emissiveColor.set(.055,.12,.15);
  materials.estateWater.specularPower=64;
  const estateFlowGroup=group('Wayne Manor live fountain',estateGroup.root);
  const waterDisc=(name,y,d)=>add(estateFlowGroup,B.MeshBuilder.CreateCylinder(name,{height:.032,diameter:d,tessellation:48},scene),514,EY+y,122,'estateWater');
  waterDisc('round reflective lower pool',.58,9.52);
  waterDisc('lower fountain bowl water',2.408,3.72);
  waterDisc('upper fountain bowl water',3.643,2.15);
  finish(estateFlowGroup);
  ec('fountain carved column',514,EY+1.4,122,1.6,1.65,'estateTrim',.84);ec('lower fountain bowl',514,EY+2.17,122,2.8,.46,'estateGold',4.05);ec('upper fountain column',514,EY+2.95,122,.73,1.25,'estateTrim',.38);ec('upper bowl',514,EY+3.48,122,1.65,.30,'estateGold',2.45);ec('finial',514,EY+3.94,122,.30,.65,'estateGold',.08);
  // Continuous flowing jets, falling droplets and expanding ripples. One dynamic
  // spray mesh instead of dozens of separate draw calls; updates only near the manor.
  const sprayMat=new B.StandardMaterial('Wayne Manor sparkling water',scene);
  sprayMat.diffuseColor.set(.43,.76,.85);sprayMat.emissiveColor.set(.17,.34,.40);sprayMat.specularColor.set(.6,.75,.8);sprayMat.alpha=.78;sprayMat.backFaceCulling=false;
  materials.estateSpray=sprayMat;
  const spraySpecs=[];
  for(let i=0;i<12;i++)for(let j=0;j<7;j++)spraySpecs.push({angle:i*Math.PI/6,phase:j/7,kind:0});
  for(let i=0;i<12;i++)for(let j=0;j<5;j++)spraySpecs.push({angle:i*Math.PI/6+.13,phase:j/5,kind:1});
  for(let i=0;i<8;i++)for(let j=0;j<4;j++)spraySpecs.push({angle:i*Math.PI/4,phase:j/4,kind:2});
  const sprayPos=new Float32Array(spraySpecs.length*18),sprayIx=[],sprayNormals=new Float32Array(sprayPos.length);
  const dropShape=[[0,1,0],[.7,0,0],[0,0,.7],[-.7,0,0],[0,0,-.7],[0,-1,0]];
  for(let i=0;i<spraySpecs.length;i++){
    const k=i*6;for(const [a,b,c] of [[0,1,2],[0,2,3],[0,3,4],[0,4,1],[5,2,1],[5,3,2],[5,4,3],[5,1,4]])sprayIx.push(k+a,k+b,k+c);
    for(let j=0;j<6;j++)sprayNormals.set(dropShape[j],i*18+j*3);
  }
  const spray=new B.Mesh('animated cascading fountain spray',scene),sprayData=new B.VertexData();
  Object.assign(sprayData,{positions:sprayPos,indices:sprayIx,normals:sprayNormals});sprayData.applyToMesh(spray,true);spray.parent=estateFlowGroup.root;spray.material=sprayMat;spray.isPickable=false;spray.alwaysSelectAsActiveMesh=true;
  const estateRipples=[];
  for(let i=0;i<4;i++){
    const m=new B.StandardMaterial('fountain ripple '+i,scene);m.diffuseColor.set(.50,.80,.86);m.emissiveColor.set(.13,.28,.34);m.alpha=.35;m.disableLighting=true;
    const ring=B.MeshBuilder.CreateTorus('expanding fountain water ripple',{diameter:2,thickness:.025,tessellation:48},scene),[x,z]=toWorld(514,122);
    ring.parent=estateFlowGroup.root;ring.position.set(x,EY+.609+i*.001,z);ring.material=m;ring.isPickable=false;estateRipples.push({ring,m});
  }
  function animateEstateFountain(u,v,t){
    const distance=Math.hypot(u-514,v-122),show=distance<170;
    estateFlowGroup.root.setEnabled(show);
    if(!show)return;
    const tex=materials.estateWater.diffuseTexture;tex.uOffset=(t*.018)%1;tex.vOffset=(t*.012)%1;
    if(distance>100)return;
    for(let i=0;i<spraySpecs.length;i++){
      const o=spraySpecs[i],f=(t*(o.kind===0?.86:o.kind===1?.72:1.12)+o.phase)%1;
      let r,y;
      if(o.kind===0){r=1.80+2.45*f;y=2.43+(1-f)*.18+Math.sin(Math.PI*f)*1.0-1.83*f*f;}
      else if(o.kind===1){r=1.06+.82*f;y=3.66-1.23*f*f;}
      else {r=.10+.93*f;y=3.83+Math.sin(Math.PI*f)*.85-.18*f;}
      const [x,z]=toWorld(514+Math.cos(o.angle)*r,122+Math.sin(o.angle)*r),size=o.kind===0?.08:.052;
      for(let j=0;j<6;j++){const p=dropShape[j];sprayPos.set([x+p[0]*size,EY+y+p[1]*size*1.9,z+p[2]*size],i*18+j*3);}
    }
    spray.updateVerticesData(B.VertexBuffer.PositionKind,sprayPos,false,false);
    for(let i=0;i<estateRipples.length;i++){const {ring,m}=estateRipples[i],f=(t*.39+i/estateRipples.length)%1,r=1.1+3.55*f;ring.scaling.set(r,1,r);m.alpha=.40*(1-f);}
  }
  animateEstateFountain(514,122,0);
  // Rebuilt solid architectural geometry, with windows and ornament on all elevations.
  function estateArch(name,u,v,y,w,h,face,key,depth=.02){const r=w/2,shoulder=h*.52,poly=[[-r,0],[r,0],[r,shoulder]];for(let j=1;j<=12;j++){const t=j/12,x=r*(1-2*t),yy=shoulder+(h-shoulder)*(1-Math.pow(Math.abs(1-2*t),1.5));poly.push([x,yy]);}const n=poly.length,p=[],ix=[],point=(a,b,d)=>face==='south'?[u+a,y+b,v+d]:face==='north'?[u-a,y+b,v-d]:face==='east'?[u+d,y+b,v-a]:[u-d,y+b,v+a];for(const d of [0,depth])for(const [a,b] of poly)p.push(point(a,b,d));for(let j=1;j<n-1;j++)ix.push(0,j+1,j,n,n+j,n+j+1);for(let j=0;j<n;j++){const k=(j+1)%n;ix.push(j,k,n+j,k,n+k,n+j);}estateMesh(name,p,ix,key);}
  // Survey the UNION of the mansion volumes, not the individual wing boundaries.
  const facadeVolumes=[
    {u:514,v:75,w:58,d:49,h:19.2},{u:475,v:76,w:25,d:43,h:18.6},{u:553,v:76,w:25,d:43,h:18.6},
    {u:514,v:100.3,w:16,d:3.4,h:23}
  ];
  const facadeTurrets=[481,547].flatMap(u=>[56,98].map(v=>({u,v,r:5.5,h:20.8})));
  const facadeInside=(u,v,y,owner)=>facadeVolumes.some(b=>b!==owner&&y<b.h+.05&&Math.abs(u-b.u)<b.w/2+.29&&Math.abs(v-b.v)<b.d/2+.29)||
    facadeTurrets.some(b=>b!==owner&&y<b.h+.05&&Math.hypot(u-b.u,v-b.v)<b.r+.13);
  const windowAudit={accepted:0,rejected:0};
  function exteriorWindow(u,v,y,w,h,face,owner){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0],t=[d[1],-d[0]];
    // Reject an entire frame if it is in, or partly hidden by, another wing or turret.
    for(const offset of [-w/2-.43,-w/4,0,w/4,w/2+.43])for(const height of [y-EY+.1,y-EY+h*.52,y-EY+h-.08]){
      if(facadeInside(u+d[0]*.66+t[0]*offset,v+d[1]*.66+t[1]*offset,height,owner))return false;
    }return true;
  }
  // One non-overlapping front surface per window. Frame, gold glazing, and mullions
  // are a single mipmapped artwork, not black polygons fighting the glass depth buffer.
  function windowContour(){const p=[[-1,0],[1,0],[1,.52]];for(let j=1;j<=20;j++){const t=j/20,x=1-2*t;p.push([x,.52+.48*(1-Math.pow(Math.abs(x),1.5))]);}return p;}
  const manorContour=windowContour();
  function manorWindowMaterial(key,grand=false){
    const tex=new B.DynamicTexture(key+' unified window face',{width:256,height:512},scene,true),c=tex.getContext();
    const trace=(sx,sy,base)=>{c.beginPath();for(let j=0;j<manorContour.length;j++){const [x,y]=manorContour[j],a=128+x*124*sx,b=508-(y*500*sy+base);j?c.lineTo(a,b):c.moveTo(a,b);}c.closePath();};
    c.fillStyle='#92818b';c.fillRect(0,0,256,512);
    trace(.98,.99,0);c.fillStyle='#c2a8a0';c.fill();
    trace(.88,.95,11);c.fillStyle='#685861';c.fill();
    trace(.80,.91,20);c.fillStyle='#53424a';c.fill();
    c.save();trace(.73,.88,26);c.clip();
    const amber=c.createLinearGradient(0,0,256,512);amber.addColorStop(0,'#b6783e');amber.addColorStop(.43,'#ffce7b');amber.addColorStop(1,'#e7a44e');
    c.fillStyle=amber;c.fillRect(0,0,256,512);
    c.fillStyle='rgba(255,240,186,.30)';c.fillRect(71,0,32,512);
    c.fillStyle='#55413a';
    for(const x of grand?[64,128,192]:[128])c.fillRect(x-(grand?2:3),0,grand?4:6,512);
    for(const y of grand?[190,310,414]:[244,368])c.fillRect(0,y-3,256,6);
    if(grand){
      // Inlaid bat crest: deliberately part of the same face, never a hovering black mesh.
      const shape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]];
      c.beginPath();shape.forEach(([x,y],j)=>{const a=128+x*83,b=175-y*65;j?c.lineTo(a,b):c.moveTo(a,b);});c.closePath();c.fillStyle='#27252e';c.fill();
    }
    c.restore();tex.update();tex.wrapU=B.Texture.CLAMP_ADDRESSMODE;tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;tex.anisotropicFilteringLevel=4;
    const m=new B.StandardMaterial(key,scene);m.diffuseTexture=tex;m.emissiveTexture=tex;m.emissiveColor.set(.48,.42,.34);m.specularColor.set(.07,.07,.07);m.backFaceCulling=false;materials[key]=m;
  }
  manorWindowMaterial('estateUnifiedWindow');manorWindowMaterial('estateUnifiedGrandWindow',true);
  function unifiedWindow(u,v,y,w,h,face,grand=false){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0],t=[d[1],-d[0]],front=grand?.86:.88,back=grand?.02:.05;
    const point=(a,b,z)=>[u+t[0]*a+d[0]*z,y+b,v+t[1]*a+d[1]*z],p=manorContour.map(([a,b])=>point(a*w/2,b*h,front));
    const verts=[],uv=[],normals=[],ix=[],normal=[-d[0],0,d[1]];
    // Convex arch face: every triangle shares a single plane and disjoint interior.
    for(let j=0;j<p.length;j++){const q=p[j],[x,z]=toWorld(q[0],q[2]);verts.push(x,q[1],z);normals.push(...normal);uv.push(.5+manorContour[j][0]*124/256,(4+manorContour[j][1]*500)/512);}
    for(let j=1;j<p.length-1;j++)ix.push(0,j,j+1);
    const mesh=new B.Mesh('one-piece Gothic window glazing and tracery',scene),data=new B.VertexData();Object.assign(data,{positions:verts,normals,indices:ix,uvs:uv});data.applyToMesh(mesh);
    add(estateGroup,mesh,-86,0,657.4,grand?'estateUnifiedGrandWindow':'estateUnifiedWindow');
    // Solid stone reveal sides only: no second front polygon hidden behind the glass.
    const sides=[],si=[];
    for(const z of [back,front])for(const [a,b] of manorContour)sides.push(point(a*w/2,b*h,z));
    for(let j=0;j<p.length;j++){const k=(j+1)%p.length,n=p.length;si.push(j,k,n+j,k,n+k,n+j);}
    estateMesh('solid sculpted window reveal sides',sides,si,'estateTrim',true);
  }
  function estateWindow(u,v,y,w,h,face,owner=null){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0];
    if(owner&&!exteriorWindow(u,v,y,w,h,face,owner)){windowAudit.rejected++;return;}
    windowAudit.accepted++;
    unifiedWindow(u,v,y-.19,w+.70,h+.48,face);
    // Sill is physically below the face, not intersecting the glass or trim.
    eb('projecting carved stone window sill',u+d[0]*.40,y-.36,v+d[1]*.40,d[1]?w+.83:.99,.24,d[1]?.99:w+.83,'estateTrim');
  }
  function hipRoof(name,u,v,y,w,d,h){const p=[],ix=[],rings=[[y,w/2,d/2],[y+h*.16,w*.47,d*.47],[y+h*.86,w*.29,.55],[y+h,w*.27,.24]];for(const [a,b,c] of rings)p.push([u-b,a,v-c],[u+b,a,v-c],[u+b,a,v+c],[u-b,a,v+c]);for(let k=0;k<3;k++)for(let j=0;j<4;j++){const a=k*4+j,b=k*4+(j+1)%4;ix.push(a,b,a+4,b,b+4,a+4);}ix.push(12,13,14,12,14,15);estateMesh(name,p,ix,'estateRoof',true);eb('gold roof cornice',u,y+.04,v,w+.24,.24,d+.24,'estateGold');eBeam('gold roof ridge',[u-w*.27,y+h+.16,v],[u+w*.27,y+h+.16,v],.21,.21,'estateGold');for(const side of [-1,1])ec('gilded roof finial',u+side*w*.27,y+h+.76,v,.46,1.5,'estateGold',.05);}
  function estateWall(name,u,v,w,d,height=8.1,bottom=0,key='estateStone',block=true){
    eb(name,u,EY+bottom+height/2,v,w,height,d,key);
    if(block&&bottom<2.2)estateWalls.push({u:u-w/2,v:v-d/2,w,d});
  }
  function estateWallLine(name,a,b,fixed,axis,gaps=[],height=8.1){
    let cursor=a;
    const add=(lo,hi)=>{if(hi-lo<.05)return;const mid=(lo+hi)/2,len=hi-lo;
      if(axis==='u')estateWall(name,mid,fixed,len,.55,height);else estateWall(name,fixed,mid,.55,len,height);};
    for(const [lo,hi] of gaps){add(cursor,lo);cursor=hi;}
    add(cursor,b);
    for(const [lo,hi] of gaps){const mid=(lo+hi)/2,len=hi-lo;if(axis==='u')estateWall('lintel above open passage',mid,fixed,len,.55,height-5.9,5.9,'estateStone',false);else estateWall('lintel above open passage',fixed,mid,.55,len,height-5.9,5.9,'estateStone',false);}
  }
  function estateBlock(u,v,w,d,h,rh){
    const x0=u-w/2,x1=u+w/2,z0=v-d/2,z1=v+d/2,central=u===514;
    // Upper stories remain a full exterior envelope; the ground floor is truly hollow.
    eb('upper storey manor masonry',u,EY+8.1+(h-8.1)/2,v,w,h-8.1,d,'estateStone');
    estateWallLine('north exterior masonry wall',x0,x1,z0,'u');
    estateWallLine('south exterior masonry wall',x0,x1,z1,'u',central?[[510.9,517.1]]:[]);
    estateWallLine('west masonry wall',z0,z1,x0,'v',central||u===553?[[71,79]]:[]);
    estateWallLine('east masonry wall',z0,z1,x1,'v',central||u===475?[[71,79]]:[]);
    // No solid cornice crosses the playable interior. Exterior horizontal bands only.
    for(const y of [EY+.65,EY+6.1,EY+12.1,EY+h-.24]){
      for(const side of [-1,1]){
        if(central&&side===1&&y<EY+2){
          for(const x of [-1,1])eb('split stone exterior belt course',u+x*(w/4+1.55),y,z1,(w-6.2)/2,.37,.58,'estateTrim');
        }else eb('exterior horizontal stone belt course',u,y,v+side*d/2,w+.55,.37,.58,'estateTrim');
        if(y>EY+2||(!central&&((side===-1&&u===475)||(side===1&&u===553))))eb('side exterior stone belt course',u+side*w/2,y,v,.58,.37,d+.55,'estateTrim');
      }
    }
    hipRoof('steep slate roof',u,v,EY+h,w+.9,d+.9,rh);
    const owner=facadeVolumes.find(b=>b.u===u&&b.v===v);
    const nx=Math.max(2,Math.floor(w/6.5)),nz=Math.max(2,Math.floor(d/7.2));
    for(const face of ['north','south'])for(let j=0;j<nx;j++)for(let floor=0;floor<3;floor++){const x=u-w/2+(j+.5)*w/nx;if(face==='south'&&Math.abs(x-514)<8&&v+d/2>98)continue;estateWindow(x,v+(face==='south'?1:-1)*(d/2+.015),EY+1.1+floor*6,2.55,4.15,face,owner);}
    for(const face of ['east','west'])for(let j=0;j<nz;j++)for(let floor=0;floor<3;floor++)estateWindow(u+(face==='east'?1:-1)*(w/2+.015),v-d/2+(j+.5)*d/nz,EY+1.1+floor*6,2.55,4.15,face,owner);
    for(const side of [-1,1]){eb('stone chimney',u+side*w*.31,EY+h+rh*.6,v-3,2,7,2.3,'estateStone');eb('chimney lip',u+side*w*.31,EY+h+rh*.6+3.5,v-3,2.4,.4,2.7,'estateTrim');}
  }
  estateBlock(514,75,58,49,19.2,13.6);estateBlock(475,76,25,43,18.6,10);estateBlock(553,76,25,43,18.6,10);
  for(const u of [481,547])for(const v of [56,98]){ec('octagonal turret masonry',u,EY+10.4,v,11,20.8,'estateStone');estateWalls.push({u:u-5.0,v:v-5.0,w:10,d:10});for(let floor=0;floor<3;floor++){ec('turret story band',u,EY+floor*6.1+.65,v,11.6,.42,'estateTrim');for(const [face,du,dv] of [['north',0,-1],['south',0,1],['east',1,0],['west',-1,0]])estateWindow(u+du*5.20,v+dv*5.20,EY+1.1+floor*6.1,2.45,4.2,face,facadeTurrets.find(t=>t.u===u&&t.v===v));}ec('turret gold eave',u,EY+20.65,v,12.1,.56,'estateGold');ec('turret slate pavilion',u,EY+25.4,v,12.3,9.6,'estateRoof',.34);ec('turret gold finial',u,EY+30.7,v,.64,1.9,'estateGold',.04);}
  eb('central projecting upper tower bay',514,EY+8.1+(23-8.1)/2,100.3,16,23-8.1,3.4,'estateStone');
  estateWallLine('projecting vestibule side wall',98.85,102.0,506,'v');
  estateWallLine('projecting vestibule side wall',98.85,102.0,522,'v');
  estateWallLine('front vestibule masonry with open door aperture',506,522,102.0,'u',[[511.0,517.0]]);
  // More faithful pointed central gable, gold-edged masonry and steep roof silhouette.
  const gp=[[504,EY+22.8,102.1],[524,EY+22.8,102.1],[514,EY+34.0,102.1],[504,EY+22.8,99.0],[524,EY+22.8,99.0],[514,EY+34.0,99.0]];
  estateMesh('central Gothic gable solid sculpture',gp,[0,1,2,3,5,4,0,3,4,0,4,1,0,2,5,0,5,3,1,4,5,1,5,2],'estateRoof',true);
  for(const side of [-1,1])eBeam('gilded central gable rake',[514+side*10,EY+22.8,102.27],[514,EY+34,102.27],.35,.35,'estateGold');
  ec('central gilded spire',514,EY+35.05,102.0,.76,2.1,'estateGold',.045);
  unifiedWindow(514,102.12,EY+8,12.2,14.5,'south',true);
  function estateBat(u,v,y,w,key){const shape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]],p=[[u,y,v],...shape.map(([a,b])=>[u+a*w*.5,y+b*w*.5,v])],ix=[];for(let j=1;j<p.length;j++)ix.push(0,j,j===p.length-1?1:j+1);estateMesh('sculpted bat crest',p,ix,key);}
  // Real open arch, rather than a filled decorative polygon in front of the door.
  for(const side of [-1,1]){
    eb('carved door jamb',514+side*3.12,EY+2.53,102.34,.53,5.06,.75,'estateTrim');
    eb('gilded inner doorway molding',514+side*2.84,EY+2.5,102.77,.10,5,.14,'estateGold');
  }
  for(let j=0;j<20;j++){
    const a=j*Math.PI/20,b=(j+1)*Math.PI/20,r=3.12;
    eBeam('carved doorway voussoir',[514+r*Math.cos(a),EY+4.95+2.35*Math.sin(a),102.41],[514+r*Math.cos(b),EY+4.95+2.35*Math.sin(b),102.41],.54,.59,'estateTrim');
    eBeam('gold doorway arch inner trim',[514+2.84*Math.cos(a),EY+4.95+2.10*Math.sin(a),102.77],[514+2.84*Math.cos(b),EY+4.95+2.10*Math.sin(b),102.77],.105,.105,'estateGold');
  }
  // Door leaves are independently hinged meshes. No permanent invisible wall behind them.
  const estateDoorGroup=group('Manor hinged front doors',estateGroup.root),estateDoorLeaves=[];
  for(const side of [-1,1]){
    const hinge=node('manor door hinge',estateDoorGroup.root),[x,z]=toWorld(514+side*2.78,102.57);
    hinge.position.set(x,EY,z);
    const leaf=(name,x,y,z,w,h,d,key)=>{const m=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);m.parent=hinge;m.position.set(x,y,z);m.material=materials[key];return m;};
    leaf('solid carved walnut door',side*1.39,2.78,0,2.76,5.56,.19,'estateDoor');
    for(const y of [1.34,3.68]){leaf('recessed dark timber panel',side*1.39,y,.115,2.14,1.80,.07,'estateDark');leaf('raised walnut panel',side*1.39,y,.165,1.91,1.57,.08,'estateDoor');}
    leaf('brass door pull',side*2.45,2.75,.21,.13,.63,.16,'estateGold');
    estateDoorLeaves.push({hinge,side});
  }
  function estateOpenDoor(){estateDoorOpen=true;for(const {hinge,side} of estateDoorLeaves)hinge.rotation.y=side*Math.PI*.48;}

  for(const side of [-1,1]){ec('portico stone column',514+side*6.8,EY+4.4,106,1.45,8.8,'estateTrim',1.12);estateWalls.push({u:514+side*6.8-.75,v:105.25,w:1.5,d:1.5});eb('gold column capital',514+side*6.8,EY+8.75,106,1.9,.56,1.9,'estateGold');estateLantern(514+side*9.3,EY,104.5,.9);}
  eb('portico cornice',514,EY+9.15,104.5,17.1,.7,7.1,'estateTrim');hipRoof('portico pediment',514,104.5,EY+9.55,17.5,7.4,3.8);
  function estateRail(a,b){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2.2);eBeam('stone terrace top rail',[a[0],EY+1.03,a[1]],[b[0],EY+1.03,b[1]],.3,.28,'estateTrim');for(let j=0;j<=n;j++){const t=j/n,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;if(j%4===0)estateLantern(u,EY,v,.72);else ec('stone baluster',u,EY+.5,v,.33,.95,'estateTrim',.27);}}
  estateRail([451,42],[451,141]);estateRail([577,42],[577,141]);estateRail([451,141],[501,141]);estateRail([519,141],[577,141]);estateRail([451,42],[577,42]);
  for(const u of [469,559]){eb('dark hanging manor banner',u,EY-2.1,141.15,5.2,4.2,.14,'estateDark');estateBat(u,141.26,EY-1.85,3.6,'estateGold');}
  // A clearly marked, level sandy coastal circuit: the surface stays beach, not asphalt.
  const coastLoop=Array.from({length:120},(_,j)=>{const a=j*Math.PI/60;return [514+132*Math.cos(a),107+105*Math.sin(a)];});
  // Subtle darker compacted sand tracks mark the drivable beach circuit without covering it in road.
  for(const offset of [-1.05,1.05]){
    const p=[],ix=[];
    for(let j=0;j<coastLoop.length;j++){const [u,v]=coastLoop[j],a=j*Math.PI/60,nx=Math.cos(a),nz=Math.sin(a);p.push([u+nx*(offset-.16),.008,v+nz*(offset-.16)],[u+nx*(offset+.16),.008,v+nz*(offset+.16)]);}
    for(let j=0;j<coastLoop.length;j++){const a=j*2,b=((j+1)%coastLoop.length)*2;ix.push(a,b,a+1,a+1,b,b+1);}
    estateMesh('subtle compacted sand tire track',p,ix,'estateWet');
  }
  // Distinct raised roof dormers on the front and rear wings; physical frames and pitched caps.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    for(const side of [-1,1])for(const x of (w>40?[-18,18]:[-6,6])){
      const z=v+side*d*.34,y=EY+h+rh*.28;
      eb('projecting dormer masonry',u+x,y+1.4,z,3.8,3.2,4.0,'estateStone');
      hipRoof('pitched dormer cap',u+x,z,y+2.9,4.1,4.5,2.4);
      estateWindow(u+x,z+side*2.03,y+.1,2.0,2.6,side>0?'south':'north');
    }
  }
  // Recessed arch decoration along the high summit retaining facade.
  for(const u of [456,465,474,483,492,535,544,553,562,571]){
    estateArch('summit retaining masonry arch',u,141.08,EY-5.0,5.0,4.5,'south','estateTrim',.20);
    estateArch('inset retaining arch stone shadow',u,141.31,EY-4.8,4.45,4.05,'south','estateRock',.04);
  }
  // Architectural depth: raised pilasters, capitals, stone courses and ornate roof cresting.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    for(const face of [-1,1])for(let n=0;n<=Math.floor(w/6.5);n++){
      const x=u-w/2+n*w/Math.floor(w/6.5),z=v+face*(d/2+.22);
      if(face===1&&u===514&&Math.abs(x-514)<8)continue;
      eb('raised Gothic facade pilaster',x,EY+h*.50,z,.46,h-.65,.48,'estateTrim');
      eb('carved pilaster capital',x,EY+h-.57,z,.93,.62,.75,'estateTrim');
      eb('pilaster plinth',x,EY+.38,z,.90,.76,.70,'estateStone');
    }
    for(const face of [-1,1])for(let n=0;n<Math.floor(w/1.8);n++){
      const x=u-w/2+.9+n*1.8,z=v+face*d/2;
      eb('gilded eave dentil',x,EY+h-.33,z,.24,.31,.36,'estateGold');
    }
    for(let n=0;n<=Math.floor(w*.54/1.75);n++){
      const x=u-w*.27+n*1.75;
      ec('ornate gold roof crest spike',x,EY+h+rh+.48,v,.30,.70,'estateGold',.025);
    }
  }
  for(const u of [481,547])for(const v of [56,98])for(let n=0;n<8;n++){
    const a=n*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
    eb('turret vertical stone rib',u+dx*5.1,EY+10.15,v+dz*5.1,.30,19.2,.30,'estateTrim');
  }
  // 1. Central cathedral-like front: layered pointed stone moldings, gold tracery,
  // and carved narrow pinnacles. The center glass and crest stay unobstructed.
  for(const side of [-1,1]){
    const u=514+side*8.4;
    eb('tall carved entrance tower buttress',u,EY+15.9,102.3,.95,15.4,1.1,'estateTrim');
    ec('Gothic buttress pointed finial',u,EY+24.1,102.3,1.05,2.5,'estateGold',.04);
  }
  // 2. Sculpted roof slate courses follow the actual hipped roof geometry.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    const rw=w+.9,rd=d+.9,rs=[[0,rw/2,rd/2],[.16,rw*.47,rd*.47],[.86,rw*.29,.55],[1,rw*.27,.24]];
    for(let k=1;k<Math.ceil(rh/.80);k++){
      const t=k*.80/rh,idx=rs.findIndex(a=>a[0]>=t);if(idx<1)continue;
      const a=rs[idx-1],b=rs[idx],f=(t-a[0])/(b[0]-a[0]),x=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f,y=EY+h+t*rh+.04;
      for(const side of [-1,1]){
        eBeam('raised overlapping slate roof course',[u-x,y,v+side*(z+.05)],[u+x,y,v+side*(z+.05)],.075,.10,'estateRoof');
        eBeam('raised hipped roof side slate course',[u+side*(x+.05),y,v-z],[u+side*(x+.05),y,v+z],.075,.10,'estateRoof');
      }
    }
  }
  // 3. Rounded bay towers receive continuous carved rings and a tiered roof rib system.
  for(const u of [481,547])for(const v of [56,98]){
    for(const y of [EY+.35,EY+5.75,EY+11.85,EY+18.0,EY+20.05]){
      ec('projecting turret carved stone belt',u,y,v,11.45,.23,'estateTrim');
      ec('turret shadow-line molding',u,y-.17,v,11.18,.09,'estateDark');
    }
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
      eBeam('gold-edged turret roof standing seam',[u+dx*6.06,EY+20.65,v+dz*6.06],[u+dx*.20,EY+30.18,v+dz*.20],.14,.14,'estateGold');
    }
  }
  // 4. Portico becomes a proper carved triangular pediment with stepped cornices.
  const front=108.37,base=EY+9.70;
  const ped=[[505.3,base,front],[522.7,base,front],[514,base+3.55,front],[505.3,base,front-.55],[522.7,base,front-.55],[514,base+3.55,front-.55]];
  estateMesh('solid front classical entrance pediment',ped,[0,1,2,3,5,4,0,3,4,0,4,1,0,2,5,0,5,3,1,4,5,1,5,2],'estateTrim',true);
  for(const side of [-1,1]){
    eBeam('pediment gilded sloping cornice',[514+side*8.9,base-.05,front+.16],[514,base+3.7,front+.16],.24,.31,'estateGold');
    ec('carved portico column plinth',514+side*6.8,EY+.26,106,2.0,.52,'estateTrim',1.74);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
      eBeam('portico fluted column relief',[514+side*6.8+dx*.69,EY+.56,106+dz*.69],[514+side*6.8+dx*.56,EY+8.35,106+dz*.56],.085,.085,'estateStone');
    }
  }
  estateBat(514,front+.22,base+1.35,3.15,'estateGold');
  // 5. Courtyard grand circular stone paving, framed planters and carved terrace piers.
  for(let j=0;j<72;j++){
    const a=j*Math.PI/36,b=(j+1)*Math.PI/36;
    eBeam('courtyard outer brass circular inlay',[514+Math.cos(a)*16.45,EY+.070,122+Math.sin(a)*16.45],[514+Math.cos(b)*16.45,EY+.070,122+Math.sin(b)*16.45],.14,.025,'estateGold');
    if(j%3===0){
      const r1=11.6,r2=14.35;
      eBeam('courtyard radial stone joint',[514+Math.cos(a)*r1,EY+.066,122+Math.sin(a)*r1],[514+Math.cos(a)*r2,EY+.066,122+Math.sin(a)*r2],.075,.018,'estateDark');
    }
  }
  for(const u of [455,573])for(const v of [46,137]){
    eb('monumental carved terrace corner pier',u,EY+.78,v,1.65,1.56,1.65,'estateStone');
    eb('projecting corner pier cap',u,EY+1.61,v,2.0,.21,2.0,'estateTrim');
    estateLantern(u,EY+1.72,v,.85);estateFixtures.push({u:u-.94,v:v-.94,w:1.88,d:1.88});
  }
  // 1. Ornate carved stone quoins on exposed outer mansion corners.
  for(const [u,v,du,dv] of [[462.5,54.5,-1,-1],[462.5,97.5,-1,1],[565.5,54.5,1,-1],[565.5,97.5,1,1],[485,50.5,-1,-1],[543,50.5,1,-1]]){
    for(let n=0;n<15;n++){
      const y=EY+.65+n*1.16,wide=n%2===0?1.14:.72;
      eb('alternating carved corner quoin',u+du*.18,y,v+dv*.18,wide,.84,.67,'estateTrim');
      eb('return face corner quoin',u+du*.20,y,v+dv*.17,.67,.84,wide,'estateTrim');
    }
  }
  // 2. Four projecting upper-storey balconies with real stone supports and railings.
  for(const [u,v,side] of [[469,97.5,1],[559,97.5,1],[469,54.5,-1],[559,54.5,-1]]){
    const y=EY+6.68,z=v+side*1.45;
    eb('sculpted balcony stone platform',u,y,z,5.25,.40,2.72,'estateTrim');
    eb('balcony layered cornice',u,y-.28,z,5.0,.20,2.47,'estateStone');
    for(const dx of [-1.65,1.65])eBeam('carved balcony corbel',[u+dx,y-.30,v+side*2.05],[u+dx,y-1.36,v+side*.30],.47,.54,'estateTrim');
    for(let j=0;j<8;j++)ec('balcony turned stone baluster',u-2.36+j*.67,y+.72,v+side*2.68,.22,.99,'estateTrim',.17);
    eBeam('balcony brass top railing',[u-2.55,y+1.23,v+side*2.68],[u+2.55,y+1.23,v+side*2.68],.20,.22,'estateGold');
    for(const dx of [-2.45,2.45]){for(let j=0;j<3;j++)ec('balcony return baluster',u+dx,y+.72,v+side*(.65+j*.73),.21,.99,'estateTrim',.17);eBeam('balcony side top rail',[u+dx,y+1.23,v+side*.44],[u+dx,y+1.23,v+side*2.68],.20,.22,'estateGold');}
  }
  // 3. Chimney stacks receive twin clay pots, stepped caps and recessed bands.
  for(const [u,w,v,h,rh] of [[514,58,75,19.2,13.6],[475,25,76,18.6,10],[553,25,76,18.6,10]])for(const side of [-1,1]){
    const x=u+side*w*.31,z=v-3,y=EY+h+rh*.6+3.72;
    eb('chimney upper carved crown',x,y+.10,z,2.16,.22,2.46,'estateStone');
    for(const dx of [-.52,.52]){
      ec('tall terracotta chimney pot',x+dx,y+.56,z,.73,.86,'terracotta',.61);
      ec('chimney pot thick rim',x+dx,y+1.03,z,.84,.15,'terracotta');
      ec('dark recessed chimney flue',x+dx,y+1.111,z,.52,.023,'estateDark');
    }
  }
  // 4. Formal courtyard planted beds with sculpted shrubs, flower groupings and benches.
  for(const u of [489,539])for(const v of [115,130]){
    const y=EY,rx=3.1,rz=1.65;
    const out=Array.from({length:32},(_,j)=>{const a=j*Math.PI/16;return [u+rx*Math.cos(a),y+.58,v+rz*Math.sin(a)];});
    const inn=out.map(([a,b,c])=>[u+(a-u)*.87,b,v+(c-v)*.78]);
    estateRing('formal carved oval planter coping',inn,out,'estateTrim');
    estateRing('solid raised stone planter wall',out.map(([a,b,c])=>[a,y+.02,c]),out,'estateStone');
    surface(estateGroup,'formal planter soil',inn.map(([a,b,c])=>[a,c]),y+.51,'loam');
    for(let j=0;j<5;j++){const x=u+(j-2)*.96;shrub(estateGroup,x,v,.68,y+.52);for(const side of [-1,1]){const flower=add(estateGroup,B.MeshBuilder.CreateSphere('small manor garden blossom',{diameter:.20,segments:5},scene),x,y+.78,v+side*.82,j%2?'flowerRose':'flowerCream');flower.scaling.y=.60;}}
    estateFixtures.push({u:u-rx,v:v-rz,w:rx*2,d:rz*2});
    const bv=v+(v<122?-3:3);
    eb('courtyard carved stone bench seat',u,y+.59,bv,3.1,.22,.83,'estateTrim');
    for(const dx of [-1.13,1.13])eb('courtyard bench carved foot',u+dx,y+.27,bv,.34,.53,.66,'estateStone');
    estateFixtures.push({u:u-1.55,v:bv-.42,w:3.1,d:.84});
  }
  // 5. Decorative estate lanterns and gold crest medallions on the entrance wings.
  for(const side of [-1,1]){
    const u=514+side*10.2,z=102.72;
    eb('wall lantern carved mounting plaque',u,EY+4.60,z,.74,1.50,.30,'estateTrim');
    eBeam('wall lantern projecting brass bracket',[u,EY+4.12,z],[u,EY+4.72,z+.83],.14,.14,'estateGold');
    eb('warm glass hanging entrance lantern',u,EY+4.08,z+.83,.53,.82,.53,'estateGlass');
    for(const dx of [-1,1])for(const dz of [-1,1])eb('wall lantern bronze frame',u+dx*.29,EY+4.08,z+.83+dz*.29,.07,.90,.07,'estateGold');
    ec('wall lantern pointed cap',u,EY+4.63,z+.83,.84,.31,'estateGold',.13);
    ec('wall lantern drop finial',u,EY+3.57,z+.83,.22,.34,'estateGold',.06);
  }
  console.info('Wayne Manor exterior window audit',windowAudit);
  // Front landing and short, walkable decorative threshold; no tall stair blocker.
  eb('wide manor porch landing',514,EY+.035,105.5,15.5,.07,6.5,'estateTrim');
  // Actual playable ground-floor rooms. Separate wall collision matches the physical layout.
  const floorMat='estatePaving';
  eb('grand hall polished floor',514,EY+.025,75,57.3,.05,48.4,floorMat);
  for(const u of [475,553])eb('wing polished floor',u,EY+.025,76,24.3,.05,42.2,floorMat);
  eb('vestibule polished floor',514,EY+.026,100.5,15.4,.052,4.1,floorMat);
  for(const u of [475,553])eb('wing paneled ceiling',u,EY+7.92,76,24.1,.18,42.1,'estateTrim');
  eb('great hall coffered ceiling',514,EY+7.94,75,57.2,.16,48.3,'estateTrim');
  const interiorGroup=group('Wayne Manor furnished ground floor',estateGroup.root);
  function ib(name,u,y,v,w,h,d,key,collision=false){const m=box(interiorGroup,name,u,EY+y,v,w,h,d,key);if(collision)estateFixtures.push({u:u-w/2,v:v-d/2,w,d});return m;}
  function ic(name,u,y,v,d,h,key,top=d){return cylinder(interiorGroup,name,u,EY+y,v,d,h,key,top);}
  // Symmetrical entry hall runner, decorative paneling, chandeliers and columns.
  ib('long crimson entrance runner',514,.065,86,6.8,.035,23.5,'rug');
  for(const side of [-1,1]){
    ib('runner gold border',514+side*3.25,.085,86,.12,.022,23.3,'estateGold');
    for(const z of [62,84,94]){
      ic('marble foyer pillar',514+side*10,3.72,z,1.20,7.44,'estateTrim',1.05);
      ic('gold pillar capital',514+side*10,7.28,z,1.61,.37,'estateGold');
      estateFixtures.push({u:514+side*10-.68,v:z-.68,w:1.36,d:1.36});
    }
  }
  for(const z of [65,86]){
    ic('chandelier central stem',514,6.62,z,.12,1.5,'estateGold');
    ic('chandelier brass bowl',514,5.96,z,1.25,.20,'estateGold',1.65);
    for(let j=0;j<8;j++){const a=j*Math.PI/4,u=514+Math.cos(a)*1.15,v=z+Math.sin(a)*1.15;ic('chandelier warm candle',u,6.10,v,.20,.32,'estateGlass');}
  }
  // Furnished west library and east lounge, connected by open internal doorways.
  for(const side of [-1,1]){
    const u=514+side*39;
    for(const z of [59,65,87,93]){
      ib(side<0?'library timber bookshelf':'lounge timber display cabinet',u+side*10,2.05,z,1.2,4.10,4.0,'timber',true);
      for(const y of [.76,1.60,2.44,3.28])ib('wood shelf ledge',u+side*9.32,y,z,.16,.10,3.85,'estateTrim');
      if(side<0)for(let j=0;j<7;j++)for(let k=0;k<4;k++)ib('individual library book',u+side*9.18,.98+k*.84,z-1.53+j*.46,.27,.36+(j%3)*.10,.28,['rug','estateRoof','estateGold','estateDark'][j%4]);
    }
    ib('wing area rug',u,.06,76,10,.03,13,'rug');
    ib(side<0?'library reading table':'lounge coffee table',u, .83,76,3.2,.20,2.0,'timber',true);
    for(const dx of [-1,1])for(const dz of [-1,1])ib('carved table leg',u+dx*1.25,.38,76+dz*.72,.15,.76,.15,'estateDoor');
    for(const z of [71,81]){
      ib('velvet settee seat',u,.54,z,3.3,.64,1.16,'velvet',true);
      ib('velvet settee back',u,1.05,z+(z<76?-.45:.45),3.3,.95,.28,'velvet');
      for(const x of [-1,1])ib('settee carved arm',u+x*1.55,.90,z,.23,.70,1.18,'estateDoor');
    }
  }
  // Large rear fireplace and a sculpted decorative mantel in the great hall.
  ib('fireplace stone surround',514,2.0,51.05,6.8,4.0,1.0,'estateTrim',true);
  ib('recessed dark fireplace opening',514,1.35,51.61,4.7,2.5,.10,'estateDark');
  ib('ornate fireplace mantel',514,3.86,51.75,7.2,.44,1.45,'estateGold');
  finish(interiorGroup);
  interiorGroup.root.setEnabled(false);
  // Batcave entrance: reconstructed from the uploaded faceted rock / angular
  // reinforced arch maquette. Its original solid tunnel is intentionally not imported.
  const caveGroup=group('Batcave actual carved drive-through entrance',estateGroup.root);
  for(const [key,hex] of Object.entries({caveFrame:'#4c4b59',caveEdge:'#777583',caveInner:'#31313c',caveRock:'#434353',caveCyan:'#49b9df',caveWarm:'#e5af62',cavePoolBed:'#254b59',caveDrain:'#333a44'})){
    const m=new B.StandardMaterial(key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.12,.12,.15);m.backFaceCulling=false;
    if(key==='caveCyan')m.emissiveColor.set(.14,.56,.74);
    if(key==='caveWarm')m.emissiveColor.set(.60,.35,.12);
    materials[key]=m;
  }
  const cb=(name,u,y,v,w,h,d,key)=>box(caveGroup,name,u,y,v,w,h,d,key);
  const cbeam=(name,a,b,w,h,key)=>beam(caveGroup,name,a,b,w,h,key);
  // Real 12.9m clear-width tunnel, standing sides and an angular vaulted roof.
  const section=[[-6.45,0],[-6.45,3.05],[-4.95,5.78],[-2.75,7.13],[0,7.55],[2.75,7.13],[4.95,5.78],[6.45,3.05],[6.45,0]];
  const rockSection=section.map(([v,y])=>[v*1.16,y===0?0:y*1.15]);
  function caveShell(name,stations,profiles,key){
    const p=[],ix=[],n=section.length;
    for(let j=0;j<stations.length;j++)for(const [z,y] of profiles[j])p.push([stations[j],y,caveV+z]);
    for(let j=0;j<stations.length-1;j++)for(let k=0;k<n-1;k++){
      const a=j*n+k,b=a+1,c=a+n,d=c+1;ix.push(a,b,c,b,d,c);
    }
    return estateMesh(name,p,ix,key,true);
  }
  // Outer rocky roof at the opening, connected to the existing terrain grid.
  caveShell('continuous angular rock arch at mountain mouth',[436.5,437,440,444,449],
    [rockSection,rockSection,rockSection.map(([z,y])=>[z*1.04,y*1.09]),rockSection.map(([z,y])=>[z*1.12,y*1.20]),rockSection.map(([z,y])=>[z*1.16,y*1.30])],'estateRock');
  // Seal the exposed cut in the heightfield ABOVE the opening only, never across the drivable space.
  const headP=[],headI=[];
  for(let j=0;j<=20;j++){
    const z=-7.5+j*.75,az=Math.abs(z);
    const y=az<=6.45?(az<2.75?7.55-.42*az/2.75:az<4.95?7.13-1.35*(az-2.75)/2.2:5.78-2.73*(az-4.95)/1.5):0;
    headP.push([437,y+.35,caveV+z],[437,estateGround(437,caveV+z),caveV+z]);
    if(j){const a=(j-1)*2;headI.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  estateMesh('solid rock lintel carved above tunnel',headP,headI,'estateRock2',true);
  const stations=[437,440,444,449,454,459,464,469,474];
  caveShell('continuous faceted inner cavern walls and roof',stations,stations.map((u,j)=>section.map(([z,y],k)=>[z+(k===0||k===8?0:.14*Math.sin(j*2.3+k)),y===0?0:y+.14*Math.sin(j*1.7+k*2)])),'caveRock');
  // The original temporary wall is removed; the tunnel now opens directly into HQ.
  // Portal ribs use an open polygon ring, never a filled arch face.
  function portalRib(u,thickness,outer,key){
    const p=[],ix=[],n=section.length;
    for(const x of [u-thickness/2,u+thickness/2])for(const scale of [1,outer])for(const [z,y] of section)p.push([x,y*scale,caveV+z*scale]);
    for(let k=0;k<n-1;k++){
      const a=k,b=k+1,c=k+n,d=k+n+1,e=k+2*n,f=e+1,g=k+3*n,h=g+1;
      ix.push(a,c,b,b,c,d,e,f,g,f,h,g,a,b,e,b,f,e,c,g,d,d,g,h);
    }
    estateMesh('sculpted open reinforced portal ring',p,ix,key,true);
  }
  portalRib(436.45,.92,1.17,'caveFrame');
  portalRib(435.92,.16,1.06,'caveEdge');
  for(const u of [443,450,457,464,471]){
    portalRib(u,.45,1.035,'caveFrame');
    cb('recessed ceiling light housing',u,7.16,caveV,1.0,.24,2.5,'caveInner');
    cb('warm ceiling light',u,7.015,caveV,.74,.06,2.15,'caveWarm');
    for(const side of [-1,1]){
      cb('low tunnel light recessed housing',u,.62,caveV+side*6.30,.68,.8,.18,'caveFrame');
      cb('cyan tunnel guide light',u,.62,caveV+side*6.185,.45,.56,.055,'caveCyan');
    }
  }
  // Sculpted exterior pilasters and crest, based on the front of the supplied maquette.
  for(const side of [-1,1]){
    const z=caveV+side*7.06;
    cb('reinforced portal plinth',436.05,.48,z,1.8,.96,1.45,'caveFrame');
    cb('tapered portal pier',436.18,2.16,z,1.22,3.3,1.04,'caveFrame');
    cb('portal pier projecting capital',436.05,3.91,z,1.56,.34,1.35,'caveEdge');
    cb('recessed pier lamp',435.40,2.48,z,.12,1.28,.57,'caveWarm');
    cbeam('angled portal shoulder trim',[436.1,4.05,z],[436.1,6.80,caveV+side*4.0],.28,.30,'caveEdge');
  }
  const crestP=[[435.8,8.22,caveV],...([[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]].map(([x,y])=>[435.8,8.22+y*1.12,caveV+x*2.02]))],crestI=[];
  for(let j=1;j<crestP.length;j++)crestI.push(0,j,j===crestP.length-1?1:j+1);
  estateMesh('raised bat crest concealed behind falls',crestP,crestI,'estateGold');
  // Beach approach is a level road with enough clearance to turn around.
  cb('concealed internal tunnel floor',455.1,caveFloor-.045,caveV,37.8,.09,12.9,'asphalt');
  cb('natural compacted beach below waterfall',430.1,.006,caveV,10.2,.025,13.1,'estateSand');
  for(const side of [-1,1]){
    cb('internal tunnel painted edge',455.8,caveFloor+.009,caveV+side*5.9,35.9,.018,.11,'yellowPaint');
  }
  // The spring emerges from a rocky pocket just outside the manor terrace.
  // Follow actual mountain elevations down to the broad waterfall lip.
  const streamTop=449,streamEnd=437.1,streamHalf=3.0;
  const flowGroup=group('Batcave connected spring waterfall and runoff',estateGroup.root);
  const waterTex=new B.DynamicTexture('flowing waterfall streaks',{width:256,height:256},scene,true),ctx=waterTex.getContext();
  ctx.fillStyle='#79adbd';ctx.fillRect(0,0,256,256);
  for(let j=0;j<70;j++){
    const x=(j*47.37)%256,w=1+(j%5)*1.15,alpha=.16+(j%7)*.10;
    const grad=ctx.createLinearGradient(0,0,0,256);grad.addColorStop(0,'rgba(222,249,255,0)');grad.addColorStop(.28,'rgba(222,249,255,'+alpha+')');grad.addColorStop(.71,'rgba(222,249,255,'+alpha*.6+')');grad.addColorStop(1,'rgba(222,249,255,0)');
    ctx.fillStyle=grad;ctx.fillRect(x,0,w,256);
  }
  waterTex.update();waterTex.wrapU=B.Texture.WRAP_ADDRESSMODE;waterTex.wrapV=B.Texture.WRAP_ADDRESSMODE;
  const waterMat=new B.StandardMaterial('translucent moving cliff waterfall',scene);
  waterMat.diffuseTexture=waterTex;waterMat.diffuseColor.set(.72,.91,1);waterMat.emissiveColor.set(.18,.30,.36);waterMat.specularColor.set(.55,.75,.82);waterMat.alpha=.77;waterMat.backFaceCulling=false;waterMat.disableDepthWrite=true;
  materials.caveFalls=waterMat;
  const poolMat=materials.estateWater.clone('cave plunge pool water');poolMat.diffuseTexture=pondTexture.clone();poolMat.diffuseColor.set(.20,.48,.56);poolMat.emissiveColor.set(.035,.13,.17);materials.cavePoolWater=poolMat;
  function waterSurface(name,points,ix,uv,key){
    const p=[],normals=[];for(const [u,y,v] of points){const [x,z]=toWorld(u,v);p.push(x,y,z);}
    B.VertexData.ComputeNormals(p,ix,normals);const mesh=new B.Mesh(name,scene),data=new B.VertexData();Object.assign(data,{positions:p,indices:ix,normals,uvs:uv});data.applyToMesh(mesh);
    return add(flowGroup,mesh,-86,0,657.4,key,false);
  }
  // Spring head basin and raised stone banks: physically attached to the hillside.
  const sourceY=estateGround(streamTop,caveV)+.23;
  const sp=[],si=[],suv=[];
  for(let j=0;j<=16;j++){
    const u=streamTop-(streamTop-streamEnd)*j/16,y=estateGround(u,caveV)+.22,width=streamHalf+j/16*3.5;
    sp.push([u,y,caveV-width],[u,y,caveV+width]);suv.push(0,j/4,1,j/4);
    if(j){const a=(j-1)*2;si.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  waterSurface('mountain spring flowing downhill into broad spillway',sp,si,suv,'caveFalls');
  for(const side of [-1,1]){
    for(let j=0;j<9;j++){
      const u=449-j*1.4,z=caveV+side*(3.6+j*.40),y=estateGround(u,z);
      rock(caveGroup,'natural spring channel rock bank',u,y+.28,z,2.6,1.3+(j%3)*.40,2.5,'estateRock2');
    }
    rock(caveGroup,'upper spring source boulder',450.5,sourceY+.4,caveV+side*2.7,4.2,2.7,3.4,'estateRock');
  }
  const lipY=estateGround(437.1,caveV)+.19;
  cb('natural broad stone waterfall lip',436.9,lipY-.22,caveV,1.3,.65,14.1,'estateRock2');
  // One coherent falling curtain with curved cross section and uneven strands.
  const fp=[],fi=[],fuv=[];
  const cols=24,rows=10;
  for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
    const t=j/rows,q=k/cols,z=caveV+(q-.5)*(13.6+1.1*t),u=436.25-.95*t-.20*Math.sin(Math.PI*t)+.13*Math.sin(k*1.7);
    fp.push([u,lipY*(1-t)+.065*t,z]);fuv.push(q*2.0,1-t*3.2);
  }
  for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){const a=j*(cols+1)+k,b=a+1,c=a+cols+1,d=c+1;fi.push(a,b,c,b,d,c);}
  const falls=waterSurface('full hidden entrance waterfall curtain',fp,fi,fuv,'caveFalls');falls.alphaIndex=4;falls.checkCollisions=false;falls.isPickable=false;falls.alwaysSelectAsActiveMesh=true;
  // Catch drain and side plunge pools keep the driveway traversable.
  cb('flush waterfall catch drain across entrance',435.23,.048,caveV,1.6,.08,13.2,'caveDrain');
  for(let j=0;j<22;j++)cb('flush drainage grate slot',435.23,.098,caveV-6.25+j*.59,1.35,.018,.15,'estateDark');
  for(const side of [-1,1]){
    const z=caveV+side*12.9,outline=Array.from({length:40},(_,j)=>{const a=j*Math.PI/20;return [429+7*Math.cos(a),z+5.7*Math.sin(a)];});
    surface(caveGroup,'dark plunge pool bed',outline,.018,'cavePoolBed');
    const ring=outline.map(([u,v])=>[u,.22,v]),outer=ring.map(([u,y,v])=>[429+(u-429)*1.12,y+.18,z+(v-z)*1.10]);
    estateRing('natural stone collection pool edge',ring,outer,'estateRock');
    const pp=[[429,.12,z],...outline.map(([u,v])=>[u,.12,v])],ix=[],uv=pp.map(([u,y,v])=>[(u-422)/6,(v-z+5.7)/6]);
    for(let j=1;j<pp.length;j++)ix.push(0,j,j===pp.length-1?1:j+1);
    waterSurface('animated waterfall collection pool',pp,ix,uv.flat(),'cavePoolWater');
    // Short visible runoff channel from the waterfall to each pool.
    const q=[[435.0,.14,caveV+side*6.5],[433.7,.14,caveV+side*7.9],[430.8,.14,z],[433.1,.14,z+side*1.4]];
    waterSurface('waterfall runoff into plunge pool',q,[0,1,2,0,2,3],[0,0,1,0,1,1,0,1],'cavePoolWater');
    for(let j=0;j<9;j++){const a=j*Math.PI*2/9,u=429+7.65*Math.cos(a),v=z+6.25*Math.sin(a);if(Math.abs(v-caveV)>7.8)rock(caveGroup,'water-worn plunge pool boulder',u,.43,v,1.8,1.1,1.6,j%2?'estateRock':'estateRock2');}
  }
  const foamMat=new B.StandardMaterial('waterfall white foam',scene);foamMat.diffuseColor.set(.80,.93,.98);foamMat.emissiveColor.set(.35,.49,.53);foamMat.alpha=.56;foamMat.backFaceCulling=false;materials.caveFoam=foamMat;
  const foam=[];
  for(let j=0;j<12;j++){
    const mesh=B.MeshBuilder.CreateSphere('animated falling water splash foam',{diameter:1,segments:4},scene);
    add(flowGroup,mesh,435,.2,caveV-6.4+j*(12.8/11),'caveFoam',false);foam.push(mesh);
  }
  function animateCaveFalls(u,v,t){
    const show=Math.hypot(u-caveMouth,v-caveV)<210;if(flowGroup.root.isEnabled()!==show)flowGroup.root.setEnabled(show);
    if(!show)return;
    waterTex.vOffset=(t*.48)%1;poolMat.diffuseTexture.uOffset=(t*.036)%1;poolMat.diffuseTexture.vOffset=(t*.02)%1;
    if(Math.hypot(u-caveMouth,v-caveV)>90||Math.abs(u-caveMouth)<5)return;
    for(let j=0;j<foam.length;j++){
      const f=(t*.85+j*.137)%1,m=foam[j],[x,z]=toWorld(435.25-.8*f,caveV-6.4+j*(12.8/11)+.19*Math.sin(t*3+j));
      m.position.set(x,.10+Math.sin(f*Math.PI)*.46,z);m.scaling.set(.32+f*.38,.13+f*.20,.44+f*.25);
    }
  }
  // Batcave HQ: two distinct, hand-built side modules based on the two supplied
  // Hunyuan sculpts, with a shared open central motor court and a walkable mezzanine.
  const hq=group('Batcave headquarters underground',estateGroup.root);
  const hm={hqRock:'#383945',hqRockLight:'#53515e',hqSteel:'#424752',hqPanel:'#292e38',hqFloor:'#454b55',hqTrim:'#777f88',hqGold:'#c69639',hqBlue:'#4bc4f2',hqAmber:'#ffc16e',hqBlack:'#20232a',hqRubber:'#181a20',hqGlass:'#386575',hqRed:'#8b343e'};
  for(const [key,hex] of Object.entries(hm)){
    const m=new B.StandardMaterial(key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.12,.13,.16);m.backFaceCulling=false;
    if(key==='hqBlue')m.emissiveColor.set(.12,.54,.82);
    if(key==='hqAmber')m.emissiveColor.set(.70,.38,.13);
    if(key==='hqGold')m.specularColor.set(.34,.25,.12);
    materials[key]=m;
  }
  const hb=(name,u,y,v,w,h,d,key)=>box(hq,name,u,y,v,w,h,d,key);
  const hc=(name,u,y,v,d,h,key,top=d)=>cylinder(hq,name,u,y,v,d,h,key,top);
  const hbeam=(name,a,b,w,h,key)=>beam(hq,name,a,b,w,h,key);
  function fixture(name,u,y,v,w,h,d,key){
    hqFixtures.push({u:u-w/2,v:v-d/2,w,d,bottom:y-h/2,top:y+h/2});
    return hb(name,u,y,v,w,h,d,key);
  }
  // Enclosed shell, widening continuously from the entry tunnel. Avoid ceiling
  // facets below the main floor or through the 24m-high manor courtyard.
  const hstations=[474,478,482,486,491,497,503,509,515,521,527,533,539,545,551,557,563,569,577];
  const shellP=[],shellI=[],shellAlt=[],segments=16;
  for(let j=0;j<hstations.length;j++){
    const u=hstations[j],w=hqWidth(u)+.23,height=7.55+5.7*Math.max(0,Math.min(1,(u-474)/12));
    for(let k=0;k<=segments;k++){
      const a=k*Math.PI/segments,z=Math.cos(a)*w;
      // Vertical lower walls, faceted vaulted crown, roughened only above reach.
      const y=k===0||k===segments?-.03:3.4+(height-3.4)*Math.sin(a);
      shellP.push([u,y+(k===0||k===segments?0:.28*Math.sin(j*2+k*1.4)),caveV+z]);
    }
  }
  for(let j=0;j<hstations.length-1;j++)for(let k=0;k<segments;k++){
    const a=j*(segments+1)+k,b=a+1,c=a+segments+1,d=c+1;
    ((j+k)%5===0?shellAlt:shellI).push(a,b,c,b,d,c);
  }
  estateMesh('carved continuous vaulted headquarters rock shell',shellP,shellI,'hqRock',true);
  estateMesh('natural alternate cavern rock facets',shellP,shellAlt,'hqRockLight',true);
  hb('solid rock rear chamber boundary',577.1,6.7,caveV,.65,13.4,50.5,'hqRock');
  for(const [a,b] of [[83,98],[103,113],[118,133]])fixture('solid command bulkhead with side passages',551,6.4,(a+b)/2,.65,12.8,b-a,'hqRock');
  // The tunnel road ends flush with the new main floor. A flared junction leads
  // onto a large motor court, with polished mechanical floor and marked lanes.
  const floorP=[[474,caveFloor,caveV-caveHalf],[474,caveFloor,caveV+caveHalf],[486,caveFloor,caveV+hqHalf],[486,caveFloor,caveV-hqHalf]];
  estateMesh('seamless flared tunnel floor extension',floorP,[0,1,2,0,2,3],'hqFloor');
  hb('main solid workshop floor',518.5,caveFloor-.16,caveV,65,.32,50,'hqFloor');
  for(const side of [-1,1]){
    hb('inlaid gold main drive lane edge',513,caveFloor+.013,caveV+side*10.5,68,.018,.13,'hqGold');
    hb('steel equipment bay threshold',518,caveFloor+.022,caveV+side*14.55,64,.025,.35,'hqTrim');
    for(let j=0;j<9;j++)hb('recessed cyan floor guide lamp',488+j*6.75,caveFloor+.027,caveV+side*13.95,.95,.035,.15,'hqBlue');
  }
  for(let u=488;u<548;u+=6)if(Math.abs(u-531)>8.1)hb('central lane painted dash',u,caveFloor+.036,caveV,2.2,.018,.11,'hqGold');
  // Clear parking and turning area, flush inset service pad rather than a blocking pedestal.
  hc('flush circular Batmobile turntable pad',531,caveFloor+.045,caveV,14.3,.048,'hqPanel');
  for(let j=0;j<56;j++){
    const a=j*Math.PI/28,b=(j+1)*Math.PI/28;
    hbeam('turntable golden circular marking',[531+7.0*Math.cos(a),caveFloor+.090,caveV+7*Math.sin(a)],[531+7*Math.cos(b),caveFloor+.090,caveV+7*Math.sin(b)],.10,.025,'hqGold');
  }
  // Reinforced arches run across the cavern, leaving 12m central clearance.
  for(const u of [486,500,514,528,542]){
    for(const side of [-1,1]){
      const v=caveV+side*22.8;
      fixture('massive steel cavern rib footing',u,.64,v,1.65,1.28,1.7,'hqPanel');
      hbeam('tall sculpted steel arch column',[u,1.2,v],[u,8.1,v],.86,1.12,'hqSteel');
      hbeam('angled cavern arch shoulder',[u,8.1,v],[u,11.0,caveV+side*16.5],.85,1.12,'hqSteel');
      hbeam('upper industrial roof span',[u,11.0,caveV+side*16.5],[u,12.15,caveV],.85,1.10,'hqSteel');
      hb('blue embedded structural light',u,8.03,caveV+side*21.98,.30,1.55,.11,'hqBlue');
      hb('warm overhead work light',u,10.48,caveV+side*15.0,1.55,.13,2.5,'hqAmber');
    }
    hb('central ceiling luminous strip',u,11.64,caveV,1.7,.14,5.2,'hqBlue');
  }
  // Separate side catwalks and matching stair geometry, modeled with solid steps.
  for(const side of [-1,1]){
    const z=caveV+side*19.3,stairZ=caveV+side*20;
    hb('upper walkable mezzanine deck',522.5,caveFloor+hqDeck-.18,z,45,.36,8.6,'hqSteel');
    hb('catwalk amber underside light strip',522.5,caveFloor+hqDeck-.43,caveV+side*15.28,44.4,.09,.15,'hqAmber');
    const count=24,stepW=12/count;
    for(let j=0;j<count;j++){
      const u=488+(j+.5)*stepW,height=hqDeck*(j+1)/count;
      hb('solid illuminated stair tread',u,caveFloor+height/2,stairZ,stepW+.012,height,3.56,'hqSteel');
      hb('stair golden riser light',u-stepW/2-.006,caveFloor+height-.11,stairZ,.024,.07,2.62,'hqAmber');
    }
    for(const rail of [-1,1]){
      const v=stairZ+rail*1.78;
      for(let j=0;j<=6;j++){
        const u=488+j*2,y=caveFloor+hqDeck*j/6;
        hb('stair gold railing upright',u,y+.54,v,.10,1.08,.10,'hqGold');
      }
      hbeam('sloping stair handrail',[488,caveFloor+1.08,v],[500,caveFloor+hqDeck+1.08,v],.13,.13,'hqGold');
      hbeam('sloping stair lower rail',[488,caveFloor+.51,v],[500,caveFloor+hqDeck+.51,v],.09,.09,'hqGold');
    }
    const edge=caveV+side*15;
    for(let u=500;u<=545;u+=2.5)hb('mezzanine safety rail upright',u,caveFloor+hqDeck+.55,edge,.12,1.10,.12,'hqGold');
    for(const y of [.52,1.10])hbeam('continuous gold mezzanine guardrail',[500,caveFloor+hqDeck+y,edge],[545,caveFloor+hqDeck+y,edge],.12,.12,'hqGold');
    hbeam('mezzanine rear end safety rail',[545,caveFloor+hqDeck+1.10,caveV+side*15],[545,caveFloor+hqDeck+1.10,caveV+side*23.6],.12,.12,'hqGold');
    // Lower deck work lighting and industrial support columns.
    for(const u of [504,516,528,540]){
      fixture('catwalk recessed support',u,1.93,caveV+side*23.5,.55,3.86,.58,'hqSteel');
      hb('warm underside equipment light',u,3.80,caveV+side*19.5,2.45,.12,1.5,'hqAmber');
    }
    for(const u of [508,519,535,541]){
      fixture('upper storage equipment crate',u,caveFloor+hqDeck+.62,caveV+side*22.4,2.0,1.24,1.65,'hqPanel');
      hb('crate embossed edge',u,caveFloor+hqDeck+1.26,caveV+side*22.4,2.12,.12,1.73,'hqTrim');
      hb('crate yellow latch',u,caveFloor+hqDeck+.69,caveV+side*21.54,.34,.18,.07,'hqGold');
    }
  }
  // Detailed screen panels are opaque textured faces with distinct depth.
  function screen(name,u,y,v,w,h,side,style){
    const key='hqScreen'+style;
    if(!materials[key]){
      const tex=new B.DynamicTexture(key,{width:512,height:256},scene,true),c=tex.getContext();
      c.fillStyle='#102636';c.fillRect(0,0,512,256);c.strokeStyle='#235b74';c.lineWidth=1;
      for(let i=0;i<512;i+=32){c.beginPath();c.moveTo(i,0);c.lineTo(i,256);c.stroke();}
      for(let i=0;i<256;i+=32){c.beginPath();c.moveTo(0,i);c.lineTo(512,i);c.stroke();}
      c.fillStyle='#6ee2ff';c.font='bold 20px sans-serif';c.fillText(style==='command'?'GOTHAM · OPERATIONS':style==='vehicle'?'VEHICLE DIAGNOSTICS':'SYSTEM STATUS',20,29);
      c.strokeStyle='#63ddff';c.lineWidth=3;
      if(style==='vehicle'){c.beginPath();[[55,153],[90,119],[160,110],[220,78],[325,83],[379,124],[444,139],[450,165],[55,165],[55,153]].forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.stroke();for(const x of [133,370]){c.beginPath();c.arc(x,166,29,0,Math.PI*2);c.stroke();}}
      else if(style==='command'){for(let j=0;j<10;j++){c.beginPath();c.moveTo(46+j*43,55);c.lineTo(46+j*43,211);c.stroke();}for(let j=0;j<5;j++){c.beginPath();c.moveTo(36,62+j*33);c.lineTo(476,62+j*33);c.stroke();}for(const [x,y] of [[94,128],[224,95],[355,194],[401,128]]){c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.stroke();}}
      else for(let j=0;j<12;j++){c.fillStyle=j%3?'#49b7dd':'#e2b45f';c.fillRect(29+j*38,205-(45+(j*37)%132),22,45+(j*37)%132);}
      tex.update();const m=new B.StandardMaterial(key,scene);m.diffuseTexture=tex;m.emissiveTexture=tex;m.emissiveColor.set(.60,.80,1);m.specularColor.set(0,0,0);m.backFaceCulling=true;materials[key]=m;
    }
    hb(name+' thick metal bezel',u,y,v+side*.12,w+.30,h+.30,.23,'hqBlack');
    const mesh=B.MeshBuilder.CreatePlane(name+' single display',{width:w,height:h,sideOrientation:B.Mesh.FRONTSIDE},scene);
    add(hq,mesh,u,y,v-side*.21,key,false);if(side<0)mesh.rotation.y=Math.PI;
  }
  function workbench(u,v,side,style){
    fixture('heavy workshop bench cabinet',u,.60,v,5.8,1.20,1.62,'hqPanel');
    hb('machined workbench countertop',u,1.25,v,6.10,.17,1.90,'hqTrim');
    for(const dx of [-2.0,2.0])for(let j=0;j<3;j++){
      hb('recessed tool drawer front',u+dx,.32+j*.31,v-side*.83,1.45,.23,.09,'hqSteel');
      hb('cyan drawer inset handle',u+dx,.32+j*.31,v-side*.89,.69,.045,.05,'hqBlue');
    }
    screen('workstation main monitor',u,2.30,v+side*.56,2.75,1.45,side,style);
    screen('secondary diagnostics monitor',u-2.10,2.08,v+side*.56,1.18,.90,side,'status');
    screen('secondary system monitor',u+2.10,2.08,v+side*.56,1.18,.90,side,'status');
    hb('keyboard console',u,1.38,v-side*.39,1.26,.08,.49,'hqBlack');
    fixture('workshop stool base',u,.24,v-side*2.15,.75,.48,.75,'hqPanel');
    hc('round workshop stool cushion',u,.68,v-side*2.15,.76,.22,'hqRed');
    hb('upper steel storage cabinet',u,3.48,v+side*.48,5.95,.55,.75,'hqPanel');
    for(const dx of [-1.9,0,1.9])hb('gold upper cabinet pull',u+dx,3.46,v-side*.005,.68,.07,.07,'hqGold');
  }
  function locker(u,v,side,name){
    fixture(name,u,1.66,v,2.55,3.32,1.15,'hqPanel');
    hb('locker raised perimeter top',u,3.27,v,2.68,.17,1.25,'hqTrim');
    for(const dx of [-.61,.61]){
      hb('separate locker door',u+dx,1.62,v-side*.60,1.14,2.85,.085,'hqSteel');
      hb('locker brass handle',u+dx*.22,1.70,v-side*.67,.09,.58,.07,'hqGold');
      for(let j=0;j<3;j++)hb('locker vent indentation',u+dx,2.68+j*.12,v-side*.65,.63,.049,.025,'hqBlack');
    }
  }
  // Left module: armory display and equipment fabrication, matching sculpt 23.
  workbench(507,caveV-21.1,-1,'status');workbench(521,caveV-21.1,-1,'command');
  locker(532,caveV-23.1,-1,'armored gear storage locker');
  locker(536,caveV-23.1,-1,'equipment storage locker');
  // Standalone display alcoves with readable armor silhouettes (decorative only).
  for(const u of [541,545]){
    fixture('armor display cabinet',u,1.90,caveV-23.0,3.0,3.80,1.65,'hqPanel');
    hb('gold lit display back',u,1.90,caveV-22.14,2.60,3.30,.06,'hqAmber');
    hb('black armor torso display',u,2.22,caveV-21.99,.90,1.20,.23,'hqBlack');
    hb('armor shoulder silhouette',u,2.65,caveV-21.99,1.42,.39,.26,'hqBlack');
    hc('display cowl helmet',u,3.02,caveV-21.94,.53,.48,'hqBlack');
    for(const dx of [-.32,.32])hb('armor leg display',u+dx,1.25,caveV-21.98,.40,.90,.23,'hqBlack');
    for(const dx of [-1.42,1.42])hb('display bronze edge',u+dx,1.90,caveV-22.04,.09,3.54,.10,'hqGold');
  }
  // Right module: motor repair bay, diagnostics stations, equipment cabinets.
  workbench(509,caveV+21.1,1,'vehicle');workbench(522,caveV+21.1,1,'status');
  locker(545,caveV+23.1,1,'vehicle spare parts locker');
  const liftU=535,liftV=caveV+19.7;
  hb('flush vehicle maintenance lift foundation',liftU,-.08,liftV,7.4,.24,4.8,'hqPanel');
  const servicePlatform=group('animated hydraulic service lift',hq.root);
  box(servicePlatform,'moving service lift steel platform',liftU,caveFloor-.055,liftV,7.0,.11,4.4,'hqSteel');
  for(const side of [-1,1]){
    fixture('vehicle lift hydraulic column',liftU,.92,liftV+side*2.05,.47,1.84,.48,'hqGold');
    box(servicePlatform,'moving lift cyan guide strip',liftU,caveFloor+.018,liftV+side*2.04,5.8,.055,.12,'hqBlue');
  }
  // Rear mission wall is an actual large illuminated operations display.
  // Rotate its display plane to face the tunnel; keep the floor accessible.
  const rear=group('Batcave rear command display',hq.root);
  const commandTex=new B.DynamicTexture('Batcave command map',{width:1024,height:512},scene,true),cx=commandTex.getContext();
  cx.fillStyle='#102c40';cx.fillRect(0,0,1024,512);cx.strokeStyle='#28647f';cx.lineWidth=2;
  for(let x=0;x<1024;x+=48){cx.beginPath();cx.moveTo(x,0);cx.lineTo(x,512);cx.stroke();}
  for(let y=0;y<512;y+=48){cx.beginPath();cx.moveTo(0,y);cx.lineTo(1024,y);cx.stroke();}
  cx.fillStyle='#63ddff';cx.font='bold 36px sans-serif';cx.fillText('GOTHAM CITY · BATCOMPUTER',36,52);
  cx.strokeStyle='#61d5f1';cx.lineWidth=4;
  for(let j=0;j<8;j++){cx.beginPath();cx.moveTo(160+j*90,100);cx.lineTo(150+j*90,435);cx.stroke();}
  for(let j=0;j<5;j++){cx.beginPath();cx.moveTo(112,120+j*76);cx.lineTo(910,120+j*76);cx.stroke();}
  for(const [x,y] of [[250,190],[495,345],[723,190],[823,350]]){cx.beginPath();cx.arc(x,y,18,0,Math.PI*2);cx.stroke();}
  commandTex.update();const cm=new B.StandardMaterial('Batcomputer luminous map',scene);cm.diffuseTexture=commandTex;cm.emissiveTexture=commandTex;cm.emissiveColor.set(.65,.85,1);cm.backFaceCulling=false;materials.hqCommand=cm;
  hb('rear monumental command screen surround',550.25,6.2,caveV,.55,6.5,21.4,'hqPanel');
  const command=B.MeshBuilder.CreatePlane('large Batcomputer operations screen',{width:20,height:5.75,sideOrientation:B.Mesh.FRONTSIDE},scene);
  cm.zOffset=-1;add(hq,command,549.82,6.2,caveV,'hqCommand');command.rotation.y=Math.PI/2;
  for(const side of [-1,1]){
    fixture('rear operations server cabinet',548.3,1.78,caveV+side*12.5,2.0,3.56,2.6,'hqPanel');
    for(let j=0;j<9;j++)hb('server luminous status strip',547.27,.50+j*.30,caveV+side*12.5,.08,.075,1.7,'hqBlue');
  }
  // Crest on the rear wall and matching physical bronze wall emblems.
  const batShape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]];
  function hqCrest(u,v,y,w,axis){
    const p=[[u,y,v],...batShape.map(([a,b])=>axis==='rear'?[u,y+b*w/2,v+a*w/2]:[u+a*w/2,y+b*w/2,v])],ix=[];
    for(let j=1;j<p.length;j++)ix.push(0,j,j===p.length-1?1:j+1);
    estateMesh('sculpted golden bat headquarters emblem',p,ix,'hqGold');
  }
  hqCrest(549.66,caveV,10.64,6.6,'rear');
  for(const side of [-1,1])hqCrest(515,caveV+side*24.4,7.9,5.8,'side');
  // Second sculpt pass: integrated cavern geology, industrial architecture and equipment.
  // Natural rock spurs follow the shell and remain outside the occupied walking lanes.
  for(const side of [-1,1]){
    for(let j=0;j<12;j++){
      const u=488+j*5.2,v=caveV+side*24.05;
      const p=[[u-2.8,7.4,v],[u+2.5,7.2,v],[u+1.6,10.7,v-side*2.2],[u-.3,11.65,v-side*4.6],[u-2.1,9.0,v-side*2.7],[u+.15,8.9,v-side*3.25]];
      estateMesh('angular sculpted cave rock overhang',p,[0,1,5,1,2,5,2,3,5,3,4,5,4,0,5,0,4,3,0,3,2,0,2,1],j%3?'hqRock':'hqRockLight',true);
      // Broad ceiling stalactites, modeled as irregular tapered faceted columns.
      const center= [u+Math.sin(j*2)*.9,10.3+Math.sin(j)*.65,caveV+side*(11.0+Math.cos(j*1.9)*2.4)];
      const pts=[],ix=[],n=7;
      for(let k=0;k<n;k++){const a=k*Math.PI*2/n,r=1.1+.27*Math.sin(k*3+j);pts.push([center[0]+r*Math.cos(a),center[1]+1.1,center[2]+r*Math.sin(a)]);}
      pts.push([center[0]+.25,center[1]-1.5-(j%3)*.36,center[2]-.2]);
      for(let k=0;k<n;k++)ix.push(k,(k+1)%n,n);
      estateMesh('sculpted suspended mineral formation',pts,ix,'hqRockLight',true);
    }
    // Conduits and ventilation run along the industrial catwalk structure.
    for(const z of [caveV+side*16.0,caveV+side*17.15]){
      hbeam('long overhead industrial conduit',[488,9.55,z],[548,9.55,z],.23,.23,'hqTrim');
      for(let u=490;u<549;u+=5.8)hb('conduit hanger collar',u,9.55,z,.20,.37,.37,'hqGold');
    }
    for(const u of [506,520,534,545]){
      hb('ventilation housing',u,8.15,caveV+side*21.1,3.4,1.10,.74,'hqPanel');
      for(let j=0;j<8;j++)hb('recessed vent grille slat',u-1.45+j*.41,8.15,caveV+side*20.70,.13,.80,.09,'hqTrim');
      hb('equipment identification strip',u,8.77,caveV+side*20.68,2.3,.12,.065,'hqAmber');
    }
    // Structural braces, rivets and luminous inlaid trim give the ribs depth.
    for(const u of [486,500,514,528,542]){
      const z=caveV+side*22.8;
      hbeam('steel structural knee brace',[u,5.4,z],[u,7.45,z-side*2.1],.36,.47,'hqSteel');
      for(const dz of [-.52,.52])for(const y of [1.0,2.4,5.1,7.3])hb('heavy arch bolt head',u-.49,y,z+dz,.13,.16,.16,'hqGold');
      hb('vertical recessed cyan rib strip',u-.46,6.45,z-side*.46,.055,1.85,.14,'hqBlue');
    }
    // Mezzanine industrial floor seam pattern and safety edge, not raised obstacles.
    for(let u=501;u<545;u+=2.0)hb('catwalk non-slip transverse seam',u,caveFloor+hqDeck+.006,caveV+side*19.2,.05,.013,8.1,'hqBlack');
    hb('continuous gold catwalk safety edge',522.5,caveFloor+hqDeck+.014,caveV+side*15.15,44.5,.02,.14,'hqGold');
  }
  // Flush octagonal motor-court turntable, wider double ring and panel joints.
  for(let j=0;j<64;j++){
    const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
    hbeam('outer luminous turntable trim',[531+7.16*Math.cos(a),caveFloor+.115,caveV+7.16*Math.sin(a)],[531+7.16*Math.cos(b),caveFloor+.115,caveV+7.16*Math.sin(b)],.075,.018,j%8<2?'hqBlue':'hqTrim');
    if(j%8===0)hbeam('turntable radial panel seam',[531+4.9*Math.cos(a),caveFloor+.098,caveV+4.9*Math.sin(a)],[531+6.8*Math.cos(a),caveFloor+.098,caveV+6.8*Math.sin(a)],.06,.014,'hqTrim');
  }
  // Command station desk: solid console at back, outside the central turnaround.
  fixture('curved command console central housing',546.2,.75,caveV,1.45,1.50,8.9,'hqPanel');
  hb('command console angled metal top',546.0,1.57,caveV,1.9,.19,9.3,'hqTrim');
  for(const z of [caveV-3.0,caveV,caveV+3.0]){
    hb('command console status display',545.20,1.69,z,.10,.27,1.65,'hqBlue');
    for(let j=0;j<4;j++)hb('command console physical button',545.76,1.68,z-.58+j*.38,.16,.07,.16,j%3?'hqGold':'hqAmber');
  }
  // Distinct workshop decoration: racks, loose tools, cable reels and storage bins.
  for(const side of [-1,1]){
    const v=caveV+side*21.1;
    for(const u of side<0?[507,521]:[509,522]){
      for(let j=0;j<5;j++){
        const x=u-2.5+j*1.18;
        hb('small workshop tool handle',x,1.41,v-side*.26,.09,.09,.40,j%2?'hqRed':'hqGold');
        hb('steel workshop tool head',x,1.41,v-side*.51,.25,.075,.13,'hqTrim');
      }
      hb('workshop pegboard tool panel',u,2.60,v+side*1.15,5.75,1.50,.075,'hqPanel');
      for(const dx of [-2.58,2.58])for(let j=0;j<4;j++)hb('pegboard hanging tool',u+dx,1.98+j*.29,v+side*1.06,.09,.21,.06,'hqGold');
    }
    for(const u of [502,538]){
      fixture('industrial storage bin',u,.43,caveV+side*23.1,1.36,.86,1.05,'hqSteel');
      hb('storage bin lid',u,.90,caveV+side*23.1,1.47,.13,1.13,'hqTrim');
    }
  }
  // Pools of genuine illumination, enabled only while the interior is occupied.
  const hqLights=[];
  for(const [u,v,y,key] of [[488,108,8.2,'blue'],[514,90,6.8,'amber'],[514,126,6.8,'amber'],[538,108,9.4,'blue']]){
    const [x,z]=toWorld(u,v),light=new B.PointLight('Batcave local '+key+' illumination',new B.Vector3(x,y,z),scene);
    light.parent=hq.root;light.diffuse=key==='blue'?new B.Color3(.34,.72,1):new B.Color3(1,.67,.35);
    light.intensity=key==='blue'?.58:.46;light.range=22;light.setEnabled(false);hqLights.push(light);
  }
  // === Wayne estate expansion: sculpted geology, coastal life and rear cave annex ===
  const exteriorDetail=group('Wayne estate grounds landscaping',estateGroup.root);
  const exteriorMotion=group('Wayne coast moving water and wildlife',estateGroup.root);
  const annex=group('Batcave lake, trophy gallery and containment',hq.root);
  const animatedBats=[],shoreWaves=[],shoreCrabs=[],estateDrips=[];
  const extra={estateMoss:'#536649',estateGrass:'#647751',estateRose:'#a64253',estateRosePale:'#e8b4ad',estatePathStone:'#88828c',estateShell:'#e1c9ac',estateDrift:'#746252',estateWave:'#9cc7cc',estateCrab:'#a95d45',hqFungus:'#4ab3a5',hqCellGlass:'#30576a',hqSuit:'#252934',hqMist:'#8aafc4'};
  for(const [key,hex] of Object.entries(extra)){
    const mat=new B.StandardMaterial(key,scene);mat.diffuseColor=B.Color3.FromHexString(hex);mat.specularColor.set(.10,.11,.12);mat.backFaceCulling=false;
    if(key==='hqFungus')mat.emissiveColor.set(.10,.42,.36);
    if(key==='estateWave'){mat.emissiveColor.set(.15,.23,.25);mat.alpha=.46;}
    if(key==='hqMist'){mat.emissiveColor.set(.07,.12,.16);mat.alpha=.12;mat.disableDepthWrite=true;}
    materials[key]=mat;
  }
  // 1. Visible mountain geology, stratified outcrops and moss patches placed against actual slopes.
  for(let j=0;j<80;j++){
    const a=j*Math.PI*2/80,u=514+91*Math.cos(a),v=91+64*Math.sin(a),y=estateGround(u,v);
    if(y<2||y>22||estatePlaza(u,v)||estateRoadAt(u,v).d<11||Math.hypot(u-437,v-108)<24)continue;
    const n=2.5+1.2*Math.sin(j*2.39);
    rock(exteriorDetail,'embedded layered mountain outcrop',u,y-.45,v,3.8+n,2.3+n,3.0+n,j%3?'estateRock':'estateRock2');
    rock(exteriorDetail,'moss-covered cliff shelf',u+.37,y+.75,v-.32,1.7+n*.35,.64,1.3+n*.45,'estateMoss');
  }
  // 2. Low shoreline vegetation, shells, driftwood, animated breakers and tide pools.
  const coastAt=(a,r)=>[514+147*r*Math.cos(a),107+118*r*Math.sin(a)];
  for(let j=0;j<96;j++){
    const a=j*Math.PI*2/96,[u,v]=coastAt(a,.825);
    if(estateGround(u,v)>.23||estateRoadAt(u,v).d<10||Math.hypot(u-437,v-108)<35)continue;
    if(j%4===0)shrub(exteriorDetail,u,v,.66,.02);
    else for(let k=0;k<4;k++){
      const theta=k*1.57+j;beam(exteriorDetail,'coastal dune grass blade',[u,.02,v],[u+.19*Math.cos(theta),.38+(k%2)*.16,v+.19*Math.sin(theta)],.047,.05,'estateGrass');
    }
    const [x,z]=coastAt(a,.965);
    if(j%3===0)rock(exteriorDetail,'small weathered seashell',x,.07,z,.23,.12,.18,'estateShell');
    if(j%11===0)beam(exteriorDetail,'weathered beach driftwood',[x-.75,.13,z-.35],[x+.75,.17,z+.35],.23,.27,'estateDrift');
  }
  for(let j=0;j<48;j++){
    const a=j*Math.PI/24,[u,v]=coastAt(a,1.01);
    const wave=box(exteriorMotion,'rolling shoreline foam crest',u,-.13,v,6.8,.035,.42,'estateWave',false);
    const dx=-147*Math.sin(a),dz=118*Math.cos(a);wave.rotation.y=Math.atan2(dz,-dx);
    shoreWaves.push({wave,a,phase:j*.37});
  }
  const tidePools=[];
  for(const a of [.45,2.1,3.7,5.6]){
    const [u,v]=coastAt(a,.956);
    if(estateRoadAt(u,v).d<10||Math.hypot(u-437,v-108)<30)continue;
    const pool=Array.from({length:24},(_,j)=>{const t=j*Math.PI/12;return [u+2.0*Math.cos(t),v+1.3*Math.sin(t)];});
    surface(exteriorDetail,'small natural reflective tide pool',pool,.026,'cavePoolWater');
    for(let j=0;j<10;j++){const t=j*Math.PI/5;rock(exteriorDetail,'tide pool water-worn stone',u+2.1*Math.cos(t),.18,v+1.4*Math.sin(t),.54,.35,.48,'estateRock2');}
    for(let j=0;j<2;j++)tidePools.push(makeFish(exteriorMotion,u,v,1.1,.65,.035,j*Math.PI,.36,'estateGold'));
    const crab=group('small scuttling shore crab',exteriorMotion.root);
    const body=B.MeshBuilder.CreateSphere('crab shell',{diameter:.28,segments:6},scene);body.parent=crab.root;body.scaling.set(1,.55,.85);body.material=materials.estateCrab;
    for(const side of [-1,1])for(let k=0;k<3;k++){
      const leg=B.MeshBuilder.CreateBox('crab articulated leg',{width:.19,height:.04,depth:.045},scene);leg.parent=crab.root;leg.position.set(side*.16,.01,(k-1)*.075);leg.rotation.z=side*.3;leg.material=materials.estateCrab;
    }
    shoreCrabs.push({crab,u,v,a});
  }
  // 3. Formal estate gardens on the open summit corners, with hedges and roses.
  // Keep the fountain, driveway, mansion entry and elevator landing clear.
  for(const [u,v] of [[460,119],[460,132],[568,127],[566,44],[462,45]]){
    if(estateWalls.some(b=>estateHits(u,v,3,b))||estateFixtures.some(b=>estateHits(u,v,3,b)))continue;
    const y=estateY;
    box(exteriorDetail,'formal garden raised stone bed',u,y+.23,v,7.2,.46,3.6,'estateTrim');
    box(exteriorDetail,'formal garden soil inset',u,y+.47,v,6.8,.04,3.18,'mulch');
    for(let j=0;j<7;j++){
      const x=u-2.85+j*.95;shrub(exteriorDetail,x,v,.82,y+.48);
      for(const side of [-1,1]){
        const z=v+side*.95,stemY=y+.49;
        beam(exteriorDetail,'rose stem',[x,stemY,z],[x+.05,stemY+.42,z],.047,.045,'estateMoss');
        for(let k=0;k<5;k++){const a=k*Math.PI*2/5;const petal=add(exteriorDetail,B.MeshBuilder.CreateSphere('layered rose petal',{diameter:.15,segments:5},scene),x+.05+.075*Math.cos(a),stemY+.45,z+.075*Math.sin(a),j%3?'estateRose':'estateRosePale');petal.scaling.set(.84,.54,1);}
      }
    }
    estateFixtures.push({u:u-3.6,v:v-1.8,w:7.2,d:3.6});
  }
  for(const [u,v] of [[457,108],[571,116],[457,49],[571,49]]){
    if(estateWalls.some(b=>estateHits(u,v,1.3,b))||estateFixtures.some(b=>estateHits(u,v,1.3,b)))continue;
    streetTree(exteriorDetail,u,v,1.65,estateY);
    estateFixtures.push({u:u-.38,v:v-.38,w:.76,d:.76});
  }
  // 4. Concealed courtyard lift entrance and matching underground landing.
  // A controlled lift transition uses the matching endpoints; the shaft is hidden.
  // Wall-integrated lift portals. The lower door faces increasing U (away from tunnel).
  // Upper doorway is inside the grand hall, in the rear wall beside the fireplace.
  const lowerLift={u:552.15,v:108,y:caveFloor,axis:'u',face:1,arrivalU:554.05,arrivalV:108};
  const upperLift={u:530,v:52.0,y:estateY,axis:'v',face:1,arrivalU:530,arrivalV:54.05};
  const liftGates=[];
  function elevatorEntrance(g,q,manor=false){
    const {u,v,y,axis,face}=q;
    const point=(a,b)=>axis==='u'?[u+face*b,v+a]:[u+a,v+face*b];
    const part=(name,a,b,height,w,h,d,key,batch=true)=>{
      const [x,z]=point(a,b);return box(g,name,x,y+height,z,axis==='u'?d:w,h,axis==='u'?w:d,key,batch);
    };
    // Total depth 1.5m instead of the old freestanding 5.1m enclosure.
    const casing=manor?'estateDoor':'hqPanel',trim=manor?'estateGold':'hqTrim',dark=manor?'estateDark':'hqBlack';
    part('wall-mounted elevator back housing',0,-.48,1.76,3.90,3.52,.30,casing);
    part('flush elevator sill',0,.02,.055,3.95,.11,1.54,trim);
    for(const side of [-1,1]){
      part('slender beveled elevator side casing',side*1.72,.02,1.78,.44,3.56,1.36,casing);
      part('elevator sculpted narrow upright trim',side*1.51,.72,1.77,.13,3.48,.12,trim);
      part('inset vertical elevator light',side*1.71,.735,2.12,.08,1.95,.10,manor?'estateGlass':'hqBlue');
    }
    part('deep elevator overhead housing',0,.03,3.39,3.92,.48,1.4,casing);
    part('metal elevator crown molding',0,.72,3.56,3.95,.14,.18,trim);
    part('recessed illuminated floor indicator',0,.80,3.36,.68,.20,.10,manor?'estateGlass':'hqBlue');
    part('dark inner door recess',0,.09,1.62,2.93,3.10,.12,dark);
    for(const side of [-1,1]){
      // Each moving leaf is a small transform with attached trim and inset panels.
      const gate=node('sliding elevator leaf assembly',g.root),[cu,cv]=point(side*.70,.40),[wx,wz]=toWorld(cu,cv);
      gate.position.set(wx,y,wz);
      function leaf(name,x,h,w,height,d,key,offset=0){
        const m=B.MeshBuilder.CreateBox(name,{width:axis==='u'?d:w,height,depth:axis==='u'?w:d},scene);
        m.parent=gate;m.position.set(axis==='u'?-face*offset:-x,h,axis==='u'?x:face*offset);
        m.material=materials[key];m.isPickable=false;return m;
      }
      leaf('solid sliding elevator door leaf',0,1.60,1.37,3.10,.18,manor?'timber':'hqSteel');
      leaf('sculpted door inset graphite panel',0,1.65,1.13,2.69,.085,manor?'estateDoor':'hqPanel',.125);
      for(const x of [-.48,.48])leaf('raised slender metallic door molding',x,1.65,.065,2.60,.10,trim,.17);
      leaf('door lower kickplate',0,.33,1.12,.27,.095,trim,.18);
      liftGates.push({gate,side,q,baseX:wx,baseZ:wz});
    }
    part('elevator call control plate',2.04,.70,1.21,.28,.48,.12,dark);
    part('illuminated elevator call button',2.04,.79,1.24,.13,.13,.065,manor?'estateGlass':'hqBlue');
    const [cx,cz]=point(0,0),w=axis==='u'?1.48:3.92,d=axis==='u'?3.92:1.48;
    const bounds={u:cx-w/2,v:cz-d/2,w,d};
    if(manor)estateFixtures.push(bounds);else hqFixtures.push({...bounds,bottom:0,top:3.65});
  }
  const mansionLiftGroup=group('Manor grand hall concealed lift',interiorGroup.root);
  elevatorEntrance(mansionLiftGroup,upperLift,true);finish(mansionLiftGroup);
  elevatorEntrance(annex,lowerLift,false);
  // 5. Natural underground lake, bridges and cascading water at the back of HQ.
  // Annex floor is deliberately omitted beneath the lake footprint.
  const ap=[],ai=[],nx=52,nz=100;
  for(let j=0;j<=nz;j++)for(let k=0;k<=nx;k++)ap.push([551+k*.5,caveFloor,83+j*.5]);
  for(let j=0;j<nz;j++)for(let k=0;k<nx;k++){
    const a=j*(nx+1)+k,b=a+1,c=a+nx+1,d=c+1;
    const mid=[551+(k+.5)*.5,83+(j+.5)*.5];
    if(lakeAt(...mid)||lakeBridge(...mid))continue;
    ai.push(a,c,b,b,c,d);
  }
  estateMesh('annex connected floor with carved lake opening',ap,ai,'hqFloor');
  const lakeOutline=Array.from({length:64},(_,j)=>{const a=j*Math.PI/32;return [565+10.7*Math.cos(a),91.5+6.9*Math.sin(a)];});
  surface(annex,'underground lake dark basin',lakeOutline,-.29,'cavePoolBed');
  const lakeMat=poolMat.clone('underground moving lake water');lakeMat.diffuseTexture=pondTexture.clone();lakeMat.diffuseColor.set(.16,.35,.48);lakeMat.emissiveColor.set(.05,.13,.22);materials.hqLake=lakeMat;
  surface(annex,'subterranean blue reflective water',lakeOutline,-.18,'hqLake');
  for(let j=0;j<64;j++){
    const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
    if(Math.abs(Math.sin(a))<.26)continue;
    const u=565+10.8*Math.cos(a),v=91.5+7*Math.sin(a);
    if(j%3===0)rock(annex,'lake bank sculpted angular stone',u,.20,v,1.1,.65,1.1,'hqRockLight');
  }
  box(annex,'walkable underground lake bridge',565,caveFloor-.07,91.5,23,.14,3.10,'hqSteel');
  for(let u=554;u<576;u+=1.4)box(annex,'bridge distinct non-slip tread',u,caveFloor+.023,91.5,.07,.025,2.82,'hqTrim');
  for(const side of [-1,1]){
    for(let u=554;u<=576;u+=2)box(annex,'lake bridge railing stanchion',u,.61,91.5+side*1.48,.10,1.12,.10,'hqGold');
    beam(annex,'lake bridge gold safety rail',[553.7,1.14,91.5+side*1.48],[576.3,1.14,91.5+side*1.48],.12,.12,'hqGold');
    for(let u=555;u<576;u+=3)box(annex,'submerged blue bridge edge glow',u,.03,91.5+side*1.36,.7,.025,.10,'hqBlue');
  }
  const fallP=[],fallI=[],fallUV=[];
  for(let j=0;j<=14;j++)for(let k=0;k<=12;k++){const t=j/14,q=k/12;fallP.push([565+(q-.5)*5.2,7.8*(1-t)+.07*t,84.1+.75*t]);fallUV.push(q*1.5,1-t*2);}
  for(let j=0;j<14;j++)for(let k=0;k<12;k++){const a=j*13+k,b=a+1,c=a+13,d=c+1;fallI.push(a,b,c,b,d,c);}
  const lakeFalls=waterSurface('subterranean water running down rock into lake',fallP,fallI,fallUV,'caveFalls');
  // 6. Functional motor turntable controls and lift animation. Move only a parked Batmobile.
  const rotor=group('rotating turntable directional markers',hq.root),[tx,tz]=toWorld(531,108);rotor.root.position.set(tx,0,tz);
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2,m=B.MeshBuilder.CreateBox('rotating platform radial illuminated marker',{width:.16,height:.035,depth:1.2},scene);
    m.parent=rotor.root;m.position.set(Math.cos(a)*6.4,caveFloor+.118,Math.sin(a)*6.4);m.rotation.y=-a+Math.PI/2;m.material=materials.hqBlue;
  }
  let turnRemaining=0,liftTarget=0;
  function startTurntable(){
    if(turnRemaining>.001)return 'Turntable already moving';
    if(!window.game2ParkedVehicle?.('check',531,108,5.0))return 'Park the Batmobile on the center platform first';
    turnRemaining=Math.PI;return 'Turntable rotating';
  }
  function startServiceLift(){
    if(!window.game2ParkedVehicle?.('check',535,127.7,2.2))return 'Park the Batmobile on the lift first';
    liftTarget=liftTarget>.1?0:1.65;return liftTarget?'Service lift raising':'Service lift lowering';
  }
  // 7. Cave ecosystem, flying bats, luminous fungi, dripping water and low mist.
  for(let j=0;j<18;j++){
    const bat=group('animated flying cave bat',hq.root),phase=j*2.399;
    const body=B.MeshBuilder.CreateSphere('bat body',{diameter:.22,segments:5},scene);body.parent=bat.root;body.scaling.set(.65,.7,1.25);body.material=materials.hqBlack;
    const wings=[];
    for(const side of [-1,1]){
      const hinge=node('bat wing hinge',bat.root),p=[0,0,0,side*.52,0,.04,side*.38,0,-.16,side*.24,0,-.10,side*.10,0,-.25],ix=[0,1,2,0,2,3,0,3,4];
      const wing=organicMesh('sculpted bat wing membrane',p,ix,'hqBlack',hinge);wings.push({hinge,side});
    }
    animatedBats.push({bat,wings,phase});
  }
  for(let j=0;j<24;j++){
    const u=553+(j%8)*2.6,v=84.3+Math.floor(j/8)*.45,y=.24+(j%3)*.12;
    cylinder(annex,'small luminous fungus stem',u,y*.5,v,.09,y,'hqRockLight',.055);
    const cap=add(annex,B.MeshBuilder.CreateSphere('glowing mushroom cap',{diameter:.24+(j%3)*.05,segments:6},scene),u,y,v,'hqFungus');cap.scaling.y=.45;
  }
  for(let j=0;j<9;j++){
    const drop=B.MeshBuilder.CreateSphere('cave ceiling drip',{diameter:.08,segments:4},scene);
    add(annex,drop,556+j*2.1,7.7,85.5+j%3*.8,'estateSpray',false);estateDrips.push(drop);
  }
  for(let j=0;j<6;j++){
    const mist=add(annex,B.MeshBuilder.CreateSphere('low subterranean lake mist',{diameter:1,segments:6},scene),557+j*3.2,.28,88.5+j%2*5,'hqMist');mist.scaling.set(3.8,.28,1.6);
  }
  // 8. Lighting: local pools of underground light and warm exterior garden lamps.
  for(const [u,v,y,key] of [[564,93,5.8,'blue'],[565,118,5.8,'amber'],[572,108,6.5,'blue']]){
    const [x,z]=toWorld(u,v),l=new B.PointLight('annex atmospheric '+key,new B.Vector3(x,y,z),scene);l.parent=hq.root;l.diffuse=key==='blue'?new B.Color3(.25,.63,1):new B.Color3(1,.67,.36);l.intensity=.55;l.range=22;l.setEnabled(false);hqLights.push(l);
  }
  const gardenLights=[];
  for(const [u,v] of [[460,119],[569,127],[552,135],[476,135]]){
    estateLantern(u,estateY,v,.8);
    const [x,z]=toWorld(u,v),l=new B.PointLight('estate warm garden lantern',new B.Vector3(x,estateY+1.4,z),scene);l.parent=estateGroup.root;l.diffuse.set(1,.69,.32);l.intensity=.38;l.range=13;l.setEnabled(false);gardenLights.push({l,u,v});
  }
  // 9. Natural mountain foot trails, with stone treads following the actual terrain.
  for(const side of [-1,1]){
    const trail=[];
    for(let j=0;j<=48;j++){
      const t=j/48,u=side<0?451-21*t:577+21*t,v=61+69*t+7*Math.sin(t*Math.PI*4),y=estateGround(u,v);
      if(y<.18||estateRoadAt(u,v).d<9||Math.hypot(u-437,v-108)<22){trail.push(null);continue;}
      trail.push([u,y+.075,v]);
      if(j%4===0){const z=v+1.65;rock(exteriorDetail,'low trail wayfinding stone',u,estateGround(u,z)+.24,z,.55,.48,.62,'estateRock2');}
    }
    for(let j=1;j<trail.length;j++)if(trail[j]&&trail[j-1])beam(exteriorDetail,'mountain walking trail stone tread',trail[j-1],trail[j],1.25,.11,'estatePathStone');
  }
  // Rear chamber reconstruction: a consistent steel-and-bronze extension of main HQ.
  const rearSigns=new Map();
  function rearSign(label,u,y,v,w,h,axis='z'){
    let key=rearSigns.get(label);
    if(!key){
      key='annexSign'+rearSigns.size;rearSigns.set(label,key);
      const tex=new B.DynamicTexture(key,{width:512,height:128},scene,true),c=tex.getContext();
      c.fillStyle='#18222c';c.fillRect(0,0,512,128);c.strokeStyle='#b79a59';c.lineWidth=5;c.strokeRect(5,5,502,118);
      c.font='bold 39px sans-serif';c.fillStyle='#cceaf3';c.textAlign='center';c.textBaseline='middle';c.fillText(label,256,64,477);tex.update();
      const mat=new B.StandardMaterial(key,scene);mat.diffuseTexture=tex;mat.emissiveTexture=tex;mat.emissiveColor.set(.48,.65,.73);mat.specularColor.set(0,0,0);mat.backFaceCulling=true;materials[key]=mat;
    }
    if(axis==='x')box(annex,'sign metal mounting case',u+.10,y,v,.16,h+.12,w+.12,'hqBlack');
    else box(annex,'sign metal mounting case',u,y,v+.10,w+.12,h+.12,.16,'hqBlack');
    const p=B.MeshBuilder.CreatePlane('readable '+label,{width:w,height:h,sideOrientation:B.Mesh.FRONTSIDE},scene);
    add(annex,p,axis==='x'?u-.085:u,y,axis==='z'?v-.085:v,key,false);if(axis==='x')p.rotation.y=Math.PI/2;
  }
  // Structural ribs echo the main motor court; strong arch silhouette, integrated lighting.
  for(const u of [554,564,574]){
    for(const side of [-1,1]){
      const v=108+side*23.9;
      beam(annex,'rear cavern steel rib column',[u,.2,v],[u,7.9,v],.88,1.1,'hqSteel');
      beam(annex,'rear cavern rib shoulder',[u,7.9,v],[u,10.75,108+side*16.5],.88,1.10,'hqSteel');
      beam(annex,'rear cavern rib roof span',[u,10.75,108+side*16.5],[u,12.05,108],.86,1.12,'hqSteel');
      box(annex,'rear rib embedded cyan light',u-.48,7.65,v-side*.45,.075,1.45,.16,'hqBlue');
      box(annex,'rear rib gold connector',u,6.9,v-side*.30,1.04,.27,.95,'hqGold');
    }
    box(annex,'rear chamber overhead strip luminaire',u,10.90,108,1.55,.19,5.2,'hqAmber');
  }
  for(const z of [90,125]){
    beam(annex,'rear vaulted utility conduit',[552,8.8,z],[576,8.8,z],.24,.24,'hqTrim');
    for(let u=554;u<=574;u+=5)box(annex,'rear conduit hanger',u,8.8,z,.28,.40,.40,'hqGold');
  }
  // Passage frames and signs. The 5m passages in the command bulkhead remain clear.
  for(const [z,label] of [[100.5,'UNDERGROUND LAKE'],[115.5,'ARMORY & HOLDING']]){
    for(const side of [-1,1]){
      box(annex,'rear passage heavy jamb',551.4,2.5,z+side*2.43,.70,5,.28,'hqSteel');
      box(annex,'rear passage recessed cyan accent',551.0,2.4,z+side*2.43,.075,3.2,.11,'hqBlue');
    }
    box(annex,'rear passage lintel',551.4,5.0,z,.73,.45,5.15,'hqSteel');
  }
  // Promenade and lake rail: clear walkway around the carved water, with matching gold trim.
  for(const z of [99.0,117.4]){
    box(annex,'flush rear corridor inlay',564,caveFloor+.032,z,23.1,.025,.15,'hqGold');
    for(let u=553;u<576;u+=3.0)box(annex,'recessed corridor light',u,caveFloor+.047,z+.28,.72,.045,.12,'hqBlue');
  }
  // Four suit bays. Open fronts, separate rear/side panels, physical stands, distinct number plates.
  for(let j=0;j<4;j++){
    const v=102+j*4.2,u=574.9;
    fixture('suit bay solid rear panel',u+.36,2.0,v,.40,3.8,3.48,'hqPanel');
    for(const side of [-1,1]){
      fixture('suit bay sculpted vertical side',u-.12,1.93,v+side*1.67,1.35,3.86,.25,'hqSteel');
      hb('suit bay inset cyan edge',u-.87,1.95,v+side*1.50,.10,3.28,.085,'hqBlue');
    }
    fixture('suit display raised pedestal',u-.37,.19,v,1.56,.38,2.62,'hqTrim');
    hb('suit stand upright',u-.18,1.67,v,.13,2.55,.13,'hqBlack');
    hb('suit stand shoulders',u-.18,2.74,v,.14,.15,1.24,'hqBlack');
    hb('suit bay canopy',u-.18,3.85,v,1.46,.23,3.55,'hqSteel');
    hb('suit bay warm ceiling light',u-.27,3.70,v,1.05,.08,2.6,'hqAmber');
  }
  // Four compact equipment bays in two balanced pairs, against solid walls.
  // Orient each open display toward the promenade; leave the center and cell aisle empty.
  const gearSlots=[{u:552.12,v:119.65,face:1},{u:552.12,v:123.12,face:1},{u:575.75,v:118.85,face:-1},{u:575.75,v:122.32,face:-1}];
  for(const {u,v,face} of gearSlots){
    const part=(name,a,b,y,w,h,d,key)=>box(annex,name,u+face*b,y,v+a,d,h,w,key);
    fixture('wall-integrated equipment cabinet',u,.69,v,1.28,1.38,2.60,'hqPanel');
    part('armory deep padded rear panel',0,-.49,2.02,2.6,1.34,.20,'hqBlack');
    part('armory sculpted upper hood',0,0,2.77,2.70,.24,1.31,'hqSteel');
    for(const side of [-1,1]){
      part('equipment cabinet end pillar',side*1.22,0,2.06,.18,1.22,1.25,'hqTrim');
      part('equipment slot inset side lighting',side*1.08,.60,2.10,.075,.92,.065,'hqBlue');
      part('adjustable gear hook',side*.67,-.26,1.95,.12,.22,.29,'hqTrim');
      part('equipment drawer recessed seam',side*.71,.65,.71,.045,1.04,.035,'hqTrim');
    }
    part('recessed equipment display tray',0,.04,1.47,2.27,.13,1.13,'hqSteel');
    part('warm concealed cabinet light',0,.21,2.60,2.10,.08,.16,'hqAmber');
    part('lower cabinet brass pull',0,.70,.76,.62,.10,.11,'hqGold');
  }
  // Four unmistakable jail cells: masonry/steel walls, a full fixed barred frontage,
  // and a distinct framed barred door with actual hinge cylinders, handle and lock.
  // Doors are currently locked; invisible blocking volumes exactly follow the visible bars.
  for(let j=0;j<4;j++){
    const u=554.8+j*5.7,v=129.3,w=5.5,front=v-3.0,doorHalf=.86;
    fixture('containment cell rear solid wall',u,2.15,v+3.0,w,4.3,.48,'hqSteel');
    fixture('containment cell side solid wall',u-w/2,2.15,v,.32,4.3,6.25,'hqPanel');
    hqFixtures.push({u:u-w/2,v:front-.12,w,d:.24,bottom:0,top:4.30});
    // Two dark steel fixed grilles with separate inset heavy sliding jail gate.
    for(const side of [-1,1]){
      const center=u+side*(doorHalf+(w/2-doorHalf)/2),panelW=w/2-doorHalf;
      for(const y of [.23,3.88])hb('fixed grille heavy horizontal frame',center,y,front,panelW,.22,.30,'hqBlack');
      for(let k=0;k<5;k++){const x=u+side*(doorHalf+.18+k*(panelW-.36)/4);cylinder(annex,'fixed round prison bar',x,2.05,front,.13,3.55,'hqSteel');}
      hb('fixed grille middle brace',center,2.06,front,panelW,.14,.23,'hqSteel');
    }
    hb('recessed cell threshold',u,.08,front-.13,2.18,.15,.55,'hqTrim');
    for(const side of [-1,1])hb('heavy prison door jamb',u+side*.97,2.06,front-.12,.24,4.12,.42,'hqBlack');
    hb('sliding jail gate overhead track',u,4.05,front-.16,2.35,.27,.45,'hqBlack');
    const doorZ=front-.34;
    for(const side of [-1,1])hb('separate jail gate vertical frame',u+side*.77,2.05,doorZ,.18,3.72,.24,'hqSteel');
    for(const y of [.28,1.83,3.83])hb('separate jail gate cross member',u,y,doorZ,1.72,.19,.25,'hqSteel');
    for(let k=0;k<5;k++)cylinder(annex,'round steel jail door bars',u-.54+k*.27,2.05,doorZ,.14,3.37,'hqTrim');
    hb('rectangular locking plate',u+.64,1.79,doorZ-.18,.38,.52,.18,'hqBlack');
    hb('large visible mechanical bolt',u+.83,1.79,doorZ-.30,.50,.13,.12,'hqGold');
    for(const y of [1.59,2.15])hb('handle mount',u+.39,y,doorZ-.18,.15,.11,.21,'hqTrim');
    hb('vertical grab handle',u+.39,1.87,doorZ-.36,.12,.56,.12,'hqTrim');
    hb('red locked cell indicator',u+1.51,3.70,front-.20,.30,.21,.10,'hqRed');
    hb('cell wall bunk steel frame',u+1.52,.64,v+.8,1.10,.22,2.5,'hqTrim');
    hb('cell mattress',u+1.52,.82,v+.8,1.0,.14,2.25,'hqPanel');
    for(const d of [-.85,.85])hb('bunk steel leg',u+1.52,.28,v+.8+d,.13,.56,.13,'hqSteel');
    hb('cell overhead light',u,4.02,v+.7,1.25,.12,1.65,'hqAmber');
    rearSign('0'+(j+1),u,4.34,front-.25,.86,.48);
  }
  fixture('containment final side wall',574.7,2.15,129.3,.38,4.3,6.25,'hqPanel');
  // Replace the plain exterior-looking elevator surround with a visually integrated sign and steel framing.
  // Restrict dynamic illumination to nearby relevant lights; keep lights from constantly
  // re-enabling and recompiling every material at the waterfall threshold.
  // Rear annex visual overhaul: match the motor court's heavy graphite industrial geometry.
  for(const u of [555,563,571]){
    for(const z of [84.3,131.6]){
      box(annex,'deep rear chamber wall buttress',u,6.5,z,1.10,4.2,1.10,'hqPanel');
      box(annex,'recessed amber industrial wall lamp',u,6.9,z+(z<108?.64:-.64),.46,1.05,.16,'hqAmber');
    }
    beam(annex,'annex structural ceiling crossbeam',[u,9.95,87],[u,9.95,129],.46,.54,'hqSteel');
  }
  for(const z of [104.1,111.8]){
    box(annex,'rear promenade graphite walking lane',563.5,caveFloor+.017,z,23.8,.026,1.8,'hqPanel');
    for(const side of [-1,1])box(annex,'rear promenade narrow brass border',563.5,caveFloor+.049,z+side*.94,23.7,.025,.095,'hqGold');
  }
  // Suit bays have clearly identifiable empty mannequin stands, not random floating trim.
  for(let j=0;j<4;j++){
    const v=102+j*4.2,u=574.9;
    box(annex,'suit bay dark interior backboard',u+.10,2.0,v,.12,3.2,2.85,'hqBlack');
    box(annex,'suit mannequin hanger shoulder silhouette',u-.30,2.72,v,.28,.20,1.48,'hqTrim');
    cylinder(annex,'suit display mannequin head support',u-.30,3.01,v,.24,.48,'hqTrim');
  }
  finish(servicePlatform);finish(exteriorDetail);finish(annex);
  function animateEstateExpansion(u,v,y,t,dt){
    const outside=y>=15||u<437||!caveLow(u,v,y),near=Math.hypot(u-514,v-107)<210;
    if(exteriorDetail.root.isEnabled()!==near)exteriorDetail.root.setEnabled(near);
    if(exteriorMotion.root.isEnabled()!==near)exteriorMotion.root.setEnabled(near);
    if(near&&outside&&Math.abs(u-caveMouth)>12&&Math.floor(t*12)!==Math.floor((t-dt)*12)){
      for(const {wave,a,phase} of shoreWaves){const f=(t*.42+phase)%1,[x,z]=toWorld(...coastAt(a,1.018-f*.048));wave.position.set(x,-.13+.14*Math.sin(Math.PI*f),z);wave.scaling.z=.5+.7*f;}
      for(const fish of tidePools)if(fish?.f&&!fish.f.isDisposed())poseFish(fish,t);
      for(const {crab,u:cu,v:cv,a} of shoreCrabs){const [x,z]=toWorld(cu+2.6*Math.cos(a)+.3*Math.sin(t*.7+a),cv+1.9*Math.sin(a)+.25*Math.cos(t*.8+a));crab.root.position.set(x,.11,z);}
    }
    for(const {l,u:lu,v:lv} of gardenLights){const on=outside&&Math.hypot(u-lu,v-lv)<32;if(l.isEnabled(false)!==on)l.setEnabled(on);}
    const inHQ=!outside&&u>=449;
    if(inHQ){
      lakeMat.diffuseTexture.uOffset=(t*.027)%1;lakeMat.diffuseTexture.vOffset=(t*.014)%1;
      for(const {bat,wings,phase} of animatedBats){const a=t*.55+phase,[x,z]=toWorld(526+22*Math.cos(a),108+13*Math.sin(a*1.13));bat.root.position.set(x,8.2+1.0*Math.sin(a*2.1),z);bat.root.rotation.y=-a;for(const {hinge,side} of wings)hinge.rotation.z=side*Math.sin(t*12+phase)*.7;}
      for(let j=0;j<estateDrips.length;j++)estateDrips[j].position.y=.12+7.6*(1-((t*.64+j*.17)%1)**2);
      if(turnRemaining>0){const d=Math.min(turnRemaining,dt*.64);if(window.game2ParkedVehicle?.('rotate',531,108,d)){rotor.root.rotation.y+=d;turnRemaining-=d;}else turnRemaining=0;}
      if(Math.abs(liftTarget-serviceLiftHeight)>.001){const d=Math.sign(liftTarget-serviceLiftHeight)*Math.min(Math.abs(liftTarget-serviceLiftHeight),dt*.55);if(window.game2ParkedVehicle?.('lift',535,127.7,d)){serviceLiftHeight+=d;servicePlatform.root.position.y=serviceLiftHeight;}else liftTarget=serviceLiftHeight;}
    }
    for(const o of liftGates){const q=o.q,active=Math.abs(y-q.y)<2&&Math.hypot(u-q.arrivalU,v-q.arrivalV)<2.1,amount=active?1.27:0,k=Math.min(1,dt*4);const x=o.baseX+(q.axis==='v'?-o.side*amount:0),z=o.baseZ+(q.axis==='u'?o.side*amount:0);o.gate.position.x+=(x-o.gate.position.x)*k;o.gate.position.z+=(z-o.gate.position.z)*k;}
    if(lakeFalls.isEnabled(false)!==inHQ)lakeFalls.setEnabled(inHQ);
  }
  finish(hq);
  // Keep detailed interior groups out of the render list when outside the cave.
  hq.root.setEnabled(false);
  console.info('Batcave HQ: two distinct side modules, clear drive court, walkable mezzanines',hqFixtures.length,'fixture bounds');
  finish(caveGroup);animateCaveFalls(437,108,0);
  finish(estateGroup);
  console.info('Wayne Manor: new road length',el.toFixed(1),'rise',estateY,'grade',((estateY-bridgeTop)/(el-39)*100).toFixed(1)+'% average climbing grade');
  function districtBarrier(g,name,u,v,w,d,bottom,height,key){
    districtObstacles.push({u:u-w/2,v:v-d/2,w,d,bottom,top:bottom+height});
    return box(g,name,u,bottom+height/2,v,w,height,d,key);
  }
  function terminalFacade(b,shell,upper){
    const {mid:[u,v]}=b.plan,x=b.u+b.w;
    // Repeated voussoirs, projecting masonry, and a clock built from concentric metal faces.
    for(const offset of [-12,0,12]){
      const center=v+offset;
      for(const k of [-1,1]){
        box(upper,'central station dressed arch pier',x+.65,4.75,center+k*4.25,1.42,9.5,1.1,'limestone');
        box(upper,'central station pier capital',x+.81,9.20,center+k*4.25,2.13,.47,1.49,'ivory');
      }
      const glassBottom=offset?2.1:5.1,glassX=x+.23;
      const profile=[[-3.94,glassBottom],[3.94,glassBottom]];
      for(let i=0;i<=18;i++){
        const a=Math.PI*i/18;
        profile.push([Math.cos(a)*3.94,9.47+Math.sin(a)*3.96]);
      }
      const p=[],indices=[],uvs=[];
      for(const [z,y] of profile){
        const [gx,gz]=toWorld(glassX,center+z);
        p.push(gx,y,gz);uvs.push((z+3.94)/7.88,(y-glassBottom)/(13.43-glassBottom));
      }
      for(let i=1;i<profile.length-1;i++)indices.push(0,i+1,i);
      const glass=organicMesh('Recessed arched station curtain wall',p,indices,'paneOffice',upper.root);
      glass.setVerticesData(B.VertexBuffer.UVKind,uvs);
      for(const k of [-1,0,1]){
        const z=k*2.20,top=9.47+Math.sqrt(3.94**2-z*z);
        box(upper,'station bronze window upright',x+.34,(glassBottom+top)/2,center+z,.15,top-glassBottom,.11,'brass');
      }
      for(const y of [5.8,8.6,11.4]){
        const width=y<9.47?7.89:Math.sqrt(3.94**2-(y-9.47)**2)*2;
        box(upper,'station arched window transom',x+.36,y,center,.16,.115,width,'brass');
      }
      for(let i=0;i<14;i++){
        const a=Math.PI*i/14,c=Math.PI*(i+1)/14;
        beam(upper,'carved station arch block',[x+.68,9.47+4.26*Math.sin(a),center+4.26*Math.cos(a)],
          [x+.68,9.47+4.26*Math.sin(c),center+4.26*Math.cos(c)],.78,.83,i===6||i===7?'ivory':'limestone');
      }
    }
    for(const y of [4.2,14.7,20.8])box(upper,'heavy station masonry cornice',x+.42,y,v,1.76,.53,b.d+.82,'limestone');
    box(upper,'station clock tower',x-2,25.7,v,7.6,11.8,11.1,'limestone');
    box(upper,'station clock tower setback',x-2,32.08,v,6.2,1.42,8.8,'oxidized');
    cylinder(upper,'central station cupola',x-2,35.06,v,5.7,5.05,'copperRoof',.38);
    const clockFace=(label,xx,r,th,key)=>{
      const clock=add(upper,B.MeshBuilder.CreateCylinder(label,{diameter:r*2,height:th,tessellation:48},scene),xx,26.7,v,key);
      clock.rotation.z=Math.PI/2;
    };
    clockFace('station clock cast bronze bezel',x+1.91,3.83,.42,'brass');
    clockFace('station clock opal dial',x+2.17,3.42,.15,'ivory');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,lo=i%3===0?2.64:2.87;
      beam(upper,'station clock dial marker',[x+2.27,26.7+lo*Math.cos(a),v+lo*Math.sin(a)],
        [x+2.27,26.7+3.12*Math.cos(a),v+3.12*Math.sin(a)],.11,.13,'metal');
    }
    beam(upper,'station minute hand',[x+2.34,26.7,v],[x+2.34,29.25,v-.23],.115,.16,'metal');
    beam(upper,'station hour hand',[x+2.39,26.7,v],[x+2.39,25.6,v+1.40],.16,.18,'metal');
    box(shell,'covered central taxi entrance',x+2.42,3.29,v,4.8,.30,7.4,'oxidized');
    for(const k of [-1,1]){
      box(shell,'canopy cast iron end upright',x+4.46,1.61,v+k*3.52,.15,3.22,.15,'metal');
      box(shell,'central station canopy light',x+2.58,3.13,v+k*2.46,3.09,.040,.13,'windowWarm');
    }
  }

  function buildRidge(g){
    function offset(i,d,y){
      const a=ridgeSegments[Math.max(0,i-1)],b=ridgeSegments[Math.min(i,ridgeSegments.length-1)];
      const nx=-a.uz-b.uz,nz=a.ux+b.ux,div=1+a.ux*b.ux+a.uz*b.uz,[u,v,h]=ridgePath[i];
      return [u+nx*d/div,h+y,v+nz*d/div];
    }
    function strip(name,lo,hi,height,key){
      const p=[],ix=[],uv=[];
      for(let i=0;i<ridgePath.length;i++)for(const d of [lo,hi]){
        const [u,y,v]=offset(i,d,height),[x,z]=toWorld(u,v);
        p.push(x,y,z);uv.push(u/4,v/4);
      }
      for(let i=0;i<ridgePath.length-1;i++){
        const a=i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3);
      }
      const mesh=organicMesh(name,p,ix,key,g.root);
      mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
      if(mesh.getVerticesData(B.VertexBuffer.NormalKind)[1]<0)mesh.flipFaces(true);
      if(!g.by.has(key))g.by.set(key,[]);
      g.by.get(key).push(mesh);
    }
    strip('Burnside Ridge graded two-lane asphalt',-ridgeDeckHalf,ridgeDeckHalf,.042,'asphalt');
    for(const side of [-1,1]){
      const [lo,hi]=[ridgeDeckHalf*side,ridgeWalkHalf*side].sort((a,b)=>a-b);
      strip('Burnside raised pedestrian sidewalk',lo,hi,.115,'walk');
      strip('Burnside continuous granite curb',side*5.2-.09,side*5.2+.09,.132,'stone');
      for(let i=0;i<ridgePath.length-1;i++){
        beam(g,'ridge retaining-wall cope',offset(i,side*7,.24),offset(i+1,side*7,.24),.27,.22,'limestone');
        const seg=ridgeSegments[i];
        for(let t=2;t<seg.length;t+=2.5){
          const u=seg.a[0]+seg.ux*t-seg.uz*side*6.93,v=seg.a[1]+seg.uz*t+seg.ux*side*6.93;
          const y=seg.a[2]+(seg.b[2]-seg.a[2])*t/seg.length;
          if(y<.6)continue;
          cylinder(g,'iron ridge railing picket',u,y+.69,v,.08,.94,'metal',.062);
        }
        if(i>0&&i<ridgePath.length-2)
          beam(g,'iron ridge handrail',offset(i,side*6.94,1.11),offset(i+1,side*6.94,1.11),.08,.078,'metal');
      }
    }
    for(const seg of ridgeSegments){
      const {a,b,length,ux,uz}=seg;
      for(let t=4;t<length-2;t+=7){
        const u=a[0]+ux*t,v=a[1]+uz*t,y=a[2]+(b[2]-a[2])*t/length;
        beam(g,'intermittent ridge lane paint',[u-ux*1.1,y-(b[2]-a[2])*1.1/length+.058,v-uz*1.1],
          [u+ux*1.1,y+(b[2]-a[2])*1.1/length+.058,v+uz*1.1],.091,.018,'yellowPaint');
      }

    }
    // Continuous side shell follows the exact deck profile, leaving the underpass open.
    for(const side of [-1,1]){
      const p=[],ix=[],uv=[];
      for(let i=0;i<ridgePath.length-1;i++){
        const a=offset(i,side*6.99,.09),b=offset(i+1,side*6.99,.09),cuts=[0,1];
        for(const x of [367.2,382.8])if(Math.abs(b[0]-a[0])>.0001){const t=(x-a[0])/(b[0]-a[0]);if(t>0&&t<1)cuts.push(t);}
        cuts.sort((a,b)=>a-b);
        for(let j=1;j<cuts.length;j++){
          const at=t=>a.map((x,k)=>x+(b[k]-x)*t),q=at(cuts[j-1]),r=at(cuts[j]),m=at((cuts[j]+cuts[j-1])/2);
          if(underpassAt(m[0],m[2]))continue;
          const n=p.length/3;for(const [u,y,v] of [q,r,[r[0],-.04,r[2]],[q[0],-.04,q[2]]]){const [x,z]=toWorld(u,v);p.push(x,y,z);uv.push((u+v)/4,y/3);}
          ix.push(...(side>0?[n,n+1,n+2,n,n+2,n+3]:[n,n+2,n+1,n,n+3,n+2]));
        }
      }
      const wall=organicMesh('continuous ridge retaining face',p,ix,'stone',g.root);wall.setVerticesData(B.VertexBuffer.UVKind,uv);if(!g.by.has('stone'))g.by.set('stone',[]);g.by.get('stone').push(wall);
    }
    // At either end the asphalt flares out to the adjacent ground road.
    for(const i of [0,ridgePath.length-1]){
      const seg=ridgeSegments[i===0?0:ridgeSegments.length-1],sign=i===0?1:-1,[u,v]=ridgePath[i],d=7,y=(i===0?seg.b[2]:seg.a[2])*d/seg.length;
      for(const side of [-1,1]){
        const pt=(t,w,h)=>{const [x,z]=toWorld(u+seg.ux*t*sign-seg.uz*side*w,v+seg.uz*t*sign+seg.ux*side*w);return [x,h,z];};
        const p=[pt(0,5.2,.043),pt(0,6.5,.043),pt(d,5.2,y+.043)];
        const m=organicMesh('smooth ridge road merger',p.flat(),[0,1,2,0,2,1],'asphalt',g.root);m.setVerticesData(B.VertexBuffer.UVKind,p.flatMap(q=>[q[0]/5,q[2]/5]));
        if(!g.by.has('asphalt'))g.by.set('asphalt',[]);g.by.get('asphalt').push(m);
      }
    }
    beam(g,'underpass south stone bridge lintel',[366,5.71,309.1],[384,5.71,309.1],.65,.78,'limestone');
    beam(g,'underpass north stone bridge lintel',[366,5.71,294.95],[384,5.71,294.95],.65,.78,'limestone');
    box(g,'recessed bridge soffit',375,5.43,302.1,18, .51,13.7,'stone');
    for(const u of [367,383])for(const v of [295.1,309.15])
      districtBarrier(g,'dressed stone underpass abutment',u,v,1.18,1.25,0,5.5,'stone');
    for(const u of [369.5,379.8]){
      box(g,'amber underpass strip lamp',u,5.12,302.0,3.0,.06,.24,'windowWarm');
    }
    for(const [a,b,c,d] of ridgeTerraces){
      box(g,'Burnside stepped raised terrace retaining block',(a+c)/2,3.035,(b+d)/2,c-a,6.07,d-b,'stone');
      box(g,'Burnside terrace cobbles',(a+c)/2,6.159,(b+d)/2,c-a,.088,d-b,'cobbles');
      for(let u=a+1;u<c;u+=2.9){
        const edge=u-a<3||c-u<3;
        if(edge){
          box(g,'raised terrace planted wall pier',u,6.56,b+.33,.53,.73,.53,'limestone');
          shrub(g,u,b+.89,.69,6.2);
        }
      }
    }
    for(const u of [326,359,394,423]){
      cylinder(g,'ridge gas lamp column',u,7.65,308.31,.13,2.9,'metal',.08);
      cylinder(g,'ridge gas lamp glass',u,9.2,308.31,.30,.29,'windowWarm',.22);
    }
    sign(g,'BURNSIDE RIDGE',348,8.05,309.46,4.05,.50,'south','#f6deb4','post');
    sign(g,'RIDGE UNDERPASS',375,4.92,309.51,4.65,.37,'south','#ffe3b2');
  }

  const railLoopControl=[[125,503],[145,397],[200,350],[304,334],[396,339],[500,339],[578,321],[635,341],[680,385],[747,371],[843,390],[840,467],[870,505],[871,597],[870,727],[851,802],[814,844],[701,879],[490,876],[397,878],[244,883],[150,816],[134,728],[132,621]],railLoopCurve=[];
  for(let i=0;i<railLoopControl.length;i++){const a=railLoopControl[(i+railLoopControl.length-1)%railLoopControl.length],b=railLoopControl[i],c=railLoopControl[(i+1)%railLoopControl.length],la=Math.hypot(a[0]-b[0],a[1]-b[1]),lb=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(10,la*.22,lb*.22),p=b.map((x,k)=>x+(a[k]-x)*r/la),q=b.map((x,k)=>x+(c[k]-x)*r/lb);
    for(let k=0;k<=12;k++){const t=k/12;railLoopCurve.push(p.map((x,j)=>(1-t)**2*x+2*t*(1-t)*b[j]+t*t*q[j]));}}
  const railLoopPoints=[];
  for(let i=0;i<railLoopCurve.length;i++){const a=railLoopCurve[i],b=railLoopCurve[(i+1)%railLoopCurve.length],n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/3));for(let j=0;j<n;j++)railLoopPoints.push(a.map((x,k)=>x+(b[k]-x)*j/n));}
  railLoopPoints.push(railLoopPoints[0]);const railLoopDistances=[0];for(let i=1;i<railLoopPoints.length;i++)railLoopDistances.push(railLoopDistances[i-1]+Math.hypot(railLoopPoints[i][0]-railLoopPoints[i-1][0],railLoopPoints[i][1]-railLoopPoints[i-1][1]));
  const railLoopLength=railLoopDistances[railLoopDistances.length-1],railDevelopments=[];
  function railPose(distance,lane=1){const d=((distance%railLoopLength)+railLoopLength)%railLoopLength;let lo=0,hi=railLoopDistances.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(railLoopDistances[m]<=d)lo=m;else hi=m;}const a=railLoopPoints[lo],b=railLoopPoints[hi],len=railLoopDistances[hi]-railLoopDistances[lo],t=(d-railLoopDistances[lo])/len,dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;return {u:a[0]+(b[0]-a[0])*t-dz*lane*1.78,v:a[1]+(b[1]-a[1])*t+dx*lane*1.78,y:7.55,yaw:Math.atan2(-dx,dz)};}
  function buildRailRibbon(g,path,prev=null,next=null){
    const count=path.length,frame=i=>{const a=i===0?(prev||path[0]):path[i-1],b=i===count-1?(next||path[i]):path[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return {p:path[i],dx:dx/l,dz:dz/l};};
    function profile(name,off,y,w,h,key){const p=[],ix=[],uv=[];for(let i=0;i<count;i++){const {p:a,dx,dz}=frame(i);for(const [o,dy] of [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]){const [x,z]=toWorld(a[0]-dz*(off+o),a[1]+dx*(off+o));p.push(x,y+dy,z);uv.push(i*.35,dy+.5);}}
      for(let i=0;i<count-1;i++)for(let j=0;j<4;j++){const a=i*4+j,b=i*4+(j+1)%4;ix.push(a,b,a+4,b,b+4,a+4);}const m=organicMesh(name,p,ix,key,g.root);m.setVerticesData(B.VertexBuffer.UVKind,uv);if(!g.by.has(key))g.by.set(key,[]);g.by.get(key).push(m);}
    for(const side of [-1,1]){profile('continuous elevated plate girder',side*3.12,6.87,.31,.86,'blueSteel');for(const rail of [-1,1])profile('curved continuous steel running rail',side*1.78+rail*.75,7.49,.115,.12,'tin');}
    let distance=0,tieAt=1,supportAt=8,braceAt=2;
    for(let i=1;i<count;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.001)continue;const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,at=(d,o=0)=>[a[0]+dx*(d-distance)-dz*o,a[1]+dz*(d-distance)+dx*o];
      while(tieAt<distance+len){const [u,v]=at(tieAt);const m=box(g,'rail timber sleeper',u,7.33,v,.29,.17,6.5,'timber');m.rotation.y=Math.atan2(dz,dx);tieAt+=3.1;}
      while(braceAt<distance+len){for(const side of [-1,1]){const [u,v]=at(braceAt,side*3.19),[x,z]=at(Math.min(distance+len,braceAt+2.6),side*3.19);if(Math.hypot(x-u,z-v)>.3)beam(g,'elevated steel lattice brace',[u,6.58,v],[x,7.25,z],.093,.13,'oxidized');}braceAt+=5.8;}
      while(supportAt<distance+len){const [u,v]=at(supportAt),blocked=buildings.some(b=>overlap(b,{u:u-.85,v:v-.85,w:1.7,d:1.7},.5))||parkContains(u,v)||ridgeAt(u,v)?.dist<ridgeWalkHalf+1||approaches.some(p=>Math.hypot(u-p.center[0],v-p.center[1])<9)||parked.some(p=>overlap(parkingBounds(p),{u:u-.8,v:v-.8,w:1.6,d:1.6},.3));
        if(!blocked&&land(u,v,1.2)){districtBarrier(g,'elevated steel support column',u,v,1.05,1.05,0,6.29,'blueSteel');box(g,'granite rail footing',u,.24,v,1.45,.48,1.45,'stone');const m=box(g,'transverse rail crosshead',u,6.4,v,.54,.69,6.62,'blueSteel');m.rotation.y=Math.atan2(dz,dx);for(const side of [-1,1])beam(g,'rail steel knee brace',[u-dz*side*.37,5.37,v+dx*side*.37],[u-dz*side*2.97,6.66,v+dx*side*2.97],.22,.24,'oxidized');}supportAt+=18;}
      distance+=len;
    }
  }
  function buildOuterRail(){
    const chunk=100;
    for(let i=0;i<railLoopPoints.length-1;i+=chunk){const end=Math.min(railLoopPoints.length-1,i+chunk),path=railLoopPoints.slice(i,end+1),mid=path[Math.floor(path.length/2)],g=group('Gotham elevated perimeter rail section '+i);buildRailRibbon(g,path,railLoopPoints[i===0?railLoopPoints.length-2:i-1],railLoopPoints[end===railLoopPoints.length-1?1:end+1]);finish(g);railDevelopments.push({g,u:mid[0],v:mid[1],range:390});}
    console.info('Gotham elevated perimeter closed route length',railLoopLength.toFixed(1));
  }
  function buildCentralPlaza(g){
    const [u,v]=[754.1,460];
    box(g,'Gotham Central inlaid civic plaza',u,.035,v,12.05,.073,30,'parkBrick');
    box(g,'central station transverse taxi apron',u,.072,v,12.1,.025,7.45,'cobbles');
    for(const z of [450.5,469.5]){
      planter(g,755.2,z,true,1.14);
      bench(g,753.0,z,752,460,.08);
      lamp(g,758.1,z);
    }
    sign(g,'GOTHAM CENTRAL',756,3.04,473.62,5.6,.57,'south','#f4deb7','post');
  }

  function dockHull(g,u,v){
    const sections=[[0,.09],[2,2.35],[6,3.30],[19,3.05],[25,1.05],[26,.07]];
    const p=[],ix=[];
    for(const [t,w] of sections)for(const [s,height] of [[-1,.82],[-.75,-1.10],[.75,-1.1],[1,.82]]){
      const [x,z]=toWorld(u+s*w,v+t);
      p.push(x,height,z);
    }
    for(let i=1;i<sections.length;i++)for(let j=0;j<4;j++){
      const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=a+4,d=b+4;
      ix.push(a,c,b,b,c,d);
    }
    ix.push(0,1,2,0,2,3,20,22,21,20,23,22);
    const hull=organicMesh('Shaped workboat hull in service basin',p,ix,'dockHull',g.root);
    hull.isPickable=false;
    box(g,'dry dock workboat wheelhouse',u,2.16,v+14,4.48,2.49,6.42,'cream');
    box(g,'wheelhouse overhang',u,3.45,v+14,4.98,.22,6.76,'zinc');
    for(let k=-1;k<=1;k++)box(g,'wheelhouse front glazing',u+k*1.27,2.55,v+10.77,1.08,.85,.060,'paneOffice');
    for(const side of [-1,1]){
      box(g,'wheelhouse side glazing',u+side*2.26,2.54,v+14,.055,.88,4.14,'paneDark');
      for(const offset of [7,17,21])cylinder(g,'boat guardrail stanchion',u+side*2.70,1.28,v+offset,.07,1,'silver');
      beam(g,'boat guardrail top', [u+side*2.63,1.76,v+6.7],[u+side*2.58,1.76,v+21.3],.061,.06,'silver');
    }
    cylinder(g,'orange workboat exhaust stack',u,3.87,v+17.2,.72,1.49,'terracotta',.61);
    cylinder(g,'wheelhouse radio mast',u,4.77,v+13.1,.12,2.50,'metal',.062);
  }
  function buildPort(g){
    for(const [index,dock] of harborDecks.entries()){
      const {u,v,w,d}=dock,x=u+w/2,z=v+d/2;
      box(g,'Gotham Port load-bearing concrete quay',x,-.24,z,w,.65,d,'concrete');
      box(g,'quay edge safety paint',x,.095,v+.18,w-.19,.023,.15,'yellowPaint');
      box(g,'quay edge dressed coping',x,.081,v+d-.13,w,.14,.29,'stone');
      for(let i=1;i<w-1;i+=6.8)for(const side of [1,d-1]){
        box(g,'marine pile support',u+i,-1.45,v+side,.65,2.81,.68,'blueSteel');
        box(g,'quay rubber fender',u+i,-.62,v+(side===1?.05:d-.05),.59,.91,.41,'rubber');
      }
      if(dock.drive)for(let i=5;i<w-4;i+=7.2)
        box(g,'pier center loading guide',u+i,.102,z,2.65,.018,.081,'yellowPaint');
      for(let i=3;i<w-2;i+=8){
        cylinder(g,'cast marine mooring bollard',u+i,.32,v+d-.64,.36,.51,'metal',.29);
        box(g,'painted dock safety cap',u+i,.58,v+d-.64,.45,.072,.39,'yellowPaint');
      }
      if(index===0||index===4){
        for(const side of [-1,1]){
          const edge=z+side*(d/2-.19);
          beam(g,'ferry walk iron safety railing',[u+.1,1.18,edge],[u+w-.1,1.18,edge],.088,.085,'oxidized');
          for(let i=1;i<w;i+=2.2)cylinder(g,'ferry pier vertical rail',u+i,.642,edge,.074,1.07,'metal');
        }
      }
    }
    materials.dockHull=new B.StandardMaterial('Red oxide workboat hull',scene);
    materials.dockHull.diffuseColor=B.Color3.FromHexString('#773e37');
    materials.dockHull.specularColor.set(.18,.16,.15);
    materials.dockHull.backFaceCulling=false;
    dockHull(g,888,834);

    // Dry dock crane leaves the traffic aisle and ship berth unobstructed.
    for(const u of [879.5,902.0]){
      districtBarrier(g,'steel cargo gantry leg',u,820.3,.92,1.11,.10,12.2,'oxidized');
      box(g,'gantry foundation',u,.32,820.3,1.58,.43,1.69,'stone');
      beam(g,'gantry diagonal stabilizer',[u,5.1,820.3],[u+(u<891?4.2:-4.2),11.9,820.3],.39,.41,'oxidized');
      for(const v of [818.9,821.7])box(g,'gantry wide foot',u,.30,v,1.31,.43,1.31,'metal');
    }
    box(g,'dockside crane upper gantry truss',891,12.4,820.3,27,1.35,1.80,'oxidized');
    for(let k=0;k<12;k++){
      const x=879+k*2;
      for(const v of [819.31,821.29])
        beam(g,'riveted gantry truss lattice',[x,11.83+(k%2)*1.16,v],[x+2,12.99-(k%2)*1.16,v],.095,.145,'brass');
    }
    for(const x of [890.1,891.9])beam(g,'harbor crane access rail',[x,13.0,822],[x,13.0,852],.09,.09,'yellowPaint');
    box(g,'over-basin workboat hoist boom',891,12.36,836.2,1.25,.70,35,'oxidized');
    beam(g,'hoist boom tension stay',[891,14.8,820.2],[891,12.32,851.2],.13,.13,'metal');
    beam(g,'workboat hoist cable',[891,12.1,846.1],[891,6.1,846.1],.054,.059,'metal');
    box(g,'workboat hoist hook block',891,6.08,846.1,.65,.54,.36,'yellowPaint');

    const terminalU=898,terminalV=791;
    for(const off of [-4.15,4.15]){
      districtBarrier(g,'ferry shelter cast iron end pillar',terminalU+off,terminalV,.23,.27,.10,3.8,'oxidized');
      box(g,'ferry terminal wind screen',terminalU+off,1.82,terminalV+1.6,.082,2.43,2.61,'conservatoryGlass');
    }
    box(g,'ferry terminal standing seam canopy',terminalU,4.01,terminalV,9.75,.26,6.7,'oxidized');
    box(g,'ferry terminal ticket window backing',terminalU,1.45,terminalV-2.33,6.50,2.77,.28,'brick');
    box(g,'ferry ticket illuminated glazing',terminalU,1.85,terminalV-2.15,4.32,1.02,.07,'paneShop');
    box(g,'ferry ticket granite ledge',terminalU,1.24,terminalV-1.99,4.62,.12,.48,'stone');
    for(const k of [-1,1])bench(g,terminalU+k*2.45,terminalV+1.37,terminalU+k*2.45,terminalV,.10);
    sign(g,'GOTHAM FERRY · EAST QUAY',terminalU,4.36,terminalV+3.30,7.31,.59,'south','#d3e9df');
    sign(g,'PORT OF GOTHAM',883,3.20,816.93,5.72,.61,'north','#e7dec4','post');
    for(const [u,v] of [[876,862.2],[886,862.2],[897,862.2]]){
      districtBarrier(g,'port freight steel container',u,v,6.14,2.43,.10,2.59,u===886?'terracotta':'blueSteel');
      for(let j=-6;j<=6;j++)box(g,'corrugated cargo container rib',u+j*.42,1.40,v+1.23,.081,2.42,.052,'tin');
    }
  }

  const cutThroughs=[
    {name:'Kane Passage',a:[324,685],b:[388,685],w:3.25,walk:true},
    {name:'Wayne Service Lane',a:[529,537],b:[605,537],w:6.2,walk:false},
    {name:'Foundry Service Cut',a:[681,754],b:[681,813],w:6.1,walk:false}
  ];
  function buildCutThroughs(g){
    for(const {name,a,b,w,walk} of cutThroughs){
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
      const side=(t,k)=>[a[0]+dx*t-dz*k,a[1]+dz*t+dx*k];
      const [u,v]=side(length/2,0);
      box(g,'continuous '+name+' paving',u,.019,v,dx?length:w,.041,dx?w:length,walk?'cobbles':'grit');
      for(const s of [-1,1]){
        const p=side(2,s*(w/2-.09)),q=side(length-2,s*(w/2-.09));
        beam(g,'cut-through beveled curb',[p[0],.078,p[1]],[q[0],.078,q[1]],.17,.154,'stone');
      }
      for(let t=8;t<length-5;t+=16){
        const [x,z]=side(t,w/2+.52);
        if(buildings.some(l=>overlap(l,{u:x-.85,v:z-.85,w:1.7,d:1.7},.2)))continue;
        box(g,'alley brick loading wall',x,1.15,z,dx?3.8:.43,2.3,dx?.43:3.8,'brickRed');
        box(g,'alley rolling service shutter',x+dz*.27,1.09,z-dx*.27,dx?2.6:.089,2.06,dx?.089:2.6,'metal');
        box(g,'alley loading door hood',x+dz*.32,2.20,z-dx*.32,dx?3.0:.34,.16,dx?.34:3.0,'limestone');
        box(g,'alley lamp cage',x+dz*.37,2.41,z-dx*.37,.21,.31,.21,'windowWarm');
      }
      const [x,z]=side(3,-w/2-.67);
      sign(g,name.toUpperCase(),x,2.55,z,Math.min(3.70,w+.17),.38,dx?'west':'north','#d9c9a5','post');
      if(walk){
        for(const offset of [-.90,0,.90]){
          const [x,z]=side(3,offset);
          districtBarrier(g,'Kane Passage stone pedestrian bollard',x,z,.22,.22,.029,.85,'stone');
        }
      }
    }
  }
  const developments=[
    {g:group('Burnside Ridge road and terraces'),build:buildRidge,u:375,v:302,range:395},
    {g:group('Gotham Central ground level plaza'),build:buildCentralPlaza,u:754,v:460,range:438},
    {g:group('Gotham Port quays and ferry terminal'),build:buildPort,u:885,v:825,range:355},
    {g:group('Gotham service and pedestrian cut-throughs'),build:buildCutThroughs,u:526,v:670,range:393},
    {g:group('New Arkham high security rear courtyard'),build:arkhamCourtyard,u:1107,v:534,range:300},
    {g:group('Arkham main arrival gate and forecourt'),build:arkhamArrival,u:1006,v:534,range:320}
  ];
  for(const {g,build} of developments){const before=districtObstacles.length;build(g);finish(g);if(build===arkhamCourtyard||build===arkhamArrival){g.root.position.y=arkhamY;for(const o of districtObstacles.slice(before)){o.bottom+=arkhamY;o.top+=arkhamY;}}}
  buildOuterRail();

  const underground=false; // former cave removed; new mountain reserved for cave carving.
  function interiorPoint(u,v,b) {
    return u>b.u+.25&&u<b.u+b.w-.25&&v>b.v+.25&&v<b.v+b.d-.25;
  }
  function layout(u,v,y=0) {
    if(u>701&&u<762&&v>442&&v<478)return 'Gotham Central Station';
    if(harborDeckAt(u,v))return 'Gotham Port';
    if(ridgeLevel(u,v,y)>2.5)return 'Burnside Ridge';
    if(u < 89)return u< -18?'The Gates':'Storage Causeway';
    if(inside(u,v,manor))return caveLow(u,v,y)&&u>=437?(u>=551?'Batcave · Lake & Collection Wing':u>=474?'Batcave · Headquarters':'Batcave · Entrance Tunnel'):estateInside(u,v)?'Wayne Manor · Grand Hall':'Wayne Manor';
    if(Math.abs(u-508)<28&&v>=272&&v<309)return 'Wayne Manor Approach';
    if(inside(u,v,arkham))return 'Arkham Island';
    if(onBridge(u,v))return v<272?'Manor Bridge':'Arkham Bridge';
    if(v>748&&u>500)return 'Gotham Harbor';
    if(v<490&&u<501)return 'Burnside Heights';
    if(u<498)return 'Old Gotham';
    return 'Downtown Gotham';
  }
  function setActive(on){
    if(!on){
      for(const b of buildings){
        if(b.detail)unloadShell(b);
        if(b.proxy){release(b.proxy);b.proxy=null;}
      }
      for(const g of streetTiles.values())release(g);
      streetTiles.clear();
      clearVegetation();
    }
    root.setEnabled(on);
  }
  function nearEntrance(u,v,b,radius){
    const p=b.plan;
    const transverse=(u-p.door[0])*p.side[0]+(v-p.door[1])*p.side[1];
    const out=(u-p.door[0])*p.d[0]+(v-p.door[1])*p.d[1];
    return Math.abs(transverse)<doorWidth(b)/2-radius&&Math.abs(out)<.63;
  }
  function cityFloor(u,v,y=0){
    if(estateIsHere(u,v))return estateFloor(u,v,y);
    if(inside(u,v,arkham))return arkhamHeight(u,v);
    return ridgeLevel(u,v,y)??(harborDeckAt(u,v)?.10:garageHeight(u,v,y));
  }
  function raisedEdge(u,v,y){
    if(y<1.1)return false;
    if(u>265&&u<488&&v>274&&v<347){
      const ridge=ridgeLevel(u,v,y);
      if((ridge===null&&y>1.8)||(ridge!==null&&Math.abs(ridge-y)>1.65))return true;
    }
    return false;
  }
  function playerCanWalk(x,z,radius=.29,y=0,air=false){
    const [u,v]=toCity(x,z);
    if(estateIsHere(u,v))return estateFree(u,v,radius,false,y,air);
    if(!land(u,v,radius)||parkWalkBlocked(u,v,radius,y,air)||(!air&&raisedEdge(u,v,y)))return false;
    if(!air&&inside(u,v,arkham)&&(arkhamGrade(u,v)>.58||Math.abs(arkhamHeight(u,v)-y)>1.1||(u<1007&&Math.abs(v-arkhamLane(u))>7.50)))return false;
    if(districtObstacles.some(b=>y>=b.bottom-.15&&y<b.top&&overlap(b,{u,v,w:0,d:0},radius)))return false;
    for(const court of [...alleyCourts,...residentialCourts]){
      if(u<court.rect.u-radius||u>court.rect.u+court.w+radius||v<court.rect.v-radius||v>court.rect.v+court.d+radius)continue;
      if(court.blockers.some(b=>overlap({u,v,w:0,d:0},b,radius)))return false;
    }
    if(garageArea(u,v,radius)){
      const level=parkingStatus(u,v,y,.73);
      if(level===null||garageWall(u,v,radius,level))return false;
    }else if(y>1&&garageArea(u,v,1.6))return false;
    if(parked.some(spot=>overlap({u,v,w:0,d:0},parkingBounds(spot),radius)))return false;
    for(const b of buildings){
      if(u<b.u-radius||u>b.u+b.w+radius||v<b.v-radius||v>b.v+b.d+radius)continue;
      if(b.open&&nearEntrance(u,v,b,radius))continue;
      if(b.kind==='asylum'&&b.rearOpen&&Math.abs(u-b.u-b.w)<.79&&Math.abs(v-534)<1.84-radius)continue;
      const wellInside=u>b.u+.20+radius&&u<b.u+b.w-.20-radius&&v>b.v+.20+radius&&v<b.v+b.d-.20-radius;
      if(!wellInside)return false;
      if(b.room?.fixtures.some(item=>Math.abs(u-item.u)<item.w+radius&&Math.abs(v-item.v)<item.d+radius))return false;
    }
    return true;
  }
  function carCanDrive(x,z,yaw,hw,hd,y=0){
    const [u,v]=toCity(x,z), sc=Math.sin(yaw),cc=Math.cos(yaw);
    const garage=garageArea(u,v,3.2), estate=estateIsHere(u,v);
    for(const side of [-1,0,1])for(const end of [-1,0,1]){
      const a=u-side*cc*hw-end*sc*hd,b=v-side*sc*hw+end*cc*hd;
      if(!land(a,b)||parkContains(a,b)||raisedEdge(a,b,y)||harborDeckAt(a,b)?.drive===false)return false;
       if(inside(a,b,arkham)&&(arkhamGrade(a,b)>.42||Math.abs(arkhamHeight(a,b)-y)>1.55||
          (a<1007&&Math.abs(b-arkhamLane(a))>7.40)))return false;
      const rise=ridgeLevel(a,b,y);
      if(rise!==null&&Math.abs(rise-y)>1.4)return false;
      if(estateIsHere(a,b)&&!estateFree(a,b,0,true,y))return false;
      if(estate&&estateIsHere(a,b)&&Math.abs(estateFloor(a,b,y)-estateFloor(u,v,y))>1.2)return false;
      if(garage){
        const level=parkingStatus(a,b,y,.69);
        if(level===null||garageWall(a,b,.03,level))return false;
      }
    }
    const c=Math.abs(cc),s=Math.abs(sc),xReach=hw*c+hd*s,zReach=hw*s+hd*c;
    const hits=b=>{
      const dx=b.u+b.w/2-u,dz=b.v+b.d/2-v,w=b.w/2,d=b.d/2;
      return Math.abs(dx)<w+xReach&&Math.abs(dz)<d+zReach&&
        Math.abs(dx*cc+dz*sc)<hw+w*c+d*s&&Math.abs(-dx*sc+dz*cc)<hd+w*s+d*c;
    };
    if(garage&&garageObstacles.some(b=>y+.42<b.top&&y+.24>=b.bottom&&hits(b)))return false;
    if(districtObstacles.some(b=>y+1.05>=b.bottom&&y<b.top&&hits(b)))return false;
    return !buildings.some(hits)&&!parked.some(p=>hits(parkingBounds(p)))&&
      !alleyCourts.some(c=>hits(c.rect)&&c.blockers.some(hits))&&!residentialCourts.some(c=>hits(c.rect));
  }
  function nearby(x,z,y=0){const [u,v]=toCity(x,z);if(estateIsHere(u,v)){
    const from=y>15?upperLift:lowerLift,to=y>15?lowerLift:upperLift;
    if(Math.hypot(u-from.arrivalU,v-from.arrivalV)<2.0&&(y<15||estateDoorOpen&&estateInside(u,v))){return {title:y>15?'Take lift to Batcave':'Take lift to manor',kind:'lift',run(){const [x,z]=toWorld(to.arrivalU,to.arrivalV);if(to===upperLift&&!estateDoorOpen){estateOpenDoor();interiorGroup.root.setEnabled(true);}return {position:[x,z,to.y],elevator:true,message:y>15?'Batcave · Collection Wing':'Wayne Manor · Grand Hall'};}};}
    if(y<15&&Math.hypot(u-531,v-117)<3)return {title:'Rotate Batmobile turntable',kind:'station',run(){return {message:startTurntable()};}};
    if(y<15&&Math.hypot(u-535,v-123.4)<2.4)return {title:liftTarget>.1?'Lower vehicle lift':'Raise vehicle lift',kind:'station',run(){return {message:startServiceLift()};}};
    if(y>15&&!estateDoorOpen&&Math.abs(u-514)<4.0&&Math.abs(v-102.57)<3.9)return {title:'Open Wayne Manor doors',kind:'door',run(){estateOpenDoor();interiorGroup.root.setEnabled(true);return {message:'Wayne Manor · Grand Hall'};}};
    return null;
  }
    for(const b of buildings){
      if(b.kind==='asylum'&&!b.rearOpen&&Math.hypot(u-b.u-b.w,v-534)<2.8){
        return {title:'Open courtyard gate',kind:'door',run(){
          if(b.detail&&!b.detail.full)unloadShell(b);
          loadShell(b);
          b.rearOpen=true;b.detail.rearDoor.setEnabled(false);
          return {message:'Arkham · Secure Courtyard'};
        }};
      }
      if(Math.hypot(u-b.plan.door[0],v-b.plan.door[1])<3.2 && !b.open){
        return {title:'Open door',kind:'door',run(){
          if(b.detail&&!b.detail.full)unloadShell(b);
          loadShell(b);
          loadInterior(b);
          b.open=true;b.detail.door.setEnabled(false);return {message:b.name};
        }};
      }
    }
    return null;
  }
  function camera(x,z,dx,dz,radius,y=0){
    if(underground)return Math.min(5,radius);
    const [u,v]=toCity(x,z);
    if(caveLow(u,v,y)&&u>=437)return Math.max(.82,Math.min(radius,u<480?4.6:Math.max(2,Math.min(8.4,hqWidth(u)-Math.abs(v-caveV)-.4))));
    if(estateIsHere(u,v)&&estateInside(u,v))return Math.min(radius,6.2);
    if(garageArea(u,v)){
      const limits=[dx>0?(u-gl)/dx:dx<0?(gr-u)/-dx:Infinity,
        dz>0?(gs-v)/dz:dz<0?(v-gn)/-dz:Infinity];
      return Math.max(.82,Math.min(radius,y<e2-.30?3.7:7,...limits)-.23);
    }
    const b=buildings.find(k=>interiorPoint(u,v,k));
    if(b){
      const limits=[dx>0?(u-b.u)/dx:dx<0?(b.u+b.w-u)/-dx:Infinity,
        dz>0?(b.v+b.d-v)/dz:dz<0?(v-b.v)/-dz:Infinity];
      return Math.max(.82,Math.min(radius,...limits)-.27);
    }
    // Clip the camera against nearby street walls when orbiting in a narrow alley.
    let clearance=radius;
    for(const lot of buildings){
      if(u<lot.u-radius||u>lot.u+lot.w+radius||v<lot.v-radius||v>lot.v+lot.d+radius)continue;
      let enter=0,exit=clearance;
      for(const [p,d,min,max] of [[u,-dx,lot.u,lot.u+lot.w],[v,dz,lot.v,lot.v+lot.d]]){
        if(Math.abs(d)<.00001){
          if(p<min||p>max){exit=-1;break;}
        }else{
          const a=(min-p)/d,c=(max-p)/d;
          enter=Math.max(enter,Math.min(a,c));
          exit=Math.min(exit,Math.max(a,c));
        }
      }
      if(enter<=exit)clearance=Math.max(.82,enter-.32);
    }
    return clearance;
  }
  function loadShell(b,full=true){
    if(b.detail)return;
    b.detail=detailed(b,full);
    if(b.proxy){release(b.proxy);b.proxy=null;}
  }
  function unloadShell(b){
    unloadInterior(b);
    release(b.detail.upper);
    release(b.detail.shell);
    b.detail=null;
  }
  function step(dt,x,z,cutaway,driving=false,y=0){
    const [u,v]=toCity(x,z);
    elapsed+=dt;
    harborMotion.root.position.x=Math.sin(elapsed*.084)*24;
    harborMotion.root.position.z=Math.sin(elapsed*.14)*3.7;
    const inGarage=garageArea(u,v);
    interiorGroup.root.setEnabled(estateDoorOpen&&Math.hypot(u-514,v-85)<80);
    activeRegion=underground?'Batcave':inGarage?
      'Finger Avenue Garage · Level '+(1+Math.max(0,Math.round(y/deck))):parkContains(u,v)?'Robinson Park':layout(u,v,y);
    for(const {g,u:cu,v:cv,range} of [...developments,...railDevelopments])
      g.root.setEnabled(!underground&&Math.hypot(u-cu,v-cv)<range);
    parkingGarage.root.setEnabled(!underground&&Math.hypot(u-(gl+gr)/2,v-(gn+gs)/2)<325);
    animatePark(u,v);
    animateEstateFountain(u,v,elapsed);
    animateCaveFalls(u,v,elapsed);
    const hqVisible=y<15&&u>=425&&u<579&&Math.abs(v-caveV)<32;
    if(hq.root.isEnabled()!==hqVisible)hq.root.setEnabled(hqVisible);
    for(const light of hqLights){const [lx,lz]=toCity(light.position.x,light.position.z);const d=Math.hypot(u-lx,v-lz);const on=hqVisible&&d<42;if(light.isEnabled(false)!==on)light.setEnabled(on);light.intensity=on?.48*Math.max(.18,1-d/48):0;}
    animateEstateExpansion(u,v,y,elapsed,dt);
    if(!underground)for(const tile of streetTiles.values())for(const fish of tile.fish||[])
      if(Math.hypot(u-fish.cu,v-fish.cv)<65)poseFish(fish,elapsed);
    actorShadows.root.setEnabled(!underground&&u>20);
    if(underground)return activeRegion;
    positionActorShadow(playerShadow,x,y,z,!driving);
    const dog=typeof window!=='undefined'?window.game2Bruce:null;
    if(dog?.root)positionActorShadow(dogShadow,dog.root.position.x-origin,dog.root.position.y,dog.root.position.z,
      !driving&&dog.ready&&dog.root.isEnabled());
    else dogShadow.setEnabled(false);
    const current=driving?null:buildings.find(b=>interiorPoint(u,v,b));
    if(estateIsHere(u,v))return activeRegion; // estate is self-contained; never stream city street tiles at waterfall or beach
    if(!current&&!inside(u,v,arkham))updateVegetation(u,v,elapsed);
    updateCityMotion(dt,u,v,!!current);
    signalGroup.root.setEnabled(!current&&Math.hypot(u-747,v-594)<305);
    projection.position.x=toWorld(747,594)[0]+Math.sin(elapsed*.31)*9;
    projection.position.y=77+Math.sin(elapsed*.18)*4;
    projection.visibility=.76+Math.sin(elapsed*.47)*.2;
    const targets=buildings.map(b=>[b,Math.hypot(
      Math.max(0,b.u-u,u-b.u-b.w),Math.max(0,b.v-v,v-b.v-b.d))])
      .sort((a,b)=>a[1]-b[1]);
    let shellBudget=1,proxyBudget=10,interiorBudget=3;
    for(let rank=0;rank<targets.length;rank++){
      const [b,d]=targets[rank];
      const local=b===current;
      const distanceToDoor=Math.hypot(u-b.plan.door[0],v-b.plan.door[1]);
      const fullRange=current?36:driving?94:102;
      const mediumRange=current?83:driving?146:154;
      const fullSlots=b.detail?.full?15:12;
      const shellSlots=b.detail?35:32;
      const desired=local||b.open&&distanceToDoor<18||rank<fullSlots&&d<fullRange+(b.detail?.full?18:0);
      const exterior=local||rank<shellSlots&&d<mediumRange+(b.detail?19:0);
      if(b.detail&&!exterior)unloadShell(b);
      if(b.detail&&!local&&b.style&&!b.room&&b.detail.full!==desired&&shellBudget>0){
        unloadShell(b);loadShell(b,desired);shellBudget--;
      }else if(!b.detail&&exterior&&(local||shellBudget>0)){
        loadShell(b,desired);shellBudget--;
      }
      const proxyRadius=b.h>58?720:515;
      const showProxy=!b.detail&&d<proxyRadius;
      if(showProxy&&!b.proxy&&proxyBudget>0){
        b.proxy=farBuilding(b);proxyBudget--;
      }else if(b.proxy&&!showProxy){
        release(b.proxy);b.proxy=null;
      }
      if(!b.detail)continue;
      const interiorRange=b.room?19:14;
      if(local||(!current&&!driving&&distanceToDoor<interiorRange&&interiorBudget>0)){
        loadInterior(b);interiorBudget--;
      }else unloadInterior(b);
      b.detail.upper.root.setEnabled(!local||!cutaway);
      if(b.room)b.room.group.root.setEnabled(local||b.open);
      for(let k=0;k<b.detail.marquee.length;k++){
        b.detail.marquee[k].visibility=((Math.floor(elapsed*7)+k)%7)<5?1:.32;
      }
    }
    const a=Math.floor(u/115),c=Math.floor(v/115);
    const tiles=[];
    for(let x=a-1;x<=a+1;x++)for(let z=c-1;z<=c+1;z++){
      const dx=Math.max(0,x*115-u,u-(x+1)*115),dz=Math.max(0,z*115-v,v-(z+1)*115);
      const key=x+':'+z;
      tiles.push({x,z,key,distance:Math.hypot(dx,dz)-(streetTiles.has(key)?9:0)});
    }
    tiles.sort((a,b)=>a.distance-b.distance);
    const wanted=tiles.slice(0,current?2:6);
    const keep=new Set(wanted.map(tile=>tile.key));
    for(const [key,g] of streetTiles){
      if(!keep.has(key)){release(g);streetTiles.delete(key);}
    }
    if(u>-35){
      const next=wanted.find(tile=>!streetTiles.has(tile.key));
      if(next&&(shellBudget>0||streetTiles.size<2||Math.floor(elapsed*60)%3===0))
        streetTiles.set(next.key,buildStreet(next.key,next.x,next.z));
    }
    return activeRegion;
  }
  return {
    setActive, playerCanWalk, carCanDrive, floorHeight:(x,z,y=0)=>cityFloor(...toCity(x,z),y),
    inGarage:(x,z)=>garageArea(...toCity(x,z)),
    nearby, step, camera, isBridge:(x,z)=>onBridge(...toCity(x,z)),
    inWorld:(x,z)=>land(...toCity(x,z)),
    railLoopLength, railPose,
    get underground(){return underground;},
  };
}
