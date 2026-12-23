/* Battery-powered props own their screen, moving parts and short-lived effects. */
function createElectronics(B,scene){
  const ticking=new Set();
  const frontChannels=['GOTHAM NEWS','MONARCH MATINEE','PIER WEATHER','WAYNE SECURITY'];
  const palettes=[['#8de4df','#172a40'],['#e4ae82','#4b2540'],['#b4e1a4','#263c4b'],['#ecc778','#26314a']];
  const powered=new Set(['lamp','tv','phone','console']);
  const motors=new Set(['blend','mix','fan','record','discman','projector','cassette']);
  const steamStyles=new Set(['rice','kettle','coffee','toast']);
  let audio=null;
  const mediaPlayer=createArcadePlayer();
  const match=(key,node)=>new RegExp('(?:^|[. ])device-'+key+'(?:\\.\\d+)?$').test(node.name);
  const copy=node=>node.rotationQuaternion?.clone()??B.Quaternion.FromEulerVector(node.rotation);
  const at=(ctx,text,x,y,size=17)=>{ctx.font='bold '+size+'px monospace';ctx.fillText(text,x,y);};
  function getSound(item){
    const byForm={tv:[158,233],handheld:[370,587],controller:[240,520],phone:[440,660],clock:[830,780,830,780],
      console:[185,277,392],kitchen:[160,290]};
    return item.style==='camera'?[174,95]:item.style==='walkie'||item.style==='scanner'?[734,438,806]:
      motors.has(item.style)?[74,100,130]:byForm[item.form]??[240,360];
  }
  function beep(item){
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return;
    try{
      audio??=new Ctx();
      if(audio.state==='suspended')void audio.resume().catch(()=>{});
      const t=audio.currentTime;
      getSound(item).forEach((frequency,index)=>{
        const oscillator=audio.createOscillator(), gain=audio.createGain();
        const start=t+index*.105;
        oscillator.type=item.form==='clock'?'square':'triangle';
        oscillator.frequency.setValueAtTime(frequency,start);
        gain.gain.setValueAtTime(.001,start);
        gain.gain.exponentialRampToValueAtTime(.045,start+.020);
        gain.gain.exponentialRampToValueAtTime(.001,start+.105);
        oscillator.connect(gain);gain.connect(audio.destination);
        oscillator.start(start);oscillator.stop(start+.11);
        oscillator.onended=()=>gain.disconnect();
      });
    }catch{}
  }
  function prepare(item){
    const root=item.anchor;
    const parts=root.getChildTransformNodes();
    const meshes=root.getChildMeshes();
    const screen=meshes.find(mesh=>match('screen',mesh));
    const indicator=parts.find(n=>match('led',n));
    const moves=parts.filter(n=>match('motion',n)||match('secondary',n))
      .map(node=>({node,origin:node.position.clone(),turn:copy(node)}));
    const data={item,root,indicator,moves,screen,source:screen?.material,t:-1,mode:-1,frame:-1,light:null,bits:[]};
    for(const {node} of moves)if(['toast','camera','vcr'].includes(item.style))node.setEnabled(false);
    indicator?.setEnabled(false);
    data.gameDevice=['console','handheld'].includes(item.form);
    data.fault=item.condition==='Damaged'?(item.form==='tv'?'Bad picture':
      ['handheld','phone'].includes(item.form)?'Dead battery':'No power'):null;
    data.worn=item.condition==='Used';
    if(screen&&(data.worn||data.fault)){
      display(data);
      pixels(data);
    }
    item.electronics=data;

  }
  function display(data){
    if(data.texture)return;
    const {screen}=data;
    if(!screen)return;
    data.texture=new B.DynamicTexture('Playable display '+data.item.id,{width:256,height:128},scene,false);
    const material=new B.StandardMaterial('Backlit '+data.item.id,scene);
    material.diffuseColor.set(0,0,0);
    material.emissiveColor.set(0,0,0);
    material.specularColor.set(0,0,0);
    material.emissiveTexture=data.texture;
    material.useAlphaFromDiffuseTexture=false;
    material.disableLighting=true;
    material.backFaceCulling=false;
    screen.material=data.material=material;
  }
  function pixels(data){
    const {item,t,mode}=data;
    display(data);
    const ctx=data.texture?.getContext();
    if(!ctx)return;
    const [bright,night]=palettes[Math.max(0,mode)%palettes.length];
    if(!data.on){
      ctx.fillStyle='#18202a';ctx.fillRect(0,0,256,128);
      if(data.fault){
        ctx.lineWidth=1.65;ctx.strokeStyle='#9caebc';
        ctx.beginPath();ctx.moveTo(221,0);ctx.lineTo(204,24);ctx.lineTo(214,42);ctx.lineTo(179,74);
        ctx.moveTo(204,24);ctx.lineTo(173,11);ctx.moveTo(214,42);ctx.lineTo(241,50);ctx.stroke();
      }else if(data.worn){
        ctx.strokeStyle='#b0bec350';ctx.beginPath();ctx.moveTo(17,101);ctx.lineTo(46,91);ctx.moveTo(220,23);ctx.lineTo(235,17);ctx.stroke();
      }
      data.texture.update(false);
      return;
    }
    ctx.fillStyle=night;ctx.fillRect(0,0,256,128);ctx.fillStyle=bright;
    if(item.form==='handheld'){
      at(ctx,playableGames(item).length+' GAMES UNLOCKED',12,68,16);
    }else if(item.form==='tv'){
      at(ctx,mode<0?'':frontChannels[mode%4],13,22,15);
      for(let i=0;i<12;i++){
        const x=10+i*20, h=17+((i*29+mode*45)%58);
        ctx.fillStyle=i%3===0?bright:'#344a60';
        ctx.fillRect(x,97-h,13,h);
        if(i%3===1){ctx.fillStyle='#bdab85';ctx.fillRect(x+5,95-h,2,4);}
      }
      ctx.fillStyle=bright;ctx.fillRect(0,101,256,22);
      ctx.fillStyle=night;const scroll=Math.floor(Math.max(0,t)*45)%250;
      at(ctx,mode%4===2?'FOG ON MANOR BRIDGE':mode%4===3?'GATE CAMERAS ONLINE':'LIVE FROM DOWNTOWN',256-scroll,117,13);
    }else if(item.form==='phone'){
      at(ctx,item.style==='flip'?'GOTHAM TRANSIT':'WAYNE MOBILE',13,22,15);
      at(ctx,mode%2?'MISSED CALL':'10:44  [::::]',13,53,21);
      at(ctx,mode%2?'Clocktower dispatch':'Transit service normal',13,91,14);
    }else if(item.form==='clock'){
      at(ctx,'10:44',32,84,62);
      at(ctx,'ALARM',180,24,14);
    }else{
      const labels={scanner:['GCPD SCAN','GATES  08','MONARCH  12'],walkie:['RADIO CHECK','DISPATCH OK','CHANNEL 4'],pager:['NEW PAGE','CLOCKTOWER','MEET AT 11:45'],
        meter:['DC VOLTS','09.24 V','TEST OK'],scale:['TARE','0.00 g','READY'],laptop:['WAYNE CASE FILE','THE GATES','LOCKER LOG LOADED'],
        radio:['GOTHAM FM','93.7','MIDNIGHT SET'],cassette:['BURNSIDE TAPE','SIDE A','PLAYING']};
      const lines=labels[item.style]??['GOTHAM ELECTRIC','READY',''];
      at(ctx,lines[0],13,30,17);at(ctx,lines[1],13,69,26);at(ctx,lines[2],13,101,14);
    }
    if(data.fault==='Bad picture'){
      const frame=Math.floor(Math.max(0,t)*16);
      ctx.fillStyle='#070b1d99';
      for(let y=0;y<128;y+=6)ctx.fillRect(0,(y+frame)%128,256,2);
      for(let i=0;i<265;i++){
        const x=(i*53+frame*29)%256,y=(i*47+frame*11)%128;
        ctx.fillStyle=i%3===0?'#f1f9ff9a':'#83baa47d';ctx.fillRect(x,y,3+i%6,2);
      }
      ctx.fillStyle='#192535';ctx.fillRect(8,97,112,21);ctx.fillStyle='#f0cfac';at(ctx,'SIGNAL FAULT',13,112,13);
    }
    data.texture?.update(false);
  }
  function brightness(data,shown){
    data.indicator?.setEnabled(shown);
    if(data.item.form!=='lamp'&&data.item.style!=='torch')return;
    if(shown&&!data.light){
      const point=new B.PointLight(data.item.name+' bulb',new B.Vector3(0,data.item.size[1]*.81,0),scene);
      point.parent=data.root;
      point.diffuse=B.Color3.FromHexString('#ffce8b');
      point.intensity=.66;point.range=2.1;
      data.light=point;
    }
    data.light?.setEnabled(shown);
  }
  function fog(data,visible){
    const {item,root}=data;
    if(visible&&!data.bits.length){
      data.vapor=new B.StandardMaterial('Appliance steam',scene);
      data.vapor.diffuseColor.set(.82,.91,.92);
      data.vapor.emissiveColor.set(.16,.24,.27);
      data.vapor.alpha=.23;data.vapor.disableLighting=true;
      for(let i=0;i<4;i++){
        const p=B.MeshBuilder.CreateSphere('Visible rising steam',{diameter:.041,segments:6},scene);
        p.parent=root;p.material=data.vapor;p.isPickable=false;
        data.bits.push(p);
      }
    }
    for(const p of data.bits)p.setEnabled(visible);
  }
  function label(item){
    const data=item.electronics;
    if(!data)return item.use;
    if(data.result)return data.result;
    if(data.fault)return 'Test '+item.name;
    if(data.gameDevice)return 'Open game library';
    if((item.form==='lamp'||item.style==='torch'||motors.has(item.style))&&data.on)return 'Switch off '+item.name;
    if(item.style==='waffle'&&data.on)return 'Close waffle iron';
    if(item.style==='vcr'&&data.on)return 'Load VHS tape';
    return item.use;
  }
  function interact(item){
    const data=item.electronics;
    if(!data)return;
    data.result=null;
    if(data.fault&&data.fault!=='Bad picture'){
      data.result=data.fault;
      const existing=document.getElementById('electronics-test-result');
      existing?.remove();
      const report=document.createElement('output');
      report.id='electronics-test-result';report.className='gates-find-notice';report.setAttribute('aria-live','polite');
      report.textContent=item.name+' · '+data.result;
      document.body.append(report);setTimeout(()=>report.remove(),1600);
      pixels(data);
      return;
    }
    const {style,form}=item;
    if(data.gameDevice){
      mediaPlayer.open(item,playing=>{
        if(data.root.isDisposed())return;
        data.on=playing;data.t=playing?0:-1;brightness(data,playing);
        if(data.screen&&!playing)pixels(data);
      },canvas=>{
        if(!data.screen||data.root.isDisposed())return;
        display(data);
        const ctx=data.texture.getContext();
        ctx.drawImage(canvas,0,0,256,128);
        data.texture.update(false);
      });
      return;
    }
    beep(item);
    data.mode+=1;
    const cycle=form==='tv'||form==='phone';
    data.on=cycle||!data.on;
    data.t=0;data.frame=-1;
    brightness(data,data.on);
    if(data.screen)pixels(data);
    ticking.add(data);
  }
  function animate(data,dt){
    const {item}=data;
    const {style,form}=item;
    data.t+=dt;
    const t=data.t;
    const motor=motors.has(style);
    const vapor=steamStyles.has(style)&&t<(style==='toast'?2.6:3.8)&&t>.30;
    if(steamStyles.has(style)){
      fog(data,vapor);
      for(const [j,p] of data.bits.entries()){
        const a=(t*.85+j*.26)%1;
        p.position.set(((j%2)-.5)*item.size[0]*.25+Math.sin(a*6+j)*.031,item.size[1]+.16*a,.015);
        p.scaling.setAll(.35+a*.64);
      }
    }
    for(const move of data.moves){
      const n=move.node;
      n.position.copyFrom(move.origin);
      n.rotationQuaternion=move.turn.clone();
      if(style==='waffle')n.rotationQuaternion=move.turn.multiply(B.Quaternion.RotationAxis(B.Axis.X,-1.09*Math.min(t*4,1)*(data.on?1:Math.max(0,1-t*5))));
      if(style==='blend'||style==='mix'||style==='record'||style==='discman'){
        n.rotationQuaternion=move.turn.multiply(B.Quaternion.RotationAxis(B.Axis.Y,data.on?t*(style==='blend'?29:7):0));
      }
      if(['fan','projector','bells'].includes(style)){
        const a=style==='bells'?Math.sin(t*88)*Math.max(0,.23-t*.065):data.on?t*(style==='fan'?12:4):0;
        n.rotationQuaternion=move.turn.multiply(B.Quaternion.RotationAxis(B.Axis.Z,a));
      }
      if(style==='arcade')n.rotationQuaternion=move.turn.multiply(B.Quaternion.FromEulerAngles(Math.sin(t*13)*.40,0,Math.cos(t*13)*.20));
      if(style==='camera'||style==='vcr'){
        const out=(style==='camera'||data.on)?Math.min(1,t*3):Math.max(0,1-t*3);
        n.setEnabled(out>.02);n.position.z+=out*(style==='camera'?.055:.091);
      }
      if(style==='toast'){
        n.setEnabled(t>.54);n.position.y-=Math.max(0,.045-(t-.54)*.16);
      }
    }
    if(data.screen&&Math.floor(t*16)!==data.frame){data.frame=Math.floor(t*16);pixels(data);}
    if((!data.on||!(powered.has(form)||motor||style==='waffle'||style==='torch'))&&t>4){
      ticking.delete(data);
      fog(data,false);
      if(form==='clock'||form==='controller')brightness(data,false);
      if(!motor&&!powered.has(form)&&style!=='waffle'&&style!=='vcr')data.on=false;
    }
  }
  function dispose(item){
    const d=item.electronics;
    if(!d)return;
    mediaPlayer.close(item);
    ticking.delete(d);
    if(d.screen&&!d.screen.isDisposed())d.screen.material=d.source;
    d.light?.dispose();d.texture?.dispose();d.material?.dispose();
    for(const p of d.bits)p.dispose();
    d.vapor?.dispose();
    item.electronics=null;
  }
  return {prepare,label,interact,dispose,step(dt){for(const d of ticking)animate(d,Math.min(.04,dt));}};
}
