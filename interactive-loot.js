/* Test Island props use articulated spring joints and a cheap airborne body. */
function createInteractiveLoot(B, scene, island, actor, getCharacter, getCarryGrip, waterToy, poseFurniture, poseCards) {
  const gallery = new B.TransformNode('Interactive collectible gallery', scene);
  gallery.parent = island;
  const carriedProps = new B.TransformNode('Carried and worn collectibles', scene);
  const cardCarry=CUTIE_CARDS.carrier(B,scene,actor,island,poseCards);
  const takenSamples=new Set();
  let cardUse=null, selectedCard=null;
  const palette = Object.fromEntries(Object.entries({
    base:'#34424a', brass:'#b68a54', pads:'#304e51', plush:'#754d49', figure:'#434564',
  }).map(([key,value])=>{
    const material=new B.StandardMaterial('Collectible display '+key,scene);
    material.diffuseColor=B.Color3.FromHexString(value);
    material.specularColor.set(.09,.09,.09);
    return [key,material];
  }));
  const fill=new B.HemisphericLight('Collectible display fill',new B.Vector3(-.3,1,.6),scene);
  fill.intensity=.48;
  fill.groundColor.set(.31,.28,.22);
  fill.includedOnlyMeshes=[];
  fill.setEnabled(false);
  const stands=[], flying=new Set(), worn=new Map(), fits=new Map();
  let fittedCharacter=null;
  const discoveryKey='game2-test-island-finds';
  const openedPackages=new Set();
  let items=[], held=null, active=true, original=null, page=-1, loadSerial=0;
  let inspection=null, inspectedCandidate=null;
  const featured=new Set();
  let previousActor=actor.position.clone(), previousMotion=B.Vector3.Zero();
  let menuHeld=false, dropHeld=false, throwHeld=false, useHeld=false, sound, usable=null;
  const toolbar=document.createElement('div');
  toolbar.id='collectible-tools';
  toolbar.innerHTML='<label><span>Display</span><select aria-label="Collectible display"><option value="0">Set 1</option><option value="1">Set 2</option><option value="2">Set 3</option><option value="3">Set 4</option><option value="4">Set 5</option><option value="5">Original sculptures</option></select></label><button type="button" data-toy-use hidden></button><div data-carry hidden><button type="button" data-drop>Drop</button><button type="button" data-throw>Throw</button></div><div data-worn hidden></div><div><button type="button" data-inspect hidden>Inspect</button><button type="button" data-journal>Finds</button></div><small aria-live="polite" hidden></small>';
  toolbar.addEventListener('pointerdown',event=>event.stopPropagation());
  document.body.append(toolbar);
  const selector=toolbar.querySelector('select');
  const toys=document.createElement('optgroup');
  toys.label='Playroom toys';
  for(const [i,set] of PLAYROOM_CATALOG.entries())toys.append(new Option(set.title,String(6+i)));
  const wardrobe=document.createElement('optgroup');
  wardrobe.label='Gotham wardrobe';
  for(const [i,set] of GOTHAM_WARDROBE.entries())wardrobe.append(new Option(set.title,String(10+i)));
  const storageStart=10+GOTHAM_WARDROBE.length;
  const storageGroup=document.createElement('optgroup');
  storageGroup.label='Storage workshop';
  for(const [i,set] of STORAGE_FURNITURE.entries())storageGroup.append(new Option(set.title,String(storageStart+i)));
  const homeStart=storageStart+STORAGE_FURNITURE.length;
  const homeGroup=document.createElement('optgroup');
  homeGroup.label='Gotham furniture';
  for(const [i,set] of HOME_FURNITURE.entries())homeGroup.append(new Option(set.title,String(homeStart+i)));
  const electronicsStart=homeStart+HOME_FURNITURE.length;
  const electronicGroup=document.createElement('optgroup');
  electronicGroup.label='Gotham electronics';
  for(const [i,set] of ELECTRONICS_CATALOG.entries())electronicGroup.append(new Option(set.title,String(electronicsStart+i)));
  const arcadeStart=electronicsStart+ELECTRONICS_CATALOG.length;
  const wallStart=arcadeStart+2;
  const arcadeGroup=document.createElement('optgroup'), wallGroup=document.createElement('optgroup');
  arcadeGroup.label='Game unlocks';wallGroup.label='Gotham wall décor';
  for(const [i,set] of ARCADE_DECOR.entries())(i<2?arcadeGroup:wallGroup).append(new Option(set.title,String(arcadeStart+i)));
  const cardPage=arcadeStart+ARCADE_DECOR.length;
  const cardGroup=document.createElement('optgroup');
  cardGroup.label='Cutie Cards · all 60 prints';
  const cardPages=Math.ceil(CUTIE_CARDS.characters.length/6);
  for(let i=0;i<cardPages;i++){
    const start=i*6+1;
    cardGroup.append(new Option('Cutie Cards · '+start+'–'+Math.min(start+5,30),String(cardPage+i)));
  }
  const relicStart=cardPage+cardPages;
  const motorcarPage=relicStart+GOTHAM_RELICS.length-1;
  const relicGroup=document.createElement('optgroup');
  relicGroup.label='Gotham Relics and Motorcar';
  for(const [i,set] of GOTHAM_RELICS.entries())relicGroup.append(new Option(set.title,String(relicStart+i)));
  selector.prepend(cardGroup,relicGroup);
  selector.prepend(arcadeGroup,wallGroup,electronicGroup,homeGroup,storageGroup,wardrobe,toys);
  const electronics=createElectronics(B,scene);
  const bulky=item=>item?.kind==='storage'||['electronic','relic'].includes(item?.kind)&&item.heavy;
  const storage=createStorageShowroom(B,scene);
  let hudPickup=null;
  const carryControls=toolbar.querySelector('[data-carry]');
  const toyUse=toolbar.querySelector('[data-toy-use]');
  const toyThrow=toolbar.querySelector('[data-throw]');
  const wornControls=toolbar.querySelector('[data-worn]');
  const status=toolbar.querySelector('small');
  selector.onchange=()=>selectPage(Number(selector.value));
  window.mountGameDisplay?.(selector,toolbar);
  toolbar.querySelector('[data-drop]').onclick=()=>release('drop');
  toolbar.querySelector('[data-throw]').onclick=()=>release('throw');
  const inspectButton=toolbar.querySelector('[data-inspect]');
  const journalButton=toolbar.querySelector('[data-journal]');
  const allItems=[...INTERACTIVE_LOOT_CATALOG,...PLAYROOM_CATALOG,...GOTHAM_WARDROBE,...FURNITURE_SETS,...ELECTRONICS_CATALOG,...ARCADE_DECOR,...GOTHAM_RELICS].flatMap(set=>set.items);
  const indexed=new Map(allItems.map(item=>[item.id,item]));
  let found=new Set();
  try{
    const saved=JSON.parse(localStorage.getItem(discoveryKey)??'[]');
    if(Array.isArray(saved))found=new Set(saved.filter(id=>indexed.has(id)));
  }catch{}
  function updateCount(){journalButton.textContent='Finds '+found.size+'/'+indexed.size;}
  function record(item){
    if(found.has(item.id))return;
    found.add(item.id);
    try{localStorage.setItem(discoveryKey,JSON.stringify([...found]));}catch{}
    updateCount();
  }
  updateCount();
  const journal=document.createElement('dialog');
  journal.id='gotham-finds';
  journal.style.cssText='max-width:min(82vw,31rem);max-height:74vh;color:#f4ebd8;background:#22353c;border:1px solid #ad8d5a;border-radius:10px;padding:18px;font:15px system-ui;overflow:auto';
  journal.setAttribute('aria-label','Gotham Finds');
  const title=document.createElement('h2');title.textContent='Gotham Finds';
  const savedList=document.createElement('ul');savedList.style.paddingLeft='1.3em';
  const closeJournal=document.createElement('button');closeJournal.textContent='Close';
  closeJournal.onclick=()=>journal.close();
  journal.append(title,closeJournal,savedList);document.body.append(journal);
  journalButton.onclick=()=>{
    savedList.replaceChildren();
    for(const item of allItems.filter(item=>found.has(item.id))){
      const row=document.createElement('li');
      row.textContent=item.name;
      savedList.append(row);
    }
    if(!found.size){const row=document.createElement('li');row.textContent='Inspect or try a find to record it here.';savedList.append(row);}
    if(!journal.open)journal.showModal();
  };

  const inspectUI=document.createElement('div');
  inspectUI.hidden=true;
  inspectUI.style.cssText='position:absolute;inset:0;z-index:35;touch-action:none;color:white;user-select:none';
  const inspectBar=document.createElement('div');
  inspectBar.style.cssText='position:absolute;left:10px;right:10px;top:max(14px,env(safe-area-inset-top));display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px;background:#22353c;border:1px solid #ad8d5a;border-radius:9px;font:14px system-ui';
  const inspectTitle=document.createElement('strong');inspectTitle.style.flex='1 1 160px';
  const inspectTurn=document.createElement('button');inspectTurn.textContent='Turn';
  const inspectClose=document.createElement('button');inspectClose.textContent='Close';
  for(const b of [inspectTurn,inspectClose])b.style.cssText='padding:8px;border:1px solid #9c8b73;border-radius:6px;background:#334850;color:white';
  const inspectNear=document.createElement('button'),inspectFar=document.createElement('button');
  inspectNear.textContent='+';inspectNear.setAttribute('aria-label','Zoom in');
  inspectFar.textContent='−';inspectFar.setAttribute('aria-label','Zoom out');
  for(const button of [inspectNear,inspectFar])button.style.cssText=inspectTurn.style.cssText;
  inspectBar.append(inspectTitle,inspectTurn,inspectNear,inspectFar,inspectClose);inspectUI.append(inspectBar);document.body.append(inspectUI);
  function endInspection(){
    if(!inspection)return;
    scene.activeCamera=inspection.previous;
    inspection.camera.dispose();
    inspection.platform?.dispose();
    for(const surface of inspection.surfaces??[])surface.dispose();
    inspection=null;inspectUI.hidden=true;
  }
  function inspect(item){
    if(!item||inspection)return;
    const visible=item.meshes.filter(mesh=>mesh.isEnabled());
    if(!visible.length)return;
    const min=new B.Vector3(Infinity,Infinity,Infinity);
    const max=new B.Vector3(-Infinity,-Infinity,-Infinity);
    for(const mesh of visible){
      mesh.computeWorldMatrix(true);
      const box=mesh.getBoundingInfo().boundingBox;
      min.minimizeInPlace(box.minimumWorld);max.maximizeInPlace(box.maximumWorld);
    }
    const target=B.Vector3.Center(min,max);
    const size=B.Vector3.Distance(min,max);
    const car=item.kind==='motorcar';
    const museum=car||item.kind==='relic';
    const engine=scene.getEngine();
    const aspect=engine.getRenderWidth()/engine.getRenderHeight();
    const radius=Math.max(.27,size*(car?Math.max(1.84,1.34/Math.max(.34,aspect)):item.kind==='relic'?2.06:2.65));
    const camera=new B.ArcRotateCamera('Finds inspection',car?1.06:Math.PI/2,
      car?1.20:item.kind==='clothing'?1.00:1.31,radius,target,scene);
    camera.minZ=.016;camera.fov=.53;
    camera.lowerRadiusLimit=Math.max(.14,radius*.46);camera.upperRadiusLimit=radius*1.8;
    const previous=scene.activeCamera;
    scene.activeCamera=camera;
    inspection={camera,previous};
    if(museum){
      const mask=0x10000000;
      camera.layerMask=mask;
      const stage=new B.TransformNode('Find inspection dais',scene);
      stage.position.set(target.x,min.y-.012,target.z);
      const width=car?5.62:Math.max(max.x-min.x,max.z-min.z)*1.37;
      const thickness=car?.13:width*.082;
      const makeup=[
        [width,thickness,-thickness*.60,'#34414b'],
        [width*1.004,thickness*.17,-thickness*.46,'#b08c59'],
        [width*.995,thickness*.155,-thickness*.11,'#4a555d'],
      ];
      const surfaces=makeup.map(([diameter,height,y,color],i)=>{
        const mesh=B.MeshBuilder.CreateCylinder('Motorcar dais layer '+i,{diameter,height,tessellation:74},scene);
        mesh.parent=stage;mesh.position.y=y;mesh.layerMask=mask;mesh.isPickable=false;
        const material=new B.StandardMaterial('Private motorcar dais '+i,scene);
        material.diffuseColor=B.Color3.FromHexString(color);material.specularColor.set(.07,.07,.07);
        mesh.material=material;
        return material;
      });
      Object.assign(inspection,{platform:stage,surfaces});
    }
    inspectTitle.textContent=item.name+' · '+(item.boxed?'Boxed':item.kind==='clothing'?(item.messy?'Loose fold':'Neatly folded'):(item.condition==='Boxed'?'Unboxed':item.condition??'Loose'));
    inspectUI.hidden=false;
    record(item);
  }
  inspectButton.onclick=()=>inspect(inspectedCandidate);
  inspectClose.onclick=endInspection;
  inspectTurn.onclick=()=>{if(inspection)inspection.camera.alpha+=Math.PI/2;};
  const zoomInspection=scale=>{
    const camera=inspection?.camera;
    if(camera)camera.radius=B.Scalar.Clamp(camera.radius*scale,camera.lowerRadiusLimit,camera.upperRadiusLimit);
  };
  inspectNear.onclick=()=>zoomInspection(.81);
  inspectFar.onclick=()=>zoomInspection(1.24);
  inspectUI.addEventListener('wheel',event=>{
    if(!inspection||inspectBar.contains(event.target))return;
    event.preventDefault();zoomInspection(event.deltaY>0?1.12:.89);
  },{passive:false});
  let drag=null;
  inspectUI.addEventListener('pointerdown',event=>{
    if(!inspection||inspectBar.contains(event.target))return;
    drag={x:event.clientX,y:event.clientY,id:event.pointerId};
    inspectUI.setPointerCapture(event.pointerId);
  });
  inspectUI.addEventListener('pointermove',event=>{
    if(!inspection||drag?.id!==event.pointerId)return;
    inspection.camera.alpha-=(event.clientX-drag.x)*.018;
    inspection.camera.beta=B.Scalar.Clamp(inspection.camera.beta-(event.clientY-drag.y)*.015,.15,2.6);
    drag={x:event.clientX,y:event.clientY,id:event.pointerId};
  });
  for(const type of ['pointerup','pointercancel'])inspectUI.addEventListener(type,()=>{drag=null;});
  addEventListener('keydown',event=>{
    if(!inspection)return;
    if(event.key==='Escape'){event.preventDefault();endInspection();}
    else if(event.key==='ArrowLeft'||event.key==='ArrowRight')inspection.camera.alpha+=event.key==='ArrowLeft'?-.25:.25;
    else return;
    event.stopImmediatePropagation();
  },true);

  function updateFeature(item){
    const amount=item.featureAmount;
    for(const key of ['locket','clasp']){
      const part=item.features?.[key];
      if(!part)continue;
      const angle=amount*(key==='locket'?-2.15:1.10);
      part.node.rotationQuaternion=part.rest.multiply(B.Quaternion.FromEulerAngles(key==='clasp'?angle:0,key==='locket'?angle:0,0));
    }
  }
  function toggleFeature(item){
    record(item);
    if(item.boxed){
      item.boxed=false;openedPackages.add(item.id);item.features.box.node.setEnabled(false);usable=null;toyUse.hidden=true;
      item.anchor.position.y+=item.place.y+.009-groundOffset(item,true);
      return;
    }
    if(item.features.stand){
      const stand=item.features.stand.node;
      const mounted=!stand.isEnabled();stand.setEnabled(mounted);
      item.prop.position.y=mounted?.014:0;
      if(item.state==='floor')item.anchor.position.y+=.012-groundOffset(item,true);
      return;
    }
    item.featureTarget=item.featureTarget===1?0:1;
    featured.add(item);
  }
  function useToy(){
    if(usable?.kind==='cutieCard'){CUTIE_CARDS.inspect(usable);return;}
    const item=usable;
    if(storage.active)return;
    if(!active||paused||!item||inspection||journal.open)return;
    if(['relic','motorcar'].includes(item.kind)){inspect(item);return;}
    if(item.boxed||item.features?.locket||item.features?.clasp||item.kind==='figure'){
      toggleFeature(item);return;
    }
    if(item.kind==='electronic'){
      record(item);
      electronics.interact(item);
      return;
    }
    if(item.kind==='wallDecor'&&item.form==='light'){
      toggleWallLight(item);
      return;
    }
    if(item.kind==='storage'){
      if(item.rug){
        if(item===held)release('unroll');
        else if(item.state==='floor'){
          item.laidFlat=!item.laidFlat;
          setFurnitureRug(item.prop,item.laidFlat);
          item.anchor.position.y+=.012-groundOffset(item,true);
          usable=null;
        }
      }else if(item!==held&&item.compartments.length)storage.show(item);
      return;
    }
    if(item.kind==='clothing'){
      if(item===held)wearClothing(item);
      return;
    }
    if(!playroom.canUse(item,item===held))return;
    record(item);
    if(item.action==='bounce')release('throw');
    else if(item.shape==='water')waterToy('use');
    else playroom.interact(item);
  }
  toyUse.onclick=useToy;
  addEventListener('keydown',event=>{
    if(!active||inspection||journal.open||storage.active||document.getElementById('media-drive')?.open||event.repeat||event.target?.tagName==='SELECT')return;
    if(!held)return;
    if(event.code==='KeyT')release('throw');
    if(event.code==='KeyY')release('drop');
  });
  function message(text){status.textContent=text;status.hidden=!text;}

  function tier(parent,name,diameter,height,y,material){
    const model=B.MeshBuilder.CreateCylinder(name,{diameter,height,tessellation:18},scene);
    model.parent=parent;
    model.position.y=y;
    model.material=material;
    model.isPickable=false;
    return model;
  }

  const places=Array.from({length:9},(_,index)=>{
    const row=Math.floor(index/3),column=index%3;
    const stand=new B.TransformNode('Collectible plinth '+(index+1),scene);
    stand.parent=gallery;
    stand.position.set(2.25+column*2.35,0,-3.3-row*2.85);
    stands.push(stand.position);
    const y=row===0?1.08:.92;
    tier(stand,'Metal plinth foot',.94,.075,.038,palette.brass);
    tier(stand,'Plinth body',.85,y-.127,(y-.127)/2+.075,palette.base);
    tier(stand,'Brass edging',1.04,.040,y-.036,palette.brass);
    tier(stand,'Display pad',1.02,.032,y-.012,[palette.pads,palette.plush,palette.figure][row]);
    const wall=B.MeshBuilder.CreateBox('Gallery mounting panel',{width:.94,height:1.12,depth:.11},scene);
    wall.parent=stand;
    wall.position.set(0,y+.50,-.142);
    wall.material=palette.base;wall.isPickable=false;wall.setEnabled(false);
    return {stand,y,label:null,wall};
  });

  const playroom=createPlayroomToys(B,scene,island,actor,places);
  const toyScale=.9;
  function updateLights(){
    const visible=[...items,...worn.values()];
    fill.includedOnlyMeshes=[...new Set(visible.flatMap(item=>item.meshes))];
    fill.setEnabled(fill.includedOnlyMeshes.length>0);
  }
  function controls(){
    carryControls.hidden=!active||!held;
    toyThrow.hidden=['toy','storage','electronic','wallDecor','gameMedia'].includes(held?.kind);
    wornControls.hidden=worn.size===0;
    toolbar.hidden=!active&&worn.size===0;
    selector.closest('label').hidden=!active;
    wornControls.replaceChildren();
    for(const [slot,item] of worn){
      const b=document.createElement('button');
      b.type='button';
      b.textContent='Remove '+slot;
      b.title=item.name;
      b.onclick=()=>unequip(slot);
      wornControls.append(b);
      if(item.features?.locket||item.features?.clasp){
        const open=document.createElement('button');open.type='button';
        open.textContent=item.features.locket?'Locket':'Clasp';
        open.onclick=()=>toggleFeature(item);wornControls.append(open);
      }
    }
  }

  const foldedProfile={shirt:[1.08,.91],pants:[.83,1.15],dress:[.99,1.08],costume:[1.06,1.03]};
  function clothingForm(item,messy){
    if(!item.clothParts)return;
    item.messy=messy;
    const {folded,foldRest}=item.clothParts;
    if(folded&&foldRest){
      const [width,length]=foldedProfile[item.slot]??[1,1];
      folded.scaling.set(foldRest.x*width,foldRest.y,foldRest.z*length);
    }
    item.clothParts.folded?.setEnabled(!messy);
    item.clothParts.messy?.setEnabled(messy);
  }

  function display(item){
    if(item.earParts)for(const part of item.earParts)part.node.position.copyFrom(part.rest);
    item.anchor.setEnabled(true);
    item.anchor.parent=item.place.stand;
    item.anchor.position.set(0,item.place.y+.014,0);
    item.anchor.scaling.setAll(item.kind==='jewelry'?
      {necklace:1.9,earrings:5.1,bracelet:4.8}[item.slot]:item.kind==='toy'?toyScale:item.kind==='clothing'?1.12:item.kind==='plush'?1.27:1.8);
    item.anchor.rotationQuaternion=null;
    item.anchor.rotation.set(item.kind==='jewelry'&&item.slot!=='bracelet'?-Math.PI/2:0,0,0);
    if(item.kind==='jewelry'){
      item.anchor.computeWorldMatrix(true);
      for(const mesh of item.meshes)mesh.computeWorldMatrix(true);
      const bottom=Math.min(...item.meshes.map(mesh=>mesh.getBoundingInfo().boundingBox.minimumWorld.y));
      item.anchor.position.y+=item.place.y+.007-bottom;
    }
    if(item.kind==='clothing')clothingForm(item,item.messy);
    if(item.kind==='storage'){
      if(item.storageOpenings)storage.restore(item);
      item.anchor.scaling.setAll(Math.min(.96,.91/item.size[0],1.12/item.size[1],.85/item.size[2]));
      if(item.rug){
        item.laidFlat=false;
        setFurnitureRug(item.prop,false);
      }
    }
    if(item.kind==='relic')item.anchor.scaling.setAll(Math.min(2.6,.74/item.size[0],.84/item.size[1],.72/item.size[2]));
    if(item.kind==='motorcar'){
      item.anchor.parent=gallery;
      item.anchor.position.set(4.4,.026,-3.5);
      item.anchor.rotation.set(0,-.62,0);
      item.anchor.scaling.setAll(1);
    }
    if(item.kind==='gameMedia')item.anchor.scaling.setAll(item.platform==='handheld'?2.9:2.3);
    if(item.kind==='wallDecor'){
      const scale=Math.min(1.18,.862/item.size[0],.98/item.size[1]);
      item.anchor.scaling.setAll(scale);
      item.anchor.position.set(0,item.place.y+.48-item.size[1]*scale*.48,-.09+.42*item.size[2]*scale);
    }
    if(item.kind==='electronic')item.anchor.scaling.setAll(Math.min(item.size[0]<.25?1.55:1.16,.88/item.size[0],.85/item.size[1]));
    if(item.kind==='toy'||item.kind==='clothing'||item.kind==='storage'||item.kind==='electronic'||item.kind==='gameMedia')item.anchor.position.y+=item.place.y+.009-groundOffset(item,true);
    resetPose(item);
    playroom.reset(item);
    item.state='display';
  }
  function resetPose(item){
    for(const joint of item.joints){
      joint.angleX=joint.angleZ=joint.speedX=joint.speedZ=0;
      joint.node.rotationQuaternion=joint.rest;
    }
  }

  function addLabel(place,name){
    place.label?.dispose();
    const label=citySignFace(B,scene,name,.86,.116,'#eee1bf','collectible item');
    label.position.set(0,place.y-.18,.438);
    label.rotation.y=Math.PI;
    label.parent=place.stand;
    label.isPickable=false;
    place.label=label;
  }

  function disposeItems(discarded){
    const retained=new Set([...worn.values()].flatMap(item=>item.meshes.map(mesh=>mesh.material)));
    for(const item of discarded){
      if(item.kind==='electronic')electronics.dispose(item);
      item.wallLight?.dispose();
    }
    const materials=new Set(discarded.filter(item=>item.shape!=='water'&&item.kind!=='cutieCard')
      .flatMap(item=>item.meshes.filter(mesh=>!mesh.metadata?.gothamPrint).map(mesh=>mesh.material)));
    for(const item of discarded){featured.delete(item);item.anchor.dispose();}
    for(const material of materials)if(material&&!retained.has(material))material.dispose();
  }

  async function selectPage(index) {
    if(!Number.isInteger(index)||index<0||index>motorcarPage||index===page)return;
    endInspection();
    storage.close();
    selector.value=String(index);
    const serial=++loadSerial;
    page=index;
    if(held?.shape==='water')waterToy('release');
    held=null;
    usable=null;cardUse=null;selectedCard=null;
    inspectedCandidate=null;
    inspectButton.hidden=true;
    toyUse.hidden=true;
    flying.clear();
    disposeItems(items.filter(item=>item.state!=='worn'));
    for(const place of places){place.label?.dispose();place.label=null;place.wall.setEnabled(false);}
    items=[];
    gallery.setEnabled(index!==5);
    playroom.clear();
    controls();
    updateLights();
    if(index===5){
      original??=createLootShowcase(B,scene,island,true);
      original.setActive(active);
      message('Original display');
      return;
    }
    original?.setActive(false);
    if(index>=cardPage&&index<relicStart){
      const first=(index-cardPage)*6;
      for(const [i,place] of places.entries()){
        const pair=CUTIE_CARDS.variants.slice((first+i)*2,(first+i)*2+2);
        place.stand.setEnabled(i<6&&pair.length===2);
        if(i>=6||!pair.length)continue;
        for(const [j,card] of pair.entries()){
          if(takenSamples.has(card.id))continue;
          const anchor=CUTIE_CARDS.model(B,scene,card,place.stand);
          anchor.position.set(j===0?-.19:.19,place.y+.069,-.05);
          anchor.scaling.setAll(2.7);
          anchor.rotation.set(-.32,Math.PI,0);
          items.push({...card,anchor,place,meshes:anchor.getChildMeshes(),joints:[],state:'display'});
        }
        addLabel(place,pair[0].name);
      }
      updateLights();
      message('');
      return;
    }
    message(index===motorcarPage?'Bringing out the motorcar…':index>=relicStart?'Unpacking the relics…':index>=wallStart?'Loading wall décor…':index>=arcadeStart?'Loading cartridges…':index>=electronicsStart?'Loading electronics…':index>=storageStart?'Loading furniture…':index>=10?'Loading Gotham wardrobe…':index>=6?'Loading playroom toys…':'Loading collectibles…');
    const set=index>=relicStart?GOTHAM_RELICS[index-relicStart]:index>=arcadeStart?ARCADE_DECOR[index-arcadeStart]:index>=electronicsStart?ELECTRONICS_CATALOG[index-electronicsStart]:index>=storageStart?FURNITURE_SETS[index-storageStart]:index>=10?GOTHAM_WARDROBE[index-10]:index>=6?PLAYROOM_CATALOG[index-6]:INTERACTIVE_LOOT_CATALOG[index];
    for(const [i,place] of places.entries()){
      place.stand.setEnabled(index!==motorcarPage&&i<set.items.length);
      place.wall.setEnabled(index>=wallStart&&index<cardPage&&i<set.items.length);
    }
    let result;
    try {
      if(index>=10&&index<storageStart)await loadGothamFits(set.items);
      if(serial!==loadSerial)return;
      const split=set.path.lastIndexOf('/')+1;
      result=await B.SceneLoader.ImportMeshAsync('',set.path.slice(0,split),set.path.slice(split),scene);
      const imported=[...new Set([...result.transformNodes,...result.meshes])];
      const gltfRoot=result.meshes[0];
      if(serial!==loadSerial){
        const materials=new Set(result.meshes.map(mesh=>mesh.material));
        gltfRoot.dispose();
        for(const material of materials)material?.dispose();
        return;
      }
      for (const [position,entry] of set.items.entries()){
        const definition=index>=storageStart&&index<electronicsStart?{...entry,kind:'storage'}:entry;
        const place=places[position];
        const equipped=[...worn.values()].find(item=>item.id===definition.id);
        const prop=imported.find(node=>node.name==='prop-'+definition.id);
        if(!prop&&definition.shape!=='water')throw Error('Missing collectible '+definition.id);
        addLabel(place,definition.name);
        if(definition.shape==='water'){
          const anchor=new B.TransformNode(definition.name+' collectible',scene);
          anchor.parent=place.stand;
          anchor.position.set(0,place.y+.10,0);
          const displayMesh=waterToy('display',anchor,toyScale);
          const meshes=displayMesh?[displayMesh]:[];
          const item={...definition,anchor,meshes,place,joints:[],state:'display'};
          display(item);
          items.push(item);
          anchor.metadata={collectible:definition.id,kind:'toy'};
          continue;
        }
        if(equipped){
          equipped.place=place;
          items.push(equipped);
          continue;
        }
        const anchor=new B.TransformNode(definition.name+' collectible',scene);
        const conversion=new B.TransformNode('glTF axes',scene);
        conversion.parent=anchor;
        conversion.scaling.copyFrom(gltfRoot.scaling);
        conversion.rotationQuaternion=gltfRoot.rotationQuaternion?.clone()??null;
        if(!conversion.rotationQuaternion)conversion.rotation.copyFrom(gltfRoot.rotation);
        prop.parent=conversion;
        const meshes=prop.getChildMeshes().filter(mesh=>mesh.getTotalVertices()>0);
        for(const mesh of meshes){
          if(['relic','motorcar'].includes(definition.kind))mesh.layerMask|=0x10000000;
          mesh.isPickable=false;
          mesh.metadata={...mesh.metadata,interactiveCollectible:true};
        }
        const joints=prop.getChildTransformNodes().filter(node=>node.name.startsWith('joint.')).map(node=>({
          node,rest:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation),
          angleX:0,angleZ:0,speedX:0,speedZ:0,
        }));
        const earParts=definition.slot==='earrings'?prop.getChildTransformNodes().filter(node=>node.name.startsWith('ear.')).map(node=>({node,rest:node.position.clone(),rotation:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation)})):null;
        const nodes=prop.getChildTransformNodes();
        const features={};
        for(const node of nodes){
          const name=/^(?:feature\.(locket|clasp|stand)|condition\.(box))(?:\.\d+)?$/.exec(node.name);
          if(name)features[name[1]??name[2]]={node,rest:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation)};
        }
        const boxed=!!features.box&&definition.condition==='Boxed'&&!openedPackages.has(definition.id);
        features.box?.node.setEnabled(boxed);
        features.stand?.node.setEnabled(definition.kind==='figure'&&!boxed);
        const grip=nodes.find(node=>/^grip(?:\.\d+)?$/.test(node.name));
        const clothParts=definition.kind==='clothing'?{
          folded:nodes.find(node=>/^folded(?:\.\d+)?$/.test(node.name)),
          messy:nodes.find(node=>/^messy(?:\.\d+)?$/.test(node.name)),
        }:null;
        if(clothParts?.folded)clothParts.foldRest=clothParts.folded.scaling.clone();
        const item={...definition,anchor,prop,meshes,place,joints,earParts,grip,clothParts,features,boxed,featureAmount:0,featureTarget:0,state:'display',
          velocity:B.Vector3.Zero(),spin:B.Vector3.Zero(),bodyCenter:new B.Vector3(0,definition.kind==='plush'?.177:.138,0),
          yaw:0,tilt:0,roll:0,age:0,bounces:0,settle:null};
        anchor.metadata={collectible:item.id,kind:item.kind};
        polishGothamProp(item.meshes);
        if(item.kind==='wallDecor'){
          const print=applyGothamWallPrint(B,scene,item.anchor,item);
          if(print)item.meshes.push(print);
        }
        playroom.prepare(item);
        if(item.kind==='electronic'){
          item.condition={
            'electronic-tv-portable':'Damaged',
            'electronic-game-pier':'Damaged',
            'electronic-radio':'Used',
          }[item.id]??item.condition??'Good';
          electronics.prepare(item);
        }
        display(item);
        if(item.kind==='gameMedia'&&ownsGame(item.id)){item.state='unlocked';item.anchor.setEnabled(false);}
        if(item.kind==='storage'){
          item.storageOpenings=storageOpeningController(B,item.prop,item);
          item.storageSamples=[];
          storage.restore(item);
        }
        items.push(item);
      }
      gltfRoot.dispose();
      message('');
    } catch(error){
      if(serial===loadSerial)message('Could not load this display');
      console.error('Collectible gallery',error);
    }
    updateLights();
  }

  function point(name){
    const joint=getCharacter()?.joint(name);
    return joint?.computeWorldMatrix(true).getTranslation()??null;
  }
  function direction(){
    return new B.Vector3(Math.sin(actor.rotation.y),0,Math.cos(actor.rotation.y));
  }
  function groundedPoint(){
    const forward=direction();
    const target=actor.position.add(forward.scale(.86));
    target.x=B.Scalar.Clamp(target.x,-13.2,13.2);
    target.z=B.Scalar.Clamp(target.z,-13.2,13.2);
    if(stands.some(stand=>Math.hypot(stand.x-target.x,stand.z-target.z)<.60)){
      target.x=actor.position.x-forward.z*.53;
      target.z=actor.position.z+forward.x*.53;
    }
    target.y=.015;
    return target;
  }
  function wear(item){
    if(!point(item.slot==='bracelet'?'Hand.L':'Head'))return;
    if(worn.has(item.slot))unequip(item.slot);
    item.state='worn';
    item.anchor.parent=carriedProps;
    item.anchor.scaling.setAll(item.slot==='bracelet'?1.16:item.slot==='earrings'?1.37:1);
    worn.set(item.slot,item);
    controls();
    updateLights();
    updateWearables();
  }
  function unequip(slot){
    const item=worn.get(slot);
    if(!item)return;
    worn.delete(slot);
    if(item.kind==='clothing'){
      fits.get(slot)?.dispose();
      fits.delete(slot);
      clothingForm(item,false);
    }
    if(items.includes(item))display(item);
    else disposeItems([item]);
    updateUnderlayers();
    updateLights();
    controls();
  }

  function updateUnderlayers(){
    const full=fits.has('dress')||fits.has('costume');
    const upper=!full&&!fits.has('shirt'), lower=!full&&!fits.has('pants');
    const shirt=worn.get('shirt');
    fits.get('pants')?.setShirtHem?.(gothamShirtHem(shirt));
    const swim=fits.get('swimwear');
    swim?.showLayers(upper,lower);
    const tailoredTop=fits.get('dress')?.tailored||fits.get('shirt')?.tailored||fits.get('costume')?.tailored;
    const showTop=!tailoredTop&&!(upper&&swim);
    const showShorts=!fits.has('pants')&&!fits.has('costume')&&!fits.get('dress')?.tailored&&!(lower&&swim);
    getCharacter()?.showGothamCoverage?.(showTop,showShorts);
  }

  function wearClothing(item){
    const character=getCharacter();
    if(character?.outfitLocked){message('Midnight Carnival is fixed for this fitting test');return;}
    const fit=character?.fitGotham?.(item);
    if(!fit?.count){
      fit?.dispose();
      message('The outfit needs a loaded player model');
      return;
    }
    const conflicts=item.slot==='dress'||item.slot==='costume'?['shirt','pants','dress','costume']:
      ['shoes','swimwear'].includes(item.slot)?[item.slot]:[item.slot,'dress','costume'];
    for(const slot of conflicts)if(worn.has(slot))unequip(slot);
    held=null;
    item.state='worn';
    item.anchor.setEnabled(false);
    item.anchor.parent=carriedProps;
    worn.set(item.slot,item);
    fits.set(item.slot,fit);
    fittedCharacter=character;
    fit.update(character);
    updateUnderlayers();
    updateLights();
    controls();
  }

  const lastWearPosition=actor.position.clone();
  function updateWearables(){
    const character=getCharacter();
    if(character!==fittedCharacter){
      for(const fit of fits.values())fit.dispose();
      fits.clear();
      fittedCharacter=character;
      for(const [slot,item] of worn)if(item.kind==='clothing'){
        const fit=character?.fitGotham?.(item);
        if(fit?.count)fits.set(slot,fit);
        else fit?.dispose();
      }
      updateUnderlayers();
    }
    for(const [slot,item] of worn){
      if(item.kind==='clothing'){
        fits.get(slot)?.update(character);
        continue;
      }
      const forward=direction();
      const head=slot==='bracelet'?null:point('Head');
      const neck=slot==='necklace'?point('Neck'):null;
      if(slot==='bracelet'){
        const hand=point('Hand.L'), elbow=point('Forearm.L');
        if(!hand||!elbow)continue;
        const arm=hand.subtract(elbow).normalize();
        const up=B.Vector3.Up(), dot=B.Scalar.Clamp(B.Vector3.Dot(up,arm),-1,1);
        const axis=B.Vector3.Cross(up,arm);
        const rotation=B.Quaternion.RotationAxis(axis.lengthSquared()>.0001?axis.normalize():B.Vector3.Right(),Math.acos(dot));
        const ringCenter=.125*item.prop.scaling.y*item.anchor.scaling.y;
        item.anchor.position.copyFrom(hand.subtract(arm.scale(.013+ringCenter)));
        item.anchor.rotationQuaternion=rotation;
      }else if(head){
        item.anchor.rotationQuaternion=null;
        item.anchor.rotation.set(0,actor.rotation.y,0);
        if(slot==='earrings'){
          // The finding sits at the lobe. Its forward offset keeps the drop clear of the pigtails.
          const t=performance.now()*.009;
          const movement=Math.min(.27,actor.position.subtract(lastWearPosition).length()*4);
          for(const part of item.earParts){
            part.node.position.x=Math.sign(part.rest.x)*1.41;
            part.node.rotationQuaternion=part.rotation.multiply(B.Quaternion.FromEulerAngles(
              Math.sin(t)*(.036+movement),0,Math.cos(t*.75)*.034*Math.sign(part.rest.x),
            ));
          }
          item.anchor.position.copyFrom(head.add(new B.Vector3(0,.036,0)).add(forward.scale(.077)));
        }else{
          const collar=neck??head;
          item.anchor.position.copyFrom(collar.add(new B.Vector3(0,-.184,0)).add(forward.scale(.025)));
        }
      }
      item.anchor.setEnabled(true);
    }
    lastWearPosition.copyFrom(actor.position);
  }

  function toggleWallLight(item){
    if(!item.wallLight){
      const light=new B.PointLight(item.name+' bulb',new B.Vector3(0,item.size[1]*.61,.10),scene);
      light.parent=item.anchor;light.diffuse=B.Color3.FromHexString(item.accent);
      light.range=3;light.intensity=.80;item.wallLight=light;
      item.wallOn=true;
    }else item.wallOn=!item.wallOn;
    item.wallLight.setEnabled(item.wallOn);
  }

  function pick(item){
    if(inspection||journal.open)return;
    if(item.boxed){toggleFeature(item);return;}
    record(item);
    if(item.kind==='gameMedia'){
      unlockGame(item);
      item.state='unlocked';item.anchor.setEnabled(false);
      message(item.name+' unlocked');
      return;
    }
    if(item.features?.stand){
      item.features.stand.node.setEnabled(false);
      item.prop.position.y=0;
    }
    if(item.kind==='jewelry'){wear(item);return;}
    if(item.shape==='water'&&!waterToy('hold'))return;
    if(item.kind==='toy')playroom.remove(item);
    held=item;
    held.state='held';
    held.anchor.parent=carriedProps;
    held.anchor.scaling.setAll(item.kind==='toy'?toyScale:1);
    held.yaw=actor.rotation.y;
    held.tilt=0;
    held.roll=0;
    held.anchor.rotationQuaternion=null;
    held.anchor.position.copyFrom(actor.position);
    if(item.shape==='water')item.anchor.setEnabled(false);
    else if(item.kind==='storage'){
      if(item.rug){item.laidFlat=false;setFurnitureRug(item.prop,false);}
      for(const move of item.storageOpenings)move(false);
      for(const sample of item.storageSamples)sample?.setEnabled(false);
      poseFurniture(item.anchor,item);
    }else if(bulky(held))poseFurniture(held.anchor,held);
    else alignGrip(held,.21,.11);
    previousActor.copyFrom(actor.position);
    previousMotion.setAll(0);
    controls();
  }
  function alignGrip(item,tilt,roll){
    let nozzleOffset=null;
    if(item.shape==='bubble'&&playroom.blowing(item)&&item.grip){
      const nozzle=item.toyNodes?.find(part=>part.node.name.startsWith('toy-nozzle'))?.node;
      if(nozzle)nozzleOffset=nozzle.computeWorldMatrix(true).getTranslation().subtract(item.grip.computeWorldMatrix(true).getTranslation());
    }
    const gripStyle=item.kind==='toy'?item.shape:item.kind==='plush'?'soft':
      item.kind==='electronic'&&['phone','handheld'].includes(item.form)?'edge':item.kind==='figure'?'figure':null;
    const binding=getCarryGrip(gripStyle,nozzleOffset);
    if(!binding)return;
    const {hand,palm}=binding;
    const world=hand.computeWorldMatrix(true);
    const inverse=world.clone().invert();
    const handSize=new B.Vector3(), handTurn=B.Quaternion.Identity();
    world.decompose(handSize,handTurn);
    if(item.anchor.parent!==hand)item.anchor.setParent(hand);
    const scale=item.kind==='toy'?toyScale:1;
    item.anchor.scaling.set(scale/handSize.x,scale/handSize.y,scale/handSize.z);
    const frontScreen=item.kind==='electronic'&&['tv','phone','handheld'].includes(item.form);
    const upright=item.kind==='electronic'?B.Quaternion.FromEulerAngles(frontScreen?-.09:.05,actor.rotation.y+(frontScreen?Math.PI:.28),.02):item.kind==='toy'?
      B.Quaternion.FromEulerAngles(.06+tilt*.27,actor.rotation.y+.20,roll*.30):
      B.Quaternion.FromEulerAngles(item.kind==='plush'?-.37+tilt*.48:tilt,actor.rotation.y,item.kind==='plush'?-.48+roll*.47:roll);
    item.anchor.rotationQuaternion=handTurn.conjugate().multiply(upright);
    item.anchor.computeWorldMatrix(true);
    const localPalm=B.Vector3.TransformCoordinates(palm,inverse);
    const fallback=item.size?new B.Vector3(item.kind==='plush'?item.size[0]*.23:0,
      item.size[1]*(item.kind==='plush'?.62:.53),item.size[2]*.08):B.Vector3.Zero();
    const gripWorld=item.grip?item.grip.computeWorldMatrix(true).getTranslation():
      B.Vector3.TransformCoordinates(fallback,item.anchor.getWorldMatrix());
    const localGrip=B.Vector3.TransformCoordinates(gripWorld,inverse);
    item.anchor.position.addInPlace(localPalm.subtract(localGrip));
    item.anchor.computeWorldMatrix(true);
  }

  function groundOffset(item,exact=false){
    let low=Infinity;
    for(const mesh of item.meshes){
      if(!mesh.isEnabled())continue;
      const matrix=mesh.computeWorldMatrix(true);
      if(!exact){
        low=Math.min(low,mesh.getBoundingInfo().boundingBox.minimumWorld.y);
        continue;
      }
      const vertices=mesh.getVerticesData(B.VertexBuffer.PositionKind);
      if(!vertices)continue;
      // Transform only the height component when finding the natural floor contact.
      const m=matrix.m;
      for(let i=0;i<vertices.length;i+=3)low=Math.min(low,m[1]*vertices[i]+m[5]*vertices[i+1]+m[9]*vertices[i+2]+m[13]);
    }
    return Number.isFinite(low)?low:item.anchor.position.y;
  }

  function rotateAroundBody(item,tilt,yaw,roll){
    const center=B.Vector3.TransformCoordinates(item.bodyCenter,item.anchor.computeWorldMatrix(true));
    item.anchor.rotation.set(tilt,yaw,roll);
    const next=B.Vector3.TransformCoordinates(item.bodyCenter,item.anchor.computeWorldMatrix(true));
    item.anchor.position.addInPlace(center.subtract(next));
  }

  function playImpact(item, force){
    if(sound?.state!=='running'||force<17)return;
    const start=sound.currentTime;
    const gain=sound.createGain(), thump=sound.createOscillator();
    thump.type=item.kind==='plush'?'sine':'triangle';
    thump.frequency.setValueAtTime(item.kind==='plush'?95:235,start);
    thump.frequency.exponentialRampToValueAtTime(item.kind==='plush'?39:95,start+.077);
    gain.gain.setValueAtTime(Math.min(.12,force*.0018),start);
    gain.gain.exponentialRampToValueAtTime(.001,start+.10);
    thump.connect(gain);
    gain.connect(sound.destination);
    thump.start(start);
    thump.stop(start+.105);
    thump.onended=()=>gain.disconnect();
  }
  function placeCards(){
    const floor=cardCarry.near();
    const stand=places.find(place=>place.stand.isEnabled()&&Math.hypot(
      place.stand.position.x-actor.position.x,place.stand.position.z-actor.position.z)<1.26);
    const point=stand?stand.stand.position.add(new B.Vector3(0,stand.y+.014,.28)):groundedPoint();
    cardCarry.place(point,floor);
  }
  function release(mode){
    if(cardCarry.count){placeCards();return;}
    if(!held)return;
    const item=held;
    if(mode==='throw'&&bulky(item))return;
    if(mode==='throw'&&item.shape==='water')mode='drop';
    if(item.kind==='wallDecor'&&mode==='place'){
      const near=places.filter(place=>place.wall.isEnabled()&&!items.some(other=>other!==item&&other.place===place&&other.state==='display'))
        .sort((a,b)=>B.Vector3.DistanceSquared(actor.position,a.stand.position)-B.Vector3.DistanceSquared(actor.position,b.stand.position))[0];
      if(!near||B.Vector3.DistanceSquared(actor.position,near.stand.position)>5.75){
        message('Move close to an empty mounting panel');return;
      }
      item.place.label?.dispose();item.place.label=null;
      item.place=near;
      addLabel(near,item.name);
      display(item);
      held=null;controls();message('');
      return;
    }
    if(bulky(item)){
      const flat=mode==='unroll';
      const point=furniturePlacement(B,actor,item,flat);
      // Keep furniture beside the podiums when the space directly ahead is occupied.
      const [w,,d]=flat?item.laid:item.size;
      const clearance=Math.min(1.23,Math.hypot(w,d)*.5);
      const yaw=actor.rotation.y+Math.PI;
      const clear=target=>Math.abs(target.x)+clearance<13.75&&Math.abs(target.z)+clearance<13.75&&
        !places.some(({stand})=>stand.isEnabled()&&Math.hypot(stand.position.x-target.x,stand.position.z-target.z)<.44+clearance)&&
        !items.some(other=>other!==item&&other.kind==='storage'&&other.state==='floor'&&
          Math.hypot(other.anchor.position.x-target.x,other.anchor.position.z-target.z)<
            clearance+Math.min(1.23,Math.hypot(other.size[0],(other.laidFlat?other.laid:other.size)[2])*.5));
      const forward=direction();
      const targets=[point,point.add(new B.Vector3(forward.z,0,-forward.x).scale(.86)),point.add(new B.Vector3(-forward.z,0,forward.x).scale(.86))];
      const target=targets.find(clear);
      if(!target){message('Clear some floor space first');return;}
      if(item.rug){item.laidFlat=flat;setFurnitureRug(item.prop,flat);}
      item.anchor.position.set(target.x,.015,target.z);
      item.anchor.rotationQuaternion=null;
      item.anchor.rotation.set(0,yaw,0);
      item.anchor.position.y+=.012-groundOffset(item,true);
      if(item.kind==='storage')storage.restore(item);
      item.state='floor';
      held=null;
      message('');
      controls();
      return;
    }
    held=null;
    if(item.shape==='water'){
      waterToy('release');
      item.anchor.setEnabled(true);
    }
    if(item.kind==='toy')playroom.remove(item);
    item.anchor.setParent(carriedProps);
    if(item.anchor.rotationQuaternion){
      item.anchor.rotation.copyFrom(item.anchor.rotationQuaternion.toEulerAngles());
      item.anchor.rotationQuaternion=null;
    }
    item.anchor.scaling.setAll(item.kind==='toy'?toyScale:1);
    item.yaw=actor.rotation.y;
    if(item.kind==='clothing')clothingForm(item,mode!=='place');
    if((item.kind==='toy'&&item.shape!=='water'||item.kind==='clothing')&&mode!=='place'){
      item.anchor.rotation.set(0,0,0);
      const floor=.012+item.anchor.position.y-groundOffset(item,true);
      playroom.launch(item,mode,floor);
      controls();
      return;
    }
    if(mode==='place'||item.shape==='water'||mode==='drop'&&['electronic','wallDecor'].includes(item.kind)){
      item.state='floor';
      item.anchor.position.copyFrom(groundedPoint());
      const visibleScreen=item.kind==='electronic'&&['tv','phone','handheld'].includes(item.form);
      item.anchor.rotation.set(0,item.yaw+(visibleScreen?Math.PI:0),0);
      resetPose(item);
      item.anchor.position.y+=.012-groundOffset(item,true);
    }else{
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(Audio){sound??=new Audio();if(sound.state==='suspended')sound.resume().catch(()=>{});}
      }catch{}
      item.state='flying';
      item.age=item.bounces=0;
      item.settle=null;
      item.tilt=item.anchor.rotation.x;
      item.roll=item.anchor.rotation.z;
      const forward=direction();
      const strength=mode==='throw'?5.0:.68;
      item.velocity.copyFrom(forward.scale(strength));
      item.velocity.y=mode==='throw'?2.3:-.31;
      item.spin.set(mode==='throw'?5.4:2.3,mode==='throw'?3.8:.44,mode==='throw'?-1.4:-.74);
      flying.add(item);
    }
    controls();
  }

  function articulation(item,dt,drive,impact=0){
    const soft=item.kind==='plush';
    const weight=soft?(item.condition==='Repaired'?1.45:1.19):1;
    for(const [index,joint] of item.joints.entries()){
      const side=index%2===0?1:-1;
      const flex=joint.node.name.includes('forearm')||joint.node.name.includes('shin');
      const spring=soft?23/weight:item.condition==='Play-worn'&&flex?37:56, damping=soft?4.8:8.5;
      joint.speedX+=(drive.x*(flex?.88:.62)*weight+impact*side-joint.angleX*spring-joint.speedX*damping)*dt;
      joint.speedZ+=(drive.z*side*.75-impact*.51-joint.angleZ*spring-joint.speedZ*damping)*dt;
      joint.angleX=B.Scalar.Clamp(joint.angleX+joint.speedX*dt,-(soft?1.25:.95),soft?1.25:.95);
      joint.angleZ=B.Scalar.Clamp(joint.angleZ+joint.speedZ*dt,-(soft?.90:.60),soft?.90:.60);
      joint.node.rotationQuaternion=joint.rest.multiply(B.Quaternion.FromEulerAngles(joint.angleX,0,joint.angleZ));
    }
  }
  function startSettle(item){
    const turn=Math.sin(item.tilt)||1;
    item.settle={elapsed:0,tilt:item.tilt,roll:item.roll,
      flat:Math.atan2(turn,Math.cos(item.tilt))>0?Math.PI/2:-Math.PI/2,
      joints:item.joints.map((joint,index)=>[joint.angleX,joint.angleZ,index%2===0?1:-1])};
    item.velocity.setAll(0);
    item.spin.setAll(0);
  }

  function settleBody(item,dt){
    const pose=item.settle;
    pose.elapsed+=dt;
    const progress=Math.min(1,pose.elapsed/.24);
    const smooth=progress*progress*(3-2*progress);
    const wrappedTilt=Math.atan2(Math.sin(pose.tilt),Math.cos(pose.tilt));
    const wrappedRoll=Math.atan2(Math.sin(pose.roll),Math.cos(pose.roll));
    rotateAroundBody(item,B.Scalar.Lerp(wrappedTilt,pose.flat,smooth),item.yaw,
      B.Scalar.Lerp(wrappedRoll,Math.sign(wrappedRoll||1)*.10,smooth));
    const plush=item.kind==='plush';
    for(const [index,joint] of item.joints.entries()){
      const [x,z,side]=pose.joints[index];
      const bend=joint.node.name.includes('forearm')||joint.node.name.includes('shin');
      const looseX=(bend?.55:.28)*(plush?1.0:.70)*side;
      const looseZ=(index%3===0?-.24:.30)*side;
      joint.angleX=B.Scalar.Lerp(x,Math.abs(x)>.24?x*.64:looseX,smooth);
      joint.angleZ=B.Scalar.Lerp(z,Math.abs(z)>.23?z*.57:looseZ,smooth);
      joint.node.rotationQuaternion=joint.rest.multiply(B.Quaternion.FromEulerAngles(joint.angleX,0,joint.angleZ));
      joint.speedX=joint.speedZ=0;
    }
    item.anchor.position.y+=.009-groundOffset(item,progress===1);
    if(progress===1){
      item.state='floor';
      item.settle=null;
      flying.delete(item);
    }
  }

  function stepBody(item,dt){
    if(item.settle){settleBody(item,dt);return;}
    item.age+=dt;
    item.velocity.y-=9.81*dt;
    item.anchor.position.addInPlace(item.velocity.scale(dt));
    const position=item.anchor.position;
    for(const axis of ['x','z']){
      if(Math.abs(position[axis])>13.65){
        position[axis]=Math.sign(position[axis])*13.65;
        item.velocity[axis]*=-.32;
      }
    }
    let impact=0;
    for(const place of places){
      if(position.y>place.y||position.y<.18)continue;
      const away=new B.Vector3(position.x-place.stand.position.x,0,position.z-place.stand.position.z);
      const distance=away.length();
      if(distance>.56||distance<.001)continue;
      away.scaleInPlace(1/distance);
      const approach=B.Vector3.Dot(item.velocity,away);
      if(approach>=0)continue;
      position.x=place.stand.position.x+away.x*.57;
      position.z=place.stand.position.z+away.z*.57;
      item.velocity.subtractInPlace(away.scale(approach*1.40));
      impact=Math.max(impact,Math.min(-approach*13,48));
    }
    item.yaw+=item.spin.y*dt;
    item.tilt+=item.spin.x*dt;
    item.roll+=item.spin.z*dt;
    rotateAroundBody(item,item.tilt,item.yaw,item.roll);
    const bottom=position.y<.65?groundOffset(item):position.y;
    if(bottom<.014&&item.velocity.y<=0){
      impact=Math.max(impact,Math.min(Math.abs(item.velocity.y)*17,70));
      item.bounces++;
      if(item.bounces===1)playImpact(item,impact);
      position.y+=.014-bottom;
      item.velocity.y=Math.abs(item.velocity.y)*(item.kind==='figure'?.24:.16);
      item.velocity.x*=.44;
      item.velocity.z*=.44;
      item.spin.scaleInPlace(.52);
    }
    articulation(item,dt,new B.Vector3(item.spin.x*7+item.velocity.y*3,0,item.spin.z*9),impact);
    if(item.bounces>2||item.age>2.1)startSettle(item);
  }

  function step(dt,gp){
    updateWearables();
    if(!active){hudPickup=null;return null;}
    const delta=Math.min(dt,.045);
    playroom.step(delta);
    electronics.step(delta);
    for(const item of featured){
      item.featureAmount=B.Scalar.Lerp(item.featureAmount,item.featureTarget,Math.min(1,delta*12));
      updateFeature(item);
      if(Math.abs(item.featureAmount-item.featureTarget)<.004)featured.delete(item);
    }
    if(inspection||journal.open||storage.active){hudPickup=null;return null;}
    if(held?.shape==='water'&&!waterToy('ready'))release('drop');
    if(held){
      const movement=actor.position.subtract(previousActor).scale(1/Math.max(delta,.008));
      const acceleration=movement.subtract(previousMotion);
      const wobble=held.kind==='plush'?1.0:.65;
      if(bulky(held))poseFurniture(held.anchor,held);
      else if(held.shape!=='water')alignGrip(held,.21+.075*movement.length(),.11+acceleration.x*.029);
      articulation(held,delta,new B.Vector3((movement.length()*13+acceleration.z*8)*wobble,0,
        (Math.sin(performance.now()*.013)*movement.length()*10+acceleration.x*9)*wobble));
      previousMotion.copyFrom(movement);
      previousActor.copyFrom(actor.position);
    }
    // Run short airborne substeps so bounce and joint damping are stable on a phone.
    for(const item of flying){
      const slices=Math.max(1,Math.ceil(delta/.012));
      for(let n=0;n<slices&&flying.has(item);n++)stepBody(item,delta/slices);
    }
    const available=items.filter(item=>item.state==='display'||item.state==='floor');
    const heading=direction();
    if(selectedCard&&(!available.includes(selectedCard)||
      B.Vector3.Distance(selectedCard.anchor.getAbsolutePosition(),actor.position)>1.92))selectedCard=null;
    const near=selectedCard??available.map(item=>{
      const position=item.anchor.computeWorldMatrix().getTranslation();
      const x=position.x-actor.position.x,z=position.z-actor.position.z;
      const distance=Math.hypot(x,z);
      const dot=(x*heading.x+z*heading.z)/Math.max(.001,distance);
      const score=item.kind==='cutieCard'?distance-.42*dot:distance;
      return [item,distance,score];
    }).filter(([item,distance])=>distance<(item.kind==='motorcar'?4.65:1.45))
      .sort((a,b)=>a[2]-b[2])[0]?.[0];
    const pile=held?null:cardCarry.near();
    const sample=!held&&!pile&&near?.kind==='cutieCard'?near:null;
    const cardTarget=pile?.cards.at(-1)??sample;
    const targetSize=pile?.cards.length??(sample?1:0);
    function pickCards(){
      if(pile)cardCarry.take(pile);
      else if(sample)cardCarry.add([sample],()=>{
        if(sample.state!=='display')return false;
        takenSamples.add(sample.id);sample.state='taken';sample.anchor.setEnabled(false);return true;
      });
    }
    cardUse=null;
    if(cardTarget||cardCarry.count){
      const top=cardTarget??cardCarry.held.cards.at(-1);
      const canStack=cardTarget&&cardCarry.count&&cardCarry.count+targetSize<=CUTIE_CARDS.maxStack;
      cardUse=canStack?{label:'Stack cards',run:pickCards}:{label:'Inspect '+top.name,run:()=>CUTIE_CARDS.inspect(top)};
    }
    const action=cardCarry.count?{label:'Place card stack',run:placeCards}:
      cardTarget?{label:pile?'Pick up card stack':'Pick up '+sample.name,run:pickCards}:
      held?{label:held.rug?'Place rolled rug':held.kind==='wallDecor'?'Hang '+held.name:'Place '+held.name,run:()=>release('place')}:
      near&&!['cutieCard','motorcar'].includes(near.kind)?{label:(near.boxed?'Unbox ':near.kind==='jewelry'?'Wear ':'Pick up ')+near.name,run:()=>pick(near)}:null;
    const candidate=held??near;
    inspectedCandidate=(candidate?.kind!=='cutieCard'&&candidate?.meshes.length&&candidate.shape!=='water')?candidate:null;
    inspectButton.hidden=!inspectedCandidate;
    const secondary=candidate&&(candidate.boxed||candidate.features?.locket||candidate.features?.clasp||
      candidate.kind==='figure'&&candidate!==held&&candidate.state==='floor');
    const next=secondary||candidate?.kind==='clothing'&&candidate===held||
      candidate?.kind==='toy'&&playroom.canUse(candidate,candidate===held)?candidate:null;
    const electronicUse=candidate?.kind==='electronic'&&(!bulky(candidate)||candidate!==held);
    const furnitureUse=candidate?.kind==='storage'&&
      (candidate.rug?(candidate===held||candidate.state==='floor'):candidate!==held&&candidate.compartments.length);
    if(candidate?.kind==='cutieCard'){
      usable=candidate;toyUse.hidden=false;toyUse.textContent='Inspect '+candidate.name;
    }else if(['relic','motorcar'].includes(candidate?.kind)){
      usable=candidate;toyUse.hidden=false;toyUse.textContent='Inspect '+candidate.name;
    }else if(candidate?.kind==='wallDecor'&&candidate.form==='light'){
      usable=candidate;
      toyUse.hidden=false;
      toyUse.textContent=candidate.wallOn?'Switch wall light off':'Switch wall light on';
    }else if(electronicUse){
      usable=candidate;
      toyUse.hidden=false;
      toyUse.textContent=electronics.label(candidate);
    }else if(furnitureUse){
      usable=candidate;
      toyUse.hidden=false;
      toyUse.textContent=candidate.rug?
        (candidate===held?'Place rug unrolled':candidate.laidFlat?'Roll up rug':'Unroll rug'):
        'Search '+candidate.name;
    }else if(usable!==next){
      usable=next;
      toyUse.hidden=!next;
      if(next)toyUse.textContent=next.boxed?'Unbox '+next.name:next.features?.locket?'Open or close locket':next.features?.clasp?'Open or close clasp':next.kind==='figure'?'Toggle display base':next.kind==='clothing'?'Wear '+next.name:playroom.label(next);
    }
    const usePressed=!!gp?.buttons[12]?.pressed;
    if(usePressed&&!useHeld)window.gameHudAction?.('interact');
    useHeld=usePressed;
    const pressed=!!gp?.buttons[10]?.pressed;
    if(pressed&&!menuHeld)action?.run();
    menuHeld=pressed;
    const dropping=!!gp?.buttons[13]?.pressed, throwing=!!gp?.buttons[15]?.pressed;
    if(dropping&&!dropHeld)release('drop');
    if(throwing&&!throwHeld)release('throw');
    dropHeld=dropping;
    throwHeld=throwing;
    hudPickup=action;
    return action;
  }

  const galleryView=new URLSearchParams(location.search).get('gallery');
  const rarePage=Number(new URLSearchParams(location.search).get('case')??1)-1;
  const requested=Number.isInteger(rarePage)?Math.max(0,Math.min(2,rarePage)):0;
  const initial=galleryView==='motorcar'?motorcarPage:galleryView==='antiques'?relicStart+requested:
    galleryView==='legendary'?relicStart+3+requested:galleryView==='cards'?cardPage:galleryView==='games'?arcadeStart:galleryView==='walls'?wallStart:galleryView==='electronics'?electronicsStart:galleryView==='furniture'?homeStart:galleryView==='storage'?storageStart:galleryView==='collectibles'?0:galleryView==='toys'?6:10;
  selector.value=String(initial);
  const loaded=selectPage(initial);
  if(galleryView==='motorcar'){
    actor.position.set(4.3,0,.65);
    actor.rotation.y=Math.PI;
  }
  return {focusCard(node){
    selectedCard=items.find(item=>item.kind==='cutieCard'&&item.anchor===node&&item.state==='display')??null;
  },get holding(){return active&&(!!held||cardCarry.count>0);},get cardCount(){return active?cardCarry.count:0;},poseCards(){if(active)cardCarry.step();},get pickup(){return active?hudPickup:null;},get interaction(){return active?(cardUse??(usable&&!toyUse.hidden?{label:toyUse.textContent,run:useToy}:null)):null;},throwHeld(){release('throw');},get heavy(){return active&&bulky(held);}, get heldFurniture(){return active&&bulky(held)?held:null;}, get stands(){return page===5?(original?.stands??[]):places.filter(place=>place.stand.isEnabled()).map(place=>place.stand.position);},loaded,step,selectPage,
    setActive(value){
      active=value;cardCarry.active(active);
      if(!active){endInspection();storage.close();if(journal.open)journal.close();}
      if(!active&&held){
        if(held.shape==='water')waterToy('release');
        display(held);
        held=null;
      }
      if(!active){usable=null;toyUse.hidden=true;}
      if(!active){
        for(const item of flying)display(item);
        flying.clear();
        for(const item of items)if(item.state==='moving'){
          item.state='floor';
          item.anchor.position.y+=.012-groundOffset(item,true);
        }
        playroom.clear();
      }
      if(original)original.setActive(active&&page===5);
      controls();
    }
  };
}
