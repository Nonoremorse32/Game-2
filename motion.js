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
function canDrag() {
  return B.Vector3.DistanceSquared(player.position, npc.position) < 3.24;
}
function toggleDrag() {
  if (dragging || canDrag()) {
    dragging = !dragging;
    greeting = 0;
  }
}
dragButton.onclick = toggleDrag;
function jump() {
  if (!jumpTime) jumpTime = .001;
  dancing = false;
}
function toggleDance() {
  if (!jumpTime) dancing = !dancing;
}
document.getElementById('jump').onclick = jump;
document.getElementById('dance').onclick = toggleDance;
addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.code === 'Space') { event.preventDefault(); jump(); }
  if (event.code === 'KeyB') toggleDance();
  if (event.code === 'KeyF') toggleDrag();
});
function greet() {
  if (!dragging && !greeting && B.Vector3.DistanceSquared(player.position, npc.position) < 12.25) greeting = 2.25;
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
  if (root === npc && dragging) {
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
    if (Math.abs(delta) > .65) {
      state = delta > 0 ? 'turnright' : 'turnleft';
    } else {
      const intensity = root === player ? Math.min(1, distance) : 1;
      const step = speed * intensity * dt;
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
