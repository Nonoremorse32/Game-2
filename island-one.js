/* Game 2's second map uses the same world units, player and camera as Test Island. */
function createIslandOne(B, scene) {
  const origin = -1300;
  const root = new B.TransformNode('Island 1', scene);
  root.position.x = origin;
  const walls = [], lockers = [], roofs = [], stations = [], movingDoors = [];
  let lockerProps,storageScenery=null,storageLights=[],storageVisible=true;
  const arrival = { x: -73, z: -10.4, yaw: Math.PI/2 };
  // The east sidewalk at the Gotham end of Manor Bridge, facing the estate.
  const cityArrival=new URLSearchParams(location.search).get('facade')==='1'
    ?{x:-504,z:-361.25,yaw:Math.PI}
    :{x:-604.9,z:-373.0,yaw:Math.PI};
  const avenue = -10.4;
  const dock = { west:-58.5, east:-51.5, rampEnd:-46.65, south:1.0, north:15.7,
    rampSouth:11.7, rampNorth:14.4, height:.78 };
  const bounds = { x: 78, z: 65 };
  const colors = {
    stone: '#39445a', lightStone: '#566681', bevel: '#747e91', dark: '#182135',
    roof: '#252e45', asphalt: '#303947', slate: '#444b60', black: '#151c29',
    gold: '#e7ac49', lamp: '#ffd681', water: '#22385b', sand: '#797081',
    cliff: '#464c64', grass: GAME_GRASS_COLOR, leaf: '#365954', brightLeaf: '#476860',
    trunk: '#493d4f', small: '#3c6a59', medium: '#365985', large: '#624f80',
    red: '#b2464c', glass: '#467687', tire: '#1e2230',
    mortar: '#222537', stoneFace: '#516074', damp: '#272d38', brass: '#9b673e',
    cream: '#89929d', tile: '#545765', paper: '#e5d9bc', timber: '#593d37',
    concrete: '#737675', galvanized: '#6e7b83', galvanizedDark: '#414e5b', copper: '#75634d',
    rubber: '#272827', upholstery: '#375b5a', hazard: '#e2a958', teal: '#6ba89e', foam: '#738c9d',
  };
  const materials = Object.fromEntries(Object.entries(colors).map(([name, hex]) => {
    const material = new B.StandardMaterial('Gates ' + name, scene);
    material.diffuseColor = B.Color3.FromHexString(hex);
    material.specularColor.set(.065, .065, .075);
    if (name === 'lamp' || name === 'gold') {
      material.emissiveColor = material.diffuseColor.scale(name === 'lamp' ? .82 : .30);
    }
    return [name, material];
  }));

  let noise = 12971;
  const rand = () => {
    noise = (1664525*noise + 1013904223) >>> 0;
    return noise / 4294967296;
  };
  const textured = new Map();
  const gritSize=256;
  function makeSurfaceMaps(name,base,style,meters) {
    const makeTexture=label=>new B.DynamicTexture(name+' '+label,{width:gritSize,height:gritSize},scene,true);
    const color=makeTexture('albedo'), normal=makeTexture('normal'), gloss=makeTexture('specular');
    normal.gammaSpace=false;
    gloss.gammaSpace=false;
    const formats=[color,normal,gloss].map(tex=>tex.getContext());
    const [albedo,relief,shine]=formats.map(c=>c.createImageData(gritSize,gritSize));
    const heights=new Float32Array(gritSize*gritSize);
    const wetness=new Float32Array(heights.length);
    const traits=new Float32Array(heights.length);
    const tau=Math.PI*2;
    const stone=style==='stone',paving=style==='paving';
    for(let y=0;y<gritSize;y++)for(let x=0;x<gritSize;x++){
      const u=x/gritSize,v=y/gritSize,k=y*gritSize+x;
      const speck=(rand()-.5),course=Math.floor(v*4),stoneU=(u*3+(course%2)*.5)%1;
      const micro=.48*Math.sin(tau*(u*11+v*7))+.19*Math.sin(tau*(u*37-v*31));
      const patch=.58*Math.sin(tau*(u+v))*Math.cos(tau*(2*u-v))+.28*Math.sin(tau*(u*4-v*3));
      const joint=stone?Math.min(stoneU,1-stoneU,(v*4)%1,1-(v*4)%1):
        paving?Math.min((u*4)%1,1-(u*4)%1,(v*4)%1,1-(v*4)%1):.5;
      const seam=Math.max(0,1-joint/(stone?.035:.027));
      heights[k]=-.6*seam+micro*.16+speck*.11+patch*.2;
      wetness[k]=style==='road'?Math.min(1,Math.max(0,(patch-.21)*2.6)):0;
      traits[k]=micro*.059+speck*(style==='road'?.21:.15)+patch*.12-seam*.42-
        wetness[k]*.19+(stone?.03*Math.sin(5*course+11*Math.floor(u*3+(course%2)*.5)):0);
    }
    const h=(x,y)=>heights[((y+gritSize)%gritSize)*gritSize+(x+gritSize)%gritSize];
    for(let y=0;y<gritSize;y++)for(let x=0;x<gritSize;x++){
      const k=y*gritSize+x,i=k*4;
      const dx=h(x-1,y)-h(x+1,y),dy=h(x,y-1)-h(x,y+1);
      const magnitude=Math.hypot(dx,dy,1);
      for(let q=0;q<3;q++){
        albedo.data[i+q]=base[q]*(1+traits[k]);
        shine.data[i+q]=(style==='road'?46:62)+wetness[k]*164+heights[k]*22;
      }
      relief.data[i]=(dx/magnitude*.5+.5)*255;
      relief.data[i+1]=(dy/magnitude*.5+.5)*255;
      relief.data[i+2]=(1/magnitude*.5+.5)*255;
      albedo.data[i+3]=relief.data[i+3]=shine.data[i+3]=255;
    }
    for(const [index,tex] of [color,normal,gloss].entries()){
      formats[index].putImageData([albedo,relief,shine][index],0,0);
      tex.update();
      tex.wrapU=B.Texture.WRAP_ADDRESSMODE;
      tex.wrapV=B.Texture.WRAP_ADDRESSMODE;
      tex.anisotropicFilteringLevel=4;
    }
    const material=materials[name];
    material.diffuseTexture=color;
    material.bumpTexture=normal;
    normal.level=stone?.30:paving?.24:.15;
    material.specularTexture=gloss;
    if(style==='earth')material.specularColor.set(.082,.092,.10);
    else material.specularColor.set(.23,.22,.21);
    material.specularPower=style==='road'?45:26;
    textured.set(name,meters);
  }
  for(const [name,base,style,meters] of [
    ['stone',[183,179,169],'stone',2.6],['stoneFace',[209,203,191],'stone',2.6],
    ['slate',[188,182,172],'paving',3.0],['asphalt',[189,185,186],'road',10.2],
    ['damp',[156,151,156],'road',7.0],['roof',[184,190,207],'metal',4.5],
    ['tile',[189,185,175],'paving',2.7],['concrete',[201,194,176],'earth',3.8],['grass',[201,201,201],'earth',8],
    ['sand',[191,179,167],'earth',6.5],['cliff',[186,176,170],'earth',4.1],
  ])makeSurfaceMaps(name,base,style,meters);

  function metricBoxUVs(object,x,y,z,material) {
    const meter=textured.get(material);
    if(!meter)return;
    const pos=object.getVerticesData(B.VertexBuffer.PositionKind);
    const normals=object.getVerticesData(B.VertexBuffer.NormalKind),uv=[];
    for(let i=0;i<pos.length;i+=3){
      const X=pos[i]+x,Y=pos[i+1]+y,Z=pos[i+2]+z;
      if(Math.abs(normals[i+1])>.5)uv.push(X/meter,Z/meter);
      else if(Math.abs(normals[i])>.5)uv.push(Z/meter,Y/meter);
      else uv.push(X/meter,Y/meter);
    }
    object.setVerticesData(B.VertexBuffer.UVKind,uv);
  }
  for(const [name,spread,power] of [['galvanized',.32,53],['galvanizedDark',.20,44],['copper',.31,49],['rubber',.038,18]]){
    materials[name].specularColor.set(spread,spread,spread);
    materials[name].specularPower=power;
  }
  materials.glass.specularColor.set(.36,.43,.44);
  materials.glass.specularPower=52;
  materials.water.specularColor.set(.28,.36,.46);
  materials.water.specularPower=32;

  let parent = root, batch = new Map();
  function finishBatch() {
    for (const meshes of batch.values()) {
      if (meshes.length === 1) continue;
      const merged = B.Mesh.MergeMeshes(meshes, true, true);
      merged.bakeTransformIntoVertices(parent.computeWorldMatrix(true).clone().invert());
      merged.parent = parent;
      merged.isPickable = false;
    }
    batch = new Map();
  }
  function mesh(name, object, x, y, z, material, dynamic = false) {
    object.name = name;
    object.parent = parent;
    object.position.set(x, y, z);
    object.material = materials[material];
    object.isPickable = false;
    if (!dynamic) {
      if (!batch.has(material)) batch.set(material, []);
      batch.get(material).push(object);
    }
    return object;
  }
  function box(name, x, y, z, width, height, depth, material, dynamic = false) {
    const object=B.MeshBuilder.CreateBox(name,{width,height,depth},scene);
    metricBoxUVs(object,x,y,z,material);
    return mesh(name,object,x,y,z,material,dynamic);
  }
  function shape(name, x, y, z, points, material, flat = false) {
    // Fan from an interior point. The art shapes below have a visible center.
    const positions = [0, 0, 0], indices = [], normals = [], uvs = [.5,.5];
    for (const [u, v] of points) {
      positions.push(u, flat ? 0 : v, flat ? v : 0);
      uvs.push(.5,.5);
    }
    for (let i = 1; i <= points.length; i++) {
      const next = i % points.length + 1;
      indices.push(0, i, next, 0, next, i);
    }
    B.VertexData.ComputeNormals(positions, indices, normals);
    for (let i = 0; i < normals.length; i += 3) normals[i + (flat ? 1 : 2)] = flat ? 1 : -1;
    const data = new B.VertexData();
    Object.assign(data, { positions, indices, normals, uvs });
    const object = new B.Mesh(name, scene);
    data.applyToMesh(object);
    return mesh(name, object, x, y, z, material);
  }
  function surface(name, vertices, indices, material, x=0, y=0, z=0, uvScale=1) {
    const positions=vertices.flat(), normals=[], uvs=[];
    for (const [u,h,v] of vertices) uvs.push((u+v*.21)*uvScale,(h+v*.29)*uvScale);
    B.VertexData.ComputeNormals(positions,indices,normals);
    const data = new B.VertexData();
    Object.assign(data,{positions,indices,normals,uvs});
    const object=new B.Mesh(name,scene);
    data.applyToMesh(object);
    return mesh(name,object,x,y,z,material);
  }
  function tube(name, points, radius, material, sides=7) {
    return mesh(name,B.MeshBuilder.CreateTube(name,{
      path:points.map(p=>new B.Vector3(...p)),radius,tessellation:sides,cap:B.Mesh.CAP_ALL,
    },scene),0,0,0,material);
  }
  function shell(name, profile, start, end, material, caps = true) {
    const vertices=[], triangles=[];
    for (const x of [start,end]) for (const [y,z] of profile) vertices.push([x,y,z]);
    const n=profile.length;
    for(let i=0;i<n-1;i++)triangles.push(i,n+i,i+1,i+1,n+i,n+i+1);
    if (caps) for(let i=1;i<n-1;i++)triangles.push(0,i,i+1,n,n+i+1,n+i);
    const object=surface(name,vertices,triangles,material,0,0,0,.21);
    return object;
  }
  function arch(name, x, y, z, radius, rise, band, depth, material) {
    const verts=[], inds=[];
    const n=22;
    for(let i=0;i<=n;i++){
      const angle=Math.PI*(1-i/n);
      for(const plane of [-1,1]) for(const outer of [0,1])
        verts.push([(radius+outer*band)*Math.cos(angle),(rise+outer*band)*Math.sin(angle),plane*depth/2]);
      if(i===0)continue;
      for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]]){
        const k=4*(i-1);
        inds.push(k+a,k+b,k+a+4,k+b,k+b+4,k+a+4);
      }
    }
    surface(name,verts,inds,material,x,y,z,.31);
  }
  // Rectangular cross section along a three-dimensional centerline.
  function beam(name,a,b,width,depth,material){
    const delta=new B.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const item=box(name,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,width,delta.length(),depth,material);
    const tangent=delta.normalize();
    const reference=Math.abs(tangent.y)>.925?new B.Vector3(1,0,0):B.Vector3.Up();
    const lateral=B.Vector3.Cross(reference,tangent).normalize();
    const normal=B.Vector3.Cross(lateral,tangent).normalize();
    item.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(lateral,tangent,normal);
    return item;
  }
  function solid(name, x, z, width, depth, height, material, door = null) {
    walls.push({ x, z, w: width / 2, d: depth / 2, door, height });
    return box(name, x, height / 2, z, width, height, depth, material, !!door);
  }
  function cylinder(name, x, y, z, diameter, height, material, top = diameter, dynamic = false) {
    return mesh(name, B.MeshBuilder.CreateCylinder(name, {
      height, diameterTop: top, diameterBottom: diameter, tessellation: 10,
    }, scene), x, y, z, material, dynamic);
  }
  function sphere(name, x, y, z, width, height, depth, material, dynamic = false) {
    const object = mesh(name, B.MeshBuilder.CreateSphere(name, { diameter: 1, segments: 8 }, scene),
      x, y, z, material, dynamic);
    object.scaling.set(width, height, depth);
    return object;
  }
  function namedSign(name,title,width,height,x,y,z,yaw=Math.PI,post=false){
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    const board=box(name+' metal backing',x-fx*.064,y,z-fz*.064,width+.084,height+.066,.103,'dark',true);
    board.rotation.y=yaw;
    if(post){
      cylinder(name+' signpost',x-fx*.123,y*.52,z-fz*.123,.123,y*1.04,'galvanizedDark',.102,true);
      cylinder(name+' post socket',x-fx*.123,.11,z-fz*.123,.25,.22,'concrete',.21,true);
    }else for(const k of [-1,1]){
      const side=k*width*.36;
      const bracket=box(name+' sign mounting bracket',x+Math.cos(yaw)*side-fx*.24,y,
        z-Math.sin(yaw)*side-fz*.24,.105,.099,.44,'galvanizedDark',true);
      bracket.rotation.y=yaw;
    }
    const face=citySignFace(B,scene,title,width,height,'#ffdb92',post?'wayfinding':'bronze');
    face.name=name;face.parent=parent;
    face.position.set(x,y,z);face.rotation.y=yaw;
  }
  function bat(x, y, z, size, material, flat = false) {
    const points = [[-1,.38],[-.75,.28],[-.43,.2],[-.23,.32],[-.155,.54],
      [-.075,.37],[.075,.37],[.155,.54],[.23,.32],[.43,.2],[.75,.28],[1,.38],
      [.81,-.02],[.62,-.19],[.36,-.12],[.19,-.28],[0,-.48],
      [-.19,-.28],[-.36,-.12],[-.62,-.19],[-.81,-.02]];
    return shape('bat crest', x, y, z, points.map(([u,v]) => [u*size,v*size]), material, flat);
  }

  B.Effect.ShadersStore.gatesWeatherVertexShader=`
    precision highp float;
    attribute vec3 position;
    uniform mat4 worldViewProjection;
    varying vec3 localPosition;
    void main(){ localPosition=position; gl_Position=worldViewProjection*vec4(position,1.0); }
  `;
  B.Effect.ShadersStore.gatesSkyVertexShader=`
    precision highp float;
    attribute vec3 position;
    uniform mat4 worldViewProjection;
    varying vec3 localPosition;
    void main(){
      localPosition=position;
      gl_Position=worldViewProjection*vec4(position,1.0);
      gl_Position.z=gl_Position.w*.999995;
    }
  `;
  B.Effect.ShadersStore.gatesSkyFragmentShader=`
    precision mediump float;
    varying vec3 localPosition;
    float hash(vec2 p){
      vec3 n=fract(vec3(p.xyx)*.1031);
      n+=dot(n,n.yzx+33.33);
      return fract((n.x+n.y)*n.z);
    }
    float cloud(vec2 p){
      vec2 floorP=floor(p), f=fract(p);
      f=f*f*(3.0-2.0*f);
      return mix(mix(hash(floorP),hash(floorP+vec2(1.,0.)),f.x),
        mix(hash(floorP+vec2(0.,1.)),hash(floorP+1.),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(localPosition);
      float altitude=max(d.y,0.0);
      vec3 color=mix(vec3(.27,.31,.44),vec3(.042,.079,.158),smoothstep(-.01,.68,d.y));
      float dusk=pow(max(0., dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(1.,0.,.26)))),6.0);
      color+=vec3(.23,.093,.037)*dusk*exp(-altitude*7.5);
      vec2 p=d.xz/(altitude+.25)*6.45;
      p.x+=.52*p.y;
      float density=.58*cloud(p)+.27*cloud(p*2.13+19.0)+.15*cloud(p*4.01+31.0);
      float mask=smoothstep(.41,.73,density)*smoothstep(.006,.23,d.y);
      vec3 layer=mix(vec3(.11,.16,.29),vec3(.47,.36,.42),dusk*exp(-altitude*1.8));
      color=mix(color,layer,mask*.88);
      float moon=max(0.,dot(d,normalize(vec3(.91,.34,-.22))));
      color+=vec3(.28,.34,.47)*pow(moon,430.)+vec3(.95,.87,.72)*smoothstep(.99955,.99988,moon);
      gl_FragColor=vec4(color,1.0);
    }
  `;
  B.Effect.ShadersStore.gatesWaterFragmentShader=`
    precision highp float;
    varying vec3 localPosition;
    uniform vec3 viewer;
    uniform float elapsed;
    void main(){
      vec2 p=localPosition.xz;
      vec3 V=normalize(viewer-localPosition);
      float drift=sin(dot(p,vec2(.064,.071))+elapsed*.20);
      float a=sin(dot(p,vec2(.79,.28))+elapsed*1.19+drift*1.3);
      float b=cos(dot(p,vec2(-.31,1.35))-elapsed*.91+a*.37+drift*.65);
      float c=sin(dot(p,vec2(2.21,-1.27))+elapsed*.71+b*.84);
      vec3 N=normalize(vec3(a*.095+c*.022,1.,b*.077+c*.035));
      float fresnel=pow(1.-max(0.,dot(V,N)),3.2);
      vec3 color=mix(vec3(.027,.083,.109),vec3(.24,.30,.41),fresnel);
      float range=length(viewer-localPosition);
      float detail=1.-smoothstep(55.,210.,range);
      vec3 reflected=reflect(-V,N);
      float warm=pow(max(0.,dot(normalize(reflected.xz+.0001),normalize(vec2(1.,.26)))),8.);
      color+=vec3(.18,.084,.045)*warm*fresnel;
      float glint=max(0.,dot(N,normalize(V+vec3(.85,.13,.34))));
      color+=vec3(.52,.34,.22)*pow(glint,41.)*(.38+detail*.62);
      color+=vec3(.015,.034,.047)*(a+b*.64+c*.26)*detail;

      // Waterfront lamp locations from the bridge, overlooks and harbor inlet.
      // Broken streaks use the same animated wave field as the surrounding water.
      vec2 city=vec2(-86.-p.x,657.4+p.y);
      float streak=smoothstep(-.36,.68,b+.55*c);
      vec2 east=city-vec2(897.,786.);
      vec2 north=city-vec2(928.,668.);
      vec2 dock=city-vec2(855.,859.);
      float quay=(exp(-abs(east.y+a*.70)*.74-abs(east.x)*.10)
        +exp(-abs(north.y+b*.66)*.76-abs(north.x)*.09)
        +exp(-abs(dock.x+c*.85)*.72-abs(dock.y)*.085))*detail;
      float bridge=exp(-abs(abs(city.x-508.)-9.)*.48)
        *smoothstep(216.,233.,city.y)*(1.-smoothstep(264.,279.,city.y));
      bridge*=smoothstep(.35,.90,cos((city.y-230.)*.48+a*.24))*detail;
      color+=vec3(.19,.37,.45)*streak*quay+vec3(.48,.29,.12)*streak*bridge;
      float haze=smoothstep(90.,610.,range);
      gl_FragColor=vec4(mix(color,vec3(.35,.40,.50),haze*.89),1.);
    }
  `;
  const skyMaterial=new B.ShaderMaterial('Gates twilight atmosphere',scene,
    {vertex:'gatesSky',fragment:'gatesSky'},{attributes:['position'],uniforms:['worldViewProjection']});
  const sky=B.MeshBuilder.CreateSphere('Gates twilight dome',{diameter:326,segments:20,sideOrientation:B.Mesh.BACKSIDE},scene);
  sky.material=skyMaterial;
  sky.infiniteDistance=true;
  sky.isPickable=false;
  sky.alwaysSelectAsActiveMesh=true;
  skyMaterial.disableDepthWrite=true;
  const harborMaterial=new B.ShaderMaterial('Gates animated harbor',scene,
    {vertex:'gatesWeather',fragment:'gatesWater'},{attributes:['position'],uniforms:['worldViewProjection','viewer','elapsed']});
  const harbor=B.MeshBuilder.CreateGround('harbor surface',{width:2440,height:2440},scene);
  harbor.parent=root;
  harbor.position.y=-2.61;
  harbor.material=harborMaterial;
  harbor.isPickable=false;
  let harborTime=0;
  const harborViewer=new B.Vector3();
  const gotham=createGotham(B,scene,origin);
  const gateMasonry=gotham.masonryFinishes;
  for(const [key,material,meters] of [
    ['gateBlocks',gateMasonry.stone,3.05],['gateBrick',gateMasonry.brick,1.48],['gateBrickCorners',gateMasonry.cornerBrick,1.26]
  ]){
    if(material){materials[key]=material;textured.set(key,meters);}
  }
  const storageBrick=materials.gateBrick?'gateBrick':'stone';
  function inGotham(x,z){return x < -78 || (x < -74 && gotham.isBridge(x,z));}
  function leavesForTestIsland(x,z){
    return (Math.abs(x)>=bounds.x||Math.abs(z)>=bounds.z)&&!inGotham(x,z);
  }
  function setActive(active){
    if(!active){
      for(const locker of lockers)locker.opening=null;
      lockerProps?.clearAll();
    }
    gotham.setActive(active);
    root.setEnabled(active);for(const lamp of storageLights)lamp.setEnabled(active&&storageVisible);
    sky.setEnabled(active);
  }

  // Cliffs, harbor and the four walk-off approaches.
  function coast(name, edgeX, edgeZ, y, drop, material) {
    const points=[[0,y,0]], tris=[], count=64;
    for (const level of [0,1]) for(let i=0;i<count;i++) {
      const angle=i*Math.PI*2/count;
      const swell=1+.045*Math.sin(5*angle)+.023*Math.cos(13*angle);
      const scale=swell*(level?1.023:1);
      const c=Math.cos(angle), t=Math.sin(angle);
      let x=Math.sign(c)*Math.abs(c)**.43*edgeX*scale;
      let z=Math.sign(t)*Math.abs(t)**.43*edgeZ*scale;
      // Where the quay meets the island, terminate fill behind the masonry face.
      if(z>64.6 && Math.abs(x)<63.4)z=64.6;
      if(x>77.3 && Math.abs(z)<54.5)x=77.3;
      points.push([x,y-level*drop,z]);
    }
    for(let i=0;i<count;i++){
      const a=i+1,b=(i+1)%count+1;
      tris.push(0,a,b,a,count+a,b,b,count+a,count+b);
    }
    surface(name,points,tris,material,0,0,0,.07);
  }
  coast('coastal meadow',78.5,66.1,-.042,.13,'grass');
  const storageShore=scene.getMaterialByName('Gotham coastal bedrock');
  const shorePoints=[],shoreFaces=[],shoreColors=[];
  const shoreRings=[[0,-.052],[.55,-.32],[1.32,-.63],[2.3,-1.46],[3.55,-1.76],[4.9,-2.6],[7.1,-3.5],[9,-4.6]];
  const samples=256;
  for(let i=0;i<=samples;i++){
    const a=(i%samples)*Math.PI*2/samples,c=Math.cos(a),sn=Math.sin(a);
    const swell=1+.045*Math.sin(5*a)+.023*Math.cos(13*a);
    let x=Math.sign(c)*Math.abs(c)**.43*78.5*swell,z=Math.sign(sn)*Math.abs(sn)**.43*66.1*swell;
    if(z>64.6&&Math.abs(x)<63.4)z=64.6;
    if(x>77.3&&Math.abs(z)<54.5)x=77.3;
    const approach=x<0?Math.max(0,Math.min(1,(Math.abs(z-avenue)-7.8)/9)):1;
    const reach=.72+.34*Math.sin(a*7+.6)+.21*Math.cos(a*21);
    for(let j=0;j<shoreRings.length;j++){
      const [r,y]=shoreRings[j],blend=j/(shoreRings.length-1);
      const relief=Math.sin(blend*Math.PI)*(.27*Math.cos(a*46+j*.73)+.17*Math.sin(a*81-j*.6));
      const extension=(.19+.81*approach)*Math.max(0,r*reach+relief);
      shorePoints.push([x+c*extension,y+relief*approach,z+sn*extension]);
      const tone=.89-.25*blend+.075*Math.sin(a*32+j*.6)-.057*(j%2);
      shoreColors.push(tone*.97,tone,tone*1.035,1);
      if(i&&j){const d=i*shoreRings.length+j,b=d-1,c=d-shoreRings.length,a=c-1;shoreFaces.push(a,b,c,b,d,c);}
    }
  }
  const storageCliff=surface('Layered coastal bedrock around Storage Island',shorePoints,shoreFaces,'cliff',0,0,0,.19);
  storageCliff.material=storageShore;
  storageCliff.setVerticesData(B.VertexBuffer.ColorKind,shoreColors);
  box('north shore inspection walk',0,.008,61.65,121,.032,2.45,'slate');
  for(let x=-57;x<=57;x+=6)box('seawall expansion joint',x,.029,61.65,.041,.008,2.32,'damp');
  box('facility pavement', 0, -.045, 0, 120, .09, 90, 'asphalt');
  box('west approach', -69, -.023, avenue, 22, .05, 15, 'asphalt');
  for(let i=0;i<34;i++){
    const z=-47+i*2.9;
    if(Math.abs(z-avenue)>8.1)continue;
    box('reflective center dash', -69+(i%5)*2.65,.014,avenue,1.4,.014,.09,'cream');
  }
  finishBatch();

  function tree(x, z, scale) {
    cylinder('gnarled trunk', x, .78*scale, z, .38*scale, 1.56*scale, 'trunk', .21*scale);
    sphere('canopy', x, 2.28*scale, z, 2.1*scale, 2.45*scale, 2.0*scale, 'leaf');
    sphere('canopy', x+.57*scale, 1.9*scale, z+.23*scale, 1.4*scale, 1.6*scale, 1.47*scale, 'brightLeaf');
    walls.push({ x, z, w: .22*scale, d: .22*scale, door: null });
  }
  for (let i = 0; i < 14; i++) {
    const x = -69 + i * 10.6;
    if (Math.abs(x) < 9) continue;
    tree(x, 53 + (i % 3)*2.8, 1+(i % 4)*.12);
    tree(-x, -52-(i % 3)*3.5, 1.1+(i % 3)*.17);
  }
  for (const x of [-67, 67]) {
    for (const z of x<0 ? [-43,24,34,43] : [-41,-31,-21,19,31,43]) tree(x+(z%3), z, 1.12);
  }
  // Distant angular towers silhouette the harbor behind the storage blocks.
  for (let i = 0; i < 24; i++) {
    const x = -138 + i*12, z = 108 + (i % 4)*6;
    const height = 9+(i*13 % 28), width = 5+i%5;
    box('harbor breakwater', x,-2.35,z,12,.84,13,'cliff');
    box('distant tower', x, height/2-2.2, z, width, height, 7, 'dark');
    box('tower shoulders',x,height*.72-2,z,width+1.3,1.25,7.4,'roof');
    const top=height-1.9;
    if(i%4===0)cylinder('radio mast',x,top+3.3,z,.32,7.5,'dark',.08);
    box('distant spire', x, height-1, z, width*.55, 4, 4, 'roof');
    for (let j = 2; j < height-3; j += 3.3) {
      box('tower window', x-1.05, j-2, z-3.52, .38, .8, .045, 'gold');
      if ((j+i)%4 > 1) box('tower window', x+1.05, j-2, z-3.52, .38, .8, .045, 'gold');
    }
  }
  finishBatch();

  const widths = [4, 5.5, 7.5], depths = [6, 8, 10];
  const rows = [
    { front: -15.4, face: 1, sizes: [4, 3, 3] },
    { front: -5.4, face: -1, sizes: [3, 4, 3] },
    { front: 15.4, face: -1, sizes: [3, 3, 4] },
  ];
  const wall = .22;
  const slabY = .016;
  for (const [rowIndex, { front, face, sizes }] of rows.entries()) {
    const lineup = sizes.flatMap((count, type) => Array(count).fill(type));
    const rowWidth = lineup.reduce((total, type) => total + widths[type] + wall, wall);
    let left = -rowWidth / 2 + wall;
    for (const [column, type] of lineup.entries()) {
      const width = widths[type], depth = depths[type], x = left + width/2;
      const z = front - face*depth/2;
      const id = String(rowIndex*10+column+1).padStart(2, '0');
      const paint = ['small','medium','large'][type];
      const label = ['S','M','L'][type] + '-' + id;
      const recess=.49, threshold=front-face*recess;
      const clear=width-.24;
      const locker = { label,x,z:front,threshold,face,open:false,lift:0,width,depth };
      lockers.push(locker);

      const partitionDepth = Math.max(depth, depths[lineup[column-1]] ?? 0);
      solid('locker partition', left-wall/2, front-face*partitionDepth/2, wall, partitionDepth, 4.65, 'stone');
      solid('locker back', x, front-face*(depth+wall/2), width+2*wall, wall, 4.65, storageBrick);
      if (column === lineup.length-1) solid('end pier', left+width+wall/2, z, wall, depth, 4.65, 'stone');
      box('locker slab', x, slabY, z, width, .025, depth, 'slate');
      box('deep structural lintel',x,4.35,front-face*.12,width+wall,.70,.92,'stoneFace');
      box('projecting lintel crown',x,4.72,front+face*.24,width+wall,.17,.67,'bevel');
      box('recessed concrete threshold',x,.043,front-face*.17,clear,.085,.96,'concrete');
      box('shutter rubber bottom bed',x,.087,threshold,clear,.045,.22,'rubber');
      namedSign('locker ' + label,label,2.35,.38,x,4.31,front+face*.352,face===1?Math.PI:0);
      box('locker light fixture',x,4.00,front-face*.15,1.17,.15,.33,'galvanizedDark');
      box('recessed locker light lens',x,3.913,front-face*.14,.88,.041,.17,'lamp');
      for(const side of [-1,1]){
        const jamb=x+side*(width/2+.035);
        solid('load bearing locker jamb',jamb,front-face*.10,.29,.98,4.16,'stoneFace');
        box('jamb concrete boot',jamb,.35,front+face*.39,.33,.70,.30,'concrete');
        const guide=x+side*(clear/2+.028);
        box('fixed shutter guide channel',guide,2.04,threshold,.115,4.07,.16,'galvanizedDark');
        box('rolled guide flange',guide-side*.036,2.04,threshold+face*.096,.036,4.07,.045,'galvanized');
        for(let k=0;k<4;k++){
          box('guide anchor plate',guide,.30+k*1.14,threshold+face*.081,.162,.132,.035,'galvanizedDark');
          box('guide anchor head',guide,.30+k*1.14,threshold+face*.105,.048,.045,.035,'galvanized');
        }
      }
      const pier=left-wall/2;
      if(column%2===0){
        tube('roof drain leader',[[pier,4.88,front+face*.39],[pier,4.52,front+face*.61],
          [pier,.36,front+face*.61],[pier,.16,front+face*.83]],.055,'copper');
        for(const y of [.78,2.1,3.43])box('downspout band',pier,y,front+face*.61,.16,.07,.17,'galvanizedDark');
        box('downspout drain stone',pier,.029,front+face*.99,.36,.057,.57,'concrete');
        for(let gr=0;gr<5;gr++)box('downspout drain slot',pier,.061,front+face*(.78+gr*.09),.26,.012,.029,'rubber');
      }
      if(column%3===0){
        const wx=pier-.02,wz=front+face*.68;
        solid('cast wheel guard base',wx,wz,.39,.35,.22,'concrete');
        const guard=cylinder('loading wheel guard',wx,.47,wz,.18,.85,'galvanizedDark');
        guard.rotation.x=face*-.11;
        cylinder('wheel guard yellow collar',wx,.64,wz-face*.022,.184,.14,'hazard');
      }
      for(let tire=0;tire<2;tire++){
        const streak=box('worn tire approach',x+(tire-.5)*1.19,.012,front+face*.90,.15,.006,1.18,'damp');
        streak.rotation.y=(rand()-.5)*.13;
      }
      const shutter = new B.TransformNode('shutter ' + label, scene);
      shutter.parent = root;
      shutter.position.set(x,0,threshold);
      locker.shutter = shutter;
      const rowBatch = batch;
      batch = new Map();
      parent = shutter;
      solid('roller shutter',0,0,clear,.16,4,paint,locker);
      // The shutter is drawn in local coordinates, but collision uses world layout.
      Object.assign(walls.at(-1),{x,z:threshold});
      for (let rib = 1; rib < 19; rib++) {
        box('shutter rib', 0, rib*.21, face*.086, clear-.03, .042, .035, 'dark');
      }
      bat(0, 2.18, face*.112, Math.min(1.25, width*.27), 'gold');
      box('rubber shutter seal',0,.034,0,clear,.068,.20,'dark');
      box('latch plate',.31,.63,face*.095,.18,.33,.035,'galvanized');
      tube('formed shutter pull',[[.16,.50,face*.106],[.16,.50,face*.198],
        [-.16,.50,face*.198],[-.16,.50,face*.106]],.030,'galvanized');
      box('lock cylinder escutcheon',.31,.64,face*.124,.088,.11,.032,'galvanized');
      finishBatch();
      parent = root;
      batch = rowBatch;
      left += width+wall;
    }
    // Full-depth outer masonry carries the vault, including the shallower bays.
    const endCenter=front-face*5;
    for(const side of [-1,1]){
      const endX=side*(rowWidth/2-.10);
      solid('continuous bearing end wall',endX,endCenter,.22,10.42,4.82,'stone');
      box('end wall dado',endX+side*.12,1.03,endCenter,.10,1.91,10.5,'stoneFace');
      box('vault bearing course',endX+side*.13,4.61,endCenter,.17,.32,10.77,'bevel');
      box('bronze end-wall course',endX+side*.24,3.86,endCenter,.074,.09,10.45,'brass');
      for(let rib=-2;rib<=2;rib++){
        const z=endCenter+rib*2.18;
        box('end-wall pilaster',endX+side*.21,2.15,z,.25,4.25,.35,'stoneFace');
        box('end-wall lamp glass',endX+side*.34,3.15,z,.065,.42,.16,'lamp');
      }
    }
    if(rowIndex!==1) {
      const rear=front-face*10.20;
      solid('continuous backing wall',0,rear,rowWidth,.29,4.83,'stone');
      box('rear wall coping',0,4.76,rear,rowWidth+.36,.25,.7,'bevel');
      for(let x=-rowWidth/2+1.4;x<rowWidth/2;x+=3.84){
        box('back pilaster',x,2.18,rear-face*.22,.29,4.35,.26,'stoneFace');
        box('backlit rear pane',x+.83,3.46,rear-face*.18,1.17,.40,.13,'gold');
        box('rear window frame center',x+.83,3.46,rear-face*.26,.075,.49,.06,'dark');
      }
    }
    // The center row faces the south aisle. Both of its ends remain open for turns.
    if (rowIndex === 1) {
      solid('middle row rear facade', 0, 5.12, rowWidth, .54, 4.87, 'stone');
      box('middle row rear cornice', 0, 4.85, 5.35, rowWidth+.32, .22, .64, 'bevel');
      for (let x = -rowWidth/2+2; x < rowWidth/2; x += 4.6) {
        box('rear rib', x, 2.35, 5.41, .25, 4.5, .23, 'lightStone');
        box('rear amber window', x+1.1, 3.87, 5.401, 1.55, .48, .11, 'lamp');
      }
    }
    finishBatch();
    const roof = new B.TransformNode('vaulted roof ' + (rowIndex+1), scene);
    roof.parent = root;
    parent = roof;
    const centerZ = endCenter;
    const depth = 10.62, half=depth/2;
    const profile=Array.from({length:23},(_,i)=>{
      const angle=Math.PI*i/22;
      return [4.62+1.84*Math.sin(angle),centerZ-half*Math.cos(angle)];
    });
    // The vault starts below the stone coping. Fascia bridges the recessed rear walls of the smaller units.
    shell('continuous barrel vault',profile,-rowWidth/2-.33,rowWidth/2+.33,'roof');
    for (const x of [-rowWidth/2-.36,rowWidth/2+.36]){
      tube('cast end cap bead',profile.map(([y,z])=>[x,y+.05,z]),.09,'bevel');
      for(const r of [.72,.89]){
        tube('pressed end-cap rib',profile.map(([y,z])=>[x,4.64+(y-4.64)*r,centerZ+(z-centerZ)*r]),.035,'stoneFace');
      }
    }
    for(const x of [-rowWidth*.35,-rowWidth*.06,rowWidth*.28]){
      box('vent curb',x,6.38,centerZ,1.9,.40,1.51,'stoneFace');
      box('raised roof ventilator',x,6.71,centerZ,1.62,.38,1.22,'galvanizedDark');
      const cap=box('pressed vent cap',x,6.96,centerZ,1.87,.20,1.45,'roof');
      cap.rotation.z=.045;
      for(const face of [-1,1])for(let slot=0;slot<4;slot++)
        box('roof ventilator grille',x,6.56+slot*.086,centerZ+face*.616,1.40,.035,.036,'galvanized');
    }
    for(let section=-rowWidth/2;section<=rowWidth/2+.05;section+=2.18){
      tube('standing vault seam',profile.map(([y,z])=>[section,y+.033,z]),.033,'dark',5);
    }
    for (const sign of [-1,1]){
      const z=centerZ+sign*5.1;
      box('continuous structural header',0,4.66,z,rowWidth+.52,.36,.48,'stoneFace');
      box('roof gutter',0,4.9,z,rowWidth+.77,.13,.22,'dark');
      box('roof brass drip edge',0,4.78,z+sign*.25,rowWidth+.62,.043,.08,'brass');
      for(let x=-rowWidth/2+1.3;x<rowWidth/2;x+=4.4){
        box('soffit cassette',x,4.61,z+sign*.23,.91,.077,.23,'dark');
        box('warm soffit lens',x,4.556,z+sign*.24,.65,.035,.145,'lamp');
      }
    }
    finishBatch();
    parent = root;
    roofs.push({ roof, contains:(x,z)=>Math.abs(x)<rowWidth/2+.5 && Math.abs(z-centerZ)<5.3 });
  }

  // Road markings and a full racetrack-shaped circulation route inside the fence.
  for (const z of [-10.4, 10.4]) {
    for (let x = -43; x <= 43; x += 4) {
      if (Math.abs(x) > 5) box('aisle dash', x, .012, z, 2.0, .015, .105, 'gold');
    }
    bat(0, .014, z, 2.75, 'gold', true);
  }
  for (const x of [-44, 44]) {
    for (let z = -19; z <= 19; z += 4) box('turn lane dash', x, .012, z, .105, .015, 1.95, 'gold');
  }
  for(let n=0;n<9;n++){
    box('entry crosswalk paint',-48,.018,avenue-4.8+n*1.2,1.86,.012,.51,'cream');
  }
  finishBatch();

  function fence(x, z, length, alongX) {
    solid('wall plinth', x, z, alongX ? length : .58, alongX ? .58 : length, .72, 'stone');
    walls.push({ x, z, w: (alongX ? length : .38)/2, d: (alongX ? .38 : length)/2, door: null,height:2.75 });
    for (const y of [1.12, 2.33]) {
      box('fence rail', x, y, z, alongX ? length : .12, .09, alongX ? .12 : length, 'dark');
    }
    for (let i = -length/2+.45; i < length/2; i += .65) {
      const px = alongX ? x+i : x, pz = alongX ? z : z+i;
      box('iron picket', px, 1.62, pz, .105, 1.74, .105, 'dark');
      cylinder('fence spear', px, 2.61, pz, .17, .25, 'dark', 0);
    }
  }
  const gateClearHalf=6.57;
  for (const z of [-44.5,44.5]) fence(0,z,119,true);
  for(const [start,end] of [[-44.5,avenue-gateClearHalf],[avenue+gateClearHalf,44.5]])
    fence(-59.5,(start+end)/2,end-start,false);
  fence(59.5,0,89,false);
  finishBatch();

  function lantern(x, z, height = 4.2) {
    cylinder('lantern post', x, height/2, z, .25, height, 'dark', .14);
    box('lamp housing', x, height-.14, z, .60, .79, .60, 'dark');
    for (const sign of [-1,1]) {
      box('amber glass', x, height-.14, z+sign*.311, .39, .56, .035, 'lamp');
      box('amber glass', x+sign*.311, height-.14, z, .035, .56, .39, 'lamp');
    }
    cylinder('lantern cap', x, height+.35, z, .92, .22, 'dark', .38);
  }

  // The front faces down the locker lanes, with both occupied buildings framing the drive.
  const frontage=new B.TransformNode('Gates forecourt',scene);
  frontage.parent=root;
  frontage.position.set(-59.5,0,avenue);
  frontage.rotation.y=Math.PI/2;
  parent=frontage;
  const point=(u,v)=>({x:-59.5+v,z:avenue-u});
  function facadeSolid(name,u,v,width,depth,height,material) {
    const p=point(u,v);
    walls.push({ x:p.x,z:p.z,w:depth/2,d:width/2,door:null });
    return box(name,u,height/2,v,width,height,depth,material);
  }
  function pilaster(x,z,height,width=1) {
    box('carved pier shaft',x,height/2,z,width,height,.63,'stoneFace');
    for (const offset of [-.31,0,.31])box('pilaster flute',x+offset*width,height*.47,z-.34,.075,height*.75,.105,'bevel');
    box('pier foot',x,.22,z,width*1.25,.44,.80,'dark');
    box('pier capital',x,height-.13,z,width*1.24,.29,.78,'bevel');
  }
  function gargoyle(x,z) {
    sphere('gargoyle haunch',x,8.13,z+.15,.86,1.02,1.30,'dark');
    sphere('gargoyle chest',x,8.40,z-.26,.65,1.09,.69,'stoneFace');
    sphere('gargoyle skull',x,8.92,z-.58,.62,.60,.65,'stone');
    sphere('gargoyle muzzle',x,8.75,z-.92,.42,.24,.47,'dark');
    for(const k of [-1,1]) {
      const ear=cylinder('pointed ear',x+k*.24,9.27,z-.58,.27,.62,'dark',.035);
      ear.rotation.z=k*-.22;
      sphere('amber gargoyle eye',x+k*.16,8.96,z-.862,.091,.068,.11,'lamp');
      const claw=sphere('stone talon',x+k*.31,7.81,z-.53,.36,.25,.57,'bevel');
      claw.rotation.y=k*.18;
      const fan=[[0,0,0],[.24,1.08,.1],[1.75,1.65,.65],[1.48,.98,.54],[1.39,.52,.45],
        [1.02,.79,.38],[.76,.42,.21],[.59,.57,.16],[.27,.09,.1]].map(([u,y,v])=>[x+k*(u+.29),8.45+y,z+v]);
      const center=[x+k*.76,9.06,z+.25];
      const vertices=[center,...fan], indices=[];
      for(let j=1;j<=fan.length;j++){
        const next=j%fan.length+1;
        indices.push(0,j,next,0,next,j);
      }
      surface('ribbed wing membrane',vertices,indices,'dark');
      for(const j of [1,2,4,6,8])tube('raised wing rib',[fan[0],center,fan[j]],.038,'stoneFace',5);
    }
  }

  for(const side of [-1,1]){
    const x=side*7.55;
    facadeSolid('gate pylon',x,0,2.35,3.1,7.62,'stone');
    pilaster(x,-1.54,7.26,1.27);
    box('pylon shoulder',x,7.56,0,2.75,.44,3.33,'bevel');
    box('pylon crown',x,7.79,0,2.42,.18,3.05,'dark');
    for(const k of [-1,1]) {
      box('inlaid pylon lamp',x+k*.76,5.95,-1.66,.16,1.62,.16,'lamp');
      box('brass lamp base',x+k*.76,5.06,-1.67,.3,.16,.21,'brass');
    }
    gargoyle(x,-.15);
    lantern(side*6.53,-5.1,3.25);
  }
  arch('load-bearing gate vault',0,5.78,0,6.35,2.19,.69,1.84,'stoneFace');
  arch('bronze archivolt',0,5.8,-1.04,6.37,2.19,.14,.19,'gold');
  arch('outer gate molding',0,5.79,-.99,6.83,2.67,.17,.28,'bevel');
  box('suspended gate frieze',0,7.59,-1.13,9.3,1.04,.46,'dark');
  namedSign('storage entrance','THE GATES',8.45,.84,0,7.6,-1.369,0);
  const crest=cylinder('gate crest medallion',0,8.8,-.89,2.42,.23,'dark');
  crest.rotation.x=Math.PI/2;
  const rim=cylinder('gate crest rim',0,8.8,-.75,2.62,.13,'brass');
  rim.rotation.x=Math.PI/2;
  bat(0,8.81,-1.037,1.03,'gold');
  // Open wrought-iron leaves folded into pockets along the sides of the driveway.
  for(const side of [-1,1]){
    const x=side*6.11;
    for(const y of [1.1,2.8,3.85])box('open gate leaf rail',x,y,1.64,.11,.105,2.56,'dark');
    for(let j=0;j<9;j++){
      const z=.48+j*.29, h=3.29+.3*Math.sin(j*Math.PI/8);
      box('open gate leaf picket',x,.53+h/2,z,.093,h,.095,'dark');
      cylinder('forged finial',x,.62+h,z,.16,.22,'brass',0);
    }
  }
  box('entry stone sill',0,-.011,-.1,12,.045,2.6,'damp');
  bat(0,.022,-5.9,2.05,'gold',true);
  for(const u of [-5.28,5.28]) {
    box('inlaid lane boundary',u,.018,-5.6,.09,.018,13,'cream');
    for(const v of [-9.9,-4.1,4.2]) {
      cylinder('traffic bollard',u,.46,v,.30,.92,'dark');
      cylinder('bollard brass band',u,.72,v,.307,.14,'gold');
    }
  }

  function station({ title,centerZ,workshop }) {
    // Keep the buildings clear of the gate lane. Their fronts face the yard to the east.
    const building=new B.TransformNode(title+' building',scene);
    building.parent=root;
    building.position.set(-47.2,0,centerZ);
    building.rotation.y=-Math.PI/2;
    const u=0, point=(u,v)=>({x:building.position.x-v,z:centerZ+u});
    function facadeSolid(name,u,v,width,depth,height,material){
      const p=point(u,v);
      walls.push({x:p.x,z:p.z,w:depth/2,d:width/2,door:null});
      return box(name,u,height/2,v,width,height,depth,material);
    }
    parent=building;
    const w=13.7,d=11.3,front=-1.5,back=front+d,center=front+d/2;
    const height=5.05, opening=workshop?5.5:2.12;
    const left=u-w/2,right=u+w/2;
    const shellStone=workshop?storageBrick:materials.gateBlocks?'gateBlocks':'stone';
    facadeSolid(title+' west return',left,center,.45,d,height,shellStone);
    facadeSolid(title+' east return',right,center,.45,d,height,shellStone);
    facadeSolid(title+' back wall',u,back,w,.47,height,shellStone);
    // The elevation visible from arrival has windows and masonry, with the doors on the opposite side.
    box('outer foundation course',u,.52,back+.255,w+.10,1.04,.14,'stoneFace');
    box('rear eave cornice',u,4.71,back+.31,w+.36,.28,.32,'bevel');
    box('rear bronze reveal',u,4.45,back+.305,w+.12,.07,.155,'brass');
    for(const x of [-4.44,0,4.44]){
      box('rear recessed frame',x,2.59,back+.28,2.12,2.0,.20,'dark');
      box('rear amber window',x,2.58,back+.398,1.75,1.60,.082,workshop?'teal':'gold');
      box('back projecting sill',x,1.62,back+.42,2.32,.15,.42,'stoneFace');
      for(const dx of [-.56,0,.56])box('rear bronze glazing mullion',x+dx,2.60,back+.455,.061,1.63,.065,'dark');
      box('rear transom',x,2.92,back+.465,1.73,.052,.08,'dark');
    }
    for(const x of [-6.3,-2.23,2.23,6.3]){
      box('rear masonry pier',x,2.40,back+.31,.44,4.75,.24,workshop&&materials.gateBrickCorners?'gateBrickCorners':'stoneFace');
      box('rear pier cap',x,4.48,back+.43,.58,.17,.30,'bevel');
    }
    const frontWidth=(w-opening)/2;
    for(const side of [-1,1]){
      const x=u+side*(w+opening)/4;
      facadeSolid('front masonry',x,front,frontWidth,.52,height,shellStone);
      const bayX=u+side*(workshop?4.68:4.12);
      box('recessed window frame',bayX,2.82,front-.298,2.25,2.38,.23,'dark');
      box('lit stained window',bayX,2.78,front-.425,1.91,2.10,.075,workshop?'teal':'lamp');
      arch('carved window brow',bayX,3.78,front-.433,.96,.65,.19,.15,'bevel');
      for(const dx of [-.56,0,.56])box('bronze mullion',bayX+dx,2.77,front-.482,.076,2.14,.085,'dark');
      box('window sill',bayX,1.66,front-.42,2.50,.16,.52,'bevel');
      pilaster(u+side*(w/2-.35),front-.24,4.9,.68);
      pilaster(u+side*(opening/2+.23),front-.23,4.75,.44);
    }
    box('entry head',u,4.70,front,opening,.70,.54,'stone');
    arch('portal rim',u,3.63,front-.37,opening/2,.53,.15,.35,'brass');
    box('full-width facade cornice',u,5.07,front-.18,w+.45,.27,.83,'bevel');
    box('bronze fascia',u,4.78,front-.481,w-.22,.10,.12,'brass');
    namedSign(title+' name',title,workshop?7.4:6.2,.63,u,4.48,front-.61,0);
    box('interior poured floor',u,.002,center,w-.24,.026,d-.20,workshop?'slate':'tile');
    for(let k=0;k<(workshop?2:5);k++){
      const offset=(k-(workshop?.5:2))*(workshop?2.15:2.2);
      box('floor inlay',u+offset,.021,center,.058,.016,d-.6,workshop?'hazard':'cream');
    }
    for(const edge of [-1,1]){
      box('interior wall lining',u+edge*(w/2-.27),.82,center,.09,1.6,d-.45,workshop?'damp':'timber');
      box('interior edge trim',u+edge*(w/2-.20),1.65,center,.075,.075,d-.57,'brass');
    }
    box('back wall wainscot',u,.84,back-.27,w-.52,1.62,.09,workshop?'damp':'timber');
    box('back wall cap rail',u,1.67,back-.34,w-.49,.11,.095,'brass');
    const info=point(u,center);
    const stationDoor={ title, opening, open:workshop, lift:workshop?1:0, x:point(u,front).x,z:info.z,
      access:point(u,front-1.3), workshop };
    movingDoors.push(stationDoor);
    const obstruction={ x:stationDoor.x,z:stationDoor.z,w:.15,d:opening/2,door:stationDoor };
    walls.push(obstruction);

    const porchW=workshop?10.36:4.67, porchDepth=workshop?4.8:2.57, outer=front-porchDepth;
    const canopyY=workshop?4.31:3.91;
    const canopy=box(workshop?'cantilevered workshop canopy':'covered office porch',0,canopyY,
      (front+outer)/2,porchW,.24,porchDepth,'roof');
    canopy.rotation.x=-.043;
    box('canopy front gutter',0,canopyY-.05,outer,porchW+.14,.18,.22,'galvanizedDark');
    box('canopy front fascia',0,canopyY-.07,outer+.15,porchW,.25,.11,workshop?'galvanizedDark':'stoneFace');
    if(workshop)namedSign('maintenance canopy sign','MAINTENANCE',4.88,.30,0,canopyY-.054,outer-.136,0);
    for(const side of [-1,1]){
      const x=side*(porchW/2-.17);
      if(!workshop)facadeSolid('masonry porch pier',x,outer,.29,.38,canopyY-.09,'stoneFace');
      else beam('canopy triangular bracket',[x,3.45,front-.2],[x,canopyY-.17,outer+.30],.092,.145,'galvanizedDark');
      beam('canopy joist',[x,canopyY-.20,front],[x,canopyY-.20,outer],.14,.21,'galvanizedDark');
    }
    for(let joist=-3;joist<=3;joist++){
      const x=porchW*joist/8;
      beam('exposed canopy rafter',[x,canopyY-.17,front],[x,canopyY-.17,outer],.078,.135,'galvanized');
    }
    box('shielded porch lighting',0,canopyY-.23,outer+.45,porchW*.46,.054,.16,'lamp');

    const structuralBatch=batch;
    batch=new Map();
    const shade=new B.TransformNode(title+' cutaway roof',scene);
    shade.parent=building;
    parent=shade;
    box('attached roof plate',u,5.15,center,w+.61,.32,d+.58,'roof');
    box('stepped parapet rim',u,5.48,front,w+.72,.56,.51,'stoneFace');
    if(workshop){
      for(let tooth=0;tooth<3;tooth++){
        const start=front-.13+tooth*3.86,end=start+3.86;
        shell('standing seam sawtooth roof',[[5.33,start],[7.04,end-.22],[6.84,end-.21],[5.17,start]],
          -w/2-.28,w/2+.28,'roof',true);
        box('sawtooth glazing rail',0,5.48,end-.21,w+.32,.18,.25,'galvanizedDark');
        box('northlight glazing',0,6.28,end-.20,w+.24,1.5,.12,'teal');
        for(let k=-6;k<=6;k++){
          box('northlight steel mullion',k*1.06,6.28,end-.28,.077,1.54,.08,'galvanized');
          if(k%2===0)beam('standing seam rib',[k*1.06,5.38,start],[k*1.06,7.09,end-.24],.048,.071,'galvanizedDark');
        }
      }
    }else{
      let base=5.24;
      for(const [height,width,depth] of [[1.07,5.9,5.1],[1.45,4.84,4.25],[1.51,4.12,3.72],[1.30,3.42,3.10],[1.0,2.67,2.55]]){
        box('reception tower setback',0,base+height/2,center+.44,width,height,depth,'stoneFace');
        base+=height;
        box('tower stepped coping',0,base-.05,center+.44,width+.21,.19,depth+.18,'bevel');
      }
      for(const edge of [-1,1]){
        box('tower fluted corner pier',edge*1.58,8.50,center+.44, .29,5.55,3.05,'stone');
        for(const facing of [-1,1]){
          box('tower pilaster rib',edge*1.42,8.61,center+.44+facing*1.56,.22,5.1,.20,'galvanizedDark');
          for(let light=0;light<3;light++)
            box('tall bronze framed tower glazing',edge*.63+light*.22-.22,8.59,center+.44+facing*1.57,
              .13,2.72,.17,'gold');
        }
      }
      box('office tower vent crown',0,12.11,center+.44,1.98,.94,1.57,'dark');
      box('office tower copper cap',0,12.68,center+.44,2.22,.24,1.83,'copper');
    }
    for(const v of [center-2.0,center+2.0]) {
      box('ceiling beam',u,4.96,v,w-.4,.24,.39,'dark');
      box('suspended ceiling fixture',u,4.808,v,w*.66,.07,.14,'lamp');
    }
    finishBatch();
    roofs.push({roof:shade,contains:(x,z)=>Math.abs(z-info.z)<w/2 && Math.abs(x-info.x)<d/2+.6});
    const door=new B.TransformNode(title+' working door',scene);
    door.parent=building;
    parent=door;
    const hinge=u-opening/2;
    door.position.set(workshop?u:hinge,0,front+.018);
    if(workshop){
      box('maintenance roller door',0,2,0,opening,4,.16,'medium');
      for(let j=1;j<19;j++)box('garage slat',0,j*.21,-.097,opening-.04,.049,.041,'dark');
      box('garage handle',0,.33,-.13,1.46,.08,.11,'brass');
    }else{
      box('office glazed door',opening/2,1.62,0,opening-.035,3.24,.115,'dark');
      box('office door etched glass',opening/2,2.15,-.068,1.67,1.63,.055,'teal');
      box('office door kick plate',opening/2,.32,-.075,1.80,.33,.027,'brass');
      box('office pull handle',opening-.26,1.35,-.128,.09,.54,.13,'gold');
    }
    finishBatch();
    parent=building;
    batch=structuralBatch;
    stationDoor.node=door;

    function furnishing(name,x,v,width,depth,height,material) {
      return facadeSolid(name,u+x,v,width,depth,height,material);
    }
    let use;
    if(workshop){
      for(const side of [-1,1]){
        box('service lift runway',u+side*1.08,.07,center+1.4,.71,.14,5.05,'dark');
        box('lift striped edge',u+side*1.49,.081,center+1.4,.105,.055,5.05,'hazard');
        furnishing('hydraulic column',side*2.82,center+.95,.35,.50,3.64,'red');
      }
      furnishing('steel workbench',4.75,back-1.23,3.1,1.10,1.07,'dark');
      box('maple worktop',u+4.75,1.10,back-1.23,3.16,.15,1.13,'timber');
      box('pegboard for tools',u+4.75,1.85,back-.55,3.1,1.25,.08,'timber');
      for(let j=0;j<11;j++){
        const object=box('hanging shop tool',u+3.38+j*.26,1.85+(j%3)*.13,back-.62,.057,.30+(j%4)*.085,.065,j%3?'cream':'hazard');
        object.rotation.z=(j%5-2)*.24;
      }
      for(let j=0;j<5;j++)cylinder('stacked spare tire',u-5.36,.13+j*.25,back-1.25,.82,.245,'tire');
      furnishing('parts cabinet',-4.68,back-.77,2.88,.49,2.3,'medium');
      for(let j=0;j<4;j++)box('cabinet brass pulls',u-4.68,.48+j*.42,back-1.04,1.88,.05,.09,'brass');
      namedSign('service status plate','LIFT 01',2.35,.35,u,3.93,back-.281,0);
      for(const side of [-1,1]){
        const x=u+side*2.82;
        box('lift safety inset',x,1.14,center+.68,.24,1.25,.045,'hazard');
        for(let stripe=0;stripe<6;stripe++){
          const mark=box('lift caution stripe',x,.69+stripe*.17,center+.647,.23,.051,.061,'dark');
          mark.rotation.z=-.34;
        }
        cylinder('lift hydraulic cap',x,3.71,center+.95,.42,.18,'dark');
      }
      const reel=cylinder('hose spool',u-4.35,2.82,back-.47,.88,.25,'dark');
      reel.rotation.x=Math.PI/2;
      for(let n=0;n<3;n++){
        const ring=B.MeshBuilder.CreateTorus('hose coil',{diameter:.48+n*.14,thickness:.052,tessellation:18},scene);
        ring.rotation.x=Math.PI/2;
        mesh('hose coil',ring,u-4.35,2.82,back-.623,'teal');
      }
      use=point(u+4.75,back-2.6);
    }else{
      furnishing('walnut reception counter',.65,back-2.18,7.7,1.08,1.23,'timber');
      box('rounded brass counter runner',u+.65,1.263,back-2.18,7.75,.13,1.2,'brass');
      for(let j=0;j<18;j++)box('fluted reception front',u-3+j*.41,.60,back-2.75,.077,1.08,.12,'stoneFace');
      box('directory display',u+.50,1.66,back-2.19,1.04,.61,.14,'dark');
      box('directory terminal screen',u+.50,1.66,back-2.27,.89,.46,.034,'teal');
      box('check-in ledger',u+2.5,1.35,back-2.19,.72,.09,.50,'paper');
      box('office brass relief backplate',u+.65,3.35,back-.33,4.42,2.11,.19,'brass');
      box('office relief inset',u+.65,3.35,back-.452,4.23,1.94,.13,'dark');
      bat(u+.65,3.52,back-.527,1.23,'gold');
      namedSign('office desk plaque','WAYNE STORAGE',3.15,.38,u+.65,2.76,back-.529,0);
      for(const side of [-1,1]){
        const x=u+side*4.37;
        arch('reception wall panel',x,3.20,back-.37,.58,.39,.08,.11,'brass');
        box('office wall sconce',x,2.81,back-.42,.54,.69,.16,'dark');
        box('sconce amber lens',x,2.83,back-.515,.31,.49,.07,'lamp');
      }
      furnishing('lobby sofa',-5.4,center+.48,1.46,3.5,.72,'upholstery');
      box('leather tufted back',u-5.93,1.08,center+.45,.32,.95,3.42,'upholstery');
      for(const dz of [-.9,0,.9])box('upholstered cushion',u-5.18,.77,center+.45+dz,.93,.19,.76,'upholstery');
      furnishing('visitor table',-3.53,center+.97,.95,1.48,.47,'timber');
      box('marble office area rug',u-3.8,.028,center+.29,4.4,.018,4.1,'damp');
      for(const [dx,v] of [[5.5,back-1.15],[-5.4,front+1.48]]) {
        cylinder('ribbed brass planter',u+dx,.42,v,.65,.84,'brass',.80);
        for(let j=0;j<6;j++){
          const angle=j*Math.PI/3;
          const blade=sphere('fanned houseplant leaf',u+dx+Math.sin(angle)*.24,1.16+(j%3)*.14,v+Math.cos(angle)*.22,.22,1.0,.17,'brightLeaf');
          blade.rotation.z=Math.sin(angle)*.58;
          blade.rotation.x=Math.cos(angle)*.58;
        }
      }
      use=point(u+.65,back-3.38);
    }
    stations.push({title,workshop,use,door:stationDoor,center:info,lift:point(u,center+1.4),
      contains:(x,z)=>Math.abs(z-info.z)<w/2-.4&&x<point(u,front).x-.3&&x>point(u,back).x+.4});
    finishBatch();
  }

  finishBatch();
  station({ title:'OFFICE',centerZ:-30,workshop:false });
  station({ title:'MAINTENANCE',centerZ:27,workshop:true });
  parent=root;

  // Keep the turning aisles empty. Use the deeper perimeter for parking and loading.
  function parking(x,z,count) {
    box('parking asphalt inset',x,.009,z,3.2*count+.8,.020,5.85,'damp');
    for(let slot=0;slot<=count;slot++){
      const px=x+(slot-count/2)*3.2;
      box('parking stripe',px,.028,z,.085,.016,5.62,'cream');
      if(slot<count)box('rubber parking stop',px+1.6,.082,z-2.25,1.65,.13,.26,'dark');
    }
  }
  parking(-10,-37.8,7);
  parking(20,-37.8,5);
  parking(-12,37.7,7);
  parking(18,37.7,6);
  box('garage apron',-40.7,.012,27,10.16,.020,9.6,'slate');
  for(const z of [23.7,30.3])box('apron boundary stripe',-40.6,.029,z,10.4,.015,.085,'gold');
  box('accessible approach',-40.5,.021,-30,10.3,.021,3.9,'slate');
  for(let i=0;i<7;i++)box('walkway control joint',-45.35+i*1.51,.039,-30,.04,.012,3.88,'damp');
  const dockX=(dock.west+dock.east)/2,dockZ=(dock.south+dock.north)/2;
  const dockWidth=dock.east-dock.west,dockLength=dock.north-dock.south;
  box('cast concrete dock',dockX,dock.height/2,dockZ,dockWidth,dock.height,dockLength,'concrete');
  box('loading apron paving',-49.35,.009,7.1,4.14,.022,11.92,'concrete');
  walls.push({x:(dock.west+dock.rampEnd)/2,z:dockZ,w:(dock.rampEnd-dock.west)/2,d:dockLength/2,door:null,driveOnly:true});
  function dockRail(x,z,width,depth,height,material){
    walls.push({x,z,w:width/2,d:depth/2,door:null});
    return box('dock pedestrian guard',x,dock.height+height/2,z,width,height,depth,material);
  }
  dockRail(dock.west+.11,dockZ,.24,dockLength,.64,'stoneFace');
  dockRail(dockX,dock.south+.11,dockWidth,.22,.54,'stoneFace');
  dockRail(dockX,dock.north-.11,dockWidth,.22,.54,'stoneFace');
  for(const [a,b] of [[dock.south,dock.rampSouth],[dock.rampNorth,dock.north]]){
    walls.push({x:dock.east-.06,z:(a+b)/2,w:.09,d:(b-a)/2,door:null});
    for(const y of [dock.height+.24,dock.height+.98])
      box('dock edge pipe rail',dock.east-.13,y,(a+b)/2,.075,.072,b-a,'galvanized');
    for(let z=a+.2;z<b;z+=1.97)box('dock rail post',dock.east-.13,dock.height+.52,z,.095,1.04,.095,'galvanizedDark');
  }
  const run=dock.rampEnd-dock.east;
  const rampProfile=[[dock.height,dock.east],[0,dock.rampEnd],[-.04,dock.rampEnd],[-.04,dock.east]];
  // shell sweeps local x. Rotate its coordinate frame through the shared surface API.
  const rampVertices=[dock.rampSouth,dock.rampNorth].flatMap(z=>rampProfile.map(([y,x])=>[x,y,z]));
  surface('sloping concrete pedestrian ramp',rampVertices,
    [0,1,4,1,5,4,0,3,1,1,3,2,4,5,7,5,6,7],'concrete',0,0,0,.30);
  for(const z of [dock.rampSouth,dock.rampNorth]){
    walls.push({x:(dock.east+dock.rampEnd)/2,z,w:run/2,d:.055,door:null});
    for(const y of [.16,.98])beam('sloped dock hand rail',[dock.east,dock.height+y,z],[dock.rampEnd,y,z],.076,.076,'galvanizedDark');
    for(let k=0;k<4;k++){
      const p=k/3, x=dock.east+run*p,y=dock.height*(1-p);
      beam('ramp rail support',[x,y,z],[x,y+.99,z],.082,.082,'galvanized');
    }
  }
  box('dock back wall',dock.west+.24,2.18,dockZ,.48,4.35,dockLength-.08,'stoneFace');
  box('dock canopy top',dockX+.23,4.56,dockZ,dockWidth+.55,.18,dockLength+.66,'roof');
  box('dock canopy lip',dock.east+.54,4.49,dockZ,.17,.24,dockLength+.81,'galvanizedDark');
  for(const z of [1.2,6.28,11.35,15.48]){
    const x=dock.east-.42;
    box('covered dock I-column web',x,2.63,z,.18,3.70,.17,'galvanizedDark');
    for(const dx of [-.104,.104])box('covered dock I-column flange',x+dx,2.63,z,.041,3.70,.32,'galvanized');
    box('dock column base plate',x,dock.height+.04,z,.37,.084,.42,'galvanizedDark');
    beam('dock roof truss chord',[dock.west+.39,4.33,z],[dock.east+.45,4.33,z],.144,.19,'galvanizedDark');
    beam('dock truss knee',[x,3.61,z],[x-1.18,4.32,z],.094,.094,'galvanized');
  }
  for(const z of [3.55,8.45]){
    box('indented dock bay surround',dock.west+.525,2.57,z,.18,2.91,3.72,'dark');
    box('dock bay steel panel',dock.west+.635,2.57,z,.072,2.62,3.32,'galvanizedDark');
    for(let slot=0;slot<12;slot++)
      box('dock door slat',dock.west+.679,1.43+slot*.204,z,.022,.035,3.3,'galvanized');
    box('dock deck bumper',dock.east+.047,.55,z,.13,.34,2.77,'rubber');
    box('hung loading fixture',dockX,4.25,z,2.45,.094,.18,'lamp');
    namedSign('transfer bay '+z,z<6?'LOADING 01':'LOADING 02',2.26,.30,dock.west+.742,3.93,z,-Math.PI/2);
  }
  for(let k=0;k<4;k++){
    const x=dock.west+2.0+rand()*.65,z=3.0+1.75*k;
    dockRail(x,z,1.15,.92,.79,k%2?'timber':'medium');
    box('pallet skid',x,.803,z,1.21,.064,1.01,'timber');
    for(const sz of [-1,1])box('strapping around dock crate',x,dock.height+.42,z+sz*.26,1.17,.083,.03,'brass');
  }
  for(const z of [2.22,9.78]){
    walls.push({x:-49.2,z,w:.14,d:.14,door:null});
    cylinder('loading apron bollard',-49.2,.46,z,.29,.92,'hazard');
    cylinder('loading apron rubber cap',-49.2,.83,z,.295,.16,'rubber');
  }
  for(const [x,z] of [[-37.1,-37.6],[0,37.6],[34,36.9],[44,-36.8],[-53.5,16.2],[-54.7,-23]]){
    box('perimeter planting curb',x,.114,z,5.8,.256,2.7,'stoneFace');
    box('mulched planting bed',x,.25,z,5.53,.075,2.42,'timber');
    for(let j=0;j<7;j++){
      const px=x+(j-3)*.74,pz=z+(rand()-.5)*.82;
      const plant=sphere('landscaped evergreen',px,.47+rand()*.19,pz,.75+rand()*.4,.64+rand()*.52,.82,'brightLeaf');
      plant.rotation.y=rand()*Math.PI;
    }
  }
  finishBatch();
  for(const side of [-1,1]){
    const z=avenue+side*8.45;
    box('granite sidewalk edge',-68,.040,z,18,.14,.48,'stoneFace');
    box('front promenade',-68,.014,avenue+side*11.35,17.6,.08,5.78,'slate');
    for(let n=0;n<11;n++)box('walkway expansion joint',-75.8+n*1.56,.056,avenue+side*11.35,.052,.011,5.70,'damp');
    for(const x of [-72.7,-64.9]){
      const outer=avenue+side*15.55;
      box('raised radial planter base',x,.24,outer,4.4,.48,2.23,'stone');
      box('stone planter lip',x,.53,outer,4.55,.14,2.37,'bevel');
      for(let shrub=0;shrub<5;shrub++){
        const taper=1- Math.abs(shrub-2)*.10;
        sphere('trimmed evergreen shrub',x+(shrub-2)*.78,.77,outer,.97*taper,1.27*taper,.95,shrub%2?'brightLeaf':'leaf');
      }
    }
    lantern(-73.3,avenue+side*10.6,3.25);
  }
  const footZ=avenue-4.80;
  box('gate pedestrian lane paving',-54.35,.027,footZ,10.75,.045,1.72,'slate');
  box('office branch paving',-48.65,.027,-18.43,1.78,.043,6.55,'slate');
  box('office promenade corner',-46.27,.026,-21.39,4.65,.043,1.88,'slate');
  box('office frontage sidewalk',-43.95,.026,-26.06,1.78,.043,9.34,'slate');
  for(const [x,z,w,d] of [[-54.32,footZ+.92,10.52,.10],[-49.55,-18.54,.10,6.55]]){
    box('walkway chamfered curb',x,.078,z,w,.155,d,'concrete');
  }
  for(const [x,start,count] of [[-48.65,-16.5,3],[-43.95,-22.7,5]]){
    for(let k=0;k<count;k++)box('office sidewalk score joint',x,.054,start-k*1.66,1.73,.011,.036,'damp');
  }
  for(const [z,length] of [[-18.68,2.66],[-21.85,1.77]]){
    solid('low gateway planter retaining wall',-51.35,z,1.94,length,.46,'stoneFace');
    box('stone planter coping',-51.35,.484,z,2.06,.13,length+.16,'bevel');
    for(let k=0;k<4;k++){
      const plant=sphere('low office path greenery',-51.35+(rand()-.5)*.47,.68+rand()*.12,z+(k-1.5)*length*.22,
        .84,.69+rand()*.30,.66,k%2?'leaf':'brightLeaf');
      plant.rotation.y=rand()*5;
    }
  }
  for(const [z,destination] of [[-19,'OFFICE'],[.9,'MAINTENANCE']]){
    namedSign('yard direction sign '+destination,destination,2.46,.40,-52.91,1.99,z,Math.PI/2,true);
  }
  for (const x of [-45,43]) for (const z of [-32,32]) lantern(x,z);
  finishBatch();
  namedSign('west crossing','TEST ISLAND',5.2,.65,-76.5,2.9,-16,-Math.PI/2,true);
  // Separate return bay at the western entrance; leave the Gotham causeway unobstructed.
  box('Test Island vehicle return lane',-73.7,.008,-16,7.4,.025,5.1,'asphalt');
  for(const side of [-1,1])box('return lane brass edge',-73.7,.035,-16+side*2.48,7.4,.012,.09,'gold');
  for(let n=0;n<3;n++)box('return lane center marking',-72.4-n*1.45,.037,-16, .74,.012,.075,'cream');
  finishBatch();

  let car = { node: new B.TransformNode('Wayne runabout', scene), x: -70.25, y: 0, z: avenue+4.4, yaw: Math.PI/2, speed: 0, condition: 100 };
  const carLength = 4.5, carWidth = 1.9, wheelbase = 2.65;
  car.node.parent = root;
  parent = car.node;
  box('car chassis', 0, .51, 0, 1.91, .54, 4.19, 'dark');
  // Body stations describe wheel shoulders, tapered hood, nose and rear deck.
  const bodyStations=[
    [-2.18,.75,.78,.38],[-1.98,.87,.89,.36],[-1.42,.95,.91,.32],
    [-.72,.93,.85,.33],[.3,.92,.89,.31],[1.16,.96,.92,.31],
    [1.72,.92,.85,.32],[2.00,.88,.74,.37],[2.18,.72,.65,.43],
  ];
  const bodyPoints=[], bodyFaces=[];
  for(const [z,w,top,bottom] of bodyStations){
    bodyPoints.push([-w*.81,bottom,z],[-w,bottom+.14,z],[-w*.96,top-.12,z],
      [-w*.74,top,z],[w*.74,top,z],[w*.96,top-.12,z],[w,bottom+.14,z],[w*.81,bottom,z]);
  }
  for(let k=0;k<bodyStations.length-1;k++)for(let ring=0;ring<8;ring++){
    const i=k*8+ring,j=k*8+(ring+1)%8;
    bodyFaces.push(i,j,i+8,j,j+8,i+8);
  }
  for(let k=1;k<7;k++){
    const end=(bodyStations.length-1)*8;
    bodyFaces.push(0,k+1,k,end,end+k,end+k+1);
  }
  surface('sculpted fender and body loft',bodyPoints,bodyFaces,'medium');
  for(const side of [-1,1]){
    tube('fender shoulder line',bodyStations.map(([z,w,top])=>[side*(w*.94+.015),top-.11,z]),.027,'lightStone');
    box('side mirror housing',side*.85,1.17,.34,.24,.13,.22,'dark');
    sphere('mirror inset',side*.927,1.18,.259,.16,.075,.06,'glass');
  }
  for(let stripe=0;stripe<5;stripe++)box('split front grille',0,.48+stripe*.032,2.184,.77,.015,.046,'dark');
  box('front splitter', 0, .36, 2.04, 1.80, .22, .42, 'black');
  box('rear bumper', 0, .48, -2.07, 1.85, .25, .34, 'dark');
  const windshield = box('windshield', 0, 1.25, .42, 1.41, .66, .10, 'glass');
  windshield.rotation.x = .56;
  const backGlass = box('rear windshield', 0, 1.24, -1.12, 1.39, .64, .10, 'glass');
  backGlass.rotation.x = -.56;
  box('car roof', 0, 1.57, -.35, 1.47, .15, 1.27, 'medium');
  for (const side of [-1,1]) {
    box('side window', side*.717, 1.24, -.34, .07, .47, 1.42, 'glass');
    box('center roof pillar', side*.753, 1.24, -.33, .08, .55, .13, 'dark');
    box('headlight', side*.62, .68, 2.227, .52, .21, .059, 'lamp');
    box('tail light', side*.62, .70, -2.237, .49, .16, .074, 'red');
    box('pinstripe', side*.922, .78, .01, .036, .05, 3.16, 'gold');
    for (const z of [-wheelbase/2, wheelbase/2]) {
      const tire = cylinder('tire', side*.91, .38, z, .75, .28, 'tire');
      tire.rotation.z = Math.PI/2;
      const rim = cylinder('wheel hub', side*1.046, .38, z, .38, .03, 'lightStone');
      rim.rotation.z = Math.PI/2;
    }
  }
  bat(0, .953, 1.31, .34, 'gold', true);
  finishBatch();
  parent = root;

  const runabout=car,truck={node:new B.TransformNode('Gates Salvage truck',scene),x:-10,y:0,z:-37.8,yaw:0,speed:0,condition:100};
  truck.node.parent=root;parent=truck.node;
  box('truck chassis',0,.52,0,1.87,.29,4.42,'dark');
  box('cab',0,.92,1.26,1.86,.78,1.78,'small');
  box('windscreen',0,1.55,1.22,1.78,.68,1.62,'glass');
  box('visor',0,1.94,1.26,1.94,.12,1.83,'small');
  box('grille',0,.94,2.16,.98,.42,.06,'dark');
  for(let j=0;j<5;j++)box('grille strip',0,.77+j*.08,2.2,.87,.026,.04,'brass');
  box('cargo body',0,1.48,-.96,1.94,1.85,2.51,'medium');
  box('roof',0,2.43,-.96,2,.08,2.58,'galvanized');
  box('roll door',0,1.49,-2.22,1.75,1.66,.05,'cream');
  for(let j=0;j<9;j++)box('slat',0,.76+j*.18,-2.253,1.72,.018,.02,'dark');
  for(const side of [-1,1]){
    box('brass stripe',side*.978,1.41,-.96,.03,.13,2.5,'gold');
    box('head lamp',side*.69,1,2.16,.29,.21,.07,'lamp');
    box('tail lamp',side*.91,.84,-2.24,.11,.24,.05,'red');
    for(const z of [.48,1.99])box('pillar',side*.88,1.56,z,.09,.72,.09,'small');
    for(const z of [-1.35,1.35])for(const hub of [false,true]){
      const wheel=cylinder('truck wheel',side*(hub?1.04:.91),.39,z,hub?.41:.78,hub?.04:.26,hub?'brass':'tire');wheel.rotation.z=Math.PI/2;
    }
  }
  finishBatch();parent=root;truck.node.position.set(truck.x,0,truck.z);
  const badge=citySignFace(B,scene,'GATES SALVAGE',1.54,.31,'#ffdb92','bronze');badge.parent=truck.node;badge.position.set(0,1.77,-2.28);
  function atHatch(x,z,y){
    const dx=x-truck.x,dz=z-truck.z,c=Math.cos(truck.yaw),sn=Math.sin(truck.yaw);
    return Math.abs(y-truck.y)<1.6&&Math.abs(dx*c-dz*sn)<1.65&&Math.abs(dx*sn+dz*c+2.63)<1.45;
  }
  function vehicleAt(x,z,y){return [truck,runabout].find(v=>Math.abs(v.y-y)<1.4&&Math.hypot(v.x-x,v.z-z)<3.15);}
  function selectVehicle(v){if(v===truck||v===runabout)car=v;}
  function syncCar() {
    car.node.position.set(car.x, car.y, car.z);
    car.node.rotation.y = car.yaw;
    if(gotham.inGarage(car.x,car.z)){
      const reach=wheelbase/2,x=Math.sin(car.yaw)*reach,z=Math.cos(car.yaw)*reach;
      const front=floorHeight(car.x+x,car.z+z,car.y);
      const rear=floorHeight(car.x-x,car.z-z,car.y);
      car.node.rotation.x=-Math.atan2(Math.min(.64,Math.max(-.64,front-rear)),wheelbase);
    }else car.node.rotation.x=0;
  }
  syncCar();

  function solidWall(w) { return !w.door || w.door.lift < .82 || (w.door.label&&lockers.includes(w.door)&&!lockerLoot.owned(w.door)); }
  function canWalk(x, z, radius = .29, includeCar = true, y = 0, air=false) {
    if(inGotham(x,z) && !gotham.playerCanWalk(x,z,radius,y,air))return false;
    if(!inGotham(x,z) && walls.some(w=>!w.driveOnly && solidWall(w) && (!air||!Number.isFinite(w.height)||y<w.height+.06) &&
      Math.hypot(Math.max(0, Math.abs(x-w.x)-w.w), Math.max(0, Math.abs(z-w.z)-w.d)) < radius)) return false;
    if(lockerProps.blocked(x,z,radius,y))return false;
    if(includeCar&&!gotham.underground&&window.testBatmobileBlocked?.(origin+x,z,radius))return false;
    if (!includeCar) return true;
    return [runabout,truck].every(car=>{if(Math.abs(y-car.y)>1.4)return true;const dx = x-car.x, dz = z-car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
    return Math.hypot(Math.max(0, Math.abs(dx*cos-dz*sin)-carWidth/2),
      Math.max(0, Math.abs(dx*sin+dz*cos)-carLength/2)) >= radius;});
  }
  function floorHeight(x,z,y=0){
    if(inGotham(x,z))return gotham.floorHeight(x,z,y);
    if(z>dock.south && z<dock.north && x>dock.west && x<dock.east)return dock.height;
    if(z>dock.rampSouth && z<dock.rampNorth && x>=dock.east && x<dock.rampEnd)
      return dock.height*(dock.rampEnd-x)/(dock.rampEnd-dock.east);
    return 0;
  }
  function canDrive(x, z, yaw, y=0, hw=1.075, hd=carLength/2, external=false) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), c = Math.abs(cos), s = Math.abs(sin);
    const parked=car===truck?runabout:truck;if(Math.abs(y-parked.y)<1.5&&Math.hypot(x-parked.x,z-parked.z)<2.65)return false;
    if(external&&Math.abs(y-car.y)<1.4&&Math.hypot(x-car.x,z-car.z)<Math.min(hw+hd,3.2))return false;
    if((x < -72.5 && gotham.isBridge(x,z)) || x < -78)return gotham.carCanDrive(x,z,yaw,hw,hd,y);
    const xReach = hw*c+hd*s, zReach = hw*s+hd*c;
    if(lockerProps.blocked(x,z,Math.min(hw,hd),y))return false;
    for(const side of [-1,1]){
      const offset=side*Math.max(0,hd-hw*.5);
      if(lockerProps.blocked(x+offset*sin,z+offset*cos,hw*.72,y))return false;
    }
    const returnLane=external&&x<-70&&x>-77.8&&Math.abs(z+16)<2.55;
    if ((!returnLane&&Math.abs(x)+xReach >= bounds.x-1) || Math.abs(z)+zReach >= bounds.z-1) return false;
    return !walls.some(w => {
      if (!solidWall(w)) return false;
      const dx = w.x-x, dz = w.z-z;
      return Math.abs(dx) < w.w+xReach && Math.abs(dz) < w.d+zReach &&
        Math.abs(dx*cos-dz*sin) < hw+w.w*c+w.d*s &&
        Math.abs(dx*sin+dz*cos) < hd+w.w*s+w.d*c;
    });
  }
  function drive(dt, steering, throttle, nitro=false, brake=false) {
    const target = brake?0:throttle * (throttle > 0 ? (19 + 9*car.condition/100)*(nitro?1.55:1) : 11.2);
    const change = brake?42:Math.abs(target) > Math.abs(car.speed) && car.speed*target >= 0 ? 15 : (Math.abs(throttle)<.05?8:28);
    const delta = target-car.speed;
    car.speed += Math.sign(delta)*Math.min(change*dt,Math.abs(delta)*(1-Math.exp(-dt*(brake?10:Math.abs(target)>Math.abs(car.speed)?3.2:Math.abs(throttle)<.05?1.6:6))));if(Math.abs(car.speed)<.05&&Math.abs(target)<.05)car.speed=0;
    const axis=Math.abs(steering)<.08?0:Math.sign(steering)*Math.pow((Math.abs(steering)-.08)/.92,1.15);
    const steeringLimit=.69/(1+Math.pow(Math.abs(car.speed)/17,1.85));
    car.steerAngle??=0;car.steerAngle+=(axis*steeringLimit-car.steerAngle)*(1-Math.exp(-dt*(axis?6.8:10.5)));
    const distance = car.speed*dt;
    // Integrate in short steps so thin jambs and other walls cannot be tunneled through.
    const count = Math.max(1, Math.ceil(Math.abs(distance)/.16));
    const step = distance/count;
    for (let i = 0; i < count; i++) {
      const turn = Math.max(-dt/count*1.55,Math.min(dt/count*1.55,Math.tan(car.steerAngle)*step/(wheelbase*1.12)));
      const yaw = car.yaw+turn, mid = car.yaw+turn/2;
      const x = car.x+Math.sin(mid)*step, z = car.z+Math.cos(mid)*step;
      if (!canDrive(x,z,yaw,car.y)) {
        // Keep glancing contact from stopping the vehicle dead; scrape along the legal axis.
        const old=car.speed;
        if(canDrive(x,z,car.yaw,car.y)){Object.assign(car,{x,z,y:floorHeight(x,z,car.y)});car.speed*=.82;break;}
        if(canDrive(x,car.z,car.yaw,car.y)){car.x=x;car.y=floorHeight(car.x,car.z,car.y);car.speed*=.55;break;}
        if(canDrive(car.x,z,car.yaw,car.y)){car.z=z;car.y=floorHeight(car.x,car.z,car.y);car.speed*=.55;break;}
        if(Math.abs(old)>6){car.condition=Math.max(10,car.condition-Math.round(Math.abs(old)*.65));window.gameSfx?.('impact');}
        car.speed=0;break;
      }
      Object.assign(car, { x,z,yaw,y:inGotham(x,z)?floorHeight(x,z,car.y):0 });
    }
    syncCar();
  }
  function exitCar() {
    if (Math.abs(car.speed) > .45) return null;
    for (const [side, fore] of [[-1,0],[1,0],[-1,-1.5],[1,-1.5],[0,-2.85],[0,2.85]]) {
      const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
      const x = car.x+side*1.55*cos+fore*sin, z = car.z-side*1.55*sin+fore*cos;
      if (!leavesForTestIsland(x,z) && canWalk(x,z,.29,true,car.y)) return {x:x+origin,z,y:floorHeight(x,z,car.y)};
    }
    return null;
  }
  function step(dt, x, z, revealRoof, driving=false, y=0) {
    harborTime=(harborTime+dt)%4800;
    if(scene.activeCamera){
      const position=scene.activeCamera.globalPosition;
      harborViewer.set(position.x-origin,position.y+2.61,position.z);
      harborMaterial.setVector3('viewer',harborViewer);
    }
    harborMaterial.setFloat('elapsed',harborTime);
    auctionStep(dt,x,z);
    lockerProps.step(x,z);
    const visible=Math.hypot(x,z)<580;if(storageScenery&&visible!==storageVisible){storageVisible=visible;storageScenery.setEnabled(visible);for(const lamp of storageLights)lamp.setEnabled(visible);}
    for (const locker of lockers) {
      if(lockerLoot.active===locker.label&&Math.hypot(x-locker.x,z-locker.z)>8){
        locker.opening=null;locker.open=false;
      }
      if(locker.opening){
        locker.opening.elapsed+=dt;
        if(locker.opening.ready&&locker.opening.elapsed>=.20){
          locker.opening=null;locker.open=true;lockerProps.refresh(locker);window.gameSfx?.('doorOpen');
        }
      }
      // Block closing over either the car or the player before moving the shutter.
      if (lockerLoot.owned(locker)&&!locker.open && locker.lift > 0 &&
          ((Math.abs(x-locker.x)<locker.width/2+.36 && Math.abs(z-locker.threshold)<.54) ||
           (Math.abs(car.x-locker.x)<locker.width/2+2.25 && Math.abs(car.z-locker.threshold)<2.25))) {
        locker.open = true;
      }
      const delta = (locker.open ? 1 : 0) - locker.lift;
      locker.lift += Math.sign(delta)*Math.min(Math.abs(delta), dt*1.75);
      if(delta){locker.shutter.position.y = 4*locker.lift;locker.shutter.scaling.y = Math.max(.025,1-locker.lift);}
    }
    for(const door of movingDoors){
      // Keep an occupied doorway open, including a vehicle stopped in the bay threshold.
      if(!door.open && ((Math.abs(x-door.x)<.75&&Math.abs(z-door.z)<door.opening/2+.38) ||
        (Math.abs(car.x-door.x)<2.4&&Math.abs(car.z-door.z)<door.opening/2+1.1)))door.open=true;
      const delta=Number(door.open)-door.lift;
      door.lift+=Math.sign(delta)*Math.min(Math.abs(delta),dt*1.8);
      if(!delta)continue;
      if(door.workshop){
        door.node.position.y=4*door.lift;
        door.node.scaling.y=Math.max(.025,1-door.lift);
      }else door.node.rotation.y=-Math.PI*.55*door.lift;
    }
    if(storageVisible)for (const { roof, contains } of roofs){const visible=!revealRoof||!contains(x,z);if(roof.isEnabled(false)!==visible)roof.setEnabled(visible);}
    return gotham.step(dt,x,z,revealRoof,driving,y);
  }
  let storage;
  try { storage=window.localStorage; } catch {}
  const lockerLoot=GatesLoot.start(lockers,storage);
  storageScenery=new B.TransformNode('Gates static storage district',scene);storageScenery.parent=root;
  for(const obj of root.getChildren())if(obj!==storageScenery&&obj!==harbor&&obj!==car.node&&obj!==truck.node)obj.parent=storageScenery;
  lockerProps=createGatesLootProps(B,scene,root,lockers,lockerLoot);

  const crowd=new B.TransformNode('Sale day guests',scene);crowd.parent=root;crowd.setEnabled(false);
  const people=[],paints=new Map();
  function actor(index){
    const node=new B.TransformNode(index?'Bidder':'Auctioneer',scene);node.parent=crowd;
    function part(type,color,x,y,z,w,h,d,parent=node){
      if(!paints.has(color)){const mat=new B.StandardMaterial('Sale '+color,scene);mat.diffuseColor=B.Color3.FromHexString(color);paints.set(color,mat);}
      const m=type==='round'?B.MeshBuilder.CreateSphere('portrait',{segments:6,diameter:1},scene):type==='coat'?B.MeshBuilder.CreateCylinder('tailoring',{height:1,diameterTop:1,diameterBottom:.82,tessellation:12},scene):B.MeshBuilder.CreateBox('detail',{size:1},scene);
      m.parent=parent;m.position.set(x,y,z);m.scaling.set(w,h,d);m.material=paints.get(color);m.isPickable=false;return m;
    }
    const suit=['#70243a','#244556','#5a4264','#87603a','#30483a','#435276'][index],skin=['#e1ab86','#965f48','#d39471'][index%3],ink='#231f2c',gold='#edbe65';
    for(const sign of [-1,1]){
      part('coat',ink,sign*.105,.41,0,.17,.72,.18);
      part('round',ink,sign*.105,.085,.045,.19,.16,.32);
    }
    part('coat',suit,0,1,0,.49,.67,.31);
    part('box',gold,0,1.19,.157,.06,.25,.02);
    part('round',skin,0,1.49,0,.39,.44,.37);
    part('round',ink,0,1.63,-.025,.415,.23,.39);
    for(const sign of [-1,1])part('round',ink,sign*.077,1.51,.17,.038,.055,.029);
    if(!index||index%2===0){part('coat',ink,0,1.67,0,.54,.045,.5);part('coat',suit,0,1.76,0,.37,index?.14:.25,.36);}
    part('coat',suit,-.29,1.03,0,.14,.52,.16);
    part('round',skin,-.29,.75,0,.13,.16,.13);
    const arm=new B.TransformNode('Bid arm',scene);arm.parent=node;arm.position.set(.27,1.28,0);
    part('coat',suit,0,-.23,0,.145,.48,.16,arm);
    part('round',skin,0,-.49,0,.14,.15,.14,arm);
    part('box',gold,0,-.52,.13,.039,.04,.34,arm);
    part(index?'round':'coat',index?'#ffedbf':ink,0,-.52,.31,index?.21:.105,index?.21:.19,.064,arm);
    node.scaling.setAll(index?.92+.035*(index%4):1.04);
    return {node,arm};
  }
  function auctionSigns(){
    for(const l of lockers){
      if(l.saleSign)l.saleSign.setEnabled(false);
      if(!lockerLoot.available(l))continue;
      if(!l.saleSign){const sign=citySignFace(B,scene,'FOR BID',1.65,.34,'#ffdb92','bronze');sign.parent=storageScenery;sign.position.set(l.x,4.30,l.z+l.face*.37);sign.rotation.y=l.face===1?Math.PI:0;l.saleSign=sign;}
      l.saleSign.position.x=l.x+1.22*l.face;
      l.saleSign.setEnabled(['Live','For bid'].includes(lockerLoot.lot(l).status));
    }
  }
  auctionSigns();
  let saleClock=0;
  function auctionStep(dt,x,z){
    const live=lockerLoot.active;
    const l=live?lockers.find(q=>q.label===live):nearbyLocker(x,z);
    const show=!!l&&Math.hypot(x-l.x,z-l.z)<32&&(live||lockerLoot.lot(l).status==='For bid');
    if(!show){if(crowd.isEnabled(false))crowd.setEnabled(false);return;}
    if(!crowd.isEnabled(false))crowd.setEnabled(true);
    saleClock+=dt;
    const guests=lockerLoot.guests,lead=lockerLoot.lot(l).leader;
    while(people.length<=guests.length)people.push(actor(people.length));
    for(let j=0;j<people.length;j++){
      const {node,arm}=people[j];if(node.isEnabled(false)!==(j<=guests.length))node.setEnabled(j<=guests.length);
      if(j>guests.length)continue;
      const side=j?(j%2?1:-1):1,dx=side*(j?1.14+.46*Math.floor((j-1)/2):l.width*.41);
      const dz=l.face*(j?1.65+.76*Math.floor((j-1)/2):.60);
      node.position.set(l.x+dx,.025,l.z+dz);node.rotation.y=Math.atan2(-dx,j?-dz:l.face*1.4);
      const raised=j?guests[j-1].name===lead:!!live;
      arm.rotation.x+=((raised?(j?2.65:1.45+.38*Math.sin(saleClock*5)):.18)-arm.rotation.x)*(1-Math.exp(-dt*9));
    }
  }
  function resolveAuction(l,pass){
    if(!l.open||l.lift<.98||lockerLoot.active!==l.label)return;
    const result=lockerLoot.bid(l,pass);
    if(result==='lost'){l.open=false;window.gameSfx?.('doorClose');}
    if(result==='won'||result==='lost')auctionSigns();
    return result;
  }
  function insideLocker(x,z){
    return lockers.find(locker=>Math.abs(x-locker.x)<locker.width/2&&
      (locker.z-z)*locker.face>.47&&(locker.z-z)*locker.face<locker.depth);
  }

  function toggleLocker(locker){
    if(locker.opening)return;
    if(locker.open){ if(!lockerLoot.owned(locker))return;locker.open=false;window.gameSfx?.('doorClose'); return; }
    if(!lockerLoot.open(locker))return;
    const token={ready:false,elapsed:0};
    locker.opening=token;
    // Keep the shutter closed until real models have loaded, then reveal the contents.
    Promise.resolve(lockerProps.show(locker)).finally(()=>{token.ready=true;});
  }

  function nextLockerDay(){
    for(const locker of lockers){
      locker.open=false;locker.opening=null;locker.lift=0;locker.shutter.position.y=0;locker.shutter.scaling.y=1;
    }
    lockerLoot.nextDay();auctionSigns();
    lockerProps.clearAll();
  }

  function nearbyLocker(x, z) {
    return lockers.find(l => Math.abs(x-l.x)<l.width/2 &&
      Math.abs(z-l.z)<2.75 && (z-l.z)*l.face>-.5);
  }

  function cameraClearance(x,z,dx,dz,distance,y=0){
    if(inGotham(x,z))return gotham.camera(x,z,dx,dz,distance,y);
    const inside=stations.some(station=>station.contains(x,z))||
      lockers.some(locker=>Math.abs(x-locker.x)<locker.width/2 && (z-locker.z)*locker.face<0 &&
        Math.abs(z-locker.z)<locker.depth);
    if(!inside)return distance;
    let clearance=distance;
    for(const w of walls){
      if(!solidWall(w))continue;
      let enter=0,exit=clearance;
      for(const [p,dir,center,half] of [[x,dx,w.x,w.w],[z,dz,w.z,w.d]]){
        if(Math.abs(dir)<.001){
          if(Math.abs(p-center)>half){exit=-1;break;}
          continue;
        }
        const a=(center-half-p)/dir,b=(center+half-p)/dir;
        enter=Math.max(enter,Math.min(a,b));
        exit=Math.min(exit,Math.max(a,b));
      }
      if(enter<=exit)clearance=Math.max(.82,enter-.28);
    }
    return clearance;
  }

  const moisture = new B.DynamicTexture('rippled pavement reflections',{width:128,height:128},scene,true);
  const wet = moisture.getContext();
  const oval = wet.createRadialGradient(64,64,1,64,64,63);
  oval.addColorStop(0,'rgba(222,176,109,.26)');
  oval.addColorStop(.36,'rgba(151,136,140,.14)');
  oval.addColorStop(1,'rgba(102,127,140,0)');
  wet.fillStyle=oval;
  wet.fillRect(0,0,128,128);
  moisture.hasAlpha=true;
  moisture.update();
  const reflected=new B.StandardMaterial('wet pavement sheen',scene);
  reflected.diffuseTexture=moisture;
  reflected.useAlphaFromDiffuseTexture=true;
  reflected.disableLighting=true;
  reflected.specularColor.set(0,0,0);
  materials.reflection=reflected;
  for(const [x,z,w,d] of [
    [-64,avenue-6,2.9,5.1],[-64,avenue+6,3.1,6.2],[-58,avenue-4.4,2.4,3.2],
    [-68,avenue+2.1,4.4,1.35],[-46,-30,3.7,2.7],[-45.6,27,4,2.5],
    ...lockers.map(l=>[l.x,l.z+l.face*.95,Math.min(4.2,l.width*.72),2.85]),
  ]){
    mesh('soft pavement reflection',B.MeshBuilder.CreateGround('reflection',{width:w,height:d},scene),
      x,.033,z,'reflection');
  }
  finishBatch();

  // Soft ground occlusion is baked into geometry decals, avoiding an island-wide shadow render.
  const occlusion=new B.DynamicTexture('Gates contact occlusion',{width:128,height:128},scene,true);
  const canvas=occlusion.getContext(), shade=canvas.createRadialGradient(64,64,6,64,64,63);
  for(const [stop,alpha] of [[0,.55],[.40,.43],[.74,.22],[1,0]])shade.addColorStop(stop,'rgba(6,11,20,'+alpha+')');
  canvas.fillStyle=shade;
  canvas.fillRect(0,0,128,128);
  occlusion.hasAlpha=true;
  occlusion.update();
  const shadow=new B.StandardMaterial('Gates soft contact shadows',scene);
  shadow.diffuseColor.set(.018,.027,.043);
  shadow.disableLighting=true;
  shadow.opacityTexture=occlusion;
  shadow.disableDepthWrite=true;
  materials.occlusion=shadow;
  for(const [x,z,w,d] of [
    ...stations.map(b=>[b.center.x+.45,b.center.z,15.8,18.4]),
    [-59.7,avenue-7.55,5.7,4.2],[-59.7,avenue+7.55,5.7,4.2],[-54.7,8.2,11.4,17.0],
    ...rows.flatMap(row=>[-21,-6.9,6.9,21].map(x=>[x,row.front-row.face*4.95,19.3,13.8])),
  ]){
    mesh('baked contact shadow',B.MeshBuilder.CreateGround('contact',{width:w,height:d},scene),
      x,.010,z,'occlusion');
  }
  finishBatch();

  const marker=cylinder('marked locker beacon',0,0,0,.38,.63,'lamp',0,true);
  marker.rotation.z=Math.PI;
  marker.setEnabled(false);
  function track(locker) {
    marker.setEnabled(!!locker);
    if(locker)marker.position.set(locker.x,4.95,locker.z+locker.face*.63);
  }

  function nearbyStation(x,z) {
    for(const station of stations){
      if(Math.hypot(x-station.use.x,z-station.use.z)<1.92) {
        if(!station.workshop)return { title:'Locker directory',kind:'directory' };
        return { title:'Service car',kind:'service',run(){
          if(!station.contains(car.x,car.z)||Math.abs(car.x-station.lift.x)>1.65||
            Math.abs(car.z-station.center.z)>1.10||Math.abs(car.speed)>.45)
            return 'Park the car on the lift to service it.';
          car.condition=100;
          return 'Car serviced · 100% condition';
        }};
      }
      const door=station.door;
      if(Math.hypot(x-door.access.x,z-door.access.z)<(station.workshop?3.4:1.85)){
        const label=station.workshop?'garage':'office';
        return {title:(door.open?'Close ':'Open ')+label,kind:'door',run(){door.open=!door.open;window.gameSfx?.(door.open?'doorOpen':'doorClose');}};
      }
    }
    return null;
  }

  const lampPositions=[
    [-64,3.4,avenue-5.88,15,1.01,[1,.66,.35]],
    [-64,3.4,avenue+5.88,15,1.01,[1,.66,.35]],
    [stations[0].center.x,4.35,stations[0].center.z,11,1.3,[1,.74,.49]],
    [stations[1].center.x,4.30,stations[1].center.z,11,1.34,[.65,.83,1]],
  ];
  const grounds=root.getChildMeshes();
  for(const [x,y,z,range,intensity,rgb] of lampPositions){
    const lamp=new B.PointLight('Gates localized light',new B.Vector3(x+origin,y,z),scene);
    storageLights.push(lamp);lamp.range=range;
    lamp.intensity=intensity;
    lamp.diffuse.set(...rgb);
    lamp.specular.set(...rgb);
    lamp.includedOnlyMeshes=grounds.filter(object=>{
      object.computeWorldMatrix(true);
      const {minimumWorld:min,maximumWorld:max}=object.getBoundingInfo().boundingBox;
      return Math.hypot(Math.max(0,min.x-x-origin,x+origin-max.x),
        Math.max(0,min.z-z,z-max.z))<range;
    });
    for(const object of lamp.includedOnlyMeshes)if(object.material)object.material.maxSimultaneousLights=6;
  }

  return { origin, root, setActive, bounds, arrival, cityArrival, lockers, rows, stations, get car(){return car;},truck,atHatch,vehicleAt,selectVehicle,canWalk, canDrive, floorHeight,
    lockerLoot, resolveAuction, insideLocker, toggleLocker, nextLockerDay, refreshLocker:lockerProps.refresh, furniture:lockerProps,
    grappleAnchor:gotham.grappleAnchor, inGotham, inGarage:gotham.inGarage, leavesForTestIsland, cityAction:(x,z,y=0)=>inGotham(x,z)?gotham.nearby(x,z,y):null,
    consumePierNotice:gotham.consumePierNotice, ridePosition:gotham.ridePosition, drive, exitCar, step, nearbyLocker, nearbyStation, track, cameraClearance };
}
