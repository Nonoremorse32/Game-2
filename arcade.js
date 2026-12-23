/* Original games and cartridge inventory shared across the gallery and the Gates. */
const ARCADE_TITLES=new Map(ARCADE_DECOR.slice(0,2).flatMap(pack=>pack.items.map(item=>[item.id,item])));
const DEVICE_MEDIA_KEY='game2-cartridge-case-v1';
let cartridgeCase;
try{cartridgeCase=JSON.parse(localStorage.getItem(DEVICE_MEDIA_KEY));}catch{}
if(!Array.isArray(cartridgeCase?.owned)||!cartridgeCase.slots||typeof cartridgeCase.slots!=='object'){
  cartridgeCase={owned:[],slots:{}};
}
function saveCartridges(){
  try{localStorage.setItem(DEVICE_MEDIA_KEY,JSON.stringify(cartridgeCase));}catch{}
}
function pocketCartridge(item){
  if(!cartridgeCase.owned.includes(item.id)){
    cartridgeCase.owned.push(item.id);
    saveCartridges();
  }
}
const ownsCartridge=id=>cartridgeCase.owned.includes(id);
const insertedCartridge=device=>ARCADE_TITLES.get(cartridgeCase.slots[device.slotKey??device.id]);

const GAME_W=320,GAME_H=184;
const limits=(x,low,high)=>Math.min(high,Math.max(low,x));
function arcadeSession(game){
  const variant=game.variation,rule=game.rule;
  const target={cross:1,joust:5,jump:3,break:1,catch:10+2*variant,lane:5+variant}[rule];
  const p={x:160,y:150,vy:0,state:'playing',score:0,lives:3,age:0,grace:0,
    delay:.4,inputs:new Set(),world:[],pulse:0};
  if(rule==='break'){
    p.y=166;
    p.ball={x:155,y:134,vx:85,vy:-117};
    for(let row=0;row<4;row++)for(let col=0;col<8;col++){
      if(!variant&&row===0&&col%3===1)continue;
      p.world.push({x:18+col*36,y:27+row*16,w:29,h:11,hp:variant&&row%2===0?2:1});
    }
  }
  if(rule==='cross'){
    p.y=158;
    for(let lane=0;lane<5;lane++)for(let i=0;i<3;i++){
      p.world.push({x:(lane*31+i*109)%330,y:37+lane*21,w:variant?30:31+(lane%2)*13,h:13,
        vx:(lane%2?-1:1)*(34+lane*9+variant*11)});
    }
  }
  if(rule==='jump')p.x=74;
  if(rule==='lane')p.lane=1;
  const hit=(a,b,x=a.x,y=a.y,w=10,h=12)=>Math.abs(x-b.x)<(w+(b.w??14))*.5&&Math.abs(y-b.y)<(h+(b.h??14))*.5;
  function lose(reset){
    if(p.grace>0)return;
    p.grace=.75;
    if(--p.lives===0)p.state='lost';
    else reset?.();
  }
  function point(){
    p.score+=1;
    if(p.score>=target)p.state='won';
  }
  function input(dir){
    if(p.state!=='playing')return;
    p.pulse=.12;
    if(rule==='cross'){
      const [x,y]={Left:[-21,0],Right:[21,0],Up:[0,-21],Down:[0,21],A:[0,-21]}[dir]??[0,0];
      p.x=limits(p.x+x,13,307);p.y=limits(p.y+y,23,158);
    }
    if(rule==='jump'&&(dir==='A'||dir==='Up')&&p.y>=149.9)p.vy=-158;
    if(rule==='joust'&&(dir==='A'||dir==='Up'))p.vy=-87;
    if(rule==='lane'&&dir==='Left')p.lane=Math.max(0,p.lane-1);
    if(rule==='lane'&&dir==='Right')p.lane=Math.min(2,p.lane+1);
  }
  function tick(dt){
    if(p.state!=='playing')return;
    p.age+=dt;
    p.grace=Math.max(0,p.grace-dt);p.pulse=Math.max(0,p.pulse-dt);
    const lateral=Number(p.inputs.has('Right'))-Number(p.inputs.has('Left'));
    if(['joust','break','catch'].includes(rule))p.x=limits(p.x+lateral*dt*129,13,307);
    if(rule==='cross'){
      for(const b of p.world){
        b.x+=b.vx*dt;
        if(b.x>360)b.x=-41;
        if(b.x<-42)b.x=359;
        if(hit(p,b))lose(()=>{p.x=160;p.y=158;});
      }
      if(p.y<29&&Math.abs(p.x-160)<36)p.state='won';
      return;
    }
    if(rule==='break'){
      const b=p.ball;
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<7||b.x>313){b.x=limits(b.x,7,313);b.vx*=-1;}
      if(b.y<18){b.y=18;b.vy=Math.abs(b.vy);}
      if(b.vy>0&&b.y>158&&b.y<170&&Math.abs(b.x-p.x)<31){
        b.vy=-Math.abs(b.vy);
        b.vx+=(b.x-p.x)*1.43;
        b.vx=limits(b.vx,-166,166);
      }
      for(const row of p.world)if(row.hp){
        if(Math.abs(b.x-row.x)<row.w*.5+3&&Math.abs(b.y-row.y)<row.h*.5+3){
          row.hp--;b.vy*=-1;break;
        }
      }
      if(b.y>190)lose(()=>{b.x=p.x;b.y=139;b.vy=-117;b.vx=85;});
      if(p.world.every(x=>!x.hp))p.state='won';
      return;
    }
    p.delay-=dt;
    if(p.delay<=0){
      const i=p.spawn??0;
      p.spawn=i+1;
      p.delay={joust:1.28,jump:1.03,catch:.77,lane:.75}[rule]-(variant?.09:0);
      if(rule==='joust')p.world.push({x:i%2?333:-12,y:40+i%4*25,vx:(i%2?-1:1)*(52+variant*14),seed:i,w:18,h:13});
      if(rule==='jump')p.world.push({x:340,y:i%3===1?120:151,gift:i%3===1,w:i%3===1?14:23+i%2*6,h:14});
      if(rule==='catch')p.world.push({x:27+(i*71+i*i*8)%265,y:6,gift:i%4!==2,w:16,h:17});
      if(rule==='lane')p.world.push({x:80+i%3*80,y:7,gift:i%4===1||i%7===6,w:24,h:18});
    }
    if(rule==='lane'){
      p.x=80+p.lane*80;
      for(const o of p.world)o.y+=dt*(87+variant*15);
    }
    if(rule==='catch')for(const o of p.world)o.y+=dt*(62+variant*20);
    if(rule==='joust'){
      p.vy+=dt*96;p.y=limits(p.y+p.vy*dt,23,156);
      if(p.y===156)p.vy=0;
      for(const o of p.world){o.x+=dt*o.vx;o.y+=Math.sin(p.age*(3+variant)+o.seed)*dt*(17+variant*10);}
    }
    if(rule==='jump'){
      p.vy+=dt*305;p.y=Math.min(150,p.y+p.vy*dt);
      if(p.y===150)p.vy=0;
      for(const o of p.world)o.x-=dt*(79+variant*15);
    }
    for(const o of p.world){
      if(o.remove||!hit(p,o,p.x,p.y,16,16))continue;
      if(rule==='joust'){
        if(p.y+2<o.y){o.remove=true;p.vy=-53;point();}
        else lose(()=>{p.x=160;p.y=99;});
      }else{
        o.remove=true;
        if(o.gift)point();
        else lose();
      }
    }
    p.world=p.world.filter(o=>!o.remove&&o.y<202&&o.x>-45&&o.x<365);
  }
  function paint(ctx){
    const a=game.accent,b=game.color;
    ctx.fillStyle='#121b2a';ctx.fillRect(0,0,GAME_W,GAME_H);
    ctx.fillStyle=b;
    for(let i=0;i<19;i++){
      const offset=(i*17+Math.round(p.age*(rule==='jump'?26:2)))%320;
      ctx.fillRect(320-offset,36+i%4*12,13,4+i%5*2);
    }
    ctx.fillStyle='#0008';ctx.fillRect(0,0,320,21);
    ctx.font='bold 11px monospace';ctx.fillStyle=a;
    ctx.fillText(game.name.toUpperCase(),7,14);ctx.fillText(p.lives+' ♥  '+p.score,259,14);
    if(rule==='cross'){
      for(let i=0;i<5;i++){
        ctx.fillStyle=i%2?'#363b4a':'#282f40';ctx.fillRect(0,30+i*21,320,18);
        ctx.fillStyle='#a99067';for(let j=0;j<12;j++)ctx.fillRect(j*27,49+i*21,13,1);
      }
      ctx.fillStyle=a;ctx.fillRect(124,24,72,4);
    }
    if(rule==='lane'){
      ctx.fillStyle='#344455';ctx.fillRect(37,22,245,154);
      ctx.fillStyle=a;
      for(const x of [119,200])for(let y=26+Math.floor(p.age*66)%22;y<176;y+=22)ctx.fillRect(x,y,2,12);
    }
    if(rule==='jump'){
      ctx.fillStyle='#374756';ctx.fillRect(0,161,320,23);
      ctx.fillStyle=a;ctx.fillRect(0,160,320,2);
    }
    if(rule==='break'){
      for(const q of p.world)if(q.hp){ctx.fillStyle=q.hp>1?'#76a5c0':a;ctx.fillRect(q.x-q.w/2,q.y-q.h/2,q.w,q.h);}
      ctx.fillStyle='#fff0c7';ctx.fillRect(p.ball.x-3,p.ball.y-3,6,6);
    }else for(const o of p.world){
      if(rule==='jump'&&!o.gift){ctx.fillStyle='#111927';ctx.fillRect(o.x-o.w/2,160,o.w,24);continue;}
      ctx.fillStyle=o.gift?a:(rule==='joust'?'#da797b':b);
      ctx.fillRect(o.x-o.w/2,o.y-o.h/2,o.w,o.h);
      ctx.fillStyle=o.gift?'#fff1bd':'#f0b690';
      ctx.fillRect(o.x-o.w*.25,o.y-o.h*.30,o.w*.45,3);
    }
    if(p.grace<=0||Math.floor(p.grace*14)%2){
      ctx.fillStyle='#ebeed2';
      if(rule==='break')ctx.fillRect(p.x-27,p.y-4,54,8);
      else if(rule==='catch'){ctx.fillRect(p.x-16,p.y-3,32,11);ctx.fillRect(p.x-12,p.y-9,3,9);}
      else{
        ctx.fillRect(p.x-7,p.y-8,14,12);
        ctx.fillStyle=a;ctx.fillRect(p.x-9,p.y+3,18,4);
        if(rule==='joust'){ctx.fillRect(p.x-17,p.y-3,35,3);ctx.fillRect(p.x-12,p.y+(p.pulse>0?-8:3),7,3);}
      }
    }
    if(p.state!=='playing'){
      ctx.fillStyle='#111b2be8';ctx.fillRect(37,65,246,54);
      ctx.fillStyle=a;ctx.font='bold 22px monospace';
      ctx.textAlign='center';ctx.fillText(p.state==='won'?'STAGE CLEAR':'TRY AGAIN',160,100);ctx.textAlign='start';
    }
  }
  return {input,tick,paint,state:p};
}

function createCartridgePlayer(){
  let panel=null,sequence=0;
  function open(item,onChange,onFrame){
    if(panel?.dialog.open)panel.dialog.close();
    const dialog=document.createElement('dialog');
    dialog.id='media-drive';
    dialog.setAttribute('aria-label',item.name+' cartridge slot');
    dialog.style.cssText='color:#f3e5ca;background:#253541;border:1px solid #b5976d;border-radius:11px;width:min(86vw,29rem);padding:15px;font:15px system-ui;max-height:88dvh;overflow:auto';
    const heading=document.createElement('strong');heading.textContent=item.name;
    const status=document.createElement('p');
    status.setAttribute('role','status');
    const screen=document.createElement('canvas');screen.width=GAME_W;screen.height=GAME_H;
    screen.style.cssText='width:100%;max-height:36dvh;object-fit:contain;image-rendering:pixelated;background:#141d2a;border-radius:4px';
    const description=document.createElement('p');
    const slots=document.createElement('div'), buttons=document.createElement('div');
    const controls=document.createElement('div');
    controls.style.cssText='display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin:10px 0;touch-action:none';
    const controlNames={Left:'←',Up:'↑',Down:'↓',Right:'→',A:'A'};
    const keyMap={ArrowLeft:'Left',ArrowUp:'Up',ArrowDown:'Down',ArrowRight:'Right',Space:'A',Enter:'A'};
    const close=button('Close',()=>dialog.close());
    let game=null,session=null,chosen=null,last=0,frame=0,gamepad={};
    const slotKey=item.slotKey??item.id;
    const token=++sequence;
    function button(name,action,parent=null){
      const b=document.createElement('button');
      b.type='button';b.textContent=name;b.onclick=action;
      b.style.cssText='margin:3px;padding:7px 11px;background:#3b5063;border:1px solid #a28c72;border-radius:6px;color:white;min-height:39px;touch-action:manipulation';
      if(parent)parent.append(b);
      return b;
    }
    function draw(){
      slots.replaceChildren();buttons.replaceChildren();
      game=insertedCartridge(item);
      status.textContent=game?'Inserted · '+game.name:'No cartridge inserted';
      description.textContent=game?.help??'Pick up a cartridge in the game racks and pocket it to bring it here.';
      screen.hidden=!session;
      controls.hidden=!session;
      controls.style.display=session?'flex':'none';
      if(game){
        button(session?'Restart':'Play',()=>{session=arcadeSession(game);draw();},buttons);
        button('Eject cartridge',()=>{
          delete cartridgeCase.slots[slotKey];saveCartridges();session=null;
          onChange();draw();
        },buttons);
      }else{
        const taken=new Set(Object.values(cartridgeCase.slots));
        const compatible=[...ARCADE_TITLES.values()].filter(g=>g.platform===item.form&&ownsCartridge(g.id)&&!taken.has(g.id));
        for(const g of compatible){
          button('Insert '+g.name,()=>{
            if(Object.values(cartridgeCase.slots).includes(g.id)||!ownsCartridge(g.id)||g.platform!==item.form)return;
            cartridgeCase.slots[slotKey]=g.id;saveCartridges();onChange();draw();
          },slots);
        }
      }
      buttons.append(close);
    }
    function press(action,active){
      if(!session)return;
      if(active){
        if(!session.state.inputs.has(action))session.input(action);
        session.state.inputs.add(action);
      }else session.state.inputs.delete(action);
    }
    for(const [action,text] of Object.entries(controlNames)){
      const b=button(text,null,controls);b.setAttribute('aria-label',action);
      b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);press(action,true);};
      b.onpointerup=b.onpointercancel=()=>press(action,false);
      b.onlostpointercapture=()=>press(action,false);
      b.onclick=e=>{if(e.detail===0){press(action,true);press(action,false);}};
    }
    dialog.addEventListener('keydown',e=>{
      if(keyMap[e.code]&&session){e.preventDefault();press(keyMap[e.code],true);}
      e.stopPropagation();
    });
    dialog.addEventListener('keyup',e=>{
      if(keyMap[e.code])press(keyMap[e.code],false);
      e.stopPropagation();
    });
    const ctx=screen.getContext('2d');
    function loop(now){
      if(!dialog.open||sequence!==token)return;
      const pad=[...(navigator.getGamepads?.()??[])].find(Boolean);
      for(const [action,on] of Object.entries({
        A:!!pad?.buttons[0]?.pressed,Left:!!pad?.buttons[14]?.pressed||pad?.axes[0]<-.55,
        Right:!!pad?.buttons[15]?.pressed||pad?.axes[0]>.55,Up:!!pad?.buttons[12]?.pressed||pad?.axes[1]<-.55,
        Down:!!pad?.buttons[13]?.pressed||pad?.axes[1]>.55,Close:!!pad?.buttons[1]?.pressed,
      })){
        if(on===!!gamepad[action])continue;
        gamepad[action]=on;
        if(action==='Close'&&on){dialog.close();return;}
        if(action!=='Close')press(action,on);
      }
      if(session){
        session.tick(Math.min(.033,(now-(last||now))/1000));session.paint(ctx);
        if(chosen!==session.state.state){chosen=session.state.state;if(chosen!=='playing')status.textContent=chosen==='won'?'Stage clear · '+game.name:'Try again · '+game.name;}
        if(frame++%4===0)onFrame?.(screen);
      }
      last=now;
      requestAnimationFrame(loop);
    }
    dialog.addEventListener('close',()=>{dialog.remove();onChange();});
    dialog.append(heading,status,description,screen,slots,controls,buttons);
    document.body.append(dialog);
    panel={dialog,item};
    draw();dialog.showModal();requestAnimationFrame(loop);
  }
  return {open,close(item){if(panel?.item===item&&panel.dialog.open)panel.dialog.close();}};
}
