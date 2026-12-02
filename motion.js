// Retarget the original Bad Influence mocap clip to the Game 2 skeleton.
const bellyArchivePromise=(async()=>{const bytes=Uint8Array.from(atob(originalBelly590Packed),c=>c.charCodeAt(0));return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()})().catch(e=>{console.error('Belly dance archive',e);return null});
function bellyJoint(name){const n=name.toLowerCase().replace(/^mixamorig\\d*:?/,'').replace(/[^a-z0-9]/g,'');const side=n.includes('left')?'L':n.includes('right')?'R':'';if(/finger|thumb|index|middle|ring|pinky|toe/.test(n))return null;if(side){if(/shoulder|clavicle/.test(n))return 'Shoulder.'+side;if(/forearm|lowerarm/.test(n))return 'Forearm.'+side;if(/upperarm|leftarm|rightarm/.test(n))return 'UpperArm.'+side;if(/hand|wrist/.test(n))return 'Hand.'+side;if(/upleg|upperleg|thigh/.test(n))return 'Thigh.'+side;if(/leg|shin|calf/.test(n))return 'Shin.'+side;if(/foot/.test(n))return 'Foot.'+side}if(/hips|pelvis/.test(n))return 'Pelvis';if(/spine2|spine3|chest/.test(n))return 'Chest';if(/spine1/.test(n))return 'Spine1';if(/spine/.test(n))return 'Spine';if(/neck/.test(n))return 'Neck';if(/head/.test(n))return 'Head';return null}
function addOriginalBelly(clips,instance,prefix){
 const nodes=new Map((instance.skeletons[0]?.bones||[]).map(b=>[b.name.replace(prefix,''),b.getTransformNode()]));
 const rests=new Map([...nodes].filter(([k,n])=>n).map(([k,n])=>[k,(n.rotationQuaternion||B.Quaternion.FromEulerAngles(n.rotation.x,n.rotation.y,n.rotation.z)).clone()]));
 return bellyArchivePromise.then(data=>{if(!data||!instance.rootNodes.length||instance.rootNodes[0].isDisposed())return;const sourceRests=new Map(data.bones.map(([name,parent,pos,q])=>[name,B.Quaternion.FromArray(q).normalize()]));
 const group=new B.AnimationGroup(prefix+'dance',s);const used=new Set();for(const [track,ticks,encoded] of data.tracks){if(!track.endsWith('.quaternion'))continue;const name=track.slice(0,-11),joint=bellyJoint(name),node=nodes.get(joint),rest=rests.get(joint),sourceRest=sourceRests.get(name);if(!node||!rest||!sourceRest||used.has(joint))continue;used.add(joint);const keys=[];for(let i=0;i<ticks.length;i++){let q=B.Quaternion.FromArray(encoded.slice(i*4,i*4+4).map(v=>v/32767)).normalize();let delta=sourceRest.conjugate().multiply(q).normalize();if(delta.w<0)delta=new B.Quaternion(-delta.x,-delta.y,-delta.z,-delta.w);const cap=/Pelvis|Spine|Chest/.test(joint)?.42:/Forearm/.test(joint)?1.10:/UpperArm/.test(joint)?1.50:/Hand|Shoulder/.test(joint)?.52:1.0;const angle=2*Math.acos(B.Scalar.Clamp(delta.w,-1,1));if(angle>cap)delta=B.Quaternion.Slerp(B.Quaternion.Identity(),delta,cap/angle);keys.push({frame:ticks[i]/10000*30,value:rest.multiply(delta).normalize()})}if(keys.length<2)continue;const anim=new B.Animation(prefix+'belly-'+joint,'rotationQuaternion',30,B.Animation.ANIMATIONTYPE_QUATERNION,B.Animation.ANIMATIONLOOPMODE_CYCLE);anim.setKeys(keys);group.addTargetedAnimation(anim,node)}
 if(group.targetedAnimations.length<7){group.dispose();throw Error('Insufficient belly dance joint mapping: '+used.size)}group.normalize(0,data.duration*30);clips.set('dance',group);instance.animationGroups.push(group);if(prefix==='player-')document.getElementById('dance').disabled=false;
 }).catch(e=>console.error('Belly dance retarget',e))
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
  addOriginalBelly(clips,instance,prefix);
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
    Spine: embrace([0,0,0],[.065,.025,-.035]),
    'Thigh.R': embrace([0,0,0],[.045,0,.055]),
    'Thigh.L': embrace([0,0,0],[-.04,0,-.055]),
    Neck: embrace([0,0,0],[-.065,-.20,.17]),
    Head: embrace([0,0,0],[-.035,-.08,.06]),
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
  const character=visuals[1].character;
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
function aimArm(upper,elbow,hand,target,weight,root=player,sideSign=1) {
  const origin=jointPoint(upper), e=jointPoint(elbow), h=jointPoint(hand);
  const l1=B.Vector3.Distance(origin,e), l2=B.Vector3.Distance(e,h);
  let line=target.subtract(origin);
  if(l1<.01||l2<.01||line.lengthSquared()<1e-8)return;
  const distance=B.Scalar.Clamp(line.length(),Math.abs(l1-l2)+.001,l1+l2-.004);
  const axis=line.normalize();
  // Keep the elbow on the outside/downward side of the arm, avoiding an elbow flip.
  const pole=new B.Vector3(Math.cos(root.rotation.y)*.75*sideSign,-.65,-Math.sin(root.rotation.y)*.75*sideSign);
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
  const move=tapSession;
  if(!move)return;
  const actor=visuals[0].character, partner=visuals[1].character;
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
function hug() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!canHug()) return;
  const delta = npc.position.subtract(player.position);
  const angle = Math.atan2(delta.x, delta.z);
  const middle = player.position.add(npc.position).scale(.5);
  const forward = new B.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const across = new B.Vector3(forward.z, 0, -forward.x);
  // Shift the feet slightly sideways so the shoulders can meet without lining up both faces.
  const offset = forward.scale(.205).addInPlace(across.scale(.052));
  hugSession = {elapsed: 0, playerStart: player.position.clone(), npcStart: npc.position.clone(),
    playerEnd: middle.subtract(offset), npcEnd: middle.add(offset), angle,forward, handErrors:[]};
  greeting = 0;
  dancing = false;
}
function stepHug(dt) {
  const move = hugSession;
  if (!move) return;
  move.elapsed += dt;
  const blend=easeTap((move.elapsed-.10)/.70);
  const release=easeTap((move.elapsed-5.58)/.92);
  player.position.copyFrom(B.Vector3.Lerp(move.playerStart, move.playerEnd, blend)).subtractInPlace(move.forward.scale(.105*release));
  npc.position.copyFrom(B.Vector3.Lerp(move.npcStart, move.npcEnd, blend)).addInPlace(move.forward.scale(.105*release));
  face(player, Math.sin(move.angle), Math.cos(move.angle), dt);
  face(npc, -Math.sin(move.angle), -Math.cos(move.angle), dt);
  if (move.elapsed >= 6.65) hugSession = null;
}
function poseHug(){
  const h=hugSession, t=h.elapsed;
  const weight=easeTap((t-.31)/.66)*(1-easeTap((t-5.36)/.86));
  if(weight<.001)return;
  const errors=[];
  for(let i=0;i<2;i++){
    const root=actors[i], otherRoot=actors[1-i], a=visuals[i].character, b=visuals[1-i].character;
    if(!a||!b)continue;
    const otherForward=new B.Vector3(Math.sin(otherRoot.rotation.y),0,Math.cos(otherRoot.rotation.y));
    const otherRight=new B.Vector3(Math.cos(otherRoot.rotation.y),0,-Math.sin(otherRoot.rotation.y));
    for(const side of ['R','L']){
      const sign=side==='R'?1:-1, opposite=side==='R'?'L':'R';
      const u=a.joint('UpperArm.'+side),e=a.joint('Forearm.'+side),w=a.joint('Hand.'+side),f=a.joint('Middle1.'+side);
      const shoulder=b.joint('UpperArm.'+opposite);
      if(!u||!e||!w||!f||!shoulder)continue;
      const palmDirection=otherRight.scale(sign).add(new B.Vector3(0,-.24,0)).normalize();
      const target=jointPoint(shoulder).subtract(otherForward.scale(.115)).add(otherRight.scale(sign*.045));
      target.y-=side==='R'?.105:.205;
      target.y+=.007*Math.sin(t*2.7+i);
      const palmLength=B.Vector3.Distance(jointPoint(w),jointPoint(f))*.55;
      const wrist=target.subtract(palmDirection.scale(palmLength));
      aimArm(u,e,w,wrist,weight,root,sign);
      aimJoint(w,f,jointPoint(w).add(palmDirection),weight);
      a.openHand?.(side,weight*.8);
      errors.push(B.Vector3.Distance(B.Vector3.Lerp(jointPoint(w),jointPoint(f),.55),target));
    }
  }
  h.handErrors=errors;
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
    const hold = easeTap((hugSession.elapsed-.35)/.64)*(1-easeTap((hugSession.elapsed-5.36)/.80));
    contact = Math.max(contact,.79 * hold);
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
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && (dragging || canDrag())) {
    dragging = !dragging;
    greeting = 0;
  }
}
dragButton.onclick = toggleDrag;
function jump() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && !jumpTime) { jumpTime = .001; }
  dancing = false;
}
function toggleDance() {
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
});
function greet() {
  if(typeof waterBusy==='function'&&waterBusy())return;
  if (!tapSession && !hugSession && !dragging && !greeting && B.Vector3.DistanceSquared(player.position, npc.position) < 12.25) greeting = 2.25;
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
  const waterState=typeof waterMotion==='function'?waterMotion(root,dt):null;
  if (waterState) {
    state=waterState;
  } else if (tapSession) {
    state = root===player?'tap-'+tapSession.kind:'tap-react-'+tapSession.kind;
  } else if (hugSession) {
    state = hugSession.elapsed<.33?'walk':'hug';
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
  } else if (root===npc && npc.practicePartner && B.Vector3.DistanceSquared(player.position,npc.position)<1.12**2 && greeting<=0) {
    state='idle';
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
        const clipSpeed = state === 'run' ? 2.45 : (visual.character?.walkSpeed ?? 1.17);
        cadence = B.Scalar.Clamp(moved / Math.max(.0001,dt) / clipSpeed, .35, 2.0);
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
