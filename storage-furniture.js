const STORAGE_FURNITURE = [
  {"title":"Storage · Boxes, bins and chests","path":"assets/storage-furniture/storage-1.glb.gz","items":[
    {"id":"storage-moving","name":"Express Moving Carton","form":"box","size":[0.65,0.48,0.51],"color":"#b99560","accent":"#d3b47b","price":0,"tier":0,"compartments":["Folding flaps"],"motions":["lid"]},
    {"id":"storage-produce","name":"Robinson Market Produce Flat","form":"produce","size":[0.72,0.30,0.48],"color":"#9f7549","accent":"#637554","price":0,"tier":0,"compartments":["Tray"],"motions":["open"]},
    {"id":"storage-recordbox","name":"Burnside Records Mailer","form":"mail","size":[0.51,0.36,0.49],"color":"#b59b79","accent":"#784a5d","price":0,"tier":0,"compartments":["Mailer flap"],"motions":["lid"]},
    {"id":"storage-ribbedbin","name":"Foundry Stack-Lock Bin","form":"bin","size":[0.77,0.52,0.55],"color":"#465a64","accent":"#b18641","price":0,"tier":0,"compartments":["Snap lid"],"motions":["lid"]},
    {"id":"storage-clearbin","name":"Harbor Clear-Latch Tote","form":"clear","size":[0.68,0.48,0.49],"color":"#6e9d98","accent":"#2b6068","price":0,"tier":0,"compartments":["Latched lid"],"motions":["lid"]},
    {"id":"storage-partsbin","name":"Transit Workshop Parts Bin","form":"hopper","size":[0.54,0.32,0.47],"color":"#6c4458","accent":"#d5a555","price":0,"tier":0,"compartments":["Open-front bin"],"motions":["open"]},
    {"id":"storage-steamer","name":"Wayne Steamer Trunk","form":"trunk","size":[1.02,0.63,0.60],"color":"#3e514c","accent":"#c1a36b","price":185,"tier":2,"compartments":["Trunk lid"],"motions":["lid"],"themed":true},
    {"id":"storage-cedar","name":"Bristol Cedar Blanket Chest","form":"cedar","size":[0.93,0.56,0.54],"color":"#885637","accent":"#c39260","price":78,"tier":0,"compartments":["Cedar compartment"],"motions":["lid"]},
    {"id":"storage-roadcase","name":"Monarch Touring Chest","form":"road","size":[0.87,0.59,0.56],"color":"#423b54","accent":"#b4a0a5","price":112,"tier":1,"compartments":["Padded interior"],"motions":["lid"]}
  ]},
  {"title":"Storage · Dressers and display cases","path":"assets/storage-furniture/storage-2.glb.gz","items":[
    {"id":"storage-tallboy","name":"Burnside Oak Tallboy","form":"tallboy","size":[0.78,1.28,0.49],"color":"#7b583e","accent":"#ba9559","price":97,"tier":0,"compartments":["Top drawer","Linen drawer","Deep drawer","Bottom drawer"],"motions":["slide","slide","slide","slide"]},
    {"id":"storage-vanity","name":"Bristol Bowfront Dresser","form":"bowfront","size":[1.03,0.91,0.55],"color":"#734753","accent":"#c2a777","price":143,"tier":1,"compartments":["Jewelry drawer","Middle drawer","Bottom drawer"],"motions":["slide","slide","slide"]},
    {"id":"storage-steeldresser","name":"Foundry Steel Locker Dresser","form":"steel","size":[0.88,1.09,0.57],"color":"#536864","accent":"#b58346","price":83,"tier":0,"compartments":["Parts drawer","Middle drawer","Bottom drawer"],"motions":["slide","slide","slide"]},
    {"id":"storage-curio","name":"Clocktower Arched Curio","form":"arched","size":[0.78,1.53,0.44],"color":"#4e3d45","accent":"#c7a66c","price":195,"tier":1,"compartments":["Glass curio door"],"motions":["door"]},
    {"id":"storage-slope","name":"Monarch Ticket Counter Case","form":"sloped","size":[1.08,0.88,0.57],"color":"#56445d","accent":"#cfab62","price":116,"tier":0,"compartments":["Tilt-up counter glass"],"motions":["lid"]},
    {"id":"storage-museum","name":"Gotham Museum Specimen Case","form":"museum","size":[0.81,1.28,0.55],"color":"#36444c","accent":"#d2ae6f","price":255,"tier":2,"compartments":["Specimen cabinet","Archive drawer"],"motions":["door","slide"]},
    {"id":"storage-figures","name":"Batgirl Figure Cabinet","form":"figure","size":[0.77,1.17,0.47],"color":"#59486d","accent":"#dfb16e","price":167,"tier":1,"compartments":["Figure display"],"motions":["door"],"themed":true},
    {"id":"storage-jewels","name":"Wayne Gala Jewelry Vitrine","form":"vitrine","size":[0.93,0.90,0.53],"color":"#4d4a59","accent":"#d4b886","price":289,"tier":2,"compartments":["Glass jewelry lid"],"motions":["lid"],"themed":true},
    {"id":"storage-corner","name":"Harbor Ship Model Cabinet","form":"corner","size":[0.89,1.30,0.53],"color":"#496466","accent":"#bca477","price":107,"tier":0,"compartments":["Display door","Chart drawer"],"motions":["door","slide"]}
  ]},
  {"title":"Storage · More furniture","path":"assets/storage-furniture/storage-3.glb.gz","items":[
    {"id":"storage-nightstand","name":"Park Row Bedside Cabinet","form":"night","size":[0.63,0.67,0.47],"color":"#645448","accent":"#c49a61","price":34,"tier":0,"compartments":["Bedside drawer","Lower cupboard"],"motions":["slide","door"]},
    {"id":"storage-apothecary","name":"Robinson Apothecary Cabinet","form":"apothecary","size":[1.02,1.13,0.48],"color":"#576758","accent":"#c2ac7e","price":154,"tier":1,"compartments":["Label drawer","Herb drawer","Bottle drawer","Stock drawer"],"motions":["slide","slide","slide","slide"]},
    {"id":"storage-records","name":"Burnside Record Console","form":"records","size":[1.15,0.73,0.52],"color":"#755543","accent":"#d6b176","price":95,"tier":0,"compartments":["Record cupboard"],"motions":["door"]},
    {"id":"storage-sideboard","name":"Wayne Dining Sideboard","form":"sideboard","size":[1.24,0.96,0.55],"color":"#544439","accent":"#c4a478","price":250,"tier":2,"compartments":["Silver drawer","Serving cupboard"],"motions":["slide","door"],"themed":true},
    {"id":"storage-bench","name":"Arkham Lift-Seat Hall Bench","form":"bench","size":[1.05,0.58,0.53],"color":"#556858","accent":"#a7a781","price":63,"tier":0,"compartments":["Lift-seat compartment"],"motions":["lid"],"themed":true},
    {"id":"storage-locker","name":"GCPD Evidence Cabinet","form":"locker","size":[0.75,1.45,0.54],"color":"#455664","accent":"#b1b0a0","price":119,"tier":1,"compartments":["Evidence shelf","Bottom drawer"],"motions":["door","slide"],"themed":true},
    {"id":"storage-desk","name":"Clocktower Rolltop Desk","form":"desk","size":[1.08,1.18,0.60],"color":"#875c44","accent":"#c4a574","price":174,"tier":1,"compartments":["Rolltop cubby","Writing drawer"],"motions":["roll","slide"]}
  ]}
];

const FURNITURE_SETS=[...STORAGE_FURNITURE,...HOME_FURNITURE];
const storageFurnitureById=new Map([...FURNITURE_SETS,...ELECTRONICS_CATALOG,...ARCADE_DECOR,...GOTHAM_RELICS].flatMap(group=>group.items.map(item=>[item.id,{group,item}])));

function storageOpeningController(B,model,definition){
  const nodes=model.getChildTransformNodes();
  return definition.motions.map((motion,index)=>{
    const moving=nodes.find(node=>new RegExp('(?:^|[. ])section-'+index+'(?:\\.\\d+)?$').test(node.name));
    if(!moving)return ()=>{};
    const rest=moving.position.clone(), scale=moving.scaling.clone();
    const initial=moving.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(moving.rotation);
    let amount=0,target=0;
    function apply(t){
      moving.position.copyFrom(rest);
      moving.scaling.copyFrom(scale);
      if(motion==='slide')moving.position.z+=definition.size[2]*.58*t;
      else if(motion==='roll'){
        moving.position.y+=definition.size[1]*.59*t;
        moving.scaling.y*=1-.85*t;
      }
      moving.rotationQuaternion=motion==='door'?initial.multiply(B.Quaternion.RotationAxis(B.Axis.Y,-1.38*t)):
        motion==='lid'?initial.multiply(B.Quaternion.RotationAxis(B.Axis.X,-1.22*t)):initial.clone();
    }
    function set(open,animate=false){
      target=Number(open);
      if(!animate){amount=target;apply(amount);}
    }
    set.meshes=moving.getChildMeshes();
    if(motion==='slide')set.drawer=moving.getChildTransformNodes(true).find(node=>node.name.includes('content-'+index));
    set.step=dt=>{
      if(amount===target)return;
      amount=target>amount?Math.min(target,amount+dt*4):Math.max(target,amount-dt*4);
      apply(amount*amount*(3-2*amount));
    };
    return set;
  });
}

function setFurnitureRug(node,flat){
  for(const part of node.getChildTransformNodes()){
    if(/(?:^|[. ])rug-flat(?:\.\d+)?$/.test(part.name))part.setEnabled(flat);
    if(/(?:^|[. ])rug-rolled(?:\.\d+)?$/.test(part.name))part.setEnabled(!flat);
  }
}

function furniturePlacement(B,actor,definition,flat=false){
  const [,,depth]=flat?definition.laid:definition.size;
  const f=new B.Vector3(Math.sin(actor.rotation.y),0,Math.cos(actor.rotation.y));
  return actor.position.add(f.scale(.47+depth*.5));
}

const storageFurnitureCache=new WeakMap();
async function storageFurnitureClone(B,scene,root,definition){
  const group=definition.sourcePack??storageFurnitureById.get(definition.id)?.group;
  if(!group)throw Error('No asset pack for '+definition.id);
  let cache=storageFurnitureCache.get(scene);
  if(!cache){cache=new Map();storageFurnitureCache.set(scene,cache);}
  function trim(){
    const idle=[...cache.entries()].filter(([,entry])=>entry.refs===0&&entry.container).sort((a,b)=>a[1].last-b[1].last);
    while(idle.length>3){const [path,entry]=idle.shift();cache.delete(path);entry.container.dispose();}
  }
  if(!cache.has(group.path)){
    const split=group.path.lastIndexOf('/')+1;
    const entry={refs:0,last:performance.now(),container:null,promise:null};
    cache.set(group.path,entry);
    entry.promise=B.SceneLoader.LoadAssetContainerAsync(group.path.slice(0,split),group.path.slice(split),scene)
      .then(container=>{entry.container=container;trim();return container;})
      .catch(error=>{if(cache.get(group.path)===entry)cache.delete(group.path);throw error;});
  }
  const entry=cache.get(group.path);entry.refs++;entry.last=performance.now();
  root.onDisposeObservable.addOnce(()=>{entry.refs--;entry.last=performance.now();trim();});
  const container=await entry.promise;
  if(root.isDisposed())return null;
  const source=container.meshes[0], template=[...container.transformNodes,...container.meshes].find(node=>node.name==='prop-'+definition.id);
  if(!template)throw Error('Missing storage sculpt '+definition.id);
  const transform=new B.TransformNode('Storage glTF axes',scene);
  transform.parent=root;
  transform.scaling.copyFrom(source.scaling);
  if(source.rotationQuaternion)transform.rotationQuaternion=source.rotationQuaternion.clone();
  else transform.rotation.copyFrom(source.rotation);
  const prop=template.clone('Storage '+definition.id,transform,false);
  if(!prop){transform.dispose();return null;}
  for(const mesh of prop.getChildMeshes())mesh.isPickable=false;
  polishGothamProp(prop.getChildMeshes());
  if(definition.normalizeSculpt){
    // Center small collectible assets and fit their original proportions to the reserved footprint.
    const boundsInRoot=()=>{
      const inverse=root.computeWorldMatrix(true).clone().invert();
      const min=new B.Vector3(Infinity,Infinity,Infinity),max=new B.Vector3(-Infinity,-Infinity,-Infinity);
      for(const mesh of [...prop.getChildMeshes(),...(prop.getBoundingInfo?[prop]:[])]){
        mesh.computeWorldMatrix(true);
        for(const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld){
          const local=B.Vector3.TransformCoordinates(corner,inverse);
          min.minimizeInPlace(local);max.maximizeInPlace(local);
        }
      }
      return {min,max};
    };
    const bounds=boundsInRoot(), span=bounds.max.subtract(bounds.min);
    const [w,h,d]=definition.size;
    const factor=Math.min(w/Math.max(.001,span.x),h/Math.max(.001,span.y),d/Math.max(.001,span.z));
    if(Number.isFinite(factor)&&factor>0){
      transform.scaling.scaleInPlace(factor);
      const fitted=boundsInRoot();
      transform.position.set(-(fitted.min.x+fitted.max.x)/2,-fitted.min.y,-(fitted.min.z+fitted.max.z)/2);
    }
  }
  if(definition.kind==='wallDecor')applyGothamWallPrint(B,scene,root,definition);
  if(definition.rug)setFurnitureRug(transform,false);
  return storageOpeningController(B,prop,definition);
}

/* The showroom keeps one sample per compartment so putting something
   away and retrieving it can be tried without altering the locker save. */
function createStorageShowroom(B,scene){
  const state=new Map();
  const dialog=document.createElement('dialog');
  dialog.id='storage-showroom';
  dialog.setAttribute('aria-label','Storage workshop');
  dialog.style.cssText='color:#f4ebd8;background:#22353c;border:1px solid #ad8d5a;border-radius:11px;width:min(83vw,26rem);padding:16px;font:15px system-ui;max-height:76vh;overflow:auto';
  const head=document.createElement('h2'),detail=document.createElement('p'),parts=document.createElement('section');
  const close=document.createElement('button');
  close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();
  function style(button){
    button.style.cssText='background:#344a52;color:#fff;border:1px solid #ab9678;border-radius:7px;padding:8px 10px;font:14px system-ui;min-height:38px;touch-action:manipulation;margin:3px 5px 3px 0';
  }
  style(close);
  dialog.append(head,detail,parts,close);
  document.body.append(dialog);
  const openKey=item=>item.id;
  function flags(item){
    const k=openKey(item);
    if(!state.has(k))state.set(k,item.compartments.map(()=>({open:false,occupied:false})));
    return state.get(k);
  }
  function render(item){
    const data=flags(item);
    item.storageOpenings.forEach((move,i)=>move(data[i].open));
    for(const [i,unit] of data.entries()){
      let sample=item.storageSamples[i];
      if(unit.occupied&&!sample){
        sample=new B.TransformNode('Stored field notebook '+i,scene);
        sample.parent=item.anchor;
        const [w,h,d]=item.size;
        const modelScale=1;
        const height=item.motions[i]==='slide' ? (item.compartments.length>2 ? h*(.76-i*.18):h*.45) : h*.22;
        sample.position.set(0,height*modelScale,(item.motions[i]==='slide'?d*.57:0)*modelScale);
        const cover=B.MeshBuilder.CreateBox('Notebook cloth cover',{width:w*.28,height:.037,depth:d*.33},scene);
        const paper=B.MeshBuilder.CreateBox('Notebook paper block',{width:w*.24,height:.021,depth:d*.30},scene);
        cover.parent=paper.parent=sample;
        cover.scaling.setAll(modelScale);paper.scaling.setAll(modelScale);paper.position.z=.010;
        cover.material=new B.StandardMaterial('Dark red book cloth',scene);
        paper.material=new B.StandardMaterial('Aged ivory page edges',scene);
        cover.material.diffuseColor=B.Color3.FromHexString('#724457');
        paper.material.diffuseColor=B.Color3.FromHexString('#d3bc93');
        paper.position.y=.015*modelScale;
        cover.isPickable=paper.isPickable=false;
        item.meshes.push(cover,paper);
        item.storageSamples[i]=sample;
      }
      sample?.setEnabled(unit.open&&unit.occupied);
    }
  }
  function button(label,run){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.onclick=run;style(b);
    return b;
  }
  function draw(item){
    head.textContent=item.name;
    detail.textContent='Resale $'+item.price+' · '+item.compartments.length+' storage '+(item.compartments.length===1?'space':'spaces');
    parts.replaceChildren();
    flags(item).forEach((unit,i)=>{
      const row=document.createElement('div');
      row.append(button((unit.open?'Close ':'Open ')+item.compartments[i],()=>{
        unit.open=!unit.open;render(item);draw(item);
      }));
      if(unit.open)row.append(button(unit.occupied?'Take notebook':'Store notebook',()=>{
        unit.occupied=!unit.occupied;render(item);draw(item);
      }));
      parts.append(row);
    });
  }
  return {
    restore:render,
    show(item){
      draw(item);
      if(!dialog.open)dialog.showModal();
    },
    close(){if(dialog.open)dialog.close();},
    get active(){return dialog.open;},
  };
}
