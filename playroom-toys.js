/* Mechanical, optical and movement behaviors for the Test Island playroom. */
function createPlayroomToys(B, scene, island, player, places) {
  const active=new Set(), particles=[];
  const root=new B.TransformNode('Playroom effects',scene);
  root.parent=island;
  const V=(x,y,z)=>new B.Vector3(x,y,z);
  const direction=()=>V(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
  const sounds={
    windcar:[430,475,520,560,625], waddle:[125,142,121], spin:[350,410], yo:[265,494,265], pop:[96,660],
    music:[392,494,587,784,659,587], snow:[610,980], wind:[730,860,920], gyro:[175,265],
    color:[440,523,660], coin:[1020,1650,880], bubbles:[710,960,1330],
    radio:[361,481,542,301,453], drum:[155,90], wheel:[262,330,392,330],
    signal:[248,496], chirp:[1050,1480,1240,1690], spring:[196,520,260],
    twist:[340,275], umbrella:[580,710], frost:[440,880,1320], decode:[510,742],
    carousel:[392,523,659,784,659,523], chatter:[165,204,168,215,190,246],
  };
  const actions={
    bounce:'Throw',push:'Push',windcar:'Wind up',water:'Squirt',waddle:'Wind up',spin:'Spin',
    yo:'Try',pop:'Crank',music:'Play',snow:'Shake',wind:'Spin',gyro:'Spin',
    color:'Turn',coin:'Feed',bubbles:'Blow bubbles with',radio:'Tune',
    drum:'Tap',wheel:'Crank',signal:'Switch on',chirp:'Wind up',spring:'Tap',
    twist:'Turn',umbrella:'Spin',frost:'Shake',decode:'Align',carousel:'Wind up',
    chatter:'Wind up',
  };
  const handOnly=new Set(['bounce','water','wind','yo','color','bubbles']);
  const surfaceOnly=new Set(['push','windcar','spin','wheel','gyro','music','pop','carousel','snow','frost']);
  const colorSet=['#f0b37b','#a5d8e4','#c7a5f5','#81bba5','#eb79a4'];
  function material(name,hex,alpha=1){
    const mat=new B.StandardMaterial(name,scene);
    mat.diffuseColor=B.Color3.FromHexString(hex);
    mat.emissiveColor=mat.diffuseColor.scale(.26);
    mat.specularColor.set(.2,.2,.2);
    mat.alpha=alpha;
    return mat;
  }
  const snow=material('Toy snow','#e6f8ff',.90);
  const haze=material('Snow suspended in the glass','#c9e4ee',.24);
  const bubbles=colorSet.map((hex,i)=>material('Bubble sheen '+i,hex,.32));
  const frost=material('Toy frost','#8cefff',.80);
  const springSteel=new B.PBRMaterial('Flexible spring steel',scene);
  springSteel.albedoColor=B.Color3.FromHexString('#bd9e69');
  springSteel.metallic=.68;
  springSteel.roughness=.35;
  const projection=new B.StandardMaterial('Bat-Signal projection',scene);
  const batTexture=new B.DynamicTexture('Bat-Signal stencil',{width:128,height:128},scene,false);
  const ink=batTexture.getContext();
  ink.clearRect(0,0,128,128);
  ink.fillStyle='#ffcc70';ink.beginPath();ink.ellipse(64,64,58,47,0,0,Math.PI*2);ink.fill();
  ink.fillStyle='#292938';ink.beginPath();
  for(const [i,[x,y]] of [[12,55],[34,58],[50,48],[54,37],[62,48],[68,48],[75,37],[77,48],[94,57],[116,55],[103,73],[91,85],[76,73],[64,90],[50,73],[35,85],[23,73]].entries()){
    if(i===0)ink.moveTo(x,y);else ink.lineTo(x,y);
  }
  ink.closePath();ink.fill();
  batTexture.hasAlpha=true;
  batTexture.update();
  projection.diffuseTexture=batTexture;
  projection.opacityTexture=batTexture;
  projection.emissiveTexture=batTexture;
  projection.emissiveColor.set(1,1,1);
  projection.backFaceCulling=false;
  projection.disableLighting=true;
  let audio=null;
  let yoString=null;
  function tones(action){
    const notes=sounds[action];
    if(!notes)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audio??=new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const when=audio.currentTime;
      for(const [i,note] of notes.entries()){
        const time=when+i*(action==='music'||action==='carousel'?.21:.073);
        const voice=audio.createOscillator(),amp=audio.createGain();
        voice.type=['music','carousel','snow','frost','chirp','bubbles'].includes(action)?'sine':'triangle';
        voice.frequency.setValueAtTime(note,time);
        voice.frequency.exponentialRampToValueAtTime(note*(action==='drum'?.30:action==='chirp'?1.4:.9),time+.105);
        amp.gain.setValueAtTime(.001,time);
        amp.gain.exponentialRampToValueAtTime(action==='drum'?.15:.057,time+.018);
        amp.gain.exponentialRampToValueAtTime(.001,time+.16);
        voice.connect(amp);
        amp.connect(audio.destination);
        voice.onended=()=>amp.disconnect();
        voice.start(time);
        voice.stop(time+.17);
      }
    }catch{}
  }

  function prepare(item){
    if(item.kind!=='toy'||!item.prop)return;
    const nodes=item.prop.getChildTransformNodes().filter(node=>node.name.startsWith('toy-'));
    item.toyNodes=nodes.map(node=>({
      node,base:node.position.clone(),rest:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation),
    }));
    item.toyPose=0;
    if(item.id==='toy-5'){
      item.condition='Scuffed · Rolls well';
      const paint=new Map();
      for(const mesh of item.meshes){
        const source=mesh.material;
        if(!source?.albedoColor||source.albedoColor.r<.19)continue;
        if(!paint.has(source)){
          const worn=source.clone(source.name+' rubbed paint');
          worn.albedoColor=B.Color3.Lerp(source.albedoColor,new B.Color3(.34,.32,.28),.23);
          worn.roughness=Math.max(.78,worn.roughness);
          paint.set(source,worn);
        }
        mesh.material=paint.get(source);
      }
    }
    if(item.action==='spring')updateSpring(item);
    if(item.action==='pop')part(item,'toy-action')?.node.setEnabled(false);
  }
  function reset(item){
    for(const part of item.toyNodes??[]){
      part.node.position.copyFrom(part.base);
      part.node.rotationQuaternion=part.rest.clone();
    }
    item.toyPose=0;
    if(item.action==='spring')updateSpring(item);
    if(item.action==='pop')part(item,'toy-action')?.node.setEnabled(false);
  }
  function turn(part,x,y,z){
    if(part)part.node.rotationQuaternion=part.rest.multiply(B.Quaternion.FromEulerAngles(x,y,z));
  }
  function part(item,key){
    return item.toyNodes?.find(entry=>entry.node.name.startsWith(key));
  }
  function placePosition(item){
    return item.anchor.computeWorldMatrix(true).getTranslation();
  }
  function updateSpring(item){
    const cat=part(item,'toy-animal')?.node;
    if(!cat)return;
    const matrix=item.prop.computeWorldMatrix(true).clone().invert();
    const cap=B.Vector3.TransformCoordinates(V(0,.116,0),cat.computeWorldMatrix(true));
    const end=B.Vector3.TransformCoordinates(cap,matrix);
    const start=V(0,.103,0);
    const extent=end.subtract(start);
    const heading=B.Vector3.TransformNormal(V(0,1,0),cat.getWorldMatrix());
    const topAxis=B.Vector3.TransformNormal(heading,matrix).normalize();
    const bottomTangent=V(0,extent.length()*.92,0);
    const topTangent=topAxis.scale(extent.length()*.86);
    const path=[];
    for(let i=0;i<=56;i++){
      const t=i/56, angle=t*Math.PI*2*5.5;
      const radius=.062*(.82+.18*Math.sin(t*Math.PI));
      const center=B.Vector3.Hermite(start,bottomTangent,end,topTangent,t);
      const axis=B.Vector3.Hermite1stDerivative(start,bottomTangent,end,topTangent,t).normalize();
      const side=B.Vector3.Cross(axis,V(0,0,1)).normalize();
      const front=B.Vector3.Cross(side,axis).normalize();
      path.push(center.addInPlace(side.scale(Math.cos(angle)*radius))
        .addInPlace(front.scale(Math.sin(angle)*radius)));
    }
    if(item.springMesh)B.MeshBuilder.CreateTube('Bending cat spring',{path,instance:item.springMesh},scene);
    else{
      item.springMesh=B.MeshBuilder.CreateTube('Bending cat spring',{path,radius:.009,tessellation:8,updatable:true},scene);
      item.springMesh.parent=item.prop;
      item.springMesh.material=springSteel;
      item.springMesh.isPickable=false;
      item.springMesh.metadata={interactiveCollectible:true};
      item.meshes.push(item.springMesh);
    }
  }
  function spawn(item,style){
    const point=placePosition(item);
    const ring=style==='bubble', icy=style==='frost', shine=style==='signal';
    const inGlobe=style==='snow'||icy;
    const itemScale=Math.abs(item.anchor.absoluteScaling.x*(item.prop?.scaling.x??1));
    if(inGlobe)point.y+=.30*itemScale;
    if(ring){
      const nozzle=part(item,'toy-nozzle')?.node;
      if(nozzle)point.copyFrom(nozzle.computeWorldMatrix(true).getTranslation());
    }
    if(inGlobe){
      const mesh=B.MeshBuilder.CreateSphere('Globe snow flurry',{diameter:.292*itemScale,segments:12},scene);
      mesh.position.copyFrom(point);mesh.parent=root;mesh.material=haze;mesh.isPickable=false;
      particles.push({mesh,style:'haze',age:0,lifetime:.78,item});
    }
    const count=shine?1:ring?16:34;
    for(let index=0;index<count;index++){
      if(particles.length>=88)break;
      const scale=Math.abs(item.anchor.absoluteScaling.x);
      const r=ring?.020+(index%4)*.008:shine?.17:(.007+(index%3)*.003)*scale;
      const mesh=shine?B.MeshBuilder.CreatePlane('Bat-Signal projection',{size:.65},scene):
        B.MeshBuilder.CreateSphere('Playroom '+style,{diameter:r*2,segments:5},scene);
      mesh.parent=root;
      mesh.isPickable=false;
      mesh.material=ring?bubbles[index%bubbles.length]:icy?frost:shine?projection:snow;
      const phase=index*2.399;
      const distance=ring?.023:shine?0:(.023+(index%5)*.013)*itemScale;
      mesh.position.copyFrom(point).addInPlace(V(Math.cos(phase)*distance,
        ring?.012*Math.sin(phase):shine?.31:(index%7-3)*.019*itemScale,Math.sin(phase)*distance));
      if(shine){
        mesh.position.copyFrom(point).addInPlace(V(0,.82,.14));
      }
      const velocity=V(Math.cos(phase)*(ring?.12:.037),ring?.13+(index%3)*.05:inGlobe?.065+(index%7)*.023:.036,Math.sin(phase)*(ring?.15:.045));
      if(shine)velocity.setAll(0);
      if(ring)velocity.addInPlace(direction().scale(.26+(index%4)*.029));
      particles.push({mesh,velocity,age:0,lifetime:shine?2.7:ring?1.8+(index%5)*.17:2.25+(index%5)*.23,
        style,center:point.clone(),phase,item,radius:.163*itemScale-r,globeBottom:.105*itemScale});
    }
  }
  function push(item){
    if(item.toyMotion)return;
    const fromFloor=item.state==='floor';
    const previous=placePosition(item);
    const heading=direction();
    item.anchor.setParent(root);
    item.anchor.rotationQuaternion=null;
    item.anchor.rotation.set(0,player.rotation.y,0);
    const position=fromFloor?previous:player.position.add(heading.scale(.75));
    // Pull the car beside the player if the direction points directly into its stand.
    if(!fromFloor&&places.some(place=>Math.hypot(place.stand.position.x-position.x,place.stand.position.z-position.z)<.68)){
      position.x=player.position.x+heading.z*.73;
      position.z=player.position.z-heading.x*.73;
    }
    position.y=.014;
    item.anchor.position.copyFrom(position);
    item.velocity.copyFrom(heading.scale(item.tuning));
    item.state='moving';
    item.toyMotion='car';
    item.toyPose=0;
    active.add(item);
  }
  function launch(item, mode, floor){
    item.anchor.setParent(root);
    item.anchor.rotationQuaternion=null;
    item.anchor.rotation.set(0,0,0);
    item.floor=item.action==='bounce'?.018:floor;
    item.velocity.copyFrom(direction().scale(mode==='throw'?4.9:.48));
    item.velocity.y=mode==='throw'?2.35:-.18;
    item.state='moving';
    item.toyMotion=item.action==='bounce'?'ball':'loose';
    item.toyPose=0;
    item.toyAge=0;
    active.add(item);
  }
  function interact(item){
    const action=item.action;
    if(action==='push'){tones('twist');push(item);return;}
    tones(action);
    item.toyTime=0;
    item.toyMotion='effect';
    item.activation=(item.activation??0)+1;
    if(action==='snow'||action==='frost')clearParticles(item);
    if(action==='snow'||action==='frost'||action==='signal')spawn(item,action);
    if(action==='bubbles')item.bubblesSent=0;
    active.add(item);
  }
  function boundary(item,dt,restitution) {
    const p=item.anchor.position,vel=item.velocity;
    p.addInPlace(vel.scale(dt));
    for(const key of ['x','z']){
      if(Math.abs(p[key])>13.45){
        p[key]=Math.sign(p[key])*13.45;
        vel[key]*=-restitution;
      }
    }
    for(const place of places){
      if(!place.stand.isEnabled()||p.y>place.y)continue;
      const x=p.x-place.stand.position.x,z=p.z-place.stand.position.z,d=Math.hypot(x,z);
      if(d>=.61||d<.001)continue;
      const radial=(vel.x*x+vel.z*z)/d;
      if(radial>=0)continue;
      p.x=place.stand.position.x+x/d*.614;
      p.z=place.stand.position.z+z/d*.614;
      vel.x-=radial*x/d*(1+restitution);
      vel.z-=radial*z/d*(1+restitution);
    }
  }
  function stepMotion(item,dt){
    const vel=item.velocity,p=item.anchor.position;
    if(item.toyMotion!=='car'){
      item.toyAge+=dt;
      const n=Math.max(1,Math.ceil(dt/.013));
      for(let i=0;i<n;i++){
        const slice=dt/n;
        vel.y-=9.81*slice;
        boundary(item,slice,.55);
        if(p.y<=item.floor&&vel.y<0){
          p.y=item.floor;
          vel.y= Math.abs(vel.y)>.23?Math.abs(vel.y)*(item.action==='bounce'?item.tuning:.12):0;
          const drag=Math.exp(-(vel.y>.1?.64:4.0)*slice);
          vel.x*=drag;
          vel.z*=drag;
        }
      }
      item.toyPose+=Math.hypot(vel.x,vel.z)*dt*5.1;
      if(item.action==='bounce')turn(part(item,'toy-spin'),item.toyPose,0,item.toyPose*.23);
      if((vel.lengthSquared()<.007&&p.y<=item.floor+.003)||item.toyAge>13){
        item.state='floor';
        item.toyMotion=null;
        p.y=item.floor;
      }
    }else{
      boundary(item,dt,.25);
      vel.scaleInPlace(Math.exp(-(item.shape==='batcar'?.64:1.08)*dt));
      const speed=Math.hypot(vel.x,vel.z);
      // Meshes point toward +Z after glTF import. Rotate them around their local axles.
      if(speed>.08)item.anchor.rotation.y=Math.atan2(vel.x,vel.z);
      item.toyPose+=speed*dt/.070;
      for(const wheel of item.toyNodes)if(wheel.node.name.startsWith('toy-wheel'))turn(wheel,item.toyPose,0,0);
      if(speed<.09){
        item.state='floor';
        item.toyMotion=null;
      }
    }
  }
  function stepEffect(item,dt){
    const t=item.toyTime+=dt, action=item.action;
    const rotor=part(item,'toy-spin'), moving=part(item,'toy-action'), animal=part(item,'toy-animal');
    const decay=Math.max(0,1-t/3.4);
    let end=3.4;
    switch(action){
      case 'windcar': {
        end=.91;
        const clicks=Math.floor(t*14);
        turn(part(item,'toy-key'),clicks*.49,0,0);
        if(t>=end){item.toyMotion=null;push(item);return;}
        break;
      }
      case 'spin': turn(rotor,Math.sin(t*8)*.08*decay,t*19-t*t*2.6,0);break;
      case 'yo':
        end=1.65;
        if(rotor){
          rotor.node.position.y=rotor.base.y-Math.sin(Math.PI*Math.min(1,t/end))*.32;
          turn(rotor,0,0,t*15);
          if(item.grip){
            const points=[item.grip.computeWorldMatrix(true).getTranslation(),rotor.node.computeWorldMatrix(true).getTranslation()];
            if(!yoString){
              yoString=B.MeshBuilder.CreateLines('Yo-yo cotton string',{points,updatable:true},scene);
              yoString.color=B.Color3.FromHexString('#d9ba85');
              yoString.isPickable=false;
              yoString.parent=root;
            }else B.MeshBuilder.CreateLines('Yo-yo cotton string',{points,instance:yoString},scene);
            yoString.setEnabled(true);
          }
        }
        break;
      case 'wind': turn(rotor,0,0,t*15-t*t*1.8);break;
      case 'gyro': turn(rotor,Math.sin(t*4.4)*.54,t*13,t*5);break;
      case 'wheel': {
        const angle=t*3.3;
        turn(rotor,0,0,angle);
        for(const gondola of item.toyNodes.filter(p=>p.node.name.startsWith('toy-seat-')))turn(gondola,0,0,-angle);
        break;
      }
      case 'umbrella': turn(rotor,Math.sin(t*3.4)*.18,t*13,0);break;
      case 'carousel': end=4.6;turn(rotor,0,t*2.6,0);break;
      case 'waddle':
      case 'chirp':
      case 'spring':
        end=action==='spring'?2.1:2.8;
        if(animal){
          const speed=action==='chirp'?10:action==='spring'?15:8;
          const phase=t*speed;
          const amount=action==='spring'?.37:.20;
          turn(animal,Math.sin(phase)*amount*decay,Math.sin(phase*.72)*.12,Math.cos(phase)*amount*decay);
          animal.node.position.y=animal.base.y+(action==='spring'?-Math.cos(phase*.93)*.051:Math.abs(Math.sin(phase))*(action==='chirp'?.076:.041))*decay;
          animal.node.position.x=animal.base.x+Math.sin(phase*.51)*.083*decay;
          if(action==='spring')updateSpring(item);
        }
        break;
      case 'pop':
        end=1.9;
        if(moving){
          const lift=Math.sin(Math.PI*Math.min(1,t/end));
          const lid=part(item,'toy-lid');
          moving.node.setEnabled(lift>.24);
          moving.node.position.y=moving.base.y-.12+Math.pow(lift,.72)*.14;
          turn(moving,0,Math.sin(t*17)*.13*lift,0);
          turn(lid,-1.52*Math.min(1,lift*3),0,0);
        }
        break;
      case 'chatter':
        end=2.2;
        if(moving)turn(moving,Math.abs(Math.sin(t*26))*.29*decay,0,0);
        break;
      case 'music': end=3.2;turn(moving,0,t*2.9,0);break;
      case 'radio': end=.65;turn(moving,0,0,t*4);break;
      case 'coin':
        end=.9;
        if(moving)moving.node.position.y=moving.base.y+Math.max(-.082,.15-t*t*.9);
        break;
      case 'twist': {
        end=.55;
        const upper=part(item,'toy-layer-2');
        const progress=B.Scalar.Clamp(t/end,0,1);
        turn(upper,0,(item.activation-1+progress*progress*(3-2*progress))*Math.PI/2,0);
        break;
      }
      case 'decode':
        end=.72;
        turn(rotor,0,(item.activation-1+B.Scalar.Clamp(t/end,0,1))*Math.PI/3,0);
        break;
      case 'color': {
        end=1.30;
        turn(rotor,0,0,t*4.4);
        const tint=B.Color3.FromHexString(colorSet[item.activation%colorSet.length]);
        const lenses=item.meshes.filter(m=>/glass|scope/i.test(m.material?.name??''));
        for(const lens of lenses)if(lens.material?.emissiveColor)lens.material.emissiveColor.copyFrom(tint.scale(.52));
        break;
      }
      case 'signal': end=2.7;turn(moving,0,Math.sin(t*3)*.35,0);break;
      case 'snow':
      case 'frost': end=1.8;break;
      case 'drum':
        end=.48;
        item.anchor.rotation.z=Math.sin(t*52)*.036*Math.max(0,1-t/end);
        break;
      case 'bubbles':
        end=1.58;
        if(item.bubblesSent<2&&t>.37+item.bubblesSent*.28&&item.state==='held'){
          spawn(item,'bubble');
          item.bubblesSent++;
        }
        break;
    }
    if(t>=end){
      if(action==='yo')yoString?.setEnabled(false);
      if(!['twist','decode','color'].includes(action))reset(item);
      item.toyMotion=null;
    }
  }
  function step(dt){
    for(const item of active){
      if(item.toyMotion==='effect')stepEffect(item,dt);
      else if(item.toyMotion)stepMotion(item,dt);
      if(!item.toyMotion)active.delete(item);
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];
      p.age+=dt;
      if(p.age>p.lifetime){
        p.mesh.dispose();
        particles.splice(i,1);
        continue;
      }
      if(p.style==='haze'){
        p.mesh.visibility=Math.max(0,1-p.age/p.lifetime)**2;
        continue;
      }
      p.mesh.position.addInPlace(p.velocity.scale(dt));
      if(p.style==='bubble')p.mesh.position.x+=Math.sin(p.phase+p.age*4)*dt*.09;
      if(p.style==='snow'||p.style==='frost'){
        p.velocity.y-=.16*dt;
        const local=p.mesh.position.subtract(p.center),distance=local.length();
        if(distance>p.radius){
          const normal=local.scale(1/distance);
          p.mesh.position.copyFrom(p.center).addInPlace(normal.scale(p.radius));
          const outward=B.Vector3.Dot(p.velocity,normal);
          if(outward>0)p.velocity.subtractInPlace(normal.scale(outward*1.35));
        }
        const floor=p.center.y-p.globeBottom;
        if(p.mesh.position.y<floor){
          p.mesh.position.y=floor;
          p.velocity.y=0;
          p.velocity.x*=Math.exp(-12*dt);
          p.velocity.z*=Math.exp(-12*dt);
        }
      }
      const scale=Math.min(1,(p.lifetime-p.age)*4);
      if(p.style!=='signal')p.mesh.scaling.setAll(scale);
    }
  }
  function clearParticles(item){
    for(let i=particles.length-1;i>=0;i--)if(particles[i].item===item){
      particles[i].mesh.dispose();
      particles.splice(i,1);
    }
  }
  return {
    prepare,reset,launch,interact,step,
    blowing:item=>item.toyMotion==='effect'&&item.action==='bubbles',
    label:item=>(actions[item.action]??'Try')+' '+item.name,
    canUse(item,holding){
      return holding?!surfaceOnly.has(item.action):!handOnly.has(item.action);
    },
    remove(item){
      if(item.action==='yo')yoString?.setEnabled(false);
      active.delete(item);
      clearParticles(item);
      item.toyMotion=null;
      reset(item);
    },
    clear(){
      for(const item of active)item.toyMotion=null;
      active.clear();
      for(const particle of particles)particle.mesh.dispose();
      particles.length=0;
      yoString?.setEnabled(false);
    },
  };
}
