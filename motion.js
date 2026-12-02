// Supplement the imported locomotion clips on the fitted character's own joints.
function addGesture(clips, instance, prefix, name, rotations) {
  const nodes = new Map();
  for (const bone of instance.skeletons[0]?.bones || []) {
    const node = bone.getTransformNode();
    if (node) nodes.set(bone.name.replace(prefix, ''), node);
  }
  if (!Object.keys(rotations).every(key => nodes.has(key))) return;
  const group = new B.AnimationGroup(prefix + name, s);
  for (const [joint, angles] of Object.entries(rotations)) {
    const animation = new B.Animation(name + joint, 'rotationQuaternion', 30,
      B.Animation.ANIMATIONTYPE_QUATERNION, B.Animation.ANIMATIONLOOPMODE_CYCLE);
    animation.setKeys(angles.map(([frame, x, y, z]) => ({
      frame, value: B.Quaternion.FromEulerAngles(x, y, z)
    })));
    group.addTargetedAnimation(animation, nodes.get(joint));
  }
  group.normalize();
  clips.set(name, group);
  instance.animationGroups.push(group);
}

function addCharacterMotions(clips, instance, prefix) {
  for (const [name, sign] of [['turnleft', -1], ['turnright', 1]]) {
    const tracks = {};
    for (const [side, phase] of [['R', 0], ['L', Math.PI]]) {
      for (const joint of ['Thigh', 'Shin', 'Foot', 'UpperArm']) {
        tracks[joint + '.' + side] = Array.from({length: 17}, (_, i) => {
          const beat = Math.sin(i * Math.PI / 8 + phase);
          const lift = Math.max(0, beat);
          const angle = {Thigh: -.28 * lift, Shin: .48 * lift, Foot: -.2 * lift, UpperArm: .10 * beat}[joint];
          return [i * 1.5, angle, joint === 'Thigh' ? .13 * sign * lift : 0, 0];
        });
      }
    }
    tracks.Spine = [[0, 0, sign * .11, 0], [24, 0, sign * .11, 0]];
    addGesture(clips, instance, prefix, name, tracks);
  }
  addGesture(clips, instance, prefix, 'jump', {
    Spine: [[0,0,0,0],[7,.15,0,0],[15,-.07,0,0],[24,.10,0,0],[30,0,0,0]],
    'Thigh.L': [[0,0,0,0],[7,-.27,0,0],[15,-.45,0,0],[24,-.16,0,0],[30,0,0,0]],
    'Thigh.R': [[0,0,0,0],[7,-.27,0,0],[15,-.34,0,0],[24,-.16,0,0],[30,0,0,0]],
    'Shin.L': [[0,0,0,0],[10,.42,0,0],[19,.48,0,0],[30,0,0,0]],
    'Shin.R': [[0,0,0,0],[10,.37,0,0],[19,.39,0,0],[30,0,0,0]],
    'UpperArm.R': [[0,0,0,0],[12,-.45,0,-.23],[30,0,0,0]],
    'UpperArm.L': [[0,0,0,0],[12,-.45,0,.23],[30,0,0,0]]
  });
  addGesture(clips, instance, prefix, 'drag', {
    Spine: [[0,.19,0,-.07],[12,.17,.09,.08],[24,.19,0,-.07]],
    'Thigh.L': [[0,.28,0,0],[12,.34,0,0],[24,.28,0,0]],
    'Thigh.R': [[0,-.12,0,0],[12,-.03,0,0],[24,-.12,0,0]],
    'Forearm.R': [[0,-.37,0,0],[12,-.41,0,0],[24,-.37,0,0]],
    'Forearm.L': [[0,-.34,0,0],[12,-.40,0,0],[24,-.34,0,0]]
  });
  addGesture(clips, instance, prefix, 'dance', {
    Pelvis: [[0,0,0,0],[8,0,.16,.12],[16,0,0,0],[24,0,-.16,-.12],[32,0,0,0]],
    Spine: [[0,0,0,0],[8,.13,-.20,-.10],[16,0,0,0],[24,.13,.20,.10],[32,0,0,0]],
    'UpperArm.R': [[0,0,0,-.28],[8,-.43,0,-.68],[24,.19,0,-.34],[32,0,0,-.28]],
    'UpperArm.L': [[0,0,0,.28],[8,.19,0,.34],[24,-.43,0,.68],[32,0,0,.28]],
    'Shin.R': [[0,0,0,0],[8,.22,0,0],[16,0,0,0],[32,0,0,0]],
    'Shin.L': [[0,0,0,0],[16,0,0,0],[24,.22,0,0],[32,0,0,0]]
  });
  // Close and release are eased by the animation weights. The middle pose holds for the full hug.
  const embrace = (open, closed) => [
    [0,...open],[7,...open],[18,...closed],[168,...closed],[180,...open]
  ];
  addGesture(clips, instance, prefix, 'hug', {
    Spine: embrace([0,0,0],[.15,.025,-.025]),
    'Thigh.R': embrace([0,0,0],[.045,0,.055]),
    'Thigh.L': embrace([0,0,0],[-.04,0,-.055]),
    Neck: embrace([0,0,0],[-.19,-.22,.20]),
    Head: embrace([0,0,0],[-.08,-.14,.085]),
    'UpperArm.R': embrace([0,0,0],[-1.48,-.27,-.76]),
    'UpperArm.L': embrace([0,0,0],[-1.13,.23,.67]),
    'Forearm.R': embrace([0,0,0],[.10,0,.94]),
    'Forearm.L': embrace([0,0,0],[.22,0,-.95]),
    'Hand.R': embrace([0,0,0],[.21,.04,.29]),
    'Hand.L': embrace([0,0,0],[.17,-.06,-.24])
  });
  addGesture(clips, instance, prefix, 'greet', {
    Spine: [[0,0,0,0],[12,.045,0,0],[30,0,0,0],[44,0,0,0]],
    Neck: [[0,0,0,0],[11,.065,0,0],[25,-.025,0,0],[36,0,0,0]],
    Head: [[0,0,0,0],[12,.18,0,.025],[25,-.06,0,0],[36,0,0,0],[44,0,0,0]]
  });
}

const obstacles = s.meshes.filter(mesh => mesh.name === 'trunk').map(mesh => mesh.position);
const stones = s.meshes.filter(mesh => mesh.name === 'path').map(mesh => mesh.position);
const greetButton = document.getElementById('greet');
let greeting = 0;
let jumpTime = 0, dancing = false, dragging = false;
const dragButton = document.getElementById('drag');
const hugButton = document.getElementById('hug');
let hugSession = null;
function canHug() {
  return !hugSession && !dragging && !jumpTime &&
    B.Vector3.DistanceSquared(player.position, npc.position) <= 1.05 ** 2;
}
function hug() {
  if (!canHug()) return;
  const delta = npc.position.subtract(player.position);
  const angle = Math.atan2(delta.x, delta.z);
  const middle = player.position.add(npc.position).scale(.5);
  const forward = new B.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const across = new B.Vector3(forward.z, 0, -forward.x);
  // Shift the feet slightly sideways so the shoulders can meet without lining up both faces.
  const offset = forward.scale(.156).addInPlace(across.scale(.057));
  hugSession = {elapsed: 0, playerStart: player.position.clone(), npcStart: npc.position.clone(),
    playerEnd: middle.subtract(offset), npcEnd: middle.add(offset), angle};
  greeting = 0;
  dancing = false;
}
function stepHug(dt) {
  const move = hugSession;
  if (!move) return;
  move.elapsed += dt;
  const t = Math.min(1, move.elapsed / .38);
  const blend = t * t * (3 - 2*t);
  player.position.copyFrom(B.Vector3.Lerp(move.playerStart, move.playerEnd, blend));
  npc.position.copyFrom(B.Vector3.Lerp(move.npcStart, move.npcEnd, blend));
  face(player, Math.sin(move.angle), Math.cos(move.angle), dt);
  face(npc, -Math.sin(move.angle), -Math.cos(move.angle), dt);
  if (move.elapsed >= 6.04) hugSession = null;
}
hugButton.onclick = hug;

function contactAtChest(actor, side) {
  const forwardX = Math.sin(actor.rotation.y), forwardZ = Math.cos(actor.rotation.y);
  const x = actor.position.x + forwardX * .285 + forwardZ * side * .085;
  const z = actor.position.z + forwardZ * .285 - forwardX * side * .085;
  const pressureFrom = (centre, radius, checkHeight = true) => {
    const dx = centre.x - actor.position.x, dz = centre.z - actor.position.z;
    if (dx * forwardX + dz * forwardZ <= 0 || (checkHeight && Math.abs(centre.y - actor.position.y) > .35)) return 0;
    return B.Scalar.Clamp((radius - Math.hypot(x-centre.x, z-centre.z)) / .115, 0, 1);
  };
  const other = actor === player ? npc : player;
  let contact = pressureFrom(other.position, .35);
  if (hugSession) {
    const hold = B.Scalar.Clamp((hugSession.elapsed - .19) / .48, 0, 1);
    contact = .79 * hold;
  }
  for (const tree of obstacles) contact = Math.max(contact, pressureFrom(tree, .25, false));
  // The lab boundary is the same square used by movement collision.
  const wall = Math.max(Math.abs(x), Math.abs(z));
  return Math.max(contact, B.Scalar.Clamp((wall - 13.98) / .115, 0, 1));
}

function canDrag() {
  return B.Vector3.DistanceSquared(player.position, npc.position) < 3.24;
}
function toggleDrag() {
  if (!hugSession && (dragging || canDrag())) {
    dragging = !dragging;
    greeting = 0;
  }
}
dragButton.onclick = toggleDrag;
function jump() {
  if (!hugSession && !jumpTime) jumpTime = .001;
  dancing = false;
}
function toggleDance() {
  if (!hugSession && !jumpTime) dancing = !dancing;
}
document.getElementById('jump').onclick = jump;
document.getElementById('dance').onclick = toggleDance;
addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.code === 'Space') { event.preventDefault(); jump(); }
  if (event.code === 'KeyB') toggleDance();
  if (event.code === 'KeyF') toggleDrag();
  if (event.code === 'KeyH') hug();
});
function greet() {
  if (!hugSession && !dragging && !greeting && B.Vector3.DistanceSquared(player.position, npc.position) < 12.25) greeting = 2.25;
}
greetButton.onclick = greet;
addEventListener('keydown', event => { if (event.code === 'KeyE' && !event.repeat) greet(); });

function face(root, dx, dz, dt) {
  const target = Math.atan2(dx, dz);
  const delta = Math.atan2(Math.sin(target - root.rotation.y), Math.cos(target - root.rotation.y));
  root.rotation.y += B.Scalar.Clamp(delta, -5.5 * dt, 5.5 * dt);
  return delta;
}

function moveOnGround(root, dx, dz) {
  const previousX = root.position.x, previousZ = root.position.z;
  let x = B.Scalar.Clamp(previousX + dx, -14, 14);
  let z = B.Scalar.Clamp(previousZ + dz, -14, 14);
  function slide(center, radius) {
    let ox = x - center.x, oz = z - center.z;
    let distance = Math.hypot(ox, oz);
    if (distance >= radius) return;
    if (distance < .0001) { ox = 1; oz = 0; distance = 1; }
    x = center.x + radius * ox / distance;
    z = center.z + radius * oz / distance;
  }
  for (const tree of obstacles) slide(tree, .41);
  slide(root === player ? npc.position : player.position, .52);
  root.position.x = x;
  root.position.z = z;
  const onStone = stones.some(stone => (stone.x-x)**2 + (stone.z-z)**2 < .67**2);
  root.position.y = onStone ? .036 : 0;
  return Math.hypot(x - previousX, z - previousZ);
}

function walk(root, visual, dx, dz, speed, dt) {
  const distance = Math.hypot(dx, dz);
  let state = 'idle', cadence = 1;
  const desired = speed * Math.min(1, root === player ? distance : Number(distance > .10));
  root.gaitSpeed ??= 0;
  root.gaitSpeed += (desired - root.gaitSpeed) * (1 - Math.exp(-dt * 11));
  if (hugSession) {
    state = 'hug';
  } else if (root === npc && dragging) {
    const x = player.position.x - Math.sin(player.rotation.y) * .93;
    const z = player.position.z - Math.cos(player.rotation.y) * .93;
    const pullX = x - root.position.x;
    const pullZ = z - root.position.z;
    const pull = Math.min(1, 5 * dt);
    moveOnGround(root, pullX * pull, pullZ * pull);
    face(root, player.position.x - root.position.x, player.position.z - root.position.z, dt);
    state = 'drag';
  } else if (root === player && jumpTime) {
    const duration = .78;
    jumpTime += dt;
    moveOnGround(root, dx * dt * speed, dz * dt * speed);
    if (distance > .10) face(root, dx, dz, dt);
    if (jumpTime < duration) {
      const fraction = jumpTime / duration;
      root.position.y += 2.4 * fraction * (1 - fraction);
      state = 'jump';
    } else {
      jumpTime = 0;
    }
  } else if (root === player && dancing && distance <= .10 && greeting <= 0) {
    state = 'dance';
  } else if (greeting > 0) {
    const other = root === player ? npc : player;
    const delta = face(root, other.position.x-root.position.x, other.position.z-root.position.z, dt);
    state = Math.abs(delta) > .4 ? (delta > 0 ? 'turnright' : 'turnleft') : 'greet';
  } else if (distance > .10) {
    const delta = face(root, dx, dz, dt);
    if (Math.abs(delta) > 1.15) {
      state = delta > 0 ? 'turnright' : 'turnleft';
    } else {
      const step = root.gaitSpeed * dt * Math.max(.25, Math.cos(delta));
      const moved = moveOnGround(root, Math.sin(root.rotation.y)*step, Math.cos(root.rotation.y)*step);
      if (moved > dt*.035) {
        state = speed > 2 ? 'run' : 'walk';
        cadence = B.Scalar.Clamp(moved / Math.max(.0001,dt) / (state === 'run' ? 2.45 : 1.17), .4, 1.65);
      }
    }
  }
  if (root === player && distance > .10) dancing = false;
  visual.character?.pose(state, dt, cadence);
  for (let i=0; i<visual.limbs.length; i++) {
    const swinging = state === 'walk' || state === 'run';
    visual.limbs[i].rotation.x = swinging ? Math.sin(time*speed*3+(i<2?0:Math.PI))*(i%2?-.6:.6) : 0;
  }
}
