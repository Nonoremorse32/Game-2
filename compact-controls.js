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
    button.textContent='Test lockers';
    button.onclick=()=>{setPaused(false);openLockerDirectory();};
    inventory.append(button);
  }
  const album=document.createElement('button');
  album.type='button';album.textContent='Cutie Cards';
  album.onclick=()=>CUTIE_CARDS.album();
  byId('resume-game').before(album,inventory);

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
  const run=byId('run');
  run.textContent='Run';
  stack.append(run);
  const crouch=button('Crouch',()=>{slideRequested=true;});
  const drag=button('Drag',()=>{if(!onIslandOne)toggleDrag();});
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
  const physical=/^(?:Pick up|Place|Hang|Wear|Unlock game)/i;
  function targets(){
    const legacy=byId('island-action');
    const extra=byId('furniture-action');
    const worldAction=legacy&&!legacy.hidden&&islandActionHandler?{label:legacy.textContent,run:islandActionHandler}:null;
    let hand=onIslandOne?(physical.test(worldAction?.label??'')?worldAction:null):lootShowcase?.pickup;
    const sceneUse=onIslandOne?(!extra.hidden?{label:extra.textContent,run:()=>extra.click()}:null):lootShowcase?.interaction;
    let use=sceneUse??(worldAction&&!physical.test(worldAction.label)?worldAction:null);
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
    (which==='pickup'?hand:use)?.run();
  }
  window.gameHudAction=perform;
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
    if(carried)hold.timer=setTimeout(()=>{
      if(!hold||blocked())return;
      hold.long=true;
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
  function refresh(){
    timer=requestAnimationFrame(refresh);
    stack.hidden=blocked();
    const {hand,use}=targets();
    const cardCount=onIslandOne?storageCards?.count:lootShowcase?.cardCount;
    const carrying=onIslandOne?!!islandOne?.furniture.carried||!!cardCount:!!lootShowcase?.holding;
    interact.disabled=!use;
    pickup.disabled=!hand&&!hold;
    interact.title=use?.label??'Interact';
    interact.setAttribute('aria-label',use?.label?'Interact · '+use.label:'Interact');
    pickup.title=hand?.label??'Pick up';
    pickup.textContent=cardCount?'Put down '+cardCount+'/20':carrying?'Put down':'Pick up';
    interact.textContent=use?.label==='Stack cards'?'Stack cards':'Interact';
    crouch.textContent=running||keys.shift||slideRemaining>0?'Slide':'Crouch';
    crouch.setAttribute('aria-pressed',String(crouching));
    run.setAttribute('aria-pressed',String(running));
    drag.disabled=onIslandOne||(!dragging&&byId('drag').disabled);
    drag.setAttribute('aria-pressed',String(dragging));
  }
  refresh();
  addEventListener('pagehide',()=>cancelAnimationFrame(timer),{once:true});
})();
