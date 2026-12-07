let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function secondaryMotion(instance, actor, prefix, longHair, fittedPartner, expressiveGait = false) {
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
      curl: relaxedCurl[digit][Number(segment)-1] * (expressiveGait ? 1.36 : fittedPartner ? .66 : 1)};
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

// Keep the ankle at its ground contact while the actor advances. Solve the
// two bone chain in world space, then apply the rotations in parent space.
function plantWalkingFeet(scene, actor, joints) {
  const legs = ['L', 'R'].map(side => ({
    thigh: joints.get('Thigh.' + side),
    shin: joints.get('Shin.' + side),
    foot: joints.get('Foot.' + side),
    weight: 0, anchor: null, previous: null, idleHeight: null, saved: []
  })).filter(leg => leg.thigh && leg.shin && leg.foot);
  let walking = false;
  const position = node => {
    node.computeWorldMatrix(true);
    return node.getAbsolutePosition().clone();
  };
  const restore = () => {
    for (const leg of legs) {
      for (const [joint, rotation] of leg.saved) joint.rotationQuaternion = rotation;
      leg.saved.length = 0;
    }
  };
  function aim(leg, joint, origin, from, to) {
    const inverse = B.Matrix.Invert(joint.parent.computeWorldMatrix(true));
    const a = B.Vector3.TransformNormal(from.subtract(origin), inverse).normalize();
    const b = B.Vector3.TransformNormal(to.subtract(origin), inverse).normalize();
    const cross = B.Vector3.Cross(a, b);
    const dot = B.Vector3.Dot(a, b);
    if (dot < -.995 || joint.rotationQuaternion == null) return;
    leg.saved.push([joint, joint.rotationQuaternion]);
    const turn = new B.Quaternion(cross.x, cross.y, cross.z, 1 + dot).normalize();
    joint.rotationQuaternion = turn.multiply(joint.rotationQuaternion).normalize();
    joint.computeWorldMatrix(true);
  }
  const before = scene.onBeforeAnimationsObservable.add(restore);
  const after = scene.onAfterAnimationsObservable.add(() => {
    const root = position(actor);
    const forward = new B.Vector3(Math.sin(actor.rotation.y), 0, Math.cos(actor.rotation.y));
    for (const leg of legs) {
      const foot = position(leg.foot);
      const height = foot.y - root.y;
      const relative = foot.subtract(root);
      const movingBack = leg.previous &&
        B.Vector3.Dot(relative.subtract(leg.previous), forward) < -.0003;
      leg.previous = relative;
      if (!walking) {
        leg.anchor = null;
        leg.weight = 0;
        leg.idleHeight = height;
        continue;
      }
      const floor = leg.idleHeight ?? .11;
      if (!leg.anchor && movingBack && height < floor + .014) {
        leg.anchor = foot.clone();
      }
      if (!leg.anchor) continue;
      const error = B.Vector3.Distance(foot, leg.anchor);
      const release = height > floor + .028 || error > .105;
      leg.weight += ((release ? 0 : 1) - leg.weight) * .37;
      if (release && leg.weight < .06) {
        leg.anchor = null;
        leg.weight = 0;
        continue;
      }
      const hip = position(leg.thigh);
      const knee = position(leg.shin);
      const upper = B.Vector3.Distance(hip, knee);
      const lower = B.Vector3.Distance(knee, foot);
      const target = B.Vector3.Lerp(foot, leg.anchor, leg.weight);
      const travel = target.subtract(hip);
      const distance = B.Scalar.Clamp(travel.length(), Math.abs(upper - lower) + .002, upper + lower - .002);
      const direction = travel.normalize();
      const kneeAlong = (upper * upper - lower * lower + distance * distance) / (2 * distance);
      const plane = knee.subtract(hip);
      const bend = plane.subtract(direction.scale(B.Vector3.Dot(plane, direction)));
      if (bend.lengthSquared() < 1e-8) continue;
      const desiredKnee = hip.add(direction.scale(kneeAlong)).add(
        bend.normalize().scale(Math.sqrt(Math.max(0, upper * upper - kneeAlong * kneeAlong))));
      aim(leg, leg.thigh, hip, knee, desiredKnee);
      const newKnee = position(leg.shin);
      aim(leg, leg.shin, newKnee, position(leg.foot), hip.add(direction.scale(distance)));
    }
  });
  return {
    set active(value) { walking = value; },
    dispose() {
      restore();
      scene.onBeforeAnimationsObservable.remove(before);
      scene.onAfterAnimationsObservable.remove(after);
    }
  };
}

// Fixed base clothing: independent of wardrobe and shared by all current actors.
// The setting is deliberately session-only; each fresh game starts covered.
let game2CoverageEnabled=true;
function setGame2Coverage(enabled){
  game2CoverageEnabled=Boolean(enabled);
  for(const v of visuals)v.character?.setCoverage?.(game2CoverageEnabled);
  const button=document.getElementById('new-coverage');
  if(button){button.setAttribute('aria-pressed',String(!game2CoverageEnabled));button.textContent='New';}
  const state=document.getElementById('new-coverage-state');
  if(state)state.textContent=game2CoverageEnabled?'Default clothing: on':'Default clothing: off';
}
document.addEventListener('DOMContentLoaded',()=>{
  const anchor=document.getElementById('refresh-game');
  if(!anchor||document.getElementById('new-coverage'))return;
  const button=document.createElement('button');
  button.id='new-coverage';button.type='button';button.textContent='New';
  button.style.cssText='display:block;width:100%;padding:15px';
  const state=document.createElement('small');state.id='new-coverage-state';
  state.style.cssText='display:block;margin:4px 0;color:#c4dacc';
  anchor.before(button,state);
  button.onclick=()=>setGame2Coverage(!game2CoverageEnabled);
  setGame2Coverage(true);
},{once:true});
function fixedBaseClothing(mount,actor,prefix,stature){
  const overlays=[];
  let fabric=null;
  const VK=B.VertexBuffer;
  const female=actor.metadata?.gender!=='male'; // current named cast are women
  const height=1.8*stature;
  try{
    actor.computeWorldMatrix(true);
    const inv=actor.getWorldMatrix().clone().invert();
    for(const source of mount.getChildMeshes()){
      if(!(source instanceof B.Mesh)||!source.skeleton||!source.getTotalVertices())continue;
      const materialName=source.material?.name||'';
      if(/hair|eye|face|teeth|mouth|brow|lash/i.test(materialName)&&!/body|skin/i.test(materialName))continue;
      const pos=source.getVerticesData(VK.PositionKind),norm=source.getVerticesData(VK.NormalKind),indices=source.getIndices();
      if(!pos||!norm||!indices?.length)continue;
      const ji=source.getVerticesData(VK.MatricesIndicesKind),jw=source.getVerticesData(VK.MatricesWeightsKind);
      const upperBones=new Set(),lowerBones=new Set();
      source.skeleton.bones.forEach((bone,i)=>{
        const index=bone.getIndex?.();const k=index>=0?index:i;
        if(/Spine|Chest|Neck|Shoulder/i.test(bone.name))upperBones.add(k);
        if(/Pelvis|Spine|Hip|Thigh/i.test(bone.name))lowerBones.add(k);
      });
      source.computeWorldMatrix(true);
      const matrix=source.getWorldMatrix().multiply(inv);
      const point=new B.Vector3(),x=new Float32Array(pos.length/3),y=new Float32Array(pos.length/3);
      const upper=new Float32Array(x.length),lower=new Float32Array(x.length);
      for(let i=0;i<x.length;i++){
        B.Vector3.TransformCoordinatesFromFloatsToRef(pos[i*3],pos[i*3+1],pos[i*3+2],matrix,point);
        x[i]=point.x/height;y[i]=point.y/height;
        if(ji&&jw){
          for(let k=0;k<4;k++){const j=ji[i*4+k],w=jw[i*4+k];if(upperBones.has(j))upper[i]+=w;if(lowerBones.has(j))lower[i]+=w;}
        }
      }
      const cut=[];
      for(let t=0;t<indices.length;t+=3){
        const a=indices[t],b=indices[t+1],d=indices[t+2];
        const xx=(x[a]+x[b]+x[d])/3,yy=(y[a]+y[b]+y[d])/3;
        const torso=(upper[a]+upper[b]+upper[d])/3,hips=(lower[a]+lower[b]+lower[d])/3;
        const shorts=yy>=.33&&yy<=.55&&Math.abs(xx)<.185&&(!ji||!jw||!lowerBones.size||hips>.22);
        const top=female&&yy>=.565&&yy<=.75&&Math.abs(xx)<.18&&(!ji||!jw||!upperBones.size||torso>.25);
        if(shorts||top)cut.push(a,b,d);
      }
      if(!cut.length)continue;
      if(!fabric){fabric=new B.PBRMaterial(prefix+'fixed-base-clothing',s);fabric.albedoColor=new B.Color3(.035,.047,.063);fabric.metallic=0;fabric.roughness=.95;fabric.backFaceCulling=false;}
      const layer=source.clone(prefix+'fixed-base-'+overlays.length,source.parent,true);
      if(!layer)continue;
      overlays.push(layer);
      layer.makeGeometryUnique();
      const padded=Float32Array.from(pos);
      const offset=Math.max(.001,source.getBoundingInfo().boundingBox.extendSize.y*.005);
      for(let k=0;k<padded.length;k++)padded[k]+=norm[k]*offset;
      layer.setVerticesData(VK.PositionKind,padded,false,3);
      layer.setIndices(cut,x.length);
      layer.skeleton=source.skeleton;
      layer.material=fabric;layer.useVertexColors=false;layer.hasVertexAlpha=false;
      layer.isPickable=false;layer.setEnabled(game2CoverageEnabled);
    }
  }catch(error){console.warn('Fixed base clothing could not be created',prefix,error);for(const layer of overlays)layer.dispose();overlays.length=0;fabric?.dispose();fabric=null;}
  return {set(on){for(const layer of overlays)layer.setEnabled(on);},dispose(){for(const layer of overlays)layer.dispose();fabric?.dispose();},count:overlays.length};
}

function instantiateActor(container, actor, prefix, custom, longHair = false, fittedPartner = false, stature = 1, naturalStance = false, relaxedArms = false, groundedWalk = false, expressiveGait = false, plantedWalk = false) {
  const instance = container.instantiateModelsToScene(name => prefix + name, false, {doNotInstantiate: true});
  const mount = new B.TransformNode(prefix + 'mount', s);
  for (const node of instance.rootNodes) node.parent = mount;
  mount.computeWorldMatrix(true);
  for (const mesh of mount.getChildMeshes()) mesh.computeWorldMatrix(true);
  const {min, max} = mount.getHierarchyBoundingVectors();
  const scale = 1.8 * stature / Math.max(.001, max.y - min.y);
  // Keep the fit on the actor mount so the face, hair, limbs and rig scale together.
  const fittedProportions = fittedPartner && !naturalStance;
  const width = scale * (fittedProportions ? 1.06 : 1);
  const height = scale * (fittedProportions ? .96 : 1);
  const depth = scale * (fittedProportions ? 1.035 : 1);
  mount.scaling.set(width, height, depth);
  mount.position.set(-(min.x + max.x) * width / 2, -min.y * height, -(min.z + max.z) * depth / 2);
  mount.parent = actor;
  const clips = new Map(instance.animationGroups.map(group => [group.name.slice(prefix.length).toLowerCase(), group]));
  for (const clip of clips.values()) clip.stop();
  if (naturalStance) {
    const correction = B.Quaternion.FromEulerAngles(0, 0, .058);
    for (const mode of ['idle', 'walk', 'run']) {
      for (const track of clips.get(mode)?.targetedAnimations || []) {
        if (track.target.name !== prefix + 'Spine' || track.animation.targetProperty !== 'rotationQuaternion') continue;
        const animation = track.animation.clone();
        animation.setKeys(animation.getKeys().map(key => ({
          ...key, value: correction.multiply(key.value).normalize()
        })));
        track.animation = animation;
      }
    }
  }

  if (relaxedArms) {
    for (const mode of ['idle', 'walk', 'run']) {
      for (const track of clips.get(mode)?.targetedAnimations || []) {
        const joint = track.target.name.slice(prefix.length);
        const match = /^(UpperArm|Forearm|Hand)\.([RL])$/.exec(joint);
        if (!match || track.animation.targetProperty !== 'rotationQuaternion') continue;
        const [, part, side] = match;
        const direction = side === 'R' ? -1 : 1;
        const animation = track.animation.clone();
        const neutralArms = relaxedArms >= 2;
        const straightWrist = relaxedArms === 3 && part === 'Hand';
        const correction = B.Quaternion.FromEulerAngles(
          part === 'Forearm' ? (neutralArms ? -.025 : .045) : 0,
          part === 'Hand' && !straightWrist ? direction * (neutralArms ? .015 : .05) : 0,
          direction * (part === 'UpperArm' ? (neutralArms ? -.020 : -.035) : part === 'Hand' && !straightWrist ? .015 : 0)
        );
        animation.setKeys(animation.getKeys().map(key => ({
          ...key,
          value: correction.multiply(neutralArms && part !== 'UpperArm'
            ? B.Quaternion.Slerp(B.Quaternion.Identity(), key.value, part === 'Forearm' ? .46 : straightWrist ? .14 : .62)
            : key.value).normalize()
        })));
        track.animation = animation;
      }
    }
  }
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
  if (groundedWalk) {
    // Keep the lateral shift small and use the actual stride to time it.
    const walk = clips.get('walk');
    const thigh = walk?.targetedAnimations.find(track =>
      track.target.name === prefix + 'Thigh.L' && track.animation.targetProperty === 'rotationQuaternion');
    const pelvis = walk?.targetedAnimations.find(track =>
      track.target.name === prefix + 'Pelvis' && track.animation.targetProperty === 'position');
    if (thigh && pelvis) {
      const stride = thigh.animation.getKeys();
      const neutral = idleTracks.get(thigh.target) || B.Quaternion.Identity();
      const inverse = neutral.conjugate();
      const positionKeys = pelvis.animation.getKeys();
      if (positionKeys.length && stride.length >= 2) {
        const first = stride[0].frame;
        const last = stride[stride.length - 1].frame;
        const animation = pelvis.animation.clone();
        animation.setKeys(positionKeys.map(key => {
          const value = key.value.clone();
          const frame = first + (last - first) * (key.frame - positionKeys[0].frame) /
            Math.max(1, positionKeys[positionKeys.length - 1].frame - positionKeys[0].frame);
          const pose = stride.reduce((nearest, sample) =>
            Math.abs(sample.frame - frame) < Math.abs(nearest.frame - frame) ? sample : nearest);
          const pitch = inverse.multiply(pose.value).toEulerAngles().x;
          value.x += B.Scalar.Clamp(pitch * .033, -.010, .010);
          return {...key, value};
        }));
        pelvis.animation = animation;
      }
    }
    for (const mode of ['idle', 'walk']) {
      for (const track of clips.get(mode)?.targetedAnimations || []) {
        const match = /^(Thigh|Shin)\.([RL])$/.exec(track.target.name.slice(prefix.length));
        if (!match || track.animation.targetProperty !== 'rotationQuaternion') continue;
        const [, joint, side] = match;
        const roll = (side === 'R' ? 1 : -1) * (joint === 'Thigh' ? .020 : -.029);
        const correction = B.Quaternion.FromEulerAngles(0, 0, roll);
        const animation = track.animation.clone();
        animation.setKeys(animation.getKeys().map(key => ({
          ...key, value: correction.multiply(key.value).normalize()
        })));
        track.animation = animation;
      }
    }
  }
  if (expressiveGait) {
    for (const mode of ['idle', 'walk']) {
      for (const track of clips.get(mode)?.targetedAnimations || []) {
        const name = track.target.name.slice(prefix.length);
        const animation = track.animation.clone();
        const keys = animation.getKeys();
        if (!keys.length) continue;
        const span = Math.max(1, keys[keys.length - 1].frame - keys[0].frame);
        if (name === 'Pelvis' && animation.targetProperty === 'position' && mode === 'idle') {
          animation.setKeys(keys.map(key => {
            const value = key.value.clone();
            value.x += .010;
            return {...key, value};
          }));
        } else if (animation.targetProperty === 'rotationQuaternion') {
          const match = /^(Thigh|Shin|Foot|UpperArm|Forearm)\.([RL])$/.exec(name);
          if (!match && name !== 'Spine') continue;
          const [, part, side] = match || ['', 'Spine', 'L'];
          const direction = side === 'L' ? 1 : -1;
          animation.setKeys(keys.map(key => {
            const phase = 2 * Math.PI * (key.frame - keys[0].frame) / span;
            const stride = Math.sin(phase) * direction;
            const pitch = mode === 'walk'
              ? {UpperArm: -.073 * stride, Forearm: -.027 * Math.sin(phase - .38) * direction,
                  Foot: .065 * Math.sin(phase + .55) * direction}[part] || 0
              : side === 'R' ? {Thigh: .013, Shin: -.026, Foot: .013}[part] || 0 : 0;
            const roll = part === 'Spine' && mode === 'idle' ? -.025 : 0;
            const twist = plantedWalk && part === 'Spine' && mode === 'walk' ? -.042 * Math.sin(phase) : 0;
            const correction = B.Quaternion.FromEulerAngles(pitch, twist, roll);
            return {...key, value: correction.multiply(key.value).normalize()};
          }));
        } else continue;
        track.animation = animation;
      }
    }
  }
  const face = mount.getChildMeshes().find(mesh =>
    ['Harley eye animation', 'Harley expression atlas', 'Barbara expression atlas'].includes(mesh.material?.name));
  const expressionAtlas = face?.material?.name?.endsWith('expression atlas') === true;
  const faceMaterial = face?.material.clone(prefix + 'face');
  const faceTexture = faceMaterial?.albedoTexture?.clone();
  if (faceTexture) {
    // Keep the UV transform active in the face shader for both atlas frames.
    faceTexture.uScale = expressionAtlas ? .5 : .999;
    if (expressionAtlas) faceTexture.vScale = .5;
    faceMaterial.albedoTexture = faceTexture;
    face.material = faceMaterial;
  }
  let blinkIn = prefix === 'player-' ? 2.8 : 3.7, closedFor = 0, secondBlink = false;
  let glanceIn = 1.7, glanceFor = 0, glanceFrame = 0;
  function displayFace(frame) {
    faceTexture.uOffset = expressionAtlas ? (frame % 2) * .5 : 0;
    faceTexture.vOffset = expressionAtlas ? Math.floor(frame / 2) * .5 : frame * .5;
  }
  const playing = new Map();
  const animateSecondary = secondaryMotion(instance, actor, prefix, longHair, fittedPartner, expressiveGait);
  const joints = new Map((instance.skeletons[0]?.bones || []).map(b => [b.name.replace(prefix, ''), b.getTransformNode()]));
  const footPlant = plantedWalk ? plantWalkingFeet(s, actor, joints) : null;
  const coverage=fixedBaseClothing(mount,actor,prefix,stature);
  return {
    setCoverage(on){coverage.set(on);},
    coverageCount:coverage.count,
    walkSpeed: custom ? 1.17 : 0.66,
    joint(name) { return joints.get(name); },
    openHand(side,weight) { animateSecondary.openHand?.(side,weight); },
    closeHand(side,weight) { animateSecondary.closeHand?.(side,weight); },
    chestCenters() { return animateSecondary.chestCenters?.() || []; },
    impactState(name,side) {return animateSecondary.impactState?.(name,side) || null;},
    kick(name, side, impulse) { return animateSecondary.kick?.(name, side, impulse) || false; },
    pose(state, dt = .05, cadence = 1) {
      if (footPlant) footPlant.active = state === 'walk';
      animateSecondary(state, dt, cadence);
      if (faceTexture) {
        if (closedFor > 0) {
          closedFor -= dt;
          if (closedFor <= 0) displayFace(glanceFrame);
        } else {
          blinkIn -= dt;
          if (blinkIn <= 0) {
            closedFor = .11;
            secondBlink = !secondBlink && Math.random() < .16;
            blinkIn = secondBlink ? .14 : 2.7 + Math.random()*2.2;
            displayFace(1);
          }
        }
        if (expressionAtlas) {
          if (glanceFor > 0) {
            glanceFor -= dt;
            if (glanceFor <= 0 || state !== 'idle') glanceFor = glanceFrame = 0;
          } else if (state === 'idle' && (glanceIn -= dt) <= 0) {
            glanceFrame = Math.random() < .5 ? 2 : 3;
            glanceFor = .22 + Math.random() * .22;
            glanceIn = 1.8 + Math.random() * 2.5;
          }
          if (closedFor <= 0) displayFace(glanceFrame);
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
      footPlant?.dispose();
      coverage.dispose();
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

// Fit a fresh copy so restoring an import never applies the correction twice.
function refinePartnerRig(buffer,kind){
  const {json:j,bin:source}=readRigGLB(buffer);
  if (j.extras?.trellisBody === 1) return buffer;
  const bin=source.slice(),dv=new DataView(bin.buffer);
  const skin=j.skins?.[0];if(!skin)return buffer;
  const joints=skin.joints,names=joints.map(i=>j.nodes[i].name),id=new Map(names.map((n,i)=>[n,i]));
  const parent=new Map();j.nodes.forEach((n,i)=>(n.children||[]).forEach(k=>parent.set(k,i)));
  const world=new Map();
  function at(i){if(world.has(i))return world.get(i);const n=j.nodes[i],p=parent.get(i),q=n.translation||[0,0,0],a=p===undefined?[0,0,0]:at(p);const v=q.map((x,k)=>x+a[k]);world.set(i,v);return v;}
  for(const i of joints)at(i);
  function bone(n){const i=id.get(n);if(i===undefined)throw Error('Missing '+n);return at(joints[i]);}
  const r=bone('Thigh.R'),l=bone('Thigh.L'),rk=bone('Shin.R'),lk=bone('Shin.L'),rf=bone('Foot.R'),lf=bone('Foot.L');
  const mid=(r[0]+l[0])/2,hip=(r[1]+l[1])/2,knee=(rk[1]+lk[1])/2,foot=(rf[1]+lf[1])/2,len=hip-foot;
  if(!(len>.35&&len<1.5))return buffer;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  // The third character's source was measured: the lower legs fan outward.
  // Ivy instead needs a modest outward separation below the hip.
  const amount=kind==='ivy'?.060:.088;
  const signR=Math.sign(r[0]-mid)||-1, signL=-signR;
  function offset(y,side){
    const d=(hip-y)/len;
    // Move the inner thigh apart earlier, without widening the hips or spreading the ankles excessively.
    if(kind==='ivy')return side*amount*smooth((d-.035)/.34)*(1-.36*smooth((d-.52)/.48));
    return -side*amount*smooth(d/.86);
  }
  function sideOf(x){return x<mid?-1:1;}
  function access(i){const a=j.accessors[i],v=j.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],sz={5121:1,5123:2,5125:4,5126:4}[a.componentType];if(!n||!sz||a.sparse)throw Error('Unsupported leg repair accessor');const base=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*sz;
    function get(i,k=0){const p=base+i*stride+k*sz;return a.componentType===5126?dv.getFloat32(p,true):a.componentType===5125?dv.getUint32(p,true):a.componentType===5123?dv.getUint16(p,true):dv.getUint8(p);}
    function set(i,k,x){const p=base+i*stride+k*sz;if(a.componentType===5126)dv.setFloat32(p,x,true);else if(a.componentType===5125)dv.setUint32(p,x,true);else if(a.componentType===5123)dv.setUint16(p,x,true);else dv.setUint8(p,x);}
    return {a,n,get,set};
  }
  const shifts=new Map(),legNames=/^(Thigh|Shin|Foot|Toe)\.[RL]$/;
  const digits=/^(Index|Middle|Ring|Little|Thumb)[123]\.([RL])$/;
  const hasReplacementHands=j.extras?.sculptRevision===37 && j.meshes[0]?.primitives.length===6;
  const hands=hasReplacementHands ? ['R','L'].map(side=>({
    center:bone('Hand.'+side), forearm:id.get('Forearm.'+side), hand:id.get('Hand.'+side),
    seam:kind==='ivy'?.025:-.05492
  })) : [];
  // The forearm and replacement hand duplicate their shared rim. Give the
  // matching vertices identical weights even when the incoming weights differ.
  function blendWrist(J,W,i,fit,y) {
    const {forearm,hand,seam}=fit;
    const distance=y-seam;
    const strength=1-smooth((Math.abs(distance)-.001)/.026);
    if(!strength) return;
    const weights=new Map();
    for(let k=0;k<4;k++){
      const joint=J.get(i,k),weight=W.get(i,k);
      weights.set(joint,(weights.get(joint)||0)+weight*(1-strength));
    }
    const handWeight=smooth((.027-distance)/.054);
    weights.set(forearm,(weights.get(forearm)||0)+strength*(1-handWeight));
    weights.set(hand,(weights.get(hand)||0)+strength*handWeight);
    const ranked=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=ranked.reduce((sum,[,weight])=>sum+weight,0);
    for(let k=0;k<4;k++){
      J.set(i,k,ranked[k]?.[0]||0);
      W.set(i,k,(ranked[k]?.[1]||0)/total);
    }
  }
  function handFit(y,wristY) {
    const distance=Math.max(0,wristY-y);
    const t=Math.min(1,distance/.048);
    const blend=smooth(t);
    const slope=6*t*(1-t)/.048;
    // Preserve finger length and broaden Harley's palm slightly.
    const widthGain=kind==='ivy'?0:.07;
    return {width:1+widthGain*blend,widthSlope:-widthGain*slope};
  }
  function handShift(x,y,z,wrist) {
    const {width}=handFit(y,wrist[1]);
    return [(x-wrist[0])*(width-1),0,(z-wrist[2])*(width-1)];
  }
  for(const i of joints){
    const name=j.nodes[i].name,p=at(i),digit=digits.exec(name);
    if(legNames.test(name)) shifts.set(i,[offset(p[1],name.endsWith('.R')?signR:signL),0,0]);
    else if(hasReplacementHands && digit) shifts.set(i,handShift(...p,hands[digit[2]==='R'?0:1].center));
  }
  const positionKey=(x,y,z)=>`${x},${y},${z}`;
  for(const [index,fit] of hands.entries()){
    const handMesh=j.meshes[0].primitives[5-index];
    const positions=access(handMesh.attributes.POSITION);
    fit.rim=new Set();
    for(let i=0;i<positions.a.count;i++){
      const y=positions.get(i,1);
      if(Math.abs(y-fit.seam)<.00001){
        fit.rim.add(positionKey(positions.get(i,0),y,positions.get(i,2)));
      }
    }
  }
  const ib=access(skin.inverseBindMatrices),zero=[0,0,0];
  for (const [index,i] of joints.entries()) {
    const shift=shifts.get(i)||zero, parentShift=shifts.get(parent.get(i))||zero;
    if(shift===zero && parentShift===zero) continue;
    const node=j.nodes[i];
    node.translation=(node.translation||zero).map((v,k)=>v+shift[k]-parentShift[k]);
    for(let k=0;k<3;k++) ib.set(index,12+k,ib.get(index,12+k)-shift[k]);
  }
  // Check and correct cross-leg weight assignments, then remove only triangles
  // bridging the two leg regions well below the hip, never the hip surface.
  const edited=new Set(),indexEdited=new Set();let moved=0,reweighted=0,bridges=0;
  for(const mesh of j.meshes)for(const [primitiveIndex,p] of mesh.primitives.entries()){
    // Revision 37 has separate replacement hand surfaces after the body and hair.
    const replacement=mesh===j.meshes[0] && primitiveIndex>=4 ? hands[5-primitiveIndex] : null;
    const a=p.attributes;if(a.POSITION===undefined||a.JOINTS_0===undefined||a.WEIGHTS_0===undefined)continue;
    const P=access(a.POSITION),J=access(a.JOINTS_0),W=access(a.WEIGHTS_0),N=a.NORMAL===undefined?null:access(a.NORMAL);
    if(W.a.componentType!==5126)throw Error('Unsupported normalized leg weights');
    const region=new Int8Array(P.a.count);
    for(let i=0;i<P.a.count;i++){
      const x=P.get(i,0),y=P.get(i,1),side=sideOf(x);
      if(hasReplacementHands && !edited.has(a.POSITION)){
        const z=P.get(i,2);
        const fit=replacement || hands.find(({center,seam})=>
          Math.abs(y-seam)<.027 && Math.abs(x-center[0])<.056 && Math.abs(z-center[2])<.075);
        if(fit){
          // Body vertices near a hanging hand can belong to the hip. Only
          // apply the forearm side of the blend to arm-weighted vertices.
          let armWeight=0;
          for(let k=0;k<4;k++){
            const joint=J.get(i,k);
            if(joint===fit.forearm||joint===fit.hand)armWeight+=W.get(i,k);
          }
          if(replacement||armWeight>.35||fit.rim.has(positionKey(x,y,z))) blendWrist(J,W,i,fit,y);
          const center=fit.center;
          const {width,widthSlope}=replacement ? handFit(y,center[1]) : {width:1,widthSlope:0};
          if(width!==1){
            P.set(i,0,center[0]+(x-center[0])*width);
            P.set(i,2,center[2]+(z-center[2])*width);
            if(N){
              const nx=N.get(i,0)/width,nz=N.get(i,2)/width;
              const ny=N.get(i,1)-widthSlope*((x-center[0])*nx+(z-center[2])*nz);
              const length=Math.hypot(nx,ny,nz)||1;
              N.set(i,0,nx/length);N.set(i,1,ny/length);N.set(i,2,nz/length);
            }
          }
          if(replacement)continue;
        }
      }
      if(y>=hip-(kind==='ivy'?.035:.11)*len)continue;
      let legWeight=0,other=0;
      for(let k=0;k<4;k++){const name=names[J.get(i,k)]||'',w=W.get(i,k);if(!legNames.test(name))continue;legWeight+=w;const s=name.endsWith('.R')?signR:signL;if(s!==side)other+=w;}
      if(legWeight<.45)continue;region[i]=side;
      if(!edited.has(a.POSITION)){
        P.set(i,0,x+offset(y,side));moved++;
        if(N){const dx=(offset(y+.001,side)-offset(y-.001,side))/.002,nx=N.get(i,0),ny=N.get(i,1)-dx*nx,nz=N.get(i,2),m=Math.hypot(nx,ny,nz)||1;N.set(i,0,nx/m);N.set(i,1,ny/m);N.set(i,2,nz/m);}
        if(other>.0001&&y<hip-(kind==='ivy'?.15:.22)*len){
          const merged=new Map();for(let k=0;k<4;k++){let z=J.get(i,k),n=names[z]||'',w=W.get(i,k);if(legNames.test(n)&&((n.endsWith('.R')?signR:signL)!==side)){z=id.get(n.slice(0,-1)+(side===signR?'R':'L'))??z;}merged.set(z,(merged.get(z)||0)+w);}
          const top=[...merged].sort((a,b)=>b[1]-a[1]),total=top.reduce((s,x)=>s+x[1],0)||1;for(let k=0;k<4;k++){J.set(i,k,top[k]?.[0]||0);W.set(i,k,(top[k]?.[1]||0)/total);}reweighted++;
        }
      }
    }
    if(!edited.has(a.POSITION)){
      edited.add(a.POSITION);const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<P.a.count;i++)for(let k=0;k<3;k++){const v=P.get(i,k);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}P.a.min=min;P.a.max=max;
    }
    if(kind==='ivy'&&p.indices!==undefined&&!indexEdited.has(p.indices)){
      const I=access(p.indices);let out=0;
      for(let i=0;i<I.a.count;i+=3){const f=[I.get(i),I.get(i+1),I.get(i+2)];const signs=f.map(k=>region[k]);
        if(signs.includes(-1)&&signs.includes(1)&&f.every(k=>P.get(k,1)<hip-.16*len)){bridges++;continue;}
        for(const k of f)I.set(out++,0,k);
      }
      I.a.count=out;delete I.a.min;delete I.a.max;indexEdited.add(p.indices);
    }
  }
  console.info('Partner limb repair',{kind,moved,reweighted,bridges,hip,knee,foot,amount});
  return encodeRigGLB(j,bin).buffer;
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
async function savedPartner(mode,data,key='ivy'){
  const db=await partnerDB();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('rigs',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('rigs');
    const q=mode==='get'?store.get(key):mode==='delete'?store.delete(key):store.put(data,key);
    tx.oncomplete=()=>resolve(q.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
const ivyAsset = 'assets/ivy.glb';
const harleyV2Asset = 'assets/harley-v2.glb';

async function loadRigAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Character asset unavailable: ' + response.status);
  return response.arrayBuffer();
}

async function rigDigest(data) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

async function currentHarleySculpt(buffer, rig) {
  const {json, bin} = readRigGLB(buffer);
  if (json.extras?.sculptRevision === 37) return buffer;
  const primitive = json.meshes?.[0]?.primitives?.[0];
  const pos = json.accessors?.[primitive?.attributes?.POSITION];
  if (pos?.count === 19834 && pos.componentType === 5126 && pos.type === 'VEC3') {
    const view = json.bufferViews[pos.bufferView];
    const start = (view.byteOffset || 0) + (pos.byteOffset || 0);
    if (!view.byteStride || view.byteStride === 12) {
      const digest = await rigDigest(bin.subarray(start, start + 12 * pos.count));
      if (digest === '5764cf1a9b9432d40082810c0ee6b766bf42971cb91d0bb718f8ef1de28bc6ad' ||
          digest === '5b3247732158db7675e007cfa9becd8d32afc8b88323905c166356fe809002c4') {
        return loadRigAsset(harleyV2Asset);
      }
    }
  }
  return paintHarleyV2(fitHarleyV2(buffer,rig));
}

const earlierIvyAssets = new Set([
  'e5e009dcd3f050f6b3ba55d680b286608d31be7aaf15a2fe642cdcbce369878c',
  'bc1fcf65e79989cbbbb3666767d677cf7a2c862c3c310c269b7bb0db3bab010c',
  'ec42f72d79794f24161379a956d6a240b0e7a78d7fec96fda812002d4d6d2a62',
  'c0522aad98820a91298b6b20741b7a2bb162db7e38fe16e5537b9801babec0f5',
  '0da748f611dd46d3f01aadc7fd59b1de9f3d7bb4ec1bbc610cb0285486d1b05a',
  '8f6c70331178143f2b99fc5a7c0ad13ac5e1dca78aa35607ecd7f9a23560b76a',
  '943204b8f0087b161838553505ae6bd158d37eade9dec7115dd24c9f9a892bb3',
  'db04722af25c3bb473e299e2d1c4602eb9798baf6e11b88d4aeb61369e574737',
  'fb152e374b18f13b3d8f618496d1a34fa2e667692f5e769a2658c1edb0c8d40b',
  '5b801c80ae4bc4dc2c24a39e1c3d7ff6b4b697fc127a685d3de1eba041683053',
  '8fead0871b74209348f75803469311dd3023d4e66bb24f11059f1eaf9533ffc2',
  '3d030b2c68fc657101b5e88624fd791aed0e2425cf59153252654029c86baa72',
  'd1f80ff2941454441e114759cf0f609db699b8357fc0c210ee556ee98e587d30',
  '0a5823329bf4143edd8c20a24265230c20339909ece8e905fd7ffe093348f4d1',
  '5b0e91db1a16c69c687edfe08e884490eb95ed42354ace7b8379879ef3c96d0a',
  'f6dc8093afd8ab4204df16fb6a3c8fc643c98b5876d60c3faa87087f199db504',
]);

const previousHarleyDefaults = new Set([
  'd6a004b7d532875e187ce808b23d3684871fe2a084f6ecb86bcb4884e146fe2a',
  '938781a9f70d19ac27dc788a4d909afe7591dfafb7448581f968d3189ae75fe7',
  '29d1631a427ff492cc665bf41f239d8b3872b2cdd31b0da10e380ed1064f3788',
  'efebc5b5773cbb1be386681d8198f178c30d9ab1a8ef6034f58103c001cbc495',
  'de0cd59e359b425b555c0a5d34dc70a248d64952befcb29c5f3946ff5d3f92bf',
  '28c49ec7ed89299767ea5c17748bf6b429898796d430238d5dade6d53d699b95',
  '3b6b702b12f9fd7097c9b98675f14db61149564f90ac55bc28ad49b7a6c079fd',
  'aca532cbe2e3d2af22ccc6d794652c94db399eb0514b23216528b8888a306942',
  '6f0c58bf49f4957e91cb786ae31d31a9020a8512ba4a4a6e5a135311d006f557',
  'acf94cbd4523443a57c67b778720405b4f47f17aeb36b483b8a8272cbeb1b1a3',
  'c2ab3a8e3eebdd560b9203c8001b1ddadecc2688cb06db39020866f7845e2f0b',
  'c929da1fa7b5bfe99d618ccd99cbc497e03f6de22e962105ea24d854fbaeacec',
  '7f25a54bd8e6e5884f83ec2f612e0e7e0279d867c7bc508197cd28a1bce487df',
  '20897bb46155a9faabd734fc49fca4a3c95b39fcd9c33a08e5761ab4616f2bbc',
  'ca0777764f61ed7d9354d00ad01d597ad62289fff7d29070b3d307d464b21762',
  '140640501a79eaf0b542db34ea9426c2676fe5823e148d0702285893d551cd5b',
  'f4f2081b78f5b6e256b7844e52b4334850301767bfdce62c0c041636018ddce8',
  '70eee1e713d1456b900278638ab6ab4ea06c3cd81267ede453240be73f7f5616',
  '4adb2639a974d5a0efbeb4621032ee232b592f25c20fdbc53e2368843eb7da10',
  'be30b68adebcef42725e974beabe31fa01fb1938d3444d70ad85d9defa21cc3e',
  'e4ccd267539245066c3d0293d5dd0fe478428302ef8022e9537b7c8bd5bf7eec',
  '9d88b1fc5f6ff3d8e4f20b99a6a37eb0bc4c20c42fcef4c4329f75cbee34c9ec',
  '6b88d75d81281448ab8894c71e3f8eb9a5aa2a90d0f69547287dac78aa21a4ad',
  '5fa4347a38a50a351cbfabf56b50d7e8aace9dfce28275bb6efa446a47c5baad',
  '23936cbee2b47a5eb22dcf114c653579b6c1791914640038c3ccf641cc3566c9',
  '6277c3852c2e88c58560f5d215d50586a0e60fb4289bbd6c4367c039d90eebdc',
  'e6e7b14685b319e411ad81e751cb47fe481951e6e45d2f458e62d38840a21cdf',
  '7204904c1ec0b63c4d8c133cfbd7c2bc78a7bff0f1907da1528c036492e19b05',
  '3aa21a88acf8519c8bd82f23466c8038647587c33016c105af65e29fc3692690',
  '71e3515a46c73ee1fc8b119059be357b729aa789fdff9fe5ad74ee5b5b14d15c',
  '4eba04181bd7eba0896525b3307dbb5e8d36ff13c1b3da839c0277187f92011c',
  '165dd81f2bc3c29eaff2b8d0a8451c08056a421b63b0cef4316a3bf1d35f71e6',
  '99fa16a8d2781ef46413de96b3b9db2866aa993036930f3e65ad198ffa83062e',
  '2d395a5e755eddb1ab2aca719e6c6e6d2f3f862c2744d318f7bea5ee2300333f',
  'cd56ced9bd2a9bcc28057be9b236054c87e73a274daaa459fcd0a22cf48dc814',
  'f4ee467b7b54111de029bed6d38a01fc6221b04e75fcdd8e2b060a40305f1e45',
  'b8111ae893cc9981bfdc42dc8b5e276cd3fae55afb6a54ece5d883225b1262b5',
  '10ca35fb2e51e9b34196259463ea015ad28f6baded78a36fc2fb74eca635601c',
  'a221b9f379beda188edd8706b1438b816bb63e2cbdbe70bcb20e4bb213666c01',
  '09cbfe98b6a0b87408d127982b771fc4de8e30319ac51fefbff68a1cf96c306f',
  'dac49f90c3fc71be62ceb345280f362d767e00507ed5c3a9cdfb39e0531a22b7',
  '6bf6fb34e1caf1e65b33c1850711c24bd5768347075e8cb2b544eb682cc09d8c',
  '56c3c0858d9ba4611349da84fc959f71ab77915d862632717349b6dc7051203d',
  'f567660ed212c0ffa7d227eb3d77630a47a992860096f952c5a5b8f18e745a3a',
  '7e8bca26d120e2b59656bc8e9d2fbd74205fada995a24e2798ce9694069d8cc0',
  '149a6993db00d7c17e3e4ca464ebd1e162149294937451f32543af634176abe5',
  '1dd2faf2e9fb2d47146ebe6fca983c515e246f057f568568fa14dbb6ac4dd444',
  '8c9632d810ba981e3e5ef7f608096c51cabb965bb2d96be3b4b797bc92a8d814',
  '5e49d921b9dc577573fdec0da0e572c504e7622a4b14b37465852e023ca3b729',
  '651fb6b16cc30d2918fcaf1321ddf52d0b399520401dd5e359bf6a2a22819e19',
  '7b8842165cd79e0a4e6a9addad81f651f8ab504a601f47e52b7f202b9a196952',
  'e4dbee57bd92372a684814053c4ad21655424dc449d1f49e4f37414558dda112',
  '69b25f68dfbed987a0ef6ebaf1d13aaf57f4077dddc6d50bf2ae5b4468b07536',
  '45056cdc55a2fe7926fd67d55b16de4bc17276a4b82ee430a5a2dff5067abf45',
  '9b78431b8cf71782d67b8b3a85f499988ad5781991188ebafb028abce2a09cb4',
]);

async function loadIvyPartner(buffer,persist=true){
  if(!activeCharacters?.replacePartner||!harleyRigURL){statusLine.textContent='Wait for Harley to finish loading, then import Ivy';return;}
  const token=++partnerImportToken, owner=activeCharacters;
  let container=null,character=null,objectURL=null;
  try{
    statusLine.textContent='Fitting Ivy · loading shared animations…';
    const response=await fetch(harleyRigURL);if(!response.ok)throw Error('Harley animation source unavailable');
    if (earlierIvyAssets.has(await rigDigest(buffer))) buffer = await loadRigAsset(ivyAsset);
    const fitted=attachHarleyClips(refinePartnerRig(buffer,'ivy'),await response.arrayBuffer());
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    objectURL=URL.createObjectURL(new Blob([fitted],{type:'model/gltf-binary'}));
    container=await B.SceneLoader.LoadAssetContainerAsync('',objectURL,s,null,'.glb');
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    if(!container.skeletons.length||container.animationGroups.length<3)throw Error('Fitted rig or animation clips failed to load');
    const stature=readRigGLB(buffer).json.extras?.petiteStature===.945 ? .945 : 1;
    character=instantiateActor(container,actors[1],'npc-',false,true,true,stature);
    if(!character.joint('Hand.R')||!character.joint('Head')||!character.joint('HairTip.L'))throw Error('Fitted joints did not bind');
    owner.replacePartner(character,container);
    character=null;container=null;
    statusLine.textContent='Jade (player) + Ivy ready · shared mechanics';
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
      const response=await fetch(ivyAsset);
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
    for (let i = 0; i < 2; i++) {
      instances.push(instantiateActor(container, actors[i], i ? 'npc-' : 'player-', custom));
    }
    activeCharacters?.dispose();
    for (const v of visuals) {
      for (const part of v.parts) part.dispose();
      for (const limb of v.limbs) limb.dispose();
    }
    visuals = instances.map(character => ({parts: [], limbs: [], character}));
    const owned = container;
    let partnerContainer=null,playerContainer=null,thirdContainer=null,thirdCharacter=null,barbaraContainer=null,barbaraCharacter=null;
    activeCharacters = {
      replaceThird(character,asset){
        const old=thirdCharacter,oldAsset=thirdContainer;
        if(actors.length===2){actors.push(thirdRoot);fighters.push(makeFighter(thirdRoot,2));}
        else {clearWet(fighters[2]);}
        thirdCharacter=character;thirdContainer=asset;visuals[2]={parts:[],limbs:[],character};thirdRoot.setEnabled(true);character.pose('idle');
        old?.dispose();oldAsset?.dispose();
      },
      replaceBarbara(character,asset){
        const old=barbaraCharacter,oldAsset=barbaraContainer;
        if(actors.length===3){actors.push(barbaraRoot);fighters.push(makeFighter(barbaraRoot,3));}else if(actors.length!==4)throw Error('Barbara requires the existing cast');
        if(old)clearWet(fighters[3]);
        barbaraCharacter=character;barbaraContainer=asset;visuals[3]={parts:[],limbs:[],character};barbaraRoot.setEnabled(true);character.pose('idle');old?.dispose();oldAsset?.dispose();
      },
      removeBarbara(){
        if(actors[3]===barbaraRoot){const f=fighters[3];if(f.pick){f.pick.g.reserved=null;f.pick=null;}dropGun(f);clearWet(f);fighters.pop();actors.pop();visuals.pop();}
        if(npc===barbaraRoot)npc=actors[1];barbaraRoot.setEnabled(false);barbaraCharacter?.dispose();barbaraContainer?.dispose();barbaraCharacter=null;barbaraContainer=null;
      },
      removeThird(){
        this.removeBarbara();
        if(actors.length>2){const f=fighters[2];if(f.pick){f.pick.g.reserved=null;f.pick=null;}dropGun(f);clearWet(f);fighters.pop();actors.pop();visuals.pop();}
        if(npc===thirdRoot)npc=actors[1];thirdRoot.setEnabled(false);thirdCharacter?.dispose();thirdContainer?.dispose();thirdCharacter=null;thirdContainer=null;
      },
      replacePlayer(character,asset){
        const old=instances[0],oldAsset=playerContainer;
        instances[0]=character;playerContainer=asset;visuals[0]={parts:[],limbs:[],character};character.pose('idle');
        old?.dispose();oldAsset?.dispose();
      },
      resetPlayer(){this.replacePlayer(instantiateActor(owned,actors[0],'player-',custom),null);},
      replacePartner(character,asset){
        const old=instances[1],oldAsset=partnerContainer;
        instances[1]=character;partnerContainer=asset;
        visuals[1]={parts:[],limbs:[],character};character.pose('idle');
        old?.dispose();oldAsset?.dispose();
      },
      dispose(){this.removeThird();instances.forEach(i=>i.dispose());partnerContainer?.dispose();playerContainer?.dispose();owned.dispose();}
    };
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = custom ? 'Imported character' : 'Jade ready · drag to orbit';
    if(!custom){partnerRestoreStarted=false;partnerImportToken=0;void restoreIvy().then(restoreHarleyCandidate);}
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

/* Local sculpt-first Harley candidate. No remote upload or changes to the bundled Ivy. */
function fitHarleyV2(rawBuffer, rigBuffer) {
  const {json:raw,bin:rb}=readRigGLB(rawBuffer);
  const {json:rig}=readRigGLB(rigBuffer);
  const oldFit=raw.extras?.game2Rig==='harley-compatible'&&raw.skins?.length;
  if(oldFit&&raw.extras?.fitRevision===2)return rawBuffer;
  const primitive=raw.meshes?.[0]?.primitives?.[0];
  if(!primitive||raw.meshes.length!==1||raw.meshes[0].primitives.length!==1)throw Error('Select the original Harley V2 sculpt GLB');
  function accessor(id,width) {
    const a=raw.accessors[id],v=raw.bufferViews[a.bufferView],d=new DataView(rb.buffer,rb.byteOffset,rb.byteLength);
    const size={5121:1,5123:2,5125:4,5126:4}[a.componentType];
    if(!size||a.sparse)throw Error('Unsupported sculpt accessor');
    const stride=v.byteStride||size*width,off=(v.byteOffset||0)+(a.byteOffset||0);
    return {count:a.count,get(i,k=0){const p=off+i*stride+k*size;return a.componentType===5126?d.getFloat32(p,true):a.componentType===5125?d.getUint32(p,true):a.componentType===5123?d.getUint16(p,true):d.getUint8(p);}};
  }
  const sourcePos=accessor(primitive.attributes.POSITION,3), ind=accessor(primitive.indices,1);
  const pos={count:sourcePos.count,get(i,k){const v=sourcePos.get(i,k);return oldFit?(v-[.02,.11,0][k])/.94:v;}};
  const oldColor=oldFit&&primitive.attributes.COLOR_0!==undefined?accessor(primitive.attributes.COLOR_0,3):null;
  if(pos.count!==19834||ind.count!==120000)throw Error('This fitting preset is for the supplied Harley V2 (19,834 vertices)');
  const P=new Float32Array(pos.count*3),N=new Float32Array(P.length),C=new Float32Array(P.length),J=new Uint16Array(pos.count*4),W=new Float32Array(J.length),I=new Uint32Array(ind.count);
  const norm=(a)=>Math.hypot(...a),sub=(a,b)=>a.map((v,k)=>v-b[k]),add=(a,b)=>a.map((v,k)=>v+b[k]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cl=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=cl(x,0,1);return x*x*(3-2*x);};
  const S=.94, shift=[.02,.11,0], transform=p=>add(mul(p,S),shift);
  const bounds=[[-.541,-1.001,-.256],[.501,.960,.220]];
  for(let i=0;i<pos.count;i++) {
    const p=[pos.get(i,0),pos.get(i,1),pos.get(i,2)];
    if(p.some((x,k)=>!Number.isFinite(x)||x<bounds[0][k]-.01||x>bounds[1][k]+.01))throw Error('Sculpt differs from the inspected reference');
    P.set(transform(p),i*3);
  }
  for(let i=0;i<ind.count;i++){I[i]=ind.get(i);if(I[i]>=pos.count)throw Error('Invalid face index');}
  for(let i=0;i<I.length;i+=3){
    const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],v=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const t of [a,b,c])for(let k=0;k<3;k++)N[t+k]+=n[k];
  }
  for(let i=0;i<N.length;i+=3){const l=Math.hypot(N[i],N[i+1],N[i+2]);if(l>1e-9){N[i]/=l;N[i+1]/=l;N[i+2]/=l;}else N[i+1]=1;}
  const nodes=rig.nodes.map(n=>{const t={...n};delete t.mesh;delete t.skin;delete t.extras;return t;});
  const joints=rig.skins[0].joints.slice(),parents=new Map(),names=new Map(nodes.map((n,i)=>[n.name,i]));
  nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
  const old=new Map(),now=new Map();
  function orig(i){if(old.has(i))return old.get(i);const n=nodes[i],p=parents.get(i);if(n.matrix||n.rotation?.some((v,k)=>Math.abs(v-[0,0,0,1][k])>1e-5)||n.scale?.some(v=>Math.abs(v-1)>1e-5))throw Error('Unexpected rig rest transform');const q=add(n.translation||[0,0,0],p===undefined?[0,0,0]:orig(p));old.set(i,q);return q;}
  nodes.forEach((n,i)=>orig(i));
  const loc={Pelvis:[-.012,-.105,-.025],Spine:[-.012,.10,-.012],Neck:[-.012,.445,-.02],Head:[-.012,.535,-.025]};
  for(const side of ['R','L']){
    const d=side==='R'?-1:1;
    const points={Thigh:[.105,-.16,.005],Shin:[.145,-.55,.018],Foot:[.215,-.935,-.025],Toe:[.23,-.975,.105],UpperArm:[.145,.395,-.018],Forearm:[.228,.095,-.01],Hand:[.354,-.218,.005],Hair:[.27,.855,-.06],HairMid:[.418,.66,-.075],HairTip:[.36,.345,-.075],ChestSoft:[.087,.285,.105],HipSoft:[.135,-.09,-.075]};
    for(const [key,p] of Object.entries(points))loc[key+'.'+side]=[-.012+d*p[0],p[1],p[2]];
    const base=names.get('Hand.'+side), hand=orig(base);
    for(const [i,n] of nodes.entries())if(new RegExp('^(Index|Middle|Ring|Little|Thumb)[123]\\.'+side+'$').test(n.name)){
      const v=sub(orig(i),hand);loc[n.name]=add(loc['Hand.'+side],[d*(Math.abs(v[0])*.55+Math.abs(v[1])*.44),v[1]*.42,v[2]*.66]);
    }
  }
  function fitted(i){if(now.has(i))return now.get(i);const n=nodes[i],p=parents.get(i);let q=loc[n.name]?transform(loc[n.name]):p!==undefined?add(fitted(p),mul(sub(orig(i),orig(p)),.90)):orig(i);now.set(i,q);return q;}
  nodes.forEach((n,i)=>fitted(i));
  for(let i=0;i<nodes.length;i++){const p=parents.get(i);nodes[i].translation=sub(fitted(i),p===undefined?[0,0,0]:fitted(p));delete nodes[i].matrix;}
  const jointId=new Map(joints.map((n,i)=>[nodes[n].name,i]));
  function options(list,p){const a=[];for(const name of list){const k=jointId.get(name);if(k===undefined)continue;const i=joints[k],start=fitted(i),child=(nodes[i].children||[]).find(c=>joints.includes(c)&&!/Soft|Hair|Index|Middle|Ring|Little|Thumb/.test(nodes[c].name));let end=child===undefined?start:fitted(child);if(/Hair/.test(name)){const nxt=(nodes[i].children||[]).find(c=>/Hair/.test(nodes[c].name));if(nxt!==undefined)end=fitted(nxt);}
    if(/Hand|Index|Middle|Ring|Little|Thumb/.test(name)){const nxt=(nodes[i].children||[]).find(c=>/Index|Middle|Ring|Little|Thumb/.test(nodes[c].name));if(nxt!==undefined)end=fitted(nxt);}
    const v=sub(end,start),t=cl(dot(sub(p,start),v)/Math.max(1e-12,dot(v,v)),0,1),dist=norm(sub(p,add(start,mul(v,t))));a.push({k,w:1/Math.pow(dist+.022,4)});}return a;}
  function assign(i,weights){weights.sort((a,b)=>b.w-a.w);const top=weights.slice(0,4),sum=top.reduce((s,a)=>s+a.w,0);if(!sum)throw Error('No skin influence');for(let k=0;k<4;k++){J[i*4+k]=top[k]?.k||0;W[i*4+k]=(top[k]?.w||0)/sum;}}
  const skin=[.88,.72,.66],blonde=[.93,.75,.39],pink=[.89,.15,.36],blue=[.12,.48,.86],mix=(a,b,t)=>a.map((x,k)=>x*(1-t)+b[k]*t);
  const region=new Uint8Array(pos.count), handNames=['Index1','Index2','Index3','Middle1','Middle2','Middle3','Ring1','Ring2','Ring3','Little1','Little2','Little3','Thumb1','Thumb2','Thumb3'];
  const weighted=(arr,f)=>arr.map(v=>({k:v.k,w:v.w*f}));
  const distanceTo=(p,a,b)=>{const v=sub(b,a),t=cl(dot(sub(p,a),v)/Math.max(1e-12,dot(v,v)),0,1);return norm(sub(p,add(a,mul(v,t))));};
  for(let i=0;i<pos.count;i++){
    const x=pos.get(i,0),y=pos.get(i,1),z=pos.get(i,2),p=[P[i*3],P[i*3+1],P[i*3+2]],a=Math.abs(x+.012),side=x<-.012?'R':'L',sideNames=names=>names.map(n=>n+'.'+side);
    let weights,color=skin;
    const hair=y>.275&&a>(y>.50?.235:.25);
    if(hair){
      region[i]=side==='R'?1:2;weights=options([...sideNames(['Hair','HairMid','HairTip']),'Head'],p);
      // Keep pigtails independent of arm and torso bones; only root blends into head.
      weights=weights.map(v=>({k:v.k,w:v.w*(v.k===jointId.get('Head')?smooth((y-.70)/.15)*.65:1)}));
      color=mix(blonde,side==='R'?pink:blue,smooth((.75-y)/.39));
    }else if(y>.49){region[i]=3;weights=options(['Head'],p);if(z<-.07||y>.89)color=blonde;}
    else if(y>.41&&a<.14){region[i]=3;weights=options(['Neck','Head','Spine'],p);}
    else {
      const armDist=Math.min(distanceTo(p,transform(loc['UpperArm.'+side]),transform(loc['Forearm.'+side])),distanceTo(p,transform(loc['Forearm.'+side]),transform(loc['Hand.'+side])));
      const armMask=smooth((a-(.125+Math.max(0,.35-y)*.34))/.065)*smooth((.135-armDist)/.055);
      const handMask=y<-.15&&a>.285&&y>-.36;
      if(handMask){region[i]=side==='R'?4:5;weights=options(sideNames(['Hand',...handNames]),p);}
      else if(y>-.30&&y<.45&&armMask>.12){
        region[i]=side==='R'?4:5;const arm=options(sideNames(['UpperArm','Forearm','Hand']),p),body=options(['Spine','Pelvis','Neck'],p);
        weights=[...weighted(arm,armMask),...weighted(body,(1-armMask)*.45)];
      }else if(y<-.18){
        region[i]=side==='R'?6:7;
        weights=options(sideNames(['Thigh','Shin','Foot','Toe']),p);
        if(y>-.32)weights.push(...weighted(options(['Pelvis'],p),smooth((y+.32)/.14)*.6));
      }else{
        region[i]=8;weights=options(['Pelvis','Spine','Neck',...(y<-.06?sideNames(['Thigh']):[])],p);
        // Give existing auxiliary deformation joints localized, blended weights instead of zero influence.
        const upperMask=smooth((y-.18)/.08)*smooth((.39-y)/.06)*smooth((z-.035)/.07)*smooth((.18-a)/.05);
        const lowerMask=smooth((y+.20)/.065)*smooth((.025-y)/.065)*smooth((-.015-z)/.07)*smooth((.22-a)/.06);
        const aux=upperMask>.02?'ChestSoft':lowerMask>.02?'HipSoft':null;
        const amount=aux==='ChestSoft'?upperMask:lowerMask;
        if(aux){const k=jointId.get(aux+'.'+side);if(k!==undefined){const total=weights.reduce((s,v)=>s+v.w,0);weights=weighted(weights,1-amount*.48);weights.push({k,w:total*amount*.48});}}
      }
    }
    assign(i,weights);C.set(oldColor?[oldColor.get(i,0),oldColor.get(i,1),oldColor.get(i,2)]:color,i*3);
  }
  // Smooth adjacent weights at body joints without bleeding across the isolated hair or opposite limbs.
  const adjacency=Array.from({length:pos.count},()=>new Set());
  for(let i=0;i<I.length;i+=3){const a=I[i],b=I[i+1],c=I[i+2];adjacency[a].add(b).add(c);adjacency[b].add(a).add(c);adjacency[c].add(a).add(b);}
  const compatible=(a,b)=>a===b||(a===8&&b>=4)||(b===8&&a>=4)||(a===3&&b===8)||(a===8&&b===3);
  for(let pass=0;pass<2;pass++){
    const prevJ=J.slice(),prevW=W.slice();
    for(let i=0;i<pos.count;i++){
      if(region[i]===1||region[i]===2||region[i]===3)continue;
      const ns=[...adjacency[i]].filter(n=>compatible(region[i],region[n]));if(!ns.length)continue;
      const weights=new Map();const addWeight=(n,f)=>{for(let k=0;k<4;k++){const j=prevJ[n*4+k];weights.set(j,(weights.get(j)||0)+prevW[n*4+k]*f);}};
      addWeight(i,.76);for(const n of ns)addWeight(n,.24/ns.length);
      assign(i,[...weights].map(([k,w])=>({k,w})));
    }
  }
  const used=new Set();for(let i=0;i<J.length;i++)if(W[i]>.001)used.add(J[i]);
  for(const name of ['Head','Spine','Pelvis','UpperArm.L','UpperArm.R','Forearm.L','Forearm.R','Hand.L','Hand.R','Thigh.L','Thigh.R','Shin.L','Shin.R','Foot.L','Foot.R','Hair.L','Hair.R'])if(!used.has(jointId.get(name)))throw Error('No mesh influence for '+name);
  for(let i=0;i<W.length;i+=4){const total=W[i]+W[i+1]+W[i+2]+W[i+3];if(!Number.isFinite(total)||Math.abs(total-1)>.0001)throw Error('Invalid normalized skin weights');}

  const IBM=new Float32Array(joints.length*16);
  joints.forEach((j,i)=>{const p=fitted(j),o=i*16;IBM[o]=IBM[o+5]=IBM[o+10]=IBM[o+15]=1;for(let k=0;k<3;k++)IBM[o+12+k]=-p[k];});
  const meshNode=rig.nodes.findIndex(n=>n.skin===0&&n.mesh!==undefined);
  if(meshNode<0)throw Error('Rig has no mesh node');
  nodes[meshNode].mesh=0;nodes[meshNode].skin=0;
  const views=[],acc=[],parts=[];let end=0;
  function put(array,type,component,count,target,min,max){end=(end+3)&~3;const at=end,bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);end+=bytes.length;parts.push({at,bytes});const view=views.length;views.push({buffer:0,byteOffset:at,byteLength:bytes.length,...(target?{target}:{})});const id=acc.length;acc.push({bufferView:view,componentType:component,count,type,...(min?{min,max}:{})});return id;}
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<P.length;i++) {const k=i%3;min[k]=Math.min(min[k],P[i]);max[k]=Math.max(max[k],P[i]);}
  const attrs={POSITION:put(P,'VEC3',5126,pos.count,34962,min,max),NORMAL:put(N,'VEC3',5126,pos.count,34962),COLOR_0:put(C,'VEC3',5126,pos.count,34962),JOINTS_0:put(J,'VEC4',5123,pos.count,34962),WEIGHTS_0:put(W,'VEC4',5126,pos.count,34962)};
  const indices=put(I,'SCALAR',5125,I.length,34963),inverseBindMatrices=put(IBM,'MAT4',5126,joints.length);
  const bin=new Uint8Array(end);for(const part of parts)bin.set(part.bytes,part.at);
  const json={asset:{version:'2.0',generator:'Game2 sculpt-first local candidate'},extras:{game2Rig:'harley-compatible',fitRevision:2},scene:rig.scene||0,scenes:rig.scenes,nodes,skins:[{joints,inverseBindMatrices,...(rig.skins[0].skeleton!==undefined?{skeleton:rig.skins[0].skeleton}:{})}],meshes:[{primitives:[{attributes:attrs,indices,material:0}]}],materials:[{name:'Harley V2 provisional paint',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.72}}],buffers:[{byteLength:bin.length}],bufferViews:views,accessors:acc};
  return encodeRigGLB(json,bin).buffer;
}

// Paint only. The source mesh, skin weights, and bind transforms are left intact.
function paintHarleyV2(buffer){
  const {json:j,bin}=readRigGLB(buffer),p=j.meshes[0].primitives[0],attrs=p.attributes;
  if(j.extras?.paintRevision===1)return buffer;
  const pa=j.accessors[attrs.POSITION],pv=j.bufferViews[pa.bufferView],dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
  if(pa.componentType!==5126||pa.count!==19834)throw Error('Harley V2 paint requires the matching sculpt');
  const off=(pv.byteOffset||0)+(pa.byteOffset||0),stride=pv.byteStride||12;
  const C=new Float32Array(pa.count*3),UV=new Float32Array(pa.count*2);
  const clamp=x=>Math.max(0,Math.min(1,x)),sm=x=>{x=clamp(x);return x*x*(3-2*x);},mix=(a,b,t)=>a.map((x,k)=>x*(1-t)+b[k]*t);
  const srgb=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
  const skin=[.96,.79,.73],cream=[.96,.87,.73],gold=[.78,.62,.45],red=[.76,.16,.25],redLight=[.99,.43,.49],blue=[.12,.44,.71],blueLight=[.40,.77,.95];
  const X0=-.30,X1=.22,Y0=.45,Y1=.92;
  let faceCount=0,hairCount=0;
  for(let i=0;i<pa.count;i++){
    const x=(dv.getFloat32(off+i*stride,true)-.02)/.94,y=(dv.getFloat32(off+i*stride+4,true)-.11)/.94,z=dv.getFloat32(off+i*stride+8,true)/.94;
    const a=Math.abs(x+.045),side=x<-.045?-1:1;
    let col=skin.slice();
    // Hairline follows the sculpted center part and side locks, not the body rig mask.
    const hairline=.847-.10*Math.pow(clamp(a/.205),2);
    const sideLimit=y>.74?.145+.034*sm((.85-y)/.11):.184;
    const outer=y>.365&&Math.abs(x+.015)>.245;
    const lock=y>.465&&y<.85&&a>sideLimit&&a<.245&&z>.025;
    const cap=y>.52&&(z<-.055||y>hairline&&y>.75);
    const hair=outer||lock||cap;
    if(hair){
      hairCount++;
      const strand=.5+.5*Math.sin(78*x+11*y+17*z+1.3*Math.sin(y*23));
      col=mix(cream,gold,.12+.17*strand);
      if(outer){
        const dye=sm((.785-y)/.30)*sm((Math.abs(x+.015)-.215)/.045);
        const tone=side<0?mix(red,redLight,.20+.28*strand):mix(blue,blueLight,.22+.28*strand);
        col=mix(col,tone,dye);
        // The two pigtail ties are red accents near the attachment points.
        const tie=Math.exp(-(((Math.abs(x+.01)-.235)/.023)**2)-(((y-.849)/.032)**2));
        col=mix(col,[.78,.15,.22],tie*.88);
      }
    }else{
      const warmth=.025*sm((.45-y)/.9)+.025*Math.exp(-(((y-.50)/.12)**2));
      col=mix(skin,[.92,.66,.59],warmth);
    }
    // Detailed face map is projected only across the actual front of the head.
    const front=!hair&&y>.475&&y<.88&&a<.205&&z>.055;
    if(front){faceCount++;UV.set([(x-X0)/(X1-X0)*.86+.07,(Y1-y)/(Y1-Y0)*.86+.07],i*2);}
    else UV.set([.005,.005],i*2);
    C.set(col.map(srgb),i*3);
  }
  if(faceCount<200||hairCount<1000)throw Error('Harley paint masks do not match sculpt');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,1024,1024);
  const u=x=>1024*((x-X0)/(X1-X0)*.86+.07),v=y=>1024*((Y1-y)/(Y1-Y0)*.86+.07);
  ctx.setTransform(1,0,0,1,0,0);
  function ellipse(x,y,rx,ry,fill,angle=0){ctx.beginPath();ctx.ellipse(u(x),v(y),rx*1024*.86/(X1-X0),ry*1024*.86/(Y1-Y0),angle,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
  function glow(x,y,rx,ry,rgb,alpha){
    ctx.save();ctx.translate(u(x),v(y));ctx.scale(rx*1024*.86/(X1-X0),ry*1024*.86/(Y1-Y0));
    const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba('+rgb+','+alpha+')');g.addColorStop(.45,'rgba('+rgb+','+alpha*.7+')');g.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function path(points,color){ctx.beginPath();for(const p of points){if(p[0]==='M')ctx.moveTo(u(p[1]),v(p[2]));else if(p[0]==='C')ctx.bezierCurveTo(u(p[1]),v(p[2]),u(p[3]),v(p[4]),u(p[5]),v(p[6]));else if(p[0]==='L')ctx.lineTo(u(p[1]),v(p[2]));}ctx.closePath();ctx.fillStyle=color;ctx.fill();}
  // Multiplier texture: rosy cheeks, soft coral nose and warm eye makeup.
  for(const x of [-.153,.066]){glow(x,.600,.075,.053,'231,107,108',.58);glow(x,.699,.064,.035,'147,77,78',.24);}
  glow(-.043,.602,.035,.034,'233,104,112',.63);
  glow(-.043,.624,.025,.033,'247,155,146',.24);
  for(const [x,d] of [[-.140,-1],[.064,1]]){
    const yy=.670,outer=x+d*.057,inner=x-d*.052;
    // Eye whites and dark eyeliner follow the mesh's almond-shaped eye sockets.
    ellipse(x,yy,.055,.038,'#f9f7f6',d*.06);
    const eyePath=[['M',inner,yy-.007],['C',x-d*.031,yy+.037,x+d*.027,yy+.046,outer,yy+.010],['C',x+d*.041,yy-.036,x-d*.030,yy-.036,inner,yy-.007]];
    path(eyePath,'#fffdfa');
    ctx.save();ctx.beginPath();ctx.ellipse(u(x),v(yy),.033*1024*.86/(X1-X0),.033*1024*.86/(Y1-Y0),0,0,Math.PI*2);ctx.clip();
    const g=ctx.createRadialGradient(u(x),v(yy),3,u(x),v(yy),60);g.addColorStop(0,'#0b1e38');g.addColorStop(.35,'#124f84');g.addColorStop(.64,'#269fe1');g.addColorStop(.83,'#70c4ee');g.addColorStop(1,'#133a65');ctx.fillStyle=g;ctx.fillRect(u(x)-75,v(yy)-75,150,150);
    for(let k=0;k<48;k++){const t=k*Math.PI/24;ctx.beginPath();ctx.moveTo(u(x)+Math.cos(t)*25,v(yy)+Math.sin(t)*25);ctx.lineTo(u(x)+Math.cos(t)*53,v(yy)+Math.sin(t)*53);ctx.strokeStyle=k%3?'#206eae66':'#b0eaff99';ctx.lineWidth=1.8;ctx.stroke();}
    ctx.restore();ellipse(x,yy,.0155,.0178,'#08121f');ellipse(x-.010,yy+.012,.008,.008,'#ffffff');ellipse(x+.010,yy-.010,.0037,.0037,'#effbff');
    path([['M',inner,yy-.001],['C',x-d*.024,yy+.040,x+d*.026,yy+.048,outer,yy+.015],['L',outer+d*.010,yy+.030],['C',x+d*.025,yy+.027,x-d*.025,yy+.034,inner,yy-.001]],'#322025');
    // Short tapered lashes, thicker toward the outer corner.
    for(let k=0;k<5;k++){const xx=x+d*(.016+k*.008),yt=yy+.034-.002*k;path([['M',xx-d*.003,yt-.005],['C',xx+d*.005,yt+.008,xx+d*.009,yt+.013,xx+d*.011,yt+.017],['C',xx+d*.009,yt+.004,xx+d*.006,yt-.002,xx,yt-.005]],'#372126');}
    // Thick, gently arched warm-brown eyebrows.
    path([['M',x-d*.048,.742],['C',x-d*.017,.753,x+d*.022,.757,x+d*.056,.738],['C',x+d*.023,.747,x-d*.013,.742,x-d*.044,.728],['L',x-d*.048,.742]],'#68453a');
  }
  // Closed smiling lips matched to the sculpt's lip crease.
  path([['M',-.109,.550],['C',-.088,.562,-.070,.564,-.047,.555],['C',-.024,.565,-.003,.560,.024,.550],['C',-.006,.538,-.023,.527,-.047,.529],['C',-.072,.529,-.094,.540,-.109,.550]],'#dd746d');
  path([['M',-.109,.550],['C',-.079,.544,-.010,.541,.024,.550],['C',-.009,.534,-.078,.535,-.109,.550]],'#a8434b');
  glow(-.044,.536,.036,.007,'255,222,209',.69);
  const png=Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),x=>x.charCodeAt(0));
  // Append paint data, never rewrite existing mesh/skin/animation buffer views.
  const chunks=[{at:0,bytes:bin}];let end=bin.length;
  function view(bytes,target){end=(end+3)&~3;const at=end;end+=bytes.byteLength;chunks.push({at,bytes});const i=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:at,byteLength:bytes.byteLength,...(target?{target}:{})});return i;}
  function accessor(data,type){const v=view(new Uint8Array(data.buffer),34962),i=j.accessors.length;j.accessors.push({bufferView:v,componentType:5126,count:pa.count,type});return i;}
  attrs.COLOR_0=accessor(C,'VEC3');attrs.TEXCOORD_0=accessor(UV,'VEC2');
  j.images??=[];j.textures??=[];j.samplers??=[];
  const image=j.images.length;j.images.push({name:'Harley V2 facial paint',mimeType:'image/png',bufferView:view(png)});
  const sampler=j.samplers.length;j.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});
  const tex=j.textures.length;j.textures.push({source:image,sampler});
  j.materials[p.material]={name:'Harley V2 reference paint',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],baseColorTexture:{index:tex},metallicFactor:0,roughnessFactor:.61}};
  j.extras={...j.extras,paintRevision:1};const out=new Uint8Array(end);for(const x of chunks)out.set(x.bytes,x.at);j.buffers[0].byteLength=out.length;
  console.info('Harley V2 paint',{faceCount,hairCount,texture:1024});return encodeRigGLB(j,out).buffer;
}

let harleyCandidateToken=0;
async function loadHarleyCandidate(buffer,persist=true){
  if(!activeCharacters?.replaceThird||!harleyRigURL)throw Error('Wait for the game to finish loading');
  const token=++harleyCandidateToken,owner=activeCharacters;
  let candidate=null,asset=null,url=null;
  try{
    statusLine.textContent='Fitting Harley V2 locally…';
    const response=await fetch(harleyRigURL);if(!response.ok)throw Error('Animation template unavailable');
    const rig=await response.arrayBuffer(),fitted=await currentHarleySculpt(buffer,rig),animated=attachHarleyClips(refinePartnerRig(fitted,'harley-v2'),rig);
    if(token!==harleyCandidateToken||owner!==activeCharacters)return;
    url=URL.createObjectURL(new Blob([animated],{type:'model/gltf-binary'}));
    asset=await B.SceneLoader.LoadAssetContainerAsync('',url,s,null,'.glb');
    if(token!==harleyCandidateToken||owner!==activeCharacters)return;
    if(!asset.skeletons.length||asset.animationGroups.length<3)throw Error('Candidate animation rig failed to load');
    const fit = readRigGLB(fitted).json.extras;
    const stature = fit?.petiteStature === .945 ? .945 : 1;
    candidate=instantiateActor(asset,thirdRoot,'third-',true,false,true,stature,fit?.naturalStance === true,fit?.relaxedArms || false,fit?.groundedWalk === true,fit?.expressiveGait === true,fit?.plantedWalk === true);
    if(!candidate.joint('Hand.R')||!candidate.joint('Head')||!candidate.joint('HairTip.L'))throw Error('Candidate joints missing');
    owner.replaceThird(candidate,asset);candidate=null;asset=null;
    statusLine.textContent='Jade (player) + Ivy + Harley ready';
    void restoreBarbara(fitted,owner);
    if(persist||fitted!==buffer)try{await savedPartner('put',fitted,'harley-v2');}catch(e){statusLine.textContent+=' · not saved on device';}
  }finally{candidate?.dispose();asset?.dispose();if(url)URL.revokeObjectURL(url);}
}
document.getElementById('harley-v2-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{await loadHarleyCandidate(await file.arrayBuffer());}catch(e){console.error(e);statusLine.textContent='Harley V2 import failed · '+e.message;}
};
document.getElementById('harley-v2-reset').onclick=async()=>{
  ++harleyCandidateToken;try{await savedPartner('put',false,'harley-v2');}catch(e){console.warn(e);}
  activeCharacters?.removeThird?.();statusLine.textContent='Jade (player) + Ivy ready · Harley removed';
};
async function restoreHarleyCandidate() {
  const token = harleyCandidateToken, owner = activeCharacters;
  let data;
  try { data = await savedPartner('get', null, 'harley-v2'); }
  catch (error) { console.warn('Harley V2 storage unavailable', error); }
  if (data === false || token !== harleyCandidateToken || owner !== activeCharacters) return;
  try {
    if (data && previousHarleyDefaults.has(await rigDigest(data))) data = null;
    const buffer = data || await loadRigAsset(harleyV2Asset);
    if (token === harleyCandidateToken && owner === activeCharacters) await loadHarleyCandidate(buffer, false);
  } catch (error) { console.warn('Harley V2 restore failed', error); }
}

// Barbara: an independent NPC using Harley's unchanged body primitive and rig.
const barbaraRoot=new B.TransformNode('barbara',s);
barbaraRoot.position.set(0,0,-3.4);barbaraRoot.practicePartner=true;barbaraRoot.setEnabled(false);
let barbaraToken=0;
async function decodeBarbaraHead(encoded){
  const packed=Uint8Array.from(atob(encoded.trim()),c=>c.charCodeAt(0));
  const b=new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const dv=new DataView(b.buffer),count=dv.getUint16(0,true),faces=dv.getUint16(2,true);
  if(count!==668||faces!==1449||b.length!==6620)throw Error('Barbara mesh length');
  let crc=-1;for(const val of b){crc^=val;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}if(((crc^-1)>>>0)!==0x46d97ef6)throw Error('Barbara mesh checksum');
  const p=new Float32Array(count*3),idx=new Uint32Array(faces*3);
  for(let i=0;i<p.length;i++)p[i]=b[4+i]/127.5-1;
  let at=4+count*3,last=0;
  function read(){let v=0,shift=0,k;do{if(at>=b.length||shift>21)throw Error('Barbara mesh index');k=b[at++];v|=(k&127)<<shift;shift+=7;}while(k&128);return v;}
  for(let i=0;i<idx.length;i+=3){last+=read();idx[i]=last;idx[i+1]=last+read();idx[i+2]=last+read();if(Math.max(idx[i],idx[i+1],idx[i+2])>=count)throw Error('Barbara mesh index range');}
  if(at!==b.length)throw Error('Barbara mesh trailing data');return {p,idx};
}
function drawBarbaraFace(frame){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#efc1aa';ctx.fillRect(0,0,1024,1024);
  const X0=-.43,X1=.41,Y0=-.23,Y1=.66;
  const u=x=>1024*(.06+.88*(x-X0)/(X1-X0)),v=y=>1024*(.06+.88*(Y1-y)/(Y1-Y0));
  const rx=r=>1024*.88*r/(X1-X0),ry=r=>1024*.88*r/(Y1-Y0);
  function ellipse(x,y,a,b,color){ctx.beginPath();ctx.ellipse(u(x),v(y),rx(a),ry(b),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
  function shape(points,color){ctx.beginPath();for(const [op,...p] of points){if(op==='M')ctx.moveTo(u(p[0]),v(p[1]));else if(op==='L')ctx.lineTo(u(p[0]),v(p[1]));else ctx.bezierCurveTo(u(p[0]),v(p[1]),u(p[2]),v(p[3]),u(p[4]),v(p[5]));}ctx.closePath();ctx.fillStyle=color;ctx.fill();}
  function blush(x,y,a,b,color){ctx.save();ctx.translate(u(x),v(y));ctx.scale(rx(a),ry(b));const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();}
  for(const [x,d] of [[-.221,-1],[.163,1]]){
    const y=.332;
    blush(x,.182,.145,.091,'#d7808750');
    blush(x+d*.038,.205,.092,.044,'#ffe4d05c');
    blush(x,.135,.123,.073,'#dc85865c');
    blush(x+d*.025,.185,.104,.035,'#ffe1c240');
    blush(x,.412,.115,.05,'#b88d8030');
    blush(x,.255,.107,.029,'#b9827722');
    const inner=x-d*.101,outer=x+d*.108;
    const outline=[['M',inner,y-.012],['C',x-d*.095,y+.091,x+d*.079,y+.117,outer,y+.014],['C',x+d*.08,y-.085,x-d*.072,y-.088,inner,y-.012]];
    if (frame === 1) {
      shape([['M',inner,y-.017],['C',x-d*.049,y-.036,x+d*.052,y-.029,outer,y+.012],
        ['C',x+d*.047,y-.040,x-d*.059,y-.045,inner,y-.021]],'#523332');
      blush(x,y+.016,.100,.034,'#a7665b32');
    } else {
    shape(outline,'#65413c');
    const white=[['M',inner+d*.009,y-.011],['C',x-d*.080,y+.075,x+d*.068,y+.100,outer-d*.011,y+.009],['C',x+d*.065,y-.070,x-d*.067,y-.072,inner+d*.009,y-.011]];
    shape(white,'#f9eee5');
    ctx.save();ctx.clip();
    const eye=x+(frame===2?-.014:frame===3?.014:0);
    const irisY=y+.002;ellipse(eye,irisY,.071,.080,'#27483d');ellipse(eye,irisY,.061,.071,'#548567');ellipse(eye,irisY,.046,.055,'#9ab77b');
    for(let k=0;k<40;k++){const t=k*Math.PI/20;ctx.beginPath();ctx.moveTo(u(eye+.031*Math.cos(t)),v(irisY+.037*Math.sin(t)));ctx.lineTo(u(eye+.053*Math.cos(t)),v(irisY+.061*Math.sin(t)));ctx.strokeStyle=k%2?'#a5b47b80':'#304f4260';ctx.lineWidth=2;ctx.stroke();}
    ellipse(eye,irisY,.033,.042,'#17231d');ellipse(eye-.019,irisY+.024,.014,.016,'#fff');ellipse(eye+.019,irisY-.022,.007,.008,'#fff');ctx.restore();
    shape([['M',inner,y-.001],['C',x-d*.065,y+.087,x+d*.073,y+.109,outer,y+.018],['L',outer+d*.024,y+.045],['C',x+d*.074,y+.073,x-d*.071,y+.070,inner,y-.001]],'#3b2628');
    for(let k=0;k<4;k++){const xx=outer-d*k*.018,yy=y+.018+k*.013;ctx.beginPath();ctx.moveTo(u(xx),v(yy));ctx.quadraticCurveTo(u(xx+d*.014),v(yy+.012),u(xx+d*(.020-k*.002)),v(yy+.025));ctx.strokeStyle='#49302f';ctx.lineWidth=2-k*.22;ctx.lineCap='round';ctx.stroke();}
    }
    shape([['M',x-d*.100,.464],['C',x-d*.047,.505,x+d*.042,.502,x+d*.103,.465],['C',x+d*.037,.484,x-d*.044,.480,x-d*.097,.450]],'#83533e');
    for(let k=0;k<19;k++){const t=k/18,xx=x+d*(-.092+.183*t),yy=.463+.030*Math.sin(Math.PI*t);ctx.beginPath();ctx.moveTo(u(xx),v(yy-.006));ctx.quadraticCurveTo(u(xx+d*.004),v(yy+.007),u(xx+d*.010),v(yy+.012));ctx.lineWidth=1.25;ctx.strokeStyle=k%3?'#4e302c70':'#b5816460';ctx.stroke();}
  }
  blush(-.008,.15,.055,.039,'#e5a09b55');
  blush(-.014,.245,.026,.075,'#ffe3c65c');
  blush(-.049,.175,.022,.050,'#a56e6040');blush(.022,.175,.022,.050,'#a56e6040');
  for(const x of [-.038,.017])blush(x,.142,.011,.006,'#85534b58');
  blush(-.013,.165,.024,.014,'#ffdbc17a');
  blush(-.013,.091,.018,.019,'#b57c6938');
  shape([['M',-.125,.072],['C',-.083,.079,-.051,.097,-.012,.080],['C',.025,.097,.067,.081,.103,.073],['C',.066,.041,.029,.024,-.013,.025],['C',-.058,.025,-.094,.044,-.125,.072]],'#c87e79');
  shape([['M',-.125,.072],['C',-.061,.052,.035,.051,.103,.073],['C',.038,.043,-.066,.043,-.125,.072]],'#91544f');
  blush(-.049,.082,.036,.012,'#f2a9a160');blush(.026,.082,.036,.012,'#f2a9a160');
  blush(-.012,.034,.056,.008,'#f2b8abac');
  blush(-.012,-.043,.055,.026,'#ad736b24');
  blush(-.012,-.093,.054,.022,'#ffe1cb45');
  for(let i=0;i<44;i++){
    const side=i%2?1:-1,x=-.014+side*(.055+(i*37%97)/470),y=.163+(i*29%31)/600;
    if(Math.abs(x+.018)>.046)ellipse(x,y,.0016+(i%4)*.0004,.0018,'#98624a55');
  }
  return canvas;
}
function barbaraFaceTexture(){
  const atlas=document.createElement('canvas');
  atlas.width=atlas.height=2048;
  const ctx=atlas.getContext('2d');
  for(let frame=0;frame<4;frame++)ctx.drawImage(drawBarbaraFace(frame),(frame%2)*1024,Math.floor(frame/2)*1024);
  return Uint8Array.from(atob(atlas.toDataURL('image/png').split(',')[1]),x=>x.charCodeAt(0));
}
// Rebuild the damaged, nonmanifold preview as a continuous skin shell.
 // Recover front facial relief from the actual compressed Barbara asset, not a donor face.
function refineBarbaraFace(head){
 const raw=head.p,tri=head.idx,N=81,loX=-.43,hiX=.41,loY=-.17,hiY=.56;
 const originalDepth=Uint8Array.from(atob('Bw4aLSwsNDY3MyUmJCEeSFFXW15fW1tfXFlUTDshIyYqMzo+PTsxHSEnKy4sDhQoLSovNDY2MigoJiMfSVNYXF1bW1tdXVpVTj0jJSkuNzs/PjowISkuMTEwExkrLSsxNDU1LyopJyQhSVNXVllbXFtaV1dVTyIlKC0zOT1APzotKTA0NDUxFyMtLTAyMzQzLCsqKCUiH0lRVlpdXl1bWFJMPyQnKjA0Oj5BPzsrMjY3ODUyGSguLjEyMjMxLCwrKSYjIElSWF1eYF9dWlRNPiYoLTI2Oj9BPzsxODo6ODUyGyovLzExMTIwLSwsKSYkIUtUWl9hY2JgW1ZOQCcpLzM3Oj9BQDo4PDw8OTUxHSovMDExMDEvLS0sKSckIk5Yl52goaCdm1lRQScqLzM4O0BBQDo9Pj47ODUqLCowMTIyMTAvLi0sKickIpKZn6OkpaSjoJuTRScsLzM3PEBBQD0/Pz47NCcaMzEwMTI0MzEwLy0sKSaJkpidoaSmp6alop6Zk4orLzQ3PEBCQEBBQD02KiQZNTc0MjI1NTMxMC0sgouRlpqeoqWmp6elo5+alpGLgzM2PEBCQEFCQDkwKSMaNzk5NzQ1NzUyMXuGjJGUl5ufo6aoqamnpaCcmJWRjYZ8O0BBQEJBPTUsKCIbODk7Ozg2Nzc0gIiOkpSXmZ2ip6utrq2rqKOempeVko6IgD9BQEJAOzErJyIdNjo9PTw4ODiBio+TlpeZm5+mq6+xsrGvrKagnJmXlZOPioJAQEI/OS4qJyMfMzg8PT07OIKLkJSXmZqanKCmq7C0tbSxrKehnJqZmZeUkYuDQEE9Ny0qJyMVLzU7PT49gYqQlZibnJ2cnKCusra4ubi3s66gnJubnJqYlZCKgkA8NC0qJyMUJzQ3PD19iI+VmZyen5+go6itsrW3t7e1s66pop+enp2bmZWPiX06MS0qJyAAIzI1OXOFjpSZnJ+hoqKjpKitsbS1tra0sq2opKKioaGfnJmUj4Z1MCwpJxsAIi8zNoCMk5icn6GjpKSlpqitsbS2t7W0sq2opqWkpKOhn5yZk4t/LywpJhcAISoyNIWQl5ufoqSlpqenqKquub/BwcG/uq+pqKempqSjoZ6blpCGLysoJRcBHyYxeYmTmZ2goqSmpqeoqaqvu8HExMPBu7Gqqainp6alo6GdmZKKeyonJBcBHCUwgI2UmZ6ho6Wmpqeoqauutr7CxMK+t62rqaiop6alo6GempWNgComIRYBHCQ5g46UmZ2goqOkpaanqKqtsri8vr24sqyqqKinpqWko6CdmpWPhCglIRYBHDtDhY6UmZueoKGio6Slpqirr7S4ubi0r6uopqWkpKOioJ+cmZSOhEM8IBUBNTxGhIySlpmbnqChoaGio6WnrbK1trWxraimo6OioqGgnpyalpKNg0c8MxMBMzhpgomPk5ibnZ6goKCfnqCkqq+ys7OvqqWhnp+goKCfnZyYk5CKgmw5My0BLzRtf4aMk5aanqGjo6Ohn52hqa+xsrGuqaCdn6Gjo6OhnpqWk4yGfmozLywoLEtre4KLkJacoKOkpaSjoZ6hqK6wsbCtqKGeoKOlpaSjoJyWkIuCemkwLCknK1Bpd4CIj5edoaOlpqWkop+iqK2wsbCuqKKfoaSlpqWkoZ2Xj4mAd2dOKiclK1NodX6Ij5adoaOlpqaloqCjqa6wsbCuqKOgoqSmpqWkoZ2Wj4h9dGVQKiglLVRndImOj5WboKKkpKSjoaKlq6+xsbGvqqWioaOlpaSioJuVjox9cmNSKyglL1VojZOVlZSanaGio6Khn6WorLCxsrGvrKeln6Gio6KhnpqVk5SRcmNTLSkmR1ZpdpaanJuam56foJ+fpaWqrrCys7KwraqlpZ+foJ+em5mam5mVc2NULysnSldpd4SeoaKioJ6enqKmpaisr7KztLOyr6yopaWhnp2cn6GhoZ+Ac2NUNS0pS1hqeIWgpaanoaSkpKSmqKuusbO0tLSzsa6qp6WkpKSjpaenpKGBdGJVPTApT1lreoWTlqadn6Kjpaapq66xs7S1tbW0s7GtqqimpKKhn5yplJCAdGFXSy4UipGYnIWOmp2goqSlp6mssLO1tLW2tra1tLSyr6uopqSioJ6ak4l/c2JjY11FlJugpamtsLKipKapq66xtLa2tbW2tra1tba1s7CtqqeloqCZj4d9cXV0cWdalp2jqa6ytLe6vbysr7K0tbW0tbW2tra1tLO1tLKwraqnopqUjYR9goB8eHBmmJ+kqa+zt7u+wMPDwq6vsbKztLW1trW0s7Kxr62rqaWhnJeRioiLiYaCe3JlmKCnrLG0uLy/wcPFyMfGsLGztLS1tbW0s7Kwrqypp6KemZSOkJKQjoqDfHRllJylq7CzuL2/wsXHyMrKybGys7S0tLSzsrCvraqopaGcl5OWl5aTkIyGgHZql56kq7C0t7u/wsXHycrMzMvJsrOzs7Oysa+tq6mmo5+al5ubmpiVko6If3RpipGWn6Syuby/wsXHysvMzs3My7GysrKxr66sqaekoZyanZ6dm5mWkYh+dGNaepOZoqaosby/wsXGycvMzc/Pzcyws7SyrqyqqKainpygoJ+enJmUkIqCbFUigYqapamur7K9wcTGyMrMzc7P0M3Lya65uKqopqOgnqGioaCdmpiVkYl7bjQeeo6an6qusrO3vMPGyMnLzc7Oz8/Nysm8vammpKGeoaKjoZ+dm5iTjoh5Zy8AdoSWn6KusK23urzDx8fKy83Ozs7OzcrIvrykoZ+ho6OioJ6cm5eTjoN3VDk3WIKNnKGpsbOzuby/xcbHycvNzc7NzcvJx7+in6CioqGgn52cmZaRi4BtQz8ATWiKk6CkqrO2uLu/wsXHx8jLzM3My8vJx8XAoKOjoZ+enZuZl5WPhHhdRwAA'),c=>c.charCodeAt(0));
 if(originalDepth.length!==45*49)throw Error('Barbara original relief length');
 function originalAt(x,y){
  const u=(x+.43)/.84*44,v=(y+.22)/.91*48;if(u<0||u>=44||v<0||v>=48)return NaN;
  const X=Math.floor(u),Y=Math.floor(v),fx=u-X,fy=v-Y;
  const q=[originalDepth[Y*45+X],originalDepth[Y*45+X+1],originalDepth[(Y+1)*45+X],originalDepth[(Y+1)*45+X+1]];
  if(q.some(z=>z===0))return NaN;
  return ((q[0]*(1-fx)+q[1]*fx)*(1-fy)+(q[2]*(1-fx)+q[3]*fx)*fy-1)/300-.15;
 }
 const grid=new Float64Array(N*N);grid.fill(-1);
 const gx=x=>(x-loX)/(hiX-loX)*(N-1),gy=y=>(y-loY)/(hiY-loY)*(N-1);
 const clamp=t=>Math.max(0,Math.min(1,t)),sm=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3;
  const ax=gx(raw[a]),ay=gy(raw[a+1]),bx=gx(raw[b]),by=gy(raw[b+1]),cx=gx(raw[c]),cy=gy(raw[c+1]);
  const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(den)<1e-9)continue;
  for(let y=Math.max(0,Math.floor(Math.min(ay,by,cy)));y<=Math.min(N-1,Math.ceil(Math.max(ay,by,cy)));y++)
   for(let x=Math.max(0,Math.floor(Math.min(ax,bx,cx)));x<=Math.min(N-1,Math.ceil(Math.max(ax,bx,cx)));x++){
    const A=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den,B=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den,C=1-A-B;
    if(Math.min(A,B,C)<-.00001)continue;
    const z=A*raw[a+2]+B*raw[b+2]+C*raw[c+2];
    if(z>.22&&z<.59)grid[y*N+x]=Math.max(grid[y*N+x],z);
   }
 }
 // Robust smooth relief: suppress source outliers and retain local nose, lips, cheek and orbital depth.
 let relief=grid;
 for(let pass=0;pass<4;pass++){
  const old=relief,next=new Float64Array(old);
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
   const i=y*N+x;if(old[i]<0)continue;
   const q=[];for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)if(old[(y+j)*N+x+k]>0)q.push(old[(y+j)*N+x+k]);
   if(q.length<4)continue;q.sort((a,b)=>a-b);const median=q[Math.floor(q.length/2)];
   const avg=q.filter(z=>Math.abs(z-median)<.045).reduce((a,b,_,ar)=>a+b/ar.length,0);
   next[i]=Math.abs(old[i]-median)>.045?median:.46*old[i]+.54*avg;
  }relief=next;
 }
 function sample(x,y){
  const u=gx(x),v=gy(y);if(u<0||u>=N-1||v<0||v>=N-1)return NaN;
  const X=Math.floor(u),Y=Math.floor(v),fx=u-X,fy=v-Y;
  const q=[relief[Y*N+X],relief[Y*N+X+1],relief[(Y+1)*N+X],relief[(Y+1)*N+X+1]];
  if(q.some(z=>z<0))return NaN;
  return (q[0]*(1-fx)+q[1]*fx)*(1-fy)+(q[2]*(1-fx)+q[3]*fx)*fy;
 }
 // Each section has an anatomical width, front depth and rear depth. The
 // original projected face measurements guide these; the forehead is deliberately smooth.
 // The neck is fitted to the same existing donor transform, not a new body.
 const profile=[
  [-.46,.147,.155,-.112],[-.35,.145,.161,-.112],[-.25,.142,.174,-.126],
  [-.19,.143,.195,-.145],[-.135,.134,.298,-.160],[-.085,.189,.366,-.182],
  [-.02,.242,.400,-.209],[.08,.301,.420,-.233],[.18,.344,.432,-.251],
  [.29,.354,.425,-.266],[.40,.358,.435,-.271],[.50,.354,.444,-.266],
  [.60,.343,.442,-.249],[.69,.318,.409,-.220],[.77,.262,.347,-.177],
  [.84,.172,.250,-.116],[.90,.071,.137,-.035],[.915,.014,.072,.046]
 ];
 function section(y){
  let i=0;while(i<profile.length-2&&profile[i+1][0]<y)i++;
  const A=profile[i],B=profile[i+1],t=clamp((y-A[0])/(B[0]-A[0]));
  return [1,2,3].map(k=>{
   const P=profile[Math.max(0,i-1)],Q=profile[Math.min(profile.length-1,i+2)];
   const d=B[0]-A[0],m0=(B[k]-P[k])/(B[0]-P[0])*d,m1=(Q[k]-A[k])/(Q[0]-A[0])*d;
   return (2*t*t*t-3*t*t+1)*A[k]+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*B[k]+(t*t*t-t*t)*m1;
  });
 }
 const gauss=(x,y,cx,cy,wx,wy)=>Math.exp(-(((x-cx)/wx)**2+((y-cy)/wy)**2));
 const center=-.016;
 function point(y,theta,withFace=true){
  const [w,F,R]=section(y),sn=Math.sin(theta),cs=Math.cos(theta),x=center+w*sn,mid=(F+R)/2;
  // Slightly flatter front planes than a pure sphere, with rounded temples.
  let z=mid+(F-mid)*Math.sign(cs)*Math.pow(Math.abs(cs),cs>=0?.70:1.02);
  if(cs<0)z=mid+(mid-R)*cs;
  if(withFace&&cs>0){
   const front=sm(.15,.82,cs),local=sm(-.145,-.065,y)*(1-sm(.43,.53,y));
   const a=sample(x,y),mirror=sample(2*center-x,y);
   let measured=Number.isFinite(a)?a:Number.isFinite(mirror)?mirror:NaN;
   if(Number.isFinite(a)&&Number.isFinite(mirror))measured=.68*a+.32*mirror;
   const original=originalAt(x,y);if(Number.isFinite(original)&&original>.24&&original<.63)measured=Number.isFinite(measured)?.55*measured+.45*original:original;
   // No sharp forehead lumps; depth samples taper out well below the hairline.
   if(Number.isFinite(measured)){
    const change=Math.max(-.045,Math.min(.065,measured-z));
    z+=change*front*local*.70;
   }
   // Restore the facial landmarks from the original atlas coordinates.
   const nose=.017*gauss(x,y,-.014,.239,.044,.101)+.023*gauss(x,y,-.014,.163,.042,.034)
    +.009*(gauss(x,y,-.051,.148,.025,.024)+gauss(x,y,.023,.148,.025,.024))
    -.006*(gauss(x,y,-.038,.140,.012,.009)+gauss(x,y,.017,.140,.012,.009));
   const lip=.015*(gauss(x,y,-.047,.081,.036,.019)+gauss(x,y,.021,.081,.036,.019))
    +.020*gauss(x,y,-.012,.036,.084,.020)-.004*gauss(x,y,-.012,.059,.088,.007)
    +.004*(gauss(x,y,-.122,.072,.018,.018)+gauss(x,y,.103,.073,.018,.018));
   let orbit=0,cheek=0;
   for(const e of [-.221,.163]){
    const dx=(x-e)/.103,dy=(y-.332)/.077,r=dx*dx+dy*dy;
    orbit+=.031*Math.pow(Math.max(0,1-r),1.3);
    orbit-=.008*Math.exp(-(((Math.sqrt(r)-1.08)/.22)**2));
    orbit+=.008*gauss(x,y,e,.405,.096,.022)+.005*gauss(x,y,e,.258,.096,.020);
    cheek+=.024*gauss(x,y,e,.180,.112,.079);
   }
   z+=(nose+lip+orbit+cheek)*front*sm(-.12,-.06,y)*(1-sm(.46,.53,y));
  }
  return [x,y,z];
 }
 const p=[],idx=[],faceIdx=[],otherIdx=[],hairIdx=[],hairFlags=[];
 const rows=108,segments=112;
 function put(q,hair=false){const i=p.length/3;p.push(...q);hairFlags.push(hair?1:0);return i;}
 function triPut(a,b,c,which){idx.push(a,b,c);which.push(a,b,c);}
 for(let i=0;i<=rows;i++){
  const y=-.46+(1.375*i/rows);
  for(let k=0;k<segments;k++)put(point(y,k/segments*2*Math.PI));
 }
 for(let i=0;i<rows;i++)for(let k=0;k<segments;k++){
  const a=i*segments+k,b=i*segments+(k+1)%segments,c=a+segments,d=b+segments;
  const theta=(k+.5)/segments*Math.PI*2,y=-.46+1.375*(i+.5)/rows;
  // The atlas covers only the forward skin; its neutral base matches the side skin.
  const which=Math.cos(theta)>.30&&y>-.18&&y<.66?faceIdx:otherIdx;
  triPut(a,b,c,which);triPut(b,d,c,which);
 }
 const bottom=put([center,-.46,.02]),top=put([center,.916,.059]);
 for(let k=0;k<segments;k++){
  const q=(k+1)%segments,base=rows*segments;
  triPut(bottom,q,k,otherIdx);triPut(top,base+k,base+q,otherIdx);
 }
 // Smooth scalp cap overlaps the skin; original crown-rooted hair locks are retained.
 // A soft, mildly asymmetric hairline keeps Barbara's auburn appearance.
 const hairRows=34,base=p.length/3;
 for(let i=0;i<=hairRows;i++){
  const t=i/hairRows;
  for(let k=0;k<segments;k++){
   const a=k/segments*Math.PI*2,front=Math.max(0,Math.cos(a));
   const line=.32+.248*front**1.7+.033*Math.sin(a*2)*front+.009*Math.cos(a*5)*front;
   const y=line+(.906-line)*t,q=point(y,a,false);
   const flow=a+.17*Math.sin(t*Math.PI)*Math.sin(a),ridge=.5+.5*Math.cos(flow*17),fiber=.5+.5*Math.cos(flow*39+.45*Math.sin(t*6));
   const w=(.017+.011*ridge+.003*fiber)*sm(0,.09,t)*(1-.72*sm(.72,1,t))+.005;
   put([q[0]+Math.sin(a)*w,y+.012*sm(.75,1,t),q[2]+Math.cos(a)*w],true);
  }
 }
 for(let i=0;i<hairRows;i++)for(let k=0;k<segments;k++){
  const a=base+i*segments+k,b=base+i*segments+(k+1)%segments,c=a+segments,d=b+segments;
  triPut(a,b,c,hairIdx);triPut(b,d,c,hairIdx);
 }
 const crown=put([center,.932,.059],true);
 for(let k=0;k<segments;k++)triPut(crown,base+hairRows*segments+k,base+hairRows*segments+(k+1)%segments,hairIdx);
 return {p:new Float32Array(p),idx:new Uint32Array(idx),faceIndices:faceIdx,otherIndices:otherIdx,hairIndices:hairIdx,hairFlags,skinVertexCount:base,skinIndexCount:faceIdx.length+otherIdx.length};
}
function buildBarbaraLocks(j, bin, acc, headID) {
  const skin=j.skins[0];
  const inverseAccessor=j.accessors[skin.inverseBindMatrices];
  const inverseView=j.bufferViews[inverseAccessor.bufferView];
  const start=(inverseView.byteOffset||0)+(inverseAccessor.byteOffset||0);
  const inverse=new Float32Array(bin.slice(start,start+inverseAccessor.count*64).buffer);
  const restHead=[-inverse[headID*16+12],-inverse[headID*16+13],-inverse[headID*16+14]];
  const jointId=name=>skin.joints.findIndex(index=>j.nodes[index].name===name);
  const p=[], normal=[], color=[], joints=[], weights=[], indices=[];
  const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
  for(const [side,sign] of [['R',-1],['L',1]]){
    const ids=['Hair','HairMid','HairTip'].map(part=>jointId(part+'.'+side));
    if(ids.some(i=>i<0))throw Error('Barbara hair joints missing');
    const anchors=[[sign*.096-.014,.93,-.110],[sign*.134-.014,.728,-.181],[sign*.148-.014,.525,-.182]];
    anchors.forEach((pos,i)=>{
      const parent=i?anchors[i-1]:restHead;
      j.nodes[skin.joints[ids[i]]].translation=pos.map((v,k)=>v-parent[k]);
      inverse.set(pos.map(v=>-v),ids[i]*16+12);
    });
    // Overlapping tapered locks make a single curtain viewed from the back.
    for(let lock=0;lock<10;lock++){
      const fraction=(lock+.25)/10;
      const angle=-.029+fraction*1.53;
      const outer=Math.sin(angle),back=Math.cos(angle);
      const length=.44+.075*back+.025*Math.sin(lock*1.65+sign*.41);
      const base=p.length/3;
      for(let row=0;row<=25;row++){
        const t=row/25;
        const spread=.125+.083*B.Scalar.SmoothStep(0,1,Math.min(1,t/.35))+.027*Math.sin(Math.PI*t)-.025*t*t;
        const curl=.010*Math.sin(2*Math.PI*t+lock*.58)*t;
        const x=-.014+sign*(outer*spread+curl);
        const y=.958-length*t-.028*outer;
        const z=-.006-back*(.147+.102*Math.sin(t*1.77))-.019*t+curl
          +.089*outer**4*Math.sin(Math.PI*t);
        const width=(.028+.006*back)*(.70+.30*B.Scalar.SmoothStep(0,1,Math.min(1,t/.23)))*Math.sqrt(Math.max(.003,1-t*t*t));
        for(let k=0;k<12;k++){
          const a=k*Math.PI/6;
          const nx=sign*(outer*Math.cos(a)+back*Math.sin(a));
          const nz=-back*Math.cos(a)+outer*Math.sin(a);
          const rib=1+.055*Math.cos(a*5+.45*Math.sin(t*5));p.push(x+width*nx*rib,y,z+width*nz*rib);
          normal.push(nx,0,nz);
          const streak=.94+.14*Math.cos(a*3+lock*.72)+.055*Math.cos(a*7+.4*Math.sin(t*5))+.055*Math.sin(9*t+lock);
          color.push(linear(.46*streak),linear(.205*streak),linear(.117*streak),1);
          const moving=B.Scalar.SmoothStep(0,1,Math.min(1,t/.32));
          const middle=B.Scalar.SmoothStep(0,1,Math.max(0,Math.min(1,(t-.33)/.33)));
          const tip=B.Scalar.SmoothStep(0,1,Math.max(0,Math.min(1,(t-.65)/.31)));
          joints.push(headID,...ids);
          weights.push(1-moving,moving*(1-middle),moving*middle*(1-tip),moving*middle*tip);
          if(row<25){
            const b=base+row*12+k,c=base+row*12+(k+1)%12;
            indices.push(b,c,b+12,c,c+12,b+12);
          }
        }
      }
    }
  }
  skin.inverseBindMatrices=acc(inverse,'MAT4',5126,skin.joints.length);
  const count=p.length/3;
  const material=j.materials.length;
  j.materials.push({name:'Barbara crown-rooted hair',doubleSided:true,
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.73}});
  return {material,attributes:{
    POSITION:acc(Float32Array.from(p),'VEC3',5126,count,true),
    NORMAL:acc(Float32Array.from(normal),'VEC3',5126,count),
    COLOR_0:acc(Float32Array.from(color),'VEC4',5126,count),
    JOINTS_0:acc(Uint16Array.from(joints),'VEC4',5123,count),
    WEIGHTS_0:acc(Float32Array.from(weights),'VEC4',5126,count)
  },indices:acc(Uint32Array.from(indices),'SCALAR',5125,indices.length)};
}
// Full-resolution original Barbara bust import. Retains source triangles and
// vertex coordinates; only crops below the neck, removes duplicate/zero-area
// faces, and applies the existing rig/skin colors. Never uses the procedural face.
function originalBarbaraSculpt(buffer){
 const {json:j,bin}=readRigGLB(buffer);
 const prim=j.meshes?.[0]?.primitives?.[0],A=j.accessors?.[prim?.attributes?.POSITION],I=j.accessors?.[prim?.indices];
 if(!A||!I||A.type!=='VEC3'||A.componentType!==5126||I.type!=='SCALAR'||![5123,5125].includes(I.componentType)||A.count<5000||A.count>120000)throw Error('Select the original high-resolution Barbara bust GLB');
 const read=(a,i,k,bytes)=>{const v=j.bufferViews[a.bufferView],stride=v.byteStride||bytes*(a.type==='VEC3'?3:1),at=(v.byteOffset||0)+(a.byteOffset||0)+i*stride+k*bytes,d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);if(at+bytes>bin.length)throw Error('Invalid GLB accessor');return a.componentType===5126?d.getFloat32(at,true):bytes===4?d.getUint32(at,true):d.getUint16(at,true);};
 const raw=new Float32Array(A.count*3),bounds=[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity];
 for(let i=0;i<A.count;i++)for(let k=0;k<3;k++){const q=read(A,i,k,4);if(!Number.isFinite(q))throw Error('Non-finite original vertex');raw[3*i+k]=q;bounds[k*2]=Math.min(bounds[k*2],q);bounds[k*2+1]=Math.max(bounds[k*2+1],q);}
 if(bounds[3]-bounds[2]<1.5||bounds[3]-bounds[2]>2.2||bounds[1]-bounds[0]<.72||bounds[5]-bounds[4]<.65||Math.abs(bounds[3]-.96)>.16)throw Error('Expected a normalized Barbara head-and-shoulders bust, not a full-body model');
 const p=[],idx=[],faceIndices=[],otherIndices=[],hairIndices=[],hairFlags=[],map=new Map(),seen=new Set();
 // Trace the original #11 sculpt's swept fringe rather than painting a generic cap.
 const fringe=[[-.48,.44],[-.40,.44],[-.29,.48],[-.17,.55],[-.06,.64],[.06,.71],[.16,.63],[.26,.52],[.38,.46],[.49,.43]];
 function hairline(x){let i=0;while(i<fringe.length-2&&x>fringe[i+1][0])i++;const a=fringe[i],b=fringe[i+1],t=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])));return a[1]+(b[1]-a[1])*t;}
 const hairAt=(x,y,z)=>y>hairline(x)||(y>.36&&z<.06)||(y>-.50&&z<-.135)||(y<.24&&Math.abs(x+.016)>.21&&z<.085)||(y<-.13&&Math.abs(x+.016)>.145&&z<.095);
 function add(k){if(map.has(k))return map.get(k);const i=p.length/3,x=raw[3*k],y=raw[3*k+1],z=raw[3*k+2];p.push(x,y,z);hairFlags.push(hairAt(x,y,z)?1:0);map.set(k,i);return i;}
 for(let t=0;t+2<I.count;t+=3){
  const ids=[0,1,2].map(k=>read(I,t+k,0,I.componentType===5125?4:2));
  if(ids.some(i=>i>=A.count)||new Set(ids).size!==3)continue;
  const [a,b,c]=ids.map(i=>i*3);
  const x=(raw[a]+raw[b]+raw[c])/3,y=(raw[a+1]+raw[b+1]+raw[c+1])/3,z=(raw[a+2]+raw[b+2]+raw[c+2])/3;
  // Neck seam cut; retain the actual hanging rear hair, not bust shoulders.
  if(!(y>-.32||(y>-.51&&hairAt(x,y,z))))continue;
  const key=ids.slice().sort((a,b)=>a-b).join(':');if(seen.has(key))continue;
  const ux=raw[b]-raw[a],uy=raw[b+1]-raw[a+1],uz=raw[b+2]-raw[a+2],vx=raw[c]-raw[a],vy=raw[c+1]-raw[a+1],vz=raw[c+2]-raw[a+2];
  if(Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)<1e-9)continue;
  seen.add(key);const tri=ids.map(add);idx.push(...tri);
  const hair=hairAt(x,y,z),face=!hair&&z>.19&&y>-.145&&y<.57&&Math.abs(x+.016)<.39;
  (hair?hairIndices:face?faceIndices:otherIndices).push(...tri);
 }
 if(p.length<9000||faceIndices.length<300)throw Error('Original head extraction incomplete');
 return {p:Float32Array.from(p),idx:Uint32Array.from(idx),faceIndices,otherIndices,hairIndices,hairFlags,original:true,sourceVertices:A.count,sourceTriangles:I.count/3};
}

function buildBarbaraRig(donor,head,original=false){
  const {json:j,bin}=readRigGLB(donor),prims=j.meshes[0].primitives,body=prims.find(p=>j.materials[p.material]?.name==='Fitted body skin');if(!body)throw Error('Harley body not found');
  const sculpt=original?originalBarbaraSculpt(head):refineBarbaraFace(head),{p:source,idx}=sculpt,n=source.length/3,p=new Float32Array(source.length),norm=new Float32Array(source.length),col=new Float32Array(n*4),uv=new Float32Array(n*2),joint=new Uint16Array(n*4),weight=new Float32Array(n*4);
  const headID=j.skins[0].joints.findIndex(i=>j.nodes[i].name==='Head'),neckID=j.skins[0].joints.findIndex(i=>j.nodes[i].name==='Neck');
  if(headID<0||neckID<0)throw Error('Barbara joints not found');
  for(let i=0;i<n;i++){
    const x=source[i*3],y=source[i*3+1],z=source[i*3+2],hair=sculpt.hairFlags[i]===1;
    // Fit the imported head at the donor's existing neck seam.
    const scale=.40, neck=Math.max(0,Math.min(1,(-y-.17)/.23)),neckExpand=hair?1:1+neck*.15;
    p[i*3]=x*scale*neckExpand-.014;p[i*3+1]=y*scale+.623;p[i*3+2]=z*scale*neckExpand+.003;
    // Project a continuous face texture rather than sampling eyes on sparse vertices.
    const front=!hair&&z>.18&&y>-.23&&y<.66&&x>-.43&&x<.41;
    uv.set([.06+.88*(x+.43)/.84,.06+.88*(.66-y)/.89],i*2);
    let rgb=hair?[.30,.087,.035]:[239/255,193/255,170/255];
    if(hair){const angle=Math.atan2(x+.016,z-.02),light=.97+.105*Math.sin(angle*17+y*6)+.035*Math.sin(angle*39+y*7);rgb=[.46,.205,.117].map(v=>v*light);}
    const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
    col.set([...rgb.map(linear),1],i*4);
    const w=hair?0:neck*.74;joint.set([headID,neckID,0,0],i*4);weight.set([1-w,w,0,0],i*4);
  }
  // Calculate smooth vertex normals from the imported triangle topology.
  for(let i=0;i<idx.length;i+=3){const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const k of [a,b,c]){norm[k]+=x;norm[k+1]+=y;norm[k+2]+=z;}}
  for(let i=0;i<norm.length;i+=3){const l=Math.hypot(norm[i],norm[i+1],norm[i+2])||1;norm[i]/=l;norm[i+1]/=l;norm[i+2]/=l;}
  const chunks=[{at:0,bytes:bin}];let end=bin.length;
  function acc(arr,type,componentType,count,bounds=false){end=(end+3)&~3;const bytes=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),v=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:end,byteLength:bytes.length});chunks.push({at:end,bytes});end+=bytes.length;const a={bufferView:v,componentType,count,type};if(bounds){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++) {const k=i%3;a.min[k]=Math.min(a.min[k],arr[i]);a.max[k]=Math.max(a.max[k],arr[i]);}}const k=j.accessors.length;j.accessors.push(a);return k;}
  const png=barbaraFaceTexture();end=(end+3)&~3;const imageView=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:end,byteLength:png.length});chunks.push({at:end,bytes:png});end+=png.length;
  j.images??=[];j.textures??=[];j.samplers??=[];
  const image=j.images.length;j.images.push({name:'Barbara facial detail',mimeType:'image/png',bufferView:imageView});
  const sampler=j.samplers.length;j.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});
  const texture=j.textures.length;j.textures.push({source:image,sampler});
  const material=j.materials.length;j.materials.push({name:'Barbara expression atlas',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],baseColorTexture:{index:texture},roughnessFactor:.76,metallicFactor:0}});
  const hairMaterial=j.materials.length;j.materials.push({name:'Barbara hair and neck',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],roughnessFactor:.82,metallicFactor:0}});
  const faceIndices=sculpt.faceIndices,otherIndices=sculpt.otherIndices.concat(sculpt.hairIndices);
  const attributes={POSITION:acc(p,'VEC3',5126,n,true),NORMAL:acc(norm,'VEC3',5126,n),COLOR_0:acc(col,'VEC4',5126,n),TEXCOORD_0:acc(uv,'VEC2',5126,n),JOINTS_0:acc(joint,'VEC4',5123,n),WEIGHTS_0:acc(weight,'VEC4',5126,n)};
  const {COLOR_0,...faceAttributes}=attributes;
  const locks=original?null:buildBarbaraLocks(j,bin,acc,headID);
  j.meshes[0].primitives=[body,{attributes:faceAttributes,indices:acc(Uint32Array.from(faceIndices),'SCALAR',5125,faceIndices.length),material},{attributes,indices:acc(Uint32Array.from(otherIndices),'SCALAR',5125,otherIndices.length),material:hairMaterial},...(locks?[locks]:[])];
  j.extras={...j.extras,barbaraPreview:10,barbaraOriginal:original,barbaraSourceVertices:sculpt.sourceVertices||0};const out=new Uint8Array(end);for(const c of chunks)out.set(c.bytes,c.at);j.buffers[0].byteLength=end;return encodeRigGLB(j,out).buffer;
}
let barbaraDonor=null;
async function restoreBarbara(donor,owner,originalOverride=null){
  barbaraDonor=donor;
  const token=++barbaraToken;let asset=null,character=null,url=null;
  try{
    const original=originalOverride||await savedPartner('get',null,'barbara-original').catch(()=>null);
    const rigResponse=await fetch(harleyRigURL);if(!rigResponse.ok)throw Error('Barbara rig unavailable');
    let head=original;
    if(!head){const headResponse=await fetch('assets/barbara-head-preview.b64');if(!headResponse.ok)throw Error('Barbara preview asset unavailable');head=await decodeBarbaraHead(await headResponse.text());}
    const rig=await rigResponse.arrayBuffer(),fitted=buildBarbaraRig(donor,head,!!original),animated=attachHarleyClips(fitted,rig);
    if(token!==barbaraToken||owner!==activeCharacters||actors.length<3)return;
    url=URL.createObjectURL(new Blob([animated],{type:'model/gltf-binary'}));
    asset=await B.SceneLoader.LoadAssetContainerAsync('',url,s,null,'.glb');
    if(token!==barbaraToken||owner!==activeCharacters||actors.length<3)return;
    const fit=readRigGLB(fitted).json.extras;
    character=instantiateActor(asset,barbaraRoot,'barbara-',true,true,true,1,fit.naturalStance===true,fit.relaxedArms||false,fit.groundedWalk===true,fit.expressiveGait===true);
    if(!character.joint('Head')||!character.joint('Hand.R'))throw Error('Barbara rig not bound');
    owner.replaceBarbara(character,asset);character=null;asset=null;
    statusLine.textContent=original?'Barbara ORIGINAL #11 sculpt ready · '+fit.barbaraSourceVertices+' source vertices':'Jade (player) + Ivy + Harley + Barbara refined face and hair ready';
    return true;
  }catch(e){console.warn('Barbara preview failed',e);if(owner===activeCharacters)statusLine.textContent='Cast ready · Barbara preview failed: '+e.message;return false;}
  finally{character?.dispose();asset?.dispose();if(url)URL.revokeObjectURL(url);}
}
document.getElementById('barbara-original-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file)return;
 try{
  if(!barbaraDonor||!activeCharacters?.replaceBarbara)throw Error('Wait for the cast to finish loading');
  const original=await file.arrayBuffer();originalBarbaraSculpt(original);
  statusLine.textContent='Fitting original Barbara sculpt…';
  if(await restoreBarbara(barbaraDonor,activeCharacters,original)){
   try{await savedPartner('put',original,'barbara-original');statusLine.textContent+=' · saved on device';}catch(e){statusLine.textContent+=' · device storage unavailable';}
  }
 }catch(e){statusLine.textContent='Barbara original import failed · '+e.message;}
};
document.getElementById('barbara-original-reset').onclick=async()=>{
 await savedPartner('delete',null,'barbara-original').catch(()=>null);
 if(barbaraDonor&&activeCharacters)await restoreBarbara(barbaraDonor,activeCharacters);
};
loadCharacters('assets/character.glb');
