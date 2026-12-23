const GOTHAM_TAILORED_PACKS={
  signature:'assets/wardrobe/fit-signature.json.gz',
  dresses:'assets/wardrobe/fit-dresses.json.gz',
  swim:'assets/wardrobe/fit-swim.json.gz',
};
const GOTHAM_SIGNATURE=new Set(['clothing-shirt-1','clothing-pants-2','clothing-costume-2','clothing-shoes-9']);
const gothamFitPacks=new Map();
const gothamFitData=new Map();
const gothamBodyCuts=new WeakMap();

function gothamFitGroup(item){
  if(GOTHAM_SIGNATURE.has(item.id))return 'signature';
  if(item.slot==='dress')return 'dresses';
  if(item.slot==='swimwear')return 'swim';
  return null;
}

async function loadGothamFits(items){
  const groups=new Set(items.map(gothamFitGroup).filter(Boolean));
  await Promise.all([...groups].map(group=>{
    if(!gothamFitPacks.has(group)){
      const promise=fetch(GOTHAM_TAILORED_PACKS[group]).then(response=>{
        if(!response.ok)throw Error('Could not load tailored '+group);
        return response.json();
      }).then(({joints,fits})=>{
        for(const [key,parts] of Object.entries(fits))gothamFitData.set(key,{joints,parts});
      }).catch(error=>{
        gothamFitPacks.delete(group);
        throw error;
      });
      gothamFitPacks.set(group,promise);
    }
    return gothamFitPacks.get(group);
  }));
}

function gothamCoverage(source,hidden){
  function apply(cut){
    if(!cut.rules.size){
      source.setIndices(cut.indices);
      gothamBodyCuts.delete(source);
      return;
    }
    const visible=[], rules=[...cut.rules];
    for(let i=0;i<cut.indices.length;i+=3){
      const a=cut.indices[i],b=cut.indices[i+1],c=cut.indices[i+2];
      if(!rules.some(rule=>rule[a]&&rule[b]&&rule[c]))visible.push(a,b,c);
    }
    source.setIndices(visible);
  }
  let cut=gothamBodyCuts.get(source);
  if(!cut){
    cut={indices:source.getIndices(),rules:new Set()};
    source.makeGeometryUnique();
    gothamBodyCuts.set(source,cut);
  }
  cut.rules.add(hidden);
  apply(cut);
  return ()=>{
    if(source.isDisposed()||!cut.rules.delete(hidden))return;
    apply(cut);
  };
}

function gothamShirtHem(item){
  if(!item)return null;
  if(item.id==='clothing-shirt-1')return .537;
  return {vest:.540,rain:.472,hood:.492,blouse:.535}[item.shape]??.518;
}

function layerGothamWaist(B,meshes,actor,height){
  const vk=B.VertexBuffer, inverse=actor.computeWorldMatrix(true).clone().invert();
  const position=new B.Vector3();
  const parts=meshes.map(mesh=>{
    const p=Float32Array.from(mesh.getVerticesData(vk.PositionKind));
    const n=mesh.getVerticesData(vk.NormalKind);
    const indices=Array.from(mesh.getIndices());
    const toActor=mesh.computeWorldMatrix(true).multiply(inverse);
    const heights=new Float32Array(p.length/3);
    for(let i=0;i<heights.length;i++){
      B.Vector3.TransformCoordinatesFromFloatsToRef(p[3*i],p[3*i+1],p[3*i+2],toActor,position);
      heights[i]=position.y/height;
    }
    mesh.setVerticesData(vk.PositionKind,p,true,3);
    return {mesh,p,n,indices,heights};
  });
  let applied=null;
  return hem=>{
    if(hem===applied)return;
    applied=hem;
    for(const {mesh,p,n,indices,heights} of parts){
      if(hem===null){
        mesh.updateVerticesData(vk.PositionKind,p,true);mesh.setIndices(indices);
        continue;
      }
      const tucked=Float32Array.from(p), visible=[];
      for(let i=0;i<heights.length;i++){
        const overlap=B.Scalar.SmoothStep(0,.056,B.Scalar.Clamp((heights[i]-hem+.009)/.025,0,1));
        tucked[i*3]-=n[i*3]*overlap;
        tucked[i*3+2]-=n[i*3+2]*overlap;
      }
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        if(Math.min(heights[a],heights[b],heights[c])<hem+.013)visible.push(a,b,c);
      }
      mesh.updateVerticesData(vk.PositionKind,tucked,true);
      mesh.setIndices(visible);
    }
  };
}

function buildTailoredGotham(B,scene,mount,actor,stature,item){
  const key=GOTHAM_SIGNATURE.has(item.id)?item.id:item.shape;
  const recipe=gothamFitData.get(key);
  const source=mount.getChildMeshes().find(mesh=>mesh.skeleton&&mesh.material?.name==='Fitted body skin');
  if(!recipe||!source)return null;
  const boneIds=new Map(source.skeleton.bones.map((bone,i)=>[
    bone.name.replace(/^player-/,''),bone.getIndex?.()>=0?bone.getIndex():i,
  ]));
  if(recipe.joints.some(joint=>!boneIds.has(joint)))return null;
  function decode(encoded,Type){
    return new Type(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
  }
  const gray=new URLSearchParams(location.search).get('fabric')==='gray';
  const cloth=new B.PBRMaterial('Tailored fabric '+item.name,scene);
  cloth.albedoColor=B.Color3.White();
  cloth.metallic=0;
  cloth.roughness=item.slot==='swimwear'?.63:item.shape==='deck'?.73:item.shape==='velvet'?.90:item.shape==='jacket'?.53:.82;
  cloth.sheen.isEnabled=['velvet','harlequin','gown'].includes(item.shape);
  cloth.sheen.intensity=.25;
  cloth.backFaceCulling=false;
  const meshes=[];
  const isHarlequin=item.id==='clothing-costume-2';
  for(const [layer,part] of Object.entries(recipe.parts)){
    const positions=Float32Array.from(decode(part.p,Int16Array),p=>p*.0001);
    const normals=Float32Array.from(decode(part.n,Int16Array),n=>n*.0001);
    if(item.slot==='dress'){
      for(let i=0;i<positions.length;i+=3){
        const y=positions[i+1],x=positions[i],z=positions[i+2]+.025;
        // Keep the sculpted waist intact and open up the lower skirt around the stride.
        const skirt=B.Scalar.SmoothStep(0,1,B.Scalar.Clamp((-.095-y)/.27,0,1));
        const radius=Math.hypot(x,z)||1;
        positions[i]+=.027*skirt*x/radius;
        positions[i+2]+=.046*skirt*z/radius;
      }
    }
    const raw=decode(part.c,Uint8Array), colors=new Float32Array(raw.length/3*4);
    for(let i=0;i<raw.length/3;i++){
      for(let k=0;k<3;k++)colors[i*4+k]=gray?.46:raw[i*3+k]/255;
      colors[i*4+3]=1;
    }
    const indices=decode(part.i,Uint16Array);
    const jointCodes=decode(part.j,Uint8Array);
    const joints=Float32Array.from(jointCodes,i=>boneIds.get(recipe.joints[i]));
    const weights=Float32Array.from(decode(part.w,Uint16Array),w=>w/65535);
    if(isHarlequin){
      for(let n=0;n<positions.length/3;n++){
        const i=n*3,y=positions[i+1];
        let limb=0;
        for(let k=0;k<4;k++)if(/UpperArm|Forearm|Thigh|Shin/.test(recipe.joints[jointCodes[n*4+k]]))limb+=weights[n*4+k];
        const seat=B.Scalar.SmoothStep(0,1,B.Scalar.Clamp((.16-Math.abs(y))/.16,0,1));
        const ease=.009+limb*.011+seat*.013;
        for(let axis=0;axis<3;axis++)positions[i+axis]+=normals[i+axis]*ease;
      }
    }
    const object=new B.Mesh('Tailored '+item.name+' '+layer,scene);
    object.parent=source.parent;
    object.position.copyFrom(source.position);
    object.scaling.copyFrom(source.scaling);
    if(source.rotationQuaternion)object.rotationQuaternion=source.rotationQuaternion.clone();
    else object.rotation.copyFrom(source.rotation);
    const data=new B.VertexData();
    data.positions=positions;
    data.normals=normals;
    data.colors=colors;
    data.indices=indices;
    data.matricesIndices=joints;
    data.matricesWeights=weights;
    data.applyToMesh(object);
    object.skeleton=source.skeleton;
    object.numBoneInfluencers=4;
    object.material=cloth;
    object.isPickable=false;
    object.alwaysSelectAsActiveMesh=true;
    object.metadata={gothamWear:true,tailored:true,slot:item.slot,layer};
    meshes.push(object);
  }
  const dressHem={gown:-.71,swing:-.46,pinafore:-.36,velvet:-.56,sheath:-.53}[item.shape];
  const boots=item.shape==='deck';
  const trousers=item.slot==='pants';
  const sleeves=item.id==='clothing-shirt-1'||isHarlequin;
  let restoreCoverage=null;
  function update(){
    if((dressHem===undefined&&!boots&&!sleeves&&!trousers)||restoreCoverage)return;
    const VK=B.VertexBuffer;
    const positions=source.getVerticesData(VK.PositionKind);
    const weights=source.getVerticesData(VK.MatricesWeightsKind);
    const joints=source.getVerticesData(VK.MatricesIndicesKind);
    const armIndices=new Set(source.skeleton.bones.filter(b=>/Arm|Hand|Finger|Index|Middle|Ring|Little|Thumb/.test(b.name)).map(b=>b.getIndex()));
    const hidden=new Uint8Array(positions.length/3);
    for(let i=0;i<hidden.length;i++){
      const y=positions[i*3+1];
      let arm=0;
      for(let k=0;k<4;k++)if(armIndices.has(joints[i*4+k]))arm+=weights[i*4+k];
      hidden[i]=isHarlequin ?
        (arm>.40&&y>.072&&y<.492)||(arm<.18&&Math.abs(positions[i*3])<.23&&y>-.77&&y<.474)
        : boots ? y<-.702
        : trousers ? y<.093&&y>-.37&&Math.abs(positions[i*3])<.26&&arm<.14
        : sleeves ? y>.076&&y<.491&&arm>.34
        : y<=.097&&y>=dressHem+.018&&arm<.20;
    }
    restoreCoverage=gothamCoverage(source,hidden);
  }
  return {
    count:meshes.length,tailored:true,update,
    setShirtHem:item.slot==='pants'?layerGothamWaist(B,meshes,actor,1.8*stature):null,
    showLayers(top,bottom){for(const mesh of meshes)mesh.setEnabled(mesh.metadata.layer==='upper'?top:bottom);},
    dispose(){
      restoreCoverage?.();
      for(const mesh of meshes)mesh.dispose();
      cloth.dispose();
    },
  };
}

/* Fit layered garments to the current animated character. Source skin weights
   ride the existing rig. Skirts and capes follow its hips and shoulders. */
function buildGothamFit(B,scene,mount,actor,stature,item){
  if(gothamFitGroup(item)){
    const tailored=buildTailoredGotham(B,scene,mount,actor,stature,item);
    if(tailored||item.slot==='swimwear')return tailored;
  }
  const VK=B.VertexBuffer, height=1.8*stature;
  const isSuit=item.slot==='costume', isDress=item.slot==='dress';
  const baseLayer=item.slot==='swimwear';
  const shirt=item.slot==='shirt'||isDress||isSuit||baseLayer;
  const pants=item.slot==='pants'||isSuit||baseLayer;
  const shoes=item.slot==='shoes';
  const bare=actor.computeWorldMatrix(true).clone().invert();
  const cloth=new B.PBRMaterial('Gotham cloth '+item.id,scene);
  cloth.albedoColor=B.Color3.White();
  cloth.metallic=item.shape==='diver'?.13:0;
  cloth.roughness=item.shape==='rain'?.39:['blouse','gown','sheath'].includes(item.shape)?.62:.83;
  cloth.backFaceCulling=false;
  const base=B.Color3.FromHexString(item.color).toLinearSpace();
  const edge=B.Color3.FromHexString(item.accent).toLinearSpace();
  const meshes=[], coverages=[];
  let restoreSleeves=null;
  const line=(d,w)=>1-B.Scalar.SmoothStep(0,1,B.Scalar.Clamp((Math.abs(d)-w*.65)/(w*.45),0,1));
  function tint(x,y,z,detail=false){
    const u=Math.abs(x), front=z>.024;
    const fabric=1+.025*Math.sin(x*125+y*87)*Math.sin(z*109-y*102);
    let trim=detail?.34:0;
    switch(item.pattern){
      case 'rib':trim=Math.max(trim,(1+Math.cos(x*330))*.067);break;
      case 'pin':trim=Math.max(trim,line(Math.sin(106*x),.32)*.27);break;
      case 'zip':trim=Math.max(trim,front?line(x,.007)*.84:0);break;
      case 'stripe':trim=Math.max(trim,line(y-.667,.019)*.60,line(y-.632,.007)*.36);break;
      case 'pocket':trim=Math.max(trim,front&&u>.043&&u<.110?line(y-(shirt?.666:.468),.006)*.54:0);break;
      case 'denim':trim=Math.max(trim,line(u-.135,.014)*.16);break;
      case 'badge': {
        const dx=(x-.061)/.025,dy=(y-.698)/.034;
        if(front&&dx*dx+dy*dy<1)trim=Math.max(trim,.80);
        break;
      }
      case 'diamond': {
        const dx=(u-.077)/.024,dy=(y-.677)/.044;
        if(front&&Math.abs(dx)+Math.abs(dy)<1)trim=Math.max(trim,.76);
        break;
      }
      case 'dot':trim=Math.max(trim,Math.pow(.5+.5*Math.cos(x*147),6)*Math.pow(.5+.5*Math.cos(y*142),6)*.50);break;
    }
    if(item.shape==='harlequin'&&x<-.004)return B.Color3.Lerp(base.scale(.26),edge,trim).scale(fabric);
    if(item.shape==='patrol'&&y>.728)trim=Math.max(trim,line(y-.758,.027)*.19);
    if(item.shape==='diver')trim=Math.max(trim,line(y-.614,.010)*.76,line(y-.641,.004)*.52);
    if(item.shape==='magician'&&front&&y>.60){
      const lapel=.025+(y-.60)*.53;
      trim=Math.max(trim,line(u-lapel,.010)*.64);
    }
    if(item.shape==='cat')trim=Math.max(trim,line(y-.561,.014)*.63);
    return B.Color3.Lerp(base,edge,Math.min(1,trim)).scale(fabric);
  }
  const pieces=mount.getChildMeshes().filter(m=>m.skeleton&&m.getTotalVertices()>0&&
    !m.metadata?.gothamWear&&/body|skin|victoria.*suit/i.test(m.material?.name??'')&&
    !/hair|eye|lash|scalp|brow|neck junction/i.test(m.material?.name??''));
  const p=new B.Vector3(), scratch=new B.Vector3();
  for(const source of pieces){
    const pos=source.getVerticesData(VK.PositionKind), normals=source.getVerticesData(VK.NormalKind);
    const ids=gothamBodyCuts.get(source)?.indices??source.getIndices(), jw=source.getVerticesData(VK.MatricesWeightsKind), ji=source.getVerticesData(VK.MatricesIndicesKind);
    if(!pos||!normals||!ids||!jw||!ji)continue;
    const local=source.computeWorldMatrix(true).multiply(bare);
    const inverse=local.clone().invert();
    const coords=new Float32Array(pos.length);
    for(let j=0;j<pos.length;j+=3){
      B.Vector3.TransformCoordinatesFromFloatsToRef(pos[j],pos[j+1],pos[j+2],local,p);
      coords[j]=p.x/height;coords[j+1]=p.y/height;coords[j+2]=p.z/height;
    }
    const names=new Map(source.skeleton.bones.map((bone,i)=>[bone.getIndex?.()>=0?bone.getIndex():i,bone.name]));
    function inRegion(vertex,region){
      let amount=0;
      for(let i=0;i<4;i++)if(region.test(names.get(ji[vertex*4+i])??''))amount+=jw[vertex*4+i];
      return amount;
    }
    const long=['long','hood','jacket','rain','patrol','harlequin','diver','magician','cat'].includes(item.shape);
    const sleeveless=['vest','gown','pinafore','sheath'].includes(item.shape)||baseLayer;
    const topEnd=long?.497:item.shape==='blouse'?.632:isDress?.735:item.name.includes('Polo')?.696:.666;
    const bottomEnd=isSuit?({patrol:.092,diver:.085,cat:.083,magician:.096}[item.shape]??.087):
      item.shape==='wide'?.087:item.shape==='slim'?.102:.075;
    const shoeEnd=['trail','engineer','deck','high','chelsea'].includes(item.shape)?.139:.086;
    const sourceExtraI=source.getVerticesData(VK.MatricesIndicesExtraKind),sourceExtraW=source.getVerticesData(VK.MatricesWeightsExtraKind);
    const armWeights=new Float32Array(pos.length/3), legWeights=new Float32Array(pos.length/3);
    for(let i=0;i<armWeights.length;i++){
      armWeights[i]=inRegion(i,/Arm|Hand|Finger|Index|Middle|Ring|Little|Thumb/i);
      legWeights[i]=inRegion(i,/Thigh|Shin|Foot|Toe|Hip/i);
    }
    if(shirt&&!sleeveless&&!isDress&&!isSuit){
      const hidden=new Uint8Array(armWeights.length);
      for(let i=0;i<hidden.length;i++){
        const y=coords[i*3+1];
        hidden[i]=armWeights[i]>.31&&y>topEnd+.007&&y<.825;
      }
      coverages.push({source,hidden});
    }
    const parts=baseLayer?['upper','lower']:[item.slot];
    for(const layer of parts){
      const field=new Float32Array(armWeights.length);
      const baseHem=item.shape==='thermal'?.259:item.shape==='crew'?.269:.278;
      const hemY=baseLayer?baseHem:bottomEnd;
      for(let i=0;i<field.length;i++){
        const x=coords[i*3],y=coords[i*3+1],z=coords[i*3+2], arm=armWeights[i];
        const centerFront=z>.025?1-B.Scalar.Clamp(Math.abs(x)/.096,0,1):0;
        const collar=item.shape==='vest'?.805-centerFront*.083:
          item.shape==='gown'?.801-centerFront*.030:
          item.shape==='blouse'?.811-centerFront*.039:
          item.shape==='cami'?.811-centerFront*.052:
          item.shape==='sweetheart'?.813-centerFront*.046:
          item.shape==='scoop'?.813-centerFront*.041:
          (item.shape==='short'&&item.pattern==='badge')?.816-centerFront*.023:.820;
        const waist=baseLayer?.550:isDress?.501:isSuit?.489:gothamShirtHem(item);
        const torsoLimit=isSuit?.223:sleeveless?.149:.206;
        const armLimit=isSuit?.74:sleeveless?.235:.67;
        const torso=Math.min(y-waist,collar-y,torsoLimit-Math.abs(x),armLimit-arm);
        const sleeve=sleeveless?-1:Math.min(arm-(isSuit?.19:.26),y-topEnd,(isSuit?.849:.826)-y);
        // The pelvis and glute deformation bones must stay inside the pants.
        const lowerGate=B.Scalar.Clamp((y-.402)/.082,0,1);
        const leg=Math.min((isSuit?.22:.155)-arm,
          B.Scalar.Lerp(legWeights[i]-(isSuit?.29:.38),(isSuit?.232:.215)-Math.abs(x),lowerGate));
        const trouser=Math.min(y-hemY,(baseLayer?.575:isSuit?.615:.586)-y,leg);
        const coverage=shoes?Math.min(shoeEnd-y,leg):Math.max(
          shirt&&layer!=='lower'?Math.max(torso,sleeve):-1,
          pants&&layer!=='upper'?trouser:-1,
        );
        field[i]=coverage;
      }
      if(isSuit){
        const hidden=new Uint8Array(field.length);
        for(let i=0;i<field.length;i++)hidden[i]=field[i]>.008;
        coverages.push({source,hidden});
      }
      const cut=[], remap=new Map(), samples=[];
      function sample(a,b=a){
        const key=a===b?a:Math.min(a,b)+':'+Math.max(a,b);
        if(!remap.has(key)){
          remap.set(key,samples.length);
          samples.push({a,b,t:a===b?0:field[a]/(field[a]-field[b])});
        }
        return remap.get(key);
      }
      for(let j=0;j<ids.length;j+=3){
        const triangle=[ids[j],ids[j+1],ids[j+2]];
        const poly=[];
        for(let k=0;k<3;k++){
          const a=triangle[k],b=triangle[(k+1)%3];
          if(field[a]>=0)poly.push(sample(a));
          if((field[a]>=0)!==(field[b]>=0))poly.push(sample(a,b));
        }
        for(let k=2;k<poly.length;k++)cut.push(poly[0],poly[k-1],poly[k]);
      }
      if(!cut.length)continue;
      const P=[],N=[],C=[],I=[],W=[],extraIndices=[],extraWeights=[];
      for(const {a,b,t} of samples){
        const v=(attribute,k)=>B.Scalar.Lerp(attribute[a*3+k],attribute[b*3+k],t);
        const x=v(coords,0),y=v(coords,1),z=v(coords,2);
        const hem=Math.abs(y-.528)<.007||Math.abs(y-topEnd)<.007||pants&&Math.abs(y-hemY)<.009;
        const hips=pants&&y>.35&&y<.59&&Math.abs(x)<.215;
        const shoulder=y>.725&&y<.804;
        const volume=item.shape==='hood'?.010:item.shape==='jacket'?.013:item.shape==='rain'?.021:
          item.shape==='diver'?.020:item.shape==='patrol'&&shoulder?.023:
          ['blouse','harlequin'].includes(item.shape)&&y>.65&&Math.abs(x)>.11?.017:0;
        const sleeveEase=shirt&&!sleeveless&&y>topEnd&&y<.819?.022*B.Scalar.Lerp(armWeights[a],armWeights[b],t):0;
        const hemEase=item.slot==='shirt'?.013*Math.max(0,1-Math.abs(y-gothamShirtHem(item))/.091):0;
        const suitEase=isSuit?(hips?.014:.008)+.007*B.Scalar.Lerp(armWeights[a],armWeights[b],t):0;
        const swell=(shoes?.015:baseLayer?.023:hips?.026:isDress?.024:.022)+volume+sleeveEase+hemEase+suitEase;
        const nx=v(normals,0),ny=v(normals,1),nz=v(normals,2);
        p.set(v(pos,0)+nx*swell,v(pos,1)+ny*swell,v(pos,2)+nz*swell);
        const flare=item.shape==='flare'?Math.max(0,.34-y)*.118:item.shape==='wide'&&y<.45?.012:0;
        const seat=hips&&!baseLayer?.020*Math.max(0,1-Math.abs(y-.484)/.120):0;
        B.Vector3.TransformNormalFromFloatsToRef(Math.sign(x)*flare*height,
          shoes&&y<.046?-.010:0,(shoes&&z>.03?.012:0)+(z<0?-seat:seat*.57),inverse,scratch);
        p.addInPlace(scratch);
        P.push(p.x,p.y,p.z);N.push(nx,ny,nz);
        const c=tint(x,y,z,hem||shoes&&y<.043);
        C.push(c.r,c.g,c.b,1);
        if(a===b){
          for(let k=0;k<4;k++){
            I.push(ji[a*4+k]);W.push(jw[a*4+k]);
            if(sourceExtraI&&sourceExtraW){extraIndices.push(sourceExtraI[a*4+k]);extraWeights.push(sourceExtraW[a*4+k]);}
          }
        }else{
          const weights=new Map();
          for(const [index,weight] of [[a,1-t],[b,t]]){
            for(let k=0;k<4;k++){
              const joint=ji[index*4+k], amount=jw[index*4+k]*weight;
              if(amount)weights.set(joint,(weights.get(joint)??0)+amount);
              if(sourceExtraI&&sourceExtraW){
                const joint2=sourceExtraI[index*4+k], amount2=sourceExtraW[index*4+k]*weight;
                if(amount2)weights.set(joint2,(weights.get(joint2)??0)+amount2);
              }
            }
          }
          const count=sourceExtraI&&sourceExtraW?8:4;
          const ranked=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,count);
          const sum=ranked.reduce((total,[,amount])=>total+amount,0)||1;
          for(let k=0;k<count;k++){
            (k<4?I:extraIndices).push(ranked[k]?.[0]??0);
            (k<4?W:extraWeights).push((ranked[k]?.[1]??0)/sum);
          }
        }
      }
      const mesh=new B.Mesh('Worn '+item.name,scene);
      mesh.parent=source.parent;
      mesh.position.copyFrom(source.position);
      mesh.scaling.copyFrom(source.scaling);
      mesh.rotation.copyFrom(source.rotation);
      mesh.rotationQuaternion=source.rotationQuaternion?.clone()??null;
      mesh.setVerticesData(VK.PositionKind,P,false,3);
      mesh.setVerticesData(VK.NormalKind,N,false,3);
      mesh.setVerticesData(VK.ColorKind,C,false,4);
      mesh.setVerticesData(VK.MatricesIndicesKind,I,false,4);
      mesh.setVerticesData(VK.MatricesWeightsKind,W,false,4);
      if(extraWeights.length){
        mesh.setVerticesData(VK.MatricesIndicesExtraKind,extraIndices,false,4);
        mesh.setVerticesData(VK.MatricesWeightsExtraKind,extraWeights,false,4);
      }
      mesh.setIndices(cut);
      mesh.skeleton=source.skeleton;
      mesh.numBoneInfluencers=source.numBoneInfluencers;
      mesh.alwaysSelectAsActiveMesh=true;
      mesh.material=cloth;
      mesh.isPickable=false;
      mesh.metadata={gothamWear:true,slot:item.slot,layer};
      meshes.push(mesh);
    }
  }

  const components=[];
  function flexible(name,rows,sides,loop,points){
    const mesh=new B.Mesh(name,scene);
    const pos=new Float32Array(rows*sides*3),norm=new Float32Array(pos.length), colors=[],indexes=[];
    for(let row=0;row<rows;row++){
      for(let side=0;side<sides;side++){
        const c=B.Color3.Lerp(base,edge,row===0?.30:row===rows-1?.17:0);
        colors.push(c.r,c.g,c.b,1);
        if(row===rows-1||!loop&&side===sides-1)continue;
        const a=row*sides+side,b=row*sides+(side+1)%sides;
        indexes.push(a,a+sides,b,b,a+sides,b+sides);
      }
    }
    function update(){
      for(let row=0;row<rows;row++)for(let col=0;col<sides;col++){
        const v=points(row/(rows-1),col/(loop?sides:sides-1));
        pos.set(v,(row*sides+col)*3);
      }
      B.VertexData.ComputeNormals(pos,indexes,norm);
      mesh.updateVerticesData(VK.PositionKind,pos,true);
      mesh.updateVerticesData(VK.NormalKind,norm);
    }
    mesh.setVerticesData(VK.PositionKind,pos,true,3);
    mesh.setVerticesData(VK.NormalKind,norm,true,3);
    mesh.setVerticesData(VK.ColorKind,colors,false,4);
    mesh.setIndices(indexes);
    mesh.parent=actor;
    mesh.material=cloth;
    mesh.metadata={gothamWear:true,slot:item.slot};
    mesh.isPickable=false;
    meshes.push(mesh);
    components.push(update);
  }
  let rig=null;
  const pose={hip:0,hipZ:0,left:0,right:0,shoulder:0,shoulderZ:0};
  function update(character){
    if(!restoreSleeves&&coverages.length)restoreSleeves=coverages.map(({source,hidden})=>gothamCoverage(source,hidden));
    rig=character;
    if(!components.length)return;
    actor.computeWorldMatrix(true);
    const inv=actor.getWorldMatrix().clone().invert();
    function point(id){
      const joint=rig?.joint(id);
      return joint?B.Vector3.TransformCoordinates(joint.computeWorldMatrix(true).getTranslation(),inv):null;
    }
    const hip=point('Pelvis'),l=point('Shin.L'),r=point('Shin.R');
    const chest=point('Neck');
    pose.hip=hip?B.Scalar.Clamp(hip.y+.083*height,height*.533,height*.593):height*.564;
    pose.hipZ=hip?hip.z:0;
    pose.left=l?l.z-pose.hipZ:0;
    pose.right=r?r.z-pose.hipZ:0;
    pose.shoulder=chest?chest.y-.025:height*.79;
    pose.shoulderZ=chest?chest.z:0;
    for(const component of components)component();
  }
  if(isDress){
    const length={gown:.41,swing:.29,pinafore:.25,velvet:.32,sheath:.36}[item.shape]??.29;
    const flare={gown:.083,swing:.109,pinafore:.078,velvet:.067,sheath:.046}[item.shape]??.07;
    flexible('Worn '+item.name+' skirt',11,36,true,(t,u)=>{
      const a=u*Math.PI*2;
      const legTravel=Math.sin(a)>=0?Math.max(0,pose.left,pose.right):Math.min(0,pose.left,pose.right);
      const stride=legTravel*Math.sin(a)**2*t*t*.84;
      const ripples=(.007+t*.015)*Math.cos(a*9);
      const hipEase=Math.sin(Math.min(1,t*3.4)*Math.PI*.5)*.025;
      const radii=.127+hipEase+t*flare+ripples;
      return [Math.cos(a)*radii*height,pose.hip-t*height*length,
        pose.hipZ+Math.sin(a)*(.106+hipEase+flare*t*.70+ripples)*height+stride];
    });
  }
  if((isSuit&&['patrol','magician','cat'].includes(item.shape))||item.shape==='rain'){
    const long=item.shape==='patrol'?.48:item.shape==='magician'?.41:item.shape==='rain'?.19:.26;
    flexible('Worn '+item.name+' cape',12,25,false,(t,u)=>{
      const a=(u-.5)*2;
      const fold=Math.cos(a*14)*.018*t+Math.sin(t*7+pose.left*5)*.024*t*t;
      const scallop=item.shape==='patrol'?.04*Math.cos(a*18)*t*t*t:0;
      const tails=item.shape==='magician'?.15*(1-Math.abs(a))*t*t:0;
      return [a*(.120+.093*t)*height,pose.shoulder-t*height*long+Math.abs(a)*.020+scallop+tails,
        pose.shoulderZ-height*(.093+.099*t+fold+(.018*pose.right*t))];
    });
  }
  return {
    count:meshes.length,update,
    setShirtHem:item.slot==='pants'?layerGothamWaist(B,meshes,actor,height):null,
    showLayers(top,bottom){
      if(baseLayer)for(const mesh of meshes)mesh.setEnabled(mesh.metadata.layer==='upper'?top:bottom);
    },
    dispose(){for(const restore of restoreSleeves??[])restore();for(const mesh of meshes)mesh.dispose();cloth.dispose();},
  };
}
