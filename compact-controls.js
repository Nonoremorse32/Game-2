/* Six touch actions use the same scene affordances as keyboard and gamepad. */
(() => {
  const byId=id=>document.getElementById(id);
  const top=document.createElement('div');
  top.id='game-top-bar';
  const display=document.createElement('label');
  display.id='game-display';
  const label=document.createElement('span');
  label.textContent='Display';
  const placeholder=document.createElement('select');
  placeholder.setAttribute('aria-label','Display');
  placeholder.add(new Option('Test Island',''));
  placeholder.disabled=true;
  display.append(label,placeholder);
  const menu=byId('pause-menu-button');
  menu.textContent='Menu';
  top.append(byId('release'),display,menu);
  document.body.append(top);
  const inventory=document.createElement('details');
  inventory.id='game-inventory-menu';
  const summary=document.createElement('summary');
  summary.textContent='Items and locker tests';
  inventory.append(summary);
  const lockerTests=byId('gates-test-directory');
  if(lockerTests){
    const button=document.createElement('button');
    button.textContent='Auctions';
    button.onclick=()=>{setPaused(false);openLockerDirectory();};
    inventory.append(button);
  }
  const album=document.createElement('button');
  album.type='button';album.textContent='Cutie Cards';
  album.onclick=()=>CUTIE_CARDS.album();
  const controlMode=buttonMode();
  byId('resume-game').before(controlMode,album,inventory);
  function buttonMode(){
    const button=document.createElement('button');button.type='button';
    let mode;try{mode=localStorage.getItem('game2-control-mode')}catch{}
    if(!['phone','controller'].includes(mode))mode=Array.from(navigator.getGamepads?.()||[]).some(Boolean)?'controller':'phone';
    function sync(){button.textContent='Controls: '+(mode==='controller'?'Controller':'Phone');button.title='Controller: A interact/hold pickup in storage or drag, X punch, hold Y scan in storage; Y take clothing/hold wear elsewhere, B jump, left stick click sprint/nitro, right stick click crouch, LT aim, RT attack/fire, RB reload';document.body.classList.toggle('controller-mode',mode==='controller');try{localStorage.setItem('game2-control-mode',mode)}catch{}}
    button.onclick=()=>{mode=mode==='controller'?'phone':'controller';sync();};
    window.gameControlMode=()=>mode;sync();return button;
  }
  const modeStyle=document.createElement('style');
  modeStyle.textContent='body.controller-mode #pad,body.controller-mode #game-controls,body.controller-mode #island-action,body.controller-mode #furniture-action,body.controller-mode #nitro,body.controller-mode #jump,body.controller-mode #slide,body.controller-mode #greet,body.controller-mode #drag,body.controller-mode #dance,body.controller-mode #bathroom-emote,body.controller-mode #tv-prop-button,body.controller-mode #hug,body.controller-mode #embrace,body.controller-mode #playtap{display:none!important}body.island-driving:not(.controller-mode) #nitro{display:block!important}';
  document.head.append(modeStyle);

  window.mountGameDisplay=(selector,tools)=>{
    display.replaceChildren(label,selector);
    inventory.append(tools);
  };
  const existing=document.querySelector('#collectible-tools select');
  if(existing)window.mountGameDisplay(existing,byId('collectible-tools'));

  const stack=document.createElement('nav');
  stack.id='game-controls';
  stack.setAttribute('aria-label','Game actions');
  function button(name,action,parent=stack){
    const node=document.createElement('button');
    node.type='button';node.textContent=name;node.onclick=action??null;
    parent.append(node);
    return node;
  }
  const interact=button('Interact',()=>perform('interact'));
  const pickup=button('Pick up',null);
  const scan=button('Scan',()=>window.gameScanLocker?.());scan.hidden=true;
  const run=byId('run');
  run.textContent='Run';
  stack.append(run);
  const crouch=button('Crouch',()=>{slideRequested=true;});
  const drag=button('Drag',()=>{if(onIslandOne)window.cityDragToggle?.();else toggleDrag();});
  const attack=button('Punch',()=>window.cityAttack?.());
  const emote=button('Emote',openEmotes);
  document.body.append(stack);
  const picker=document.createElement('dialog');
  picker.id='emote-picker';
  picker.setAttribute('aria-label','Emotes');
  const emoteTitle=document.createElement('strong');
  emoteTitle.textContent='Emotes';
  picker.append(emoteTitle);
  const dance=button('Dance',()=>{picker.close();toggleDance();},picker);
  const friendly=button('Hug',()=>{picker.close();friendlyEmbrace();},picker);
  const wave=button('Wave',()=>{picker.close();greet();},picker);
  button('Close',()=>picker.close(),picker);
  document.body.append(picker);
  function openEmotes(){
    if(blocked())return;
    dance.disabled=heavyFurnitureHeld();
    friendly.disabled=onIslandOne||!canHug();
    wave.disabled=onIslandOne||byId('greet').disabled;
    joy.x=joy.y=0;knob.style.transform='';keys={};running=false;
    picker.showModal();
  }
  function blocked(){
    return paused||document.body.classList.contains('tv-watching')||!!document.querySelector('dialog[open]');
  }
  // Physical wardrobe on Test Island. The narrow cabinet is clear of the central path.
  const closetBounds={x:-3.6,z:-3.3,halfX:.83,halfZ:.49};
  window.game2ClosetBounds=closetBounds;
  const cabinet=new B.TransformNode('Harley wardrobe',s);cabinet.parent=testIslandRoot;cabinet.position.set(closetBounds.x,0,closetBounds.z);
  const woodMat=new B.StandardMaterial('Wardrobe walnut',s);woodMat.diffuseColor=new B.Color3(.19,.075,.09);
  const panelMat=new B.StandardMaterial('Wardrobe painted wine',s);panelMat.diffuseColor=new B.Color3(.34,.075,.13);
  const goldMat=new B.StandardMaterial('Wardrobe brass',s);goldMat.diffuseColor=new B.Color3(.76,.49,.19);
  function piece(name,w,h,d,x,y,z,mat,parent=cabinet){const mesh=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},s);mesh.parent=parent;mesh.position.set(x,y,z);mesh.material=mat;return mesh;}
  piece('Wardrobe back',1.5,2.1,.1,0,1.08,-.39,woodMat);
  for(const sign of [-1,1])piece('Wardrobe side',.09,2.1,.74,sign*.72,1.08,0,woodMat);
  piece('Wardrobe plinth',1.62,.14,.84,0,.09,0,woodMat);piece('Wardrobe crown',1.62,.15,.84,0,2.11,0,woodMat);
  piece('Wardrobe interior',1.35,.09,.74,0,.22,0,woodMat);
  const doors=[];
  for(const sign of [-1,1]){const pivot=new B.TransformNode('Wardrobe hinge',s);pivot.parent=cabinet;pivot.position.set(sign*.70,0,.37);doors.push({pivot,sign});const x=-sign*.345;
    piece('Wardrobe door',.68,1.86,.095,x,1.10,0,woodMat,pivot);
    for(const y of [.66,1.53]){piece('Raised door panel',.53,.69,.04,x,y,.06,panelMat,pivot);piece('Gold door moulding',.45,.015,.015,x,y+.29,.09,goldMat,pivot);piece('Gold door moulding',.45,.015,.015,x,y-.29,.09,goldMat,pivot);}
    piece('Brass handle',.055,.15,.075,-sign*.61,1.10,.09,goldMat,pivot);
  }
  const signTex=new B.DynamicTexture('Wardrobe sign',{width:512,height:128},s,true);signTex.drawText('CLOSET',null,85,'bold 68px Georgia','#fce3a4','#34121d',true,true);
  const signMat=new B.StandardMaterial('Wardrobe sign material',s);signMat.diffuseTexture=signTex;signMat.emissiveColor=new B.Color3(.25,.19,.18);signMat.backFaceCulling=false;
  const sign=B.MeshBuilder.CreatePlane('Closet sign',{width:.92,height:.23,sideOrientation:B.Mesh.DOUBLESIDE},s);sign.parent=cabinet;sign.position.set(0,2.28,.41);sign.rotation.y=Math.PI;sign.material=signMat;
  const wardrobe=document.createElement('dialog');wardrobe.id='harley-closet';wardrobe.setAttribute('aria-label','Closet');
  wardrobe.style.cssText='width:min(365px,90vw);max-height:84dvh;overflow:auto;padding:16px;border:1px solid #b87d52;border-radius:16px;background:#221522;color:#fff;box-shadow:0 10px 36px #0009;margin:auto;';
  const title=document.createElement('h2');title.textContent='Closet';title.style.margin='0 0 10px';wardrobe.append(title);
  const tabs=document.createElement('div');tabs.style.cssText='display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:10px';wardrobe.append(tabs);
  const choices=document.createElement('div');choices.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;';wardrobe.append(choices);
  const note=document.createElement('div');note.style.cssText='font-size:13px;margin:8px 0;color:#e9c3ce;';wardrobe.append(note);
  const close=button('Close',()=>wardrobe.close(),wardrobe);close.style.cssText='width:100%;margin-top:4px;';
  document.body.append(wardrobe);
  let activeSlot='top';const slots=[['top','Shirts'],['bottom','Pants'],['shoes','Shoes'],['head','Accessories']];
  const legacyWardrobeThumbnailURL='assets/wardrobe-thumbs.png';
  function itemImage(item,slot){
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;canvas.style.cssText='display:block;width:100%;aspect-ratio:1;border-radius:6px;background:#241b26';
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',item.label);
    const g=canvas.getContext('2d');g.fillStyle=item.color||'#8f253e';g.strokeStyle=item.accent||'#4578a8';g.lineWidth=3;g.lineJoin='round';
    const shape=(pts)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();g.stroke();};
    if(slot==='top'){if(item.id==='base'){shape([[21,47],[39,38],[58,44],[64,60],[70,44],[89,38],[107,47],[97,73],[70,75],[64,66],[58,75],[31,73]]);}else{const long=!['short','vest'].includes(item.shape),a=long?103:68;shape([[43,21],[56,24],[64,32],[72,24],[85,21],[109,38],[117,a],[98,a],[90,58],[90,111],[38,111],[38,58],[30,a],[11,a],[19,38]]);g.beginPath();g.moveTo(64,32);g.lineTo(64,111);g.stroke();}}
    else if(slot==='bottom'){if(item.id==='base')shape([[22,43],[106,43],[99,65],[81,84],[64,91],[47,84],[29,65]]);else shape([[29,16],[99,16],[105,109],[75,109],[64,63],[53,109],[23,109]]);}
    else if(slot==='shoes'){const hi=['high','chelsea','trail','engineer','deck'].includes(item.shape)?30:67;for(const x of [7,65])shape([[x+10,hi],[x+37,hi],[x+38,79],[x+52,92],[x+51,108],[x+4,108],[x+3,94],[x+10,79]]);}
    else{if(item.id==='bands'){g.lineWidth=11;g.strokeStyle='#b32645';g.beginPath();g.ellipse(38,65,21,13,0,0,Math.PI*2);g.stroke();g.strokeStyle='#2e67bc';g.beginPath();g.ellipse(90,65,21,13,0,0,Math.PI*2);g.stroke();}else{g.fillStyle='#cbb0be';g.font='36px sans-serif';g.textAlign='center';g.fillText('—',64,75);}}
    return canvas;
  }
  function refreshWardrobe(){
    const char=visuals[0]?.character,state=char?.closetOutfit??{};tabs.replaceChildren();choices.replaceChildren();
    for(const [slot,label] of slots){const active=activeSlot===slot;const b=button(label,()=>{activeSlot=slot;refreshWardrobe();},tabs);b.dataset.slot=slot;b.setAttribute('aria-pressed',String(active));b.style.cssText='padding:8px 2px;border-radius:6px;border:1px solid #875362;background:'+(active?'#79384c':'#392638')+';color:white;font-size:12px;';}
    const slot=activeSlot,base=slot==='top'?{id:'base',label:'Harley bikini top'}:slot==='bottom'?{id:'base',label:'Harley bikini bottom'}:slot==='shoes'?{id:'none',label:'Original socks'}:{id:'bands',label:'Original arm bands'};
    const catalogSlot={top:'shirt',bottom:'pants',shoes:'shoes'}[slot];const items=typeof GOTHAM_WARDROBE!=='undefined'?GOTHAM_WARDROBE.flatMap(g=>g.items).filter(it=>it.slot===catalogSlot&&it.shape!=='platform').map(it=>({...it,label:it.name})):[];
    const available=[base,...(slot==='head'?[{id:'none',label:'Remove arm bands'}]:items)];
    for(const item of available){const active=state[slot]===item.id;
      const b=button('',async()=>{b.disabled=true;try{if(await char?.setClosetItem(slot,item.id))refreshWardrobe();else{b.disabled=false;note.textContent='That item is not ready to wear.';}}catch(e){b.disabled=false;note.textContent='Could not fit the item.';}},choices);
      b.dataset.item=item.id;b.dataset.itemSlot=slot;b.setAttribute('aria-pressed',String(active));b.disabled=!char?.closetOutfit;
      b.style.cssText='display:flex;flex-direction:column;align-items:stretch;gap:5px;text-align:center;padding:6px;border-radius:9px;color:white;border:1px solid '+(active?'#e6b667':'#784457')+';background:'+(active?'#79384c':'#392638')+';font-weight:'+(active?'700':'500')+';font-size:12px;min-width:0;';
      const text=document.createElement('span');text.textContent=item.label+(JSON.parse(localStorage.getItem('game2-city-loot')||'[]').includes(item.id)?' · Collected':'');b.append(itemImage(item,slot),text);
    }
    note.textContent='Choose each piece separately. Select the original bikini or socks to remove outer clothing.';
  }
  function openWardrobe(){joy.x=joy.y=0;knob.style.transform='';keys={};running=false;refreshWardrobe();for(const {pivot,sign} of doors)pivot.rotation.y=sign*1.05;wardrobe.showModal();}
  wardrobe.addEventListener('close',()=>{for(const {pivot} of doors)pivot.rotation.y=0;});
  function closetUse(){if(onIslandOne||!cabinet.isEnabled()||!visuals[0]?.character)return null;const p=player.position;return Math.hypot(p.x-closetBounds.x,p.z-(closetBounds.z+.30))<2.1?{label:'Open closet',run:openWardrobe}:null;}
  window.game2ClosetInteraction=closetUse;
  const physical=/^(?:Pick up|Place|Hang|Wear|Unlock game)/i;
  function targets(){
    const legacy=byId('island-action');
    const extra=byId('furniture-action');
    const worldAction=legacy&&!legacy.hidden&&islandActionHandler?{label:legacy.textContent,run:islandActionHandler}:null;
    let hand=onIslandOne?(physical.test(worldAction?.label??'')?worldAction:null):lootShowcase?.pickup;
    const sceneUse=onIslandOne?(!extra.hidden?{label:extra.textContent,run:()=>extra.click()}:null):lootShowcase?.interaction;
    const clothing=window.cityLootAction?.();if(clothing&&!islandOne?.furniture.carried&&!storageCards?.count)hand=clothing;
    let use=closetUse()??sceneUse??(worldAction&&!physical.test(worldAction.label)?worldAction:null);
    if(!onIslandOne){
      if(!use&&!byId('greet').disabled)use={label:'Talk',run:greet};
      if(!use&&fighters[0]?.gun)use={label:'Use water blaster',run:useProp};
      if(!hand&&!fighters[0]?.gun&&!byId('tv-prop-button')?.disabled)hand={label:'Pick up water blaster',run:useProp};
    }
    return {hand,use};
  }
  function perform(which){
    if(blocked())return;
    const {hand,use}=targets();
    const target=which==='controller'?(drivingIslandCar?{run:()=>islandActionHandler?.()}:(window.gameLockerMode?.()?use??((islandOne?.furniture.carried||storageCards?.count)?hand:null):use??hand)):which==='pickup'||which==='holdA'?hand:use;target?.run();return !!target;
  }
  window.gameHudAction=perform;
  window.gameHudPickupAvailable=()=>!blocked()&&!!targets().hand;
  let hold=null;
  function cancel(){
    if(hold)clearTimeout(hold.timer);
    hold=null;
  }
  window.cancelGamePickup=cancel;
  pickup.addEventListener('pointerdown',event=>{
    if(blocked()||hold||event.button!==0)return;
    event.preventDefault();
    pickup.setPointerCapture(event.pointerId);
    const carried=onIslandOne?!!islandOne?.furniture.carried||!!storageCards?.count:!!lootShowcase?.holding;
    hold={id:event.pointerId,carried,long:false,timer:0};
    const clothing=window.cityLootAction?.();
    if(clothing||carried||window.cityClothingReady?.())hold.timer=setTimeout(()=>{
      if(!hold||blocked())return;
      hold.long=true;
      if(clothing&&!carried){void clothing.hold();return;}
      if(!carried&&window.cityWearLast?.())return;
      if(onIslandOne&&storageCards?.count)perform('pickup');
      else if(onIslandOne){placeLockerFurniture(islandOne,false,!heavyFurnitureHeld());}
      else if(lootShowcase?.heavy)perform('pickup');
      else lootShowcase?.throwHeld();
    },470);
  });
  pickup.addEventListener('pointerup',event=>{
    if(hold?.id!==event.pointerId)return;
    const {long}=hold;
    cancel();
    if(!long)perform('pickup');
  });
  pickup.addEventListener('pointercancel',cancel);
  pickup.addEventListener('lostpointercapture',cancel);
  pickup.onclick=event=>{if(event.detail===0)perform('pickup');};
  run.addEventListener('lostpointercapture',()=>{running=false;});
  addEventListener('blur',()=>{cancel();running=false;});
  let timer=0;
  let lastHudUpdate=0;
  function refresh(now=performance.now()){
    timer=requestAnimationFrame(refresh);
    if(now-lastHudUpdate<90)return;lastHudUpdate=now;
    stack.hidden=blocked()||window.gameControlMode?.()==='controller';
    if(stack.hidden)return;
    scan.hidden=!window.gameLockerScanAvailable?.();
    const {hand,use}=targets();
    const cardCount=onIslandOne?storageCards?.count:lootShowcase?.cardCount;
    const carrying=onIslandOne?!!islandOne?.furniture.carried||!!cardCount:!!lootShowcase?.holding;
    interact.disabled=!use;
    pickup.disabled=!hand&&!hold&&!window.cityClothingReady?.();
    interact.title=use?.label??'Interact';
    interact.setAttribute('aria-label',use?.label?'Interact · '+use.label:'Interact');
    pickup.title=hand?.label??'Pick up';
    pickup.textContent=cardCount?'Put down '+cardCount+'/20':carrying?'Put down':hand?.label==='Take clothing'?'Take clothes':'Pick up';
    interact.textContent=/^(Bid|Load truck|Truck cargo|Drive truck)$/.test(use?.label??'')?use.label:use?.label==='Stack cards'?'Stack cards':use?.label==='Open closet'?'Closet':'Interact';
    crouch.textContent=running||keys.shift||slideRemaining>0?'Slide':'Crouch';
    crouch.setAttribute('aria-pressed',String(crouching));
    run.setAttribute('aria-pressed',String(running));
    drag.disabled=onIslandOne?!window.cityCanDrag?.():(!dragging&&byId('drag').disabled);attack.hidden=false;attack.disabled=!window.cityCanAttack?.();
    drag.setAttribute('aria-pressed',String(dragging));
  }
  refresh();
  addEventListener('pagehide',()=>cancelAnimationFrame(timer),{once:true});
})();
