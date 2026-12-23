/* Original Gotham character artwork, painted directly onto the world props. */
const GOTHAM_PRINTS = [
  {name:'Batman',subtitle:'The Dark Knight',ink:'#141c2d',mid:'#344d6c',light:'#cfab63',accent:'#efcb74'},
  {name:'Joker',subtitle:'Last Laugh',ink:'#2e1b41',mid:'#75518a',light:'#b9cb65',accent:'#e8c6ab'},
  {name:'Harley Quinn',subtitle:'Mad Love',ink:'#26202f',mid:'#a82f44',light:'#dbb4a1',accent:'#ffe3b5'},
  {name:'Catwoman',subtitle:'Nine Lives',ink:'#191f38',mid:'#49496d',light:'#a5a3dc',accent:'#e1a865'},
  {name:'Poison Ivy',subtitle:'A Garden After Dark',ink:'#1d453d',mid:'#588255',light:'#b5b674',accent:'#e85242'},
  {name:'Mr. Freeze',subtitle:'Cold Front',ink:'#22395b',mid:'#4d829d',light:'#b9edf0',accent:'#67d9ed'},
  {name:'Batgirl',subtitle:'Clocktower Watch',ink:'#29243e',mid:'#624970',light:'#d09769',accent:'#f1cd75'},
  {name:'Penguin',subtitle:'Iceberg Lounge',ink:'#271d2c',mid:'#536454',light:'#c6b17f',accent:'#f2db9d'},
  {name:'Riddler',subtitle:'Riddle Me This',ink:'#143e39',mid:'#51825a',light:'#cece75',accent:'#b17fb1'},
  {name:'Robin',subtitle:'The Boy Wonder',ink:'#242d34',mid:'#b04138',light:'#ecc161',accent:'#7f9d6b'},
];
const GOTHAM_PRINT_IDS=['matinee','transit','botanic','carnival','factory','gala','knights','jazz','ferry','orchid',
  'rain','moon','flower','manor','water','relief','lanterns','reflect','still','snow'];

function paintGothamPrint(ctx,index,fine){
  const {name,subtitle,ink,mid,light,accent}=GOTHAM_PRINTS[index];
  const W=420,H=520;
  let seed=index+345+fine*117;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function path(color,d,stroke=null,width=2){
    const p=new Path2D(d);
    if(color){ctx.fillStyle=color;ctx.fill(p);}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(p);}
  }
  function disc(x,y,rx,ry,fill,edge=null,width=2){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke();}
  }
  function gradient(x0,y0,x1,y1,start,end){
    if(!fine)return start;
    const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,start);g.addColorStop(1,end);return g;
  }
  function bat(x,y,r,color){
    ctx.save();ctx.translate(x,y);ctx.scale(r/100,r/100);
    path(color,'M-100 -25 Q-72 -26 -56 -13 L-40 -36 Q-33 -27 -24 -13 L-13 -9 L-9 -38 L0 -27 L9 -38 L13 -9 L24 -13 Q33 -27 40 -36 L56 -13 Q72 -26 100 -25 Q81 -10 76 21 Q64 5 46 22 Q33 7 24 28 Q14 18 0 45 Q-14 18 -24 28 Q-33 7 -46 22 Q-64 5 -76 21 Q-81 -10 -100 -25Z');
    ctx.restore();
  }
  function city(zero,tint){
    ctx.fillStyle=tint;
    for(let i=0;i<15;i++){
      const x=i*31-10,h=28+random()*82;
      ctx.fillRect(x,zero-h,23,h+20);
      if(i%4===2)path(tint,`M${x} ${zero-h} l11 -26 12 26Z`);
      ctx.fillStyle=light+'80';
      for(let k=0;k<3;k++)if(random()<.68)ctx.fillRect(x+6,zero-h+9+k*12,4,5);
      ctx.fillStyle=tint;
    }
  }
  function grain(){
    for(let i=0;i<(fine?15000:5600);i++){
      const x=random()*W,y=random()*H;
      ctx.fillStyle=random()<.48?'#fff0cb':'#141427';
      ctx.globalAlpha=(fine?.10:.048)*random();
      if(fine){
        ctx.save();ctx.translate(x,y);ctx.rotate((random()-.5)*1.95);
        ctx.fillRect(-1,0,1+6*random(),.6+2.6*random());ctx.restore();
      }else ctx.fillRect(x,y,.8+random()*1.5,.8+random()*1.5);
    }
    ctx.globalAlpha=1;
  }
  ctx.fillStyle=gradient(0,H,400,0,ink,mid);ctx.fillRect(0,0,W,H);
  if(index===0||index===9){
    disc(index===0?273:125,index===0?171:170,123,123,light);
    city(index===0?425:365,index===0?'#2a3553':'#4d3037');
    for(let i=0;i<12;i++)path(null,`M${20+i*31} 411 L${148+i*19} 520`,accent+'55',2);
  }else if(index===1||index===2){
    ctx.save();ctx.translate(210,242);
    for(let i=0;i<18;i++){
      ctx.rotate(Math.PI/9);
      path(i%2===0?mid:ink,'M-45 -20 L-105 -380 L-10 -380 L18 -20Z');
      disc(0,-305,3,3,accent);
    }
    ctx.restore();
    for(let i=0;i<10;i++){
      const x=26+(i*103)%365,y=125+(i*87)%380;
      path(light+'85',`M${x} ${y-10} l7 12 -7 12 -7 -12Z`);
    }
  }else if(index===3||index===6){
    for(let i=0;i<13;i++)path(null,`M${i*41-68} -12 l-115 535`,light+'40',i%3===0?4:1.2);
    disc(index===6?298:93,205,87,87,light+'75');
    if(index===6){
      disc(298,205,75,75,mid,accent,3);
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6;
        path(null,`M${298+65*Math.sin(a)} ${205+65*Math.cos(a)} l${-7*Math.sin(a)} ${-7*Math.cos(a)}`,accent,3);
      }
    }
    city(430,ink);
  }else if(index===4){
    for(let i=0;i<29;i++){
      const x=12+random()*396,y=108+random()*414,a=random()*Math.PI*2;
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      path(i%3?'#376750':'#719450','M0 0 Q-45 -11 -34 -58 Q12 -49 0 0Z');
      path(null,'M0 0 Q-8 -22 -28 -46','#a9ad68',1.2);
      ctx.restore();
    }
  }else if(index===5){
    for(let i=0;i<18;i++){
      const x=random()*420,y=random()*530;
      path(i%3?'#4e789b':'#8ccdde',`M${x} ${y} l-33 61 8 63 22 -48 8 -58Z`);
    }
  }else if(index===7){
    ctx.strokeStyle=accent;ctx.lineWidth=3;
    for(let n=0;n<4;n++)ctx.strokeRect(18+n*10,18+n*10,384-n*20,484-n*20);
    for(let i=0;i<3;i++)path(null,`M${43+i*9} 476 L${184+i*15} 105 L${368-i*11} 477`,light+'70',2);
  }else{
    for(let i=0;i<18;i++){
      const x=10+random()*400,y=110+random()*400;
      ctx.font=(21+random()*112)+'px Georgia';ctx.fillStyle=i%2?mid+'60':light+'45';ctx.fillText('?',x,y);
    }
  }
  ctx.save();
  const flipped=fine&&(index%3!==1);
  ctx.translate(210+(fine?(index%2?20:-15):0),fine?35:55);
  ctx.scale(flipped?-1:1,1);
  if(fine){ctx.rotate(index%2?-.10:.08);ctx.scale(1.12,1.14);}
  // Unique head silhouettes and iconography, drawn against independent settings.
  const skin='#d99d80',shade='#a9635d',edge='#161421';
  function basicFace(skinColor=skin,deep=shade){
    path(gradient(-52,178,58,315,skinColor,deep),'M-56 147 Q-10 117 51 145 Q68 161 61 210 L49 254 Q30 285 1 295 Q-26 289 -44 267 L-62 215 Q-71 179 -56 147Z',edge,2);
    path(gradient(-18,211,55,256,skinColor,deep),'M19 152 Q55 162 56 207 L46 255 8 285 28 246 16 226 21 211 8 201Z');
    path(null,'M3 214 L-7 232 8 234 M-17 257 Q3 263 23 251',deep,3);
  }
  function torso(a,b){
    path(gradient(-125,310,118,444,a,b),'M-54 274 L-40 256 H40 L53 274 106 296 Q143 308 158 348 L176 466 H-179 L-156 352 Q-135 309 -97 300Z',edge,3);
  }
  function masks(color,white=accent){
    path(color,'M-65 186 Q-40 178 -25 191 L-7 200 Q0 196 8 199 L28 188 Q46 182 63 186 L56 221 Q27 228 10 216 L0 212 -15 220 Q-43 228 -58 215Z');
    path(white,'M-54 193 L-29 194 -12 205 -42 204Z M15 205 Q28 190 54 194 L44 205Z');
  }
  if(index===0||index===3||index===6){
    const purple=index===3||index===6;
    torso(index===6?'#553860':ink,edge);
    path(gradient(-55,125,55,283,purple?mid:'#233955',ink),
      'M-69 205 L-63 132 -46 69 -23 125 Q3 115 26 126 L46 71 65 132 69 207 Q48 258 23 283 L-25 282 Q-60 267 -69 205Z',edge,4);
    path('#657d9a','M-57 139 L-46 93 -39 135 Q-26 137 -13 155 L-32 155 -58 174Z');
    path(gradient(-50,230,50,270,skin,shade),'M-53 224 L-14 230 1 211 15 231 53 225 41 252 13 278 -19 277 -40 258Z');
    path(null,'M-13 254 Q3 248 25 252',edge,3);
    if(index===3){
      disc(-32,184,27,20,'#8a8ac7','#222136',5);disc(31,184,27,20,'#8a8ac7','#222136',5);
      path(null,'M-13 188 H10 M-44 180 l22 -7 M21 179 l18 -5','#ece4eb',3);
      path(null,'M-48 280 L-7 348 45 281','#e1c49a',4);
    }else{
      path('#080e17','M-62 181 L-19 192 -10 210 -60 208Z M13 210 L24 190 63 176 59 209Z');
      path('#e2f3ed','M-53 187 L-28 192 -17 200 -45 197Z M21 199 L33 188 55 184 46 196Z');
      if(index===6)path('#ad5842','M-67 198 Q-76 302 -120 340 Q-112 263 -94 183 L-62 143Z M58 204 Q70 305 108 346 L105 274 69 159Z');
      disc(0,339,50,26,index===0?'#b9a262':'#e0b16b');
      bat(0,339,42,ink);
    }
    path(null,'M-140 403 L-97 323 -62 312 M145 404 L101 323 59 310',mid,5);
  }else if(index===1||index===2){
    torso(index===1?'#673a79':'#541f33',edge);
    if(index===1){
      path('#567e46','M-78 192 Q-94 127 -48 113 Q-30 78 1 103 Q43 68 51 115 Q82 109 78 148 L67 212Z',edge,3);
      path(null,'M-62 150 Q-58 117 -30 122 M-32 119 Q-10 93 8 114 M9 119 Q33 96 55 130','#a4b65d',5);
      basicFace('#efdfbf','#b6a99f');
      path('#5c5368','M-56 183 L-20 181 -5 203 -27 214 -49 202Z M13 200 L37 176 63 180 49 202 28 210Z');
      path('#5c282c','M-49 224 Q-20 242 -2 236 Q27 229 53 214 Q40 260 8 270 Q-25 271 -49 224Z');
      path('#fff0cf','M-39 233 Q-3 248 43 225 Q34 246 13 252 Q-12 254 -28 246Z');
      path(null,'M-31 233 L-31 243 M-18 240 L-19 247 M-4 242 L-4 252 M14 240 L15 250 M28 235 L29 245','#6f5354',2);
      path('#a93647','M-49 224 Q-14 240 3 233 Q32 228 53 214 L42 231 Q7 246 -20 239Z');
      path('#76913e','M-19 277 H21 L35 299 3 320 -40 300Z');
      path('#332342','M-89 296 L-42 269 -15 382 -63 341Z M91 294 L42 270 17 380 69 334Z');
    }else{
      basicFace('#efd0bb','#c5939b');
      path('#bd3045','M-63 207 Q-82 155 -114 123 Q-110 79 -81 79 Q-31 90 3 145 L4 181 -44 170Z',edge,3);
      path('#263040','M3 146 Q44 81 102 95 Q145 114 116 171 Q96 149 68 162 L58 206 35 169 4 181Z',edge,3);
      disc(-108,119,12,11,'#eadabb');disc(120,161,12,11,'#eadabb');
      masks(ink,'#f5e8cc');
      path('#9f3a4b','M-22 249 Q4 260 27 240 Q24 262 6 267 Q-13 263 -22 249Z');
      path('#e6d6b0','M-41 277 -82 306 -45 332 -14 307 6 323 27 305 51 325 83 304 43 275 16 296 -14 294Z',edge,2);
      path('#bd344a','M0 329 L135 324 L151 467 H0Z');
      for(const [x,y] of [[76,368],[103,405],[56,427]])path(ink,`M${x} ${y-14} l10 14 -10 14 -10 -14Z`);
    }
  }else if(index===4){
    path('#963f3b','M-109 252 Q-142 146 -93 108 Q-75 65 -19 89 Q35 57 79 103 Q119 127 114 213 L137 361 -134 377Z',edge,3);
    torso('#3f7051','#15372f');
    basicFace('#e7b58b','#986d63');
    path('#c15442','M-79 217 Q-84 160 -64 129 Q-34 95 20 109 Q-22 138 -36 181 L-47 206 -49 274 L-86 287Z');
    path('#a63b36','M18 108 Q89 104 86 174 L75 253 95 330 56 341 48 235 Q67 180 42 152Z');
    path('#304c40','M-54 193 Q-38 181 -18 198 L-46 197Z M13 198 Q34 177 53 190 L39 197Z');
    path('#773840','M-16 252 Q2 244 24 247 Q16 263 -4 263Z');
    for(let i=0;i<8;i++){
      const x=-117+i*31,y=334+i%3*20;
      path(i%2?'#66875c':'#315b47',`M${x} ${y+37} q-23 -36 12 -74 q31 40 -12 74Z`);
    }
    path(null,'M-128 365 Q-75 315 -37 351 T85 395 T157 340','#a3b470',5);
  }else if(index===5){
    torso('#687c92','#263955');
    disc(0,185,86,99,gradient(-50,112,66,263,'#a4d9dd','#477597'),'#b2f1f2',6);
    basicFace('#bac7d2','#687e91');
    path('#7f9aae','M-59 163 Q-37 117 12 129 L57 146 60 171 Q30 144 -3 157 Q-32 153 -59 173Z');
    path('#142837','M-61 181 L-14 185 0 194 13 185 62 180 53 215 15 214 0 207 -14 214 -53 217Z');
    disc(-34,199,18,10,'#c85762','#ed9099',3);disc(35,199,18,10,'#c85762','#ed9099',3);
    path(null,'M-56 253 Q0 284 56 253','#d6f9e3',4);
    path('#405b77','M-87 281 L-53 268 H52 L89 285 72 308 H-72Z',accent,3);
    for(const x of [-78,78]){disc(x,330,25,22,'#182f47',accent,4);disc(x,330,11,9,light);}
    path(null,'M-118 365 Q-72 334 -49 375 T44 383 T118 365','#95dbdc',6);
  }else if(index===7||index===8){
    const penguin=index===7;
    torso(penguin?'#343646':'#477a49',edge);
    basicFace(penguin?'#e1b49a':'#d7ae86','#946e64');
    path(penguin?'#242737':'#527749','M-66 154 L-53 104 Q-13 89 51 108 L64 153Z',edge,3);
    if(penguin){
      path('#262738','M-58 112 L-67 49 Q-16 33 67 52 L60 112Z',edge,3);
      path('#aa7d61','M-60 99 Q4 88 65 101 L63 118 -58 117Z');
      path('#303141','M-95 150 Q-31 133 87 144 L95 152 Q8 173 -99 163Z',edge,3);
      disc(32,201,17,17,'#ceb9a3','#e0c370',4);disc(31,201,5,5,edge);
      path(null,'M47 206 Q74 234 56 279','#e7c880',3);
      path('#ba8d77','M-1 213 L19 231 1 240 -18 236Z',edge,2);
      path('#d3ccb2','M-44 272 L-18 375 23 374 48 275Z');
      path('#93566a','M-36 283 L0 295 31 279 33 313 0 304 -39 317Z',edge,2);
      path('#6d4a63','M79 334 Q144 235 180 334 Q150 310 123 333 Q105 316 79 334Z',edge,3);
      path(null,'M131 330 V405 Q144 431 156 410',accent,5);
    }else{
      path('#385b3a','M-49 106 Q-44 53 0 48 Q49 57 56 106Z',edge,3);
      disc(0,112,81,14,'#557d48',edge,2);
      path('#7d427b','M-52 91 Q-12 85 51 95 L56 108 -53 107Z');
      masks('#735078','#dcd8ad');
      path('#9e7074','M-14 254 Q3 257 22 245 Q13 268 -13 261Z');
      path('#d3c787','M-36 271 L0 348 36 271Z',edge,2);
      path('#763c73','M-17 282 L17 282 7 304 -7 304Z M-8 301 H8 L20 350 0 367 -20 350Z');
      ctx.font='bold 52px Georgia';ctx.fillStyle=light;ctx.fillText('?',63,397);
    }
  }else{
    torso('#b43f3d','#652e34');
    path('#699362','M-53 270 L-121 300 -155 471 H-84 L-55 355 51 353 90 469 165 469 121 306 53 270Z',edge,3);
    basicFace('#dca17e','#ad7567');
    path('#28252b','M-64 183 Q-75 137 -49 123 Q-52 100 -22 106 Q-13 87 19 104 Q51 94 61 125 Q72 138 62 181 L49 164 40 158 24 171 Q20 158 4 154 -6 165 -20 171 L-17 155 -45 172 -53 206Z',edge,3);
    path(null,'M-44 138 Q-27 118 -16 121 M-13 132 Q8 109 24 124 M31 124 L49 138','#6e5455',3);
    masks('#263331','#e5e8c1');
    path('#6c4345','M-15 255 Q1 251 22 246 Q12 265 -10 263Z');
    disc(-42,326,22,22,'#222c31','#e8b967',3);
    ctx.font='italic bold 28px Georgia';ctx.fillStyle='#e8b967';ctx.fillText('R',-51,335);
    for(let i=0;i<3;i++)path(null,`M-11 ${322+i*27} Q0 ${329+i*27} 16 ${320+i*27}`,'#dfb863',4);
  }
  ctx.restore();
  if(!fine){
    ctx.fillStyle='#112131';ctx.globalAlpha=.88;ctx.fillRect(0,12,W,80);ctx.fillRect(0,456,W,52);ctx.globalAlpha=1;
    ctx.fillStyle=accent;ctx.font='900 '+(name.length>10?40:54)+'px Georgia';ctx.textAlign='center';ctx.fillText(name.toUpperCase(),210,68);
    ctx.font='bold 17px Georgia';ctx.fillStyle='#f2dfb6';ctx.fillText(subtitle,210,486);ctx.textAlign='start';
    ctx.strokeStyle=accent+'bb';ctx.lineWidth=3;ctx.strokeRect(8,8,404,504);
  }else{
    ctx.strokeStyle=light+'80';ctx.lineWidth=2;ctx.strokeRect(10,10,400,500);
    for(let i=0;i<125;i++){
      const x=random()*420,y=random()*520;
      ctx.strokeStyle=(i%3?accent:light)+'28';ctx.lineWidth=.9+random()*2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+7,y-3,x+12,y-9);ctx.stroke();
    }
  }
  grain();
}

function applyGothamWallPrint(B,scene,root,item){
  if(!['poster','art'].includes(item.form)||!item.id.startsWith('wall-'))return null;
  const number=GOTHAM_PRINT_IDS.indexOf(item.id.slice(5));
  if(number<0)return null;
  const fine=item.form==='art';
  const texture=new B.DynamicTexture(item.name+' print',{width:420,height:520},scene,false);
  paintGothamPrint(texture.getContext(),number%10,fine);
  texture.update(true);
  const paint=new B.StandardMaterial(item.name+' pigment',scene);
  paint.diffuseTexture=texture;
  paint.diffuseColor.set(.96,.95,.93);
  paint.emissiveColor.set(.09,.080,.063);
  paint.specularColor.set(fine?.12:.026,fine?.105:.023,fine?.085:.020);
  paint.backFaceCulling=false;
  const [w,h]=item.size;
  const face=B.MeshBuilder.CreatePlane(item.name+' printed face',{width:w*(fine?.891:.932),height:h*(fine?.889:.930)},scene);
  face.parent=root;face.position.set(0,h*.50,fine?.024:.012);
  face.rotation.y=Math.PI;
  face.material=paint;face.isPickable=false;face.metadata={gothamPrint:true};
  face.onDisposeObservable.addOnce(()=>paint.dispose(false,true));
  return face;
}

const reviewedPropMaterials=new WeakSet();
function polishGothamProp(meshes){
  for(const mesh of meshes){
    const material=mesh.material;
    if(!material||reviewedPropMaterials.has(material)||typeof material.roughness!=='number')continue;
    reviewedPropMaterials.add(material);
    const name=material.name.toLowerCase();
    const woven=/cloth|fabric|velvet|felt|wool|nap|denim|fleece|leather|paper|woven/.test(name);
    const hardware=/brass|steel|chrome|metal|bronze|silver|gold|copper/.test(name);
    const glass=/glass|lens|glazed/.test(name);
    if(woven){material.roughness=Math.max(.66,material.roughness);material.metallic=0;}
    else if(hardware){material.roughness=Math.max(.27,Math.min(.58,material.roughness));material.metallic=Math.max(.28,material.metallic??0);}
    else if(glass){material.roughness=Math.max(.18,Math.min(.34,material.roughness));}
    else if(/enamel|lacquer|ceramic|porcelain/.test(name)){
      material.roughness=Math.max(.27,Math.min(.57,material.roughness));
    }else material.roughness=Math.max(.29,material.roughness);
  }
}
