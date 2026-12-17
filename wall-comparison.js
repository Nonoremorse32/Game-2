(async function wallComparison(){
  const query=new URLSearchParams(location.search);
  if(query.get('island')!=='test'||query.get('walls')!=='1'||query.get('cliffs')==='1')return;

  const response=await fetch('assets/wall-comparison.json');
  if(!response.ok)throw Error('Could not load the wall comparison');
  const models=await response.json();
  const display=new B.TransformNode('Wall comparison',s);
  display.parent=testIslandRoot;
  for(const node of testIslandRoot.getChildren()){
    if(node!==display&&node.name!=='ground')node.setEnabled(false);
  }

  for(const actor of actors.slice(1))actor.position.set(-12,0,-12);
  light.intensity=.73;
  sun.intensity=.78;

  const stone=mat('Comparison stone','#94929b');
  stone.specularColor.set(.055,.055,.055);
  const fixture=mat('Wall comparison fixture','#42454b');
  const stand=(name,dimensions,x,y,z,material)=>{
    const box=B.MeshBuilder.CreateBox(name,dimensions,s);
    box.position.set(x,y,z);
    box.parent=display;
    box.material=material;
    box.isPickable=false;
    return box;
  };
  const read=array=>Uint8Array.from(atob(array),char=>char.charCodeAt(0)).buffer;
  const format=n=>n.toLocaleString('en-US');

  function plaque(x,title,perSection,total){
    const plane=B.MeshBuilder.CreatePlane(title+' sign',{width:3.65,height:.78},s);
    plane.parent=display;
    plane.position.set(x,.41,2.77);
    plane.rotation.x=-.16;
    plane.isPickable=false;
    const texture=new B.DynamicTexture(title+' face count',{width:768,height:192},s,true);
    const ctx=texture.getContext();
    ctx.fillStyle='#171b25';
    ctx.fillRect(0,0,768,192);
    ctx.strokeStyle='#d0ad69';
    ctx.lineWidth=4;
    ctx.strokeRect(9,9,750,174);
    ctx.textAlign='center';
    ctx.fillStyle='#fff2d4';
    ctx.font='bold 44px sans-serif';
    ctx.fillText(title,384,53);
    ctx.font='bold 40px sans-serif';
    ctx.fillText(format(perSection)+' faces per section',384,104);
    ctx.font='28px sans-serif';
    ctx.fillText(format(total)+' faces total'+(total%perSection?' (includes 12-face backing)':''),384,151);
    texture.update();
    const material=new B.StandardMaterial(title+' lettering',s);
    material.disableLighting=true;
    material.emissiveTexture=texture;
    plane.material=material;
    for(const side of [-1,1]){
      stand('Sign post',{width:.055,height:.22,depth:.055},x+side*1.32,.11,2.82,fixture);
    }
  }

  const width=1.44,height=1.22,z=4;
  const walls=[
    {key:5000,label:'5k',title:'Wall 1 · 5k original',x:-13.65},
    {key:40000,label:'40k',title:'Wall 2 · 40k original',x:-9.1},
    {key:'fitted',label:'40k fit',title:'Wall 3 · 40k Island 1 fit',x:-4.55,fitted:true},
    {key:'fitted5k',label:'5k fit',title:'Wall 4 · 5k Island 1 fit',x:0,fitted:true},
    {key:'straightCut',label:'Straight cut',title:'Wall 5 · 5k straight cut',x:4.55},
    {key:'slice1623',label:'1,623 slice',title:'Wall 6 · Reduced straight cut',x:9.1},
    {key:'slice1000',label:'1,000 slice',title:'Wall 7 · Reduced straight cut',x:13.65},
  ];
  const {depth:backingDepth,offset:backingOffset}=models.backing;
  for(const {key,title,x,fitted} of walls){
    const source=models[key];
    const data=new B.VertexData();
    data.positions=new Float32Array(read(source.p));
    data.indices=new Uint16Array(read(source.ix));
    data.normals=new Float32Array(read(source.normals));
    const panel=new B.Mesh(title+' · section 1',s);
    panel.parent=display;
    data.applyToMesh(panel);
    panel.material=stone;
    panel.isPickable=false;
    const depth=height*source.size[2]/source.size[1];
    for(let i=0;i<3;i++){
      const section=i===0?panel:panel.createInstance(title+' · section '+(i+1));
      section.parent=display;
      section.isPickable=false;
      section.scaling.set(width,height,fitted?height:depth);
      section.rotation.y=Math.PI;
      section.position.set(x+(i-1)*width,height/2,fitted?z-depth/2:z);
    }
    const perSection=panel.getTotalIndices()/3;
    const backing=fitted
      ?stand('Island 1 mortar backing',{width:3*width,height,depth:backingDepth},x,height/2,z-depth/2+backingOffset,stone)
      :null;
    plaque(x,title,perSection,3*perSection+(backing?backing.getTotalIndices()/3:0));
  }

  const views=document.createElement('nav');
  views.setAttribute('aria-label','Wall comparison views');
  views.style.cssText='position:fixed;top:68px;left:10px;display:flex;flex-wrap:wrap;gap:5px;max-width:calc(100vw - 20px);z-index:5';
  let closeView=false;
  const propButton=document.getElementById('tv-prop-button');
  const setupView=(x,overview)=>{
    if(onIslandOne)return;
    if(firstPerson)setCameraMode(false);
    closeView=!overview;
    player.setEnabled(overview);
    if(propButton)propButton.style.visibility=overview?'':'hidden';
    player.position.set(x,0,overview?-2:-.65);
    player.rotation.y=0;
    cam.alpha=-Math.PI/2;
    cam.beta=overview?1.22:1.43;
    cam.fov=overview?.92:.60;
    cam.upperRadiusLimit=72;
    cam.radius=overview?(innerWidth<innerHeight?70:30):12.5;
    cam.target.copyFrom(player.position.add(new B.Vector3(0,1,0)));
  };
  for(const {label,x,overview=false} of [{label:'All walls',x:0,overview:true},...walls]){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.style.cssText='border:1px solid #947b52;background:#171b25;color:#fff2d4;border-radius:5px;padding:7px 9px';
    button.onclick=()=>setupView(x,overview);
    views.append(button);
  }
  document.body.append(views);
  s.onBeforeRenderObservable.add(()=>{
    const display=onIslandOne?'none':'flex';
    if(views.style.display!==display)views.style.display=display;
    if(onIslandOne&&closeView){
      closeView=false;
      player.setEnabled(true);
      if(propButton)propButton.style.visibility='';
    }
  });
  setupView(0,true);
})().catch(error=>console.error('Wall comparison could not start',error));
