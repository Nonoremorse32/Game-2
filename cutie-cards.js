/* The same illustrations are printed on the world cards and in the album. */
const CUTIE_CARDS=(()=>{
  const tiers=[
    {name:'Green',trim:'#60d596',deep:'#17483b',weight:.72},
    {name:'Orange',trim:'#ff9e53',deep:'#623529',weight:.23},
    {name:'Purple',trim:'#cf95ff',deep:'#4f286a',weight:.05},
  ];
  // Name, costume, costume accent, complexion, headwear, signature prop, stats.
  const roster=[
    ['Robin','#a93849','#fad263','#edaa7c','mask','staff',64,54,83],
    ['Batgirl','#593b88','#ffd050','#efb594','cowl','bat',68,64,80],
    ['Alfred Pennyworth','#384467','#e7b488','#efc5a5','silver','tea',32,85,53],
    ['Jim Gordon','#72604f','#deb98b','#e9ab82','glasses','badge',48,70,52],
    ['Harvey Bullock','#785641','#e0ab73','#dca179','fedora','badge',58,66,43],
    ['Renee Montoya','#2f7e7a','#f5c975','#bc7d61','bob','badge',66,60,64],
    ['Lucius Fox','#39577e','#a9d9eb','#966349','silverglasses','gear',39,78,55],
    ['Vicki Vale','#a25d50','#f9d19e','#edb98f','copper','camera',48,51,74],
    ['Leslie Thompkins','#6d729f','#edc6e2','#e7b196','bun','cross',29,93,48],
    ['Ace the Bat-Hound','#464052','#f0b863','#bc855c','hound','bat',68,50,77],
    ['Catwoman','#34324b','#d578b0','#dca981','cat','gem',75,59,94],
    ['Riddler','#38845f','#b790d2','#eabe93','bowler','question',60,72,83],
    ['Penguin','#33334b','#c998cc','#edc09e','tophat','umbrella',72,79,45],
    ['Scarecrow','#6e5260','#dcaa63','#c4955f','straw','lantern',82,60,70],
    ['Two-Face','#66527b','#e9c2bb','#e7a77c','split','coin',82,68,62],
    ['Mr. Freeze','#3e688c','#98f2f2','#c8d9e3','helmet','flake',89,81,44],
    ['Poison Ivy','#47815c','#f69680','#efb18a','ivy','leaf',82,72,76],
    ['Clayface','#986042','#e9ae70','#c98952','clay','swirl',91,84,35],
    ['Killer Croc','#4b7049','#bed886','#87a872','croc','tooth',88,81,52],
    ['Mad Hatter','#335d71','#edbf72','#e9b88d','highhat','watch',65,65,87],
    ['Batman','#354769','#ffd572','#e8aa80','cowl','bat',94,92,93],
    ['Joker','#794580','#c6e77c','#f5e7cd','joker','laugh',93,75,92],
    ['Harley Quinn','#a63b61','#f2a6b7','#f5cfb4','jester','mallet',90,77,96],
    ['Nightwing','#243f70','#79cfff','#e8a883','wing','sticks',92,81,98],
    ['Red Hood','#744b44','#f46b6f','#dd7775','hood','redhood',97,78,89],
    ['Bane','#485853','#a5ed8d','#bf8969','bane','tank',99,94,58],
    ['Ra’s al Ghul','#436047','#e1bd76','#ce956a','beard','blade',92,90,86],
    ['Talia al Ghul','#6a4264','#f8be82','#c78868','talia','blade',92,84,94],
    ['Man-Bat','#634954','#f2a888','#b48470','manbat','moon',94,80,89],
    ['Azrael','#9d4549','#ffcb69','#cfb29c','knight','blade',98,91,80],
  ];
  const characters=roster.map(([name,color,accent,skin,style,mark,power,guard,speed],index)=>({
    index,name,color,accent,skin,style,mark,power,guard,speed,tier:Math.floor(index/10),
  }));
  const variants=characters.flatMap(character=>[false,true].map(foil=>({
    ...character,id:'cutie-'+(character.index+1)+(foil?'-foil':''),kind:'cutieCard',foil,
    family:character.name,shape:'card',variant:foil?'Holographic':'Standard',
    size:[.095,.00034,.137],price:0,themed:true,compartments:[],motions:[],
  })));
  const byId=new Map(variants.map(card=>[card.id,card]));
  function roll(next){
    const n=next();
    const tier=n<tiers[0].weight?0:n<tiers[0].weight+tiers[1].weight?1:2;
    return variants[(tier*10+Math.floor(next()*10))*2+(next()<.085?1:0)];
  }

  const key='game2-cutie-album-v1';
  let copies={}, finds={};
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    for(const [id,count] of Object.entries(saved?.copies??{})){
      if(byId.has(id)&&Number.isSafeInteger(count)&&count>0)copies[id]=count;
    }
    finds=saved?.finds??{};
  }catch{}
  function collect(card,source){
    if(!byId.has(card.id)||Object.hasOwn(finds,source))return false;
    finds[source]=true;
    copies[card.id]=(copies[card.id]??0)+1;
    try{localStorage.setItem(key,JSON.stringify({copies,finds}));}catch{}
    return true;
  }

  const printCache=new Map();
  const W=300,H=432,ink='#181a2e',paper='#fff1cf';
  function path(ctx,d,color,stroke=null,width=2){
    const outline=new Path2D(d);
    if(color){ctx.fillStyle=color;ctx.fill(outline);}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(outline);}
  }
  function oval(ctx,x,y,rx,ry,color,edge=null,width=2){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    ctx.fillStyle=color;ctx.fill();
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke();}
  }
  function rounded(ctx,x,y,w,h,r,color){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill();
  }
  function gradient(ctx,x0,y0,x1,y1,from,to){
    const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,from);g.addColorStop(1,to);return g;
  }
  function type(ctx,value,x,y,size,color=paper,align='left',family='system-ui'){
    ctx.font='800 '+size+'px '+family;ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(value,x,y);
  }
  function sparkle(ctx,x,y,r,color){
    path(ctx,`M${x-r} ${y} Q${x} ${y-r*.22} ${x} ${y-r} Q${x+r*.26} ${y} ${x+r} ${y} Q${x} ${y+r*.23} ${x} ${y+r} Q${x-r*.23} ${y} ${x-r} ${y}Z`,color);
  }
  const emblems={bat:'◆',staff:'✦',tea:'♨',badge:'✶',gear:'✸',camera:'◉',cross:'✚',gem:'◇',question:'?',umbrella:'☂',lantern:'✦',coin:'◐',
    flake:'❆',leaf:'❧',swirl:'◌',tooth:'▼',watch:'◷',laugh:'✷',mallet:'♢',sticks:'✕',redhood:'▲',tank:'▲',blade:'✧',moon:'☾'};
  // Hand positions, feet, lean, head turn and action mark. Standard and foil share the same art.
  const actionPoses=[
    [-83,59,71,132,-40,141,40,121,-.16,.08,'vault'],
    [-56,24,89,90,-37,142,26,117,.13,-.19,'swing'],
    [-53,104,83,75,-26,151,39,153,-.09,.12,'serve'],
    [-70,120,66,28,-33,153,28,144,.07,-.15,'signal'],
    [-93,94,47,76,-50,153,46,151,.17,.08,'block'],
    [-48,64,91,68,-32,151,41,127,-.14,-.23,'reach'],
    [-64,54,74,90,-26,150,27,151,.09,.17,'build'],
    [-73,27,66,44,-22,145,49,133,-.10,.04,'flash'],
    [-79,117,60,54,-39,155,35,147,-.19,.14,'aid'],
    [-86,94,92,54,-47,135,48,125,.09,-.17,'pounce'],
    [-94,44,83,95,-32,123,51,151,.22,-.19,'vault'],
    [-62,125,81,38,-31,149,47,139,-.18,.15,'question'],
    [-89,89,65,46,-29,154,30,154,.14,-.08,'umbrella'],
    [-89,68,91,42,-43,148,45,148,.05,.23,'mist'],
    [-67,55,73,96,-46,152,31,145,.22,-.05,'coin'],
    [-62,98,95,54,-39,150,42,152,-.13,-.12,'freeze'],
    [-101,75,83,33,-28,145,44,128,-.19,.22,'vine'],
    [-102,49,97,112,-53,149,51,155,.12,-.11,'slam'],
    [-93,75,89,88,-51,139,50,153,-.23,.07,'lunge'],
    [-76,37,77,114,-36,154,31,138,.19,-.13,'watch'],
    [-96,72,77,39,-44,121,49,146,-.22,.14,'glide'],
    [-91,52,88,118,-40,132,33,151,.23,-.22,'laugh'],
    [-82,108,82,25,-43,145,51,113,-.24,.16,'mallet'],
    [-98,40,96,77,-48,131,42,126,.12,-.26,'spin'],
    [-61,54,95,73,-43,147,36,146,-.12,.08,'rush'],
    [-101,40,99,53,-52,155,51,154,.03,-.09,'lift'],
    [-76,110,83,29,-36,153,37,140,-.08,.14,'parry'],
    [-53,77,94,51,-42,144,48,125,.24,-.10,'strike'],
    [-103,34,102,42,-40,121,43,117,.14,-.24,'dive'],
    [-73,39,94,108,-45,142,41,149,-.17,.10,'sweep'],
  ];
  function chibi(ctx,card){
    const {color,accent,skin,style,mark,index}=card;
    const [lx,ly,rx,ry,leftX,leftY,rightX,rightY,lean,look,signature]=actionPoses[index];
    const coat=gradient(ctx,-65,80,70,157,color,ink);
    const face=gradient(ctx,-48,-45,66,67,skin,'#9b526c');
    const hair=['joker'].includes(style)?'#48704d':style==='ivy'||style==='copper'?'#ad4e3c':
      ['silver','silverglasses','bun'].includes(style)?'#cdd7d7':'#2c263d';
    const isCowl=style==='cowl'||style==='cat'||style==='manbat'||style==='hound';
    const masked=['mask','wing','bowler','jester','bane','cat','cowl'].includes(style);
    oval(ctx,2,163,78,11,'#17182d62');
    const effects={
      vault:'M-109 94 Q-92 43 -59 31 M-111 115 Q-94 78 -67 66',
      swing:'M-103 52 Q9 -99 105 40 M-83 18 Q6 -69 85 3',
      serve:'M64 59 l37 -10 M70 53 l4 -15 M79 103 l23 -8',
      signal:'M69 15 l11 -17 M81 26 l24 -13 M81 38 l22 1',
      block:'M-105 125 Q-126 100 -107 65 M-110 113 l-12 7',
      reach:'M74 54 Q95 38 109 45 M86 87 l22 8',
      build:'M71 61 l8 -12 M84 79 l20 -5 M74 40 l-4 -12',
      flash:'M-93 15 l-19 -14 M-90 7 l-5 -20 M-99 28 h-17',
      aid:'M83 53 h20 M93 43 v20 M82 80 h13',
      pounce:'M-112 136 l38 -25 M-115 116 l36 -27',
      question:'M91 20 Q111 12 111 29 M99 36 l-3 9 M92 52 l-2 3',
      umbrella:'M49 29 Q84 -17 115 25 M104 42 l-6 13 M113 48 l-4 14',
      mist:'M-111 112 Q-93 88 -79 112 T-43 112 M71 57 Q85 35 110 57',
      coin:'M-91 54 Q-103 12 -69 9 M-76 7 l11 3',
      freeze:'M95 54 l20 -15 M97 59 l23 -1 M92 67 l24 11',
      vine:'M-111 128 Q-80 106 -105 83 Q-122 65 -83 52 M82 69 Q112 66 106 29',
      slam:'M-98 139 l-14 -12 M92 139 l18 -9 M-94 151 h-21',
      lunge:'M-111 92 l32 -13 M-109 112 l27 -15',
      watch:'M71 126 Q105 102 100 71 M86 120 l13 1',
      glide:'M-113 136 l58 -30 M-103 155 l46 -23 M95 20 l19 -17',
      laugh:'M69 122 l35 10 M87 103 l21 1 M-102 40 l-11 -15',
      mallet:'M46 -10 Q108 0 114 63 M65 -6 Q99 6 104 36',
      spin:'M-109 48 Q13 -91 113 58 M-98 113 Q8 167 105 119',
      rush:'M-108 69 l38 -17 M-115 87 l37 -16 M-108 106 l32 -13',
      lift:'M-101 23 l-4 -17 M98 23 l12 -15 M108 38 l13 -5',
      parry:'M77 5 l35 23 M87 2 l26 10 M98 40 l19 8',
      strike:'M92 48 l22 -18 M95 60 l22 -11',
      dive:'M-114 2 l25 41 M101 -9 l-20 41 M111 3 l-16 33',
      sweep:'M-107 118 Q3 198 111 109 M90 128 l23 -18',
    };
    path(ctx,effects[signature],null,accent+'c2',3);
    ctx.save();ctx.translate(0,65);ctx.rotate(lean);ctx.translate(0,-65);
    if(['cowl','wing','knight','manbat','beard'].includes(style)){
      path(ctx,'M-37 68 Q-78 91 -104 158 Q-69 140 -56 161 Q-29 149 1 163 Q25 149 52 162 Q71 143 106 157 Q78 91 39 67Z',coat,ink,4);
    }
    if(style==='hound'){
      oval(ctx,12,109,63,38,coat,ink,4);
      for(const x of [-40,-5,34,65])oval(ctx,x,143,13,17,skin,ink,3);
      path(ctx,'M63 110 Q97 101 99 74',null,ink,11);
    }else{
      for(const [hip,x,y] of [[-24,leftX,leftY],[25,rightX,rightY]]){
        path(ctx,`M${hip} 105 Q${(hip+x)/2} 122 ${x} ${y}`,null,ink,32);
        path(ctx,`M${hip} 105 Q${(hip+x)/2} 122 ${x} ${y-5}`,null,color,24);
        oval(ctx,x+Math.sign(x)*2,y+4,21,12,ink);
        path(ctx,`M${x-9} ${y+1} q9 -5 16 -1`,null,accent+'8f',2);
      }
      for(const [shoulder,x,y] of [[-33,lx,ly],[33,rx,ry]]){
        path(ctx,`M${shoulder} 72 Q${x*.70} ${(y+99)/2} ${x} ${y}`,null,ink,25);
        path(ctx,`M${shoulder} 72 Q${x*.70} ${(y+99)/2} ${x} ${y}`,null,color,17);
        oval(ctx,x,y,12,13,style==='clay'||style==='croc'?skin:color,ink,3);
        path(ctx,`M${x-7} ${y-4} q7 -5 12 0`,null,accent+'aa',2);
      }
      path(ctx,'M-29 55 Q-46 67 -42 89 L-34 121 Q0 136 35 121 L43 88 Q45 67 29 55Z',coat,ink,4);
      path(ctx,'M-38 112 Q0 123 38 111 L35 122 Q-1 134 -36 123Z',accent);
      rounded(ctx,-11,113,22,15,4,'#ebc379');
      if(['silver','fedora','glasses','silverglasses','beard','tophat','highhat','joker','split'].includes(style)){
        path(ctx,'M-27 57 L0 91 28 57 9 105 H-10Z','#f0ddc0');
        path(ctx,'M-5 69 H7 L11 78 7 101 -6 102 -10 79Z',accent);
      }else type(ctx,emblems[mark],0,104,26,accent,'center');
    }
    ctx.save();ctx.translate(0,48);ctx.rotate(look);ctx.translate(0,-48);
    if(style==='ivy'||style==='talia'||style==='copper'||style==='bob'||style==='bun'){
      path(ctx,'M-58 8 Q-84 -44 -32 -61 Q14 -82 60 -37 Q80 9 66 57 L74 92 Q40 82 24 69 L-44 82 -73 93Z',hair,ink,4);
      if(style==='bun')oval(ctx,47,-54,25,24,hair,ink,3);
    }
    if(isCowl){
      const high=style==='manbat'||style==='hound'?-99:-80;
      path(ctx,`M-61 -12 L-64 ${high+16} Q-49 ${high-8} -31 -49 Q0 -63 34 -49 L56 ${high} Q68 ${high} 65 -12Z`,coat,ink,4);
      path(ctx,`M-56 -34 L-56 ${high+17} -39 -43Z M40 -44 55 ${high+10} 57 -36Z`,accent+'a0');
    }
    const jaw=style==='clay'||style==='croc'?68:61;
    const head=style==='hood'?gradient(ctx,-45,-38,54,61,'#ed7477','#772d54'):face;
    path(ctx,`M-61 -24 Q-48 -57 0 -58 Q55 -56 64 -21 Q78 11 ${jaw} 35 Q49 67 0 69 Q-47 68 -${jaw} 36 Q-80 11 -61 -24Z`,head,ink,4);
    if(!isCowl&&['helmet','knight','hood'].includes(style)){
      if(style==='helmet'){
        oval(ctx,0,-1,76,78,'#95e4f122','#c5faf5',5);
        path(ctx,'M-53 -45 Q-37 -66 -7 -66 M49 51 Q58 43 64 30',null,'#fcffffad',4);
      }else{
        if(style==='knight')path(ctx,'M-46 -50 Q-8 -79 48 -51 L46 43 L16 40 0 59 -16 40 -49 42Z',coat,ink,3);
        path(ctx,'M-53 -10 Q0 -1 53 -12 L38 14 H18 L0 7 -19 15 H-41Z','#251f39');
        path(ctx,'M-44 -4 L-12 3 -36 6Z M13 3 L45 -4 36 6Z','#ffedd2');
        path(ctx,'M0 20 V54',null,accent,4);
      }
    }else{
      if(style==='cowl'||style==='cat'||style==='bane'||style==='hound'){
        path(ctx,'M-64 -22 Q-49 -57 0 -58 Q50 -55 66 -23 L65 23 32 27 0 14 -33 26 -66 21Z',coat);
      }else if(!['clay','croc','straw','manbat'].includes(style)){
        path(ctx,'M-66 10 Q-81 -34 -48 -53 Q-20 -77 21 -53 Q66 -59 68 -17 L63 4 53 -13 37 -34 Q19 -6 -18 -15 L-7 -31 Q-30 -8 -54 -5Z',hair,ink,3);
        path(ctx,'M-60 -22 Q-39 -64 -9 -52 M6 -53 Q29 -63 50 -38',null,accent+'92',4);
      }
      if(style==='split'){
        path(ctx,'M0 -55 Q57 -51 65 -27 Q79 11 60 41 Q43 68 0 67 L-7 34 6 11 -3 -17Z','#a98ec4');
        path(ctx,'M17 26 l17 17 M21 32 l8 -9 M28 40 l8 -10',null,'#734b82',3);
      }
      if(masked)path(ctx,'M-62 -12 Q-37 -22 -12 -5 L0 0 15 -6 Q41 -22 62 -12 L57 21 Q37 35 13 21 L0 12 -16 23 Q-40 34 -58 22Z',style==='cat'?'#5e4b75':ink);
      for(const [x,y] of [[-30,9],[30,8]]){
        oval(ctx,x,y,style==='cowl'?16:17,style==='cowl'?10:20,'#faf1db');
        oval(ctx,x+(index%3-1)*3,y+2,8,11,style==='joker'?'#638952':'#282b43');
        oval(ctx,x-3,y-4,3.5,4.5,'#fff');
        if(['glasses','silverglasses'].includes(style)||style==='tophat'&&x>0)oval(ctx,x,y,22,23,'#ffffee19','#eec68f',4);
      }
      if(['glasses','silverglasses'].includes(style))path(ctx,'M-10 10 Q0 4 10 10',null,'#d2b99a',3);
      if(style==='croc'||style==='hound'){
        oval(ctx,3,38,37,21,gradient(ctx,-20,15,30,62,skin,'#8a5668'),ink,3);
        oval(ctx,1,31,9,5,ink);
        if(style==='croc')path(ctx,'M-13 47 L-6 59 0 45Z M12 45 L18 56 23 42Z',paper);
      }else if(style==='bane'){
        path(ctx,'M-36 29 Q0 11 35 28 L25 53 Q0 69 -25 54Z','#39494c','#a7c1a4',3);
        for(const x of [-15,0,15])path(ctx,`M${x} 32 v18`,null,'#a5ed8d',3);
      }else{
        oval(ctx,-47,35,11,6,'#ef829482');oval(ctx,48,35,11,6,'#ef829482');
        const grin=style==='joker'?'M-29 35 Q0 51 29 31 Q16 62 -2 58 Q-22 55 -29 35Z':'M-12 43 Q0 52 14 41';
        path(ctx,grin,style==='joker'?'#fff0d5':null,'#79394f',style==='joker'?4:3);
        if(['glasses','silver','beard'].includes(style))path(ctx,'M-22 34 Q-10 25 0 32 Q12 26 23 34 Q8 41 0 37 Q-10 41 -22 34Z',style==='beard'?hair:'#af9f99');
        if(style==='beard')path(ctx,'M-20 48 Q0 61 21 48 Q17 73 0 79 Q-12 68 -20 48Z',hair);
      }
    }
    if(['fedora','bowler','tophat','highhat','straw'].includes(style)){
      const y=style==='tophat'||style==='highhat'?-85:-66;
      path(ctx,`M-48 -40 L-49 ${y} Q0 ${y-13} 49 ${y} L49 -41Z`,coat,ink,4);
      path(ctx,'M-50 -54 Q0 -61 49 -54 L49 -42 -49 -41Z',accent);
      oval(ctx,0,-40,70,10,color,ink,3);
      if(style==='highhat')type(ctx,'10/6',29,-58,15,paper,'center');
      if(style==='straw')for(const x of [-57,-44,42,56])path(ctx,`M${x} -35 l${Math.sign(x)*9} 27`,null,accent,3);
    }
    if(style==='jester'){
      path(ctx,'M-63 -21 Q-100 -61 -82 -81 Q-58 -94 0 -47 Q45 -97 80 -79 Q107 -64 63 -20Z',coat,ink,4);
      path(ctx,'M-63 -23 Q-100 -61 -82 -81 Q-58 -94 0 -47 L0 -29Z','#b9415d');
      oval(ctx,-85,-77,9,9,paper);oval(ctx,87,-76,9,9,paper);
    }
    if(style==='ivy')for(const [x,y] of [[-56,-34],[47,-42],[59,-26]])path(ctx,`M${x} ${y+12} q-14 -12 3 -27 q20 15 -3 27Z`,'#83bb6b',ink,2);
    if(style==='cat')for(const x of [-28,28])oval(ctx,x,-32,18,10,'#cf6aaa','#252735',3);
    ctx.restore();
    const hand=index%2===0?[rx,ry]:[lx,ly];
    const [x,y]=hand;
    // Props follow the choreographed hand, including on the foil print.

    if(mark==='staff'||mark==='sticks'||mark==='blade'||mark==='mallet'){
      ctx.save();ctx.translate(x,y);ctx.rotate((index%5-2)*.18+(x>0?.35:-.35));
      rounded(ctx,-4,-54,8,89,4,'#e4b68a');
      if(mark==='mallet'){rounded(ctx,-21,-61,42,26,5,'#a84d69');rounded(ctx,-21,-61,8,26,3,accent);}
      if(mark==='blade')path(ctx,'M0 -71 L10 -43 4 -14 H-4 L-10 -43Z',accent,ink,2);
      ctx.restore();
    }else{
      oval(ctx,x,y,17,17,accent,ink,3);type(ctx,emblems[mark],x,y+7,18,ink,'center');
    }
    if(mark==='sticks'){
      ctx.save();ctx.translate(lx,ly);ctx.rotate(-.66);rounded(ctx,-4,-42,8,80,4,accent);ctx.restore();
    }
    ctx.restore();
  }
  function paint(ctx,card,back=false){
    ctx.clearRect(0,0,W,H);
    if(back){
      rounded(ctx,0,0,W,H,17,'#231e43');
      rounded(ctx,8,8,284,416,15,'#edc28d');
      rounded(ctx,12,12,276,408,13,gradient(ctx,30,20,250,392,'#3b4076','#362138'));
      for(let j=0;j<82;j++){
        const x=26+(j*109)%248,y=28+(j*71)%376;
        if(x>63&&x<237&&y>113&&y<322)continue;
        sparkle(ctx,x,y,j%11===0?8:2,j%3?'#f0a8a3':'#eec580');
      }
      path(ctx,'M42 216 Q150 102 258 216 Q150 330 42 216Z',null,'#bd91c5',3);
      path(ctx,'M150 88 Q179 177 243 216 Q179 254 150 344 Q121 254 57 216 Q121 177 150 88Z','#584477','#f7be9a',3);
      oval(ctx,150,213,76,75,'#221f3f','#f4c98b',4);
      sparkle(ctx,150,159,12,'#ffd19b');
      type(ctx,'CUTIE',150,209,42,'#fff2d2','center');
      type(ctx,'CARDS',150,251,31,'#f3b5c8','center');
      return;
    }
    const tier=tiers[card.tier];
    rounded(ctx,0,0,W,H,17,gradient(ctx,0,30,280,410,tier.trim,tier.deep));
    rounded(ctx,7,7,286,418,13,'#a5efcf60');
    rounded(ctx,10,10,280,412,12,ink);
    rounded(ctx,15,15,270,402,10,'#fbedd6');
    type(ctx,card.name,25,45,card.name.length>16?22:29,ink);
    type(ctx,String(card.index+1).padStart(2,'0'),269,43,14,tier.deep,'right');
    rounded(ctx,23,56,254,261,9,gradient(ctx,32,63,250,306,card.accent,card.color));
    ctx.save();ctx.beginPath();ctx.roundRect(23,56,254,261,9);ctx.clip();
    oval(ctx,150,169,98,98,'#fff0dc46');
    for(let i=0;i<10;i++){
      const x=22+(i*43+card.index*3)%260,h=18+(i*21+card.index*7)%64;
      ctx.fillStyle=card.color;ctx.fillRect(x,317-h,18,h);
      if(i%3===0)path(ctx,`M${x} ${317-h} l9 -12 9 12Z`,card.color);
    }
    for(let i=0;i<22;i++)sparkle(ctx,30+(i*59+card.index*23)%239,63+(i*67)%241,i%4===0?8:2,'#fff0dc87');
    if(card.foil){
      const prism=ctx.createLinearGradient(20,290,274,60);
      ['#4af1ff55','#ae88ff22','#ff8d9f62','#fff0ab82','#80ffee44','#cb90ff62'].forEach((c,i)=>prism.addColorStop(i/5,c));
      ctx.fillStyle=prism;ctx.fillRect(23,56,254,261);
      for(let i=0;i<12;i++)path(ctx,`M${25+i*29} 56 l-65 262`,null,'#ffffff47',i%3===0?3:1);
    }
    ctx.translate(150,157);ctx.scale(.88,.88);chibi(ctx,card);ctx.restore();
    rounded(ctx,23,326,254,36,7,tier.deep);
    type(ctx,card.foil?'HOLOGRAPHIC':'GOTHAM COLLECTION',150,350,15,'#fff1d7','center');
    for(const [i,[key,value]] of [['POWER',card.power],['GUARD',card.guard],['SPEED',card.speed]].entries()){
      const x=66+i*84;
      type(ctx,key,x,381,11,tier.deep,'center');
      type(ctx,value,x,404,19,ink,'center');
    }
  }
  function image(card,back=false){
    const id=back?'back':card.id;
    if(!printCache.has(id)){
      const canvas=document.createElement('canvas');
      canvas.width=W;canvas.height=H;
      paint(canvas.getContext('2d'),card,back);
      printCache.set(id,canvas);
      if(printCache.size>17)printCache.delete(printCache.keys().next().value);
    }
    return printCache.get(id);
  }

  const scenes=new WeakMap(), foilScenes=new WeakMap();
  function foilSurface(B,scene,w,d,parent,height){
    let foil=foilScenes.get(scene);
    if(!foil){
      const texture=new B.DynamicTexture('Cutie Cards foil bands',{width:256,height:128},scene,false);
      const ctx=texture.getContext();
      const bands=ctx.createLinearGradient(0,0,256,0);
      for(const [at,color] of [[0,'#ffffff00'],[.22,'#ffffff00'],[.32,'#70ddff55'],[.43,'#c98affab'],
        [.47,'#fff2a6c9'],[.55,'#ffd9e07b'],[.64,'#70efff33'],[.77,'#ffffff00'],[1,'#ffffff00']])bands.addColorStop(at,color);
      ctx.fillStyle=bands;ctx.fillRect(0,0,256,128);texture.update(false);
      texture.hasAlpha=true;texture.wAng=.40;texture.wrapU=B.Texture.WRAP_ADDRESSMODE;texture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
      const material=new B.StandardMaterial('Cutie Cards moving foil',scene);
      material.diffuseTexture=texture;material.useAlphaFromDiffuseTexture=true;
      material.emissiveTexture=texture;material.emissiveColor.set(.55,.55,.55);
      material.disableLighting=true;material.specularColor.set(0,0,0);material.disableDepthWrite=true;
      material.alpha=.31;
      const motion=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const observer=scene.onBeforeRenderObservable.add(()=>{
        if(!motion)return;
        const time=performance.now()*.00025;
        texture.uOffset=time%1;
        material.alpha=.24+.055*Math.sin(time*6.283);
      });
      foil={material,texture,observer,users:0};foilScenes.set(scene,foil);
    }
    const pass=B.MeshBuilder.CreatePlane('Moving holographic coating',{width:w*.86,height:d*.66},scene);
    pass.parent=parent;pass.position.set(0,height,-d*.01);pass.rotation.x=Math.PI/2;
    pass.isPickable=false;pass.material=foil.material;
    foil.users++;
    pass.onDisposeObservable.add(()=>{
      if(--foil.users)return;
      scene.onBeforeRenderObservable.remove(foil.observer);
      foil.material.dispose();foil.texture.dispose();foilScenes.delete(scene);
    });
  }
  function model(B,scene,card,parent,tilt=0){
    let materials=scenes.get(scene);
    if(!materials){materials=new Map();scenes.set(scene,materials);}
    const [w,h,d]=card.size;
    const node=new B.TransformNode(card.name+' Cutie Card',scene);
    node.parent=parent;
    function surface(back){
      const key=back?'back':card.id;
      if(!materials.has(key)){
        const texture=new B.DynamicTexture('Card print '+key,{width:256,height:368},scene,true);
        texture.hasAlpha=true;
        texture.getContext().drawImage(image(card,back),0,0,256,368);
        texture.update(true);
        const material=new B.StandardMaterial('Card stock '+key,scene);
        material.diffuseTexture=texture;
        material.useAlphaFromDiffuseTexture=true;
        material.emissiveTexture=texture;
        material.emissiveColor.set(.27,.27,.27);
        material.specularColor=B.Color3.White().scale(card.foil&&!back?.72:.13);
        material.specularPower=card.foil&&!back?32:96;
        materials.set(key,{material,texture,users:0});
      }
      const face=B.MeshBuilder.CreatePlane(key,{width:w,height:d},scene);
      face.parent=node;
      face.rotation.x=back?-Math.PI/2:Math.PI/2;
      face.position.y=back?.00003:h;
      const stock=materials.get(key);
      stock.users++;
      face.material=stock.material;
      face.isPickable=false;
      face.onDisposeObservable.add(()=>{
        if(--stock.users)return;
        materials.delete(key);
        stock.material.dispose();stock.texture.dispose();
      });
    }
    surface(false);surface(true);
    if(card.foil)foilSurface(B,scene,w,d,node,h+.00020);
    node.rotation.y=tilt;
    node.metadata={cutieCard:card.id};
    return node;
  }

  const maxStack=20, sheetThickness=.00034;
  function carrier(B,scene,actor,parent,pose,key=null){
    const stackRoot=new B.TransformNode('Cutie Cards stacks',scene);
    stackRoot.parent=parent;
    const stock=new B.StandardMaterial('Cutie Cards paper edges',scene);
    stock.diffuseColor=B.Color3.FromHexString('#e5d3b9');stock.specularColor.set(.03,.03,.03);
    const ground=new Set();
    let held=null;
    function draw(stack){
      for(const node of stack.node.getChildren())node.dispose();
      const card=stack.cards.at(-1),[w,,d]=card.size;
      if(stack.cards.length>1){
        const height=(stack.cards.length-1)*sheetThickness;
        const paper=B.MeshBuilder.CreateBox('Card stock edges',{width:w*.985,depth:d*.985,height},scene);
        paper.parent=stack.node;paper.position.y=height*.5;paper.material=stock;paper.isPickable=false;
      }
      const top=model(B,scene,card,stack.node);
      top.position.y=(stack.cards.length-1)*sheetThickness;
      stack.node.metadata={cutieStack:stack.cards.length,thickness:stack.cards.length*sheetThickness};
    }
    function create(cards){
      const node=new B.TransformNode('Physical Cutie Cards stack',scene);
      node.parent=stackRoot;
      const stack={cards:[...cards],node};
      draw(stack);return stack;
    }
    function persist(){
      if(!key)return;
      try{localStorage.setItem(key,JSON.stringify({
        held:held?.cards.map(card=>card.id),
        ground:[...ground].map(({cards,node})=>({ids:cards.map(card=>card.id),p:node.position.asArray(),yaw:node.rotation.y})),
      }));}catch{}
    }
    if(key){
      try{
        const saved=JSON.parse(localStorage.getItem(key));
        const cards=ids=>Array.isArray(ids)?ids.slice(0,maxStack).map(id=>byId.get(id)).filter(Boolean):[];
        const hand=cards(saved?.held);
        if(hand.length)held=create(hand);
        for(const entry of Array.isArray(saved?.ground)?saved.ground:[]){
          const deck=cards(entry.ids);
          if(!deck.length||entry.p?.length!==3||!entry.p.every(Number.isFinite)||!Number.isFinite(entry.yaw))continue;
          const stack=create(deck);
          stack.node.position.set(...entry.p);stack.node.rotation.y=entry.yaw;
          ground.add(stack);
        }
      }catch{}
    }
    function near(){
      let result=null,best=1.33;
      const forwardX=Math.sin(actor.rotation.y),forwardZ=Math.cos(actor.rotation.y);
      for(const stack of ground){
        const target=stack.node.computeWorldMatrix().getTranslation();
        const x=target.x-actor.position.x,z=target.z-actor.position.z,d=Math.hypot(x,z);
        if(d<best&&Math.abs(target.y-actor.position.y)<1.45&&(d<.35||(x*forwardX+z*forwardZ)>d*.16)){
          best=d;result=stack;
        }
      }
      return result;
    }
    function add(cards,consume=()=>true){
      cards=cards.map(card=>byId.get(card.id)).filter(Boolean);
      if(!cards.length||(held?.cards.length??0)+cards.length>maxStack||!consume())return false;
      if(held){held.cards.push(...cards);draw(held);}
      else held=create(cards);
      step();persist();return true;
    }
    function take(stack){
      if(!ground.has(stack))return false;
      return add(stack.cards,()=>{ground.delete(stack);stack.node.dispose();return true;});
    }
    function place(point,target=null){
      if(!held)return false;
      if(target&&ground.has(target)&&held.cards.length+target.cards.length<=maxStack){
        target.cards.push(...held.cards);draw(target);held.node.dispose();
      }else{
        if(!point)return false;
        held.node.parent=stackRoot;
        held.node.rotationQuaternion=null;held.node.rotation.set(0,actor.rotation.y,0);
        held.node.scaling.setAll(1);held.node.setAbsolutePosition(point);
        ground.add(held);
      }
      held=null;persist();return true;
    }
    function step(){if(held)pose(held.node);}
    function active(value){stackRoot.setEnabled(value);if(held)held.node.setEnabled(value);}
    return {near,add,take,place,step,active,get held(){return held;},get count(){return held?.cards.length??0;}};
  }

  let dialog;
  function ensureDialog(){
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.id='cutie-cards';
    dialog.setAttribute('aria-label','Cutie Cards');
    dialog.innerHTML='<header><h2>Cutie Cards</h2><form method="dialog"><button>Close</button></form></header><p aria-live="polite"></p><nav></nav><section></section>';
    document.body.append(dialog);
    return dialog;
  }
  function action(parent,label,run){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;button.onclick=run;parent.append(button);
    return button;
  }
  function open(){
    const ui=ensureDialog();
    if(!ui.open){
      if(typeof clearLockerInput==='function')clearLockerInput();
      ui.showModal();
    }
    return [ui.querySelector('p'),ui.querySelector('nav'),ui.querySelector('section')];
  }
  function album(foil=false){
    const [summary,tabs,grid]=open();
    summary.textContent=Object.keys(copies).length+' / 60 unique cards';
    tabs.replaceChildren();grid.replaceChildren();
    grid.className='cutie-grid';
    action(tabs,'Standard · '+variants.filter(card=>!card.foil&&copies[card.id]).length+'/30',()=>album(false)).setAttribute('aria-pressed',String(!foil));
    action(tabs,'Holographic · '+variants.filter(card=>card.foil&&copies[card.id]).length+'/30',()=>album(true)).setAttribute('aria-pressed',String(foil));
    for(const card of variants.filter(card=>card.foil===foil)){
      const count=copies[card.id]??0;
      const button=action(grid,count?card.name+' ×'+count:String(card.index+1).padStart(2,'0'),()=>inspect(card,()=>album(foil),count));
      button.disabled=!count;
      button.style.setProperty('--trim',tiers[card.tier].trim);
      if(count){
        const thumbnail=document.createElement('canvas');
        thumbnail.width=96;thumbnail.height=138;
        thumbnail.getContext('2d').drawImage(image(card),0,0,96,138);
        thumbnail.setAttribute('aria-hidden','true');
        button.prepend(thumbnail);
      }
    }
  }
  function inspect(card,back=null,count=copies[card.id]??0){
    const [summary,actions,body]=open();
    summary.textContent=card.name+' · '+tiers[card.tier].name+' · '+card.variant+(count?' · '+count+' owned':'');
    body.className='cutie-inspect';actions.replaceChildren();body.replaceChildren();
    if(back)action(actions,'Album',back);
    let reverse=false;
    const stage=document.createElement('div');
    stage.className='cutie-stage';
    const cardCanvas=document.createElement('canvas');
    cardCanvas.width=W;cardCanvas.height=H;
    stage.append(cardCanvas);body.append(stage);
    function update(){
      cardCanvas.getContext('2d').clearRect(0,0,W,H);
      cardCanvas.getContext('2d').drawImage(image(card,reverse),0,0);
      stage.classList.toggle('cutie-foil',card.foil&&!reverse);
      cardCanvas.setAttribute('aria-label',reverse?'Cutie Cards back':card.name+', Power '+card.power+', Guard '+card.guard+', Speed '+card.speed);
    }
    action(actions,'Flip card',()=>{reverse=!reverse;update();});
    stage.addEventListener('pointermove',event=>{
      const area=stage.getBoundingClientRect();
      stage.style.setProperty('--glint',((event.clientX-area.left)/area.width*142-20)+'%');
    });
    update();
  }
  return {tiers,characters,variants,roll,collect,model,album,inspect,carrier,maxStack,count:id=>copies[id]??0};
})();
