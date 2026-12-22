/* Test Island props use articulated spring joints and a cheap airborne body. */
function createInteractiveLoot(B, scene, island, actor, getCharacter, getCarryGrip) {
  const gallery = new B.TransformNode('Interactive collectible gallery', scene);
  gallery.parent = island;
  const carriedProps = new B.TransformNode('Carried and worn collectibles', scene);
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
  const stands=[], flying=new Set(), worn=new Map();
  let items=[], held=null, active=true, original=null, page=-1, loadSerial=0;
  let previousActor=actor.position.clone(), previousMotion=B.Vector3.Zero();
  let menuHeld=false, dropHeld=false, throwHeld=false, sound;
  const toolbar=document.createElement('div');
  toolbar.id='collectible-tools';
  toolbar.innerHTML='<label><span>Display</span><select aria-label="Collectible display"><option value="0">Set 1</option><option value="1">Set 2</option><option value="2">Set 3</option><option value="3">Set 4</option><option value="4">Set 5</option><option value="5">Original sculptures</option></select></label><div data-carry hidden><button type="button" data-drop>Drop</button><button type="button" data-throw>Throw</button></div><div data-worn hidden></div><small aria-live="polite" hidden></small>';
  toolbar.addEventListener('pointerdown',event=>event.stopPropagation());
  document.body.append(toolbar);
  const selector=toolbar.querySelector('select');
  const carryControls=toolbar.querySelector('[data-carry]');
  const wornControls=toolbar.querySelector('[data-worn]');
  const status=toolbar.querySelector('small');
  selector.onchange=()=>selectPage(Number(selector.value));
  toolbar.querySelector('[data-drop]').onclick=()=>release('drop');
  toolbar.querySelector('[data-throw]').onclick=()=>release('throw');
  addEventListener('keydown',event=>{
    if(!active||!held||event.repeat||event.target?.tagName==='SELECT')return;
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
    return {stand,y,label:null};
  });

  function updateLights(){
    const visible=[...items,...worn.values()];
    fill.includedOnlyMeshes=[...new Set(visible.flatMap(item=>item.meshes))];
    fill.setEnabled(fill.includedOnlyMeshes.length>0);
  }
  function controls(){
    carryControls.hidden=!active||!held;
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
    }
  }

  function display(item){
    if(item.earParts)for(const part of item.earParts)part.node.position.copyFrom(part.rest);
    item.anchor.parent=item.place.stand;
    item.anchor.position.set(0,item.place.y+.014,0);
    item.anchor.scaling.setAll(item.kind==='jewelry'?
      {necklace:1.9,earrings:5.1,bracelet:4.8}[item.slot]:item.kind==='plush'?1.27:1.8);
    item.anchor.rotationQuaternion=null;
    item.anchor.rotation.set(item.kind==='jewelry'&&item.slot!=='bracelet'?-Math.PI/2:0,0,0);
    if(item.kind==='jewelry'){
      item.anchor.computeWorldMatrix(true);
      for(const mesh of item.meshes)mesh.computeWorldMatrix(true);
      const bottom=Math.min(...item.meshes.map(mesh=>mesh.getBoundingInfo().boundingBox.minimumWorld.y));
      item.anchor.position.y+=item.place.y+.007-bottom;
    }
    resetPose(item);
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

  async function selectPage(index) {
    if(index===page)return;
    const serial=++loadSerial;
    page=index;
    held=null;
    flying.clear();
    for(const item of items)if(item.state!=='worn')item.anchor.dispose();
    for(const place of places){place.label?.dispose();place.label=null;}
    items=[];
    gallery.setEnabled(index<5);
    controls();
    updateLights();
    if(index===5){
      original??=createLootShowcase(B,scene,island,true);
      original.setActive(active);
      message('Original display');
      return;
    }
    original?.setActive(false);
    message('Loading collectibles…');
    const set=INTERACTIVE_LOOT_CATALOG[index];
    let result;
    try {
      const split=set.path.lastIndexOf('/')+1;
      result=await B.SceneLoader.ImportMeshAsync('',set.path.slice(0,split),set.path.slice(split),scene);
      const imported=[...new Set([...result.transformNodes,...result.meshes])];
      const gltfRoot=result.meshes[0];
      if(serial!==loadSerial){gltfRoot.dispose();return;}
      for (const [position,definition] of set.items.entries()){
        const place=places[position];
        const equipped=[...worn.values()].find(item=>item.id===definition.id);
        const prop=imported.find(node=>node.name==='prop-'+definition.id);
        if(!prop)throw Error('Missing collectible '+definition.id);
        addLabel(place,definition.name);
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
        meshes.forEach(mesh=>mesh.isPickable=false);
        const joints=prop.getChildTransformNodes().filter(node=>node.name.startsWith('joint.')).map(node=>({
          node,rest:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation),
          angleX:0,angleZ:0,speedX:0,speedZ:0,
        }));
        const earParts=definition.slot==='earrings'?prop.getChildTransformNodes().filter(node=>node.name.startsWith('ear.')).map(node=>({node,rest:node.position.clone()})):null;
        const item={...definition,anchor,prop,meshes,place,joints,earParts,state:'display',
          velocity:B.Vector3.Zero(),spin:B.Vector3.Zero(),yaw:0,tilt:0,roll:0,age:0,bounces:0};
        anchor.metadata={collectible:item.id,kind:item.kind};
        display(item);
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
    item.anchor.scaling.setAll(1);
    worn.set(item.slot,item);
    controls();
    updateLights();
    updateWearables();
  }
  function unequip(slot){
    const item=worn.get(slot);
    if(!item)return;
    worn.delete(slot);
    if(items.includes(item))display(item);
    else item.anchor.dispose();
    updateLights();
    controls();
  }

  function updateWearables(){
    for(const [slot,item] of worn){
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
        item.anchor.position.copyFrom(hand.subtract(arm.scale(.062)));
        item.anchor.rotationQuaternion=rotation;
      }else if(head){
        item.anchor.rotationQuaternion=null;
        item.anchor.rotation.set(0,actor.rotation.y,0);
        if(slot==='earrings'){
          for(const part of item.earParts)part.node.position.x=Math.sign(part.rest.x)*1.50;
          item.anchor.position.copyFrom(head.add(new B.Vector3(0,.045,0)).add(forward.scale(.025)));
        }else{
          const collar=neck??head;
          item.anchor.position.copyFrom(collar.add(new B.Vector3(0,-.184,0)).add(forward.scale(.025)));
        }
      }
      item.anchor.setEnabled(true);
    }
  }

  function pick(item){
    if(item.kind==='jewelry'){wear(item);return;}
    held=item;
    held.state='held';
    held.anchor.parent=carriedProps;
    held.anchor.scaling.setAll(1);
    held.yaw=actor.rotation.y;
    held.tilt=0;
    held.roll=0;
    held.anchor.position.copyFrom(actor.position.add(direction().scale(.42)));
    previousActor.copyFrom(actor.position);
    previousMotion.setAll(0);
    controls();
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
  function release(mode){
    if(!held)return;
    const item=held;
    held=null;
    item.yaw=actor.rotation.y;
    if(mode==='place'){
      item.state='floor';
      item.anchor.position.copyFrom(groundedPoint());
      item.anchor.rotation.set(0,item.yaw,0);
      resetPose(item);
    }else{
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(Audio){sound??=new Audio();if(sound.state==='suspended')sound.resume().catch(()=>{});}
      }catch{}
      item.state='flying';
      item.age=item.bounces=0;
      const forward=direction();
      const strength=mode==='throw'?5.0:1.0;
      item.anchor.position.copyFrom(groundedPoint());
      item.anchor.position.y=actor.position.y+.92;
      item.velocity.copyFrom(forward.scale(strength));
      item.velocity.y=mode==='throw'?2.3:-.24;
      item.spin.set(mode==='throw'?5.4:1.4,mode==='throw'?3.8:.4,-1.4);
      flying.add(item);
    }
    controls();
  }

  function articulation(item,dt,drive,impact=0){
    const soft=item.kind==='plush';
    for(const [index,joint] of item.joints.entries()){
      const side=index%2===0?1:-1;
      const flex=joint.node.name.includes('forearm')||joint.node.name.includes('shin');
      const spring=soft?32:56, damping=soft?5.8:8.5;
      joint.speedX+=(drive.x*(flex?.88:.62)+impact*side-joint.angleX*spring-joint.speedX*damping)*dt;
      joint.speedZ+=(drive.z*side*.75-impact*.51-joint.angleZ*spring-joint.speedZ*damping)*dt;
      joint.angleX=B.Scalar.Clamp(joint.angleX+joint.speedX*dt,-(soft?1.25:.95),soft?1.25:.95);
      joint.angleZ=B.Scalar.Clamp(joint.angleZ+joint.speedZ*dt,-(soft?.90:.60),soft?.90:.60);
      joint.node.rotationQuaternion=joint.rest.multiply(B.Quaternion.FromEulerAngles(joint.angleX,0,joint.angleZ));
    }
  }
  function stepBody(item,dt){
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
    if(position.y<.025){
      impact=Math.min(Math.abs(item.velocity.y)*17,70);
      item.bounces++;
      if(item.bounces===1)playImpact(item,impact);
      position.y=.025;
      item.velocity.y=Math.abs(item.velocity.y)*(item.kind==='figure'?.23:.13);
      item.velocity.x*=.35;
      item.velocity.z*=.35;
      item.spin.scaleInPlace(.49);
    }
    item.yaw+=item.spin.y*dt;
    item.tilt+=item.spin.x*dt;
    item.roll+=item.spin.z*dt;
    const upright=Math.min(1,Math.max(0,item.age-1)*6);
    item.anchor.rotation.set(item.tilt*(1-upright),item.yaw,item.roll*(1-upright));
    articulation(item,dt,new B.Vector3(item.spin.x*7+item.velocity.y*3,0,item.spin.z*9),impact);
    if(item.bounces>2||item.age>2.1){
      item.state='floor';
      position.y=.015;
      item.anchor.rotation.set(0,item.yaw,0);
      resetPose(item);
      flying.delete(item);
    }
  }

  function step(dt,gp){
    updateWearables();
    if(!active)return null;
    const delta=Math.min(dt,.045);
    if(held){
      const facing=direction();
      const grip=getCarryGrip()??actor.position.add(facing.scale(.40)).add(new B.Vector3(.17,1.11,0));
      const movement=actor.position.subtract(previousActor).scale(1/Math.max(delta,.008));
      const acceleration=movement.subtract(previousMotion);
      const wobble=held.kind==='plush'?1.0:.65;
      held.anchor.position.copyFrom(grip);
      held.anchor.position.y-=held.kind==='plush'?.31:.19;
      held.anchor.rotation.set(.29+.11*movement.length(),actor.rotation.y,.19+acceleration.x*.040);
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
    const near=available.map(item=>{
      const position=item.anchor.computeWorldMatrix(true).getTranslation();
      return [item,Math.hypot(position.x-actor.position.x,position.z-actor.position.z)];
    }).filter(([,distance])=>distance<1.45)
      .sort((a,b)=>a[1]-b[1])[0]?.[0];
    const action=held?{label:'Place '+held.name,run:()=>release('place')}:
      near?{label:(near.kind==='jewelry'?'Wear ':'Pick up ')+near.name,run:()=>pick(near)}:null;
    const pressed=!!gp?.buttons[10]?.pressed;
    if(pressed&&!menuHeld)action?.run();
    menuHeld=pressed;
    const dropping=!!gp?.buttons[13]?.pressed, throwing=!!gp?.buttons[15]?.pressed;
    if(dropping&&!dropHeld)release('drop');
    if(throwing&&!throwHeld)release('throw');
    dropHeld=dropping;
    throwHeld=throwing;
    return action;
  }

  selector.value='0';
  const loaded=selectPage(0);
  return { get stands(){return page===5?(original?.stands??[]):stands;},loaded,step,selectPage,
    setActive(value){
      active=value;
      if(!active&&held){display(held);held=null;}
      if(!active){for(const item of flying)display(item);flying.clear();}
      if(original)original.setActive(active&&page===5);
      controls();
    }
  };
}
