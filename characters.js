let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function secondaryMotion(instance, actor, prefix) {
  const joints = new Map((instance.skeletons[0]?.bones || []).map(bone => [
    bone.name.replace(prefix, ''), bone.getTransformNode()
  ]));
  const settings = [
    ['ChestSoft', 126, 13, .054, 1.15],
    ['HipSoft', 156, 15, .045, .92],
    ['Hair', 91, 12, .047, .68]
  ];
  const springs = settings.flatMap(([name, stiffness, damping, limit, gain]) =>
    ['R', 'L'].map((side, i) => {
      const node = joints.get(name + '.' + side);
      return node && {node, name, side: i === 0 ? -1 : 1, compression: 0,
        rest: node.position.clone(), restScale: node.scaling.clone(), stiffness, damping, limit, gain,
        phase: i * Math.PI, displacement: B.Vector3.Zero(), velocity: B.Vector3.Zero(),
        impactOffset: B.Vector3.Zero(), impactVelocity: B.Vector3.Zero()};
    }).filter(Boolean));
  if (!springs.length) return () => {};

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

function instantiateActor(container, actor, prefix) {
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
  for (const mode of ['walk','run']) {
    const clip = clips.get(mode);
    if (!clip) continue;
    for (const track of clip.targetedAnimations) {
      const anim = track.animation, name = track.target.name || '';
      const neutral = idleTracks.get(track.target);
      if (anim.targetProperty !== 'rotationQuaternion' || !neutral) continue;
      let amount = 1;
      if (/Pelvis|Spine|Chest|Neck|Head/i.test(name)) amount = mode === 'walk' ? .28 : .58;
      else if (/Thigh|Shin|Foot|Toe/i.test(name)) amount = mode === 'walk' ? .68 : .86;
      else if (/UpperArm|Forearm|Hand|Shoulder/i.test(name)) amount = mode === 'walk' ? .42 : .66;
      if (amount === 1) continue;
      const copy = anim.clone();
      copy.setKeys(anim.getKeys().map(key => ({...key,
        value: B.Quaternion.Slerp(neutral, key.value, amount).normalize()
      })));
      track.animation = copy;
    }
  }
  const playing = new Map();
  const animateSecondary = secondaryMotion(instance, actor, prefix);
  const joints = new Map((instance.skeletons[0]?.bones || []).map(b => [b.name.replace(prefix, ''), b.getTransformNode()]));
  return {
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
      instances.push(instantiateActor(container, actors[i], i ? 'npc-' : 'player-'));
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
