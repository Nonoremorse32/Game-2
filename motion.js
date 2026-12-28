// A single, seamless 8-second belly dance authored in the fitted rig's local space.
// Keep the pelvis, feet and shoulders within comfortable angles; no mocap concatenation.
function addSmoothBelly(clips,instance,prefix){
  const nodes=new Map((instance.skeletons[0]?.bones||[]).map(b=>[b.name.replace(prefix,''),b.getTransformNode()]));
  const idle=clips.get('idle')?.targetedAnimations||[];
  const neutral=new Map(idle.filter(t=>t.animation.targetProperty==='rotationQuaternion').map(t=>[t.target,t.animation.getKeys()[0]?.value]));
  const group=new B.AnimationGroup(prefix+'dance',s);
  const duration=240;
  const pose=(joint,t)=>{
    const p=2*Math.PI*t, swing=Math.sin(2*p), lift=Math.sin(4*p), circle=Math.cos(2*p), shimmy=Math.sin(12*p)*(.35+.65*Math.pow(Math.sin(p),2));
    const side=joint.endsWith('.R')?1:-1;
    const wave=.5+.5*Math.sin(p+side*Math.PI/2);
    if(joint==='Pelvis')return [.085*circle,.22*swing,.17*lift+.035*shimmy];
    if(joint==='Spine')return [.065*Math.sin(p),-.13*swing,-.095*lift];
    if(joint==='Spine1')return [.045*circle,.085*Math.sin(2*p+.5),-.052*lift];
    if(joint==='Chest')return [.055*Math.cos(p),.10*Math.sin(2*p+.8),.065*swing];
    if(joint==='Neck')return [0,-.025*swing,-.025*swing];
    if(joint==='Head')return [.018*Math.sin(p),.045*Math.sin(p),.035*Math.sin(p+.5)];
    if(joint.startsWith('Thigh.'))return [-.075-.065*side*lift,-.035*swing,-.055*lift];
    if(joint.startsWith('Shin.'))return [.12+.045*side*lift,0,0];
    if(joint.startsWith('Foot.'))return [-.022,0,0];
    if(joint.startsWith('UpperArm.'))return [-.30-.48*wave,0,-side*(.40+.28*wave)];
    if(joint.startsWith('Forearm.'))return [-.40-.36*wave,0,side*(.16+.15*Math.sin(p+side*.7))];
    if(joint.startsWith('Hand.'))return [.055*Math.sin(2*p+side),.035*side*Math.cos(p),.065*side*Math.sin(p)];
    return [0,0,0];
  };
  for(const [joint,node] of nodes){
    if(!node||!/^(Pelvis|Spine|Spine1|Chest|Neck|Head|(?:Thigh|Shin|Foot|Toe|Shoulder|UpperArm|Forearm|Hand)\.[RL])$/.test(joint))continue;
    const rest=(neutral.get(node)||node.rotationQuaternion||B.Quaternion.FromEulerAngles(node.rotation.x,node.rotation.y,node.rotation.z)).clone().normalize();
    const keys=[];
    for(let frame=0;frame<=duration;frame+=2){
      const angles=pose(joint,frame/duration);
      const q=rest.multiply(B.Quaternion.FromEulerAngles(...angles)).normalize();
      keys.push({frame,value:q});
    }
    keys[keys.length-1].value=keys[0].value.clone();
    const anim=new B.Animation(prefix+'dance-'+joint,'rotationQuaternion',30,B.Animation.ANIMATIONTYPE_QUATERNION,B.Animation.ANIMATIONLOOPMODE_CYCLE);
    anim.setKeys(keys);group.addTargetedAnimation(anim,node);
  }
  for(const track of idle){
    if(track.animation.targetProperty!=='position'||!track.target.name.endsWith('Pelvis'))continue;
    const rest=track.animation.getKeys()[0]?.value;
    if(!rest)continue;
    const a=track.animation.clone();a.framePerSecond=30;
    a.setKeys([{frame:0,value:rest.clone()},{frame:duration,value:rest.clone()}]);
    group.addTargetedAnimation(a,track.target);
  }
  group.normalize(0,duration);clips.set('dance',group);instance.animationGroups.push(group);
  if(prefix==='player-')document.getElementById('dance').disabled=false;
}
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
  addSmoothBelly(clips,instance,prefix);
  const pick = (x,y=0,z=0) => [[0,0,0,0],[8,x*.25,y*.25,z*.25],[17,x*.83,y*.83,z*.83],[23,x,y,z],[27,x,y,z],[34,x*.72,y*.72,z*.72],[44,x*.12,y*.12,z*.12],[48,0,0,0]];
  addGesture(clips, instance, prefix, 'pickup', {
    Spine: pick(.90,0,-.06), Pelvis: pick(.22),
    'Thigh.R': pick(-.65), 'Thigh.L': pick(-.65),
    'Shin.R': pick(1.03), 'Shin.L': pick(1.03),
    'Foot.R': pick(-.35), 'Foot.L': pick(-.35),
    'UpperArm.R': pick(-.48,0,-.12), 'Forearm.R': pick(-.12)
  });
  const steady=(x=0,y=0,z=0)=>[[0,x,y,z],[30,x,y,z]];
  addGesture(clips,instance,prefix,'water-aim',{
    Spine:steady(.025,-.025,0),'UpperArm.R':steady(-.75,0,-.12),
    'Forearm.R':steady(-.30,0,0),'Hand.R':steady(),'UpperArm.L':steady(-.10,0,.10)
  });
  const gig=(x,y,z)=>[[0,0,0,0],[5,x,y,z],[9,x*.72,y*.65,z*.6],[15,x*.25,-y*.3,z*.15],[21,0,0,0]];
  addGesture(clips,instance,prefix,'water-giggle',{
    Spine:gig(.085,.035,.025),Head:gig(-.055,-.035,-.035),
    'UpperArm.L':gig(-.28,0,.14),'Forearm.L':gig(-.36,0,0)
  });
  const laugh=(x,y=0,z=0,amp=.025)=>[[0,x,y,z],[5,x+amp*.5,y,z],[9,x+amp,y,z],[14,x-amp*.4,y,z],[19,x+amp*.7,y,z],[24,x,y,z],[30,x,y,z]];
  addGesture(clips,instance,prefix,'water-laugh',{
    Pelvis:laugh(-.08),Spine:laugh(.18,0,0,.06),Head:laugh(-.12,0,0,.05),
    'Thigh.R':laugh(-1.32,.10,-.08,.015),'Thigh.L':laugh(-1.32,-.10,.08,.015),
    'Shin.R':laugh(.69,0,0,.025),'Shin.L':laugh(.69,0,0,.025),
    'Foot.R':laugh(-.20),'Foot.L':laugh(-.20),
    'UpperArm.R':laugh(-.45,0,-.16,.055),'UpperArm.L':laugh(-.45,0,.16,.055),
    'Forearm.R':laugh(-.71,0,.10,.05),'Forearm.L':laugh(-.71,0,-.10,.05)
  });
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
  addGesture(clips, instance, prefix, 'vault', {
    Pelvis:[[0,0,0,0],[6,.18,0,0],[13,.48,0,.05],[21,.13,0,-.04],[30,0,0,0]],
    Spine:[[0,0,0,0],[7,.46,0,0],[14,.66,0,.08],[22,.25,0,0],[30,0,0,0]],
    'Thigh.L':[[0,0,0,0],[7,-.65,0,0],[14,-1.02,0,.12],[22,-.36,0,0],[30,0,0,0]],
    'Thigh.R':[[0,0,0,0],[7,-.31,0,0],[14,-.79,0,-.10],[22,-.48,0,0],[30,0,0,0]],
    'Shin.L':[[0,0,0,0],[8,.85,0,0],[15,1.19,0,0],[23,.49,0,0],[30,0,0,0]],
    'Shin.R':[[0,0,0,0],[8,.65,0,0],[15,1.04,0,0],[23,.58,0,0],[30,0,0,0]],
    'UpperArm.L':[[0,0,0,0],[7,-1.12,0,.22],[14,-.68,0,.29],[22,-.27,0,.11],[30,0,0,0]],
    'UpperArm.R':[[0,0,0,0],[7,-1.05,0,-.22],[14,-.72,0,-.29],[22,-.25,0,-.11],[30,0,0,0]],
    'Forearm.L':[[0,0,0,0],[9,-.40,0,0],[17,-.18,0,0],[30,0,0,0]],
    'Forearm.R':[[0,0,0,0],[9,-.40,0,0],[17,-.18,0,0],[30,0,0,0]]
  });
  addGesture(clips, instance, prefix, 'drag', {
    Spine: [[0,.19,0,-.07],[12,.17,.09,.08],[24,.19,0,-.07]],
    'Thigh.L': [[0,.28,0,0],[12,.34,0,0],[24,.28,0,0]],
    'Thigh.R': [[0,-.12,0,0],[12,-.03,0,0],[24,-.12,0,0]],
    'Forearm.R': [[0,-.37,0,0],[12,-.41,0,0],[24,-.37,0,0]],
    'Forearm.L': [[0,-.34,0,0],[12,-.40,0,0],[24,-.34,0,0]]
  });
  // These are base poses; hand contact is resolved by two-link IK after animation evaluation.
  for (const kind of ['front', 'back']) {
    const low = kind === 'back';
    const track = (wind, contact, follow) => [[0,0,0,0],[7,...wind],[13,...contact],[20,...follow],[35,0,0,0],[40,0,0,0]];
    addGesture(clips, instance, prefix, 'tap-' + kind, {
      Pelvis: track([0,-.09,0],[0,.12,0],[0,.09,0]),
      Spine: track([-.03,-.17,-.05],[low?.12:.025,.18,.05],[.04,.13,.025]),
      'UpperArm.R': track([-.10,-.15,-.25],[low?-.52:-1.00,.12,-.22],[-.26,.12,-.15]),
      'Forearm.R': track([-.32,0,.18],[-.14,0,.10],[-.23,0,.12]),
      'Hand.R': track([0,.10,0],[0,0,0],[.12,-.04,0])
    });
    addGesture(clips, instance, prefix, 'tap-react-' + kind, {
      Spine: [[0,0,0,0],[12,0,0,0],[16,low?.055:-.065,.035,.025],[22,-.022,-.020,-.01],[32,0,0,0],[40,0,0,0]],
      Head: [[0,0,0,0],[12,0,0,0],[17,low?.045:-.08,.10,.055],[23,0,-.035,-.02],[34,0,0,0],[40,0,0,0]],
      'Thigh.R': [[0,0,0,0],[12,0,0,0],[18,-.055,0,0],[30,0,0,0],[40,0,0,0]],
      'Thigh.L': [[0,0,0,0],[12,0,0,0],[18,-.055,0,0],[30,0,0,0],[40,0,0,0]]
    });
  }
  // The two-person embrace approaches, wraps, breathes, and releases.
  const embrace = (open, closed) => {
    const sway=closed.map((x,i)=>x+(i===0?.012:i===1?.016:-.008));
    return [[0,...open],[8,...open],[20,...closed],[47,...closed],[75,...sway],
      [103,...closed],[132,...sway],[151,...closed],[171,...closed],[198,...open]];
  };
  addGesture(clips, instance, prefix, 'hug', {
    Pelvis: embrace([0,0,0],[0,.018,0]),
    Spine: embrace([0,0,0],[.024,.010,-.018]),
    Neck: embrace([0,0,0],[-.025,-.11,.065]),
    Head: embrace([0,0,0],[-.017,-.06,.025]),
    'UpperArm.R': embrace([0,0,0],[-.20,-.04,-.16]),
    'UpperArm.L': embrace([0,0,0],[-.20,.04,.16]),
    'Forearm.R': embrace([0,0,0],[-.35,0,.10]),
    'Forearm.L': embrace([0,0,0],[-.35,0,-.10])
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
let airMove=null, vaultMove=null;
const dragButton = document.getElementById('drag');
const hugButton = document.getElementById('hug');
let hugSession = null;
let dancePoseTime=0,dancePoseActive=false,dancePoseWeight=0;
const tapButton = document.getElementById('playtap');
// Synthesized sound effects: no downloaded samples or speech service needed.
let interactionAudio=null;
const soundProof={contact:0,surprise:0};
function unlockInteractionAudio(){
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    if(!interactionAudio)interactionAudio=new Audio();
    if(interactionAudio.state!=='running')interactionAudio.resume().catch(()=>{});
  }catch{}
}
function contactSound(){
  const ctx=interactionAudio;
  if(!ctx||ctx.state!=='running')return false;
  const t=ctx.currentTime;
  const n=Math.ceil(ctx.sampleRate*.105), buffer=ctx.createBuffer(1,n,ctx.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<n;i++){const x=i/n;data[i]=(Math.random()*2-1)*Math.min(1,x*20)*Math.exp(-x*7);}
  const src=ctx.createBufferSource();src.buffer=buffer;
  const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=850;filter.Q.value=.62;
  const volume=ctx.createGain();volume.gain.value=.34;src.connect(filter).connect(volume).connect(ctx.destination);src.start(t);
  const thud=ctx.createOscillator(), thudGain=ctx.createGain();
  thud.type='sine';thud.frequency.setValueAtTime(170,t);thud.frequency.exponentialRampToValueAtTime(74,t+.085);
  thudGain.gain.setValueAtTime(.001,t);thudGain.gain.linearRampToValueAtTime(.12,t+.009);thudGain.gain.exponentialRampToValueAtTime(.001,t+.11);
  thud.connect(thudGain).connect(ctx.destination);thud.start(t);thud.stop(t+.12);
  soundProof.contact++;
  const start=t+.14, chirp=ctx.createOscillator(), envelope=ctx.createGain();
  chirp.type='triangle';chirp.frequency.setValueAtTime(570,start);
  chirp.frequency.exponentialRampToValueAtTime(830,start+.075);
  chirp.frequency.exponentialRampToValueAtTime(645,start+.19);
  envelope.gain.setValueAtTime(.001,start);envelope.gain.linearRampToValueAtTime(.068,start+.026);
  envelope.gain.exponentialRampToValueAtTime(.001,start+.24);
  chirp.connect(envelope).connect(ctx.destination);chirp.start(start);chirp.stop(start+.26);
  soundProof.surprise++;
  return true;
}
let tapSession = null, lastTap = null;
// This lab partner opts into playful practice interactions; other NPCs must opt in separately.
npc.practicePartner = true;
const easeTap = t => { t = B.Scalar.Clamp(t,0,1); return t*t*(3-2*t); };
function relativeTap() {
  const delta = player.position.subtract(npc.position);
  delta.y = 0;
  const range = delta.length();
  if (range < .38 || range > 1.0) return null;
  const outward = delta.scale(1/range);
  const f = new B.Vector3(Math.sin(npc.rotation.y),0,Math.cos(npc.rotation.y));
  const facing = B.Vector3.Dot(f,outward);
  if (Math.abs(facing) < .70) return null;
  return {kind:facing > 0 ? 'front' : 'back', range, outward};
}
function canTap() {
  return !!activeCharacters && npc.practicePartner === true && !tapSession && !hugSession && !dragging && !jumpTime && !!relativeTap();
}
function tapAction() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!canTap()) return;
  unlockInteractionAudio();
  const relative=relativeTap();
  if (!relative) return;
  const {kind,range,outward}=relative;
  const character=visuals[actors.indexOf(npc)].character;
  const spring=kind==='front'?'ChestSoft':'HipSoft';
  const a=visuals[0].character?.joint('UpperArm.R');
  if (!a || !character?.joint(spring+'.R') || !character?.joint(spring+'.L')) return;
  const p=jointPoint(a);
  const side=['R','L'].sort((a,b)=>B.Vector3.DistanceSquared(p,jointPoint(character.joint(spring+'.'+a)))-B.Vector3.DistanceSquared(p,jointPoint(character.joint(spring+'.'+b))))[0];
  const end=npc.position.add(outward.scale(B.Scalar.Clamp(range,kind==='back'?.37:.50,kind==='back'?.42:.58)));
  end.y=player.position.y;
  tapSession={kind,spring,side,elapsed:0,hit:false,contactError:null,start:player.position.clone(),end,
    outward:new B.Vector3(Math.sin(npc.rotation.y),0,Math.cos(npc.rotation.y)).scale(kind==='front'?1:-1),
    springStart:character.joint(spring+'.'+side).position.clone(),peak:0,impactPeak:0,positive:0,negative:0,reversals:0,lastSign:0,sound:false,reachAdjusted:false};
  lastTap=null; greeting=0; dancing=false;
}
tapButton.onclick=tapAction;
addEventListener('keydown',e=>{
  if(e.code==='KeyT'&&!e.repeat) tapAction();
});
function stepTap(dt) {
  if (tapSession) {
    const move=tapSession;
    move.elapsed+=dt;
    const blend=easeTap(move.elapsed/.24);
    player.position.copyFrom(B.Vector3.Lerp(move.start,move.end,blend));
    face(player,npc.position.x-player.position.x,npc.position.z-player.position.z,dt);
    if(move.elapsed>=1.46) {
      lastTap={kind:move.kind,hit:move.hit,contactError:move.contactError,peak:move.peak,impactPeak:move.impactPeak,positive:move.positive,negative:move.negative,reversals:move.reversals,sound:move.sound,side:move.side};
      tapSession=null;
    }
  }
  tapButton.disabled=!canTap();
  tapButton.textContent='Slap';
}
function jointPoint(node) {
  node.computeWorldMatrix(true);
  return node.getAbsolutePosition().clone();
}
function turnBetween(a,b) {
  const dot=B.Scalar.Clamp(B.Vector3.Dot(a,b),-1,1);
  if(dot<-.99999) {
    const axis=B.Vector3.Cross(a,Math.abs(a.x)<.8?B.Axis.X:B.Axis.Y).normalize();
    return B.Quaternion.RotationAxis(axis,Math.PI);
  }
  const cross=B.Vector3.Cross(a,b);
  return new B.Quaternion(cross.x,cross.y,cross.z,1+dot).normalize();
}
function aimJoint(node,child,target,weight=1) {
  const start=jointPoint(node), current=jointPoint(child).subtract(start), desired=target.subtract(start);
  if(current.lengthSquared()<1e-8 || desired.lengthSquared()<1e-8 || weight<=0) return;
  const inverse=node.parent ? node.parent.computeWorldMatrix(true).clone().invert() : B.Matrix.Identity();
  const from=B.Vector3.TransformNormal(current,inverse).normalize(), to=B.Vector3.TransformNormal(desired,inverse).normalize();
  const q=node.rotationQuaternion || B.Quaternion.FromEulerAngles(node.rotation.x,node.rotation.y,node.rotation.z);
  const delta=turnBetween(from,to);
  node.rotationQuaternion=B.Quaternion.Slerp(q,delta.multiply(q),weight).normalize();
  node.computeWorldMatrix(true);
}
function aimArm(upper,elbow,hand,target,weight,root=player,sideSign=1,poleDown=.65,maxReach=.99) {
  const origin=jointPoint(upper), e=jointPoint(elbow), h=jointPoint(hand);
  const l1=B.Vector3.Distance(origin,e), l2=B.Vector3.Distance(e,h);
  let line=target.subtract(origin);
  if(l1<.01||l2<.01||line.lengthSquared()<1e-8)return;
  const distance=B.Scalar.Clamp(line.length(),Math.abs(l1-l2)+.001,Math.min(l1+l2-.004,(l1+l2)*maxReach));
  const axis=line.normalize();
  // Keep the elbow on the outside/downward side of the arm, avoiding an elbow flip.
  const pole=new B.Vector3(Math.cos(root.rotation.y)*.75*sideSign,-poleDown,-Math.sin(root.rotation.y)*.75*sideSign);
  let bend=pole.subtract(axis.scale(B.Vector3.Dot(pole,axis)));
  if(bend.lengthSquared()<1e-6)bend=B.Vector3.Cross(axis,B.Axis.Z);
  bend.normalize();
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
  const elbowTarget=origin.add(axis.scale(along)).add(bend.scale(Math.sqrt(Math.max(0,l1*l1-along*along))));
  aimJoint(upper,elbow,elbowTarget,weight);
  aimJoint(elbow,hand,origin.add(axis.scale(distance)),weight);
}
s.onAfterAnimationsObservable.add(()=>{
  if(hugSession){poseHug();return;}
  if(dancePoseActive){poseDanceArms();return;}
  const move=tapSession;
  if(!move)return;
  const actor=visuals[0].character, partner=visuals[actors.indexOf(npc)].character;
  const upper=actor?.joint('UpperArm.R'), elbow=actor?.joint('Forearm.R'), hand=actor?.joint('Hand.R');
  const finger=actor?.joint('Middle1.R');
  const soft=partner?.joint(move.spring+'.'+move.side);
  if(!upper||!elbow||!hand||!finger||!soft)return;
  const t=move.elapsed, base=jointPoint(hand);
  move.peak=Math.max(move.peak,B.Vector3.Distance(soft.position,move.springStart));
  const impact=partner.impactState(move.spring,move.side);
  if(move.hit&&impact){
    move.impactPeak=Math.max(move.impactPeak,impact.length);
    move.positive=Math.max(move.positive,impact.z); move.negative=Math.min(move.negative,impact.z);
    const sign=Math.abs(impact.z)>.003?Math.sign(impact.z):0;
    if(sign){if(move.lastSign&&move.lastSign!==sign)move.reversals++;move.lastSign=sign;}
  }
  const out=move.outward, across=new B.Vector3(Math.cos(player.rotation.y),0,-Math.sin(player.rotation.y));
  const surface=jointPoint(soft).add(out.scale(move.kind==='front'?.075:.065));
  const palmDir=across.scale(-1);
  const palmLength=B.Vector3.Distance(jointPoint(hand),jointPoint(finger))*.55;
  const wrist=surface.add(out.scale(.012)).subtract(palmDir.scale(palmLength));
  // Adjust the approach using the actual shoulder-to-wrist reach, not a bigger hit radius.
  if(t>=.08 && t<.24 && !move.reachAdjusted) {
    const root=jointPoint(upper), elbowPoint=jointPoint(elbow), handPoint=jointPoint(hand);
    const reach=B.Vector3.Distance(root,elbowPoint)+B.Vector3.Distance(elbowPoint,handPoint)-.018;
    const delta=wrist.subtract(root);
    const horizontal=new B.Vector3(delta.x,0,delta.z);
    const available=Math.sqrt(Math.max(.018,reach*reach-delta.y*delta.y));
    const excess=Math.min(.19,Math.max(0,horizontal.length()-available));
    if(excess>.001 && horizontal.lengthSquared()>1e-6) {
      const proposed=move.end.add(horizontal.normalize().scale(excess));
      const offset=proposed.subtract(npc.position);offset.y=0;
      if(offset.length()<.32) {offset.normalize().scaleInPlace(.32);proposed.x=npc.position.x+offset.x;proposed.z=npc.position.z+offset.z;}
      move.end.copyFrom(proposed);
    }
    move.reachAdjusted=true;
  }
  const wind=wrist.add(out.scale(.22)).add(across.scale(.18)).add(new B.Vector3(0,.09,0));
  const follow=wrist.add(palmDir.scale(.16)).add(out.scale(.14)).add(new B.Vector3(0,-.035,0));
  let goal,weight=1;
  if(t<.24){goal=B.Vector3.Lerp(base,wind,easeTap(t/.24));}
  else if(t<.42){goal=B.Vector3.Lerp(wind,wrist,Math.pow((t-.24)/.18,1.55));}
  else if(t<.49){goal=wrist;}
  else if(t<.70){goal=B.Vector3.Lerp(wrist,follow,easeTap((t-.49)/.21));}
  else{goal=follow;weight=1-easeTap((t-.70)/.43);}
  aimArm(upper,elbow,hand,goal,weight);
  aimJoint(hand,finger,jointPoint(hand).add(palmDir),weight);
  actor.openHand?.('R',weight);
  const palm=B.Vector3.Lerp(jointPoint(hand),jointPoint(finger),.55);
  const error=B.Vector3.Distance(palm,surface);
  if(t>=.37&&t<=.53){
    move.contactError=Math.min(move.contactError??Infinity,error);
    if(!move.hit && t>=.40 && error<.12){
      move.hit=partner.kick(move.spring,move.side,new B.Vector3(.17,.32,move.kind==='front'?-1.08:1.08));
      if(move.hit)move.sound=contactSound();
    }
  }
});
function canHug() {
  return !tapSession && !hugSession && !dragging && !jumpTime &&
    B.Vector3.DistanceSquared(player.position, npc.position) <= 1.05 ** 2;
}
function canKiss(){return !!hugSession && !hugSession.friendly && !hugSession.kissed && hugSession.elapsed>=1.05 && hugSession.elapsed<4.9;}
function hug() {
  if(hugSession){if(canKiss()){hugSession.kissed=true;hugSession.kissTime=0.001;}return;}
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!canHug()) return;
  const delta = npc.position.subtract(player.position);
  const angle = Math.atan2(delta.x, delta.z);
  const middle = player.position.add(npc.position).scale(.5);
  const forward = new B.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const across = new B.Vector3(forward.z, 0, -forward.x);
  // Shift the feet slightly sideways so the shoulders can meet without lining up both faces.
  const offset = forward.scale(.190).addInPlace(across.scale(.022));
  hugSession = {elapsed: 0, playerStart: player.position.clone(), npcStart: npc.position.clone(),
    playerEnd: middle.subtract(offset), npcEnd: middle.add(offset), angle,forward, handErrors:[],kissed:false,kissTime:0,kissBlend:0};
  greeting = 0;
  dancing = false;
}
// A friendly, side-by-side shoulder embrace. Both remain upright and face the same way.
const embraceButton=document.getElementById('embrace');
const EMBRACE_SECONDS=10;
function friendlyEmbrace(){
  if(paused || !canHug() || (typeof waterBusy==='function'&&waterBusy()) || !visuals[0]?.character || !visuals[actors.indexOf(npc)]?.character)return;
  const delta=npc.position.subtract(player.position);delta.y=0;
  if(delta.lengthSquared()<.0001)return;
  const across=delta.normalize();
  const forward=new B.Vector3(-across.z,0,across.x);
  const middle=player.position.add(npc.position).scale(.5);
  const offset=across.scale(.245);
  const playerEnd=middle.subtract(offset),npcEnd=middle.add(offset);
  playerEnd.y=player.position.y;npcEnd.y=npc.position.y;
  hugSession={friendly:true,elapsed:0,playerStart:player.position.clone(),npcStart:npc.position.clone(),
    playerEnd,npcEnd,forward,angle:Math.atan2(forward.x,forward.z),kissTime:0,kissed:false,kissBlend:0};
  greeting=0;dancing=false;
}
embraceButton.onclick=friendlyEmbrace;
function stepFriendlyEmbrace(move,dt){
  move.elapsed=Math.min(EMBRACE_SECONDS,move.elapsed+dt);
  const approach=easeTap(move.elapsed/1.25);
  const release=easeTap((move.elapsed-8.65)/1.35);
  const blend=approach*(1-release);
  player.position.copyFrom(B.Vector3.Lerp(move.playerStart,move.playerEnd,blend));
  npc.position.copyFrom(B.Vector3.Lerp(move.npcStart,move.npcEnd,blend));
  face(player,move.forward.x,move.forward.z,dt);
  face(npc,move.forward.x,move.forward.z,dt);
  if(move.elapsed>=EMBRACE_SECONDS)hugSession=null;
}
function poseFriendlyEmbrace(h){
  const t=h.elapsed,weight=easeTap((t-.55)/1.1)*(1-easeTap((t-8.1)/1.0));
  if(weight<.001)return;
  const ids=[0,actors.indexOf(npc)];
  for(let i=0;i<2;i++){
    const root=actors[ids[i]],a=visuals[ids[i]]?.character,b=visuals[ids[1-i]]?.character;
    if(!a||!b)continue;
    const side=i===0?'R':'L',sign=i===0?1:-1;
    const upper=a.joint('UpperArm.'+side),elbow=a.joint('Forearm.'+side),hand=a.joint('Hand.'+side),finger=a.joint('Middle1.'+side);
    const otherShoulder=b.joint('UpperArm.'+side);
    if(!upper||!elbow||!hand||!otherShoulder)continue;
    const forward=new B.Vector3(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y));
    // Keep the hand behind the shoulder, well clear of the front of the torso.
    const target=jointPoint(otherShoulder).subtract(forward.scale(.105));
    target.y+=.035+.009*Math.sin(t*1.65+i*.4);
    aimArm(upper,elbow,hand,target,weight,root,sign,.25,.93);
    if(finger)aimJoint(hand,finger,jointPoint(hand).add(new B.Vector3(0,-.12,0)),weight*.65);
    a.openHand?.(side,weight*.8);
    const head=a.joint('Head');
    if(head){
      const q=head.rotationQuaternion||B.Quaternion.FromEulerAngles(head.rotation.x,head.rotation.y,head.rotation.z);
      head.rotationQuaternion=q.multiply(B.Quaternion.FromEulerAngles(0,0,sign*weight*(.045+.012*Math.sin(t*1.65)))).normalize();
    }
  }
}
function stepHug(dt) {
  const move = hugSession;
  if (!move) return;
  if(move.friendly){stepFriendlyEmbrace(move,dt);return;}
  if(move.kissTime>0){
    move.kissTime+=dt;
    move.kissBlend=easeTap(move.kissTime/.65)*(1-easeTap((move.kissTime-3.05)/.72));
    if(move.kissTime>=3.8){move.kissTime=0;move.kissBlend=0;}
  }else move.elapsed += dt;
  const blend=easeTap((move.elapsed-.10)/.70);
  const release=easeTap((move.elapsed-5.58)/.92);
  player.position.copyFrom(B.Vector3.Lerp(move.playerStart, move.playerEnd, blend)).subtractInPlace(move.forward.scale(.105*release));
  npc.position.copyFrom(B.Vector3.Lerp(move.npcStart, move.npcEnd, blend)).addInPlace(move.forward.scale(.105*release));
  // A modest lean-in rather than pushing the torsos through one another.
  player.position.addInPlace(move.forward.scale(.028*move.kissBlend));
  npc.position.subtractInPlace(move.forward.scale(.028*move.kissBlend));
  face(player, Math.sin(move.angle), Math.cos(move.angle), dt);
  face(npc, -Math.sin(move.angle), -Math.cos(move.angle), dt);
  if (move.elapsed >= 6.65) hugSession = null;
}
function poseHug(){
  const h=hugSession, t=h.elapsed;
  if(h.friendly){poseFriendlyEmbrace(h);return;}
  const weight=easeTap((t-.31)/.66)*(1-easeTap((t-5.36)/.86));
  if(weight<.001)return;
  const errors=[];
  for(let i=0;i<2;i++){
    const pair=[0,actors.indexOf(npc)], root=actors[pair[i]], otherRoot=actors[pair[1-i]], a=visuals[pair[i]].character, b=visuals[pair[1-i]].character;
    if(!a||!b)continue;
    const otherForward=new B.Vector3(Math.sin(otherRoot.rotation.y),0,Math.cos(otherRoot.rotation.y));
    const otherRight=new B.Vector3(Math.cos(otherRoot.rotation.y),0,-Math.sin(otherRoot.rotation.y));
    for(const side of ['R','L']){
      const sign=side==='R'?1:-1, opposite=side==='R'?'L':'R';
      const u=a.joint('UpperArm.'+side),e=a.joint('Forearm.'+side),w=a.joint('Hand.'+side),f=a.joint('Middle1.'+side);
      // Target the near OUTER upper hip instead of reaching behind the shoulder.
      // The outer surface is accessible with a low elbow and relaxed wrist.
      const pelvis=b.joint('Pelvis'), hip=b.joint('Thigh.'+opposite);
      if(!u||!e||!w||!f||!pelvis||!hip)continue;
      const hipPoint=jointPoint(hip),pelvisPoint=jointPoint(pelvis);
      const otherHip=b.joint('Thigh.'+side);
      const hipCenter=otherHip?B.Vector3.Lerp(hipPoint,jointPoint(otherHip),.5):pelvisPoint;
      const lateralSign=Math.sign(B.Vector3.Dot(hipPoint.subtract(hipCenter),otherRight))||-sign;
      const outward=otherRight.scale(lateralSign);
      // Pad the outside of the hip by the full soft-tissue thickness plus palm clearance.
      const target=hipPoint.add(outward.scale(.135)).add(otherForward.scale(.025));
      target.y+=.065+(side==='R'?.015:0)+.004*Math.sin(t*2.2+i);
      // Fingers follow the surface downward; no inward-pointing wrist.
      const palmDirection=otherForward.scale(-.23).add(new B.Vector3(0,-.96,0)).normalize();
      const palmLength=B.Vector3.Distance(jointPoint(w),jointPoint(f))*.52;
      const wrist=target.subtract(palmDirection.scale(palmLength));
      // Preserve flexion: the wrist never demands more than 93% of arm length.
      aimArm(u,e,w,wrist.add(outward.scale(.022)),weight,root,sign,.30,.96);
      aimJoint(w,f,jointPoint(w).add(palmDirection),weight);
      a.openHand?.(side,weight*.88);
      errors.push(B.Vector3.Distance(B.Vector3.Lerp(jointPoint(w),jointPoint(f),.55),target));
    }
    if(h.kissBlend>0){
      const neck=a.joint('Neck'),head=a.joint('Head');
      if(neck&&head){
        const forward=new B.Vector3(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y));
        const right=new B.Vector3(Math.cos(root.rotation.y),0,-Math.sin(root.rotation.y));
        const hp=jointPoint(head), np=jointPoint(neck), length=B.Vector3.Distance(hp,np);
        // Opposing world-space head tilts keep noses offset as both lean in.
        const goal=hp.add(forward.scale(length*.25)).add(right.scale(length*.13));
        aimJoint(neck,head,goal,h.kissBlend*.85);
        const q=head.rotationQuaternion||B.Quaternion.FromEulerAngles(head.rotation.x,head.rotation.y,head.rotation.z);
        head.rotationQuaternion=q.multiply(B.Quaternion.FromEulerAngles(-.09*h.kissBlend,.035*h.kissBlend,.16*h.kissBlend)).normalize();
      }
    }
  }
  h.handErrors=errors;
}
function poseDanceArms(){
  const a=visuals[0].character;
  if(!a)return;
  const forward=new B.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
  const right=new B.Vector3(Math.cos(player.rotation.y),0,-Math.sin(player.rotation.y));
  const phase=dancePoseTime*Math.PI/4;
  for(const side of ['R','L']){
    const sign=side==='R'?1:-1, u=a.joint('UpperArm.'+side),e=a.joint('Forearm.'+side),w=a.joint('Hand.'+side),f=a.joint('Middle1.'+side);
    if(!u||!e||!w||!f)continue;
    const shoulder=jointPoint(u),length=B.Vector3.Distance(shoulder,jointPoint(e))+B.Vector3.Distance(jointPoint(e),jointPoint(w));
    const wave=.5+.5*Math.sin(phase+sign*Math.PI/2), ripple=Math.sin(phase*2+sign*.6);
    // Sweep each hand in its own outside half-space from waist to above shoulder.
    const target=shoulder.add(right.scale(sign*length*(.53+.23*wave)))
      .add(forward.scale(length*(.18+.16*ripple))).add(new B.Vector3(0,length*(-.52+1.02*wave),0));
    aimArm(u,e,w,target,dancePoseWeight,player,sign,.42,.94);
    const tangent=right.scale(sign*.40).add(new B.Vector3(0,.38+.45*wave,0)).add(forward.scale(.15)).normalize();
    aimJoint(w,f,jointPoint(w).add(tangent),dancePoseWeight*.72);
    a.openHand?.(side,dancePoseWeight*.8);
  }
}
hugButton.onclick = hug;

function contactAtChest(actor, center) {
  if (onIslandOne) return 0;
  const forward = new B.Vector3(Math.sin(actor.rotation.y), 0, Math.cos(actor.rotation.y));
  const other = actor === player ? visuals[actors.indexOf(npc)].character : visuals[0].character;
  const radius = .085;
  let penetration = 0;

  // The soft surface starts compressing only when the two uncompressed
  // collision envelopes touch. Animation time never forces a squeeze.
  for (const target of other?.chestCenters() || []) {
    const delta = target.subtract(center);
    if (B.Vector3.Dot(delta, forward) > 0) {
      penetration = Math.max(penetration, 2*radius-Math.hypot(delta.x,delta.y*1.25,delta.z));
    }
  }
  for (const tree of obstacles) {
    const delta = tree.subtract(center);
    if (center.y < 2.6 && B.Vector3.Dot(delta, forward) > 0) {
      penetration = Math.max(penetration, radius+.16-Math.hypot(delta.x,delta.z));
    }
  }
  penetration = Math.max(penetration, Math.max(Math.abs(center.x),Math.abs(center.z))+radius-14);
  return B.Scalar.Clamp(penetration/.051,0,1);
}

function canDrag() {
  return B.Vector3.DistanceSquared(player.position, npc.position) < 3.24;
}
function toggleDrag() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && (dragging || canDrag())) {
    dragging = !dragging;
    greeting = 0;
  }
}
dragButton.onclick = toggleDrag;
function jump() {
  if(heavyFurnitureHeld()||window.gameGrappleAirborne?.())return;
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && !jumpTime&&!paused&&!drivingIslandCar) { jumpTime = .001;airMove=null;vaultMove=null;window.gameSfx?.('jump'); }
  dancing = false;
}
function toggleDance() {
  if(heavyFurnitureHeld())return;
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && !jumpTime) { dancing = !dancing; }
}
document.getElementById('jump').onclick = jump;
document.getElementById('dance').onclick = toggleDance;
addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.code === 'Space') { event.preventDefault(); jump(); }
  if (event.code === 'KeyB') toggleDance();
  if (event.code === 'KeyF') toggleDrag();
  if (event.code === 'KeyH') hug();
  if (event.code === 'KeyJ') friendlyEmbrace();
});
function greet() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && !dragging && !greeting && B.Vector3.DistanceSquared(player.position, npc.position) < 12.25) greeting = 2.25;
}
greetButton.onclick = greet;
addEventListener('keydown', event => { if (event.code === 'KeyE' && !event.repeat) greet(); });

function face(root, dx, dz, dt, rate=5.5) {
  const target = Math.atan2(dx, dz);
  const delta = Math.atan2(Math.sin(target - root.rotation.y), Math.cos(target - root.rotation.y));
  root.rotation.y += B.Scalar.Clamp(delta, -rate * dt, rate * dt);
  return delta;
}

function moveOnGround(root, dx, dz) {
  const previousX = root.position.x, previousZ = root.position.z;
  if (onIslandOne && root === player) {
    const x = previousX - islandOne.origin, z = previousZ;
    let groundY=islandOne.floorHeight(x,z,root.position.y);
    if(Math.abs(dx)+Math.abs(dz)<1e-7){root.position.y=groundY;return 0;}
    const legal=(nextX,nextZ)=>islandOne.canWalk(nextX,nextZ,.29,true,groundY);
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .14));
    const stepX = dx / steps, stepZ = dz / steps;
    let nextX = x, nextZ = z;
    for (let n = 0; n < steps; n++) {
      if (legal(nextX + stepX, nextZ + stepZ)) {
        nextX += stepX;
        nextZ += stepZ;
      } else {
        if (legal(nextX + stepX, nextZ)) nextX += stepX;
        if (legal(nextX, nextZ + stepZ)) nextZ += stepZ;
      }
      const newY=islandOne.floorHeight(nextX,nextZ,groundY);
      if(groundY-newY>.85){airMove={vy:0};jumpTime=.002;break;}
      groundY=newY;
    }
    root.position.x = islandOne.origin + nextX;
    root.position.z = nextZ;
    root.position.y = groundY;
    return Math.hypot(root.position.x-previousX,root.position.z-previousZ);
  }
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
  for (const stand of lootShowcase?.stands??[]) slide(stand,.72);
  const closet=window.game2ClosetBounds;
  if(closet){const hx=closet.halfX+.20,hz=closet.halfZ+.20;if(Math.abs(x-closet.x)<hx&&Math.abs(z-closet.z)<hz){if(Math.abs(previousX-closet.x)>=hx)x=closet.x+Math.sign(previousX-closet.x)*hx;else z=closet.z+(Math.sign(previousZ-closet.z)||1)*hz;}}
  for(const other of actors)if(other!==root)slide(other.position,.52);
  if(typeof window.tvResolveGround==='function'){const resolved=window.tvResolveGround(x,z,previousX,previousZ);x=resolved.x;z=resolved.z;}
  if(typeof window.testBatmobileResolve==='function'){const resolved=window.testBatmobileResolve(x,z,previousX,previousZ);x=resolved.x;z=resolved.z;}
  root.position.x = x;
  root.position.z = z;
  const onStone = stones.some(stone => (stone.x-x)**2 + (stone.z-z)**2 < .67**2);
  root.position.y = onStone ? .036 : 0;
  return Math.hypot(x - previousX, z - previousZ);
}

function walk(root, visual, dx, dz, speed, dt, sprinting = speed > 2, low=false, loaded=false) {
  const distance = Math.hypot(dx, dz);
  let state = 'idle', cadence = 1;
  const smoothHarley = root===thirdRoot;
  const desired = speed * (smoothHarley&&speed<=2?.90:1) * Math.min(1, root === player ? distance : Number(distance > .10));
  root.gaitSpeed ??= 0;
  root.gaitSpeed += (desired - root.gaitSpeed) * (1 - Math.exp(-dt * (desired>root.gaitSpeed?(loaded?6:9):15)));
  const waterState=typeof waterMotion==='function'?waterMotion(root,dt):null;
  if (waterState) {
    state=waterState;
  } else if (tapSession && (root===player||root===npc)) {
    state = root===player?'tap-'+tapSession.kind:'tap-react-'+tapSession.kind;
  } else if (hugSession && (root===player||root===npc)) {
    state = hugSession.friendly?'idle':hugSession.elapsed<.33?'walk':'hug';
  } else if (root === npc && dragging) {
    const x = player.position.x - Math.sin(player.rotation.y) * .93;
    const z = player.position.z - Math.cos(player.rotation.y) * .93;
    const pullX = x - root.position.x;
    const pullZ = z - root.position.z;
    const pull = Math.min(1, 5 * dt);
    moveOnGround(root, pullX * pull, pullZ * pull);
    face(root, player.position.x - root.position.x, player.position.z - root.position.z, dt);
    state = 'drag';
  } else if (root===player && window.cityDragged?.()) {
    // Pull from the ankles while facing the body, moving backwards rather than walking away from it.
    if(distance>.10){face(root,-dx,-dz,dt,3.4);const step=root.gaitSpeed*dt;const moved=moveOnGround(root,dx/distance*step,dz/distance*step);if(moved>.001){state='walk';cadence=-B.Scalar.Clamp(moved/Math.max(.001,dt)/(visual.character?.walkSpeed??1.17),.45,1.25);}}
  } else if (root === player && jumpTime && onIslandOne) {
    const ix=root.position.x-islandOne.origin,iz=root.position.z,base=islandOne.floorHeight(ix,iz,root.position.y);
    const direction=distance>.10?[dx/distance,dz/distance]:[Math.sin(root.rotation.y),Math.cos(root.rotation.y)];
    const [ux,uz]=direction;
    if(!airMove&&!vaultMove){
      const legal=(d,y,air=false)=>islandOne.canWalk(ix+ux*d,iz+uz*d,.29,true,y,air);
      // Find an actual nearby low obstacle and a legal landing on its other side.
      // Sample the whole elevated path, so solid tall walls cannot be tunneled through.
      let blocked=false;
      for(let d=.24;d<=1.05;d+=.13)if(!legal(d,base)){blocked=true;break;}
      if(blocked){
        for(let end=1.25;end<=3.1;end+=.20){
          const lx=ix+ux*end,lz=iz+uz*end,ly=islandOne.floorHeight(lx,lz,base);
          if(ly>base+.65||!legal(end,ly))continue;
          let clear=true;
          for(let d=.08;d<end;d+=.08){const t=d/end,h=base+(ly-base)*t+1.85*Math.sin(Math.PI*t)**.64;if(!legal(d,h,true)){clear=false;break;}}
          if(clear){vaultMove={x:ix,z:iz,y:base,lx,lz,ly,elapsed:0,duration:.72};break;}
        }
      }
      if(!vaultMove)airMove={vy:5.65};
    }
    if(vaultMove){
      const q=vaultMove;q.elapsed+=dt;const t=Math.min(1,q.elapsed/q.duration);
      const x=q.x+(q.lx-q.x)*t,z=q.z+(q.lz-q.z)*t,y=q.y+(q.ly-q.y)*t+1.85*Math.sin(Math.PI*t)**.64;
      root.position.set(islandOne.origin+x,y,z);face(root,q.lx-q.x,q.lz-q.z,dt);
      state='vault';cadence=1/q.duration;
      if(t>=1){jumpTime=0;vaultMove=null;airMove=null;}
    }else{
      airMove.vy-=12.5*dt;
      const y=root.position.y+airMove.vy*dt,step=distance>.10?speed*dt*.86:0;
      let x=ix,z=iz;
      const n=Math.max(1,Math.ceil(step/.13));
      for(let j=0;j<n;j++){
        const a=x+ux*step/n,b=z+uz*step/n;
        if(islandOne.canWalk(a,b,.29,true,Math.max(y,root.position.y),true)){x=a;z=b;}
      }
      const floor=islandOne.floorHeight(x,z,Math.max(root.position.y,y));
      root.position.set(islandOne.origin+x,Math.max(floor,y),z);
      if(distance>.10)face(root,dx,dz,dt);
      state='jump';jumpTime+=dt;
      if(airMove.vy<=0&&y<=floor+.015){if(airMove.vy<-2.5)window.gameSfx?.('land');jumpTime=0;airMove=null;vaultMove=null;}
    }
  } else if (root === player && jumpTime) {
    const duration = .78;
    jumpTime += dt;
    const stride = dt * speed / Math.max(1, distance);
    moveOnGround(root, dx * stride, dz * stride);
    if (distance > .10) face(root, dx, dz, dt);
    if (jumpTime < duration) {
      const fraction = jumpTime / duration;
      root.position.y += 2.4 * fraction * (1 - fraction);
      state = 'jump';
    } else {
      jumpTime = 0;
    }
  } else if (root===npc && npc.practicePartner && B.Vector3.DistanceSquared(player.position,npc.position)<1.12**2 && greeting<=0) {
    state='idle';
  } else if (root === player && dancing && distance <= .10 && greeting <= 0) {
    state = 'dance';
  } else if (greeting > 0 && (root===player||root===npc)) {
    const other = root === player ? npc : player;
    const delta = face(root, other.position.x-root.position.x, other.position.z-root.position.z, dt);
    state = Math.abs(delta) > .4 ? (delta > 0 ? 'turnright' : 'turnleft') : 'greet';
  } else if (distance > .10) {
    const delta = face(root, dx, dz, dt,loaded?3.3:root===player?(sprinting?6.2:7.4):5.5);
    if (Math.abs(delta) > (smoothHarley?1.5:1.15)) {
      state = delta > 0 ? 'turnright' : 'turnleft';
    } else {
      const step = root.gaitSpeed * dt * Math.max(0, Math.cos(delta));
      const moved = moveOnGround(root, Math.sin(root.rotation.y)*step, Math.cos(root.rotation.y)*step);
      if (moved > dt*(smoothHarley?.018:.035)) {
        state = low?'crouch':sprinting&&root.gaitSpeed>2.7?'run':'walk';
        const clipSpeed = state === 'run' ? 2.45 : (visual.character?.walkSpeed ?? 1.17);
        const desiredCadence=B.Scalar.Clamp(moved / Math.max(.0001,dt) / clipSpeed,.42,root===player?2.35:2.0);if(root.lastStride!==state){root.lastStride=state;root.walkCadence=desiredCadence;}root.walkCadence??=desiredCadence;root.walkCadence+=(desiredCadence-root.walkCadence)*(1-Math.exp(-dt*9));cadence=root.walkCadence;
      }
    }
  }
  if(low&&state==='idle')state='crouch-idle';
  if(root===player&&!jumpTime){airMove=null;vaultMove=null;}
  if (root === player && distance > .10) dancing = false;
  if(root===player){
    dancePoseActive=state==='dance';
    if(dancePoseActive){dancePoseTime=(dancePoseTime+dt)%8;dancePoseWeight=Math.min(1,dancePoseWeight+dt*3);}
    else {dancePoseTime=0;dancePoseWeight=0;}
  }
  visual.character?.pose(state, dt, cadence);
  for (let i=0; i<visual.limbs.length; i++) {
    const swinging = state === 'walk' || state === 'run';
    visual.limbs[i].rotation.x = swinging ? Math.sin(time*speed*3+(i<2?0:Math.PI))*(i%2?-.6:.6) : 0;
  }
}
