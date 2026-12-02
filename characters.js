let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function secondaryMotion(instance, actor, prefix) {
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
    return {node, position, rotation, scale, phase: side === 'R' ? 0 : Math.PI, angle: B.Vector3.Zero(), speed: B.Vector3.Zero()};
  }).filter(Boolean);
  let hairDrive = B.Vector3.Zero(), lastYaw = actor.rotation.y, hairTime = 0;
  const hairObserver = s.onAfterAnimationsObservable.add(() => {
    if (!head) return;
    head.computeWorldMatrix(true);
    for (const h of hair) {
      const tilt = B.Quaternion.FromEulerAngles(h.angle.x, h.angle.y, h.angle.z);
      const world = B.Matrix.Compose(h.scale, h.rotation.multiply(tilt), h.position).multiply(head.getWorldMatrix());
      const local = h.node.parent ? world.multiply(h.node.parent.computeWorldMatrix(true).clone().invert()) : world;
      const q = new B.Quaternion();
      local.decompose(h.node.scaling, q, h.node.position);
      h.node.rotationQuaternion = q;
      h.node.computeWorldMatrix(true);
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

  const fingers = [...joints].filter(([name, node]) =>
    node && /^(Index|Middle|Ring|Little|Thumb)[123]\.[RL]$/.test(name));
  const fingerRest = new Map(fingers.map(([name,node])=>[name,(node.rotationQuaternion||B.Quaternion.FromEulerAngles(node.rotation.x,node.rotation.y,node.rotation.z)).clone()]));
  const previous = actor.position.clone();
  const lastVelocity = B.Vector3.Zero();
  let phase = 0;
  const update = (state, dt, cadence) => {
    if (dt <= 0) return;
    const travel = actor.position.subtract(previous);
    previous.copyFrom(actor.position);
    if (travel.lengthSquared() > .49) {
      lastVelocity.setAll(0);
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
    hairTime += dt;
    const yawDelta = Math.atan2(Math.sin(actor.rotation.y-lastYaw), Math.cos(actor.rotation.y-lastYaw));
    lastYaw = actor.rotation.y;
    hairDrive.set(B.Scalar.Clamp(-forward*.013 + vertical*.003,-.22,.22),
      B.Scalar.Clamp(-yawDelta/Math.max(dt,.001)*.045,-.24,.24),
      B.Scalar.Clamp(lateral*.012,-.22,.22));
    for (const h of hair) {
      const n = Math.max(1,Math.ceil(dt*120)), stepHair=dt/n;
      const gaitSway = Math.min(.035, stride * .019) * Math.sin(phase + h.phase);
      const drift = .008 * Math.sin(2.05 * hairTime + h.phase);
      const target = hairDrive.add(new B.Vector3(gaitSway + drift, 0, gaitSway * .55 + drift * .45));
      for(let i=0;i<n;i++) for(const axis of ['x','y','z']){
        h.speed[axis]+=(48*(target[axis]-h.angle[axis])-10*h.speed[axis])*stepHair;
        h.angle[axis]=B.Scalar.Clamp(h.angle[axis]+h.speed[axis]*stepHair,-.28,.28);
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
        const target = contactAtChest(actor, spring.side);
        spring.compression += (target - spring.compression) * (1 - Math.exp(-dt * (target > spring.compression ? 17 : 8)));
        spring.node.scaling.set(spring.restScale.x * (1 + .08 * spring.compression),
          spring.restScale.y * (1 + .045 * spring.compression),
          spring.restScale.z * (1 - .28 * spring.compression));
        spring.node.position.z -= .024 * spring.compression;
      }
    }
    for (const [name, node] of fingers) {
      const side = name.endsWith('.L') ? 1 : -1;
      const flex = name.startsWith('Thumb') ? .085 : .13;
      node.rotationQuaternion = B.Quaternion.FromEulerAngles(0, 0,
        side * (flex + (stride ? .055 * Math.sin(phase + side) : 0)));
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
  return update;
}

function instantiateActor(container, actor, prefix, custom) {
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
  for (const mode of custom ? ['walk','run'] : ['run']) {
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
        value: B.Quaternion.Slerp(neutral, key.value, amount).normalize()
      })));
      track.animation = copy;
    }
  }
  // Stabilize foot yaw and roll in locomotion using the idle orientation.
  for (const mode of custom ? ['walk','run'] : ['run']) {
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
  const playing = new Map();
  const animateSecondary = secondaryMotion(instance, actor, prefix);
  const joints = new Map((instance.skeletons[0]?.bones || []).map(b => [b.name.replace(prefix, ''), b.getTransformNode()]));
  return {
    walkSpeed: custom ? 1.17 : 0.83,
    joint(name) { return joints.get(name); },
    openHand(side,weight) { animateSecondary.openHand?.(side,weight); },
    impactState(name,side) {return animateSecondary.impactState?.(name,side) || null;},
    kick(name, side, impulse) { return animateSecondary.kick?.(name, side, impulse) || false; },
    pose(state, dt = .05, cadence = 1) {
      animateSecondary(state, dt, cadence);
      const next = clips.get(state) || clips.get('idle') || instance.animationGroups[0];
      if (!next) return;
      if (!playing.has(next)) {
        next.start(state !== 'greet' && state !== 'hug' && !state.startsWith('tap-'));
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
      instance.dispose();
      mount.dispose();
    }
  };
}

async function loadCharacters(url, custom = false) {
  const token = ++requestId;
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
    activeCharacters = {dispose() { instances.forEach(i => i.dispose()); owned.dispose(); }};
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = custom ? 'Imported character' : 'Character ready · drag to orbit';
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
