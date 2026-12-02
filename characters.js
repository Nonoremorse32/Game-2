let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function secondaryMotion(instance, actor, prefix, longHair) {
  const joints = new Map((instance.skeletons[0]?.bones || []).map(bone => [
    bone.name.replace(prefix, ''), bone.getTransformNode()
  ]));
  // Hair follows the head, with a fixed root and independent angular inertia.
  const head = joints.get('Head');
  const hair = ['R','L'].map(side => {
    const node = joints.get('Hair.' + side);
    if (!head || !node) return null;
    head.computeWorldMatrix(true);
    node.computeWorldMatrix(true);
    const anchor = node.getWorldMatrix().multiply(head.getWorldMatrix().clone().invert());
    const scale = new B.Vector3(), rotation = new B.Quaternion(), position = new B.Vector3();
    anchor.decompose(scale, rotation, position);
    const sign = side === 'R' ? -1 : 1;
    const chain = ['HairMid.', 'HairTip.'].map(name => joints.get(name + side)).filter(Boolean);
    return {node, position, rotation, scale, sign, phase: longHair ? sign * .12 : (sign < 0 ? 0 : Math.PI),
      segments: [node, ...chain].map(part => ({part, angle: B.Vector3.Zero(), speed: B.Vector3.Zero(),
        rest: (part.rotationQuaternion || B.Quaternion.Identity()).clone()}))};
  }).filter(Boolean);
  const hairDrive = B.Vector3.Zero();
  const headVelocity = B.Vector3.Zero();
  const previousHeadOffset = B.Vector3.Zero();
  let lastYaw = actor.rotation.y, hairPhase = 0, hairGait = 0, hairFrequency = 1.15;
  let headSampled = false;
  const tailTuning = [
    {stiffness: 118, damping: 9.8, gain: .93, pitch: .36, twist: .28, outward: .38, inward: .10},
    {stiffness: 92, damping: 8.2, gain: .79, pitch: .45, twist: .32, outward: .37, inward: .11},
    {stiffness: 66, damping: 6.8, gain: .61, pitch: .50, twist: .34, outward: .36, inward: .12}
  ];
  const hairObserver = s.onAfterAnimationsObservable.add(() => {
    if (!head) return;
    head.computeWorldMatrix(true);
    for (const h of hair) {
      const a = h.segments[0].angle;
      const tilt = B.Quaternion.FromEulerAngles(a.x, a.y, a.z);
      const world = B.Matrix.Compose(h.scale, h.rotation.multiply(tilt), h.position).multiply(head.getWorldMatrix());
      const local = h.node.parent ? world.multiply(h.node.parent.computeWorldMatrix(true).clone().invert()) : world;
      const q = new B.Quaternion();
      local.decompose(h.node.scaling, q, h.node.position);
      h.node.rotationQuaternion = q;
      h.node.computeWorldMatrix(true);
      for (const {part, angle, rest} of h.segments.slice(1)) {
        part.rotationQuaternion = rest.multiply(B.Quaternion.FromEulerAngles(angle.x, angle.y, angle.z));
        part.computeWorldMatrix(true);
      }
    }
  });
  const settings = [
    ['ChestSoft', 126, 13, .054, 1.15],
    ['HipSoft', 156, 15, .045, .92]
  ];
  const springs = settings.flatMap(([name, stiffness, damping, limit, gain]) =>
    ['R', 'L'].map((side, i) => {
      const node = joints.get(name + '.' + side);
      return node && {node, name, side: i === 0 ? -1 : 1, compression: 0,
        rest: node.position.clone(), restScale: node.scaling.clone(), stiffness, damping, limit, gain,
        phase: i * Math.PI, displacement: B.Vector3.Zero(), velocity: B.Vector3.Zero(),
        impactOffset: B.Vector3.Zero(), impactVelocity: B.Vector3.Zero()};
    }).filter(Boolean));
  if (!springs.length && !hair.length) { s.onAfterAnimationsObservable.remove(hairObserver); return () => {}; }

  const chestCenter = spring => B.Vector3.TransformCoordinates(spring.rest,
    spring.node.parent?.computeWorldMatrix(true) || B.Matrix.Identity());
  const fingers = [...joints].filter(([name, node]) =>
    node && /^(Index|Middle|Ring|Little|Thumb)[123]\.[RL]$/.test(name));
  const fingerRest = new Map(fingers.map(([name,node])=>[name,(node.rotationQuaternion||B.Quaternion.FromEulerAngles(node.rotation.x,node.rotation.y,node.rotation.z)).clone()]));
  const relaxedCurl = {
    Index: [.11,.19,.09], Middle: [.14,.24,.12], Ring: [.18,.28,.15],
    Little: [.22,.32,.18], Thumb: [.20,.15,.10]
  };
  const relaxedFingers = fingers.map(([name, node]) => {
    const [, digit, segment, side] = /^(\w+)([123])\.([RL])$/.exec(name);
    return {node, sign: side === 'L' ? -1 : 1, rest: fingerRest.get(name),
      curl: relaxedCurl[digit][Number(segment)-1]};
  });
  const previous = actor.position.clone();
  const lastVelocity = B.Vector3.Zero();
  let phase = 0;
  const update = (state, dt, cadence) => {
    if (dt <= 0) return;
    const travel = actor.position.subtract(previous);
    previous.copyFrom(actor.position);
    if (travel.lengthSquared() > .49) {
      lastVelocity.setAll(0);
      lastYaw = actor.rotation.y;
      hairDrive.setAll(0);
      headVelocity.setAll(0);
      headSampled = false;
      hairGait = 0;
      for (const {segments} of hair) {
        for (const {angle, speed} of segments) { angle.setAll(0); speed.setAll(0); }
      }
      for (const spring of springs) {
        spring.displacement.setAll(0);
        spring.velocity.setAll(0);
        spring.impactOffset.setAll(0); spring.impactVelocity.setAll(0);
        spring.node.position.copyFrom(spring.rest);
      }
      return;
    }
    const velocity = travel.scale(1 / dt);
    const acceleration = velocity.subtract(lastVelocity).scale(1 / dt);
    lastVelocity.copyFrom(velocity);
    const cos = Math.cos(actor.rotation.y);
    const sin = Math.sin(actor.rotation.y);
    const lateral = B.Scalar.Clamp(acceleration.x * cos - acceleration.z * sin, -25, 25);
    const forward = B.Scalar.Clamp(acceleration.x * sin + acceleration.z * cos, -25, 25);
    const vertical = B.Scalar.Clamp(acceleration.y, -45, 45);
    const stride = {run: 2.35, walk: 1.25, dance: 2.15, drag: .43, turnleft: .7, turnright: .7}[state] || 0;
    phase += dt * 2 * Math.PI * stride * cadence;
    if (hair.length) {
      const yaw = actor.rotation.y;
      const yawDelta = Math.atan2(Math.sin(yaw-lastYaw), Math.cos(yaw-lastYaw));
      lastYaw = yaw;

      // Head motion adds a small impulse for nods, dances, and landings.
      // Subtract actor travel since the locomotion acceleration already drives the tails.
      head.computeWorldMatrix(true);
      const headOffset = head.getAbsolutePosition().subtract(actor.position);
      if (headSampled) {
        const change = headOffset.subtract(previousHeadOffset).scaleInPlace(1/dt);
        headVelocity.copyFrom(B.Vector3.Lerp(headVelocity, change, 1-Math.exp(-dt*14)));
      }
      previousHeadOffset.copyFrom(headOffset);
      headSampled = true;
      const headForward = headVelocity.x*sin + headVelocity.z*cos;
      const headLateral = headVelocity.x*cos - headVelocity.z*sin;

      const gaitTarget = {walk: 1, run: 1.36, dance: .86, drag: .45}[state] || 0;
      const pace = {walk: 1, run: 1.40, dance: 1.32, drag: .65}[state] || hairFrequency;
      hairGait += (gaitTarget-hairGait)*(1-Math.exp(-dt*(gaitTarget ? 10 : 6)));
      hairFrequency += (pace*(gaitTarget ? cadence : 1)-hairFrequency)*(1-Math.exp(-dt*7));
      hairPhase = (hairPhase + dt*2*Math.PI*hairFrequency) % (2*Math.PI);

      const clamp = B.Scalar.Clamp;
      const drive = new B.Vector3(
        clamp(-forward*.030 + vertical*.011 - headForward*.18, -.41, .41),
        clamp(-yawDelta/dt*.073, -.44, .44),
        clamp(lateral*.027 + headLateral*.22, -.35, .35)
      );
      hairDrive.copyFrom(B.Vector3.Lerp(hairDrive, drive, 1-Math.exp(-dt*19)));
      const steps = Math.ceil(dt*120);
      const step = dt/steps;
      const lift = clamp(-vertical*.011 - headVelocity.y*.065, -.14, .19);
      for (const h of hair) {
        h.segments.forEach(({angle, speed}, j) => {
          const {stiffness, damping, gain, pitch, twist, outward, inward} = tailTuning[j];
          const phase = hairPhase + h.phase - .59*j;
          const swing = Math.sin(phase);
          const footfall = Math.cos(2*phase-.34);
          const pitchTarget = hairDrive.x + hairGait*(.23*swing+.051*footfall);
          const yawTarget = hairDrive.y + hairGait*.085*Math.sin(phase-.60);
          const rollTarget = hairDrive.z + h.sign*(lift + hairGait*(.085+.105*swing+.065*footfall));
          // Long loose hair shares momentum across the back. Limit travel toward the shoulders.
          const pitchRange = longHair ? .58 * pitch : pitch;
          const minRoll = h.sign > 0 ? -inward : -outward;
          const maxRoll = h.sign > 0 ? outward : inward;
          const motion = [
            ['x', pitchTarget*gain, -pitchRange, longHair ? pitchRange*.45 : pitch],
            ['y', yawTarget*gain, -twist, twist],
            ['z', clamp(rollTarget*gain*(longHair ? .48 : 1), minRoll, maxRoll), minRoll, maxRoll]
          ];

          // Limit inward swing at the head. The softer tip joints keep
          // bending and settle after the ties have already slowed down.
          for (const [axis, target, min, max] of motion) {
            for (let i=0; i<steps; i++) {
              speed[axis] += (stiffness*(target-angle[axis])-damping*speed[axis])*step;
              const next = angle[axis]+speed[axis]*step;
              angle[axis] = clamp(next, min, max);
              if (next !== angle[axis]) speed[axis] *= -.18;
            }
          }
        });
      }
    }
    const substeps = Math.ceil(dt * 120);
    const step = dt / substeps;
    for (const spring of springs) {
      const gait = stride * Math.sin(phase + spring.phase);
      const impact = stride * Math.sin(2 * phase);
      const force = [-lateral * .13 + gait * .55,
        -vertical * .20 + impact * 3.15 + gait * .75,
        -forward * .15 + gait * .64];
      const {displacement, velocity, stiffness, damping, limit, gain} = spring;
      for (let i = 0; i < substeps; i++) {
        velocity.x += (force[0] * gain - stiffness * displacement.x - damping * velocity.x) * step;
        velocity.y += (force[1] * gain - stiffness * displacement.y - damping * velocity.y) * step;
        velocity.z += (force[2] * gain - stiffness * displacement.z - damping * velocity.z) * step;
        displacement.addInPlaceFromFloats(velocity.x * step, velocity.y * step, velocity.z * step);
        displacement.x = B.Scalar.Clamp(displacement.x, -limit, limit);
        displacement.y = B.Scalar.Clamp(displacement.y, -limit, limit);
        displacement.z = B.Scalar.Clamp(displacement.z, -limit, limit);
      }
      // Keep the transient contact oscillator separate from locomotion. Use an
      // underdamped, fixed-substep integration; no whole-body scaling or mesh edits.
      const k=spring.name==='HipSoft'?112:92, impactDamping=3.6;
      const limitImpact=.105;
      const d=spring.impactOffset, v=spring.impactVelocity;
      for(let i=0;i<substeps;i++){
        v.x+=(-k*d.x-impactDamping*v.x)*step;
        v.y+=(-k*d.y-impactDamping*v.y)*step;
        v.z+=(-k*d.z-impactDamping*v.z)*step;
        d.addInPlaceFromFloats(v.x*step,v.y*step,v.z*step);
        for(const axis of ['x','y','z']) if(Math.abs(d[axis])>limitImpact){
          d[axis]=Math.sign(d[axis])*limitImpact;
          if(Math.sign(v[axis])===Math.sign(d[axis]))v[axis]*=-.32;
        }
      }
      if(d.lengthSquared()<1e-7 && v.lengthSquared()<1e-5){d.setAll(0);v.setAll(0);}
      spring.node.position.copyFrom(spring.rest).addInPlace(displacement).addInPlace(d);
      if (spring.name === 'ChestSoft') {
        const target = contactAtChest(actor, chestCenter(spring));
        spring.compression += (target - spring.compression) * (1 - Math.exp(-dt * (target > spring.compression ? 17 : 8)));
        spring.node.scaling.set(spring.restScale.x * (1 + .08 * spring.compression),
          spring.restScale.y * (1 + .045 * spring.compression),
          spring.restScale.z * (1 - .28 * spring.compression));
        spring.node.position.z -= .024 * spring.compression;
      }
    }
    for (const {node, sign, rest, curl} of relaxedFingers) {
      const swing = stride ? .036 * Math.sin(phase + sign) : 0;
      node.rotationQuaternion = rest.multiply(B.Quaternion.FromEulerAngles(0, 0, sign*(curl+swing)));
    }
  };
  update.dispose = () => s.onAfterAnimationsObservable.remove(hairObserver);
  // A contact transfers velocity into the existing damped springs, not mesh scale.
  update.kick = (name, side, impulse) => {
    const spring = springs.find(x => x.name === name && x.node.name.endsWith('.' + side));
    if (!spring) return false;
    spring.impactVelocity.addInPlace(impulse);
    const neighbour = springs.find(x=>x.name===name && x!==spring);
    if(neighbour) neighbour.impactVelocity.addInPlace(impulse.scale(.27));
    return true;
  };
  update.chestCenters = () => springs.filter(s => s.name === 'ChestSoft').map(chestCenter);
  update.impactState = (name,side) => {
    const spring=springs.find(x=>x.name===name&&x.node.name.endsWith('.'+side));
    return spring?{x:spring.impactOffset.x,y:spring.impactOffset.y,z:spring.impactOffset.z,
      length:spring.impactOffset.length(),speed:spring.impactVelocity.length()}:null;
  };
  update.openHand = (side,weight) => {
    for(const [name,node] of fingers) if(name.endsWith('.'+side)) {
      node.rotationQuaternion=B.Quaternion.Slerp(node.rotationQuaternion||B.Quaternion.Identity(),fingerRest.get(name),weight).normalize();
    }
  };
  update.closeHand = (side,weight) => {
    const sign=side==='L'?-1:1;
    for(const [name,node] of fingers) if(name.endsWith('.'+side)) {
      const segment=Number(name.match(/[123]/)?.[0]||1);
      const flex=name.startsWith('Thumb') ? [.27,.50,.32][segment-1] : [.83,1.04,.68][segment-1];
      const target=B.Quaternion.FromEulerAngles(0,0,sign*flex);
      node.rotationQuaternion=B.Quaternion.Slerp(node.rotationQuaternion||B.Quaternion.Identity(),target,weight).normalize();
    }
  };
  return update;
}

function instantiateActor(container, actor, prefix, custom, longHair = false) {
  const instance = container.instantiateModelsToScene(name => prefix + name, false, {doNotInstantiate: true});
  const mount = new B.TransformNode(prefix + 'mount', s);
  for (const node of instance.rootNodes) node.parent = mount;
  mount.computeWorldMatrix(true);
  for (const mesh of mount.getChildMeshes()) mesh.computeWorldMatrix(true);
  const {min, max} = mount.getHierarchyBoundingVectors();
  const scale = 1.8 / Math.max(.001, max.y - min.y);
  mount.scaling.setAll(scale);
  mount.position.set(-(min.x + max.x) * scale / 2, -min.y * scale, -(min.z + max.z) * scale / 2);
  mount.parent = actor;
  const clips = new Map(instance.animationGroups.map(group => [group.name.slice(prefix.length).toLowerCase(), group]));
  for (const clip of clips.values()) clip.stop();
  addCharacterMotions(clips, instance, prefix);
  // Blend exaggerated locomotion rotations toward the rig's neutral pose.
  const idleTracks = new Map((clips.get('idle')?.targetedAnimations || [])
    .filter(t => t.animation.targetProperty === 'rotationQuaternion')
    .map(t => [t.target, t.animation.getKeys()[0]?.value]));
  const hugClip = clips.get('hug');
  for (const track of clips.get('idle')?.targetedAnimations || []) {
    const name = track.target.name;
    const leg = /(?:Thigh|Shin|Foot|Toe)\.[RL]$/.test(name);
    const pelvisHeight = name.endsWith('Pelvis') && track.animation.targetProperty === 'position';
    if (!hugClip || (!leg && !pelvisHeight)) continue;
    const neutral = track.animation.getKeys()[0]?.value;
    if (!neutral) continue;
    const rest = track.animation.clone();
    rest.framePerSecond = 30;
    rest.setKeys([{frame:0,value:neutral.clone()},{frame:198,value:neutral.clone()}]);
    hugClip.addTargetedAnimation(rest,track.target);
  }
  for (const mode of custom ? ['walk','run'] : (longHair ? ['run'] : [])) {
    const clip = clips.get(mode);
    if (!clip) continue;
    for (const track of clip.targetedAnimations) {
      const anim = track.animation, name = track.target.name || '';
      const neutral = idleTracks.get(track.target);
      if (anim.targetProperty !== 'rotationQuaternion' || !neutral) continue;
      let amount = 1;
      if (/Pelvis|Spine|Chest|Neck|Head/i.test(name)) amount = mode === 'walk' ? .18 : .45;
      else if (/Thigh/i.test(name)) amount = mode === 'walk' ? .60 : .82;
      else if (/Shin/i.test(name)) amount = mode === 'walk' ? .45 : .68;
      else if (/Foot|Toe/i.test(name)) amount = mode === 'walk' ? .18 : .30;
      else if (/UpperArm|Forearm|Hand|Shoulder/i.test(name)) amount = mode === 'walk' ? .30 : .52;
      if (amount === 1) continue;
      const copy = anim.clone();
      copy.setKeys(anim.getKeys().map(key => ({...key,
        value: B.Quaternion.Slerp(neutral,key.value,amount).normalize()
      })));
      track.animation = copy;
    }
  }
  // Stabilize foot yaw and roll in locomotion using the idle orientation.
  for (const mode of custom ? ['walk','run'] : (longHair ? ['run'] : [])) {
    const clip=clips.get(mode);
    for(const track of clip?.targetedAnimations || []) {
      if(!/Foot|Toe/i.test(track.target.name||'') || track.animation.targetProperty!=='rotationQuaternion') continue;
      const neutral=idleTracks.get(track.target);
      if(!neutral) continue;
      const inverse=neutral.conjugate();
      const copy=track.animation.clone();
      copy.setKeys(track.animation.getKeys().map(key=>{
        const e=inverse.multiply(key.value).toEulerAngles();
        return {...key,value:neutral.multiply(B.Quaternion.FromEulerAngles(
          B.Scalar.Clamp(e.x,-.30,.30),e.y*.12,e.z*.10)).normalize()};
      }));
      track.animation=copy;
    }
  }
  const face = mount.getChildMeshes().find(mesh => mesh.material?.name === 'Harley eye animation');
  const faceMaterial = face?.material.clone(prefix + 'face');
  const faceTexture = faceMaterial?.albedoTexture?.clone();
  if (faceTexture) {
    // Keep the UV transform active in the face shader for both atlas frames.
    faceTexture.uScale = .999;
    faceMaterial.albedoTexture = faceTexture;
    face.material = faceMaterial;
  }
  let blinkIn = prefix === 'player-' ? 2.8 : 3.7, closedFor = 0, secondBlink = false;
  const playing = new Map();
  const animateSecondary = secondaryMotion(instance, actor, prefix, longHair);
  const joints = new Map((instance.skeletons[0]?.bones || []).map(b => [b.name.replace(prefix, ''), b.getTransformNode()]));
  return {
    walkSpeed: custom ? 1.17 : 0.66,
    joint(name) { return joints.get(name); },
    openHand(side,weight) { animateSecondary.openHand?.(side,weight); },
    closeHand(side,weight) { animateSecondary.closeHand?.(side,weight); },
    chestCenters() { return animateSecondary.chestCenters?.() || []; },
    impactState(name,side) {return animateSecondary.impactState?.(name,side) || null;},
    kick(name, side, impulse) { return animateSecondary.kick?.(name, side, impulse) || false; },
    pose(state, dt = .05, cadence = 1) {
      animateSecondary(state, dt, cadence);
      if (faceTexture) {
        if (closedFor > 0) {
          closedFor -= dt;
          if (closedFor <= 0) faceTexture.vOffset = 0;
        } else {
          blinkIn -= dt;
          if (blinkIn <= 0) {
            closedFor = .11;
            secondBlink = !secondBlink && Math.random() < .16;
            blinkIn = secondBlink ? .14 : 2.7 + Math.random()*2.2;
            faceTexture.vOffset = .5;
          }
        }
      }
      const next = clips.get(state) || clips.get('idle') || instance.animationGroups[0];
      if (!next) return;
      if (!playing.has(next)) {
        next.start(state !== 'greet' && state !== 'hug' && state !== 'pickup' && !state.startsWith('tap-'));
        next.setWeightForAllAnimatables(0);
        playing.set(next, 0);
      }
      next.speedRatio += (cadence - next.speedRatio) * (1 - Math.exp(-dt * 10));
      for (const [clip, oldWeight] of playing) {
        const rate = state==='hug' || clip.name.endsWith('hug') ? 3.7 : 7;
        const weight = clip === next ? Math.min(1, oldWeight + dt*rate) : Math.max(0, oldWeight - dt*rate);
        clip.setWeightForAllAnimatables(weight);
        if (weight > 0) playing.set(clip, weight);
        else { clip.stop(); playing.delete(clip); }
      }
    },
    dispose() {
      animateSecondary.dispose?.();
      faceMaterial?.dispose(false,false);
      faceTexture?.dispose();
      instance.dispose();
      mount.dispose();
    }
  };
}


/* A fitted partner retains its own geometry, bone centers and skin weights.
   Copy the current Harley locomotion clips by joint NAME rather than joint index. */
let harleyRigURL=null, partnerImportToken=0, partnerRestoreStarted=false;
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
function attachHarleyClips(ivyBuffer,harleyBuffer){
  const target=readRigGLB(ivyBuffer), source=readRigGLB(harleyBuffer);
  const j=target.json,r=source.json;
  if(j.extras?.game2Rig!=='harley-compatible'||!j.skins?.[0]||!j.meshes?.length)throw Error('Select the fitted Poison_Ivy_Harley_Rig.glb file');
  const nodeIndex=new Map(j.nodes.map((n,i)=>[n.name,i]));
  const missing=r.skins[0].joints.map(i=>r.nodes[i].name).filter(n=>!nodeIndex.has(n));
  if(missing.length)throw Error('Rig joints missing: '+missing.join(', '));
  const chunks=[{at:0,bytes:target.bin}];let end=target.bin.length;
  const viewMap=new Map(),accessorMap=new Map();
  function cloneView(i){
    if(viewMap.has(i))return viewMap.get(i);
    const src=r.bufferViews[i];if(src.buffer!==0)throw Error('External animation buffer unsupported');
    const offset=src.byteOffset||0,bytes=source.bin.slice(offset,offset+src.byteLength);
    end=(end+3)&~3;const at=end;end+=bytes.length;chunks.push({at,bytes});
    const result=j.bufferViews.length;j.bufferViews.push({...src,buffer:0,byteOffset:at});viewMap.set(i,result);return result;
  }
  function cloneAccessor(i){
    if(accessorMap.has(i))return accessorMap.get(i);
    const a=r.accessors[i];if(a.sparse)throw Error('Sparse animation accessor unsupported');
    const result=j.accessors.length;j.accessors.push({...a,bufferView:cloneView(a.bufferView)});accessorMap.set(i,result);return result;
  }
  const moves=[];
  j.animations=(r.animations||[]).filter(a=>['idle','walk','run'].includes(a.name.toLowerCase())).map(a=>{
    const samplers=a.samplers.map(k=>({...k,input:cloneAccessor(k.input),output:cloneAccessor(k.output)}));
    const channels=a.channels.map(ch=>{
      const node=r.nodes[ch.target.node],dest=nodeIndex.get(node.name);
      if(dest===undefined)throw Error('Animation joint missing: '+node.name);
      if(ch.target.path==='translation'){
        const from=node.translation||[0,0,0],to=j.nodes[dest].translation||[0,0,0];
        moves.push({access:samplers[ch.sampler].output,delta:to.map((x,k)=>x-from[k]),interpolation:samplers[ch.sampler].interpolation});
      }
      return {...ch,target:{...ch.target,node:dest}};
    });
    return {...a,samplers,channels};
  });
  if(j.animations.length!==3)throw Error('Expected Harley idle, walk and run clips');
  const bin=new Uint8Array(end);for(const c of chunks)bin.set(c.bytes,c.at);
  const dv=new DataView(bin.buffer),done=new Set();
  for(const m of moves){
    if(done.has(m.access))continue;done.add(m.access);
    const a=j.accessors[m.access],v=j.bufferViews[a.bufferView];
    if(a.componentType!==5126||a.type!=='VEC3')throw Error('Unexpected animation translation type');
    const start=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||12;
    for(let i=0;i<a.count;i++){
      if(m.interpolation==='CUBICSPLINE'&&i%3!==1)continue;
      for(let k=0;k<3;k++){const p=start+i*stride+k*4;dv.setFloat32(p,dv.getFloat32(p,true)+m.delta[k],true);}
    }
    delete a.min;delete a.max;
  }
  j.buffers[0].byteLength=bin.length;
  return encodeRigGLB(j,bin);
}
function partnerDB(){
  return new Promise((resolve,reject)=>{
    const q=indexedDB.open('game2-fitted-partner',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('rigs');
    q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  });
}
async function savedPartner(mode,data){
  const db=await partnerDB();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('rigs',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('rigs');
    const q=mode==='get'?store.get('ivy'):mode==='delete'?store.delete('ivy'):store.put(data,'ivy');
    tx.oncomplete=()=>resolve(q.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
async function loadIvyPartner(buffer,persist=true){
  if(!activeCharacters?.replacePartner||!harleyRigURL){statusLine.textContent='Wait for Harley to finish loading, then import Ivy';return;}
  const token=++partnerImportToken, owner=activeCharacters;
  let container=null,character=null,objectURL=null;
  try{
    statusLine.textContent='Fitting Ivy · loading shared animations…';
    const response=await fetch(harleyRigURL);if(!response.ok)throw Error('Harley animation source unavailable');
    const fitted=attachHarleyClips(buffer,await response.arrayBuffer());
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    objectURL=URL.createObjectURL(new Blob([fitted],{type:'model/gltf-binary'}));
    container=await B.SceneLoader.LoadAssetContainerAsync('',objectURL,s,null,'.glb');
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    if(!container.skeletons.length||container.animationGroups.length<3)throw Error('Fitted rig or animation clips failed to load');
    character=instantiateActor(container,actors[1],'npc-',false,true);
    if(!character.joint('Hand.R')||!character.joint('Head')||!character.joint('HairTip.L'))throw Error('Fitted joints did not bind');
    owner.replacePartner(character,container);
    character=null;container=null;
    statusLine.textContent='Harley + Ivy ready · shared mechanics';
    if(persist)try{await savedPartner('put',buffer);}catch(e){console.warn('Ivy save failed',e);statusLine.textContent+=' · not saved on device';}
  }catch(e){console.error('Ivy import',e);if(token===partnerImportToken)statusLine.textContent='Ivy import failed · '+e.message;}
  finally{character?.dispose();container?.dispose();if(objectURL)URL.revokeObjectURL(objectURL);}
}
async function restoreIvy(){
  if(partnerRestoreStarted)return;partnerRestoreStarted=true;
  let data=null;
  try{data=await savedPartner('get');}catch(e){console.warn('Ivy restore',e);}
  if(partnerImportToken!==0)return;
  if(!data){
    try{
      const response=await fetch('assets/ivy.glb');
      if(response.ok){
        const candidate=await response.arrayBuffer();
        if(candidate.byteLength>=20&&new DataView(candidate).getUint32(0,true)===0x46546c67)data=candidate;
      }
    }catch(e){console.warn('Bundled Ivy unavailable',e);}
  }
  if(data&&partnerImportToken===0)await loadIvyPartner(data,false);
}
document.getElementById('ivy-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{await loadIvyPartner(await file.arrayBuffer());}catch(e){statusLine.textContent='Ivy file error · '+e.message;}
};
document.getElementById('ivy-reset').onclick=async()=>{
  ++partnerImportToken;try{await savedPartner('delete');}catch(e){console.warn(e);}
  if(harleyRigURL)loadCharacters(harleyRigURL);
};

async function loadCharacters(url, custom = false) {
  const token = ++requestId;
  ++partnerImportToken;
  if(!custom)harleyRigURL=url;
  let container;
  const instances = [];
  try {
    statusLine.textContent = 'Loading character…';
    container = await B.SceneLoader.LoadAssetContainerAsync('', url, s, null, '.glb');
    if (token !== requestId) return;
    if (!container.meshes.some(m => m.getTotalVertices())) throw new Error('Empty model');
    for (let i = 0; i < actors.length; i++) {
      instances.push(instantiateActor(container, actors[i], i ? 'npc-' : 'player-', custom));
    }
    activeCharacters?.dispose();
    for (const v of visuals) {
      for (const part of v.parts) part.dispose();
      for (const limb of v.limbs) limb.dispose();
    }
    visuals = instances.map(character => ({parts: [], limbs: [], character}));
    const owned = container;
    let partnerContainer=null;
    activeCharacters = {
      replacePartner(character,asset){
        const old=instances[1],oldAsset=partnerContainer;
        instances[1]=character;partnerContainer=asset;
        visuals[1]={parts:[],limbs:[],character};character.pose('idle');
        old?.dispose();oldAsset?.dispose();
      },
      dispose(){instances.forEach(i=>i.dispose());partnerContainer?.dispose();owned.dispose();}
    };
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = custom ? 'Imported character' : 'Character ready · drag to orbit';
    if(!custom&&!partnerRestoreStarted){partnerImportToken=0;void restoreIvy();}
  } catch (error) {
    instances.forEach(i => i.dispose());
    if (token === requestId) statusLine.textContent = 'Character could not load · ' + error.message;
  } finally {
    container?.dispose();
    if (custom) URL.revokeObjectURL(url);
  }
}
document.getElementById('file').onchange = event => {
  const file = event.target.files[0];
  if (file) loadCharacters(URL.createObjectURL(file), true);
  event.target.value = '';
};
loadCharacters('assets/character.glb');
