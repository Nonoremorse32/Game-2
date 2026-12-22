/* Fit layered garments to the current animated character. Source skin weights
   ride the existing rig. Skirts and capes follow its hips and shoulders. */
function buildGothamFit(B,scene,mount,actor,stature,item){
  const VK=B.VertexBuffer, height=1.8*stature;
  const isSuit=item.slot==='costume', isDress=item.slot==='dress';
  const shirt=item.slot==='shirt'||isDress||isSuit;
  const pants=item.slot==='pants'||isSuit;
  const shoes=item.slot==='shoes';
  const bare=actor.computeWorldMatrix(true).clone().invert();
  const cloth=new B.PBRMaterial('Gotham cloth '+item.id,scene);
  cloth.albedoColor=B.Color3.White();
  cloth.metallic=item.shape==='diver'?.13:0;
  cloth.roughness=['blouse','gown','sheath'].includes(item.shape)?.62:.83;
  cloth.backFaceCulling=false;
  const base=B.Color3.FromHexString(item.color).toLinearSpace();
  const edge=B.Color3.FromHexString(item.accent).toLinearSpace();
  const meshes=[];
  const avg=(a,b,c)=>(a+b+c)/3;
  function tint(x,y,z,detail=false){
    const u=Math.abs(x);
    const grain=1+.11*Math.sin(165*x+115*y)*Math.sin(151*z-102*y)+.095*Math.sin(x*38+y*26+z*41);
    let trim=detail?.40:0;
    switch(item.pattern){
      case 'rib':trim=(Math.sin(390*x)+1)*.084;break;
      case 'pin':trim=Math.max(trim,Math.abs(Math.sin(141*x))<.17?.51:.015);break;
      case 'zip':trim=Math.max(trim,z>.05&&u<.011?.87:u>.145&&Math.abs(y-.62)<.018?.42:0);break;
      case 'stripe':trim=Math.max(trim,(y>.62&&y<.65)||(y>.27&&y<.30)||u>.151?.57:.035);break;
      case 'pocket':trim=Math.max(trim,z>.035&&u>.055&&u<.123&&Math.abs(y-(shirt?.69:.47))<.023?.61:0);break;
      case 'denim':trim=Math.max(trim,u>.124&&Math.abs(Math.sin(y*88))>.34?.36:.038);break;
      case 'badge':trim=Math.max(trim,z>.025&&Math.abs(u-.066)+Math.abs(y-.72)*1.3<.036?.92:0);break;
      case 'diamond':trim=Math.max(trim,Math.abs(Math.sin(74*x+40*y)*Math.sin(74*x-40*y))>.64?.71:.01);break;
    }
    if(item.shape==='harlequin'&&x<-.024)trim=Math.max(trim,.38);
    return B.Color3.Lerp(base,edge,Math.min(1,trim)).scale(grain);
  }
  const pieces=mount.getChildMeshes().filter(m=>m.skeleton&&m.getTotalVertices()>0&&
    !m.metadata?.gothamWear&&/body|skin|victoria.*suit/i.test(m.material?.name??'')&&
    !/hair|eye|lash|scalp|brow|neck junction/i.test(m.material?.name??''));
  const p=new B.Vector3(), scratch=new B.Vector3();
  for(const source of pieces){
    const pos=source.getVerticesData(VK.PositionKind), normals=source.getVerticesData(VK.NormalKind);
    const ids=source.getIndices(), jw=source.getVerticesData(VK.MatricesWeightsKind), ji=source.getVerticesData(VK.MatricesIndicesKind);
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
    const cut=[], remap=new Map();
    const topEnd=['long','hood','jacket','patrol','harlequin','diver','magician'].includes(item.shape)?.488:.59;
    const bottomEnd=item.shape==='wide'?.087:item.shape==='slim'?.102:.075;
    const shoeEnd=['trail','engineer','deck','high','chelsea'].includes(item.shape)?.139:.086;
    function assign(index){
      if(!remap.has(index))remap.set(index,remap.size);
      cut.push(remap.get(index));
    }
    for(let j=0;j<ids.length;j+=3){
      const a=ids[j],b=ids[j+1],c=ids[j+2];
      const x=avg(coords[a*3],coords[b*3],coords[c*3]);
      const y=avg(coords[a*3+1],coords[b*3+1],coords[c*3+1]);
      const z=avg(coords[a*3+2],coords[b*3+2],coords[c*3+2]);
      const arm=inRegion(a,/Arm|Hand/)+inRegion(b,/Arm|Hand/)+inRegion(c,/Arm|Hand/)>1.58;
      const leg=inRegion(a,/Thigh|Shin|Foot|Toe|Pelvis/)+inRegion(b,/Thigh|Shin|Foot|Toe|Pelvis/)+inRegion(c,/Thigh|Shin|Foot|Toe|Pelvis/)>1.36;
      const sleeveless=['vest','gown','pinafore'].includes(item.shape);
      const collar=item.shape==='vest'||item.shape==='gown'?(.775-.072*Math.max(0,z)): .815;
      const waist=isDress?.533:item.shape==='vest'?.55:.523;
      const torso=y>=waist&&y<=collar&&Math.abs(x)<(sleeveless?.132:.193)&&(!arm||y>.716);
      const sleeve=arm&&y>=topEnd&&y<=.813&&!sleeveless;
      if(shirt&&(torso||sleeve)||pants&&y>=bottomEnd&&y<=.565&&leg||shoes&&y<=shoeEnd&&leg){
        assign(a);assign(b);assign(c);
      }
    }
    if(!cut.length)continue;
    const P=[],N=[],C=[],I=[],W=[],extraIndices=[],extraWeights=[];
    const sourceExtraI=source.getVerticesData(VK.MatricesIndicesExtraKind),sourceExtraW=source.getVerticesData(VK.MatricesWeightsExtraKind);
    for(const index of remap.keys()){
      const off=index*3, x=coords[off],y=coords[off+1],z=coords[off+2];
      const hem=Math.abs(y-.528)<.018||Math.abs(y-topEnd)<.012||pants&&Math.abs(y-bottomEnd)<.014;
      const swell=(shoes?.015:isDress?.018:pants?.014:.019)
        +(['wide','flare','jacket','hood','diver'].includes(item.shape)?.013:0)
        +.003*Math.sin(y*63+x*24)*Math.cos(z*52);
      p.set(pos[off]+normals[off]*swell,pos[off+1]+normals[off+1]*swell,pos[off+2]+normals[off+2]*swell);
      const flare=item.shape==='flare'?Math.max(0,.34-y)*.118:0;
      B.Vector3.TransformNormalFromFloatsToRef(Math.sign(x)*flare*height,
        shoes&&y<.046?-.010:0,shoes&&z>.03?.012:0,inverse,scratch);
      p.addInPlace(scratch);
      P.push(p.x,p.y,p.z);N.push(normals[off],normals[off+1],normals[off+2]);
      const c=tint(x,y,z,hem||shoes&&y<.043);
      C.push(c.r,c.g,c.b,1);
      for(let k=0;k<4;k++){
        I.push(ji[index*4+k]);W.push(jw[index*4+k]);
        if(sourceExtraI&&sourceExtraW){extraIndices.push(sourceExtraI[index*4+k]);extraWeights.push(sourceExtraW[index*4+k]);}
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
    mesh.metadata={gothamWear:true,slot:item.slot};
    meshes.push(mesh);
  }

  const components=[];
  function flexible(name,rows,sides,loop,points){
    const mesh=new B.Mesh(name,scene);
    const pos=new Float32Array(rows*sides*3),norm=new Float32Array(pos.length), colors=[],indexes=[];
    for(let row=0;row<rows;row++){
      for(let side=0;side<sides;side++){
        const c=tint((side/sides-.5)*.27,(1-row/rows)*.32+.26,.2,row===0||row===rows-1);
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
    pose.hip=hip?B.Scalar.Clamp(hip.y+.045*height,height*.47,height*.58):height*.535;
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
      const stride=(Math.cos(a)>0?pose.left:pose.right)*t*t*.70;
      const ripples=(.007+t*.015)*Math.cos(a*9);
      const radii=.146+t*flare+ripples;
      return [Math.cos(a)*radii*height,pose.hip-t*height*length,
        pose.hipZ+Math.sin(a)*(.098+flare*t*.70+ripples+.022)*height+stride];
    });
  }
  if(isSuit&&['patrol','magician','cat'].includes(item.shape)){
    const long=item.shape==='patrol'?.48:item.shape==='magician'?.41:.29;
    flexible('Worn '+item.name+' cape',12,25,false,(t,u)=>{
      const a=(u-.5)*2;
      const fold=
        Math.cos(a*14)*.018*t+Math.sin(t*7+pose.left*5)*.024*t*t;
      return [a*(.120+.093*t)*height,pose.shoulder-t*height*long+Math.abs(a)*.020,
        pose.shoulderZ-height*(.093+.099*t+fold+(.018*pose.right*t))];
    });
  }
  return {count:meshes.length,update,dispose(){for(const mesh of meshes)mesh.dispose();cloth.dispose();}};
}
