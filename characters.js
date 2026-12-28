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
  const chloeHairMode = prefix==='player-'&&actor.metadata?.victoria===true ? (globalThis.__chloeHairReviewMode || 'baseline') : 'baseline';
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
    if (!head||!actor.isEnabled()) return;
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

  const hipPair = springs.filter(spring => spring.name === 'HipSoft').sort((a,b)=>a.rest.x-b.rest.x);
  const chestPair = springs.filter(spring => spring.name === 'ChestSoft').sort((a,b)=>a.rest.x-b.rest.x);
  // Bounded secondary motion: constrain total offset, not just the locomotion spring.
  function constrainPair(pair, travelLimit, minClearance, scaleAllowance=0){
    if(pair.length!==2)return;
    const [left,right]=pair;
    if(left.node.parent!==right.node.parent)return;
    const restGap=right.rest.x-left.rest.x;
    if(restGap<=0)return;
    const limit=Math.min(travelLimit,restGap*.12);
    function shift(h,delta){
      h.displacement.x+=delta;
      h.node.position.x+=delta;
    }
    function stopAxis(h){h.velocity.x=0;h.impactVelocity.x=0;}
    for(const h of pair){
      const offset=h.node.position.x-h.rest.x;
      const bounded=B.Scalar.Clamp(offset,-limit,limit);
      if(bounded!==offset){shift(h,bounded-offset);stopAxis(h);}
    }
    const expansion=scaleAllowance*restGap*(left.compression+right.compression)*.5;
    const minGap=Math.min(restGap+2*limit,restGap-minClearance+expansion);
    const deficit=minGap-(right.node.position.x-left.node.position.x);
    if(deficit>0){
      let lRoom=Math.max(0,left.node.position.x-(left.rest.x-limit));
      let rRoom=Math.max(0,(right.rest.x+limit)-right.node.position.x);
      let dl=Math.min(lRoom,deficit*.5),dr=Math.min(rRoom,deficit-dl);
      dl=Math.min(lRoom,deficit-dr);
      shift(left,-dl);shift(right,dr);
      if(left.velocity.x+left.impactVelocity.x>0)stopAxis(left);
      if(right.velocity.x+right.impactVelocity.x<0)stopAxis(right);
    }
  }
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
    if (hair.length && chloeHairMode!=='static') {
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
          const victoriaTail=prefix==='player-'&&actor.metadata?.victoria===true;
          const springGain=victoriaTail?[.68,.93,1.12][j]:1;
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
              speed[axis] += (stiffness*(target*springGain-angle[axis])-damping*speed[axis])*step;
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
      // Subtle lateral secondary motion; each joint retains its own phase and velocity.
      if(spring.name==='HipSoft')force[0]*=1.18;
      if(spring.name==='ChestSoft'){
        // Separate, small lateral responses; retain each joint's own velocity.
        force[0]=-lateral*.14+gait*.62;
      }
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
    // Apply the same conservative contact protection to the chest pair.
    // The small rest-gap allowance accounts for existing skin compression.
    constrainPair(chestPair,.018,.002,.04);
    // Conservative local-space contact constraint for the paired hip joints.
    // Preserve the rest separation, reject inward crossing and dissipate closing velocity.
    if(hipPair.length===2){
      const [left,right]=hipPair;
      if(left.node.parent===right.node.parent){
        const restGap=right.rest.x-left.rest.x;
        if(restGap>0){
          for(const h of hipPair){
            const offset=h.node.position.x-h.rest.x;
            const bounded=B.Scalar.Clamp(offset,-.025,.025);
            if(offset!==bounded){
              h.displacement.x+=bounded-offset;
              h.node.position.x=h.rest.x+bounded;
              if(Math.sign(h.velocity.x+h.impactVelocity.x)===Math.sign(offset)){
                h.velocity.x=0;h.impactVelocity.x=0;
              }
            }
          }
          const penetration=Math.max(0,restGap-.002-(right.node.position.x-left.node.position.x));
          if(penetration>0){
            const correction=penetration*.5;
            left.displacement.x-=correction;right.displacement.x+=correction;
            left.node.position.x-=correction;right.node.position.x+=correction;
            const closing=left.velocity.x+left.impactVelocity.x-right.velocity.x-right.impactVelocity.x;
            if(closing>0){
              left.velocity.x-=closing*.5;right.velocity.x+=closing*.5;
            }
          }
        }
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
      const orientation=B.Quaternion.Identity();leg.foot.computeWorldMatrix(true).decompose(undefined,orientation,undefined);
      aim(leg, leg.shin, newKnee, position(leg.foot), hip.add(direction.scale(distance)));
      if(actor.metadata?.harleyDuplicate&&leg.foot.parent&&leg.foot.rotationQuaternion){const parent=B.Quaternion.Identity();leg.foot.parent.computeWorldMatrix(true).decompose(undefined,parent,undefined);leg.saved.push([leg.foot,leg.foot.rotationQuaternion]);leg.foot.rotationQuaternion=parent.conjugate().multiply(orientation).normalize();}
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

// Default outfits replace the old shared underwear layer.
// Independent sewn costume meshes, built from fitted surface samples rather than
// cloning a body mesh or reusing its index buffer. Interpolate skin weights at
// the garment's cut edges so the new vertices follow the same rig.
function makeHarleyCostume(mount,prefix,auctionColor=null){
  const sharedSwim=prefix==='npc-'||prefix==='barbara-';
  const garmentOwner=prefix==='npc-'?'ivy':prefix==='barbara-'?'barbara':'harley';
  // Independently tessellated sewing panels. The source body is a fitting
  // surface only; none of its faces or index ranges become garment faces.
  const VK=B.VertexBuffer,layers=[],materials=[],cuffs=[];
  const candidates=mount.getChildMeshes().filter(m=>m instanceof B.Mesh&&m.skeleton&&m.getTotalVertices()>100);
  const source=candidates.find(m=>/fitted body skin/i.test(m.material?.name||''))||
    candidates.filter(m=>!/hair|face|eye|mouth|teeth/i.test(m.material?.name||'')).sort((a,b)=>b.getTotalVertices()-a.getTotalVertices())[0];
  if(!source)throw Error('Harley costume fitting surface missing');
  const p=source.getVerticesData(VK.PositionKind),j=source.getVerticesData(VK.MatricesIndicesKind),w=source.getVerticesData(VK.MatricesWeightsKind);
  if(!p||!j||!w)throw Error('Harley costume fitting attributes missing');
  const bones=source.skeleton.bones,names=new Map(bones.map((b,i)=>[b.getIndex()>=0?b.getIndex():i,b.name]));
  const palette=auctionColor?[auctionColor,auctionColor,auctionColor.map(n=>Math.min(1,n+.2)),auctionColor.map(n=>Math.min(1,n+.2))]:prefix==='npc-'?[[.06,.38,.15],[.06,.38,.15],[.12,.55,.23],[.12,.55,.23]]:prefix==='barbara-'?[[.37,.14,.53],[.37,.14,.53],[.53,.25,.70],[.53,.25,.70]]:[[.60,.012,.027],[.015,.105,.53],[.76,.028,.043],[.028,.18,.70]];
  const [red,blue,redTrim,blueTrim]=palette;
  const tau=2*Math.PI,cx=-.008,cz=-.015,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const rows=[];
  for(let i=0;i<p.length/3;i++){
    const x=p[i*3],y=p[i*3+1],z=p[i*3+2],weights=new Map();
    for(let k=0;k<4;k++)if(w[4*i+k]>0)weights.set(j[4*i+k],(weights.get(j[4*i+k])||0)+w[4*i+k]);
    const weightFor=rx=>[...weights].reduce((s,[k,v])=>s+(rx.test(names.get(k)||'')?v:0),0);
    rows.push({x,y,z,weights,arm:weightFor(/UpperArm|Forearm|Hand|Finger/),torso:weightFor(/Spine|Chest|Neck|Pelvis/),hips:weightFor(/Pelvis|HipSoft|Spine|Thigh/),r:Math.hypot(x-cx,z-cz),theta:Math.atan2(x-cx,z-cz)});
  }
  function blendWeights(samples){
    const result=new Map();
    for(const [v,f] of samples)for(const [k,value] of v.weights)result.set(k,(result.get(k)||0)+f*value);
    return result;
  }
  const angleDist=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  function nearest(pool,score,count=5){
    const best=[];
    for(const v of pool){const d=score(v);if(!Number.isFinite(d))continue;
      if(best.length===count&&d>=best[count-1][0])continue;
      let k=0;while(k<best.length&&best[k][0]<d)k++;
      best.splice(k,0,[d,v]);if(best.length>count)best.pop();
    }
    if(!best.length)throw Error('Swimwear fit sample missing');
    const factors=best.map(([d,v])=>[v,1/(.000015+d)]),total=factors.reduce((s,e)=>s+e[1],0);
    return factors.map(([v,f])=>[v,f/total]);
  }
  const topPool=rows.filter(v=>v.y>.19&&v.y<.60&&v.torso>.24&&v.arm<.55&&Math.abs(v.x-cx)<.23);
  const hipPool=rows.filter(v=>v.y>-.23&&v.y<.18&&v.hips>.42&&Math.abs(v.x-cx)<.25);
  if(topPool.length<100||hipPool.length<100)throw Error('Insufficient garment fitting samples');
  function fitRing(theta,y,pool,extra=0){
    const samples=nearest(pool,v=>((v.y-y)*1.7)**2+(angleDist(v.theta,theta)*.13)**2);
    const radius=samples.reduce((s,[v,f])=>s+v.r*f,0)+.009+extra;
    return {p:[cx+radius*Math.sin(theta),y,cz+radius*Math.cos(theta)],n:[Math.sin(theta),0,Math.cos(theta)],weights:blendWeights(samples)};
  }
  function fitShoulder(x,y,z){
    const samples=nearest(topPool,v=>((v.x-x)*1.7)**2+((v.y-y)*1.2)**2+((v.z-z)*1.1)**2);
    const center=[0,0,0];
    for(const [v,f] of samples){center[0]+=v.x*f;center[1]+=v.y*f;center[2]+=v.z*f;}
    const direction=new B.Vector3(0,Math.max(0,y-.44)*5,Math.sign(z-cz)*.65).normalize();
    return {p:[x,center[1]+direction.y*.010,center[2]+direction.z*.010],n:[direction.x,direction.y,direction.z],weights:blendWeights(samples)};
  }
  function makeBuilder(){
    const P=[],N=[],C=[],J=[],W=[],I=[],edges=new Map();
    function add(v,color){
      const id=P.length/3;P.push(...v.p);N.push(...v.n);C.push(...color,1);
      const ranked=[...v.weights].sort((a,b)=>b[1]-a[1]).slice(0,4),total=ranked.reduce((s,e)=>s+e[1],0)||1;
      for(let k=0;k<4;k++){J.push(ranked[k]?.[0]||0);W.push((ranked[k]?.[1]||0)/total);}
      return id;
    }
    function tri(a,b,c){I.push(a,b,c);for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+':'+v:v+':'+u;const e=edges.get(k);if(e)e.count++;else edges.set(k,{u,v,count:1});}}
    function grid(nu,nv,closed,fn){
      const g=[];for(let v=0;v<=nv;v++){const row=[];for(let u=0;u<(closed?nu:nu+1);u++){const q=fn(u/nu,v/nv);row.push(add(q,q.color));}g.push(row);}
      for(let v=0;v<nv;v++)for(let u=0;u<nu;u++){const k=closed?(u+1)%nu:u+1,a=g[v][u],b=g[v][k],c=g[v+1][u],d=g[v+1][k];tri(a,b,c);tri(b,d,c);}
      return g;
    }
    function finish(name,slot){
      const count=P.length/3;
      if(count<100)throw Error('Empty swimwear panel '+name);
      // Close fabric with a lining and physically raised hems. Use the
      // fitted outward direction to avoid an inward-facing winding.
      const seam=new Set();for(const {u,v,count} of edges.values())if(count===1){seam.add(u);seam.add(v);}
      const faceNormals=[];B.VertexData.ComputeNormals(P,I,faceNormals);
      for(let i=0;i<count;i++){
        const nx=N[i*3],ny=N[i*3+1],nz=N[i*3+2];
        const f=new B.Vector3(faceNormals[i*3]||0,faceNormals[i*3+1]||0,faceNormals[i*3+2]||0);
        if(B.Vector3.Dot(f,new B.Vector3(nx,ny,nz))<0)f.scaleInPlace(-1);
        if(f.lengthSquared()>.001){f.normalize();N[i*3]=f.x;N[i*3+1]=f.y;N[i*3+2]=f.z;}
        if(seam.has(i))for(let k=0;k<3;k++)P[3*i+k]+=N[3*i+k]*.0018;
      }
      const outer=I.slice();
      for(let i=0;i<count;i++){
        for(let k=0;k<3;k++){P.push(P[3*i+k]-N[3*i+k]*(seam.has(i)?.0048:.003));N.push(-N[3*i+k]);}
        for(let k=0;k<4;k++){C.push(C[4*i+k]);J.push(J[4*i+k]);W.push(W[4*i+k]);}
      }
      for(let i=0;i<outer.length;i+=3)I.push(outer[i]+count,outer[i+2]+count,outer[i+1]+count);
      for(const {u,v,count:n} of edges.values())if(n===1)I.push(v,u,u+count,v,u+count,v+count);
      const mesh=new B.Mesh(prefix+'garment-'+name,s),mat=new B.PBRMaterial(prefix+'harlequin-costume-'+name,s);
      mat.albedoColor=new B.Color3(1,1,1);mat.metallic=0;mat.roughness=.75;mat.backFaceCulling=false;
      mesh.parent=source.parent;mesh.position.copyFrom(source.position);mesh.scaling.copyFrom(source.scaling);
      if(source.rotationQuaternion)mesh.rotationQuaternion=source.rotationQuaternion.clone();else mesh.rotation.copyFrom(source.rotation);
      const data=new B.VertexData();data.positions=P;data.normals=N;data.colors=C;data.indices=I;data.matricesIndices=J;data.matricesWeights=W;data.applyToMesh(mesh);
      mesh.skeleton=source.skeleton;mesh.numBoneInfluencers=4;mesh.material=mat;mesh.useVertexColors=true;mesh.hasVertexAlpha=false;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;
      mesh.metadata={wardrobeItem:{id:garmentOwner+'-'+name,slot,fitProfile:garmentOwner+'-swim-v15',fabricThickness:.003,layer:0,transferable:true,collectible:true,category:'swimwear',futureLoot:true},tailoredPanels:true,construction:name==='bikini-bottom'?'single-fitted-shell':'tailored-panel'};
      mesh.setEnabled(true);layers.push(mesh);materials.push(mat);
      console.info('Harley tailored swimwear 183',{name,vertices:P.length/3,triangles:I.length/3,hemVertices:seam.size});
    }
    return {grid,finish,add,tri};
  }
  const top=makeBuilder(),bottom=makeBuilder();
  const topLower=t=>.242+.010*(1-Math.max(0,Math.cos(t)));
  const topUpper=t=>{
    const front=Math.max(0,Math.cos(t)),cup=Math.max(0,1-Math.abs(Math.abs(Math.sin(t))-.57)/.57);
    return .300+.125*Math.pow(cup,.8)*Math.pow(front,.5);
  };
  const topColor=(t,v)=>Math.sin(t)<0?(v<.075||v>.925?blueTrim:blue):(v<.075||v>.925?redTrim:red);
  top.grid(100,16,true,(u,v)=>{const t=tau*u,y=topLower(t)+(topUpper(t)-topLower(t))*v;return {...fitRing(t,y,topPool),color:topColor(t,v)};});
  // Straps are continuous ribbons with overlapping sewn attachment ends.
  for(const sign of [-1,1]){
    const start=sign*.62,end=sign*2.55;
    const f=fitRing(start,topUpper(start)-.020,topPool,.002),r=fitRing(end,topUpper(end)-.020,topPool,.002);
    const shoulder=fitShoulder(cx+sign*.119,.532,-.040);
    top.grid(5,32,false,(u,v)=>{
      const width=(u-.5)*.023,theta=start+(end-start)*v;
      let q;
      if(v<.12){q=fitRing(start,topUpper(start)-.020+v*.15,topPool,.003);q.p[0]+=width;}
      else if(v>.88){q=fitRing(end,topUpper(end)-.020+(1-v)*.15,topPool,.003);q.p[0]+=width;}
      else{
        const t=(v-.12)/.76,frontHalf=t<.5,h=frontHalf?t*2:(1-t)*2;
        const anchor=frontHalf?f:r,e=h*h*(3-2*h);
        const y=anchor.p[1]+(shoulder.p[1]-anchor.p[1])*e;
        const z=anchor.p[2]+(shoulder.p[2]-anchor.p[2])*e;
        q=fitShoulder(anchor.p[0]+(shoulder.p[0]-anchor.p[0])*e+width,y,z);
      }
      return {...q,color:sign<0?blueTrim:redTrim};
    });
  }
  top.finish('bikini-top','base-top');
  // A single continuous swimwear shell, rebuilt from the fitting surface.
  // No radial skirt, suspended bridge, rectangular gusset or extra flap.
  const bodyNormals=source.getVerticesData(VK.NormalKind),bodyIndices=source.getIndices();
  if(!bodyNormals||!bodyIndices)throw Error('Bottom fitting surface unavailable');
  const centerSamples=rows.filter((v,i)=>Math.abs(v.x-cx)<.024&&v.y>-.29&&v.y<-.075&&v.hips>.6&&bodyNormals[i*3+1]<-.25);
  const ys=centerSamples.map(v=>v.y).sort((a,b)=>a-b);
  const junction=ys.length>=5?clamp(ys[Math.floor(ys.length*.24)]-.008,-.235,-.135):-.185;
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  function bottomLimits(p){
    const x=p[0]-cx,z=p[2],a=Math.abs(x);
    const sideRise=smooth(a/.175),rear=smooth((-.015-z)/.10);
    const waist=.055+.052*smooth(a/.18);
    // Smooth leg openings, broader on the blue side and at the rear.
    const blueAllowance=x<0?.008*Math.sin(Math.PI*sideRise):0;
    // Small local trim at the inner leg openings; leave the central
    // coverage, hip bands and upper edge of the approved shell intact.
    const innerTrim=.009*smooth((a-.022)/.025)*(1-smooth((a-.080)/.055));
    // Refine the actual red fabric edge, with a wider transition than
    // the previous tiny adjustment. Blue-side geometry is unchanged.
    const redTrimAmount=x>0?.010*smooth((x-.016)/.022)*(1-smooth((x-.090)/.045)):0;
    const lower=junction+(.061-junction)*sideRise-.012*rear*Math.sin(Math.PI*sideRise)-blueAllowance+innerTrim+redTrimAmount;
    return {waist,lower};
  }
  function clothSample(i){
    const v=rows[i],n=[bodyNormals[i*3],bodyNormals[i*3+1],bodyNormals[i*3+2]];
    return {p:[v.x,v.y,v.z],n,weights:v.weights,hip:v.hips,arm:v.arm};
  }
  function clothMix(a,b,t){
    const mix=(a,b)=>a+(b-a)*t;
    return {p:a.p.map((v,k)=>mix(v,b.p[k])),n:a.n.map((v,k)=>mix(v,b.n[k])),
      weights:blendWeights([[a,1-t],[b,t]]),hip:mix(a.hip,b.hip),arm:mix(a.arm,b.arm)};
  }
  function clipCloth(poly,field){
    const out=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=field(a),db=field(b);
      if(da>=0)out.push(a);
      if((da>=0)!==(db>=0))out.push(clothMix(a,b,da/(da-db)));
    }
    return out;
  }
  const fitPoints=[],fitFaces=[],fitKeys=new Map(),parent=[];
  function fitId(v){
    const key=v.p.map(a=>Math.round(a*1e5)).join(':');
    if(fitKeys.has(key))return fitKeys.get(key);
    const id=fitPoints.length;fitKeys.set(key,id);fitPoints.push(v);parent.push(id);return id;
  }
  function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  function join(a,b){a=root(a);b=root(b);if(a!==b)parent[b]=a;}
  const fields=[v=>bottomLimits(v.p).waist-v.p[1],v=>v.p[1]-bottomLimits(v.p).lower,v=>v.hip-.25,v=>.45-v.arm,v=>.255-Math.abs(v.p[0]-cx)];
  function emitCloth(poly){
    for(const field of fields){poly=clipCloth(poly,field);if(poly.length<3)return;}
    const a=fitId(poly[0]);
    for(let i=1;i<poly.length-1;i++){const b=fitId(poly[i]),c=fitId(poly[i+1]);if(a===b||b===c||a===c)continue;fitFaces.push([a,b,c]);join(a,b);join(b,c);}
  }
  for(let i=0;i<bodyIndices.length;i+=3){
    const tri=[clothSample(bodyIndices[i]),clothSample(bodyIndices[i+1]),clothSample(bodyIndices[i+2])];
    if(tri.every(v=>v.p[1]<junction-.025)||tri.every(v=>v.p[1]>.125)||tri.every(v=>v.hip<.20))continue;
    const [a,b,c]=tri,ab=clothMix(a,b,.5),bc=clothMix(b,c,.5),ca=clothMix(c,a,.5);
    for(const t of [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]])emitCloth(t);
  }
  const components=new Map();
  for(const f of fitFaces){const id=root(f[0]);components.set(id,(components.get(id)||0)+1);}
  const main=[...components].sort((a,b)=>b[1]-a[1])[0]?.[0];
  if(main===undefined)throw Error('Empty tailored bottom');
  const sewn=fitFaces.filter(f=>root(f[0])===main),used=new Set(sewn.flat());
  // Smooth the clothing surface, not the body. Preserve the cut line.
  const adjacent=new Map(),edgeCounts=new Map();
  for(const f of sewn)for(let k=0;k<3;k++){
    const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;
    if(!adjacent.has(a))adjacent.set(a,new Set());if(!adjacent.has(b))adjacent.set(b,new Set());
    adjacent.get(a).add(b);adjacent.get(b).add(a);
    edgeCounts.set(key,(edgeCounts.get(key)||0)+1);
  }
  const rim=new Set();for(const [key,count] of edgeCounts)if(count===1)for(const i of key.split(':'))rim.add(Number(i));
  const positions=new Map();
  for(const i of used){const v=fitPoints[i],n=new B.Vector3(...v.n).normalize();positions.set(i,v.p.map((a,k)=>a+[n.x,n.y,n.z][k]*.009));}
  const base=new Map([...positions].map(([i,p])=>[i,p.slice()]));
  for(let pass=0;pass<6;pass++){
    const next=new Map(positions);
    for(const i of used){
      const ns=adjacent.get(i);if(rim.has(i)||!ns||ns.size<3)continue;
      const p=positions.get(i),avg=[0,0,0];
      for(const k of ns)for(let a=0;a<3;a++)avg[a]+=positions.get(k)[a]/ns.size;
      const n=new B.Vector3(...fitPoints[i].n).normalize(),nn=[n.x,n.y,n.z];
      const delta=avg.reduce((s,v,k)=>s+(v-p[k])*nn[k],0);
      next.set(i,p.map((v,k)=>base.get(i)[k]+clamp(v-base.get(i)[k]+nn[k]*delta*.6,-.0035,.0035)));
    }
    for(const [i,p] of next)positions.set(i,p);
  }
  const remap=new Map();
  for(const i of used){
    const v=fitPoints[i],p=positions.get(i),{waist,lower}=bottomLimits(v.p);
    const trim=rim.has(i)||waist-v.p[1]<.007||v.p[1]-lower<.007;
    const isBlue=v.p[0]<cx-.025;
    remap.set(i,bottom.add({...v,p},isBlue?(trim?blueTrim:blue):(trim?redTrim:red)));
  }
  for(const f of sewn)bottom.tri(...f.map(i=>remap.get(i)));
  console.info('Swimwear bottom 183',{construction:'single fitted shell',junction,triangles:sewn.length,discarded:fitFaces.length-sewn.length,components:components.size});
  bottom.finish('bikini-bottom','base-bottom');
  // Shared-body partners use only the independent two-piece swimwear, not Harley's accessories or the legacy dark base overlay.
  if(sharedSwim){
    const show=()=>{for(const mesh of layers)mesh.setEnabled(game2BikiniVisible);};
    show();
    return {set:show,setModelTest:show,dispose(){for(const mesh of layers)mesh.dispose();for(const mat of materials)mat.dispose();},count:layers.length};
  }
  // Knee-high knit socks: fit a separate closed shell to the feet and
  // lower legs, clipping at the cuff in bind space and retaining skin weights.
  const socks=makeBuilder(),skinN=source.getVerticesData(VK.NormalKind),skinI=source.getIndices();
  const kneeY=-.51, sockKeys=new Map();
  function sockSample(i){
    const v=rows[i],normal=new B.Vector3(skinN[i*3],skinN[i*3+1],skinN[i*3+2]).normalize();
    return {p:[v.x,v.y,v.z],n:[normal.x,normal.y,normal.z],weights:v.weights};
  }
  function sockMix(a,b,t){
    return {p:a.p.map((v,k)=>v+(b.p[k]-v)*t),n:a.n.map((v,k)=>v+(b.n[k]-v)*t),weights:blendWeights([[a,1-t],[b,t]])};
  }
  function sockAdd(v){
    const key=v.p.map(n=>Math.round(n*1e5)).join(':');
    if(sockKeys.has(key))return sockKeys.get(key);
    const n=new B.Vector3(...v.n).normalize(),cuff=v.p[1]>kneeY-.026;
    const color=v.p[0]<cx?(cuff?blueTrim:blue):(cuff?redTrim:red);
    const q={p:v.p.map((a,k)=>a+[n.x,n.y,n.z][k]*(cuff?.009:.006)),n:[n.x,n.y,n.z],weights:v.weights};
    const id=socks.add(q,color);sockKeys.set(key,id);return id;
  }
  if(skinN&&skinI){
    for(let i=0;i<skinI.length;i+=3){
      const tri=[sockSample(skinI[i]),sockSample(skinI[i+1]),sockSample(skinI[i+2])];
      if(tri.every(v=>v.p[1]>kneeY))continue;
      const leg=tri.reduce((sum,v)=>sum+[...v.weights].reduce((n,[k,w])=>n+(/Shin|Foot|Toe|Thigh/.test(names.get(k)||'')?w:0),0),0)/3;
      if(leg<.70)continue;
      const out=[];
      for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],da=kneeY-a.p[1],db=kneeY-b.p[1];
        if(da>=0)out.push(a);if((da>=0)!==(db>=0))out.push(sockMix(a,b,da/(da-db)));
      }
      if(out.length<3)continue;const a=sockAdd(out[0]);
      for(let k=1;k<out.length-1;k++){const b=sockAdd(out[k]),d=sockAdd(out[k+1]);if(a!==b&&b!==d&&a!==d)socks.tri(a,b,d);}
    }
    socks.finish('knee-socks','feet');
  }
  // Fit each arm band in its own bone's local coordinates using actual
  // weighted arm surface samples; the circumference follows the rig.
  source.computeWorldMatrix(true);
  for(const side of ['R','L']){
    const bone=bones.find(b=>b.name.endsWith('UpperArm.'+side)),next=bones.find(b=>b.name.endsWith('Forearm.'+side));
    const arm=bone?.getTransformNode(),elbow=next?.getTransformNode();if(!arm||!elbow)continue;
    arm.computeWorldMatrix(true);elbow.computeWorldMatrix(true);
    const inv=arm.getWorldMatrix().clone().invert(),matrix=source.getWorldMatrix().multiply(inv);
    const axis=B.Vector3.TransformCoordinates(elbow.getAbsolutePosition(),inv),length=axis.length();if(length<.05)continue;
    const dir=axis.scale(1/length),helper=Math.abs(dir.y)>.9?B.Vector3.Right():B.Vector3.Up();
    const e1=B.Vector3.Cross(dir,helper).normalize(),e2=B.Vector3.Cross(dir,e1).normalize();
    const center=length*.64,half=Math.min(.020,length*.10),samples=[];
    const id=bone.getIndex()>=0?bone.getIndex():bones.indexOf(bone);
    for(const v of rows){
      if((v.weights.get(id)||0)<.54)continue;
      const q=B.Vector3.TransformCoordinates(new B.Vector3(v.x,v.y,v.z),matrix),a=B.Vector3.Dot(q,dir);
      if(Math.abs(a-center)>half+.040)continue;
      samples.push({a,x:B.Vector3.Dot(q,e1),z:B.Vector3.Dot(q,e2)});
    }
    if(samples.length<12)continue;
    const median=arr=>{const sorted=arr.slice().sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)];};
    const ox=median(samples.map(v=>v.x)),oz=median(samples.map(v=>v.z));
    for(const v of samples){v.t=Math.atan2(v.z-oz,v.x-ox);v.r=Math.hypot(v.x-ox,v.z-oz);}
    const P=[],N=[],I=[],segments=40;
    for(let ring=0;ring<4;ring++)for(let i=0;i<segments;i++){
      const t=tau*i/segments,a=center+(ring%2?half:-half);
      const fit=samples.slice().sort((u,v)=>angleDist(u.t,t)**2+((u.a-a)/.09)**2-angleDist(v.t,t)**2-((v.a-a)/.09)**2).slice(0,7);
      const radii=fit.map(v=>v.r).sort((a,b)=>a-b);
      // A little clearance above the sampled outer arm envelope rather
      // than the median radius, reducing skin breakthrough in motion.
      const radius=clamp(radii[Math.floor((radii.length-1)*.82)],.020,.090)+(ring<2?.008:.003);
      const q=dir.scale(a).add(e1.scale(ox+radius*Math.cos(t))).add(e2.scale(oz+radius*Math.sin(t)));
      P.push(q.x,q.y,q.z);
    }
    for(let i=0;i<segments;i++){const k=(i+1)%segments;for(const [r1,r2] of [[0,1],[1,3],[3,2],[2,0]]){const a=r1*segments+i,b=r1*segments+k,c=r2*segments+i,d=r2*segments+k;I.push(a,b,c,b,d,c);}}
    B.VertexData.ComputeNormals(P,I,N);
    const cuff=new B.Mesh(prefix+'upper-arm-band-'+side,s),data=new B.VertexData();
    data.positions=P;data.normals=N;data.indices=I;data.applyToMesh(cuff);cuff.parent=arm;
    const mat=new B.PBRMaterial(prefix+'arm-band-'+side,s);mat.albedoColor=new B.Color3(1,1,1);mat.roughness=.75;mat.metallic=0;mat.backFaceCulling=false;
    const color=side==='R'?blue:red,colors=Array.from({length:P.length/3},()=>[...color,1]).flat();
    cuff.setVerticesData(VK.ColorKind,colors);cuff.useVertexColors=true;cuff.hasVertexAlpha=false;
    cuff.material=mat;cuff.isPickable=false;cuffs.push(cuff);materials.push(mat);
  }
  let closetTop=true,closetBottom=true,closetSocks=!auctionColor,closetBands=!auctionColor;
  function applyModelTest(on){
    for(const mesh of layers){const slot=mesh.metadata?.wardrobeItem?.slot;const bikini=slot==='base-top'||slot==='base-bottom';
      const visible=(!bikini||game2BikiniVisible)&&(prefix!=='player-'||(slot==='base-top'?closetTop:slot==='base-bottom'?closetBottom:slot==='feet'?closetSocks:true));
      mesh.setEnabled(visible&&(bikini||!on||slot!=='feet'));}
    for(const mesh of cuffs)mesh.setEnabled(!on&&(prefix!=='player-'||closetBands));
  }
  function showGothamCoverage(top,bottom){if(prefix==='player-'){closetTop=top;closetBottom=bottom;applyModelTest(game2ModelTest);}}
  function showClosetAccessories(socks,bands){if(prefix==='player-'){closetSocks=socks;closetBands=bands;applyModelTest(game2ModelTest);}}
  applyModelTest(game2ModelTest);
  return {set(){applyModelTest(game2ModelTest)},setModelTest:applyModelTest,showGothamCoverage,showClosetAccessories,dispose(){for(const mesh of [...layers,...cuffs])mesh.dispose();for(const mat of materials)mat.dispose()},count:layers.length};
}
// Collectible spare outfit pieces. Inventory stores durable item IDs, not
// character-owned meshes; this avoids moving a mesh tied to another skeleton.
const harlequinCollectibles=[
  {id:'harley-bikini-top',label:'Harley red/blue bikini top',slot:'base-top'},
  {id:'harley-bikini-bottom',label:'Harley red/blue bikini bottom',slot:'base-bottom'},
  {id:'harley-knee-socks',label:'Harley red/blue knee-high socks',slot:'feet'}
];
function wardrobeInventory(){
  try{return new Set(JSON.parse(localStorage.getItem('game2-wardrobe-v2')||'[]'))}catch{return new Set()}
}
function collectWardrobeItem(id){
  const item=harlequinCollectibles.find(item=>item.id===id);
  if(!item||(game2ClothingProtection&&item.slot.startsWith('base-')))return false;
  const owned=wardrobeInventory();if(owned.has(id))return false;
  owned.add(id);try{localStorage.setItem('game2-wardrobe-v2',JSON.stringify([...owned]))}catch{return false}
  return true;
}
function addHarlequinPickupUI(){
  const anchor=document.getElementById('refresh-game');
  if(!anchor||document.getElementById('wardrobe-collectibles'))return;
  const panel=document.createElement('div');panel.id='wardrobe-collectibles';
  panel.style.cssText='margin:10px 0;padding:8px;border:1px solid #739181;border-radius:8px';
  const heading=document.createElement('strong');heading.textContent='Collectible clothing';panel.append(heading);
  const count=document.createElement('small');count.style.display='block';panel.append(count);
  const buttons=harlequinCollectibles.map(item=>{
    const b=document.createElement('button');b.type='button';b.style.cssText='display:block;width:100%;padding:8px;margin-top:5px';
    b.onclick=()=>{collectWardrobeItem(item.id);render()};panel.append(b);return [item,b];
  });
  function render(){
    const owned=wardrobeInventory();
    count.textContent=harlequinCollectibles.filter(i=>owned.has(i.id)).length+' / '+harlequinCollectibles.length+' collected';
    for(const [item,b] of buttons){const locked=game2ClothingProtection&&item.slot.startsWith('base-');b.disabled=owned.has(item.id)||locked;b.textContent=(owned.has(item.id)?'Collected: ':locked?'Protected: ':'Collect spare: ')+item.label;}
  }
  anchor.after(panel);document.addEventListener('game2-clothing-settings',render);render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addHarlequinPickupUI,{once:true});else addHarlequinPickupUI();
function fixedBaseClothing(mount,actor,prefix,stature,fittedPartner=false){
  if(prefix==='player-'&&actor.metadata?.harleyDuplicate===true)return makeHarleyCostume(mount,prefix,actor.metadata.auctionColor);
  if(prefix==='third-'||prefix==='barbara-'||(prefix==='npc-'&&fittedPartner))return makeHarleyCostume(mount,prefix);
  const overlays=[],playerSwim=[],lowerCoverage=[];
  let baseTop=true,baseShorts=true;
  const victoria=prefix==='player-'&&actor.metadata?.victoria===true;
  const playerOutfit=prefix==='player-';
  let fabric=null,swimFabric=null;
  const VK=B.VertexBuffer;
  const female=actor.metadata?.gender!=='male';
  const harley=prefix==='third-';
  const height=1.8*stature;
  try{
    actor.computeWorldMatrix(true);
    const inv=actor.getWorldMatrix().clone().invert();
    for(const source of mount.getChildMeshes()){
      if(!(source instanceof B.Mesh)||!source.skeleton||!source.getTotalVertices())continue;
      const materialName=source.material?.name||'';
      if(/hair|eye|face|teeth|mouth|brow|lash|neck junction/i.test(materialName)&&!/body|skin/i.test(materialName))continue;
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
      const point=new B.Vector3(),x=new Float32Array(pos.length/3),y=new Float32Array(pos.length/3),z=new Float32Array(pos.length/3);
      const upper=new Float32Array(x.length),lower=new Float32Array(x.length);
      for(let i=0;i<x.length;i++){
        B.Vector3.TransformCoordinatesFromFloatsToRef(pos[i*3],pos[i*3+1],pos[i*3+2],matrix,point);
        x[i]=point.x/height;y[i]=point.y/height;z[i]=point.z/height;
        if(ji&&jw){
          for(let k=0;k<4;k++){const j=ji[i*4+k],w=jw[i*4+k];if(upperBones.has(j))upper[i]+=w;if(lowerBones.has(j))lower[i]+=w;}
        }
      }
      const cut=[],topCut=[],shortsCut=[],swimCut=[];
      for(let t=0;t<indices.length;t+=3){
        const a=indices[t],b=indices[t+1],d=indices[t+2];
        const xx=(x[a]+x[b]+x[d])/3,yy=(y[a]+y[b]+y[d])/3;
        const torso=(upper[a]+upper[b]+upper[d])/3,hips=(lower[a]+lower[b]+lower[d])/3;
        const ax=Math.abs(xx), zz=(z[a]+z[b]+z[d])/3;
        // The supplied sculpt is a single fused, thigh-cropped character.
        // Refit the costume silhouette onto Harley's existing full rig.
        const lowerCut=harley
          ? yy>=.33&&yy<=.55&&ax<.185
          : yy>=.285&&yy<=.57&&ax<.20;
        const upperCut=harley
          ? female&&((yy>=.565&&yy<=.75&&ax<.18)
            ||(yy>.72&&yy<.833&&ax>.090&&ax<.123))
          : yy>=.535&&yy<=.815&&ax<.20;
        const shorts=lowerCut&&(harley||!ji||!jw||!lowerBones.size||hips>.22);
        const top=upperCut&&(harley||!ji||!jw||!upperBones.size||torso>.25);
        if(shorts||top)cut.push(a,b,d);
        if(top)topCut.push(a,b,d);
        if(shorts)shortsCut.push(a,b,d);
        // Fit a two-piece recreational swimsuit to the player rig, without relying on
        // the different bind-space proportions of the imported Harley model.
        if(playerOutfit){
          const swimBottom=shorts&&yy<=.535;
          const swimTop=top&&yy>=.585&&
            (yy<=.765||(ax>.075&&ax<.15));
          if(swimBottom||swimTop)swimCut.push(a,b,d);
        }
      }
      if(!cut.length)continue;
      if(!fabric){
        fabric=new B.PBRMaterial(prefix+(harley?'harlequin-costume':'casual-outfit'),s);
        fabric.albedoColor=victoria?new B.Color3(.70,.70,.70):harley?new B.Color3(1,1,1):playerOutfit?new B.Color3(.35,.49,.52):new B.Color3(.042,.075,.105);
        fabric.metallic=0;fabric.roughness=victoria?.75:harley?.66:.95;fabric.backFaceCulling=false;
      }
      const layer=source.clone(prefix+'fixed-base-'+overlays.length,source.parent,true);
      if(!layer)continue;
      overlays.push(layer);
      if(playerOutfit)lowerCoverage.push({layer,all:cut,top:topCut,shorts:shortsCut,vertices:x.length});
      layer.makeGeometryUnique();
      const padded=Float32Array.from(pos);
      const offset=Math.max(.0015,source.getBoundingInfo().boundingBox.extendSize.y*(harley?.008:.005));
      for(let k=0;k<padded.length;k++)padded[k]+=norm[k]*offset;
      layer.setVerticesData(VK.PositionKind,padded,false,3);
      layer.setIndices(cut,x.length);
      layer.releaseSubMeshes();
      new B.SubMesh(0,0,x.length,0,cut.length,layer);
      layer.refreshBoundingInfo();
      layer.skeleton=source.skeleton;
      layer.numBoneInfluencers=source.numBoneInfluencers;
      layer.visibility=1;layer.isVisible=true;
      layer.alwaysSelectAsActiveMesh=true;
      layer.material=fabric;layer.useVertexColors=harley;layer.hasVertexAlpha=false;layer.renderingGroupId=source.renderingGroupId;
      if(harley){
        const colors=new Float32Array(x.length*4);
        const red=[.46,.012,.025],black=[.015,.019,.026],seamRed=[.65,.026,.035],seamBlack=[.035,.042,.055];
        for(let i=0;i<x.length;i++){
          const xx=x[i],yy=y[i],zz=z[i],ax=Math.abs(xx);
          let tone=black;
          if(yy>=.565){
            // Split red/black bodice with dark shoulder straps and red piping.
            tone=xx<0?red:black;
            if(yy>.75)tone=black;
            else if(yy<.578)tone=seamRed;
            else if(ax<.008)tone=seamBlack;
          }else{
            // Contrasting center panel, dark sides and small harlequin diamonds.
            tone=ax<.052?red:black;
            const diamond=Math.abs((ax-.105)/.025)+Math.abs((yy-.475)/.029);
            const second=Math.abs((ax-.15)/.016)+Math.abs((yy-.42)/.023);
            if(diamond<1||second<1)tone=red;
            if(yy>.537||yy<.343)tone=seamBlack;
          }
          colors.set([...tone,1],i*4);
        }
        layer.setVerticesData(VK.ColorKind,colors,false,4);
      }
      layer.isPickable=false;layer.setEnabled(true);
      if(playerOutfit&&!victoria&&swimCut.length){
        if(!swimFabric){
          swimFabric=new B.PBRMaterial(prefix+'teal-swimwear',s);
          swimFabric.albedoColor=new B.Color3(1,1,1);swimFabric.metallic=0;swimFabric.roughness=.82;swimFabric.backFaceCulling=false;
        }
        const swim=layer.clone(prefix+'two-piece-swimwear-'+playerSwim.length,layer.parent,true);
        if(swim){
          playerSwim.push(swim);swim.makeGeometryUnique();
          swim.setIndices(swimCut,x.length);swim.releaseSubMeshes();
          new B.SubMesh(0,0,x.length,0,swimCut.length,swim);swim.refreshBoundingInfo();
          const colors=new Float32Array(x.length*4);
          for(let i=0;i<x.length;i++){
            const yy=y[i],edge=yy>.52&&yy<.54||yy>.585&&yy<.603||yy>.748&&yy<.77;
            colors.set(edge?[.20,.76,.72,1]:[.035,.47,.46,1],i*4);
          }
          swim.setVerticesData(VK.ColorKind,colors,false,4);
          swim.material=swimFabric;swim.skeleton=source.skeleton;swim.numBoneInfluencers=source.numBoneInfluencers;
          swim.useVertexColors=true;swim.hasVertexAlpha=false;swim.isPickable=false;
          swim.metadata={wardrobeItem:{id:'player-teal-bikini',category:'swimwear',slot:'base-outfit'}};
        }
      }
      if(harley)console.info('Harley outfit 165',{source:source.name,triangles:cut.length/3,enabled:layer.isEnabled(),subMeshes:layer.subMeshes.length});
    }
  }catch(error){console.warn('Fixed base clothing could not be created',prefix,error);for(const layer of playerSwim)layer.dispose();playerSwim.length=0;swimFabric?.dispose();swimFabric=null;if(!playerOutfit){for(const layer of overlays)layer.dispose();overlays.length=0;fabric?.dispose();fabric=null;}}
  function applyOutfit(){
    const bikiniOn=playerOutfit&&!victoria&&playerSwim.length>0&&game2BikiniVisible;
    // The neutral opaque outfit replaces the colored swimsuit while toggled off.
    for(const layer of overlays)layer.setEnabled(!bikiniOn);
    for(const layer of playerSwim)layer.setEnabled(bikiniOn);
  }
  applyOutfit();
  function showGothamCoverage(topVisible,shortsVisible){
    if(baseTop===topVisible&&baseShorts===shortsVisible)return;
    baseTop=topVisible;
    baseShorts=shortsVisible;
    for(const {layer,all,top,shorts,vertices} of lowerCoverage){
      if(layer.isDisposed())continue;
      const selected=baseTop?(baseShorts?all:top):(baseShorts?shorts:[]);
      layer.setIndices(selected,vertices);
      layer.releaseSubMeshes();
      if(selected.length)new B.SubMesh(0,0,vertices,0,selected.length,layer);
    }
  }
  return {set:applyOutfit,setModelTest:applyOutfit,showGothamCoverage,dispose(){for(const layer of [...overlays,...playerSwim])layer.dispose();fabric?.dispose();swimFabric?.dispose();},count:overlays.length+playerSwim.length};
}


/* .208: pose-aware hair/body contact. Project loose hair out of the
   animated rear skin envelope; apply the correction before GPU skinning. */
function createBackHairCollision(mount,prefix){
  const VK=B.VertexBuffer;
  const meshes=mount.getChildMeshes().filter(m=>m.skeleton&&m.getTotalVertices()>0);
  const body=meshes.find(m=>/Fitted body skin|Victoria crimson and midnight vampire suit|Victoria original full-detail clay sculpt/i.test(m.material?.name||''));
  if(!body||!['player-','npc-','third-'].includes(prefix))return null;
  function data(mesh){
    const p=mesh.getVerticesData(VK.PositionKind),w=mesh.getVerticesData(VK.MatricesWeightsKind),j=mesh.getVerticesData(VK.MatricesIndicesKind);
    if(!p||!w||!j||w.length!==p.length/3*4||j.length!==w.length)return null;
    return {mesh,p:new Float32Array(p),w,j};
  }
  const bd=data(body);if(!bd)return null;
  const hairBoneIds=new Set(body.skeleton.bones.filter(b=>/Hair(?:Mid|Tip)?\.[RL]$/.test(b.name)).map(b=>b.getIndex()));
 const hairWeight=(d,i)=>{let w=0;for(let k=0;k<4;k++)if(hairBoneIds.has(d.j[i*4+k]))w+=d.w[i*4+k];return w;};
 const samples=[];
 for(let i=0;i<bd.p.length/3;i+=2){const y=bd.p[i*3+1];if(y>-.53&&y<.59&&hairWeight(bd,i)<.01)samples.push(i);}
  const hairs=[],bands=24,step=.05,base=-.65;
  const band=(y)=>Math.max(0,Math.min(bands-1,Math.floor((y-base)/step)));
  for(const mesh of meshes){
    const mat=mesh.material?.name||'',vic=/Victoria original full-detail clay sculpt/i.test(mat);
    if(!vic&&!/Copper waves|Blonde and dip-dyed locks/i.test(mat))continue;
    const d=data(mesh);if(!d)continue;
    const selected=[];
    for(let i=0;i<d.p.length/3;i++){
      const x=d.p[i*3],y=d.p[i*3+1],z=d.p[i*3+2];
      if(vic?(hairWeight(d,i)>.15&&y<.56):(y<.54&&z<.018))selected.push(i);
    }
    if(!selected.length)continue;
    mesh.makeGeometryUnique();
    mesh.setVerticesData(VK.PositionKind,new Float32Array(d.p),true);
    hairs.push({...d,selected,out:new Float32Array(d.p),push:new Float32Array(bands*2),vic});
  }
  if(!hairs.length||!samples.length)return null;
  const cell=.025,NX=64,NY=64,X0=-.8,Y0=-.8;
  const grid=new Float32Array(NX*NY),field=new Float32Array(grid.length);
  const m=new Float64Array(12),q=new Float64Array(3);
  function skin(d,i,mat){
    m.fill(0);const k=i*4;
    for(let v=0;v<4;v++){const w=d.w[k+v];if(w<=0)continue;const j=d.j[k+v]*16;
      m[0]+=mat[j]*w;m[1]+=mat[j+4]*w;m[2]+=mat[j+8]*w;m[3]+=mat[j+12]*w;
      m[4]+=mat[j+1]*w;m[5]+=mat[j+5]*w;m[6]+=mat[j+9]*w;m[7]+=mat[j+13]*w;
      m[8]+=mat[j+2]*w;m[9]+=mat[j+6]*w;m[10]+=mat[j+10]*w;m[11]+=mat[j+14]*w;
    }
    const a=i*3,x=d.p[a],y=d.p[a+1],z=d.p[a+2];
    q[0]=m[0]*x+m[1]*y+m[2]*z+m[3];q[1]=m[4]*x+m[5]*y+m[6]*z+m[7];q[2]=m[8]*x+m[9]*y+m[10]*z+m[11];
  }
  function envelope(x,y){
    const fx=(x-X0)/cell-.5,fy=(y-Y0)/cell-.5,ix=Math.floor(fx),iy=Math.floor(fy);
    if(ix<0||iy<0||ix>=NX-1||iy>=NY-1)return Infinity;
    const tx=fx-ix,ty=fy-iy;let sum=0,total=0;
    for(let b=0;b<2;b++)for(let a=0;a<2;a++){
      const v=field[(iy+b)*NX+ix+a],w=(a?tx:1-tx)*(b?ty:1-ty);
      if(Number.isFinite(v)){sum+=v*w;total+=w;}
    }
    return total>.12?sum/total:Infinity;
  }
  let tick=.04,failed=false,contacts=0;
  const observer=s.onBeforeRenderObservable.add(()=>{
    if(failed||mount.isDisposed()||!body.isEnabled())return;
    const actor=mount.parent,ambient=actor?.metadata?.ambientCitizen===true;
    const distance=ambient?Math.hypot(actor.position.x-player.position.x,actor.position.z-player.position.z):0;
    if(ambient&&distance>10)return;
    const low=(window.gamePerformanceTier?.()??1)>=2;
    const interval=ambient?(distance<4?.09:.18):.045;
    tick+=Math.min(.15,engine.getDeltaTime()/1000);if(tick<interval)return;tick=0;
    try{
      const skeletons=new Set([body.skeleton,...hairs.map(h=>h.mesh.skeleton)]);
      for(const sk of skeletons)sk.prepare();
      const bm=body.skeleton.getTransformMatrices(body);if(!bm?.length)return;
      grid.fill(Infinity);
      for(const i of samples){
        skin(bd,i,bm);const x=Math.floor((q[0]-X0)/cell),y=Math.floor((q[1]-Y0)/cell);
        if(x<0||y<0||x>=NX||y>=NY)continue;
        const k=y*NX+x;if(q[2]<grid[k])grid[k]=q[2];
      }
      field.fill(Infinity);
      for(let y=1;y<NY-1;y++)for(let x=1;x<NX-1;x++){
        let z=Infinity;for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)z=Math.min(z,grid[(y+b)*NX+x+a]);
        field[y*NX+x]=z;
      }
      const bodyInverse=body.computeWorldMatrix(true).clone().invert();
      contacts=0;
      for(const d of hairs){
        const mat=d.mesh.skeleton.getTransformMatrices(d.mesh);if(!mat?.length)continue;
        const rel=d.mesh.computeWorldMatrix(true).multiply(bodyInverse),r=rel.m,inv=rel.clone().invert().m;
        d.out.set(d.p);d.push.fill(0);
        // Solve each cross-section together to avoid compressing individual strands.
        for(const i of d.selected){
          skin(d,i,mat);
          const x=q[0]*r[0]+q[1]*r[4]+q[2]*r[8]+r[12],
                y=q[0]*r[1]+q[1]*r[5]+q[2]*r[9]+r[13],
                z=q[0]*r[2]+q[1]*r[6]+q[2]*r[10]+r[14];
          const surface=envelope(x,y);if(!Number.isFinite(surface))continue;
          const depth=Math.max(0,z-surface+.029),k=i*3;
          if(depth<=0)continue;
          const group=(d.p[k]<0?0:bands)+band(d.p[k+1]);
          d.push[group]=Math.max(d.push[group],depth);contacts++;
        }
        for(const i of d.selected){
          const k=i*3,side=d.p[k]<0?0:bands,b=band(d.p[k+1]);
          let depth=d.push[side+b];
          for(let t=-2;t<=2;t++)if(b+t>=0&&b+t<bands)depth=Math.max(depth,d.push[side+b+t]*(1-.27*Math.abs(t)));
          // Keep the hair ties and scalp pinned; release the loose length below the nape.
          const contactFade=Math.max(0,Math.min(1,(.56-d.p[k+1])/.095));
          const fade=contactFade*contactFade*(3-2*contactFade);
          if(depth*fade<.0001)continue;
          skin(d,i,mat);
          const delta=-depth*fade,dx=inv[8]*delta,dy=inv[9]*delta,dz=inv[10]*delta;
          // Invert the blended skin matrix to express contact in bind coordinates.
          const a=m[0],b1=m[1],c=m[2],e=m[4],f=m[5],g=m[6],h=m[8],j=m[9],l=m[10];
          const A=f*l-g*j,Bb=c*j-b1*l,C=b1*g-c*f,D=g*h-e*l,E=a*l-c*h,F=c*e-a*g,G=e*j-f*h,H=b1*h-a*j,I=a*f-b1*e;
          const det=a*A+b1*D+c*G;if(Math.abs(det)<.00001)continue;
          d.out[k]+=(A*dx+Bb*dy+C*dz)/det;d.out[k+1]+=(D*dx+E*dy+F*dz)/det;d.out[k+2]+=(G*dx+H*dy+I*dz)/det;
        }
        d.mesh.updateVerticesData(VK.PositionKind,d.out,false,false);
      }
    }catch(error){failed=true;console.warn('Hair body collision disabled',prefix,error);}
  });
  return {get contacts(){return contacts;},dispose(){s.onBeforeRenderObservable.remove(observer);}};
}

function instantiateActor(container, actor, prefix, custom, longHair = false, fittedPartner = false, stature = 1, naturalStance = false, relaxedArms = false, groundedWalk = false, expressiveGait = false, plantedWalk = false) {
  const instance = container.instantiateModelsToScene(name => prefix + name, false, {doNotInstantiate: true});
  const mount = new B.TransformNode(prefix + 'mount', s);
  for (const node of instance.rootNodes) node.parent = mount;
  mount.computeWorldMatrix(true);
  for (const mesh of mount.getChildMeshes()) mesh.computeWorldMatrix(true);
  if(prefix==='player-'&&actor.metadata?.cleanWardrobe)for(const mesh of mount.getChildMeshes())if(mesh.material?.name?.startsWith('ClosetItem|'))mesh.setEnabled(false);
  const {min, max} = mount.getHierarchyBoundingVectors(true,m=>m.isEnabled());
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
  // Stance travels backward at the speed of the scene root. The swing is
  // solved from the ankle position, with pitch at heel contact and toe-off.
  const cleanGait=prefix==='player-'&&actor.metadata?.harleyDuplicate===true;
  const playerGait=prefix==='player-'&&(actor.metadata?.victoria===true||cleanGait);
  let naturalWalkSpeed=null;
  if(prefix==='third-'||actor.metadata?.harleyDuplicate===true||playerGait){
    const walk=clips.get('walk'),idle=clips.get('idle');
    const tracks=new Map((walk?.targetedAnimations||[]).map(t=>[t.target.name.slice(prefix.length)+':'+t.animation.targetProperty,t]));
    const neutralTracks=new Map((idle?.targetedAnimations||[]).map(t=>[t.target.name.slice(prefix.length)+':'+t.animation.targetProperty,t.animation.getKeys()[0]?.value]));
    const pelvis=tracks.get('Pelvis:position');
    const rot=name=>tracks.get(name+':rotationQuaternion');
    const legs=['R','L'].map((side,i)=>({side,phase:i*.5,thigh:rot('Thigh.'+side),shin:rot('Shin.'+side),foot:rot('Foot.'+side),arm:rot('UpperArm.'+side),forearm:rot('Forearm.'+side)}));
    if(pelvis&&legs.every(l=>l.thigh&&l.shin&&l.foot&&l.arm&&l.forearm)){
      const pk=pelvis.animation.getKeys(),first=pk[0].frame,last=pk[pk.length-1].frame,span=last-first;
      const base=(neutralTracks.get('Pelvis:position')||pelvis.target.position).clone();
      const stance=cleanGait?.61:playerGait?.612:.62,half=cleanGait?.325:playerGait?.386:.255,cycleSeconds=span/pelvis.animation.framePerSecond;
      const clamp=B.Scalar.Clamp,TAU=2*Math.PI;
      for(const leg of legs){
        const a=leg.shin.target.position,b=leg.foot.target.position;
        leg.l1=Math.hypot(a.y,a.z);leg.l2=Math.hypot(b.y,b.z);
        leg.a0=Math.atan2(a.z,-a.y);leg.b0=Math.atan2(b.z,-b.y);
        leg.down=-a.y-b.y;leg.forward=a.z+b.z;
      }
      if(span>0&&Number.isFinite(cycleSeconds)&&legs.every(l=>l.l1>.15&&l.l2>.15)){
        const samples=96,frame=i=>first+span*i/samples;
        function replaceTrack(track,values){
          const a=track.animation.clone();a.setKeys(values.map((value,i)=>({frame:frame(i),value})));track.animation=a;
        }
        const phaseOf=i=>i===samples?0:i/samples;
        const bob=p=>cleanGait?-.027-.006*Math.cos(2*TAU*p-.25):playerGait?-.047-.012*Math.cos(2*TAU*p-.25):-.024-.008*Math.cos(2*TAU*p);
        replaceTrack(pelvis,Array.from({length:samples+1},(_,i)=>{const p=phaseOf(i),v=base.clone();v.x+=(cleanGait?.004:playerGait?.012:.008)*Math.sin(TAU*p-.48);v.y+=bob(p);if(playerGait)v.z+=.009*Math.cos(2*TAU*p);return v}));
        function orient(name,pitch,twist=0,roll=0){
          const q=neutralTracks.get(name+':rotationQuaternion')||B.Quaternion.Identity();
          return q.multiply(B.Quaternion.FromEulerAngles(pitch,twist,roll)).normalize();
        }
        function swingZ(u){
          const m=-2*half/stance*(1-stance);
          return (2*u*u*u-3*u*u+1)*(-half)+(u*u*u-2*u*u+u)*m
            +(-2*u*u*u+3*u*u)*half+(u*u*u-u*u)*m;
        }
        for(const l of legs){
          const values={thigh:[],shin:[],foot:[],arm:[],forearm:[]};
          for(let i=0;i<=samples;i++){
            const p0=phaseOf(i),p=(p0+l.phase)%1,onGround=p<stance,u=clamp((p-stance)/(1-stance),0,1);
            const z=l.forward+(onGround?half-2*half*p/stance:swingZ(u));
            const lift=onGround?0:(cleanGait?.096:playerGait?.114:.112)*Math.sin(Math.PI*u)**2;
            const down=l.down+bob(p0)-lift,distance=clamp(Math.hypot(down,z),Math.abs(l.l1-l.l2)+.006,l.l1+l.l2-.008);
            const theta=Math.atan2(z,down);
            const geometricFlex=Math.acos(clamp((distance*distance-l.l1*l.l1-l.l2*l.l2)/(2*l.l1*l.l2),-1,1));
            // Explicit gait-phase knee articulation: extend at heel strike,
            // absorb weight, straighten in midstance, then flex in swing.
            const t=onGround?p/stance:u;
            const pulse=(x,lo,hi)=>x<=lo||x>=hi?0:Math.sin(Math.PI*(x-lo)/(hi-lo))**2;
            const phaseFlex=onGround
              ? .105+.24*pulse(t,0,.48)+.17*pulse(t,.70,1)
              : .105+1.02*pulse(t,0,1);
            const weight=onGround?.66:.66+.16*Math.sin(Math.PI*u)**2;
            const flex=playerGait?clamp(geometricFlex,.06,1.36):clamp(geometricFlex*(1-weight)+phaseFlex*weight,.075,1.27);
            // Keep the leg aimed at the existing foot path when bending the knee.
            const knee=theta+Math.atan2(l.l2*Math.sin(flex),l.l1+l.l2*Math.cos(flex));
            const lower=knee-flex;
            const a=l.a0-knee,b=l.b0-lower-a;
            const toe=playerGait?(onGround?.109*(1-clamp(p/(stance*.30),0,1))-.18*pulse(t,.56,1):
              -.15*(1-u)+.109*u+.116*Math.sin(TAU*u)):onGround?0:.10*Math.sin(TAU*u)*Math.sin(Math.PI*u)**2;
            const arm=cleanGait?.31*Math.cos(TAU*p+.12):playerGait?.29*Math.cos(TAU*p+.22):.32*Math.cos(TAU*p);
            const elbow=cleanGait?-.15-.07*Math.cos(TAU*p-.45):playerGait?-.125-.105*Math.cos(TAU*p-.65):-.16-.13*Math.cos(TAU*p-.55);
            const qx=v=>B.Quaternion.FromEulerAngles(v,0,0);
            values.thigh.push(qx(a));values.shin.push(qx(b));values.foot.push(cleanGait?qx(-a-b+toe).multiply(B.Quaternion.FromEulerAngles(0,l.side==='L'?.035:-.035,0)).normalize():qx(-a-b+toe));
            values.arm.push(orient('UpperArm.'+l.side,arm,0,(l.side==='R'?-1:1)*.015));
            values.forearm.push(orient('Forearm.'+l.side,elbow));
          }
          for(const name of Object.keys(values))replaceTrack(l[name],values[name]);
        }
        const spine=rot('Spine');
        if(spine)replaceTrack(spine,Array.from({length:samples+1},(_,i)=>{const p=phaseOf(i);return orient('Spine',.015*Math.cos(2*TAU*p)+(playerGait?.028:0),-.027*Math.sin(TAU*p),.005*Math.sin(TAU*p))}));
        if(playerGait){
          for(const [name,tilt,twist,roll] of [['Pelvis',.006,.025,.008],['Spine1',.008,-.018,-.005],['Neck',-.006,.009,-.003],['Head',-.005,.006,.002]]){
            const track=rot(name);
            if(track)replaceTrack(track,Array.from({length:samples+1},(_,i)=>{
              const p=phaseOf(i),a=TAU*p;
              return orient(name,tilt*Math.cos(2*a),twist*Math.sin(a),roll*Math.sin(a-.35));
            }));
          }
          const lowOffsets={Pelvis:0,Spine:.21,Spine1:.08,Neck:-.11,Head:-.07,
            'Thigh.L':-.35,'Thigh.R':-.35,'Shin.L':.62,'Shin.R':.62,'Foot.L':-.27,'Foot.R':-.27,
            'UpperArm.L':-.10,'UpperArm.R':-.10,'Forearm.L':-.14,'Forearm.R':-.14};
          for(const [state,source] of [['crouch',walk],['crouch-idle',idle]]){
            if(!source)continue;
            const group=new B.AnimationGroup(prefix+state,s);
            instance.animationGroups.push(group);
            for(const track of source.targetedAnimations){
              const name=track.target.name.slice(prefix.length);
              const animation=track.animation.clone();
              animation.setKeys(animation.getKeys().map(key=>{
                const value=key.value.clone();
                if(name==='Pelvis'&&animation.targetProperty==='position')value.y-=state==='crouch'?.115:.153;
                const offset=lowOffsets[name];
                return {...key,value:offset&&animation.targetProperty==='rotationQuaternion'?
                  value.multiply(B.Quaternion.FromEulerAngles(offset,0,0)).normalize():value};
              }));
              group.addTargetedAnimation(animation,track.target);
            }
            clips.set(state,group);
          }
        }
        naturalWalkSpeed=2*half*depth/(stance*cycleSeconds);
        console.info(prefix+' walk cycle',{cycleSeconds,referenceSpeed:naturalWalkSpeed,samples});
      }
    }
  }
  const chloeExpression = prefix==='player-'&&actor.metadata?.victoria===true;
  const face = mount.getChildMeshes().find(mesh => chloeExpression
    ? mesh.material?.name==='Victoria original full-detail clay sculpt'
    : ['Harley eye animation', 'Harley expression atlas'].includes(mesh.material?.name));
  const expressionAtlas = chloeExpression||face?.material?.name?.endsWith('expression atlas')===true;
  const faceMaterial = face?.material.clone(chloeExpression?face.material.name:prefix+'face');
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
  const barbaraEyes = prefix === 'barbara-' ? mount.getChildMeshes()
    .filter(mesh=>mesh.material?.name==='Barbara eyes')
    .map(mesh=>{
      const box=mesh.getBoundingInfo().boundingBox;
      return {mesh,center:(box.minimum.y+box.maximum.y)*.5,rest:mesh.position.y};
    }) : [];

  const barbaraGlasses=prefix==='barbara-'?mount.getChildMeshes()
    .filter(mesh=>/^Barbara glasses (frame|lenses)$/.test(mesh.material?.name||'')):[];
  for(const mesh of barbaraGlasses)mesh.isPickable=false;
  let maskWorn=false;
  function setMaskWorn(on){
    maskWorn=Boolean(on);
    for(const mesh of barbaraGlasses)mesh.setEnabled(!maskWorn);
  }
  let blinkProgress=0;
  const playing = new Map();let runtimeActive=true;
  const animateSecondary = secondaryMotion(instance, actor, prefix, longHair, fittedPartner, expressiveGait);
  const joints = new Map((instance.skeletons[0]?.bones || []).map(b => [b.name.replace(prefix, ''), b.getTransformNode()]));
  const footPlant = prefix!=='player-'&&plantedWalk&&naturalWalkSpeed===null ? plantWalkingFeet(s, actor, joints) : null;
  const coverage=fixedBaseClothing(mount,actor,prefix,stature,fittedPartner);
  const closetActive=prefix==='player-'&&actor.metadata?.harleyDuplicate===true;
  const closetFits=new Map(),closetChoice={top:'base',bottom:'base',shoes:'none',head:'bands'};
  let closetChange=0;
  function syncClosetCoverage(){if(closetActive){coverage.showGothamCoverage?.(!closetFits.has('top'),!closetFits.has('bottom'));coverage.showClosetAccessories?.(!closetFits.has('shoes'),closetChoice.head==='bands');}}
  // Fixed-step joint particles. Keep the pelvis and shoulder frames braced,
  // rebuild each bone orientation once from its saved pose, never accumulate twist.
  let rag=null;
  function beginRagdoll(impulse){
    if(rag)return true;
    const selected=[...joints].filter(([name,node])=>node&&/^(Pelvis|Spine[0-9]*|Chest|Neck|Head|Thigh\.[LR]|Shin\.[LR]|Foot\.[LR]|UpperArm\.[LR]|Forearm\.[LR]|Hand\.[LR]|Shoulder\.[LR]|Clavicle\.[LR])$/.test(name));
    const points=new Map(selected.map(([name,node])=>{node.computeWorldMatrix(true);const p=node.getAbsolutePosition().clone();
      return [node,{name,node,p,old:p.subtract(impulse.scale((/^(Head|Neck|Chest|Spine|Shoulder|UpperArm)/.test(name)?1.0:/^(Foot|Shin)/.test(name)?.15:.55)/90)).add(new B.Vector3(0,name==='Head'?.009:0,0)),rest:node.position.clone(),rotation:node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation)}];}));
    const byName=new Map([...points.values()].map(p=>[p.name,p]));
    const pelvis=byName.get('Pelvis'),feet=[byName.get('Foot.L'),byName.get('Foot.R')];
    if(!pelvis||feet.some(p=>!p)||points.size<10)return false;
    const links=[],children=new Map();
    function link(a,b,strength=1){if(a&&b){const length=B.Vector3.Distance(a.p,b.p);if(length>.001)links.push({a,b,length,strength});}}
    for(const q of points.values()){
      let parent=q.node.parent;while(parent&&!points.has(parent))parent=parent.parent;
      if(parent){const a=points.get(parent);link(a,q);if(!children.has(a))children.set(a,[]);children.get(a).push(q);}
    }
    // Braces keep ribcage/hips rigid enough to stop collapsing through themselves.
    for(const [a,b] of [['Thigh.L','Thigh.R'],['UpperArm.L','UpperArm.R'],['Shoulder.L','Shoulder.R'],['Thigh.L','Spine'],['Thigh.R','Spine'],['UpperArm.L','Neck'],['UpperArm.R','Neck']])link(byName.get(a),byName.get(b),.85);
    const limits=[];
    for(const side of ['L','R'])for(const names of [['Thigh','Shin','Foot'],['UpperArm','Forearm','Hand']]){
      const a=byName.get(names[0]+'.'+side),b=byName.get(names[1]+'.'+side),d=byName.get(names[2]+'.'+side);if(!a||!b||!d)continue;
      const l1=B.Vector3.Distance(a.p,b.p),l2=B.Vector3.Distance(b.p,d.p);
      limits.push({a,b:d,min:Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(names[0]==='Thigh'?2.48:2.65)),max:(l1+l2)*.999});
    }
    const ordered=[...points.values()].sort((a,b)=>{const depth=q=>{let d=0,n=q.node;while(n.parent){d++;n=n.parent;}return d;};return depth(a)-depth(b);});
    for(const group of playing.keys())group.stop();playing.clear();
    rag={points,byName,links,limits,children,ordered,pelvis,feet,acc:0,quiet:0,sleeping:false,grip:null};
    return true;
  }
  function updateRagdoll(dt,ground,grabs,canMove){
    if(!rag)return false;
    const {points,links,limits,children,ordered,pelvis,feet}=rag;
    if(grabs){rag.sleeping=false;rag.quiet=0;}else if(rag.sleeping)return true;
    const groundCache=new Map(),wallCache=new Map();
    const floorAt=(x,z)=>{const key=Math.round(x*8)+':'+Math.round(z*8);if(!groundCache.has(key))groundCache.set(key,ground(x,z));return groundCache.get(key);};
    const wallAt=(x,z,y)=>{if(!canMove)return true;const key=Math.round(x*8)+':'+Math.round(z*8)+':'+Math.round(y*4);if(!wallCache.has(key))wallCache.set(key,canMove(x,z,y));return wallCache.get(key);};
    const step=1/90;rag.acc=Math.min(.10,rag.acc+dt);
    if(grabs&&!rag.grip)rag.grip=feet.map(q=>q.p.clone());if(!grabs)rag.grip=null;
    function satisfy(a,b,length,strength){
      const dx=b.p.x-a.p.x,dy=b.p.y-a.p.y,dz=b.p.z-a.p.z,len=Math.sqrt(dx*dx+dy*dy+dz*dz);if(len<1e-6)return;
      const w=(len-length)/len*.5*strength;a.p.x+=dx*w;a.p.y+=dy*w;a.p.z+=dz*w;b.p.x-=dx*w;b.p.y-=dy*w;b.p.z-=dz*w;
    }
    function groundContact(q){
      const radius=q.name==='Head'?.135:q.name==='Pelvis'||q.name.startsWith('Spine')?.12:q.name.startsWith('Foot')?.065:.052;
      const level=floorAt(q.p.x,q.p.z)+radius;
      if(q.p.y<level){q.p.y=level;q.old.x+=(q.p.x-q.old.x)*.49;q.old.z+=(q.p.z-q.old.z)*.49;q.old.y=level;}
    }
    while(rag.acc>=step){
      rag.acc-=step;
      for(const q of points.values()){
        let vx=(q.p.x-q.old.x)*.98,vy=(q.p.y-q.old.y)*.98,vz=(q.p.z-q.old.z)*.98;
        const speed=Math.sqrt(vx*vx+vy*vy+vz*vz);if(speed>.105){const w=.105/speed;vx*=w;vy*=w;vz*=w;}
        q.old.copyFrom(q.p);q.p.x+=vx;q.p.y+=vy-9.81*step*step;q.p.z+=vz;
      }
      if(grabs)for(let i=0;i<2;i++){
        const goal=grabs[i],anchor=rag.grip[i];if(!goal)continue;const dx=goal.x-anchor.x,dy=goal.y-anchor.y,dz=goal.z-anchor.z,len=Math.hypot(dx,dy,dz),w=Math.min(1,step*3.2/Math.max(.001,len));anchor.x+=dx*w;anchor.y+=dy*w;anchor.z+=dz*w;
      }
      for(let iter=0;iter<8;iter++){
        for(const {a,b,length,strength} of links)satisfy(a,b,length,strength);
        for(const {a,b,min,max} of limits){const d=B.Vector3.Distance(a.p,b.p);if(d<min)satisfy(a,b,min,.75);else if(d>max)satisfy(a,b,max,.75);}
        for(const q of points.values())groundContact(q);
        if(grabs)for(let i=0;i<2;i++){const q=feet[i],goal=rag.grip[i];q.p.x+=(goal.x-q.p.x)*.34;q.p.y+=(goal.y-q.p.y)*.34;q.p.z+=(goal.z-q.p.z)*.34;}
      }
      // Don't allow the torso to be dragged through a wall. Contacts retain the last legal horizontal position.
      for(const q of points.values())if(/^(Pelvis|Spine|Chest|Head|Foot)/.test(q.name)){
        if(!wallAt(q.p.x,q.p.z,q.p.y)){q.p.x=q.old.x;q.p.z=q.old.z;}groundContact(q);
      }
    }
    if(!grabs){let speed=0;for(const q of points.values())speed=Math.max(speed,B.Vector3.DistanceSquared(q.p,q.old));rag.quiet=speed<.000012?rag.quiet+dt:0;if(rag.quiet>1.15)rag.sleeping=true;}
    // Reconstruct in hierarchy order, resetting to the captured pose before
    // applying absolute orientation corrections. No repeated rotations on pelvis.
    actor.position.set(pelvis.p.x,floorAt(pelvis.p.x,pelvis.p.z),pelvis.p.z);
    for(const q of ordered){q.node.position.copyFrom(q.rest);q.node.rotationQuaternion=q.rotation.clone();}
    if(pelvis.node.parent){const inv=pelvis.node.parent.computeWorldMatrix(true).clone().invert();pelvis.node.position.copyFrom(B.Vector3.TransformCoordinates(pelvis.p,inv));}
    const direction=(node,child,inverse)=>{node.computeWorldMatrix(true);child.computeWorldMatrix(true);return B.Vector3.TransformNormal(child.getAbsolutePosition().subtract(node.getAbsolutePosition()),inverse).normalize();};
    const rotate=(node,a,b)=>{const dot=B.Scalar.Clamp(B.Vector3.Dot(a,b),-1,1),axis=B.Vector3.Cross(a,b);if(axis.lengthSquared()<1e-8){if(dot>0)return;axis.copyFrom(B.Vector3.Cross(a,Math.abs(a.y)<.9?B.Vector3.Up():B.Vector3.Right()));}node.rotationQuaternion=B.Quaternion.RotationAxis(axis.normalize(),Math.acos(dot)).multiply(node.rotationQuaternion).normalize();node.computeWorldMatrix(true);};
    for(const q of ordered){
      const list=children.get(q);if(!list?.length)continue;
      const node=q.node,inv=node.parent?.computeWorldMatrix(true).clone().invert()??B.Matrix.Identity();
      const primary=list.find(p=>/^(Spine|Chest|Neck|Head)/.test(p.name))??list[0];
      const target=B.Vector3.TransformNormal(primary.p.subtract(q.p),inv).normalize();
      rotate(node,direction(node,primary.node,inv),target);
      const secondary=list.find(p=>p!==primary);
      if(secondary){
        const project=v=>v.subtract(target.scale(B.Vector3.Dot(v,target))).normalize();
        const a=project(direction(node,secondary.node,inv)),b=project(B.Vector3.TransformNormal(secondary.p.subtract(q.p),inv).normalize());
        if(a.lengthSquared()>.5&&b.lengthSquared()>.5){const angle=Math.atan2(B.Vector3.Dot(B.Vector3.Cross(a,b),target),B.Vector3.Dot(a,b));node.rotationQuaternion=B.Quaternion.RotationAxis(target,angle).multiply(node.rotationQuaternion).normalize();node.computeWorldMatrix(true);}
      }
    }
    return true;
  }
  function endRagdoll(){if(!rag)return;for(const q of rag.ordered){q.node.position.copyFrom(q.rest);q.node.rotationQuaternion=q.rotation.clone();}rag=null;}
  const chloe=prefix==='player-'&&actor.metadata?.victoria===true;
  const hairCollision=(!chloe||(globalThis.__chloeHairReviewMode||'baseline')==='baseline')?createBackHairCollision(mount,prefix):null;
  return {
    beginRagdoll,updateRagdoll,endRagdoll,ragdollFeet(){return rag?.feet.map(q=>{q.node.computeWorldMatrix(true);return q.node.getAbsolutePosition().clone();})??null;},
    setCoverage(on){coverage.set(on);},
    setModelTest(on){coverage.setModelTest?.(on);},
    setMaskWorn(on){setMaskWorn(on);},
    get maskWorn(){return maskWorn;},
    get glassesCount(){return barbaraGlasses.length;},
    coverageCount:coverage.count,
    showGothamCoverage(top,shorts) { if(closetActive)coverage.showGothamCoverage?.(top&&!closetFits.has('top'),shorts&&!closetFits.has('bottom'));else coverage.showGothamCoverage?.(top,shorts); },
    get closetOutfit(){return closetActive?{...closetChoice}:null;},
    async setClosetItem(slot,id){
      if(!closetActive||!Object.hasOwn(closetChoice,slot))return false;
      const token=++closetChange;
      if(slot==='head'){if(id!=='bands'&&id!=='none')return false;closetChoice.head=id;syncClosetCoverage();return true;}
      const empty=slot==='shoes'?'none':'base';
      if(id===empty){closetFits.get(slot)?.dispose();closetFits.delete(slot);closetChoice[slot]=id;syncClosetCoverage();return true;}
      const catalogSlot={top:'shirt',bottom:'pants',shoes:'shoes'}[slot];
      const item=typeof GOTHAM_WARDROBE!=='undefined'?GOTHAM_WARDROBE.flatMap(g=>g.items).find(it=>it.id===id&&it.slot===catalogSlot&&it.shape!=='platform'):null;
      if(!item)return false;
      try{await loadGothamFits([item]);if(token!==closetChange)return false;
        const fit=buildGothamFit(B,s,mount,actor,stature,item);if(!fit?.count){fit?.dispose();return false;}
        closetFits.get(slot)?.dispose();closetFits.set(slot,fit);closetChoice[slot]=id;fit.update(this);syncClosetCoverage();return true;
      }catch(e){console.warn('Closet item could not fit',id,e);return false;}
    },
    get outfitLocked(){return false;},
    fitGotham(item) { return this.outfitLocked?null:buildGothamFit(B,s,mount,actor,stature,item); },
    get hairCollisionContacts(){return hairCollision?.contacts||0;},
    walkSpeed: naturalWalkSpeed ?? (custom ? 1.17 : 0.66),
    joint(name) { return joints.get(name); },
    openHand(side,weight) { animateSecondary.openHand?.(side,weight); },
    closeHand(side,weight) { animateSecondary.closeHand?.(side,weight); },
    chestCenters() { return animateSecondary.chestCenters?.() || []; },
    impactState(name,side) {return animateSecondary.impactState?.(name,side) || null;},
    kick(name, side, impulse) { return animateSecondary.kick?.(name, side, impulse) || false; },
    setRuntimeActive(active){if(runtimeActive===active)return;runtimeActive=active;for(const clip of playing.keys()){if(active)clip.restart?.();else clip.pause?.();}},
    pose(state, dt = .05, cadence = 1) {
      if(!runtimeActive)return;
      if(closetActive)for(const fit of closetFits.values())fit.update(this);
      if(barbaraGlasses.length && typeof actor.metadata?.maskWorn==='boolean' && actor.metadata.maskWorn!==maskWorn)setMaskWorn(actor.metadata.maskWorn);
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
      if(barbaraEyes.length && dt>0){
        blinkIn-=dt;
        if(blinkIn<=0 && !blinkProgress) blinkProgress=.001;
        if(blinkProgress){
          blinkProgress+=Math.min(dt,.05);
          const closeness=blinkProgress<.065 ? blinkProgress/.065 : Math.max(0,1-(blinkProgress-.065)/.13);
          const scale=Math.max(.025,1-closeness);
          for(const {mesh,center,rest} of barbaraEyes){
            mesh.scaling.y=scale;
            mesh.position.y=rest+center*(1-scale);
          }
          if(blinkProgress>=.195){
            blinkProgress=0;
            blinkIn=2.5+Math.random()*2.45;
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
      next.speedRatio += (cadence - next.speedRatio) * (1 - Math.exp(-dt * (playerGait&&state==='walk'?17:naturalWalkSpeed!==null&&state==='walk'?4:10)));
      for (const [clip, oldWeight] of playing) {
        const rate = state==='hug' || clip.name.endsWith('hug') ? 3.7 : naturalWalkSpeed!==null ? 4.2 : 7;
        const weight = clip === next ? Math.min(1, oldWeight + dt*rate) : Math.max(0, oldWeight - dt*rate);
        clip.setWeightForAllAnimatables(weight);
        if (weight > 0) playing.set(clip, weight);
        else { clip.stop(); playing.delete(clip); }
      }
    },
    dispose() {
      ++closetChange;for(const fit of closetFits.values())fit.dispose();closetFits.clear();
      footPlant?.dispose();
      hairCollision?.dispose();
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

// .197: share Harley's current body mesh, but retain Ivy's original head and hair.
function buildIvySharedBody(ivyBuffer,donorBuffer){
  const {json:j,bin:old}=readRigGLB(ivyBuffer),{json:d,bin:donor}=readRigGLB(donorBuffer);
  const body=d.meshes[0].primitives.find(p=>d.materials[p.material]?.name==='Fitted body skin');
  const oldParts=j.meshes[0].primitives,skin=j.skins[0],ds=d.skins[0];
  const skinName=p=>j.materials[p.material]?.name;
  const oldBody=oldParts.filter(p=>skinName(p)==='Fitted body skin');
  const head=oldParts.filter(p=>skinName(p)!=='Fitted body skin');
  if(!body||!oldBody.length||!head.length||!skin||!ds)throw Error('Shared body inputs missing');
  function unpack(json,bytes,id){
    const a=json.accessors[id],v=json.bufferViews[a.bufferView],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType];
    if(!width||!size||a.sparse)throw Error('Unsupported shared body accessor');
    const out=new Uint8Array(a.count*width*size),start=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||width*size;
    for(let i=0;i<a.count;i++)out.set(bytes.subarray(start+i*stride,start+i*stride+width*size),i*width*size);
    return {a,out};
  }
  const chunks=[{at:0,bytes:old}];let end=old.length;
  function add(a,bytes){
    end=(end+3)&~3;const at=end;end+=bytes.length;chunks.push({at,bytes});
    const v=j.bufferViews.push({buffer:0,byteOffset:at,byteLength:bytes.length})-1;
    return j.accessors.push({...a,bufferView:v,byteOffset:0})-1;
  }
  const data={};for(const [name,id] of Object.entries(body.attributes))if(name!=='TEXCOORD_0')data[name]=unpack(d,donor,id);
  const p=new Float32Array(data.POSITION.out.buffer),colors=new Float32Array(data.COLOR_0.out.buffer);
  const donorNames=ds.joints.map(i=>d.nodes[i].name),names=skin.joints.map(i=>j.nodes[i].name),map=donorNames.map(n=>names.indexOf(n));
  if(map.some(i=>i<0))throw Error('Ivy missing shared body bones');
  const J=data.JOINTS_0.a.componentType===5121?new Uint8Array(data.JOINTS_0.out.buffer):new Uint16Array(data.JOINTS_0.out.buffer);
  for(let i=0;i<J.length;i++)J[i]=map[J[i]];
  const median=a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
  const neck=head.find(p=>skinName(p)==='Warm olive skin'&&p.attributes.COLOR_0!==undefined);
  if(!neck)throw Error('Ivy skin reference missing');
  const ref=new Float32Array(unpack(j,old,neck.attributes.COLOR_0).out.buffer);
  const cw=data.COLOR_0.a.type==='VEC4'?4:3;
  const target=[0,1,2].map(k=>median(Array.from({length:ref.length/3},(_,i)=>ref[i*3+k])));
  const base=[0,1,2].map(k=>median(Array.from({length:colors.length/cw},(_,i)=>colors[i*cw+k])));
  for(let i=0;i<colors.length;i+=cw)for(let k=0;k<3;k++)colors[i+k]=Math.max(0,Math.min(1,colors[i+k]*target[k]/Math.max(.01,base[k])));
  // Match the donor neck opening to the original Ivy neckline. No head geometry changes.
  const points=[];for(const h of head){if(/hair|waves/i.test(skinName(h)))continue;
    const v=new Float32Array(unpack(j,old,h.attributes.POSITION).out.buffer);
    for(let i=0;i<v.length;i+=3)if(Math.abs(v[i+1]-.543)<.001)points.push([v[i],v[i+2]]);
  }
  const rim=[];for(let i=0;i<p.length;i+=3)if(Math.abs(p[i+1]-.543)<.001)rim.push([p[i],p[i+2]]);
  function frame(a){const lo=[0,1].map(k=>Math.min(...a.map(v=>v[k]))),hi=[0,1].map(k=>Math.max(...a.map(v=>v[k])));return {c:lo.map((v,k)=>(v+hi[k])/2),r:lo.map((v,k)=>(hi[k]-v)/2)};}
  if(points.length<8||rim.length<8)throw Error('Shared body neckline missing');
  const from=frame(rim),to=frame(points),smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const normal=new Float32Array(data.NORMAL.out.buffer);
  for(let i=0;i<p.length;i+=3){
    const f=smooth((p[i+1]-.49)/.053);
    if(!f||Math.abs(p[i])>.12)continue;
    const sx=1+f*(to.r[0]/from.r[0]-1),sz=1+f*(to.r[1]/from.r[1]-1);
    p[i]=from.c[0]+(p[i]-from.c[0])*sx+f*(to.c[0]-from.c[0]);
    p[i+2]=from.c[1]+(p[i+2]-from.c[1])*sz+f*(to.c[1]-from.c[1]);
    const n=[normal[i]/sx,normal[i+1],normal[i+2]/sz],l=Math.hypot(...n)||1;
    normal.set(n.map(x=>x/l),i);
  }
  data.POSITION.a={...data.POSITION.a,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(let i=0;i<p.length;i++) {const k=i%3;data.POSITION.a.min[k]=Math.min(data.POSITION.a.min[k],p[i]);data.POSITION.a.max[k]=Math.max(data.POSITION.a.max[k],p[i]);}
  // Copy the donor bind pose for body bones while leaving Ivy head/hair world positions unchanged.
  function world(json){const parents=new Map(),cache=new Map();json.nodes.forEach((n,i)=>(n.children||[]).forEach(k=>parents.set(k,i)));
    function at(i){if(cache.has(i))return cache.get(i);const a=json.nodes[i].translation||[0,0,0],b=parents.has(i)?at(parents.get(i)):[0,0,0],v=a.map((x,k)=>x+b[k]);cache.set(i,v);return v;}
    json.nodes.forEach((_,i)=>at(i));return {parents,cache};
  }
  const iw=world(j),dw=world(d),desired=new Map(iw.cache);
  for(let i=0;i<names.length;i++)if(!/^(Head|Hair)/.test(names[i]))desired.set(skin.joints[i],dw.cache.get(ds.joints[donorNames.indexOf(names[i])]));
  const ib=unpack(j,old,skin.inverseBindMatrices),di=unpack(d,donor,ds.inverseBindMatrices);
  const matrices=new Float32Array(ib.out.buffer),dm=new Float32Array(di.out.buffer);
  for(let i=0;i<names.length;i++){
    const node=skin.joints[i],v=desired.get(node),parent=desired.get(iw.parents.get(node))||[0,0,0];
    j.nodes[node].translation=v.map((x,k)=>x-parent[k]);
    if(!/^(Head|Hair)/.test(names[i])){const q=donorNames.indexOf(names[i]);matrices.set(dm.subarray(q*16,q*16+16),i*16);}
  }
  delete ib.a.min;delete ib.a.max;skin.inverseBindMatrices=add(ib.a,ib.out);
  const attributes={};for(const [name,o] of Object.entries(data))attributes[name]=add(o.a,o.out);
  const index=unpack(d,donor,body.indices);
  j.meshes[0].primitives=[...head,{material:oldBody[0].material,attributes,indices:add(index.a,index.out)}];
  j.extras={...j.extras,sharedHarleyBody:197,trellisBody:1,petiteStature:.945};
  const bin=new Uint8Array(end);for(const c of chunks)bin.set(c.bytes,c.at);j.buffers[0].byteLength=end;
  console.info('Ivy shared Harley body 197',{vertices:p.length/3,headParts:head.length,removedBodyParts:oldBody.length,skinTone:target});
  return encodeRigGLB(j,bin).buffer;
}

async function loadIvyPartner(buffer,persist=true){
  if(!activeCharacters?.replacePartner||!harleyRigURL){statusLine.textContent='Wait for Harley to finish loading, then import Ivy';return;}
  const token=++partnerImportToken, owner=activeCharacters;
  let container=null,character=null,objectURL=null;
  try{
    statusLine.textContent='Fitting Ivy · loading shared animations…';
    const response=await fetch(harleyRigURL);if(!response.ok)throw Error('Harley animation source unavailable');
    if (earlierIvyAssets.has(await rigDigest(buffer))) buffer = await loadRigAsset(ivyAsset);
    const rig=await response.arrayBuffer();
    let donorBuffer=null;
    try{donorBuffer=await savedPartner('get',null,'harley-v2');}catch(e){console.warn('Shared body cache unavailable',e);}
    if(!donorBuffer||previousHarleyDefaults.has(await rigDigest(donorBuffer)))donorBuffer=await loadRigAsset(harleyV2Asset);
    const donor=smoothHarleyTorso(await currentHarleySculpt(donorBuffer,rig));
    const shared=buildIvySharedBody(refinePartnerRig(buffer,'ivy'),donor);
    const fitted=attachHarleyClips(shared,rig);
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    objectURL=URL.createObjectURL(new Blob([fitted],{type:'model/gltf-binary'}));
    container=await B.SceneLoader.LoadAssetContainerAsync('',objectURL,s,null,'.glb');
    if(token!==partnerImportToken||owner!==activeCharacters)return;
    if(!container.skeletons.length||container.animationGroups.length<3)throw Error('Fitted rig or animation clips failed to load');
    const stature=readRigGLB(buffer).json.extras?.petiteStature===.945 ? .945 : 1;
    character=instantiateActor(container,actors[1],'npc-',false,true,true,stature);
    if(!character.joint('Hand.R')||!character.joint('Head')||!character.joint('HairTip.L'))throw Error('Fitted joints did not bind');
    owner.replacePartner(character,container,['npc-',false,true,true,stature]);
    character=null;container=null;
    statusLine.textContent=(actors[0].metadata?.harleyDuplicate?'Harley (player)':'Chloe (player)')+' + Ivy ready · shared mechanics';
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
      instances.push(i ? instantiateActor(container, actors[i], 'npc-', custom) : victoriaPlaceholder(actors[i]));
    }
    activeCharacters?.dispose();
    for (const v of visuals) {
      for (const part of v.parts) part.dispose();
      for (const limb of v.limbs) limb.dispose();
    }
    visuals = instances.map(character => ({parts: [], limbs: [], character}));
    const owned = container;
    let partnerContainer=null,playerContainer=null,thirdContainer=null,thirdCharacter=null,barbaraContainer=null,barbaraCharacter=null,cityIvySpec=null,cityBarbaraSpec=null,thirdSpec=null,labActive=true;
    activeCharacters = {
      usesAsset(asset){return !!asset&&[owned,partnerContainer,playerContainer,thirdContainer,barbaraContainer].includes(asset);},
      saleActor(root,index){
        if(!thirdContainer||!thirdSpec)return null;
        root.metadata={ambientCitizen:true,harleyDuplicate:true,auctionColor:[[.43,.035,.13],[.015,.39,.37],[.34,.10,.55],[.78,.30,.06],[.035,.16,.45],[.53,.05,.26]][index]};
        return instantiateActor(thirdContainer,root,'player-',...thirdSpec.slice(1));
      },
      cityActor(root,kind){const asset=kind==='Barbara'?barbaraContainer:partnerContainer,spec=kind==='Barbara'?cityBarbaraSpec:cityIvySpec;if(!asset||!spec)return null;return instantiateActor(asset,root,...spec);},
      replaceThird(character,asset,spec){thirdSpec=spec;
        const old=thirdCharacter,oldAsset=thirdContainer;
        if(actors.length===2){actors.push(thirdRoot);fighters.push(makeFighter(thirdRoot,2));}
        else {clearWet(fighters[2]);}
        thirdCharacter=character;thirdContainer=asset;visuals[2]={parts:[],limbs:[],character};thirdRoot.setEnabled(true);character.pose('idle');
        old?.dispose();if(oldAsset&&oldAsset!==asset&&oldAsset!==playerContainer)oldAsset.dispose();if(onIslandOne)this.setLabActive(false);
      },
      replaceBarbara(character,asset,spec){cityBarbaraSpec=spec;
        const old=barbaraCharacter,oldAsset=barbaraContainer;
        if(actors.length===3){actors.push(barbaraRoot);fighters.push(makeFighter(barbaraRoot,3));}else if(actors.length!==4)throw Error('Barbara requires the existing cast');
        if(old)clearWet(fighters[3]);
        barbaraCharacter=character;barbaraContainer=asset;visuals[3]={parts:[],limbs:[],character};barbaraRoot.setEnabled(true);character.pose('idle');old?.dispose();oldAsset?.dispose();if(onIslandOne)this.setLabActive(false);
      },
      removeBarbara(){
        if(actors[3]===barbaraRoot){const f=fighters[3];if(f.pick){f.pick.g.reserved=null;f.pick=null;}dropGun(f);clearWet(f);fighters.pop();actors.pop();visuals.pop();}
        if(npc===barbaraRoot)npc=actors[1];barbaraRoot.setEnabled(false);barbaraCharacter?.dispose();barbaraContainer?.dispose();barbaraCharacter=null;barbaraContainer=null;
      },
      removeThird(){
        this.removeBarbara();
        if(actors.length>2){const f=fighters[2];if(f.pick){f.pick.g.reserved=null;f.pick=null;}dropGun(f);clearWet(f);fighters.pop();actors.pop();visuals.pop();}
        if(npc===thirdRoot)npc=actors[1];thirdRoot.setEnabled(false);thirdCharacter?.dispose();if(thirdContainer&&thirdContainer!==playerContainer)thirdContainer.dispose();thirdCharacter=null;thirdContainer=null;thirdSpec=null;
      },
      replacePlayer(character,asset){
        const old=instances[0],oldAsset=playerContainer;
        instances[0]=character;playerContainer=asset;visuals[0]={parts:[],limbs:[],character};character.pose('idle');
        old?.dispose();if(oldAsset&&oldAsset!==asset&&oldAsset!==thirdContainer)oldAsset.dispose();
      },
      resetPlayer(){void restoreHarleyCandidate();},
      replacePartner(character,asset,spec){cityIvySpec=spec;
        const old=instances[1],oldAsset=partnerContainer;
        instances[1]=character;partnerContainer=asset;
        visuals[1]={parts:[],limbs:[],character};character.pose('idle');
        old?.dispose();oldAsset?.dispose();if(onIslandOne)this.setLabActive(false);
      },
      setLabActive(on){
        // Keep only the asset templates while exploring. Do not retain the hidden cloned skeletal rigs, clothing fits or dynamic hair buffers.
        if(!on){if(!labActive&&!visuals.slice(1).some(v=>v?.character))return;labActive=false;
          for(let n=1;n<actors.length;n++){const f=fighters[n];if(f){if(f.pick){f.pick.g.reserved=null;f.pick=null;}dropGun(f);clearWet(f);f.down=0;f.groundOffset=0;}const char=visuals[n]?.character;if(char){char.dispose();visuals[n]={parts:[],limbs:[],character:null};}actors[n].setEnabled(false);}
          instances[1]=null;thirdCharacter=null;barbaraCharacter=null;return;
        }
        if(labActive)return;labActive=true;
        for(let n=1;n<actors.length;n++){if(visuals[n]?.character)continue;
          const asset=n===1?(partnerContainer||owned):n===2?thirdContainer:barbaraContainer;
          const spec=n===1?(cityIvySpec||['npc-',custom]):n===2?thirdSpec:cityBarbaraSpec;
          if(!asset||!spec)continue;try{actors[n].setEnabled(true);const char=instantiateActor(asset,actors[n],...spec);char.setModelTest?.(game2ModelTest);visuals[n]={parts:[],limbs:[],character:char};char.pose('idle');if(n===1)instances[1]=char;else if(n===2)thirdCharacter=char;else barbaraCharacter=char;}catch(error){console.warn('Lab rig restore',error);}
        }
      },
      dispose(){this.removeThird();instances.forEach(i=>i?.dispose());partnerContainer?.dispose();playerContainer?.dispose();owned.dispose();}
    };
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = 'Chloe · loading character setup';
    if(!custom){partnerRestoreStarted=false;partnerImportToken=0;void (async()=>{if(token===requestId)await restoreIvy().then(restoreHarleyCandidate);})();}
  } catch (error) {
    instances.forEach(i => i?.dispose());
    if (token === requestId) statusLine.textContent = 'Character could not load · ' + error.message;
  } finally {
    container?.dispose();
    if (custom) URL.revokeObjectURL(url);
  }
}
document.getElementById('file').onchange = event => {
  const file = event.target.files[0];
  if(file)void importVictoria(file);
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

// Mild volume-preserving upper torso surface cleanup, applied only to
// Harley's display copy; the donor asset, skinning and animation stay intact.
function smoothHarleyTorso(buffer){
  const {json:j,bin:source}=readRigGLB(buffer);
  const p=j.meshes?.[0]?.primitives.find(p=>j.materials?.[p.material]?.name==='Fitted body skin');
  if(!p||p.indices===undefined)return buffer;
  const a=j.accessors[p.attributes.POSITION],n=j.accessors[p.attributes.NORMAL],ix=j.accessors[p.indices];
  if(!a||!n||a.componentType!==5126||n.componentType!==5126||a.count!==n.count||a.sparse||n.sparse||ix.sparse)return buffer;
  const bin=source.slice(),dv=new DataView(bin.buffer);
  function reader(a,width){
    const v=j.bufferViews[a.bufferView],sz={5121:1,5123:2,5125:4,5126:4}[a.componentType],base=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||width*sz;
    return {get(i,k=0){const q=base+i*stride+k*sz;return a.componentType===5126?dv.getFloat32(q,true):a.componentType===5125?dv.getUint32(q,true):a.componentType===5123?dv.getUint16(q,true):dv.getUint8(q);},set(i,k,x){dv.setFloat32(base+i*stride+k*sz,x,true);}};
  }
  const P=reader(a,3),N=reader(n,3),I=reader(ix,1),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  const map=new Map(),unique=[],members=[],ids=new Uint32Array(a.count);
  for(let i=0;i<a.count;i++){
    const v=[P.get(i,0),P.get(i,1),P.get(i,2)],key=v.map(x=>Math.round(x*1e6)).join(':');
    if(!map.has(key)){map.set(key,unique.length);unique.push(v);members.push([]);}
    ids[i]=map.get(key);members[ids[i]].push(i);
  }
  const neighbors=unique.map(()=>new Set()),faces=[];
  for(let i=0;i+2<ix.count;i+=3){
    const f=[ids[I.get(i)],ids[I.get(i+1)],ids[I.get(i+2)]];
    if(new Set(f).size!==3)continue;
    faces.push(f);
    for(let k=0;k<3;k++){neighbors[f[k]].add(f[(k+1)%3]);neighbors[f[k]].add(f[(k+2)%3]);}
  }
  // Regional surface fairing. The mesh and its existing rig stay independent.
  // Joint influence gates keep neighbouring limbs and fine details separate.
  const band=(v,lo,hi,fade)=>smooth((v-lo)/fade)*smooth((hi-v)/fade);
  const baseMask=unique.map(([x,y])=>smooth((y-.20)/.07)*smooth((.49-y)/.07)*smooth((.19-Math.abs(x-.009))/.055));
  const ja=j.accessors[p.attributes.JOINTS_0],wa=j.accessors[p.attributes.WEIGHTS_0];
  const J=ja&&reader(ja,4),W=wa&&reader(wa,4);
  const names=j.skins?.[0]?.joints.map(i=>j.nodes[i].name)||[];
  const influence=(i,rx)=>{
    if(!J||!W)return 0;
    let sum=0;
    for(const v of members[i])for(let k=0;k<4;k++)if(rx.test(names[J.get(v,k)]||''))sum+=W.get(v,k)/members[i].length;
    return smooth((sum-.15)/.55);
  };
  const bakedPosterior=[152,153,154,155,156,157,162,176,184,185,186,187].includes(j.extras?.posteriorFairingRevision);
  if(j.extras?.posteriorFairingRevision>=156&&J&&W&&wa.componentType===5126){
    const jv=j.bufferViews[ja.bufferView],jb=(jv.byteOffset||0)+(ja.byteOffset||0),js=jv.byteStride||4*({5121:1,5123:2,5125:4}[ja.componentType]||0);
    const jw=(i,k,v)=>{const sz={5121:1,5123:2,5125:4}[ja.componentType];const p=jb+i*js+k*sz;if(sz===1)dv.setUint8(p,v);else if(sz===2)dv.setUint16(p,v,true);else if(sz===4)dv.setUint32(p,v,true)};
    for(let i=0;i<unique.length;i++){
      const [x,y]=unique[i];if(members[i].length<2||y<.32||y>.55||Math.abs(x+.008)<.085||Math.abs(x+.008)>.29)continue;
      if(!js)continue;
      const sum=new Map();
      for(const v of members[i])for(let k=0;k<4;k++){const joint=J.get(v,k);sum.set(joint,(sum.get(joint)||0)+W.get(v,k))}
      const ranked=[...sum].filter(e=>e[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,4),total=ranked.reduce((a,b)=>a+b[1],0);
      if(total<=0)continue;
      for(const v of members[i])for(let k=0;k<4;k++){jw(v,k,ranked[k]?.[0]||0);W.set(v,k,(ranked[k]?.[1]||0)/total)}
    }
  }
  // 187: welded groups receive identical normalized joint weights.
  // Pin attachment rims and avoid cross-limb influences.
  if(j.extras?.posteriorFairingRevision>=186&&J&&W&&wa.componentType===5126){
    const totals=unique.map((_,i)=>{
      const sum=new Map();for(const v of members[i])for(let k=0;k<4;k++){const id=J.get(v,k),w=W.get(v,k);if(w>0)sum.set(id,(sum.get(id)||0)+w/members[i].length);}return sum;
    });
    const edges=new Map(),rim=new Set();
    for(const f of faces)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;edges.set(key,(edges.get(key)||0)+1);}
    for(const [key,count] of edges)if(count===1)for(const i of key.split(':'))rim.add(Number(i));
    const jv=j.bufferViews[ja.bufferView],jb=(jv.byteOffset||0)+(ja.byteOffset||0),sz={5121:1,5123:2,5125:4}[ja.componentType],js=jv.byteStride||4*sz;
    function writeJoint(i,k,id){const p=jb+i*js+k*sz;if(sz===1)dv.setUint8(p,id);else if(sz===2)dv.setUint16(p,id,true);else if(sz===4)dv.setUint32(p,id,true);}
    let count=0,welded=0,maxWeightError=0;
    if(sz)for(let i=0;i<unique.length;i++){
      const [x,y]=unique[i],a=Math.abs(x+.008);
      const knee=band(y,-.65,-.42,.045)*influence(i,/^(Thigh|Shin)/),elbow=band(y,.20,.37,.05)*influence(i,/^(UpperArm|Forearm)/),wrist=band(y,-.07,.17,.05)*influence(i,/^(Forearm|Hand)/)*smooth((a-.23)/.06),ankle=band(y,-.92,-.72,.045)*influence(i,/^(Shin|Foot)/);
      const strength=.25*Math.max(knee,elbow,wrist,ankle);
      if(strength<.015||neighbors[i].size<3||rim.has(i)||[...neighbors[i]].some(k=>rim.has(k)))continue;
      const avg=new Map();let ns=0;
      for(const k of neighbors[i]){if((x+.008)*(unique[k][0]+.008)<0||Math.hypot(...unique[k].map((v,d)=>v-unique[i][d]))>.045)continue;ns++;for(const [id,w] of totals[k])avg.set(id,(avg.get(id)||0)+w);}
      if(ns<2)continue;
      const ranked=[...totals[i]].map(([id,w])=>[id,w*(1-strength)+(avg.get(id)||0)/ns*strength]).filter(e=>e[1]>1e-6).sort((a,b)=>b[1]-a[1]).slice(0,4);
      const total=ranked.reduce((s,e)=>s+e[1],0);if(total<.5)continue;
      for(const v of members[i]){
        for(let k=0;k<4;k++){writeJoint(v,k,ranked[k]?.[0]||0);W.set(v,k,(ranked[k]?.[1]||0)/total);}
        maxWeightError=Math.max(maxWeightError,Math.abs(1-Array.from({length:4},(_,k)=>W.get(v,k)).reduce((a,b)=>a+b,0)));count++;
      }
      if(members[i].length>1)welded++;
    }
    if(maxWeightError>1e-5)throw Error('Joint weight normalization failed');
    console.info('Harley joint deformation 187',{vertices:count,welded,pinnedRim:rim.size,maxWeightError});
  }
  const posteriorProtection=unique.map(([x,y,z])=>bakedPosterior?band(y,j.extras?.posteriorFairingRevision>=155?-.40:-.28,.24,.055)*smooth((-.015-z)/.035):0);
  const hipMask=unique.map(([x,y,z],i)=>{
    if(bakedPosterior)return 0;
    const side=Math.abs(x+.008);
    return influence(i,/^(Pelvis|Thigh|HipSoft)/)*band(y,-.21,.21,.075)*smooth((-.035-z)/.075)*smooth((side-.014)/.038);
  });
  const extraMask=unique.map(([x,y,z],i)=>{
    const side=Math.abs(x+.008);
    const neck=band(y,.46,.543,.025)*influence(i,/^(Neck|Spine)/);
    const shoulder=band(y,.34,.525,.065)*influence(i,/^UpperArm/);
    const elbow=band(y,.21,.36,.055)*influence(i,/^(UpperArm|Forearm)/);
    const wrist=band(y,.025,.17,.04)*influence(i,/^(Forearm|Hand)/);
    const hip=band(y,-.29,.17,.07)*influence(i,/^(Pelvis|Thigh|HipSoft)/)*smooth((side-.035)/.08);
    const knee=band(y,-.68,-.27,.075)*influence(i,/^(Shin|Thigh)/);
    const ankle=band(y,-.91,-.70,.05)*influence(i,/^(Shin|Foot)/);
    return .82*Math.max(neck,shoulder,elbow,wrist,hip,knee,ankle)*(1-posteriorProtection[i]);
  });
  const mask=baseMask.map((v,i)=>Math.max(v,extraMask[i],hipMask[i]));
  // .190: direct form edits in welded bind-space coordinates, not shading.
  const edgeCounts=new Map(),pinned=new Set();
  for(const f of faces)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],key=a<b?a+':'+b:b+':'+a;edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}
  for(const [key,n] of edgeCounts)if(n===1)for(const v of key.split(':'))pinned.add(Number(v));
  const gauss=(x,c,r)=>Math.exp(-Math.pow((x-c)/r,2));
  const formMask=new Float32Array(unique.length),regionCounts={hip:0,abdomen:0,shoulder:0,joints:0,asymmetry:0};
  const pelvicFormMask=new Float32Array(unique.length),pelvicCounts={lateral:0,upper:0,lower:0,asymmetry:0};
  const broadFormMask=new Float32Array(unique.length),broadCounts={rearThigh:0,frontThigh:0,lateralHip:0,innerThigh:0};
  const offsets=unique.map(([x,y,z],i)=>{
    if(pinned.has(i)||neighbors[i].size<3)return [0,0,0];
    const side=x+.008<0?-1:1,a=Math.abs(x+.008);
    const torso=influence(i,/^(Spine|Pelvis|Neck)/),leg=influence(i,/^(Pelvis|Thigh)/),arm=influence(i,/^(UpperArm|Forearm)/);
    const hip=band(y,-.36,.13,.09)*smooth((a-.09)/.085)*smooth((.31-a)/.045)*leg;
    const waist=band(y,.025,.185,.035)*torso*smooth((.19-a)/.045);
    const shoulder=band(y,.31,.495,.055)*Math.max(arm,torso)*band(a,.075,.265,.045);
    const back=shoulder*smooth((-.022-z)/.065),front=waist*smooth((z-.025)/.045);
    const joint=Math.max(band(y,-.65,-.42,.045)*influence(i,/^(Thigh|Shin)/),band(y,.20,.37,.05)*arm,band(y,.025,.17,.04)*influence(i,/^(Forearm|Hand)/)*smooth((a-.23)/.06),band(y,-.92,-.72,.045)*influence(i,/^(Shin|Foot)/));
    // .191: localized posterior pelvis / proximal thigh form, blended
    // across the lateral hip. Preserve the centerline and front surface.
    const pelvicWeight=influence(i,/^(Pelvis|Thigh|HipSoft)/);
    const sideGate=smooth((a-.035)/.045)*smooth((.29-a)/.05);
    const rearGate=smooth((-.012-z)/.065);
    const lateral=pelvicWeight*sideGate*band(y,-.34,.12,.06)*smooth((a-.075)/.085);
    const upper=pelvicWeight*sideGate*rearGate*band(y,-.16,.10,.065)*gauss(a,.135,.083)*gauss(y,-.025,.105);
    const lower=pelvicWeight*sideGate*rearGate*band(y,-.34,-.08,.065)*gauss(a,.10,.08);
    const asym=upper*(side===1?1:-1);
    pelvicFormMask[i]=Math.max(lateral,upper,lower);
    if(lateral>.12)pelvicCounts.lateral++;
    if(upper>.12)pelvicCounts.upper++;
    if(lower>.12)pelvicCounts.lower++;
    if(Math.abs(asym)>.12)pelvicCounts.asymmetry++;
    const pelvicDx=side*lateral*(.008*gauss(y,-.09,.12)-.005*gauss(y,-.30,.09))*(.35+.65*rearGate);
    const pelvicDy=.0035*lower*gauss(y,-.19,.055)+.0015*asym;
    const pelvicDz=-.012*upper-.002*asym+lower*(.006*gauss(y,-.235,.065)-.003*gauss(y,-.13,.055));
    // .192: larger anatomical contour fields, continuous across the proximal
    // thigh and pelvis. Keep the central pelvic surface and attachment rims fixed.
    const thighWeight=influence(i,/^(Pelvis|Thigh)/);
    const envelope=band(y,-.47,.13,.095)*thighWeight*smooth((a-.028)/.055)*smooth((.32-a)/.07);
    const frontGate=smooth((z-.004)/.065);
    const rearThigh=envelope*rearGate*gauss(y,-.25,.17);
    const frontThigh=envelope*frontGate*gauss(y,-.25,.18);
    const lateralHip=envelope*smooth((a-.08)/.085)*gauss(y,-.11,.17);
    const innerThigh=band(y,-.42,-.17,.06)*thighWeight*gauss(a,.065,.045)*smooth((a-.016)/.03);
    const pelvisRear=envelope*rearGate*gauss(y,-.065,.15)*gauss(a,.14,.10);
    broadFormMask[i]=Math.max(rearThigh,frontThigh,lateralHip,innerThigh,pelvisRear);
    if(rearThigh>.12)broadCounts.rearThigh++;
    if(frontThigh>.12)broadCounts.frontThigh++;
    if(lateralHip>.12)broadCounts.lateralHip++;
    if(innerThigh>.12)broadCounts.innerThigh++;
    // .193: athletic silhouette; retain only one third of .192's added hip width.
    // Distribute thigh volume along the muscle belly with a gradual knee taper.
    const regionalDx=side*(lateralHip*(.0045*gauss(y,-.10,.13)-.004*gauss(y,-.35,.13))+.003*innerThigh-.002*frontThigh*gauss(a,.18,.07));
    const regionalDy=.002*rearThigh*gauss(y,-.20,.10);
    const regionalDz=-.0045*pelvisRear-.008*rearThigh*gauss(y,-.29,.16)+.014*frontThigh*gauss(a,.115,.095)*gauss(y,-.27,.17);
    const dx=side*(hip*(.009*gauss(y,-.12,.13)-.007*gauss(y,-.29,.10))+shoulder*.006*gauss(a,.20,.075)*gauss(y,.405,.07))+waist*.0018*gauss(y,.10,.07);
    const dy=shoulder*.004*gauss(a,.18,.07)*Math.max(-1,Math.min(1,(.425-y)/.035));
    const dz=front*(.009*gauss(y,.083,.058)-.004*gauss(y,.155,.032))-back*.007*gauss(a,.135,.06)*gauss(y,.39,.065);
    const avg=[0,0,0];let total=0;
    for(const k of neighbors[i]){const d=Math.hypot(...unique[k].map((v,j)=>v-unique[i][j]));if(d>.055)continue;const w=1/Math.max(.003,d);total+=w;for(let q=0;q<3;q++)avg[q]+=unique[k][q]*w;}
    const jd=total?avg.map((v,d)=>v/total-unique[i][d]):[0,0,0],jf=joint*Math.min(.28,.0035/Math.max(1e-8,Math.hypot(...jd)));
    if(hip>.15)regionCounts.hip++;if(front>.15)regionCounts.abdomen++;if(shoulder>.15)regionCounts.shoulder++;if(joint>.15)regionCounts.joints++;if(waist>.15)regionCounts.asymmetry++;
    formMask[i]=Math.max(hip,front,shoulder,joint,waist,pelvicFormMask[i],broadFormMask[i]);
    return [dx+jd[0]*jf+pelvicDx+regionalDx,dy+jd[1]*jf+pelvicDy+regionalDy,dz+jd[2]*jf+pelvicDz+regionalDz];
  });
  // Smooth the displacement field only; pin seams and unselected regions.
  let cur=unique.map((v,i)=>{
    if(!formMask[i])return v.slice();
    const avg=[0,0,0];let n=0;for(const k of neighbors[i]){if(pinned.has(k))continue;n++;for(let d=0;d<3;d++)avg[d]+=offsets[k][d];}
    return v.map((x,d)=>x+.82*offsets[i][d]+.18*formMask[i]*(n?avg[d]/n:offsets[i][d]));
  });
  function relax(weights,strengths){
    for(const strength of strengths){
      const next=cur.map(v=>v.slice());
      for(let i=0;i<cur.length;i++){
        if(!weights[i]||neighbors[i].size<3)continue;
        const avg=[0,0,0];let total=0;
        for(const k of neighbors[i]){
          const d=Math.hypot(...unique[k].map((x,a)=>x-unique[i][a]));
          const w=1/Math.max(.0015,d);
          for(let q=0;q<3;q++)avg[q]+=cur[k][q]*w;
          total+=w;
        }
        for(let d=0;d<3;d++)next[i][d]+=strength*weights[i]*(avg[d]/total-cur[i][d]);
      }
      cur=next;
    }
  }
  // The original torso pass remains conservative; additional passes use
  // alternating expansion/contraction to retain overall body volume.
  relax(baseMask.map((v,i)=>pinned.has(i)?0:v),[.23,-.21]);
  relax(extraMask.map((v,i)=>pinned.has(i)?0:v),[.25,-.22]);
  const moved=new Set();let maxDisplacement=0;
  for(let i=0;i<cur.length;i++){
    const delta=cur[i].map((x,k)=>x-unique[i][k]),len=Math.hypot(...delta);
    if(len<1e-7){cur[i]=unique[i];continue;}
    const maxDelta=pinned.has(i)?0:Math.max(.003*baseMask[i],.005*extraMask[i],.014*formMask[i],.021*pelvicFormMask[i], .028*broadFormMask[i]);
    cur[i]=unique[i].map((x,k)=>x+delta[k]*Math.min(1,maxDelta/len));if(maxDelta>0)moved.add(i);
  }
  const cross=(a,b,c)=>{const u=b.map((v,d)=>v-a[d]),w=c.map((v,d)=>v-a[d]);return [u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];};
  const unsafe=f=>{const b=cross(...f.map(i=>unique[i])),a=cross(...f.map(i=>cur[i])),area=b.reduce((v,x)=>v+x*x,0);return area>1e-18&&b.reduce((v,x,d)=>v+x*a[d],0)<.22*area;};
  for(let pass=0;pass<10;pass++){const bad=new Set();for(const f of faces)if(unsafe(f))for(const i of f)if(moved.has(i))bad.add(i);if(!bad.size)break;for(const i of bad)cur[i]=unique[i].map((v,d)=>v+(cur[i][d]-v)*.45);}
  if(faces.some(unsafe)){for(const i of moved)cur[i]=unique[i].slice();moved.clear();}
  for(const i of [...moved]){const distance=Math.hypot(...cur[i].map((v,d)=>v-unique[i][d]));if(distance<1e-7){moved.delete(i);continue;}maxDisplacement=Math.max(maxDisplacement,distance);
    for(const v of members[i])for(let k=0;k<3;k++)P.set(v,k,cur[i][k]);
  }
  // .194: reconstruct continuous cross-sectional envelopes from the .193
  // surface, using joint-separated rings instead of additive sculpt masks.
  // Keep the .193 pelvic width exactly: no new lateral displacement in the hip band.
  const baseline194=cur.map(v=>v.slice());
  const reconstructed194=baseline194.map(v=>v.slice());
  const reconstructionCounts194={};
  const ringStep194=.035;
  const quantile194=(a,q)=>{
    const s=a.slice().sort((x,y)=>x-y),k=(s.length-1)*q,l=Math.floor(k);
    return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(k-l);
  };
  const regions194=[
    {name:'waist',lo:.005,hi:.205,rx:/^(Spine|Pelvis)/,strength:.56,cap:.012,select:(x,y,z)=>smooth((.185-Math.abs(x+.008))/.055)},
    {name:'lateralPelvis',lo:-.19,hi:.12,rx:/^(Pelvis|Thigh|HipSoft)/,strength:.38,cap:.009,select:(x,y,z)=>band(Math.abs(x+.008),.10,.25,.04)},
    {name:'upperBack',lo:.27,hi:.50,rx:/^(Spine|Neck|UpperArm)/,strength:.52,cap:.011,select:(x,y,z)=>smooth((.21-Math.abs(x+.008))/.05)*smooth((-.028-z)/.04)},
    ...[-1,1].flatMap(side=>[
      {name:'leg'+side,lo:-.86,hi:-.24,rx:/^(Thigh|Shin)/,strength:.65,cap:.014,select:(x,y,z)=>smooth((side*(x+.008)-.025)/.035),sample:(x,y,z)=>side*(x+.008)>.025},
      {name:'arm'+side,lo:.025,hi:.47,rx:/^(UpperArm|Forearm)/,strength:.60,cap:.011,select:(x,y,z)=>smooth((side*(x+.008)-.14)/.06),sample:(x,y,z)=>side*(x+.008)>.14}
    ])
  ];
  for(const region of regions194){
    const samples=baseline194.map((v,i)=>({v,i,w:influence(i,region.rx)})).filter(({v:[x,y,z],w})=>w>.27&&y>region.lo-.055&&y<region.hi+.055&&(region.sample?region.sample(x,y,z):Math.abs(x+.008)<.24));
    const rings=[];
    for(let y=region.lo-ringStep194;y<=region.hi+ringStep194+.0001;y+=ringStep194){
      const points=samples.filter(({v})=>Math.abs(v[1]-y)<.032).map(({v})=>v);
      if(points.length<12){rings.push(null);continue;}
      const xs=points.map(v=>v[0]),zs=points.map(v=>v[2]);
      const left=quantile194(xs,.035),right=quantile194(xs,.965),back=quantile194(zs,.035),front=quantile194(zs,.965);
      const cx=(left+right)/2,cz=(back+front)/2,rx=(right-left)/2,rz=(front-back)/2;
      if(Math.min(rx,rz)<.008){rings.push(null);continue;}
      rings.push({cx,cz,rx,rz});
    }
    // Fit the ring centerline and axes over a broad vertical neighbourhood.
    // This retains each limb's natural stance and anatomical taper.
    const fittedRings=rings.map((ring,i)=>{
      if(!ring)return null;
      const vals={cx:0,cz:0,rx:0,rz:0};let total=0;
      for(let d=-2;d<=2;d++){
        const q=rings[i+d];if(!q)continue;
        const w=3-Math.abs(d);total+=w;
        for(const k of Object.keys(vals))vals[k]+=w*q[k];
      }
      for(const k of Object.keys(vals))vals[k]/=total;
      return vals;
    });
    let count=0;
    for(const {v:[x,y,z],i,w} of samples){
      if(pinned.has(i)||neighbors[i].size<3||y<=region.lo||y>=region.hi)continue;
      const gate=region.select(x,y,z)*band(y,region.lo,region.hi,.05)*w;
      if(gate<.035)continue;
      const pos=(y-(region.lo-ringStep194))/ringStep194,lo=Math.floor(pos),t=pos-lo;
      const a0=rings[lo],a1=rings[lo+1],b0=fittedRings[lo],b1=fittedRings[lo+1];
      if(!a0||!a1||!b0||!b1)continue;
      const interp=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,a[k]*(1-t)+b[k]*t]));
      const a=interp(a0,a1),b=interp(b0,b1);
      const u=(x-a.cx)/a.rx,v=(z-a.cz)/a.rz,rho=Math.hypot(u,v);
      // A partial analytic envelope fit retains individual anatomical features,
      // rather than forcing every cross-section into a perfect ellipse.
      if(rho<.60||rho>1.55)continue;
      const rhoTarget=.48*rho+.52,tx=b.cx+b.rx*u/rho*rhoTarget,tz=b.cz+b.rz*v/rho*rhoTarget;
      let dx=(tx-x)*gate*region.strength,dz=(tz-z)*gate*region.strength;
      const length=Math.hypot(dx,dz),scale=Math.min(1,region.cap/Math.max(1e-8,length));
      dx*=scale;dz*=scale;
      // Protect the actual .193 hip silhouette rather than using an estimated width.
      if(y>=-.30&&y<=.15&&Math.abs(x+.008)<.25)dx=0;
      reconstructed194[i][0]+=dx;reconstructed194[i][2]+=dz;
      if(Math.hypot(dx,dz)>.0003)count++;
    }
    reconstructionCounts194[region.name]=count;
  }
  // Reject newly collapsed or inverted faces relative to both the original
  // mesh and the verified-by-code .193 baseline. Back off only offending vertices.
  const unsafe194=f=>{
    const old=cross(...f.map(i=>baseline194[i])),next=cross(...f.map(i=>reconstructed194[i]));
    const area=old.reduce((s,v)=>s+v*v,0);
    return area>1e-18&&old.reduce((s,v,k)=>s+v*next[k],0)<.45*area;
  };
  for(let pass=0;pass<12;pass++){
    const bad=new Set();
    for(const f of faces)if(unsafe194(f))for(const i of f)bad.add(i);
    if(!bad.size)break;
    for(const i of bad)reconstructed194[i]=baseline194[i].map((v,k)=>v+.35*(reconstructed194[i][k]-v));
  }
  let reconstructedVertices194=0,maxReconstruction194=0,maxHipWidthDelta194=0;
  if(!faces.some(unsafe194)){
    cur=reconstructed194;
    if(faces.some(unsafe))cur=baseline194;
    else for(let i=0;i<cur.length;i++){
      const d=Math.hypot(...cur[i].map((v,k)=>v-baseline194[i][k]));
      if(baseline194[i][1]>=-.30&&baseline194[i][1]<=.15&&Math.abs(baseline194[i][0]+.008)<.25)
        maxHipWidthDelta194=Math.max(maxHipWidthDelta194,Math.abs(cur[i][0]-baseline194[i][0]));
      if(d<1e-7)continue;
      reconstructedVertices194++;maxReconstruction194=Math.max(maxReconstruction194,d);
      moved.add(i);formMask[i]=Math.max(formMask[i],.35);
      for(const v of members[i])for(let k=0;k<3;k++)P.set(v,k,cur[i][k]);
    }
  }
  console.info('Harley cross-section reconstruction 194',{reconstructionCounts194,reconstructedVertices194,maxReconstruction194,maxHipWidthDelta194});
  // .195: upper medial thigh mesh quality and gait deformation.
  // Keep the central pelvis, outer hip silhouette, clothing and rig intact.
  const base195=cur.map(v=>v.slice()),target195=base195.map(v=>v.slice());
  const gate195=base195.map(([x,y,z],i)=>{
    if(pinned.has(i)||neighbors[i].size<3)return 0;
    const a=Math.abs(x+.008);
    return band(y,-.40,-.13,.055)*band(a,.030,.135,.035)*influence(i,/^(Thigh|Pelvis)/);
  });
  const n195=unique.map(()=>[0,0,0]);
  for(const f of faces){
    const n=cross(...f.map(i=>base195[i]));
    for(const i of f)for(let k=0;k<3;k++)n195[i][k]+=n[k];
  }
  for(const n of n195){const length=Math.hypot(...n)||1;for(let k=0;k<3;k++)n[k]/=length;}
  // Redistribute vertices in the tangent plane to relieve pinched triangles.
  // Restrict neighbours to the same limb; never bridge the two thighs.
  const adjacent195=base195.map((v,i)=>[...neighbors[i]].filter(k=>
    (v[0]+.008)*(base195[k][0]+.008)>0&&Math.hypot(...base195[k].map((x,d)=>x-v[d]))<.055));
  for(let pass=0;pass<4;pass++){
    const next=target195.map(v=>v.slice());
    for(let i=0;i<next.length;i++){
      const g=gate195[i],ns=adjacent195[i];if(g<.02||ns.length<3)continue;
      const v=target195[i],n=n195[i],avg=[0,0,0];
      for(const j of ns)for(let k=0;k<3;k++)avg[k]+=target195[j][k]/ns.length;
      const d=avg.map((x,k)=>x-v[k]),normal=d.reduce((s,x,k)=>s+x*n[k],0);
      const step=d.map((x,k)=>.46*g*(x-.88*normal*n[k]));
      for(let k=0;k<3;k++)next[i][k]+=step[k];
      const offset=next[i].map((x,k)=>x-base195[i][k]),length=Math.hypot(...offset);
      if(length>.008)for(let k=0;k<3;k++)next[i][k]=base195[i][k]+offset[k]*.008/length;
      // No expansion of the outer hip or bridging across the leg centerline.
      const side=base195[i][0]+.008<0?-1:1;
      next[i][0]=-.008+side*Math.max(.028,side*(next[i][0]+.008));
    }
    for(let i=0;i<next.length;i++)target195[i]=next[i];
  }
  const unsafe195=f=>{
    const before=cross(...f.map(i=>base195[i])),after=cross(...f.map(i=>target195[i]));
    const area=before.reduce((s,x)=>s+x*x,0);
    return area>1e-18&&before.reduce((s,x,k)=>s+x*after[k],0)<.55*area;
  };
  for(let p=0;p<12;p++){
    const bad=new Set();for(const f of faces)if(unsafe195(f))for(const i of f)bad.add(i);
    if(!bad.size)break;
    for(const i of bad)target195[i]=base195[i].map((v,k)=>v+.3*(target195[i][k]-v));
  }
  let thighVertices195=0,maxThighShift195=0,thighWeights195=0;
  if(!faces.some(unsafe195)){
    cur=target195;
    if(faces.some(unsafe))cur=base195;
    else for(let i=0;i<cur.length;i++){
      const d=Math.hypot(...cur[i].map((x,k)=>x-base195[i][k]));
      if(d<1e-7)continue;
      thighVertices195++;maxThighShift195=Math.max(maxThighShift195,d);
      moved.add(i);formMask[i]=Math.max(formMask[i],gate195[i]);
      for(const v of members[i])for(let k=0;k<3;k++)P.set(v,k,cur[i][k]);
    }
  }
  // Smooth existing thigh/pelvis weight distributions along the same limb.
  // Preserve joint IDs, the total influence and all unrelated weights.
  if(J&&W&&wa.componentType===5126&&thighVertices195){
    const weightMaps=members.map(group=>{
      const out=new Map();
      for(const v of group)for(let k=0;k<4;k++){const id=J.get(v,k);out.set(id,(out.get(id)||0)+W.get(v,k)/group.length);}
      return out;
    });
    for(let i=0;i<unique.length;i++){
      const g=gate195[i],ns=adjacent195[i];if(g<.08||ns.length<3)continue;
      for(const v of members[i]){
        const slots=[];
        for(let k=0;k<4;k++){
          const name=names[J.get(v,k)]||'';
          if(name==='Pelvis'||(/^Thigh\\./.test(name)&&name.endsWith(base195[i][0]+.008<0?'.R':'.L')))slots.push(k);
        }
        if(slots.length!==2||J.get(v,slots[0])===J.get(v,slots[1]))continue;
        const [k,l]=slots,total=W.get(v,k)+W.get(v,l);if(total<.45)continue;
        const id=J.get(v,k),other=J.get(v,l);let ratio=0,used=0;
        for(const q of ns){const m=weightMaps[q],a=m.get(id)||0,b=m.get(other)||0;if(a+b<.4)continue;ratio+=a/(a+b);used++;}
        if(used<3)continue;
        const old=W.get(v,k),value=old+(total*ratio/used-old)*.25*g;
        W.set(v,k,value);W.set(v,l,total-value);thighWeights195++;
      }
    }
  }
  console.info('Harley upper thigh geometry 195',{thighVertices195,maxThighShift195,thighWeights195});
  const normal=unique.map(()=>[0,0,0]),affected=new Set(moved);
  for(const i of moved)for(const k of neighbors[i])affected.add(k);
  for(const [i,k,l] of faces){
    const u=cur[k].map((x,d)=>x-cur[i][d]),v=cur[l].map((x,d)=>x-cur[i][d]);
    const f=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const q of [i,k,l])if(affected.has(q))for(let d=0;d<3;d++)normal[q][d]+=f[d];
  }
  for(const i of affected){
    const m=Math.hypot(...normal[i]);if(m<1e-10)continue;
    const target=normal[i].map(x=>x/m);
    for(const v of members[i]){
      const old=[N.get(v,0),N.get(v,1),N.get(v,2)];
      if(old.reduce((s,x,k)=>s+x*target[k],0)<.4)continue;
      const w=Math.min(.90,.85*Math.max(formMask[i],baseMask[i],extraMask[i])),blend=old.map((x,k)=>x*(1-w)+target[k]*w),l=Math.hypot(...blend)||1;
      for(let k=0;k<3;k++)N.set(v,k,blend[k]/l);
    }
  }
  a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<a.count;i++)for(let k=0;k<3;k++){const x=P.get(i,k);a.min[k]=Math.min(a.min[k],x);a.max[k]=Math.max(a.max[k],x);}
  // .196: faint warm tint on the lower abdomen and outer upper thighs only.
  // Keep the central pelvis, inner thighs, geometry and costume unchanged.
  const ca196=j.accessors[p.attributes.COLOR_0];
  let tintVertices196=0;
  if(ca196?.componentType===5126&&ca196.type==='VEC3'&&ca196.count===a.count&&!ca196.sparse){
    const C196=reader(ca196,3);
    for(let i=0;i<unique.length;i++){
      const [x,y,z]=cur[i],side=Math.abs(x+.008);
      const abdomen=band(y,.13,.24,.045)*smooth((.14-side)/.055)*smooth((z-.045)/.05)*influence(i,/^Spine/);
      const outerThigh=band(y,-.39,-.18,.055)*band(side,.145,.26,.04)*influence(i,/^Thigh/);
      const weight=.055*Math.max(abdomen,outerThigh);
      if(weight<.0005)continue;
      for(const v of members[i]){
        const red=C196.get(v,0),green=C196.get(v,1),blue=C196.get(v,2);
        C196.set(v,0,Math.min(1,red+(1-red)*weight*.45));
        C196.set(v,1,Math.max(0,green*(1-weight*.70)));
        C196.set(v,2,Math.max(0,Math.min(1,blue+(red-blue)*weight*.15)));
        tintVertices196++;
      }
    }
  }
  console.info('Harley subtle skin warmth 196',{tintVertices196});
  globalThis.game2HarleyFormReport={vertices:moved.size,maxDisplacement,regionCounts,pelvicCounts,broadCounts,pinnedRims:pinned.size,unsafeTriangles:faces.filter(unsafe).length,reconstructionCounts194,reconstructedVertices194,maxReconstruction194,maxHipWidthDelta194,thighVertices195,maxThighShift195,thighWeights195,tintVertices196};
  console.info('Harley anatomy 196',globalThis.game2HarleyFormReport);
  return encodeRigGLB(j,bin).buffer;
}
// Keep the root of each pigtail on Head, and transfer stray distal Head/torso weights to its own chain.
function repairHarleyPigtailWeights(buffer){
  const {json:j,bin:source}=readRigGLB(buffer),bin=source.slice(),dv=new DataView(bin.buffer);
  const skin=j.skins?.[0];if(!skin)return buffer;
  const names=skin.joints.map(i=>j.nodes[i].name),ids=new Map(names.map((n,i)=>[n,i]));
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  function acc(index){const a=j.accessors[index],v=j.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType],base=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*size;
    const at=(i,k)=>base+i*stride+k*size;
    return {count:a.count,get:(i,k)=>a.componentType===5126?dv.getFloat32(at(i,k),true):a.componentType===5123?dv.getUint16(at(i,k),true):a.componentType===5121?dv.getUint8(at(i,k)):dv.getUint32(at(i,k),true),set(i,k,x){if(a.componentType===5126)dv.setFloat32(at(i,k),x,true);else if(a.componentType===5123)dv.setUint16(at(i,k),x,true);else if(a.componentType===5121)dv.setUint8(at(i,k),x);else dv.setUint32(at(i,k),x,true);}};}
  let changed=0;
  for(const mesh of j.meshes||[])for(const pr of mesh.primitives||[]){
    const name=j.materials?.[pr.material]?.name||'';
    if(!/Blonde and dip-dyed locks/i.test(name))continue;
    const {POSITION,JOINTS_0,WEIGHTS_0}=pr.attributes;if(POSITION===undefined||JOINTS_0===undefined||WEIGHTS_0===undefined)continue;
    const p=acc(POSITION),ji=acc(JOINTS_0),w=acc(WEIGHTS_0);
    for(let i=0;i<p.count;i++){
      const x=p.get(i,0)-.009,y=p.get(i,1),side=x<0?'R':'L',ax=Math.abs(x);
      const chain=['Hair.','HairMid.','HairTip.'].map(n=>ids.get(n+side));if(chain.some(n=>n===undefined))continue;
      const strength=smooth((.86-y)/.105)*smooth((ax-.135)/.075);if(strength<.01)continue;
      const tip=smooth((.72-y)/.23),root=smooth((y-.75)/.17)*(1-tip);
      const target=[root,Math.max(0,1-root-tip),tip],out=new Map();let moved=0;
      for(let k=0;k<4;k++){const index=ji.get(i,k),weight=w.get(i,k);if(weight<=0)continue;
        const same=chain.includes(index);const cut=same?0:weight*strength;const keep=weight-cut;out.set(index,(out.get(index)||0)+keep);moved+=cut;}
      if(moved<1e-5)continue;
      for(let k=0;k<3;k++)out.set(chain[k],(out.get(chain[k])||0)+moved*target[k]);
      const top=[...out].filter(([,v])=>v>1e-7).sort((a,b)=>b[1]-a[1]).slice(0,4);const total=top.reduce((t,a)=>t+a[1],0);
      for(let k=0;k<4;k++){ji.set(i,k,top[k]?.[0]??chain[1]);w.set(i,k,(top[k]?.[1]??0)/total);}changed++;
    }
  }
  console.info('Harley pigtail distal weights repaired',changed);
  return encodeRigGLB(j,bin).buffer;
}
let harleyCandidateToken=0;
async function loadHarleyCandidate(buffer,persist=true){
  if(!activeCharacters?.replaceThird||!harleyRigURL)throw Error('Wait for the game to finish loading');
  const token=++harleyCandidateToken,owner=activeCharacters;
  let candidate=null,asset=null,url=null;
  try{
    statusLine.textContent='Fitting Harley V2 locally…';
    const response=await fetch(harleyRigURL);if(!response.ok)throw Error('Animation template unavailable');
    const rig=await response.arrayBuffer(),fitted=await currentHarleySculpt(buffer,rig),sculpted=repairHarleyPigtailWeights(refinePartnerRig(smoothHarleyTorso(fitted),'harley-v2')),animated=attachHarleyClips(sculpted,rig);
    if(token!==harleyCandidateToken||owner!==activeCharacters)return;
    url=URL.createObjectURL(new Blob([animated],{type:'model/gltf-binary'}));
    asset=await B.SceneLoader.LoadAssetContainerAsync('',url,s,null,'.glb');
    if(token!==harleyCandidateToken||owner!==activeCharacters)return;
    if(!asset.skeletons.length||asset.animationGroups.length<3)throw Error('Candidate animation rig failed to load');
    const fit = readRigGLB(fitted).json.extras;
    const stature = fit?.petiteStature === .945 ? .945 : 1;
    candidate=instantiateActor(asset,thirdRoot,'third-',true,false,true,stature,fit?.naturalStance === true,fit?.relaxedArms || false,fit?.groundedWalk === true,fit?.expressiveGait === true,fit?.plantedWalk === true);
    if(!candidate.joint('Hand.R')||!candidate.joint('Head')||!candidate.joint('HairTip.L'))throw Error('Candidate joints missing');
    // The player is an independent instance of the exact same loaded Harley GLB.
    // No new model, sculpt, mesh edits or wardrobe asset.
    if(!globalThis.__chloeHairReviewMode){
      let playerAsset=null,duplicate=null;
      try{
        // The two rigs clone the same source container; skeletons and animation state remain independent.
        playerAsset=asset;
        if(token!==harleyCandidateToken||owner!==activeCharacters)return;
        actors[0].metadata={...actors[0].metadata,victoria:false,cleanWardrobe:false,harleyDuplicate:true};
        duplicate=instantiateActor(playerAsset,actors[0],'player-',true,false,true,stature,fit?.naturalStance===true,fit?.relaxedArms||false,fit?.groundedWalk===true,fit?.expressiveGait===true,fit?.plantedWalk===true);
        if(!duplicate.joint('Head')||!duplicate.joint('Hand.R')||!duplicate.joint('HairTip.L'))throw Error('Duplicate Harley rig missing');
        owner.replacePlayer(duplicate,playerAsset);duplicate=null;playerAsset=null;
      }finally{duplicate?.dispose();if(playerAsset&&playerAsset!==asset)playerAsset.dispose();}
    }
    owner.replaceThird(candidate,asset,['third-',true,false,true,stature,fit?.naturalStance===true,fit?.relaxedArms||false,fit?.groundedWalk===true,fit?.expressiveGait===true,fit?.plantedWalk===true]);candidate=null;asset=null;
    statusLine.textContent=actors[0].metadata?.cleanWardrobe?'Harley · Wardrobe + Ivy + Harley ready':'Chloe setup + Ivy + Harley ready';
    victoriaDonor=sculpted;
    if(!actors[0].metadata?.harleyDuplicate)void restoreVictoria(sculpted,owner);
    void restoreBarbara(sculpted,owner);
    if(persist||fitted!==buffer)try{await savedPartner('put',fitted,'harley-v2');}catch(e){statusLine.textContent+=' · not saved on device';}
  }finally{candidate?.dispose();if(asset&&!owner.usesAsset?.(asset))asset.dispose();if(url)URL.revokeObjectURL(url);}
}
document.getElementById('harley-v2-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{await loadHarleyCandidate(await file.arrayBuffer());}catch(e){console.error(e);statusLine.textContent='Harley V2 import failed · '+e.message;}
};
document.getElementById('harley-v2-reset').onclick=async()=>{
  ++harleyCandidateToken;try{await savedPartner('put',false,'harley-v2');}catch(e){console.warn(e);}
  activeCharacters?.removeThird?.();statusLine.textContent='Chloe (player) + Ivy ready · Harley removed';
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

// Barbara: an independent NPC using Harley's current sculpted body primitive and rig.
const barbaraRoot=new B.TransformNode('barbara',s);
barbaraRoot.position.set(0,0,-3.4);barbaraRoot.practicePartner=true;barbaraRoot.setEnabled(false);
let barbaraToken=0;
function buildBarbaraRig(donor, head) {
  const {json:j,bin}=readRigGLB(donor);
  const sculpt=readRigGLB(head);
  const body=j.meshes[0].primitives.find(p=>j.materials[p.material]?.name==='Fitted body skin');
  if(!body) throw Error('Harley body not found');
  const headNode=j.nodes.find(n=>n.name==='Head');
  if(!headNode) throw Error('Barbara head joint not found');
  const parentNodes=new Map(j.nodes.flatMap(p=>(p.children||[]).map(i=>[j.nodes[i],p])));
  const bind=[0,0,0];
  for(let node=headNode;node;node=parentNodes.get(node)) {
    for(let k=0;k<3;k++) bind[k]+=node.translation?.[k]||0;
  }
  const chunks=[{at:0,bytes:bin}];
  let end=bin.length;
  function addAccessor(bytes,accessor) {
    end=(end+3)&~3;
    const bufferView=j.bufferViews.length;
    j.bufferViews.push({buffer:0,byteOffset:end,byteLength:bytes.byteLength});
    chunks.push({at:end,bytes});
    end+=bytes.byteLength;
    return j.accessors.push({...accessor,bufferView,byteOffset:0})-1;
  }
  function donorAttribute(name,Type){
    const accessor=j.accessors[body.attributes[name]];
    const view=j.bufferViews[accessor.bufferView];
    const size=Type.BYTES_PER_ELEMENT;
    const width=accessor.type==='VEC3'?3:4;
    const stride=view.byteStride||width*size;
    const offset=bin.byteOffset+(view.byteOffset||0)+(accessor.byteOffset||0);
    if(stride===width*size) return new Type(bin.buffer,offset,accessor.count*width);
    const data=new Type(accessor.count*width);
    for(let i=0;i<accessor.count;i++) data.set(new Type(bin.buffer,offset+i*stride,width),i*width);
    return data;
  }
  const bodyPosition=donorAttribute('POSITION',Float32Array);
  const bodyWeights=donorAttribute('WEIGHTS_0',Float32Array);
  const bodyJoints=donorAttribute('JOINTS_0',j.accessors[body.attributes.JOINTS_0].componentType===5121?Uint8Array:Uint16Array);
  const bodyColors=donorAttribute('COLOR_0',Float32Array).slice();
  const colorAccessor=j.accessors[body.attributes.COLOR_0];
  const colorWidth=colorAccessor.type==='VEC4'?4:3;
  // Sample the actual Barbara neck paint and preserve Harley's local skin variation.
  const neckReference=sculpt.json.meshes.find(m=>m.name==='Barbara neck')?.primitives[0];
  if(!neckReference)throw Error('Barbara skin reference missing');
  const neckPaint=new Float32Array(copyAccessor(neckReference.attributes.COLOR_0).data.buffer);
  const median=a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
  const target=[0,1,2].map(k=>median(Array.from({length:neckPaint.length/3},(_,i)=>neckPaint[i*3+k])));
  const original=[0,1,2].map(k=>median(Array.from({length:bodyColors.length/colorWidth},(_,i)=>bodyColors[i*colorWidth+k])));
  for(let i=0;i<bodyColors.length;i+=colorWidth)for(let k=0;k<3;k++)
    bodyColors[i+k]=Math.max(0,Math.min(1,bodyColors[i+k]*target[k]/Math.max(.01,original[k])));
  console.info('Barbara shared Harley body 197',{vertices:bodyPosition.length/3,skinTone:target});
  const barbaraBody={...body,attributes:{...body.attributes,COLOR_0:addAccessor(new Uint8Array(bodyColors.buffer),colorAccessor)}};
  const neckline=[];
  for(let i=0;i<bodyPosition.length/3;i++) if(bodyPosition[i*3+1]>.537) neckline.push(i);
  if(!neckline.length) throw Error('Barbara neckline is missing');
  function copyAccessor(id) {
    const {sparse,...a}=sculpt.json.accessors[id];
    const size={5121:1,5123:2,5125:4,5126:4}[a.componentType]*{SCALAR:1,VEC3:3,VEC4:4}[a.type];
    function readView(id,offset,length) {
      const v=sculpt.json.bufferViews[id];
      if(v.byteStride) throw Error('Unexpected Barbara vertex layout');
      const start=(v.byteOffset||0)+(offset||0);
      return sculpt.bin.slice(start,start+length);
    }
    const data=a.bufferView===undefined ? new Uint8Array(a.count*size) : readView(a.bufferView,a.byteOffset,a.count*size);
    if(sparse) {
      const indices=sparse.indices, width={5121:1,5123:2,5125:4}[indices.componentType];
      const keys=new DataView(readView(indices.bufferView,indices.byteOffset,sparse.count*width).buffer);
      const values=readView(sparse.values.bufferView,sparse.values.byteOffset,sparse.count*size);
      for(let i=0;i<sparse.count;i++) {
        const offset=i*width;
        const key=width===1?keys.getUint8(offset):width===2?keys.getUint16(offset,true):keys.getUint32(offset,true);
        data.set(values.subarray(i*size,(i+1)*size),key*size);
      }
    }
    return {a,data};
  }
  const material=j.materials.push({
    name:'Barbara painted sculpt',
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.70}
  })-1;
  const neckMaterial=j.materials.push({name:'Barbara neck junction',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.70}})-1;
  const eyesMaterial=j.materials.push({
    name:'Barbara eyes',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.51}
  })-1;
  const looseMaterial=j.materials.push({name:'Barbara loose hair',doubleSided:true,
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.70}})-1;
  // Refit the donor's Ivy-compatible three-joint chains to the brunette sculpt.
  // Only Barbara's independent hair primitive uses these adjusted bind matrices.
  const skin=j.skins[0];
  const headIndex=j.nodes.indexOf(headNode);
  const headJoint=skin.joints.indexOf(headIndex);
  const neckJoint=skin.joints.indexOf(j.nodes.findIndex(node=>node.name==='Neck'));
  if(headJoint<0||neckJoint<0) throw Error('Barbara head or neck joint missing');
  const matrixAccessor=j.accessors[skin.inverseBindMatrices];
  const matrixView=j.bufferViews[matrixAccessor.bufferView];
  const matrixStart=(matrixView.byteOffset||0)+(matrixAccessor.byteOffset||0);
  const matrices=bin.slice(matrixStart,matrixStart+matrixAccessor.count*64);
  const inverse=new Float32Array(matrices.buffer);
  const sides=['R','L'].map((side,index)=>{
    const sign=index===0?-1:1;
    let parent=bind;
    return [
      ['Hair',sign*.37,.44,-.25],
      ['HairMid',sign*.41,.05,-.38],
      ['HairTip',sign*.38,-.34,-.43]
    ].map(([name,x,y,z])=>{
      const nodeIndex=j.nodes.findIndex(n=>n.name===name+'.'+side);
      const joint=skin.joints.indexOf(nodeIndex);
      if(joint<0) throw Error('Barbara hair chain is incomplete');
      const world=[x*.34-.006,y*.34+.643,z*.34-.031];
      j.nodes[nodeIndex].translation=world.map((value,axis)=>value-parent[axis]);
      inverse.set(world.map(value=>-value),joint*16+12);
      parent=world;
      return joint;
    });
  });
  skin.inverseBindMatrices=addAccessor(matrices,matrixAccessor);
  const smooth=t=>{
    const q=Math.max(0,Math.min(1,t));
    return q*q*(3-2*q);
  };
  // Match shading and bind weights at the cut between fixed and moving hair.
  const seamData=new Map(),pinned=new Set(),groups=new Map();
  const parts=['Barbara scalp and sculpt','Barbara loose sculpted hair'].map(name=>{
    const p=sculpt.json.meshes.find(m=>m.name===name).primitives[0];
    const pos=new Float32Array(copyAccessor(p.attributes.POSITION).data.buffer),normal=copyAccessor(p.attributes.NORMAL),paint=copyAccessor(p.attributes.COLOR_0);
    return {p,pos,normal,paint,n:new Float32Array(normal.data.buffer),c:new Float32Array(paint.data.buffer)};
  });
  for(const [side,m] of parts.entries())for(let k=0;k<m.pos.length;k+=3){
    const key=[0,1,2].map(q=>Math.round(m.pos[k+q]*100000)).join(':');
    if(!groups.has(key))groups.set(key,[[],[]]);groups.get(key)[side].push(k);
  }
  for(const group of groups.values()){
    if(!group[0].length||!group[1].length)continue;
    const n=[0,0,0],c=[0,0,0];let count=0;
    for(const [side,vs] of group.entries())for(const k of vs){const m=parts[side];for(let q=0;q<3;q++){n[q]+=m.n[k+q];c[q]+=m.c[k+q];}count++;}
    let len=Math.hypot(...n);if(len<.1){n.splice(0,3,...parts[0].n.subarray(group[0][0],group[0][0]+3));len=Math.hypot(...n)||1;}
    for(let q=0;q<3;q++){n[q]/=len;c[q]/=count;}
    for(const [side,vs] of group.entries())for(const k of vs){parts[side].n.set(n,k);parts[side].c.set(c,k);if(side===1)pinned.add(k/3);}
  }
  // Local shading-only feathering at the fixed/moving hair junction.
  // Keep every position, triangle and animation weight from the .145 sculpt.
  const seamCell=.025, hairGrid=new Map();
  const hairKey=(x,y,z)=>x+':'+y+':'+z;
  for(let k=0;k<parts[0].pos.length;k+=3){
    const c=parts[0].c;
    if(c[k]>.67||c[k+1]>.29||c[k+2]>.17)continue;
    const key=hairKey(...Array.from(parts[0].pos.subarray(k,k+3),v=>Math.floor(v/seamCell)));
    if(!hairGrid.has(key))hairGrid.set(key,[]);
    hairGrid.get(key).push(k);
  }
  function sampleHair(x,y,z,n){
    const ix=Math.floor(x/seamCell),iy=Math.floor(y/seamCell),iz=Math.floor(z/seamCell);
    let at=-1,best=.045**2;
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let c=-2;c<=2;c++){
      for(const q of hairGrid.get(hairKey(ix+a,iy+b,iz+c))||[]){
        if(n&&n[0]*parts[0].n[q]+n[1]*parts[0].n[q+1]+n[2]*parts[0].n[q+2]<.25)continue;
        const d=(x-parts[0].pos[q])**2+(y-parts[0].pos[q+1])**2+(z-parts[0].pos[q+2])**2;
        if(d<best){at=q;best=d;}
      }
    }
    return {at,distance:Math.sqrt(best)};
  }
  for(let k=0;k<parts[1].pos.length;k+=3){
    const p=parts[1],y=p.pos[k+1];
    if(y<.205||pinned.has(k/3))continue;
    const {at,distance}=sampleHair(p.pos[k],y,p.pos[k+2],p.n.subarray(k,k+3));
    if(at<0)continue;
    const mix=.65*smooth((.045-distance)/.035)*smooth((y-.205)/.055);
    for(let d=0;d<3;d++){
      p.n[k+d]+=(parts[0].n[at+d]-p.n[k+d])*mix;
      p.c[k+d]+=(parts[0].c[at+d]-p.c[k+d])*mix;
    }
    const l=Math.hypot(...p.n.subarray(k,k+3))||1;
    for(let d=0;d<3;d++)p.n[k+d]/=l;
  }
  // The rear cut has identical boundary positions and pigment on both
  // halves, but the imported rim normals can point down into the cut.
  // Replace that dark shading with the surrounding exterior hair's paint
  // and lighting, feathered over a narrow band on both sides. No geometry,
  // indices, bind weights, materials or other character parts are altered.
  const rearJoin=[];
  for(const group of groups.values()){
    if(!group[0].length||!group[1].length)continue;
    const k=group[0][0],p=parts[0].pos;
    if(p[k+2]<-.13&&p[k+1]>.24&&p[k+1]<.35)rearJoin.push([p[k],p[k+1],p[k+2]]);
  }
  const rearSamples=[];
  for(const m of parts)for(let k=0;k<m.pos.length;k+=3){
    const [x,y,z]=m.pos.subarray(k,k+3);
    if(z>=-.13||y<.20||y>.40)continue;
    const rx=x+.035,rz=z+.10,rl=Math.hypot(rx,rz)||1;
    if((m.n[k]*rx+m.n[k+2]*rz)/rl<.78||Math.abs(m.n[k+1])>.48)continue;
    if(rearJoin.some(p=>(x-p[0])**2+(y-p[1])**2+(z-p[2])**2<.024**2))continue;
    rearSamples.push({x,y,z,n:Array.from(m.n.subarray(k,k+3)),c:Array.from(m.c.subarray(k,k+3))});
  }
  for(const m of parts)for(let k=0;k<m.pos.length;k+=3){
    const [x,y,z]=m.pos.subarray(k,k+3);
    if(z>=-.13||y<.22||y>.38)continue;
    let d2=.050**2;
    for(const p of rearJoin)d2=Math.min(d2,(x-p[0])**2+(y-p[1])**2+(z-p[2])**2);
    if(d2>=.050**2)continue;
    const n=[0,0,0],c=[0,0,0];let total=0;
    for(const p of rearSamples){
      const d=(x-p.x)**2+(y-p.y)**2+(z-p.z)**2;
      if(d>.085**2)continue;
      const w=1/(d+.00012);
      for(let q=0;q<3;q++){n[q]+=p.n[q]*w;c[q]+=p.c[q]*w;}
      total+=w;
    }
    if(!total)continue;
    const mix=1-smooth(Math.sqrt(d2)/.050);
    const nl=Math.hypot(...n)||1;
    for(let q=0;q<3;q++){
      m.n[k+q]+=(n[q]/nl-m.n[k+q])*mix;
      m.c[k+q]+=(c[q]/total-m.c[k+q])*mix;
    }
    const l=Math.hypot(...m.n.subarray(k,k+3))||1;
    for(let q=0;q<3;q++)m.n[k+q]/=l;
  }
  for(const m of parts){seamData.set(m.p.attributes.NORMAL,m.normal);seamData.set(m.p.attributes.COLOR_0,m.paint);}
  const bodyNormals=donorAttribute('NORMAL',Float32Array);
  const fixedParts=[];
  let hairPart,neckPart;
  for(const mesh of sculpt.json.meshes){
    for(const part of mesh.primitives){
      const {a,data}=copyAccessor(part.attributes.POSITION);
      const positions=new Float32Array(data.buffer);
      const normals=seamData.get(part.attributes.NORMAL)||copyAccessor(part.attributes.NORMAL);
      const paint=seamData.get(part.attributes.COLOR_0)||copyAccessor(part.attributes.COLOR_0);
      const eye=mesh.name === 'Left eye' || mesh.name === 'Right eye';
      const loose=mesh.name === 'Barbara loose sculpted hair';
      const neck=mesh.name === 'Barbara neck';
      const joints=loose||neck?new Uint16Array(a.count*4):null;
      const weights=loose||neck?new Float32Array(a.count*4):null;
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<a.count;i++){
        const k=i*3,[x,y,z]=positions.subarray(k,k+3);
        positions.set([x*.34-.006,y*.34+.643,z*.34-.031],k);
        if(loose){
          // Anchor the crown and fringe to the head. Below the ears, hand off
          // progressively to the mid and tip joints, blending across the back.
          const flow=pinned.has(i)?0:smooth((.245-y)/.29)*smooth((.17-z)/.28);
          const tip=smooth((.10-y)/.49);
          const right=smooth((.19-x)/.38);
          const middle=smooth((.39-y)/.34);
          const coefficients=[(1-middle),middle*(1-tip),middle*tip];
          const influences=[[headJoint,1-flow]];
          for(let segment=0;segment<3;segment++){
            influences.push([sides[0][segment],flow*right*coefficients[segment]]);
            influences.push([sides[1][segment],flow*(1-right)*coefficients[segment]]);
          }
          const strongest=influences.sort((left,right)=>right[1]-left[1]).slice(0,4);
          const total=strongest.reduce((sum,[,weight])=>sum+weight,0);
          for(const [slot,[joint,weight]] of strongest.entries()){
            joints[i*4+slot]=joint;
            weights[i*4+slot]=weight/total;
          }
        }else if(neck){
          const height=positions[k+1];
          const offset=i*4;
          if(height<.547){
            // Copy the donor rim's skinning so the junction stays flush as the body moves.
            let best=Infinity,closest=neckline[0];
            for(const index of neckline){
              const distance=(bodyPosition[index*3]-positions[k])**2+(bodyPosition[index*3+1]-height)**2+(bodyPosition[index*3+2]-positions[k+2])**2;
              if(distance<best){best=distance;closest=index;}
            }
            positions.set(bodyPosition.subarray(closest*3,closest*3+3),k);
            new Float32Array(normals.data.buffer).set(bodyNormals.subarray(closest*3,closest*3+3),k);
            new Float32Array(paint.data.buffer).set(bodyColors.subarray(closest*colorWidth,closest*colorWidth+3),k);
            joints.set(bodyJoints.subarray(closest*4,closest*4+4),offset);
            weights.set(bodyWeights.subarray(closest*4,closest*4+4),offset);
          }else{
            // Feather the neck's existing shading into the donor rim only.
            const mix=.7*(1-smooth((height-.547)/.028));
            if(mix>0){
              let closest=neckline[0],best=Infinity;
              for(const index of neckline){
                const d=(bodyPosition[index*3]-positions[k])**2+(bodyPosition[index*3+1]-height)**2+(bodyPosition[index*3+2]-positions[k+2])**2;
                if(d<best){best=d;closest=index;}
              }
              const ns=new Float32Array(normals.data.buffer),cs=new Float32Array(paint.data.buffer);
              const dot=ns[k]*bodyNormals[closest*3]+ns[k+1]*bodyNormals[closest*3+1]+ns[k+2]*bodyNormals[closest*3+2];
              for(let d=0;d<3;d++){
                if(dot>.25)ns[k+d]+=(bodyNormals[closest*3+d]-ns[k+d])*mix;
                cs[k+d]+=(bodyColors[closest*colorWidth+d]-cs[k+d])*mix;
              }
              const len=Math.hypot(...ns.subarray(k,k+3))||1;
              for(let d=0;d<3;d++)ns[k+d]/=len;
            }
            const upper=smooth((height-.553)/.032);
            joints.set([neckJoint,headJoint,headJoint,headJoint],offset);
            weights.set([1-upper,upper,0,0],offset);
          }
        }else{
          positions[k]-=bind[0];positions[k+1]-=bind[1];positions[k+2]-=bind[2];
        }
        for(let axis=0;axis<3;axis++){
          min[axis]=Math.min(min[axis],positions[k+axis]);
          max[axis]=Math.max(max[axis],positions[k+axis]);
        }
      }
      const indices=copyAccessor(part.indices);
      const result={material:loose?looseMaterial:neck?neckMaterial:eye?eyesMaterial:material,indices:addAccessor(indices.data,indices.a),attributes:{
        POSITION:addAccessor(data,{...a,min,max}),
        NORMAL:addAccessor(normals.data,normals.a),
        COLOR_0:addAccessor(paint.data,paint.a)
      }};
      if(loose||neck){
        result.attributes.JOINTS_0=addAccessor(new Uint8Array(joints.buffer),{componentType:5123,type:'VEC4',count:a.count});
        result.attributes.WEIGHTS_0=addAccessor(new Uint8Array(weights.buffer),{componentType:5126,type:'VEC4',count:a.count});
        if(loose) hairPart=result;
        else neckPart=result;
      }else fixedParts.push(result);
    }
  }

  // Optical accessory: outlines and arm centerlines measured from the supplied
  // single-mesh glasses sculpt (model 13). Rebuild the opaque lens fill as
  // separate clear optical surfaces, retaining its flat-top, tapered shape.
  const glassesFrame=j.materials.push({name:'Barbara glasses frame',doubleSided:true,
    pbrMetallicRoughness:{baseColorFactor:[.025,.030,.042,1],metallicFactor:0,roughnessFactor:.34}})-1;
  const glassesLens=j.materials.push({name:'Barbara glasses lenses',doubleSided:true,alphaMode:'BLEND',
    pbrMetallicRoughness:{baseColorFactor:[.94,.97,1,.065],metallicFactor:0,roughnessFactor:.14}})-1;
  const outlines=[
    [[-.099,-.025,.758],[-.09,.055,.758],[-.09,.141,.781],[-.091,.242,.868],[-.116,.349,.814],[-.238,.353,.806],[-.332,.355,.806],[-.414,.357,.777],[-.49,.358,.759],[-.566,.357,.751],[-.647,.354,.735],[-.74,.349,.719],[-.843,.328,.688],[-.914,.258,.683],[-.941,.162,.655],[-.956,.068,.696],[-.949,-.025,.672],[-.938,-.114,.727],[-.926,-.206,.735],[-.905,-.302,.743],[-.838,-.373,.762],[-.733,-.388,.778],[-.643,-.394,.806],[-.564,-.398,.821],[-.49,-.399,.837],[-.416,-.398,.845],[-.337,-.395,.862],[-.257,-.374,.862],[-.207,-.308,.821],[-.173,-.237,.771],[-.146,-.168,.752],[-.121,-.098,.751]],
    [[.911,-.025,.672],[.917,.064,.701],[.903,.154,.649],[.879,.249,.688],[.817,.322,.696],[.719,.347,.719],[.627,.353,.735],[.546,.357,.751],[.47,.358,.766],[.394,.358,.775],[.312,.356,.790],[.217,.353,.802],[.096,.349,.802],[.09,.229,.814],[.09,.132,.821],[.09,.051,.825],[.09,-.025,.806],[.091,-.1,.763],[.109,-.174,.760],[.138,-.247,.782],[.174,-.321,.829],[.231,-.383,.861],[.316,-.396,.857],[.396,-.399,.847],[.47,-.399,.829],[.544,-.397,.806],[.623,-.393,.806],[.711,-.386,.782],[.812,-.367,.751],[.87,-.292,.735],[.888,-.198,.727],[.899,-.11,.719]]
  ];
  const arms=[
    [[-.924,.083,.60],[-.939,.031,.45],[-.955,.016,.30],[-.967,-.015,.15],[-.971,-.049,0],[-.979,-.05,-.15],[-.971,-.08,-.30],[-.959,-.128,-.45],[-.939,-.187,-.60],[-.9,-.279,-.75],[-.845,-.35,-.90]],
    [[.884,.083,.60],[.904,.057,.45],[.916,-.004,.30],[.924,-.008,.15],[.931,-.046,0],[.939,-.072,-.15],[.931,-.09,-.30],[.916,-.143,-.45],[.9,-.193,-.60],[.861,-.279,-.75],[.805,-.348,-.90]]
  ];
  const frame={p:[],i:[]},lens={p:[],i:[]},scalp=parts[0].pos;
  // Small stylized auricles, individually fitted to the asymmetric sculpt.
  // A closed shell with a sculpted concha, rolled helix, antihelix and tragus;
  // surface pigment follows the surrounding cheek rather than a flat ear color.
  const earMaterial=j.materials.push({name:'Barbara sculpted ear',doubleSided:true,
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.70}})-1;
  const earShapes=[-1,1].map(sign=>({sign,x:-.035+sign*.370,y:.255,z:.111,h:.105,w:.073}));
  const ears=[];
  for(const e of earShapes){
    const {sign,x,y,z,h,w}=e,g={p:[],i:[],colors:[]},N=56;
    const base=[.87,.405,.245],warm=[.76,.32,.205],deep=[.62,.235,.16];
    const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
    function point(r,t,back=false){
      const co=Math.cos(t),si=Math.sin(t);
      // Slightly narrower lobule, broader upper helix, gently forward-facing.
      const yy=h*r*co, zz=w*r*si*(.83+.18*co)+.015*r*co;
      const helix=.039*Math.exp(-((r-.81)**2)/.024);
      const fold=.017*Math.exp(-((r-.48)**2)/.020)*(.40+.60*Math.cos(t+.7)**2);
      const tragus=.021*Math.exp(-((r-.52)**2)/.034)*Math.exp(-((Math.atan2(Math.sin(t-1.66),Math.cos(t-1.66)))**2)/.17);
      const lobe=.017*Math.exp(-((r-.65)**2)/.12)*Math.max(0,-co)**3;
      const depth=back?-.060*Math.sqrt(Math.max(0,1-r*r)):
        .016*Math.sqrt(Math.max(0,1-r*r))+helix+fold+tragus+lobe;
      const outward=.94*depth-.34*zz;
      const forward=.34*depth+.94*zz;
      const p=[x+sign*outward,y+yy,z+forward];
      let c=mix(base,warm,back?.10:.12+.39*Math.exp(-((r-.28)**2)/.055));
      if(!back)c=mix(c,deep,.33*Math.exp(-((r-.27)**2)/.042)*(1-.35*Math.cos(t)));
      c=mix(c,base,.35*Math.exp(-((r-.87)**2)/.022));
      // Softly warm inner recess, no painted outlines.
      g.colors.push(...c);g.p.push(...p);
      return g.p.length/3-1;
    }
    const tri=(a,b,c)=>sign>0?g.i.push(a,b,c):g.i.push(a,c,b);
    const pole=point(0,0),rings=[];
    for(const r of [.10,.20,.30,.40,.50,.60,.69,.76,.82,.88,.94,1]){
      const ring=[];for(let k=0;k<N;k++)ring.push(point(r,k*2*Math.PI/N));
      rings.push(ring);
    }
    for(const r of [.90,.70,.48,.24]){
      const ring=[];for(let k=0;k<N;k++)ring.push(point(r,k*2*Math.PI/N,true));
      rings.push(ring);
    }
    const rear=point(0,0,true);
    for(let k=0;k<N;k++)tri(pole,rings[0][k],rings[0][(k+1)%N]);
    for(let a=0;a<rings.length-1;a++)for(let k=0;k<N;k++){
      const q=(k+1)%N;tri(rings[a][k],rings[a+1][k],rings[a][q]);tri(rings[a][q],rings[a+1][k],rings[a+1][q]);
    }
    const last=rings[rings.length-1];
    for(let k=0;k<N;k++)tri(last[k],rear,last[(k+1)%N]);
    ears.push(g);
  }

  const fitX=x=>x*.41-.035,fitY=y=>y*.40+.325;
  const faceZ=(x,y)=>{
    let max=-1;
    for(let k=0;k<scalp.length;k+=3){
      if(Math.abs(scalp[k]-x)<.027&&Math.abs(scalp[k+1]-y)<.027)
        max=Math.max(max,scalp[k+2]);
    }
    return max;
  };
  // Wrap the outer rims toward the temples; lift only where needed for the
  // existing nose, brows and cheek surface, not uniformly away from the face.
  const opticalZ=(x,y,z=.80)=>Math.max(
    .468-.147*Math.pow(Math.min(1,Math.abs(x+.035)/.395),1.85)+.105*(z-.80),
    faceZ(x,y)+.029);
  const fit=(p)=>{const x=fitX(p[0]),y=fitY(p[1]);return [x,y,opticalZ(x,y,p[2])];};
  const put=(target,p)=>{target.p.push(...p);return target.p.length/3-1;};
  const quads=(target,start,rows,cols,loopRows)=>{
    for(let i=0;i<(loopRows?rows:rows-1);i++)for(let k=0;k<cols;k++){
      const a=start+i*cols+k,b=start+((i+1)%rows)*cols+k,c=start+i*cols+(k+1)%cols,d=start+((i+1)%rows)*cols+(k+1)%cols;
      target.i.push(a,b,c,b,d,c);
    }
  };
  const tube=(path,ry,rz)=>{
    const start=frame.p.length/3,N=10;
    for(let i=0;i<path.length;i++){
      const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||1;
      const t=[dx/len,dy/len,dz/len],u0=[0,1,0],dot=t[1];
      const u=u0.map((v,k)=>v-dot*t[k]),un=Math.hypot(...u)||1;
      for(let k=0;k<3;k++)u[k]/=un;
      const v=[u[1]*t[2]-u[2]*t[1],u[2]*t[0]-u[0]*t[2],u[0]*t[1]-u[1]*t[0]];
      const taper=i===path.length-1?.52:1;
      for(let q=0;q<N;q++){const a=q*2*Math.PI/N;
        put(frame,path[i].map((p,k)=>p+taper*(u[k]*ry*Math.cos(a)+v[k]*rz*Math.sin(a))));
      }
    }
    quads(frame,start,path.length,N,false);
    for(const [i,reverse] of [[0,true],[path.length-1,false]]){
      const c=put(frame,path[i]);
      for(let k=0;k<N;k++){
        const a=start+i*N+k,b=start+i*N+(k+1)%N;
        frame.i.push(c,reverse?b:a,reverse?a:b);
      }
    }
  };
  for(let side=0;side<2;side++){
    const center=[fitX(side===0?-.49:.47),fitY(-.025)],outer=outlines[side].map(fit);
    const inner=outer.map(p=>{
      const x=center[0]+(p[0]-center[0])*.83,y=center[1]+(p[1]-center[1])*.80;
      return [x,y,opticalZ(x,y)];
    });
    const start=frame.p.length/3,N=10;
    for(let i=0;i<outer.length;i++){
      const a=outer[i],b=inner[i];
      for(let q=0;q<N;q++){
        const phi=2*Math.PI*q/N,c=Math.cos(phi),s=Math.sin(phi);
        put(frame,[(a[0]+b[0])*.5+(a[0]-b[0])*.5*c,
          (a[1]+b[1])*.5+(a[1]-b[1])*.5*c,
          (a[2]+b[2])*.5+(a[2]-b[2])*.5*c+.019*s]);
      }
    }
    quads(frame,start,outer.length,N,true);
    // One thin transparent surface per lens, curved to the rim, no duplicate
    // front/back fill that would unnecessarily darken the eyes.
    const M=inner.length,lc=put(lens,[...center,opticalZ(...center)-.004]),steps=5,ls=lens.p.length/3;
    for(let r=1;r<=steps;r++)for(const p of inner){
      const a=r/steps,x=center[0]+(p[0]-center[0])*a,y=center[1]+(p[1]-center[1])*a;
      const z=r===steps?p[2]-.004:opticalZ(x,y)-.004;
      put(lens,[x,y,z]);
    }
    for(let k=0;k<M;k++)lens.i.push(lc,ls+k,ls+(k+1)%M);
    for(let r=0;r<steps-1;r++)for(let k=0;k<M;k++){
      const a=ls+r*M+k,b=ls+r*M+(k+1)%M,c=a+M,d=b+M;
      lens.i.push(a,c,b,b,c,d);
    }
    const hinge=outer[side===0?14:2].slice();
    hinge[0]=hinge[0]*.94+center[0]*.06;
    // Keep the approved front hinge exactly where it was. The temple runs
    // over the upper auricle and curves down behind it instead of floating.
    const e=earShapes[side],outside=d=>e.x+e.sign*d;
    const path=[hinge,
      [outside(.055),hinge[1]*.72+.366*.28,.300],
      [outside(.056),hinge[1]*.42+.366*.58,.235],
      [outside(.046),.375,.167],
      [outside(.034),.366,.112],
      [outside(.035),.350,.064],
      [outside(.045),.328,.025],
      [outside(.043),.291,-.010],
      [outside(.035),.257,-.035],
      [outside(.025),.234,-.052]];
    tube(path,.018,.014);
  }
  // Curved nose bridge retains the uploaded pair's broad upper connector.
  const bridge=[];
  for(let k=0;k<=8;k++){
    const a=k/8,x=fitX(-.15+.30*a),y=fitY(.185+.07*Math.sin(Math.PI*a));
    bridge.push([x,y,opticalZ(x,y,.86)+.004]);
  }
  tube(bridge,.033,.018);

  // Short face-framing locks extend the existing temple hair, overlapping
  // its sculpt at the roots and draping over the upper auricle and arm.
  // The original hair mesh, scalp seam and long-hair skinning stay untouched.
  const sideLocks=[];
  const hairDrapeMaterial=j.materials.push({name:'Barbara temple hair',doubleSided:true,
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.70}})-1;
  function rootPigment(point){
    const closest=[];
    for(let k=0;k<scalp.length;k+=3){
      const c=parts[0].c.subarray(k,k+3);
      if(c[0]>.67||c[1]>.29||c[2]>.17)continue;
      const d=(scalp[k]-point[0])**2+(scalp[k+1]-point[1])**2+(scalp[k+2]-point[2])**2;
      if(closest.length<10||d<closest[closest.length-1].d){
        closest.push({d,c});closest.sort((a,b)=>a.d-b.d);if(closest.length>10)closest.pop();
      }
    }
    if(!closest.length)return [.43,.13,.065];
    const sum=[0,0,0];let total=0;
    for(const {d,c} of closest){const w=1/(.0004+d);total+=w;for(let k=0;k<3;k++)sum[k]+=w*c[k];}
    return sum.map(v=>v/total);
  }

  // Continue the actual temple silhouette as a broad, layered sweep rather
  // than separate narrow tendrils. The upper attachment is fitted to the
  // existing scalp surface and the lower edge separates into soft lock tips.
  for(const e of earShapes){
    const sign=e.sign,px=v=>-.035+sign*v;
    function surface(y,z){
      let max=-1,near=-1;
      for(let k=0;k<scalp.length;k+=3){
        const dy=Math.abs(scalp[k+1]-y),dz=Math.abs(scalp[k+2]-z);
        if(dy<.045&&dz<.047){
          const x=sign*(scalp[k]+.035);
          if(x>near)near=x;
          if(dy<.027&&dz<.035)max=Math.max(max,x);
        }
      }
      return max>0?max:near>0?near:.395;
    }
    // [height, rear edge, front edge, fullness]. Starts inside the original
    // sculpt, broadens across the bare corner, then reveals the lower ear.
    const sections=[
      [.585,-.018,.285,.455],
      [.530,-.048,.312,.467],
      [.470,-.052,.315,.470],
      [.410,-.050,.298,.465],
      [.350,-.026,.276,.456],
      [.294,.015,.227,.442],
      [.255,.049,.167,.421]
    ];
    function interp(t){
      const q=t*(sections.length-1),i=Math.min(sections.length-2,Math.floor(q)),u=q-i;
      const a=sections[Math.max(0,i-1)],b=sections[i],c=sections[i+1],d=sections[Math.min(sections.length-1,i+2)];
      return b.map((v,k)=>.5*((2*v)+(-a[k]+c[k])*u+(2*a[k]-5*v+4*c[k]-d[k])*u*u+(-a[k]+3*v-3*c[k]+d[k])*u*u*u));
    }
    const rootColors=Array.from({length:9},(_,i)=>rootPigment([px(.44),.53,.005+.30*i/8]));
    function colorAt(u){
      const v=u*8,i=Math.min(7,Math.floor(v)),t=v-i;
      return rootColors[i].map((c,k)=>c*(1-t)+rootColors[i+1][k]*t);
    }
    // One uninterrupted underlying sculpt, with a second thinner sweep
    // molded onto the visible surface. Both share the sampled root pigment.
    for(let layer=0;layer<2;layer++){
      const g={p:[],i:[],colors:[]},R=40,N=32;
      for(let i=0;i<=R;i++){
        const t=i/R;
        const [cy,rear,front,full]=interp(layer===0?t:.035+.87*t);
        for(let k=0;k<N;k++){
          const phi=2*Math.PI*k/N,u0=(1+Math.sin(phi))*.5;
          const u=layer===0?u0:.31+.58*u0;
          const outer=Math.cos(phi),rim=Math.sqrt(Math.max(0,1-(2*u0-1)**2));
          const wave=Math.sin(u*Math.PI*5+1.25*t);
          const z=rear+(front-rear)*u+.010*Math.sin(t*Math.PI)*Math.sin(u*Math.PI*2);
          const y=cy+(layer===0?.020:.012)*Math.pow(t,4)*(1-Math.cos(u*Math.PI*5+1.1))+.008*Math.sin(u*Math.PI)*Math.sin(t*Math.PI);
          const head=surface(y,z);
          const blend=smooth(t/.30);
          // Front/back are rounded together, with the back face buried in
          // the old hair or temple; no flat floating strip or visible roots.
          const edge= Math.max(head+.006,full-.063);
          const root=head-.012;
          const bulk=edge+(full-edge)*rim;
          const desired=outer>=0?bulk+.023*rim+.009*wave*rim:Math.min(head-.012,edge-.030*rim);
          let x=root+(desired-root)*blend;
          if(layer===1){
            const thickness=.015*rim*Math.sin(Math.PI*t)**.60;
            x=outer>=0?root+(bulk+.025*rim+.009*wave*rim-root)*blend+thickness:
              root+(bulk+.010*rim-root)*blend-thickness*.35;
          }
          put(g,[px(x),y,z]);
          const base=colorAt(u),groove=1+.065*wave+.035*Math.cos(u*Math.PI*11+t*2);
          const shade=(outer>=0?1:.86)*groove*(1-.04*t);
          g.colors.push(...base.map(c=>Math.max(0,Math.min(1,c*shade))));
        }
      }
      quads(g,0,R+1,N,false);
      for(const [row,rev] of [[0,true],[R,false]]){
        const p=[0,0,0],c=[0,0,0];
        for(let k=0;k<N;k++)for(let j=0;j<3;j++){p[j]+=g.p[(row*N+k)*3+j]/N;c[j]+=g.colors[(row*N+k)*3+j]/N;}
        const center=put(g,p);g.colors.push(...c);
        for(let k=0;k<N;k++){const a=row*N+k,b=row*N+(k+1)%N;g.i.push(center,rev?b:a,rev?a:b);}
      }
      // Match the original hair's pigment and lighting only where the
      // existing temple sweep meets it; never change the lock's silhouette.
      g.rootNormals=new Float32Array(g.p.length);
      g.rootMix=new Float32Array(g.p.length/3);
      for(let i=0;i<=Math.ceil(R*.40);i++)for(let k=0;k<N;k++){
        const q=(i*N+k)*3;
        if(Math.cos(2*Math.PI*k/N)<=0)continue;
        const {at,distance}=sampleHair(g.p[q],g.p[q+1],g.p[q+2]);
        if(at<0)continue;
        const mix=.7*(1-smooth(i/(R*.40)))*smooth((.045-distance)/.035);
        g.rootMix[q/3]=mix;
        for(let d=0;d<3;d++){
          g.rootNormals[q+d]=parts[0].n[at+d];
          g.colors[q+d]+=(parts[0].c[at+d]-g.colors[q+d])*mix;
        }
      }
      sideLocks.push(g);
    }
  }
  // Export both optical surfaces as rigid children of the animated Head joint.
  function opticalPart(geometry,mat){
    const pos=Float32Array.from(geometry.p),normal=new Float32Array(pos.length);
    for(let k=0;k<geometry.i.length;k+=3){
      const a=geometry.i[k]*3,b=geometry.i[k+1]*3,c=geometry.i[k+2]*3;
      const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2];
      const X=pos[c]-pos[a],Y=pos[c+1]-pos[a+1],Z=pos[c+2]-pos[a+2];
      const n=[y*Z-z*Y,z*X-x*Z,x*Y-y*X];
      for(const p of [a,b,c])for(let d=0;d<3;d++)normal[p+d]+=n[d];
    }
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let k=0;k<pos.length;k+=3){
      let l=Math.hypot(normal[k],normal[k+1],normal[k+2])||1;
      if(geometry.rootMix){
        const dot=(normal[k]*geometry.rootNormals[k]+normal[k+1]*geometry.rootNormals[k+1]+normal[k+2]*geometry.rootNormals[k+2])/l;
        const t=(geometry.rootMix[k/3]||0)*Math.max(0,dot);
        for(let d=0;d<3;d++)normal[k+d]=normal[k+d]/l*(1-t)+geometry.rootNormals[k+d]*t;
        l=Math.hypot(normal[k],normal[k+1],normal[k+2])||1;
      }
      for(let d=0;d<3;d++){
        normal[k+d]/=l;
        pos[k+d]=pos[k+d]*.34+[-.006,.643,-.031][d]-bind[d];
        min[d]=Math.min(min[d],pos[k+d]);max[d]=Math.max(max[d],pos[k+d]);
      }
    }
    const indices=Uint16Array.from(geometry.i),count=pos.length/3;
    const result={material:mat,indices:addAccessor(new Uint8Array(indices.buffer),{type:'SCALAR',componentType:5123,count:indices.length}),
      attributes:{POSITION:addAccessor(new Uint8Array(pos.buffer),{type:'VEC3',componentType:5126,count,min,max}),
        NORMAL:addAccessor(new Uint8Array(normal.buffer),{type:'VEC3',componentType:5126,count})}};
    if(geometry.colors){
      if(geometry.colors.length!==pos.length)throw Error('Barbara ear paint mismatch');
      result.attributes.COLOR_0=addAccessor(new Uint8Array(Float32Array.from(geometry.colors).buffer),{type:'VEC3',componentType:5126,count});
    }
    return result;
  }
  fixedParts.push(...ears.map(ear=>opticalPart(ear,earMaterial)),...sideLocks.map(lock=>opticalPart(lock,hairDrapeMaterial)),opticalPart(frame,glassesFrame),opticalPart(lens,glassesLens));
  if(!hairPart||!neckPart) throw Error('Barbara hair or neck surface missing');
  j.meshes[0].primitives=[barbaraBody,hairPart,neckPart];
  delete j.meshes[0].weights;
  for(const [index,part] of fixedParts.entries()){
    const mesh=j.meshes.push({primitives:[part]})-1;
    const node=j.nodes.push({name:'BarbaraHeadPart'+index,mesh})-1;
    (headNode.children??=[]).push(node);
  }
  const output=new Uint8Array(end);
  for(const {at,bytes} of chunks) output.set(bytes,at);
  j.buffers[0].byteLength=end;
  return encodeRigGLB(j,output).buffer;
}
let cachedBarbaraHead;
function fetchBarbaraHead(){
  cachedBarbaraHead??=fetch('assets/barbara-head.glb').then(response=>{
    if(!response.ok) throw Error('Barbara head asset unavailable');
    return response.arrayBuffer();
  }).catch(error=>{cachedBarbaraHead=null;throw error;});
  return cachedBarbaraHead;
}
async function restoreBarbara(donor,owner){
  const token=++barbaraToken;let asset=null,character=null,url=null;
  try{
    const [head,rig]=await Promise.all([fetchBarbaraHead(),fetch(harleyRigURL).then(response=>{
      if(!response.ok) throw Error('Barbara rig unavailable');
      return response.arrayBuffer();
    })]);
    if(token!==barbaraToken||owner!==activeCharacters||actors.length<3)return;
    const fitted=buildBarbaraRig(donor,head),animated=attachHarleyClips(fitted,rig);
    if(token!==barbaraToken||owner!==activeCharacters||actors.length<3)return;
    url=URL.createObjectURL(new Blob([animated],{type:'model/gltf-binary'}));
    asset=await B.SceneLoader.LoadAssetContainerAsync('',url,s,null,'.glb');
    if(token!==barbaraToken||owner!==activeCharacters||actors.length<3)return;
    const fit=readRigGLB(fitted).json.extras;
    character=instantiateActor(asset,barbaraRoot,'barbara-',true,true,true,1,fit.naturalStance===true,fit.relaxedArms||false,fit.groundedWalk===true,fit.expressiveGait===true);
    if(!character.joint('Head')||!character.joint('Hand.R'))throw Error('Barbara rig not bound');
    owner.replaceBarbara(character,asset,['barbara-',true,true,true,1,fit.naturalStance===true,fit.relaxedArms||false,fit.groundedWalk===true,fit.expressiveGait===true]);character=null;asset=null;
    statusLine.textContent=(actors[0].metadata?.cleanWardrobe?'Harley · Wardrobe':'Chloe (player)')+' + Ivy + Harley + Barbara ready';
    return true;
  }catch(e){console.warn('Barbara preview failed',e);if(owner===activeCharacters)statusLine.textContent='Cast ready · Barbara preview failed: '+e.message;return false;}
  finally{character?.dispose();asset?.dispose();if(url)URL.revokeObjectURL(url);}
}

let victoriaHead=null,victoriaDonor=null,victoriaRevision=0;
function victoriaMessage(message){
  const e=document.getElementById('victoria-import-status');
  if(e)e.textContent=message;
}
function victoriaPlaceholder(root){
  root.metadata={...root.metadata,victoria:true,cleanWardrobe:false,harleyDuplicate:false};
  const v=placeholder(root);
  return {pose(){},joint(){return null;},setCoverage(){},setModelTest(){},setMaskWorn(){},
    openHand(){},closeHand(){},chestCenters(){return [];},impactState(){return null;},kick(){return false;},
    walkSpeed:1.17,dispose(){v.parts.forEach(p=>p.dispose());v.limbs.forEach(p=>p.dispose());}};
}
async function importVictoria(file){
  try{
    const head=await file.arrayBuffer();readRigGLB(head);
    victoriaHead=head;
    await savedPartner('put',head,'victoria-head-v207').catch(e=>console.warn('Victoria local save failed',e));
    if(victoriaDonor)await restoreVictoria(victoriaDonor,activeCharacters);
    else victoriaMessage('Head selected · waiting for Harley rig');
  }catch(e){victoriaMessage('Chloe import failed: '+e.message);}
}
// .231: copy Harley's complete body and original neck, without cutting,
 // smoothing, or regenerating any of its vertices, triangles or rig weights.
function copyHarleyNeck(j,bin,body){
 const dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 const read=(id,w)=>{const a=j.accessors[id],v=j.bufferViews[a.bufferView],n={5126:4,5125:4,5123:2,5121:1}[a.componentType],fn={5126:'getFloat32',5125:'getUint32',5123:'getUint16',5121:'getUint8'}[a.componentType];return Array.from({length:a.count},(_,i)=>Array.from({length:w},(_,k)=>dv[fn]((v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||w*n)+k*n,true)));};
 const pos=read(body.attributes.POSITION,3),ji=read(body.attributes.JOINTS_0,4),jw=read(body.attributes.WEIGHTS_0,4),faces=read(body.indices,1).flat();
 const top=Math.max(...pos.filter(v=>Math.abs(v[0])<.15&&v[1]>.45).map(v=>v[1]));
 const edges=new Map();
 for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
  const a=faces[i+k],b=faces[i+(k+1)%3];
  if(pos[a][1]<top-.025||pos[b][1]<top-.025)continue;
  const key=a<b?a+':'+b:b+':'+a;
  if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
 }
 const next=new Map(edges.values()),loops=[];
 while(next.size){
  const start=next.keys().next().value,loop=[];let v=start;
  while(next.has(v)){loop.push(v);const n=next.get(v);next.delete(v);v=n;if(v===start)break;}
  if(v===start&&loop.length>=12)loops.push(loop);
 }
 const rim=loops.sort((a,b)=>b.length-a.length)[0];
 if(!rim||rim.some(i=>Math.abs(pos[i][0])>.15))throw Error('Harley original neck opening missing');
 return {pos,ji,jw,faces,rim};
}
function sculptVictoriaTopology(p,idx,neck){
 const verts=[],tag=[],map=new Map(),ids=[];
 for(let i=0;i<p.length/3;i++){const xyz=Array.from(p.slice(i*3,i*3+3)),group=i<15448?0:i<23770?1:i<24348?2:i<24926?3:i<33248?4:i<33826?5:6,key=group+":"+xyz.map(x=>Math.round(x*1e5)).join(",");if(!map.has(key)){map.set(key,verts.length);verts.push(xyz);tag.push(group)}ids.push(map.get(key))}
 const faces=Array.from({length:7},()=>[]);
 for(let i=0;i<idx.length;i+=3){const a=ids[idx[i]],b=ids[idx[i+1]],c=ids[idx[i+2]];if(a!==b&&b!==c&&c!==a)faces[tag[a]].push([a,b,c]);}
 const append=(v,g)=>{const i=verts.length;verts.push(v);tag.push(g);return i;};
 function clip(f,field,group){
  const cache=new Map(),newIds=new Set(),out=[],edges=new Map(),next=new Map();
  const cut=(a,b,fa,fb)=>{const key=a<b?a+":"+b:b+":"+a;if(cache.has(key))return cache.get(key);const t=fa/(fa-fb),v=verts[a].map((x,k)=>x+(verts[b][k]-x)*t),i=append(v,group);cache.set(key,i);newIds.add(i);return i;};
  for(const tri of f){const poly=[];for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],fa=field(verts[a]),fb=field(verts[b]);if(fa>=0)poly.push(a);if((fa>=0)!==(fb>=0))poly.push(cut(a,b,fa,fb));}if(poly.length<3)continue;for(let i=1;i<poly.length-1;i++)out.push([poly[0],poly[i],poly[i+1]]);for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length];if(!newIds.has(a)||!newIds.has(b))continue;const key=a<b?a+":"+b:b+":"+a;if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}}
  for(const [a,b] of edges.values()){if(next.has(a))throw Error("Ambiguous surgical edge");next.set(a,b);}
  const loops=[];while(next.size){const start=next.keys().next().value,loop=[];let i=start;do{loop.push(i);const n=next.get(i);if(n===undefined)throw Error("Unclosed surgical edge");next.delete(i);i=n;}while(i!==start);if(loop.length>2)loops.push(loop);}
  return {faces:out,loops};
 }
 const center=loop=>[0,1,2].map(k=>loop.reduce((s,i)=>s+verts[i][k],0)/loop.length);
 const distance=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]));
 function cap(f,l,g){const c=append(center(l),g);for(let i=0;i<l.length;i++)f.push([l[(i+1)%l.length],l[i],c]);}
 function primary(result,g){result.loops.sort((a,b)=>b.length-a.length);const l=result.loops.shift();if(!l||l.length<20)throw Error("Sculpt attachment rim missing");for(const small of result.loops)cap(result.faces,small,g);return l;}
 const sample=(loop,n)=>{const a=loop.map(i=>verts[i]),lengths=[0];for(let i=0;i<a.length;i++)lengths.push(lengths[i]+distance(a[i],a[(i+1)%a.length]));let k=0;return Array.from({length:n},(_,i)=>{const d=lengths[a.length]*i/n;while(k<a.length-1&&lengths[k+1]<d)k++;const t=(d-lengths[k])/Math.max(1e-9,lengths[k+1]-lengths[k]);return a[k].map((x,j)=>x+(a[(k+1)%a.length][j]-x)*t);});};
 function stitch(f,a,b){
  let i=0,j=0;while(i<a.length||j<b.length){const ai=a[i%a.length],bj=b[j%b.length];if(j===b.length||(i<a.length&&(i+1)/a.length<=(j+1)/b.length)){f.push([a[(i+1)%a.length],ai,bj]);i++;}else{f.push([ai,bj,b[(j+1)%b.length]]);j++;}}
 }
 function loft(f,a,b,g,bulge,grooves){
  b=[...b].reverse();const n=96,sa=sample(a,n),ta=sample(a,16);
  let best=Infinity,chosen=b;
  for(let k=0;k<b.length;k++){const candidate=b.slice(k).concat(b.slice(0,k)),sb=sample(candidate,16);let error=0;for(let q=0;q<16;q++)error+=distance(ta[q],sb[q])**2;if(error<best){best=error;chosen=candidate;}}
  b=chosen;const sb=sample(b,n),ca=center(a),cb=center(b);let prev=a;
  for(let r=1;r<=8;r++){const t=r/9,arc=Math.sin(Math.PI*t),ring=[];
   for(let q=0;q<n;q++){const mid=ca.map((x,k)=>x*(1-t)+cb[k]*t),mix=sa[q].map((x,k)=>x*(1-t)+sb[q][k]*t),ridge=1+arc*(.09+grooves*.035*Math.cos(q*2*Math.PI*12/n+t*.5));const v=mix.map((x,k)=>mid[k]+(x-mid[k])*(1+arc*(.025+grooves*.023*Math.cos(q*2*Math.PI*12/n+t*.5))));v[2]-=bulge*arc*(.55+.45*Math.cos(Math.PI*t/2));v[0]+=(cb[0]-ca[0])*.18*arc;ring.push(append(v,g));}
   stitch(f,prev,ring);prev=ring;
  }
  stitch(f,prev,b);
 }
 // Delete obsolete shoulder locks and close their cut surfaces.
 let h=clip(faces[0],([x,y,z])=>Math.max(y+.125,.205-Math.abs(x+.026),z-.17),0);
 for(const l of h.loops)cap(h.faces,l,0);
 const bridges=[];
 // Preserve the jaw/neck opening exactly. Remove the old fused scalp and
 // every old tail component; replace with one connected, newly built hair mesh.
 const jaw=clip(h.faces,([x,y,z])=>y+.32+Math.min(.045,Math.max(0,z-.19)*.15),0),jawRim=primary(jaw,0);
 // Remove old pointed side locks without cutting the forehead, nose, lips,
 // or the welded neck opening. Keep the cut above the jaw and behind the cheeks.
 const clean=clip(jaw.faces,([x,y,z])=>{
  const side=Math.abs(x+.026),front=z;
  const lowerSide=Math.max(y-.24,-.26-y,front-.285,.36-side);
  return Math.max(lowerSide, .13-front);
 },0);
 // Only adopt a trim when the measured jaw attachment is intact.
 if(jawRim.every(id=>clean.faces.some(tri=>tri.includes(id)))){
  for(const loop of clean.loops)cap(clean.faces,loop,0);
  jaw.faces=clean.faces;
 }
 for(let g=1;g<faces.length;g++)faces[g]=[];
 // Continuous crown, swept fringe and nape. All circumferential seams share
 // indices. The two tail sockets are cut from this same surface.
 const TAU=2*Math.PI,segments=240,rows=76,cx=-.026;
 // .223: recover the .219 head/neck unchanged. Refit ONLY the outer
 // crown to its actual surface with a thin cap and a swept irregular fringe.
 const skullTris=jaw.faces.map(t=>{const p=t.map(i=>[verts[i][0]-cx,verts[i][1]-.39,verts[i][2]+.025]);const lo=[0,1,2].map(k=>Math.min(...p.map(v=>v[k]))),hi=[0,1,2].map(k=>Math.max(...p.map(v=>v[k])));return {p,lo,hi,c:lo.map((x,k)=>(x+hi[k])*.5)};});
 const buildBVH=ts=>{const lo=[0,1,2].map(k=>ts.reduce((m,t)=>Math.min(m,t.lo[k]),Infinity)),hi=[0,1,2].map(k=>ts.reduce((m,t)=>Math.max(m,t.hi[k]),-Infinity));if(ts.length<=12)return {lo,hi,ts};let axis=0;for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;ts.sort((a,b)=>a.c[axis]-b.c[axis]);const mid=ts.length>>1;return {lo,hi,left:buildBVH(ts.slice(0,mid)),right:buildBVH(ts.slice(mid))};};
 const tree=buildBVH(skullTris);
 const surface=(a,theta)=>{const d=[Math.sin(theta)*Math.sin(a),Math.cos(theta),Math.sin(theta)*Math.cos(a)],todo=[tree];let hit=0;
  while(todo.length){const node=todo.pop();let near=0,far=Infinity,ok=true;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-9){if(node.lo[k]>0||node.hi[k]<0){ok=false;break;}}else{let a=node.lo[k]/d[k],b=node.hi[k]/d[k];if(a>b){const x=a;a=b;b=x;}near=Math.max(near,a);far=Math.min(far,b);if(near>far){ok=false;break;}}}if(!ok||far<hit)continue;if(node.ts){for(const tr of node.ts){const [a,b,c]=tr.p,e=b.map((x,k)=>x-a[k]),f=c.map((x,k)=>x-a[k]),h=[d[1]*f[2]-d[2]*f[1],d[2]*f[0]-d[0]*f[2],d[0]*f[1]-d[1]*f[0]],det=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];if(Math.abs(det)<1e-10)continue;const u=-(a[0]*h[0]+a[1]*h[1]+a[2]*h[2])/det;if(u<0||u>1)continue;const q=[-a[1]*e[2]+a[2]*e[1],-a[2]*e[0]+a[0]*e[2],-a[0]*e[1]+a[1]*e[0]],v=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/det;if(v<0||u+v>1)continue;const t=(f[0]*q[0]+f[1]*q[1]+f[2]*q[2])/det;if(t>hit)hit=t;}}else todo.push(node.left,node.right);
  }return hit;
 };
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 // Fit rays are smoothed to avoid copying little defects into the hair.
 // No artificial spherical minimum radius, which caused the bowl shape.
 const grid=Array.from({length:segments},(_,k)=>Array.from({length:97},(_,r)=>surface(k*TAU/segments,r*Math.PI/96)));
 const exactAt=(a,t)=>{const k=((a/TAU*segments)%segments+segments)%segments,i=Math.floor(k),u=k-i,q=Math.min(95.999,t/Math.PI*96),j=Math.floor(q),v=q-j;return (grid[i][j]*(1-v)+grid[i][j+1]*v)*(1-u)+(grid[(i+1)%segments][j]*(1-v)+grid[(i+1)%segments][j+1]*v)*u;};
 // Broad, continuous fit; never transfer the fine bumps of the old scalp.
 const fit=(a,t)=>{let sum=0,total=0;for(let k=-12;k<=12;k+=3)for(let j=-6;j<=6;j+=2){const w=Math.exp(-k*k/60-j*j/15);const q=exactAt(a+k*TAU/segments,Math.max(0,Math.min(Math.PI,t+j*Math.PI/96)));sum+=w*q;total+=w;}return sum/total;};
 const edgeAt=a=>{const front=Math.max(0,Math.cos(a)),rear=Math.max(0,-Math.cos(a)),side=Math.abs(Math.sin(a)),signed=wrap(a);
  let fringe=0;for(const [c,dep,w] of [[-.78,.10,.21],[-.38,.16,.22],[.04,.18,.21],[.46,.11,.18],[.80,.06,.15]])fringe+=dep*Math.exp(-Math.pow(wrap(signed-c)/w,2));
  const edgeY=.40+.25*front-.48*rear+.065*side+.10*Math.sin(a)*front-fringe*front;
  return Math.acos(Math.max(-.97,Math.min(.97,(edgeY-.39)/.575)));
 };
 const radiusAt=(a,theta)=>{const dx=Math.sin(theta)*Math.sin(a),dy=Math.cos(theta),dz=Math.sin(theta)*Math.cos(a),front=Math.max(0,Math.cos(a)),rear=Math.max(0,-Math.cos(a)),t=Math.min(1,theta/edgeAt(a));
  const flow=a+.54*Math.sin(theta*1.7)*Math.sin(a)+.76*theta*front+.12*Math.sin(2*a)*rear;
  let ridge=0;for(const [c,w,h] of locks)ridge+=h*Math.exp(-Math.pow(wrap(flow-c)/w,2));
  const detail=ridge*Math.pow(Math.sin(theta),.85)*(1-.70*Math.pow(t,10))+.0018*Math.cos(39*flow+2*theta)*Math.sin(theta);
  const ell=1/Math.hypot(dx/.505,dy/.53,dz/(dz>0?.56:.475));
  const root=Math.exp(-Math.pow((Math.abs(dx)-.87)/.22,2)-Math.pow((dy-.24)/.27,2)-Math.pow((dz+.22)/.36,2));
  return Math.max(ell,fit(a,theta)+.010)+detail+.012*root;
 };
 // Swept locks have unequal widths, curved trajectories, feathered tips.
 const locks=[[-2.88,.16,.013],[-2.44,.18,.017],[-1.98,.20,.017],[-1.54,.15,.016],[-1.03,.20,.018],[-.59,.14,.024],[-.22,.12,.025],[.13,.15,.023],[.49,.16,.020],[.91,.18,.017],[1.43,.19,.019],[1.93,.19,.017],[2.42,.18,.017],[2.92,.14,.014]];
 let hairFaces=[],last=null;
 // Fair ONLY old hair/scalp points underneath the replacement crown.
 // Leave the face and neck coordinates byte-identical to the .219 base.
 // The thin replacement is a real surface with room for the original head,
 // not a minimum-radius shell that gets thicker to hide defects.
 const protectedRim=new Set(jawRim);
 for(const i of new Set(jaw.faces.flat())){
  if(protectedRim.has(i))continue;
  const v=verts[i],dx=v[0]-cx,dy=v[1]-.39,dz=v[2]+.025,rad=Math.hypot(dx,dy,dz);
  if(rad<.01)continue;
  const theta=Math.atan2(Math.hypot(dx,dz),dy),az=Math.atan2(dx,dz),edge=edgeAt(az);
  // No changes to the face: the visible front cheek/eye/nose/lip surface
  // is outside this strictly upper/rear hair-only region.
  if(theta>edge-.035 || (v[2]>.25&&v[1]<.49))continue;
  const limit=radiusAt(az,theta)-.018;
  if(rad>limit){const q=limit/rad;v[0]=cx+dx*q;v[1]=.39+dy*q;v[2]=-.025+dz*q;}
 }
 // .225: A thin fitted foundation plus independently sculpted tapered locks.
 // The entire rear surface extends down to the nape and has a curved profile.
 const rearFactor=a=>{const v=Math.max(0,-Math.cos(a));return v*v*(3-2*v);};
 const edge225=a=>{const w=rearFactor(a);return edgeAt(a)*(1-w)+(2.88-.10*Math.abs(Math.sin(a)))*w;};
 const rad225=(a,theta)=>{
  const w=rearFactor(a),dx=Math.sin(theta)*Math.sin(a),dy=Math.cos(theta),dz=Math.sin(theta)*Math.cos(a);
  const ell=1/Math.hypot(dx/.50,dy/(dy>=0?.53:.705),dz/(dz>=0?.56:.51));
  const fitRear=Math.max(ell,fit(a,theta)+.021,exactAt(a,theta)+.012);
  const old=radiusAt(a,Math.min(theta,edgeAt(a)));
  return old*(1-w)+fitRear*w;
 };
 const surf225=(a,t,offset=0)=>{
   const theta=edge225(a)*t,rad=rad225(a,theta)+offset;
   return [cx+rad*Math.sin(theta)*Math.sin(a),.39+rad*Math.cos(theta),-.025+rad*Math.sin(theta)*Math.cos(a)];
 };
 const hairPaintStart=verts.length,batPaint=new Map();
 const pole=append([cx,.39+radiusAt(0,0),-.025],0);
 for(let r=1;r<=rows;r++){
  const t=r/rows,ring=[];
  for(let k=0;k<segments;k++)ring.push(append(surf225(k*TAU/segments,t),0));
  if(!last){for(let k=0;k<segments;k++)hairFaces.push([pole,ring[k],ring[(k+1)%segments]]);}
  else stitch(hairFaces,last,ring);last=ring;
 }
 const inner=last.map(i=>{const [x,y,z]=verts[i];return append([cx+(x-cx)*.95,y+.018,-.025+(z+.025)*.95],0);});
 stitch(hairFaces,last,inner);cap(hairFaces,inner,0);
 // Closed, gently flattened ribbon volumes. Each lock has its own curve,
 // width, height, taper, orientation and root; their edges overlap.
 const lockFaces=[];
 function sculptLock(path,width,height){
   const N=16,R=32,loops=[];
   for(let r=0;r<=R;r++){
     const t=r/R,mid=path(t),lo=path(Math.max(0,t-.003)),hi=path(Math.min(1,t+.003));
     const d=hi.map((x,k)=>x-lo[k]),dl=Math.hypot(...d)||1,T=d.map(x=>x/dl);
     const radial=[mid[0]-cx,mid[1]-.39,mid[2]+.025],dot=radial.reduce((v,x,k)=>v+x*T[k],0);
     let U=radial.map((x,k)=>x-dot*T[k]),ul=Math.hypot(...U)||1;U=U.map(x=>x/ul);
     const V=[T[1]*U[2]-T[2]*U[1],T[2]*U[0]-T[0]*U[2],T[0]*U[1]-T[1]*U[0]];
     const taper=(.62+.38*Math.sin(Math.PI*t))*(1-.89*Math.pow(t,7)),w=width*taper,h=height*Math.sin(Math.PI*t*.96)*taper;
     const ring=[];
     for(let k=0;k<N;k++){
       const q=k*TAU/N,c=Math.cos(q),v=Math.sin(q),ridge=1+.07*Math.cos(q*5+t*2);
       ring.push(append(mid.map((x,j)=>x+V[j]*w*c+U[j]*h*v*ridge),0));
     }
     loops.push(ring);
   }
   cap(lockFaces,[...loops[0]].reverse(),0);
   for(let i=1;i<loops.length;i++)stitch(lockFaces,loops[i-1],loops[i]);
   cap(lockFaces,loops[loops.length-1],0);
 }
 const lerp=(a,b,t)=>a+(b-a)*t;
 for(const sign of [-1,1]){
   for(let k=0;k<7;k++){
     const j=k/6,startA=sign*(Math.PI-.016-.025*j),startT=.985-.79*j;
     const endA=sign*1.81,endT=.67-.13*j;
     const path=t=>{
       const e=t*t*(3-2*t),a=lerp(startA,endA,e)+sign*.045*Math.sin(Math.PI*t)*(1-j);
       const v=lerp(startT,endT,e)-.045*Math.sin(Math.PI*t)*(1-j);
       return surf225(a,Math.max(.05,Math.min(1,v)),-.009+.006*Math.sin(Math.PI*t));
     };
     sculptLock(path,.078+.022*Math.sin(j*Math.PI),.020+.004*Math.sin(j*Math.PI));
   }
   for(let k=0;k<3;k++){
     const j=k/2,startA=sign*(2.62-.31*j),startT=.995-.045*j;
     sculptLock(t=>{const e=t*t*(3-2*t);return surf225(lerp(startA,sign*1.86,e),lerp(startT,.65+.09*j,e),-.008+.005*Math.sin(Math.PI*t));},.070,.019);
   }
 }
 // High side ties grow directly out of openings in the crown. Smooth swept
 // cross sections make each tail a broad S-wave with a tapered curling tip.
 for(const [group,sign] of [[1,-1],[4,1]]){
  const target=[cx+sign*.52,.55,-.15];
  const hole=clip(hairFaces,([x,y,z])=>Math.hypot((x-target[0])/.19,(y-target[1])/.145,(z-target[2])/.17)-1,0);
  const root=primary(hole,0);hairFaces=hole.faces;
  const rootCenter=center(root),origin=[rootCenter[0]+sign*.035,rootCenter[1]+.008,rootCenter[2]-.018],N=144,R=112;
  let prev=root;
  const path=t=>{
   const reach=.13*(1-Math.exp(-t*9))+.085*Math.sin(t*TAU*1.25)+.145*Math.pow(t,6);
   return [origin[0]+sign*reach,origin[1]-2.03*t+.095*Math.sin(Math.PI*t)*Math.exp(-t*7)+.095*Math.pow(t,12),origin[2]-.19*Math.sin(Math.PI*t*.75)-.09*Math.sin(t*TAU*1.1)+.08*Math.pow(t,8)];
  };
  let phase=0,orientation=1;
  for(let r=1;r<=R;r++){
   const t=r/(R+1),mid=path(t),a0=path(Math.max(0,t-.004)),a1=path(Math.min(1,t+.004));
   const dx=a1[0]-a0[0],dy=a1[1]-a0[1],dz=a1[2]-a0[2],len=Math.hypot(dx,dy,dz)||1;
   const tangent=[dx/len,dy/len,dz/len],sideLen=Math.hypot(dx,dy)||1,u=[-dy/sideLen,dx/sideLen,0];
   const w=[tangent[1]*u[2]-tangent[2]*u[1],tangent[2]*u[0]-tangent[0]*u[2],tangent[0]*u[1]-tangent[1]*u[0]];
   const tie=1-.31*Math.exp(-Math.pow((t-.085)/.043,2));
   const width=(.165+.095*Math.sin(Math.PI*Math.min(1,t*1.42))+.022*Math.sin(t*TAU*2+.4))*tie*Math.pow(1-t,.40);
   const depth=width*(.83+.09*Math.sin(t*TAU));
   const point=a=>{const flow=a+.20*Math.sin(t*TAU)+.12*Math.sin(3*a+t*5),lock=.5+.5*Math.cos(6*flow+2.8*t);
    const groove=1+.21*Math.pow(lock,2)-.085+.036*Math.cos(17*flow-3*t)+.018*Math.cos(37*flow+5*t);
    return mid.map((v,k)=>v+groove*(u[k]*width*Math.cos(a)+w[k]*depth*Math.sin(a)));};
   if(r===1){
    const rr=sample(root,N);let best=Infinity;
    for(const dir of [-1,1])for(let k=0;k<N;k++){let e=0;for(let q=0;q<N;q++){const b=point((k+dir*q)*TAU/N);e+=distance(rr[q],b)**2;}if(e<best){best=e;phase=k*TAU/N;orientation=dir;}}
   }
   const rootSample=sample(root,N),blend=Math.min(1,t/.068),ease=blend*blend*(3-2*blend);
   const ring=Array.from({length:N},(_,q)=>{const v=point(phase+orientation*q*TAU/N);return append(v.map((x,k)=>rootSample[q][k]*(1-ease)+x*ease),group);});
   stitch(hairFaces,prev,ring);prev=ring;
  }
  const tip=append(path(1),group);for(let k=0;k<prev.length;k++)hairFaces.push([prev[(k+1)%prev.length],prev[k],tip]);
  // Ruffled fabric scrunchie around the high tie, followed by a small
  // three-dimensional bat ornament on its outward/front-facing surface.
  const ag=8,tc=.085,at=path(tc),T=48,M=16,scr=[];
  const p0=path(tc-.005),p1=path(tc+.005),d=p1.map((v,k)=>v-p0[k]),l=Math.hypot(...d),axis=d.map(v=>v/l),ul=Math.hypot(d[0],d[1]),su=[-d[1]/ul,d[0]/ul,0],sv=[axis[1]*su[2]-axis[2]*su[1],axis[2]*su[0]-axis[0]*su[2],axis[0]*su[1]-axis[1]*su[0]];
  for(let i=0;i<T;i++){
   const a=i*TAU/T,ring=[];const pleat=.012*Math.sin(12*a)+.006*Math.sin(24*a+.7);
   for(let j=0;j<M;j++){const b=j*TAU/M,rad=.126+(.035+pleat)*Math.cos(b),axial=(.045+pleat*.55)*Math.sin(b);ring.push(append(at.map((v,k)=>v+rad*(su[k]*Math.cos(a)+sv[k]*Math.sin(a))+axis[k]*axial),ag));}
   scr.push(ring);
  }
  for(let i=0;i<T;i++)stitch(hairFaces,scr[i],scr[(i+1)%T]);
  // .228: retain the red fabric band; omit all bat ornament geometry.

 }
 for(const face of hairFaces)bridges.push(face);for(const face of lockFaces)bridges.push(face);
 // .214: align the complete head to the measured donor neck, then sculpt a
 // fresh petite neck. All head and hair vertices retain their relative shape.
 const jc=center(jawRim);
 // Seat the jaw directly on the intact Harley neck, with a small overlap.
 const headShift=[neck.cx-jc[0]*.34,neck.top-.004-(.535+(jc[1]+.37)*.34),neck.cz-(jc[2]*.34-.018)];
 // Sculpt rear crown and side roots without moving the face-facing vertices.
 const ss=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 let crownMoved=0;
 for(let i=0;i<verts.length;i++){const v=verts[i];if(tag[i]===0){const [x,y,z]=v;
 // New crown geometry is final; do not distort it with the old crown correction.
 }v[0]+=headShift[0]/.34;v[1]+=headShift[1]/.34;v[2]+=headShift[2]/.34;}
 const hairPaintEnd=verts.length;
 // Neck isolation: no donor-to-jaw bridge or jaw reshaping.
 cap(jaw.faces,jawRim,0);
 const base=[];
 faces[0]=jaw.faces;
 const all=faces.flat().concat(bridges),used=new Map(),positions=[],groups=[],paint=[],indices=[];
 for(const tri of all)for(const old of tri){if(!used.has(old)){used.set(old,groups.length);positions.push(...verts[old]);groups.push(tag[old]);paint.push(batPaint.get(old)??(tag[old]===8?2:old>=hairPaintStart&&old<hairPaintEnd?1:0));}indices.push(used.get(old));}
 const edgeCounts=new Map();for(let i=0;i<indices.length;i+=3){for(let k=0;k<3;k++){const a=indices[i+k],b=indices[i+(k+1)%3],key=a<b?a+":"+b:b+":"+a;edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}}
 const seam=base.map(i=>used.get(i)),seamEdges=new Set(seam.map((a,k)=>{const b=seam[(k+1)%seam.length];return a<b?a+":"+b:b+":"+a;}));
 if(positions.some(v=>!Number.isFinite(v))||indices.some(i=>i>=groups.length)||[...edgeCounts].some(([k,n])=>n!==(seamEdges.has(k)?1:2)))throw Error("Invalid sculpt geometry");
 return {positions:new Float32Array(positions),indices:new Uint32Array(indices),groups,paint,headShift,seam,crownMoved,jawOpening:jawRim.map(i=>[verts[i][0]*.34,.535+(verts[i][1]+.37)*.34,verts[i][2]*.34-.018])};
}
function buildVictoriaRig(donor,head){
  const {json:j,bin}=readRigGLB(donor),raw=readRigGLB(head);
  const body=j.meshes[0].primitives.find(p=>j.materials[p.material]?.name==='Fitted body skin');
  const source=raw.json.meshes?.[0]?.primitives?.[0];
  const joint=j.skins[0].joints.findIndex(i=>j.nodes[i].name==='Head');
  if(!body||!source||joint<0)throw Error('Victoria requires the Harley rig and head sculpt');
  const read=(id,Type,width)=>{
    const a=raw.json.accessors[id],v=raw.json.bufferViews[a.bufferView],n=Type.BYTES_PER_ELEMENT;
    if(a.sparse)throw Error('Unsupported sculpt accessor');
    const offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||width*n,out=new Type(a.count*width);
    for(let i=0;i<a.count;i++)out.set(new Type(raw.bin.buffer,raw.bin.byteOffset+offset+i*stride,width),i*width);
    return out;
  };
  const p=read(source.attributes.POSITION,Float32Array,3);
  // Preserve the approved full-detail Victoria face and long pigtail topology.
  const ia=raw.json.accessors[source.indices],idx=read(source.indices,ia.componentType===5125?Uint32Array:ia.componentType===5123?Uint16Array:Uint8Array,1);
  if(p.length/3<12000||idx.length%3!==0||idx.some(i=>i>=p.length/3))throw Error('Victoria full-detail sculpt is required');
  // .209: retain the approved facial sculpt. Fair only the obsolete low side
  // locks and the new pigtail attachment zones, never the eyes, mouth or nose.
  const approvedLayout=p.length/3===34404;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const jointByName=name=>j.skins[0].joints.findIndex(i=>j.nodes[i].name===name);
  const neckJoint=jointByName('Neck');
  const chainFor=side=>['Hair.','HairMid.','HairTip.'].map(n=>jointByName(n+side));
  const chains={R:chainFor('R'),L:chainFor('L')};
  if(neckJoint<0||Object.values(chains).some(c=>c.some(k=>k<0)))throw Error('Victoria hair and neck joints missing');
  const pa=j.accessors[body.attributes.POSITION];
  if(!approvedLayout)throw Error('Chloe approved sculpt required');
  const donorCut=copyHarleyNeck(j,bin,body);
  const rim=donorCut.rim.map(i=>donorCut.pos[i]),bounds=k=>[Math.min(...rim.map(v=>v[k])),Math.max(...rim.map(v=>v[k]))];
  const xb=bounds(0),yb=bounds(1),zb=bounds(2);
  const neck={cx:(xb[0]+xb[1])/2,cz:(zb[0]+zb[1])/2,top:yb[1],y:(yb[0]+yb[1])/2,rim};
  const sculpt=sculptVictoriaTopology(p,idx,neck);
  const P=new Float32Array(sculpt.positions.length),C=new Float32Array(sculpt.groups.length*4);
  const weights=new Float32Array(sculpt.groups.length*4),joints=new Uint16Array(weights.length),UV=new Float32Array(sculpt.groups.length*2);
  // .227: high-resolution surface texture for facial details. Vertex
  // colors only separate the skin, hair, cloth and solid-white accessories.
  const linear=n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);};
  const rgb=(r,g,b)=>[linear(r),linear(g),linear(b),1];
  const skin=rgb(241,231,235),hair=rgb(25,24,33),hairLight=rgb(48,48,61),band=rgb(183,25,49),bat=rgb(250,248,245);
  const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
  const unshift=(x,y,z)=>[x-(sculpt.headShift?.[0]||0)/.34+.026,y-(sculpt.headShift?.[1]||0)/.34,z-(sculpt.headShift?.[2]||0)/.34];
  const oldHair=(X,Y,Z)=>{const A=Math.abs(X);return (Z<.075&&Y>-.24)||(A>.385&&Y>.24)||(Y>.60&&Z<.51)||(A>.30&&Y>.48&&Z<.45)||(A>.34&&Y<.15&&Z<.27);};
  const palette=(v,x,y,z)=>{
   const role=sculpt.paint[v],g=sculpt.groups[v];
   if(role===2)return band;if(role===3||role===4)return bat;
   if(role===1)return mix(hair,hairLight,.22+.18*(.5+.5*Math.sin(16*x+9*y+5*z)));
   if(g===7)return skin;
   const [X,Y,Z]=unshift(x,y,z);
   return oldHair(X,Y,Z)?hair:skin;
  };
  const facialUV=(v,x,y,z)=>{
   const [X,Y,Z]=unshift(x,y,z);
   if(sculpt.paint[v]!==0||sculpt.groups[v]===7||Z<.245||oldHair(X,Y,Z))return [.995,.995];
   return [Math.max(.005,Math.min(.955,(X+.60)/1.20*.96)),Math.max(.005,Math.min(.955,(.85-Y)/1.30*.96))];
  };
  // Texture is a white multiplier outside each accurately bounded feature.
  // Every pixel is independent of the original coarse facial triangulation.
  const makeFaceTexture=()=>{
    const N=1024,canvas=document.createElement('canvas');canvas.width=canvas.height=N;
    const ctx=canvas.getContext('2d'),im=ctx.createImageData(N,N),D=im.data;
    const clamp=t=>Math.max(0,Math.min(1,t)),ss=t=>{t=clamp(t);return t*t*(3-2*t);};
    const mask=(d,w)=>1-ss((d-1+w)/(2*w));
    const gauss=(x,y,rx,ry)=>Math.exp(-((x/rx)**2+(y/ry)**2));
    const freckles=[];let seed=71;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let k=0;k<68;k++){const side=k%2?1:-1;freckles.push([side*(.055+.25*rand()),.105+.045*(rand()-.5)-.08*rand(),.0023+.0027*rand(),.13+.12*rand()]);}
    for(let py=0;py<N;py++)for(let px=0;px<N;px++){
      const i=(py*N+px)*4,X=px/(N*.96)*1.2-.60,Y=.85-py/(N*.96)*1.30,A=Math.abs(X);
      let c=[255,255,255];
      const tint=(t,r,g,b)=>{t=clamp(t);c[0]+=(r-c[0])*t;c[1]+=(g-c[1])*t;c[2]+=(b-c[2])*t;};
      if(px<N*.96&&py<N*.96){
        const cheek=gauss(A-.254,Y-.095,.105,.062),nose=gauss(X,Y-.014,.059,.048);
        tint(.24*cheek+.12*nose,244,180,190);
        if(Y>.025&&Y<.155&&A<.33)for(const [fx,fy,r,a] of freckles){const d=((X-fx)/r)**2+((Y-fy)/r)**2;if(d<2)tint(a*Math.exp(-d*1.4),161,108,115);}
        // Eye mask follows the sculpted almond rim; the iris is entirely
        // inside the sclera, with small pupils and a pinpoint catchlight.
        const ex=A-.227,ey=Y-.260,tilt=ey-.065*ex;
        const ed=Math.hypot(ex/.137,tilt/.104),eye=mask(ed,.032);
        if(ed<1.05){
          tint(eye,250,254,254);
          const id=Math.hypot((ex+.004)/.069,(ey+.002)/.076);
          const ring=mask(id,.035)*eye;
          const radial=.5+.5*Math.cos(Math.atan2(ey+.002,ex+.004)*21+id*17);
          const edge=ss((id-.72)/.28);
          tint(ring,73-29*edge+9*radial,147-54*edge+8*radial,159-47*edge+7*radial);
          tint(mask(id/.48,.075)*eye,16,22,31);
          tint(gauss(ex+.027,ey-.032,.010,.012)*eye,255,255,255);
          const lash=gauss(ed-1,0,.028,1)*ss((ey+.018)/.09);
          tint(.76*lash,49,39,49);
        }
        const bx=(A-.219)/.137,arch=.433+.027*(1-bx*bx)+.011*bx;
        if(Math.abs(bx)<1){const w=.0135*Math.pow(1-bx*bx,.55);tint(.89*mask(Math.abs(Y-arch)/Math.max(w,.0001),.17),48,41,50);}
        const mx=A/.168,smile=-.073+.050*mx*mx;
        if(mx<1){
          const dy=Y-smile,w=.017*Math.pow(1-mx*mx,.62);
          const lip=mask(Math.abs(dy)/Math.max(w,.0001),.20);
          tint(lip*.83,184,66,91);
          tint(lip*.28*gauss(X,dy+.006,.11,.009),236,144,160);
          tint(.32*gauss(dy,0,.0028,1)*Math.pow(1-mx*mx,.5),113,40,63);
        }
      }
      D[i]=Math.round(c[0]);D[i+1]=Math.round(c[1]);D[i+2]=Math.round(c[2]);D[i+3]=255;
    }
    ctx.putImageData(im,0,0);const raw=atob(canvas.toDataURL('image/png').split(',')[1]);
    return Uint8Array.from(raw,c=>c.charCodeAt(0));
  };
  for(let v=0;v<sculpt.groups.length;v++){
    const i=v*3,x=sculpt.positions[i],y=sculpt.positions[i+1],z=sculpt.positions[i+2],g=sculpt.groups[v];
    P[i]=x*.34;P[i+1]=.535+(y+.37)*.34;P[i+2]=z*.34-.018;
    C.set(palette(v,x,y,z),v*4);UV.set(facialUV(v,x,y,z),v*2);
    let a=joint,b=joint,t=0;
    if(g===7){a=neckJoint;b=joint;t=smooth((P[i+1]-neck.y)/.038);}
    else if(g>0&&g!==8){
      const [root,mid,tip]=chains[g<=3?'R':'L'];
      const originalY=y-(sculpt.headShift?.[1]||0)/.34;
      if(originalY>-.20){a=joint;b=root;t=smooth((.41-originalY)/.61);}
      else if(originalY>-.94){a=root;b=mid;t=smooth((-.20-originalY)/.74);}
      else {a=mid;b=tip;t=smooth((-.94-originalY)/.62);}
    }
    joints[v*4]=a;joints[v*4+1]=b;weights[v*4]=1-t;weights[v*4+1]=t;
  }
  // Shared indices along the seam; no overlapping cap or duplicated ring.
 // Discard the previous combined body completely. The new head primitive
 // contains only the head and hair; the complete donor body is copied separately.
 if(sculpt.groups.includes(7))throw Error('Unexpected generated neck');
 const pos=P,colors=C,indices=sculpt.indices,normals=new Float32Array(P.length),mergedJoints=joints,mergedWeights=weights,uvList=UV;
 const seamIds=new Set();
  B.VertexData.ComputeNormals(pos,indices,normals);
  const chunks=[{at:0,bytes:bin}];let end=bin.length;
  function add(array,type,componentType,width,bounds=false){
    const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    end=(end+3)&~3;const at=end;end+=bytes.length;chunks.push({at,bytes});
    const bufferView=j.bufferViews.push({buffer:0,byteOffset:at,byteLength:bytes.length})-1;
    const a={bufferView,componentType,type,count:array.length/width};
    if(bounds){a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity);for(let i=0;i<array.length;i++){const k=i%width;a.min[k]=Math.min(a.min[k],array[i]);a.max[k]=Math.max(a.max[k],array[i]);}}
    return j.accessors.push(a)-1;
  }
  // Rebind the actual three hair pivots to the center of Victoria's sculpted tails.
  // Harley's original pivots are far outside these lower-back pigtails.
  if(approvedLayout){
    const sk=j.skins[0],ma=j.accessors[sk.inverseBindMatrices],mv=j.bufferViews[ma.bufferView];
    const start=(mv.byteOffset||0)+(ma.byteOffset||0);
    if(ma.componentType!==5126||ma.type!=='MAT4'||(mv.byteStride&&mv.byteStride!==64))throw Error('Unsupported Victoria bind matrices');
    const inverse=new Float32Array(bin.slice(start,start+ma.count*64).buffer);
    const headWorld=[-inverse[joint*16+12],-inverse[joint*16+13],-inverse[joint*16+14]];
    for(const side of ['R','L']){
      let parent=headWorld;
      const range=side==='R'?[15448,24926]:[24926,p.length/3];
      const targets=[.41,-.20,-.94];
      for(let k=0;k<3;k++){
        let world=[0,0,0],count=0;
        for(let v=0;v<sculpt.groups.length;v++){
          if(sculpt.groups[v] !== (side==='R'?1:4) || Math.abs(sculpt.positions[v*3+1]-(targets[k]+(sculpt.headShift?.[1]||0)/.34))>.065)continue;
          world[0]+=P[v*3];world[1]+=P[v*3+1];world[2]+=P[v*3+2];count++;
        }
        if(!count)throw Error('Victoria tail cross-section missing');
        world=world.map(x=>x/count);
        const ji=chains[side][k],node=j.nodes[sk.joints[ji]];
        node.translation=world.map((x,a)=>x-parent[a]);
        inverse.set(world.map(x=>-x),ji*16+12);
        parent=world;
      }
    }
    sk.inverseBindMatrices=add(inverse,'MAT4',5126,16);
  }
  const imageBytes=makeFaceTexture();end=(end+3)&~3;const textureAt=end;end+=imageBytes.length;chunks.push({at:textureAt,bytes:imageBytes});
  const textureView=j.bufferViews.push({buffer:0,byteOffset:textureAt,byteLength:imageBytes.length})-1;
  j.images??=[];j.textures??=[];j.samplers??=[];
  const imageIndex=j.images.push({bufferView:textureView,mimeType:'image/png',name:'Chloe facial detail .227'})-1;
  const sampler=j.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071})-1;
  const texture=j.textures.push({source:imageIndex,sampler})-1;
  const face=j.materials.push({name:'Victoria original full-detail clay sculpt',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],baseColorTexture:{index:texture,texCoord:0},metallicFactor:0,roughnessFactor:.64}})-1;
  const suit=j.materials.push({name:'Victoria crimson and midnight vampire suit',doubleSided:true,alphaMode:'OPAQUE',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.75}})-1;
  const clothes={...body,attributes:{...body.attributes},material:suit};
  // Neutral opaque sculpt-stage outfit, with no colored collar or trim.
  
  const costumeColors=new Float32Array(pa.count*4);
  for(let i=0;i<pa.count;i++)costumeColors.set([.70,.70,.70,1],i*4);
  clothes.attributes.COLOR_0=add(costumeColors,'VEC4',5126,4);delete clothes.targets;
  j.meshes[0].primitives=[];
  const duplicateHarleyBody={...body,attributes:{...body.attributes}};
  // Fit the actual donor neck rim to Chloe's actual jaw opening. No new geometry.
  const mean3=points=>[0,1,2].map(k=>points.reduce((sum,p)=>sum+p[k],0)/points.length);
  const plane=points=>{const c=mean3(points);let xx=0,zz=0,xz=0,xy=0,zy=0;for(const p of points){const x=p[0]-c[0],y=p[1]-c[1],z=p[2]-c[2];xx+=x*x;zz+=z*z;xz+=x*z;xy+=x*y;zy+=z*y;}const d=xx*zz-xz*xz;return {c,a:Math.abs(d)>1e-12?(xy*zz-zy*xz)/d:0,b:Math.abs(d)>1e-12?(zy*xx-xy*xz)/d:0};};
  const from=plane(rim),to=plane(sculpt.jawOpening),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const delta=to.c.map((x,k)=>x-from.c[k]);delta[1]+=.008;
  const tiltX=clamp(to.a-from.a,-.35,.35),tiltZ=clamp(to.b-from.b,-.35,.35);
  const radiusX=Math.max(...rim.map(p=>Math.abs(p[0]-from.c[0]))),radiusZ=Math.max(...rim.map(p=>Math.abs(p[2]-from.c[2])));
  const fittedBody=new Float32Array(donorCut.pos.length*3);
  for(let i=0;i<donorCut.pos.length;i++){
    const p=donorCut.pos[i],x=p[0]-from.c[0],z=p[2]-from.c[2];
    const nw=donorCut.ji[i].reduce((sum,id,k)=>sum+(id===neckJoint?donorCut.jw[i][k]:0),0);
    const inRim=donorCut.rim.includes(i);
    const t=inRim?1:smooth(clamp((p[1]-(neck.y-.06))/.06,0,1))*smooth(clamp(nw/.45,0,1))*smooth(clamp((1.7-Math.max(Math.abs(x)/Math.max(.001,radiusX),Math.abs(z)/Math.max(.001,radiusZ)))/.5,0,1));
    fittedBody.set([p[0]+t*delta[0],p[1]+t*(delta[1]+tiltX*x+tiltZ*z),p[2]+t*delta[2]],i*3);
  }
  const fittedNormals=new Float32Array(fittedBody.length);
  B.VertexData.ComputeNormals(fittedBody,donorCut.faces,fittedNormals);
  duplicateHarleyBody.attributes.POSITION=add(fittedBody,'VEC3',5126,3,true);
  duplicateHarleyBody.attributes.NORMAL=add(fittedNormals,'VEC3',5126,3);
  j.meshes[0].primitives=[duplicateHarleyBody,{attributes:{POSITION:add(pos,'VEC3',5126,3,true),NORMAL:add(normals,'VEC3',5126,3),COLOR_0:add(colors,'VEC4',5126,4),TEXCOORD_0:add(new Float32Array(uvList),'VEC2',5126,2),JOINTS_0:add(mergedJoints,'VEC4',5123,4),WEIGHTS_0:add(mergedWeights,'VEC4',5126,4)},indices:add(indices,'SCALAR',5125,1),material:face}];
  delete j.meshes[0].weights;
  j.extras={...j.extras,victoria:true,chloeBody237:{source:'Complete Harley donor body with upper neck rim aligned to Chloe jaw; no new faces',customNeckVertices:0,headShift:sculpt.headShift||null,neckBase:neck.y,bodyTop:neck.top,neckVertices:sculpt.groups.filter(g=>g===7).length,weldedRim:seamIds.size,crownMoved:sculpt.crownMoved,mergedVertices:pos.length/3}};
  const bytes=new Uint8Array(end);for(const item of chunks)bytes.set(item.bytes,item.at);
  j.buffers[0].byteLength=end;return encodeRigGLB(j,bytes).buffer;
}
async function restoreVictoria(donor,owner){
  if(!donor||!owner)return;
  victoriaDonor=donor;const token=++victoriaRevision;let asset=null,character=null,url=null;
  try{
    let head=victoriaHead;
    if(!head){
      try{const response=await fetch('assets/victoria-head.glb');if(response.ok){const candidate=await response.arrayBuffer();readRigGLB(candidate);head=candidate;victoriaHead=candidate;}}catch(e){console.info('Bundled Victoria head not present',e.message);}
    }
    if(!head)head=await savedPartner('get',null,'victoria-head-v207').catch(()=>null);
    if(token!==victoriaRevision||owner!==activeCharacters)return;
    if(!head){
      victoriaMessage('Select Chloe’s supplied GLB to finish her first-time setup.');
      // Never open any menu or HUD automatically during gameplay.
      statusLine.textContent='Chloe head not installed; select the GLB from Menu > Character imports.';return;
    }
    victoriaMessage('Fitting Chloe…');
    const rig=await loadRigAsset(harleyRigURL);
    const fitted=await loadRigAsset('assets/chloe-blender.glb'),animated=attachHarleyClips(fitted,rig);
    if(token!==victoriaRevision||owner!==activeCharacters)return;
    url=URL.createObjectURL(new Blob([animated],{type:'model/gltf-binary'}));
    asset=await B.SceneLoader.LoadAssetContainerAsync('',url,s,null,'.glb');
    if(token!==victoriaRevision||owner!==activeCharacters)return;
    actors[0].metadata={...actors[0].metadata,victoria:true,cleanWardrobe:false,harleyDuplicate:false};
    character=instantiateActor(asset,actors[0],'player-',true,true,true,1,true);
    if(!character.joint('Head')||!character.joint('Hand.R')||!character.coverageCount)throw Error('Victoria rig or opaque coverage unavailable');
    owner.replacePlayer(character,asset);character=null;asset=null;
    victoriaMessage('Chloe ready');statusLine.textContent='Chloe ready';
  }catch(e){console.warn('Chloe setup failed',e);victoriaMessage('Chloe setup failed: '+e.message);}
  finally{character?.dispose();asset?.dispose();if(url)URL.revokeObjectURL(url);}
}

loadCharacters('assets/character.glb');


/* Independent, permanently covered Blender draft. Existing cast is unchanged. */
async function loadSwimDraft(){
  let asset,root;
  try {
    asset=await B.SceneLoader.LoadAssetContainerAsync('', 'assets/swim-draft.glb',s,null,'.glb');
    root=new B.TransformNode('swim-draft-npc',s);
    const mount=new B.TransformNode('swim-draft-mount',s);
    const instance=asset.instantiateModelsToScene(n=>'swim-draft-'+n,false,{doNotInstantiate:true});
    for(const node of instance.rootNodes)node.parent=mount;
    mount.computeWorldMatrix(true);
    for(const mesh of mount.getChildMeshes())mesh.computeWorldMatrix(true);
    const {min,max}=mount.getHierarchyBoundingVectors();
    const scale=1.8/Math.max(.001,max.y-min.y);
    const all=mount.getDescendants(false);
    const find=n=>all.find(o=>o.name==='swim-draft-'+n);
    function pivot(name,anchor,parts){
      const origin=find(anchor);if(!origin)return null;
      origin.computeWorldMatrix(true);
      const p=new B.TransformNode(name,s);p.parent=mount;p.position.copyFrom(origin.getAbsolutePosition());
      p.computeWorldMatrix(true);
      for(const n of parts){const obj=find(n);if(obj)obj.setParent(p);}
      return p;
    }
    const arms=[],legs=[];
    for(const suffix of ['', '.001']){
      arms.push(pivot('draft-arm'+suffix,'Shoulder'+suffix,['Shoulder','Upper arm','Elbow','Forearm','Hand'].map(n=>n+suffix)));
      legs.push(pivot('draft-leg'+suffix,'Swim bottom side'+suffix,['Upper leg','Knee','Lower leg','Foot','Sandal sole','Sandal strap'].map(n=>n+suffix)));
    }
    mount.scaling.setAll(scale);mount.position.set(-(min.x+max.x)*scale/2,-min.y*scale,-(min.z+max.z)*scale/2);
    mount.parent=root;root.position.set(3.5,0,-2.4);
    let phase=0,elapsed=0;
    const visual={limbs:[],parts:[],character:{walkSpeed:1.1,pose(state,dt,cadence){
      const moving=state==='walk'||state==='run';
      if(moving)phase+=dt*7*cadence;
      const target=moving?Math.sin(phase)*.24:0;
      for(let i=0;i<2;i++){const sign=i===0?1:-1;
        if(arms[i]){arms[i].rotation.x+=(sign*target*.65-arms[i].rotation.x)*Math.min(1,dt*12);}
        if(legs[i]){legs[i].rotation.x+=(-sign*target-legs[i].rotation.x)*Math.min(1,dt*12);}
      }
    }}};
    s.onBeforeRenderObservable.add(()=>{
      if(typeof paused!=='undefined'&&paused)return;
      const dt=Math.min(.05,s.getEngine().getDeltaTime()/1000);
      if(!dt)return;
      elapsed+=dt;const angle=elapsed*.13+1.6;
      const tx=3.4*Math.cos(angle),tz=3.4*Math.sin(angle);
      walk(root,visual,tx-root.position.x,tz-root.position.z,.85,dt);
    });
    console.info('Game 2: swimwear Blender draft loaded');
  }catch(error){console.error('Swimwear draft failed',error);root?.dispose();asset?.dispose();}
}
void loadSwimDraft();
