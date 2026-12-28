/* The Gates locker test. Catalog entries share low-poly prop families. */
const GatesLoot = (() => {
  const groups = [
    ['junk', 'scrap', 2, 'Gotham Sanitation', 'Torn tarp|Bent hubcap|Snapped rake|Cracked bucket|Flattened carton|Broken blind|Frayed rope|Chipped tile|Split hose|Worn doormat'],
    ['household', 'soft', 9, 'Wayne Foundation', 'Laundry bundle|Moving blanket|Bedspread|Bath towels|Raincoat|Work boots|Winter quilt|Canvas duffel|Throw pillow|Camping roll'],
    ['seating', 'seat', 38, 'Wayne Manor', 'Club chair|Ottoman|Wingback chair|Folding chair|Dining chair|Accent bench|Vanity stool|Rocking chair|Loveseat|Recliner'],
    ['tables', 'table', 42, 'Wayne Manor', 'Coffee table|Writing desk|End table|Console table|Kitchen island|Dining table|Work bench|Card table|Tea trolley|Plant stand'],
    ['furniture', 'cabinet', 55, 'Wayne Manor', 'Three-drawer dresser|Nightstand|Filing cabinet|Record cabinet|Tool chest|Buffet cabinet|Linen cupboard|Vanity|Apothecary chest|Library cabinet'],
    ['containers', 'case', 15, 'Wayne Enterprises', 'Moving carton|Storage tote|Footlocker|Road case|Steamer trunk|Suitcase|Cash box|Wall safe|Desk safe|Jewelry box'],
    ['decor', 'decor', 24, 'Gotham Exhibition', 'Floor lamp|Framed print|Mantel clock|Ceramic vase|Wall mirror|Globe|Picture frame|Decorative bust|Table lamp|Bookends'],
    ['collectibles', 'display', 26, 'Batman', 'Trading card set|Comic book|Model coupe|Enamel pin set|Collector plate|Vinyl figure|Commemorative coin|Diorama kit|Convention badge|Collector album'],
    ['jewelry', 'jewel', 37, 'Gotham Jewelers', 'Signet ring|Pocket watch|Pendant|Charm bracelet|Cuff links|Brooch|Tie clip|Stud earrings|Wedding band|Locket'],
    ['electronics', 'device', 34, 'WayneTech', 'Game console|Portable radio|Film camera|Cassette player|Desktop printer|Handheld scanner|CD player|CRT monitor|Bench multimeter|Projector'],
    ['garage', 'tool', 30, 'Gotham City Garage', 'Socket set|Hand drill|Floor jack|Power sander|Bench vise|Shop vacuum|Paint sprayer|Ratchet set|Air compressor|Car battery'],
    ['hobby', 'display', 28, 'Bat-Signal', 'Vinyl record|Board game|Train set|Model plane|Action figure|Puzzle box|Baseball card binder|Dice set|Handheld game|Toy robot'],
  ];
  const editions = [
    ['Everyday', ['#a88663', '#85725d', '#b87557']],
    ['Workshop', ['#556a69', '#657f83', '#646c83']],
  ];
  const finishes = ['', 'Deluxe', 'Collector Grade'];
  const rarityNames = ['Common', 'Rare', 'Exceptional', 'Antique', 'Legendary'];
  const relics=GOTHAM_RELICS.slice(0,-1).flatMap(group=>group.items);
  const shapes = {
    scrap:[.44,.18,.33], soft:[.52,.31,.42], seat:[.92,.91,.81], table:[1.05,.72,.63],
    cabinet:[.90,1.00,.48], case:[.65,.47,.48], decor:[.42,.58,.30], display:[.31,.21,.25],
    jewel:[.085,.052,.08], device:[.46,.31,.35], tool:[.48,.32,.38],
  };
  const legacyCatalog = groups.flatMap(([category, shape, base, theme, names]) =>
    names.split('|').flatMap((family, index) => {
      const size = shapes[shape].map(length => length * (.82 + index % 5 * .09));
      if (/safe/i.test(family)) size.splice(0,3,.57,.64,.50);
      if (family==='Jewelry box') size.splice(0,3,.24,.15,.18);
      if (/lamp|globe|vase/i.test(family)) size[1] *= family==='Floor lamp'?2.3:1.26;
      if (/loveseat|recliner|dining table/i.test(family)) size[0] *= 1.4;
      const series = [...editions, [theme, ['#323742','#52486e','#263d60']]];
      return series.flatMap(([edition, colors], seriesIndex) => finishes.map((finish, tier) => ({
        id: category+'-'+index+'-'+seriesIndex+'-'+tier,
        category, shape, size, family, tier, themed: seriesIndex===2,
        name: [edition, family, finish].filter(Boolean).join(' · '),
        color: colors[tier],
        price: category==='junk' ? (index<6?0:1+tier) :
          Math.round((base+index*2)*[1,2.35,4.8][tier]*(seriesIndex===2?1.2:1)),
        compartments: shape==='cabinet'?['Top drawer','Middle drawer','Bottom drawer']:
          shape==='case'?[family]:[],
      })));
    }));
  const addedStorage=STORAGE_FURNITURE.flatMap(group=>group.items.map(item=>({
    ...item, family:item.name, category:item.price===0?'containers':'furniture',
    shape:item.form==='bench'||item.motions.length===1&&['lid','open'].includes(item.motions[0])?'case':'cabinet',
    furnitureSculpt:true,
  })));
  const addedHome=HOME_FURNITURE.flatMap(group=>group.items.map(item=>{
    const shape=['sofa','armchair','diningChair','bench','stool','bed','ottoman'].includes(item.form)?'seat':
      ['coffee','diningTable','island','cart'].includes(item.form)?'table':
      ['fridge','stove','microwave','shelf','screen','mirror','coat','lamp'].includes(item.form)?'cabinet':'soft';
    const category=shape==='seat'?'seating':shape==='table'?'tables':'furniture';
    return {...item,family:item.name,shape,category,furnitureSculpt:true};
  }));
  const previousCatalog=[...legacyCatalog,...addedStorage];
  const homeCatalog=[...previousCatalog,...addedHome];
  const addedElectronics=ELECTRONICS_CATALOG.flatMap(group=>group.items.map((item,index)=>({
    ...item,family:item.name,shape:'device',category:'electronics',tier:item.price>=140?2:item.price>=75?1:0,
    furnitureSculpt:true,compartments:[],motions:[],
  })));
  const electricalCatalog=[...homeCatalog,...addedElectronics];
  const addedArcade=ARCADE_DECOR.flatMap(pack=>pack.items.map(item=>({
    ...item,shape:item.kind==='gameMedia'?'display':'decor',category:item.kind==='gameMedia'?'electronics':'decor',furnitureSculpt:true,
  })));
  const catalog=[...electricalCatalog,...addedArcade];
  function makePools(source){
    return Array.from({length:3},(_,tier)=>{
      const items=source.filter(item=>item.tier===tier);
      return {
        junk:items.filter(item=>item.category==='junk'),
        outer:items.filter(item=>item.category!=='junk'),
        furniture:items.filter(item=>item.shape==='cabinet'),
        bulky:items.filter(item=>['seat','cabinet','table','case'].includes(item.shape)),
        boxes:items.filter(item=>item.shape==='case'&&item.family!=='Jewelry box'),
        byCategory:Object.fromEntries(groups.map(([category])=>[category,items.filter(item=>item.category===category)])),
      };
    });
  }
  const previousPools=makePools(legacyCatalog), storagePools=makePools(previousCatalog), homePools=makePools(homeCatalog), electricPools=makePools(electricalCatalog), decoratedPools=makePools(catalog);
  const moods = [
    ['household','seating','tables','furniture','decor','containers'],
    ['garage','electronics','containers','furniture'],
    ['collectibles','hobby','jewelry','electronics','decor'],
    ['seating','furniture','tables','decor','household'],
  ];
  const key='game2-gates-locker-test-v1';
  const int=(next,min,max)=>min+Math.floor(next()*(max-min+1));
  const choose=(list,next)=>list[int(next,0,list.length-1)];

  function randomFrom(seed, salt) {
    let state=seed|0;
    for (const character of salt) state=Math.imul(state^character.charCodeAt(0),16777619);
    return () => {
      state=(state+0x6d2b79f5)|0;
      let value=Math.imul(state^(state>>>15),1|state);
      value^=value+Math.imul(value^(value>>>7),61|value);
      return ((value^(value>>>14))>>>0)/4294967296;
    };
  }

  // Catalog adapters are evaluated on first opening, after all game scripts have loaded.
  let extended;
  function expandedCatalog(){
    if(extended)return extended;
    const extra=[];
    const packs=[
      ...(typeof INTERACTIVE_LOOT_CATALOG==='undefined'?[]:INTERACTIVE_LOOT_CATALOG),
      ...(typeof PLAYROOM_CATALOG==='undefined'?[]:PLAYROOM_CATALOG),
      ...(typeof GOTHAM_WARDROBE==='undefined'?[]:GOTHAM_WARDROBE),
    ];
    for(const group of packs)for(const entry of group.items){
      const jewel=entry.kind==='jewelry', clothing=entry.kind==='clothing', toy=entry.kind==='toy';
      const size=jewel?[.15,.10,.13]:clothing?[.42,.13,.32]:[.27,.27,.23];
      const definition={...entry,sourcePack:group,normalizeSculpt:true,furnitureSculpt:true,
        family:entry.name,category:jewel?'jewelry':clothing?'household':toy?'hobby':'collectibles',
        shape:jewel?'jewel':clothing?'soft':'display',size,tier:entry.batman?1:0,
        price:jewel?42:clothing?24:18,color:entry.color??'#746174',motions:[],compartments:[]};
      if(entry.shape==='water')definition.furnitureSculpt=false;
      extra.push(definition);
    }
    return extended=[...catalog,...extra];
  }
  function buildLazyUnit(locker,seed){
    const next=randomFrom(seed,locker.label+':layout6');
    const all=expandedCatalog();
    const heavy=d=>['seat','table','cabinet','vehicle'].includes(d.shape)||d.form==='bench';
    const common=all.filter(d=>d.tier===0), casePool=all.filter(d=>d.shape==='case'&&d.size[0]>.35&&!heavy(d));
    const furniture=all.filter(d=>heavy(d)&&d.tier<=1);
    const modeled=all.filter(d=>d.furnitureSculpt&&d.tier<=1&&!heavy(d));
    const density=next(), count=density<.15?int(next,4,8):density<.70?int(next,11,19):int(next,23,35);
    const placed=[];
    function makeItem(definition,id,depth=0){
      const roll=next(), condition=definition.condition|| (roll<.19?'Damaged':roll<.67?'Used':'Good');
      const item={id,definition,condition,price:Math.round(definition.price*({Damaged:.38,Used:.73,Good:1}[condition]??1)),sections:[]};
      if(depth)return item;
      item.sections=(definition.compartments??[]).map((label,index)=>{
        const [w,h,d]=definition.size;
        const candidates=common.filter(e=>!heavy(e)&&!(e.compartments??[]).length&&e.size[0]<=w*.28&&e.size[1]<=h*.26&&e.size[2]<=d*.42);
        const total=candidates.length?(next()<.22?0:int(next,1,3)):0;
        return {id:id+'/'+index,label,children:Array.from({length:total},(_,i)=>makeItem(choose(candidates,next),id+'/'+index+'/'+i,1))};
      });
      return item;
    }
    function floor(definition,id,vehicle=false){
      const [w,h,d]=definition.size,halfW=w/2+.06,halfL=d/2+.06;
      const xMax=locker.width/2-.17-halfW,zMin=.90+halfL,zMax=locker.depth-.22-halfL;
      if(xMax<0||zMax<zMin)return false;
      for(let attempt=0;attempt<100;attempt++){
        const side=next()<.5?-1:1;
        // Leave a center walking lane, except for a vehicle parked in the back.
        const x=vehicle?side*Math.min(xMax,.8):side*(.48+halfW+next()*Math.max(0,xMax-.48-halfW));
        const z=vehicle?zMax:zMin+(zMax-zMin)*(1-next()*next());
        if(Math.abs(x)>xMax||placed.some(p=>!p.support&&Math.abs(p.x-x)<p.halfW+halfW&&Math.abs(p.z-z)<p.halfL+halfL))continue;
        placed.push({...makeItem(definition,id),x,z,halfW,halfL});
        return true;
      }
      return false;
    }
    if(locker.width>=5.5&&next()<(locker.width>=7.5?.10:.045)){
      const car=GOTHAM_RELICS.at(-1).items.find(d=>d.kind==='motorcar');
      if(car)floor({...car,family:car.name,shape:'vehicle',category:'garage',tier:2,price:2400,
        furnitureSculpt:true,heavy:true,motions:[],compartments:[]},'vehicle',true);
    }
    // Big pieces are placed first; all furniture and vehicles must touch the floor.
    for(let i=0;i<(density>.70?4:2);i++)floor(choose(furniture,next),'furniture-'+i);
    for(let i=0;i<3;i++)floor(choose(casePool,next),'case-'+i);
    for(let i=0;i<count;i++){
      const roll=next();
      const pool=roll<.13?casePool:roll<.40?modeled:roll<.66?common:all.filter(d=>d.tier<=1);
      const def=choose(pool,next);
      if(def)floor(def,'item-'+i);
    }
    // Stack only boxes and small items, each within the support's footprint.
    for(const base of [...placed].filter(p=>['case','table','cabinet'].includes(p.definition.shape))){
      if(next()>.69)continue;
      let support=base;
      for(let i=0;i<2;i++){
        const [w,h,d]=support.definition.size, y=(support.y??0)+h;
        const pool=(next()<.73?casePool:common).filter(e=>!heavy(e)&&e.size[0]<=w*.94&&e.size[2]<=d*.94&&y+e.size[1]<1.9);
        if(!pool.length)break;
        const def=choose(pool,next);
        const item={...makeItem(def,base.id+'-stack-'+i),x:base.x,z:base.z,y,
          support:support.id,halfW:def.size[0]/2+.06,halfL:def.size[2]/2+.06};
        placed.push(item);support=item;
        if(next()<.35)break;
      }
    }
    // Keep antiques and legendary finds rare, and retain collectible cards.
    const chance=next();
    if(chance<.08){
      const rare=relics.filter(d=>d.tier===(chance<.009?4:3));
      const def=choose(rare,next);
      if(def)floor(def,'gotham-relic');
    }
    if(next()<.47){
      const sections=placed.flatMap(item=>item.sections).filter(s=>s.children.length<3);
      const card=CUTIE_CARDS.roll(next);
      if(sections.length){
        const section=choose(sections,next);
        section.children.push({id:section.id+'/card',definition:card,condition:'Good',price:0,sections:[]});
      }else floor(card,'loose-card');
    }
    return placed;
  }

  const owners=[['Toymaker','toy','plush'],['Collector','figure','jewelry'],['Arcade owner','gameMedia','electronic'],['Boutique owner','clothing','jewelry']];
  function profile(locker,seed){return choose(owners,randomFrom(seed,locker.label+':tenant'));}
  function buildClutteredUnit(locker,seed,themed=false,bonus=false){
    const owner=profile(locker,seed);
    const next=randomFrom(seed,locker.label+':layout7');
    const all=expandedCatalog().map(d=>d.sourcePack?{...d,size:d.kind==='plush'?[.34,.39,.31]:d.kind==='figure'?[.22,.35,.18]:d.kind==='jewelry'?[.13,.07,.11]:d.size}:d);
    const heavy=d=>['seat','table','cabinet','vehicle'].includes(d.shape)||d.form==='bench';
    const common=all.filter(d=>d.tier===0), casePool=all.filter(d=>d.shape==='case'&&d.furnitureSculpt&&d.size[0]>.35&&!heavy(d));
    const furniture=all.filter(d=>heavy(d)&&d.furnitureSculpt&&d.tier<=1);
    const modeled=all.filter(d=>d.furnitureSculpt&&d.tier<=2&&!heavy(d)&&d.shape!=='case');
    const used=new Set(); const pick=pool=>{const unique=pool.filter(d=>!used.has(d.family??d.id));return choose(unique.length?unique:pool,next);};
    const density=next(), count=density<.12?int(next,4,7):density<.40?int(next,14,23):int(next,28,39)+(locker.width>=7.5?5:0);
    const placed=[];
    function makeItem(definition,id,depth=0){
      const roll=next(), condition=definition.condition|| (roll<.19?'Damaged':roll<.67?'Used':'Good');
      const item={id,definition,condition,price:Math.round(definition.price*({Damaged:.38,Used:.73,Good:1}[condition]??1)),sections:[]};
      if(depth)return item;
      item.sections=(definition.compartments??[]).map((label,index)=>{
        const [w,h,d]=definition.size;
        const candidates=modeled.filter(e=>!heavy(e)&&!(e.compartments??[]).length&&e.size[0]<=w*.28&&e.size[1]<=h*.26&&e.size[2]<=d*.42);
        const total=candidates.length?(next()<.22?0:int(next,1,3)):0;
        return {id:id+'/'+index,label,children:Array.from({length:total},(_,i)=>makeItem(pick(candidates),id+'/'+index+'/'+i,1))};
      });
      return item;
    }
    function floor(definition,id,vehicle=false){
      if(!definition)return false;
      const [w,h,d]=definition.size,yaw=vehicle?0:(next()-.5)*(heavy(definition)?.52:1.25),c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw)),halfW=(w*c+d*s)/2+.025,halfL=(w*s+d*c)/2+.025;
      const xMax=locker.width/2-.17-halfW,zMin=.72+halfL,zMax=locker.depth-.22-halfL;
      if(xMax<0||zMax<zMin)return false;
      for(let attempt=0;attempt<100;attempt++){
        const side=next()<.5?-1:1;
        // Leave a center walking lane, except for a vehicle parked in the back.
        const x=vehicle?side*Math.min(xMax,.8):side*(.49+halfW+next()*Math.max(0,xMax-.49-halfW));
        const z=vehicle?zMax:zMin+(zMax-zMin)*(1-next()*next());
        if(Math.abs(x)>xMax||placed.some(p=>!p.support&&Math.abs(p.x-x)<p.halfW+halfW&&Math.abs(p.z-z)<p.halfL+halfL))continue;
        placed.push({...makeItem(definition,id),x,z,halfW,halfL,yaw});used.add(definition.family??definition.id);
        return true;
      }
      return false;
    }
    if(locker.width>=5.5&&next()<(locker.width>=7.5?.10:.045)){
      const car=GOTHAM_RELICS.at(-1).items.find(d=>d.kind==='motorcar');
      if(car)floor({...car,family:car.name,shape:'vehicle',category:'garage',tier:2,price:2400,
        furnitureSculpt:true,heavy:true,motions:[],compartments:[]},'vehicle',true);
    }
    // Big pieces are placed first; all furniture and vehicles must touch the floor.
    for(let i=0;i<(density>.40?4:density<.12?1:2);i++)floor(pick(furniture),'furniture-'+i);
    for(let i=0;i<(density>.4?5:density<.12?1:3);i++)floor(pick(casePool),'case-'+i);
    for(let i=0;i<count;i++){
      const roll=next();
      const groups=['plush','figure','toy','jewelry','clothing','electronic','gameMedia'];
      const kind=themed&&i%3!==2?owner[1+i%2]:groups[i%groups.length];const tierRoll=next(),tier=tierRoll<.025?2:tierRoll<.22?1:0;
      const category=modeled.filter(d=>d.kind===kind&&d.tier===tier);const general=modeled.filter(d=>d.tier===tier);
      const pool=roll<.11?casePool:roll<.18?common.filter(d=>!heavy(d)&&!d.furnitureSculpt&&d.category==='junk'):category.length?category:general.length?general:modeled;
      const def=pick(pool);
      if(def)floor(def,'item-'+i);
    }
    // Stack only boxes and small items, each within the support's footprint.
    for(const base of [...placed].filter(p=>['case','table','cabinet'].includes(p.definition.shape))){
      if(next()>(density>.4?.90:.49))continue;
      let support=base;
      for(let i=0;i<(density>.4?3:1);i++){
        const [w,h,d]=support.definition.size, y=(support.y??0)+h;
        const pool=(next()<.48?casePool:modeled).filter(e=>!heavy(e)&&e.size[0]<=w*.94&&e.size[2]<=d*.94&&y+e.size[1]<1.9);
        if(!pool.length)break;
        const def=pick(pool);
        const item={...makeItem(def,base.id+'-stack-'+i),x:base.x,z:base.z,y,yaw:support.yaw??0,
          support:support.id,halfW:def.size[0]/2+.06,halfL:def.size[2]/2+.06};
        placed.push(item);used.add(def.family??def.id);support=item;
        if(next()<.35)break;
      }
    }
    // Keep antiques and legendary finds rare, and retain collectible cards.
    const chance=next();
    if(chance<.08){
      const rare=relics.filter(d=>d.tier===(chance<.009?4:3));
      const def=choose(rare,next);
      if(def)floor(def,'gotham-relic');
    }
    if(next()<.47){
      const sections=placed.flatMap(item=>item.sections).filter(s=>s.children.length<3);
      const card=CUTIE_CARDS.roll(next);
      if(sections.length){
        const section=choose(sections,next);
        section.children.push({id:section.id+'/card',definition:card,condition:'Good',price:0,sections:[]});
      }else floor(card,'loose-card');
    }
    if(bonus&&next()<.22){
      const slots=placed.flatMap(p=>p.sections).filter(q=>q.children.length<3),gems=modeled.filter(d=>d.kind==='jewelry');
      if(slots.length&&gems.length){const q=choose(slots,next),gem=choose(gems,next),price=int(next,28,95)*10;
      q.children.push({id:q.id+'/gem',definition:{...gem,name:'Estate heirloom · '+gem.name,price},condition:'Good',price,sections:[],jackpot:true});}
    }
    return placed;
  }

  function buildUnit(locker, seed, version) {
    if(version>=7)return buildClutteredUnit(locker,seed,version>=8,version>=9);
    if(version>=6)return buildLazyUnit(locker,seed);
    const hasStorage=version>=1;
    const pools=version>=4?decoratedPools:version>=3?electricPools:version>=2?homePools:hasStorage?storagePools:previousPools;
    const itemCatalog=version>=4?catalog:version>=3?electricalCatalog:version>=2?homeCatalog:hasStorage?previousCatalog:legacyCatalog;
    const next=randomFrom(seed,locker.label);
    const mood=choose(moods,next);
    const cleaner=next()<.09;
    const junkChance=cleaner?.11:.53+next()*.21;
    const density=next();
    const count=density<.24?int(next,4,8):density<.76?int(next,10,17):int(next,20,32);
    const placed=[];
    const makeItem=(definition,id,depth)=>{
      const condition=next()<.21?'Damaged':next()<.48?'Used':'Good';
      const item={id,definition,condition,price:Math.round(definition.price*({Damaged:.38,Used:.73,Good:1}[condition])),sections:[]};
      if(depth>=2)return item;
      item.sections=definition.compartments.map((label,index)=>{
        const tiny=definition.family==='Jewelry box';
        const inside=itemCatalog.filter(entry=>entry.size[0]<(tiny?.14:definition.size[0]*.78)&&
          entry.size[1]<(tiny?.10:definition.motions?.[index]==='door'?definition.size[1]*.39:definition.shape==='cabinet'?.23:definition.size[1]*.74)&&
          entry.size[2]<(tiny?.13:definition.size[2]*.76)&&
          (depth===0||!entry.compartments.length));
        const tier=next()<.022?2:next()<.14?1:0;
        const candidates=inside.filter(entry=>entry.tier===tier);
        const total=int(next,0,tiny?2:3);
        const children=candidates.length?Array.from({length:total},(_,i)=>
          makeItem(choose(candidates,next),id+'/'+index+'/'+i,depth+1)):[];
        return {id:id+'/'+index,label,children};
      });
      return item;
    };

    for(let index=0;index<count;index++){
      const luck=next();
      const pool=pools[luck<.018?2:luck<.105?1:0];
      const choices=index===0?(next()<.48?pool.furniture:pool.boxes):
        density>.76&&index%5===1?pool.bulky:
        next()<junkChance?pool.junk:next()<.76?pool.byCategory[choose(mood,next)]:pool.outer;
      const storageShelf=hasStorage&&index===0&&next()<.72?addedStorage.filter(item=>item.tier<=1):null;
      const homeSelection=version>=2&&index%6===2&&next()<.55?addedHome.filter(entry=>entry.tier<=1):null;
      const electronicSelection=version>=3&&index%7===3&&next()<.68?addedElectronics.filter(item=>item.tier<=1):null;
      const decorSelection=version>=4&&index%7===4&&next()<.62?addedArcade:null;
      const definition=choose(decorSelection??electronicSelection??homeSelection??storageShelf??choices,next);
      const [width,,length]=definition.size;
      const padding=.048;
      const halfW=width/2+padding, halfL=length/2+padding;
      for(let attempt=0;attempt<90;attempt++){
        const offset=halfW+next()*Math.max(0,locker.width/2-.22-.55-2*halfW);
        const x=(next()<.5?-1:1)*(.55+offset);
        const depthMin=1.20+halfL, depthMax=locker.depth-.25-halfL;
        const z=depthMin+(depthMax-depthMin)*(1-next()*next());
        if(Math.abs(x)+halfW>locker.width/2-.13)continue;
        if(placed.some(other=>Math.abs(x-other.x)<halfW+other.halfW&&Math.abs(z-other.z)<halfL+other.halfL))continue;
        placed.push({...makeItem(definition,String(index),0),x,z,halfW,halfL});
        break;
      }
    }
    if(density>.76){
      const stackable=placed.filter(item=>['case','table'].includes(item.definition.shape)).slice(0,6);
      for(const [index,base] of stackable.entries()){
        const pile=pools[0].byCategory.household.filter(entry=>entry.size[0]<base.definition.size[0]&&
          entry.size[2]<base.definition.size[2]);
        if(pile.length){
          placed.push({...makeItem(choose(pile,next),'stack-'+index,0),x:base.x,z:base.z,
            y:base.definition.size[1],support:base.id});
        }
      }
    }
    // A separate per-locker roll leaves earlier save layouts and card draws stable.
    if(version>=5){
      const relicRoll=randomFrom(seed,locker.label+':gotham-relics');
      const chance=relicRoll();
      if(chance<.08){
        const tier=chance<.009?4:3;
        const definition=choose(relics.filter(item=>item.tier===tier),relicRoll);
        const [width,height,length]=definition.size;
        const artifact={id:'gotham-relic',definition,condition:definition.condition,price:definition.price,sections:[]};
        const containers=placed.flatMap(item=>item.sections.map((section,index)=>({item,section,index})))
          .filter(({item,section,index})=>{
            const [w,h,d]=item.definition.size;
            const drawer=item.definition.motions?.[index]==='slide'||item.definition.shape==='cabinet'&&!item.definition.motions;
            return section.children.length<3&&width<w*.53&&length<d*.50&&height<(drawer?Math.min(.14,h*.20):h*.42);
          });
        if(containers.length&&relicRoll()<.79){
          const {section}=choose(containers,relicRoll);
          section.children.push({...artifact,id:section.id+'/gotham-relic'});
        }else{
          const halfW=width/2+.032,halfL=length/2+.032;
          for(let attempt=0;attempt<60;attempt++){
            const side=relicRoll()<.5?-1:1;
            const x=side*(.64+halfW+relicRoll()*Math.max(0,locker.width/2-.84-2*halfW));
            const z=1.23+halfL+relicRoll()*(locker.depth-1.51-2*halfL);
            if(Math.abs(x)+halfW>locker.width/2-.12)continue;
            if(placed.some(other=>Math.abs(x-other.x)<halfW+(other.halfW??.19)&&Math.abs(z-other.z)<halfL+(other.halfL??.18)))continue;
            placed.push({...artifact,x,z,halfW,halfL});
            break;
          }
        }
      }
    }
    // Independent random stream keeps previously opened lockers and their saves stable.
    const cards=randomFrom(seed,locker.label+':cutie');
    const cardCache=cards();
    const makeCard=(id)=>({id,definition:CUTIE_CARDS.roll(cards),condition:'Good',price:0,sections:[]});
    if(cardCache>=.53&&placed.length){
      const rootItems=[...placed];
      const drawers=rootItems.flatMap(item=>item.sections.map(section=>({item,section})));
      const count=int(cards,1,cardCache>.88?5:2);
      if(drawers.length&&cards()<.83){
        const target=choose(drawers,cards).section;
        const total=cardCache>.88?6:count;
        for(let n=0;n<total;n++)target.children.push(makeCard(target.id+'/card-'+n));
      }else{
        const slot=choose(rootItems,cards);
        const stack=['case','table'].includes(slot.definition.shape);
        for(let n=0;n<count;n++){
          const x=slot.x+(stack?0:-Math.sign(slot.x)*slot.halfW)+(n-(count-1)/2)*.085;
          const z=slot.z+(stack?0:slot.halfL+.11)+Math.sin(n*2)*.046;
          placed.push({...makeCard('loose-cutie-'+n),x,z,y:stack?slot.definition.size[1]+.009*n:.003+n*.002,
            halfW:.045,halfL:.063,support:stack?slot.id:undefined});
        }
      }
    }
    return placed;
  }

  function start(lockers, storage) {
    const labels=lockers.map(locker=>locker.label);
    let saved;
    try { saved=JSON.parse(storage?.getItem(key)); } catch {}
    function newDay(day){
      const seed=Math.floor(Math.random()*4294967296),next=randomFrom(seed,'sale');
      function sample(pool,n){
        const copy=pool.slice(),out=[];
        while(copy.length&&out.length<n)out.push(copy.splice(int(next,0,copy.length-1),1)[0]);
        return out;
      }
      const selected=sample(labels,int(next,3,6));
      for(let j=1;j<selected.length;j++){
        const prev=lockers.find(l=>l.label===selected[j-1]);
        const far=selected.findIndex((id,k)=>{const l=lockers.find(l=>l.label===id);return k>=j&&Math.hypot(l.x-prev.x,l.z-prev.z)>15;});
        if(far>j)[selected[j],selected[far]]=[selected[far],selected[j]];
      }
      const guests=sample(['Kit','Vera','Otis','June','Rook','Nell','Sol','Max'],int(next,3,5))
        .map(name=>({name,cash:int(next,24,45)*10,favorite:int(next,0,3),nerve:int(next,55,120)}));
      return {day,seed,selected,guests,auction:1,units:{},sales:{},active:null,cash:500,storageVersion:8,totals:{items:0,value:0}};
    }
    let state=saved?.auction===1&&saved.selected.every(label=>labels.includes(label))?saved:newDay(1);
    state.cargo??=[];state.books??={};state.serial??=0;
    const freight={label:'@truck',x:0,z:0,face:1,open:false,lift:0,width:0,depth:0};
    for(const [label,sale] of Object.entries(state.sales))if(sale.winner==='You')state.books[state.day+'/'+label]??={cost:sale.price,revenue:0};
    const cache=new Map();
    function persist(){ try { storage?.setItem(key,JSON.stringify(state,(k,v)=>k==='electronicProp'?undefined:v)); } catch {} }
    persist();
    function available(locker){ return state.selected.includes(locker.label); }
    function data(locker){if(locker===freight)return state.units[freight.label]?.items??[];
      if(!state.units[locker.label])return null;
      if(!cache.has(locker.label))cache.set(locker.label,buildUnit(locker,state.seed,state.units[locker.label].version??state.storageVersion??0));
      return cache.get(locker.label);
    }
    function open(locker){
      if(!available(locker)||(!owned(locker)&&state.active!==locker.label))return null;
      if(!state.units[locker.label]){
        state.units[locker.label]={searched:[],taken:[],version:9};
        persist();
      }
      return data(locker);
    }
    function taken(locker,id){ return state.units[locker.label]?.taken.includes(id)??false; }
    function moved(locker,id){return state.units[locker.label]?.positions?.[id];}
    function hasMoved(locker,x,z,range=24){
      return Object.values(state.units[locker.label]?.positions??{}).some(p=>Math.hypot(x-p.x,z-p.z)<range);
    }
    function move(locker,id,position){
      if(!owned(locker))return false;
      const unit=state.units[locker.label];
      if(!unit||taken(locker,id))return;
      (unit.positions??={})[id]=position;
      persist();
    }
    function searched(locker,id){ return state.units[locker.label]?.searched.includes(id)??false; }
    function search(locker,section){
      if(!owned(locker))return false;
      const unit=state.units[locker.label];
      if(!unit||searched(locker,section.id))return;
      unit.searched.push(section.id);
      persist();
    }
    function collect(locker,item){
      if(!owned(locker))return false;
      const unit=state.units[locker.label];
      if(!unit||taken(locker,item.id)||data(locker).some(other=>other.support===item.id&&!taken(locker,other.id)&&!moved(locker,other.id))||item.sections.some(section=>
        !searched(locker,section.id)||section.children.some(child=>!taken(locker,child.id))))return false;
      unit.taken.push(item.id);
      if(item.definition.kind==='cutieCard'){
        CUTIE_CARDS.collect(item.definition,[state.day,state.seed,locker.label,item.id].join('/'));
      }else if(item.definition.kind==='gameMedia')unlockGame(item.definition);
      else{state.totals.items++;state.totals.value+=item.price;}
      persist();
      return true;
    }
    function nextDay(){
      const totals=state.totals;
      state={...newDay(state.day+1),totals,cargo:state.cargo,books:state.books,serial:state.serial};
      cache.clear();
      persist();
    }
    function owned(l){return l===freight||state.sales[l.label]?.winner==='You';}
    function lot(l){
      const sale=state.sales[l.label];
      return {status:!available(l)?'Locked':sale?.winner?(owned(l)?'Yours':'Sold'):state.active===l.label?'Live':'For bid',
        owner:profile(l,state.seed)[0],price:sale?.price??0,leader:sale?.winner??sale?.leader,
        bid:(sale?.price??10)+10,cash:state.cash};
    }
    function begin(l){
      if(l!==current()||state.active||lot(l).status!=='For bid')return false;
      state.active=l.label;
      const leader=state.guests.find(g=>g.cash>=10)?.name;
      state.sales[l.label]={price:leader?10:0,leader};
      persist();return true;
    }
    function current(){
      if(state.active)return lockers.find(l=>l.label===state.active);
      const id=state.selected.find(k=>!state.sales[k]?.winner);
      return lockers.find(l=>l.label===id);
    }
    function bid(l,action='raise'){
      if(state.active!==l.label)return 'locked';
      const sale=state.sales[l.label],ask=sale.price+10;
      if(action==='close'){
        sale.winner=sale.leader||'Unsold';
        if(sale.winner==='You'){
          state.cash-=sale.price;state.books[state.day+'/'+l.label]={cost:sale.price,revenue:0};
        }else{
          const buyer=state.guests.find(g=>g.name===sale.winner);
          if(buyer)buyer.cash-=sale.price;
        }
        state.active=null;persist();return sale.winner==='You'?'won':'lost';
      }
      if(action==='raise'){
        if(sale.leader==='You'||state.cash<ask)return 'blocked';
        sale.leader='You';sale.price=ask;persist();return 'raised';
      }
      if(action!=='rival'||sale.leader!=='You')return 'wait';
      const theme=owners.indexOf(profile(l,state.seed));
      const appraisal=Math.min(85,Math.floor(data(l).reduce((sum,it)=>sum+Math.min(140,it.price||0),0)/16));
      const rivals=state.guests.filter(g=>g.cash>=ask).map(g=>{
        const n=randomFrom(state.seed,l.label+':'+g.name);
        return {g,limit:g.nerve+appraisal+int(n,-45,15)+(g.favorite===theme?40:0)};
      });
      const willing=rivals.filter(r=>r.limit>=ask);
      let challenger=willing.length?choose(willing,randomFrom(state.seed,l.label+ask)):null;
      if(!challenger&&!sale.bluff){
        challenger=rivals.find(r=>r.limit>=ask-20&&randomFrom(state.seed,l.label+':feint:'+r.g.name)()<.38);
        if(challenger)sale.bluff=true;
      }
      if(!challenger)return 'wait';
      sale.leader=challenger.g.name;sale.price=ask;persist();return 'counter';
    }
    function pack(l,item){
      if(!owned(l)||taken(l,item.id)||state.cargo.length>=40)return false;
      const originLot=item.originLot??state.day+'/'+l.label;
      state.books[originLot]??={cost:state.sales[l.label]?.price??0,revenue:0};
      function copy(e){
        const id='cargo-'+(++state.serial);
        return {id,originLot,definition:e.definition,price:e.price,condition:e.condition,jackpot:e.jackpot,
        sections:e.sections.map((s,j)=>({id:id+'/'+j,label:s.label,children:s.children.filter(c=>!taken(l,c.id)&&!moved(l,c.id)).map(copy)}))};
      }
      state.cargo.push(copy(item));const unit=state.units[l.label];unit.taken.push(item.id);if(unit.positions)delete unit.positions[item.id];
      persist();return true;
    }
    function unpack(id,pos){
      const j=state.cargo.findIndex(e=>e.id===id);if(j<0)return null;
      const [item]=state.cargo.splice(j,1),u=state.units[freight.label]??={items:[],positions:{},taken:[],searched:[]};
      u.items.push(item);u.positions[id]=pos;persist();return item;
    }
    function offer(e){return Math.round(.85*(e.price||0))+e.sections.reduce((n,s)=>n+s.children.reduce((v,c)=>v+offer(c),0),0);}
    function sell(id){
      const j=state.cargo.findIndex(e=>e.id===id);if(j<0)return false;
      const [item]=state.cargo.splice(j,1),value=offer(item);
      state.cash+=value;state.books[item.originLot].revenue+=value;persist();return true;
    }
    function report(){return Object.entries(state.books).map(([key,b])=>({key,...b,net:b.revenue-b.cost}));}
    function bonus(amount){state.cash=(state.cash??500)+amount;persist();}
    return {current,lot,bid,begin,owned,freight,pack,unpack,sell,offer,report,get cargo(){return state.cargo;},get active(){return state.active;},get guests(){return state.guests;},get cash(){return state.cash;},bonus,available,data,open,opened:locker=>!!state.units[locker.label],forget:locker=>cache.delete(locker.label),taken,searched,search,collect,nextDay,moved,hasMoved,move,
      get day(){return state.day;},get count(){return state.selected.length;},get totals(){return state.totals;}};
  }

  return {catalog:[...catalog,...relics,...CUTIE_CARDS.variants], rarityNames, start};
})();

function isLockerFurniture(item){
  const def=item.definition;
  return !['gameMedia','cutieCard'].includes(def.kind)&&(def.furnitureSculpt||['seat','table','cabinet'].includes(def.shape)||def.family==='Floor lamp');
}

function createGatesLootProps(B, scene, root, lockers, loot) {
  lockers=[...lockers,loot.freight];
  let carried=null;
  const electronics=createElectronics(B,scene);
  const shut=new Set();
  function setPosition(visual,position){
    visual.node.parent=root;
    visual.node.rotation.set(0,position.yaw,0);
    visual.node.position.set(position.x,position.y,position.z);
    if(visual.rug)setFurnitureRug(visual.node,!!position.flat);
  }
  const units=new Map(), paints=new Map(), tossing=new Map();
  const dark='#262631', brass='#ceaa61', tape='#c5b797', screen='#477c84';
  function paint(hex){
    if(!paints.has(hex)){
      const material=new B.StandardMaterial('locker prop '+hex,scene);
      material.diffuseColor=B.Color3.FromHexString(hex);
      material.specularColor.set(.095,.095,.095);
      paints.set(hex,material);
    }
    return paints.get(hex);
  }
  function prop(item,parent){
    if(item.definition.kind==='cutieCard'){
      const angle=([...item.id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%31-15)*.025;
      return {node:CUTIE_CARDS.model(B,scene,item.definition,parent,angle),openings:[],drawers:[]};
    }
    const {shape,family,size,color,themed,tier}=item.definition;
    const [w,h,d]=size;
    const node=new B.TransformNode(item.definition.name,scene);
    node.parent=parent;
    const openings=[],drawers=[];
    const worldRug=!!item.definition.rug;
    function place(mesh, x,y,z,hex){
      mesh.parent=node;
      mesh.position.set(x*w,y*h,z*d);
      const faded=item.condition==='Damaged'?.32:item.condition==='Used'?.14:0;
      const finish=faded?B.Color3.Lerp(B.Color3.FromHexString(hex),B.Color3.FromHexString('#6d6258'),faded).toHexString():hex;
      mesh.material=paint(finish);
      mesh.isPickable=false;
      return mesh;
    }
    function box(x,y,z,a,b,c,hex=color){
      return place(B.MeshBuilder.CreateBox(shape,{width:a*w,height:b*h,depth:c*d},scene),x,y,z,hex);
    }
    function round(x,y,z,a,b,hex=color,top=a){
      return place(B.MeshBuilder.CreateCylinder(shape,{diameterBottom:a*w,diameterTop:top*w,height:b*h,tessellation:8},scene),x,y,z,hex);
    }
    function legs(height){
      for(const x of [-.38,.38])for(const z of [-.36,.36])box(x,height/2,z,.13,height,.15,dark);
    }
    if(item.definition.furnitureSculpt){
      const fallback=prop({...item,definition:{...item.definition,furnitureSculpt:false,color:item.definition.color??'#746174'}},node);
      let real=null;
      const opened=item.definition.motions.map(()=>false);
      item.definition.motions.forEach((_,i)=>openings.push(open=>{
        opened[i]=open;
        if(real)real[i]?.(open,true);else fallback.openings[i]?.(open);
      }));
      const ready=storageFurnitureClone(B,scene,node,item.definition).then(controller=>{
        if(!controller||node.isDisposed())return;
        real=controller;
        for(const [index,motion] of controller.entries())drawers[index]=motion.drawer;
        fallback.node.dispose();
        if(worldRug)setFurnitureRug(node,!!node.metadata?.rugFlat);
        if(item.definition.kind==='electronic'){
          item.electronicProp={...item.definition,anchor:node,condition:item.condition};
          electronics.prepare(item.electronicProp);
        }
        opened.forEach((open,i)=>real[i]?.(open));
        for(const unit of units.values())if(unit.props.some(entry=>entry.item===item))refresh(unit.locker);
      }).catch(error=>console.warn('Storage art could not load',item.definition.id,error));
      return {node,openings,drawers,ready,rug:worldRug,step:dt=>real?real.forEach(motion=>motion.step?.(dt)):fallback.step?.(dt),compartments:()=>real??fallback.compartments?.()};
    }
    if(['plush','figure','toy'].includes(item.definition.kind)&&shape==='display'){
      function sphere(x,y,z,a,b,c,hex=color){const mesh=place(B.MeshBuilder.CreateSphere('rounded placeholder',{diameter:1,segments:8},scene),x,y,z,hex);mesh.scaling.set(w*a,h*b,d*c);return mesh;}
      sphere(0,.38,0,.61,.62,.67);sphere(0,.78,0,.76,.44,.72);
      for(const sign of [-1,1]){sphere(sign*.33,.49,0,.24,.40,.40);sphere(sign*.20,.12,.05,.29,.24,.44);sphere(sign*.22,.85,.28,.08,.09,.08,dark);}
    }else if(shape==='cabinet'){
      box(-.464,.50,0,.072,.94,.98);box(.464,.50,0,.072,.94,.98);
      box(0,.50,-.45,.86,.94,.08,dark);box(0,.06,0,.89,.12,.98);
      box(0,.96,0,1.04,.08,1.04,tier?brass:dark);
      for(let index=0;index<3;index++){
        const y=(.765-index*.267)*h;
        const drawer=new B.TransformNode('Working drawer '+index,scene);drawer.parent=node;drawer.position.y=y;
        const parts=[
          box(0,0,.45,.86,.235,.062),
          box(0,-.10,.085,.80,.029,.76,dark),
          box(-.395,0,.075,.039,.212,.72),
          box(.395,0,.075,.039,.212,.72),
          box(0,0,-.29,.78,.205,.039),
          box(0,.004,.506,.26,.045,.057,brass),
        ];
        for(const mesh of parts)mesh.parent=drawer;
        let amount=0,target=0;
        const open=value=>{target=Number(value);};
        open.meshes=parts;
        open.step=dt=>{
          if(amount===target)return;
          amount=target>amount?Math.min(target,amount+dt*4):Math.max(target,amount-dt*4);
          drawer.position.z=d*.66*amount*amount*(3-2*amount);
        };
        const content=new B.TransformNode('Drawer lining '+index,scene);
        content.parent=drawer;content.position.set(0,-h*.038,d*.09);
        drawers[index]=content;
        openings.push(open);
      }
    }else if(shape==='case'){
      const safe=/safe/i.test(family), carton=family==='Moving carton';
      const trim=carton?tape:dark;
      if(safe){
        box(-.45,.5,0,.10,1,1);box(.45,.5,0,.10,1,1);
        box(0,.06,0,.83,.12,1);box(0,.94,0,.83,.12,1);box(0,.5,-.44,.84,.80,.12);
        const door=box(0,.5,.49,.81,.78,.12,color), knob=box(.22,.51,.57,.12,.13,.10,brass);
        openings.push(open=>{
          door.rotation.y=open?-1.32:0;
          door.position.x=open?-.33*w:0;
          door.position.z=(open?.88:.49)*d;
          knob.position.x=(open?-.38:.22)*w;
          knob.position.z=(open?1.18:.57)*d;
        });
      }else{
        box(0,.08,0,1,.16,1);box(0,.46,-.45,1,.74,.10);box(0,.46,.45,1,.74,.10);
        box(-.45,.46,0,.10,.74,.80);box(.45,.46,0,.10,.74,.80);
        const lid=box(0,.88,0,1.04,.11,1.05,carton?color:trim);
        openings.push(open=>{
          lid.rotation.x=open?-1.02:0;
          lid.position.y=(open?1.23:.88)*h;
          lid.position.z=(open?-.23:0)*d;
        });
        box(0,.74,.51,carton?.65:.20,.13,.035,carton?tape:brass);
      }
    }else if(shape==='seat'){
      const back=!/ottoman|stool/i.test(family);
      legs(.24);
      box(0,.36,.04,.94,.27,.86);
      if(back){
        box(0,.66,-.35,1,.68,.24);
        if(!/dining|folding/i.test(family))for(const x of [-.43,.43])box(x,.52,0,.14,.23,.77);
      }
      box(0,.49,.055,.79,.09,.72,tier?brass:color);
    }else if(shape==='table'){
      legs(.88);box(0,.95,0,1,.10,1);
      if(/bench|island|trolley/i.test(family))box(0,.34,0,.85,.12,.86,dark);
    }else if(shape==='decor'){
      if(/lamp|globe|vase|bust/i.test(family)){
        round(0,.06,0,.68,.11,dark);
        if(/lamp/i.test(family)){round(0,.50,0,.11,.87,brass);round(0,.81,0,1,.34,color,.61);}
        else round(0,.44,0,.72,.69,color,/vase/i.test(family)?.48:.68);
      }else{
        box(0,.50,0,w>h?1:.88,.95,.35,dark);
        box(0,.52,.22,.74,.72,.10,/mirror/i.test(family)?screen:color);
      }
    }else if(shape==='jewel'){
      const ring=place(B.MeshBuilder.CreateTorus('jewelry',{diameter:w*.70,thickness:w*.14,tessellation:12},scene),
        0,.29,0,tier?brass:tape);
      ring.rotation.x=.25;
      box(0,.6,.10,.32,.35,.30,color);
    }else if(shape==='device'){
      if(/camera|projector/i.test(family)){
        box(0,.42,0,.86,.70,.72);
        box(-.27,.83,-.09,.26,.18,.28,dark);
        const lens=round(.12,.45,.42,.51,.24,dark,.57);
        lens.rotation.x=Math.PI/2;
        const glass=round(.12,.45,.57,.33,.05,screen);
        glass.rotation.x=Math.PI/2;
      }else{
        box(0,.42,0,1,.70,1);
        box(0,.52,.49,.78,.44,.06,dark);
        box(-.02,.57,.54,.46,.25,.025,screen);
        box(.31,.49,.54,.07,.09,.025,brass);
      }
    }else if(shape==='display'){
      box(0,.15,0,1,.30,.90,dark);
      if(/figure|robot|diorama|plane|coupe/i.test(family)){
        round(0,.46,0,.58,.45,color,.48);
        box(0,.78,0,.42,.42,.39,color);
      }else{
        box(0,.42,0,.94,.39,.80,color);
        box(0,.47,.42,.66,.16,.04,tier?brass:tape);
      }
    }else if(shape==='tool'){
      box(0,.32,0,.95,.58,.88,color);
      box(0,.68,0,.78,.17,.66,dark);
      box(0,.82,0,.37,.12,.19,brass);
    }else if(shape==='soft'){
      round(0,.34,0, Math.min(.90,d/w),.65,color);
      box(0,.65,0,.64,.23,.66,color);
      box(0,.58,.30,.42,.24,.14,tape);
    }else if(/bucket|hubcap|hose/i.test(family)){
      round(0,.06,0,.75,.12,dark);
      round(0,.40,0,.70,.64,color,.95);
      round(0,.74,0,.98,.06,tape);
      round(0,.79,0,.71,.05,dark);
    }else if(/tarp|carton|tile|doormat/i.test(family)){
      box(-.05,.14,0,.96,.25,.92,color).rotation.y=.16;
      box(.14,.24,-.09,.61,.15,.64,tape).rotation.y=-.27;
    }else{
      const debris=box(-.13,.24,0,.65,.40,.81,color);
      debris.rotation.y=.28;
      box(.26,.35,.04,.36,.55,.58,dark).rotation.z=.38;
    }
    if(themed&&shape!=='jewel'&&shape!=='table'){
      const crest=round(0,.74,.52,.25,.032,brass);
      crest.rotation.x=Math.PI/2;
      const mark=box(0,.74,.56,.19,.075,.026,dark);
      mark.rotation.z=.13;
      for(const x of [-.063,.063])box(x,.77,.57,.058,.107,.021,dark).rotation.z=x<0?-.42:.42;
    }
    return {node,openings,drawers,step:dt=>openings.forEach(motion=>motion.step?.(dt)),compartments:()=>openings};
  }
  function clear(locker){
    const unit=units.get(locker);
    if(!unit)return;
    if(carried?.locker===locker)carried=null;
    for(const {item,visual} of unit.props){
      tossing.delete(visual);
      if(item.electronicProp)electronics.dispose(item.electronicProp);
      item.electronicProp=null;
      for(const {children} of item.sections)for(const child of children){
        if(child.electronicProp)electronics.dispose(child.electronicProp);
        child.electronicProp=null;
      }
      visual.node.dispose();
    }
    unit.node.dispose();
    units.delete(locker);
    loot.forget(locker);
  }
  const sectionKey=(locker,section)=>locker.label+'/'+section.id;
  const isOpen=(locker,section)=>loot.searched(locker,section.id)&&!shut.has(sectionKey(locker,section));
  function placeDrawerContents(entry){
    const {item,visual,revealed}=entry;
    const [w,,d]=item.definition.size;
    let inverse=null;
    for(const [index,section] of item.sections.entries()){
      const drawer=visual.drawers[index];
      if(!drawer||!revealed.size)continue;
      const tray=drawer.computeWorldMatrix(true);
      inverse??=visual.node.computeWorldMatrix(true).clone().invert();
      const toProp=tray.multiply(inverse);
      let ordinary=0,card=0;
      for(const child of section.children){
        const display=revealed.get(child.id);
        const paper=child.definition.kind==='cutieCard';
        const slot=paper?card++:ordinary++;
        if(!display?.isEnabled())continue;
        // The GLB axes can be mirrored. Move with the tray while preserving the prop's upright world frame.
        const x=paper?(slot%3-1)*w*.235:(slot-1)*w*.24;
        const y=paper?-.035+Math.floor(slot/3)*.024:-.045;
        const z=paper?(Math.floor(slot/3)-.5)*d*.24:-.11*d;
        B.Vector3.TransformCoordinatesFromFloatsToRef(x,y,z,toProp,display.position);
        if(paper)display.rotation.set(Math.floor(slot/3)===0?-.09:-.18,(slot%3-1)*.17,0);
      }
    }
  }
  function refresh(locker){
    const unit=units.get(locker);
    if(!unit)return;
    for(const entry of unit.props){
      const {item,visual,revealed}=entry;
      const moving=carried?.item===item;
      visual.compartments?.()?.forEach((motion,index)=>{
        const section=item.sections[index];
        if(section)for(const mesh of motion.meshes??[])mesh.metadata={...mesh.metadata,lockerCompartment:{locker,section}};
      });
      visual.node.setEnabled(!loot.taken(locker,item.id)&&(locker.open||locker.lift>.025||loot.moved(locker,item.id)||moving));
      if(visual.rug){
        visual.node.metadata={rugFlat:!moving&&!!loot.moved(locker,item.id)?.flat};
        setFurnitureRug(visual.node,visual.node.metadata.rugFlat);
      }
      const [w,h,d]=item.definition.size;
      item.sections.forEach((section,index)=>{
        const open=isOpen(locker,section);
        visual.openings[index]?.(open&&!moving);
        if(moving||!open){for(const child of section.children)revealed.get(child.id)?.setEnabled(false);return;}
        section.children.forEach((child,position)=>{
          const existing=revealed.get(child.id);
          if(loot.taken(locker,child.id)||unit.props.some(part=>part.item===child)){
            if(existing&&child.electronicProp){electronics.dispose(child.electronicProp);child.electronicProp=null;}
            existing?.dispose();
            revealed.delete(child.id);
            return;
          }
          if(existing){existing.setEnabled(true);return;}
          const part=prop(child,visual.node);
          const display=part.node;
          display.metadata={...display.metadata,lockerLootVisual:part};
          const [width,height,depth]=child.definition.size;
          const scale=Math.min(1,w*.28/width,h*.26/height,d*.42/depth);
          display.scaling.setAll(scale);
          const drawer=item.definition.motions?item.definition.motions[index]==='slide':item.definition.shape==='cabinet';
          const row=item.definition.furnitureSculpt?Math.max(.15,.76-index*(.62/item.sections.length)):.65-index*.27;
          const card=child.definition.kind==='cutieCard';
          const cardIndex=section.children.slice(0,position).filter(entry=>entry.definition.kind==='cutieCard').length;
          const heightAt=drawer?h*row:h*.16;
          if(card){
            display.position.set((cardIndex%3-1)*w*.21,heightAt+.012+(cardIndex%2)*.002,
              (drawer?d*.62:d*.19)+(Math.floor(cardIndex/3)-.5)*d*.27);
          }else{
            display.position.set((position-1)*w*.27,heightAt,drawer?d*.62:0);
          }
          revealed.set(child.id,display);
        });
      });
      placeDrawerContents(entry);
    }
  }
  function show(locker){
    if(units.has(locker))return units.get(locker).ready;
    const contents=loot.data(locker);
    if(!contents)return;
    const node=new B.TransformNode('contents of '+locker.label,scene);
    node.parent=root;
    node.position.set(locker.x,.027,locker.z);
    function movedContents(items){
      return items.flatMap(item=>item.sections.flatMap(section=>section.children).flatMap(child=>
        [...(loot.moved(locker,child.id)?[child]:[]),...movedContents([child])]));
    }
    const props=[...contents,...movedContents(contents)].filter(item=>!loot.taken(locker,item.id)).map(item=>{
      const visual=prop(item,node);
      const location=loot.moved(locker,item.id);
      if(location)setPosition(visual,location);
      else visual.node.position.set(item.x,item.y??0,-locker.face*item.z);
      if(!location)visual.node.rotation.y+=(locker.face===1?0:Math.PI)+(item.yaw??0)*locker.face;
      return {item,visual,revealed:new Map()};
    });
    const ready=Promise.allSettled(props.map(entry=>entry.visual.ready));
    units.set(locker,{node,props,locker,ready});
    refresh(locker);
    return ready;
  }
  let lootScanAt=-Infinity,lootScanX=Infinity,lootScanZ=Infinity;
  function step(x,z){
    const delta=Math.min(.05,scene.getEngine().getDeltaTime()/1000);
    electronics.step(delta);
    for(const {props} of units.values())for(const entry of props){
      if(!entry.visual.node.isEnabled())continue;
      entry.visual.step?.(delta);
      if(entry.revealed.size)placeDrawerContents(entry);
    }
    for(const [visual,flight] of tossing){
      if(visual.node.isDisposed()){tossing.delete(visual);continue;}
      flight.t=Math.min(1,flight.t+delta/.44);
      const a=flight.t;
      visual.node.position.set(B.Scalar.Lerp(flight.start.x,flight.end.x,a),
        B.Scalar.Lerp(flight.start.y,flight.end.y,a)+Math.sin(a*Math.PI)*.36,
        B.Scalar.Lerp(flight.start.z,flight.end.z,a));
      visual.node.rotation.x=Math.sin(a*Math.PI)*.47;
      if(a===1)tossing.delete(visual);
    }
    const now=performance.now();if(now-lootScanAt<180&&Math.hypot(x-lootScanX,z-lootScanZ)<3)return;lootScanAt=now;lootScanX=x;lootScanZ=z;
    let loaded=0,evicted=0;
    for(const locker of lockers){
      const existing=units.has(locker),radius=existing?30:24;
      const closeEnough=Math.hypot(x-locker.x,z-locker.z)<radius;
      const keep=carried?.locker===locker||loot.hasMoved(locker,x,z,radius);
      if(keep||locker.opening||closeEnough&&(locker.open||locker.lift>.025)){
        if(existing||locker.opening||carried?.locker===locker||loaded++===0)show(locker);
        const unit=units.get(locker);
        const visible=locker.open||locker.lift>.025;
        if(unit&&unit.visible!==visible){unit.visible=visible;refresh(locker);}
      }
      else if(existing&&evicted++===0)clear(locker);
    }
  }
  function blocked(x,z,radius,y){
    for(const [locker,{props}] of units){
      const dx=x-locker.x, dz=(locker.z-z)*locker.face;
      for(const {item} of props){
        if(loot.taken(locker,item.id)||carried?.item===item)continue;
        const moved=loot.moved(locker,item.id);
        if(moved){
          const [w,h,d]=moved.flat?item.definition.laid:item.definition.size;
          if(h<=y-moved.y+.09||y<moved.y-.3)continue;
          const c=Math.cos(moved.yaw),s=Math.sin(moved.yaw);
          const u=x-moved.x,v=z-moved.z;
          if(Math.hypot(Math.max(0,Math.abs(u*c-v*s)-w*.5),Math.max(0,Math.abs(u*s+v*c)-d*.5))<radius)return true;
        }else if((locker.open||locker.lift>.025)&&Math.abs(dx)<locker.width/2+radius&&dz>=0&&dz<locker.depth+radius&&
          (item.y??0)===0&&item.definition.size[1]>y+.09&&
          (()=>{if(item.yaw==null)return Math.hypot(Math.max(0,Math.abs(dx-item.x)-item.halfW),Math.max(0,Math.abs(dz-item.z)-item.halfL))<radius;const c=Math.cos(item.yaw),s=Math.sin(item.yaw),u=dx-item.x,v=dz-item.z;return Math.hypot(Math.max(0,Math.abs(u*c+v*s)-item.definition.size[0]/2),Math.max(0,Math.abs(-u*s+v*c)-item.definition.size[2]/2))<radius;})())return true;
      }
    }
    return false;
  }
  function lift(locker,item){
    if(!loot.owned(locker)||carried||item.definition.kind==='cutieCard'||loot.taken(locker,item.id)||
        loot.data(locker)?.some(other=>other.support===item.id&&!loot.taken(locker,other.id)&&!loot.moved(locker,other.id)))return false;
    show(locker);
    const unit=units.get(locker);
    let entry=unit?.props.find(part=>part.item===item);
    if(!entry&&unit){
      const container=unit.props.find(part=>part.revealed.has(item.id));
      const node=container?.revealed.get(item.id);
      const visual=node?.metadata?.lockerLootVisual;
      if(visual){
        container.revealed.delete(item.id);
        node.setParent(root);node.scaling.setAll(1);
        entry={item,visual,revealed:new Map()};
        unit.props.push(entry);
      }
    }
    if(!entry)return false;
    tossing.delete(entry.visual);
    carried={locker,...entry};
    entry.visual.node.setParent(root);
    refresh(locker);
    return true;
  }
  function loadTruck(){
    if(!carried||!loot.pack(carried.locker,carried.item))return false;
    const {locker,item,visual}=carried;carried=null;
    const unit=units.get(locker);unit.props=unit.props.filter(p=>p.item!==item);
    if(item.electronicProp){electronics.dispose(item.electronicProp);item.electronicProp=null;}
    visual.node.dispose();refresh(locker);return true;
  }
  function unloadTruck(id,pos){
    if(carried)return false;
    const l=loot.freight;if(units.has(l))clear(l);
    const item=loot.unpack(id,pos);return !!item&&lift(l,item);
  }
  function place(position,toss=false){
    if(!carried)return;
    const {locker,item,visual}=carried;
    carried=null;
    const start=toss?visual.node.position.clone():null;
    loot.move(locker,item.id,position);
    setPosition(visual,position);
    if(start)tossing.set(visual,{start,end:position,t:0});
    refresh(locker);
  }
  function nearest(x,z,y){
    let best=1.55, target=null;
    for(const [locker,{props}] of units){
      for(const {item} of props){
        const p=loot.moved(locker,item.id);
        if(!p||loot.taken(locker,item.id)||Math.abs(p.y-y)>.7||item.definition.kind==='cutieCard')continue;
        const distance=Math.hypot(p.x-x,p.z-z);
        if(distance<best){best=distance;target={locker,item,position:p};}
      }
    }
    return target;
  }
  function nearbyLoot(x,z,y,yaw,pitch=0){
    let use=null,pickup=null,cardPickup=null,scan=null;
    const toLockerSpace=root.computeWorldMatrix(true).clone().invert();
    function consider(type,locker,item,node,section=null,index=-1){
      if(!node.isEnabled()||loot.taken(locker,item.id))return;
      if(type==='pickup'&&loot.data(locker)?.some(other=>other.support===item.id&&!loot.taken(locker,other.id)&&!loot.moved(locker,other.id)))return;
      const [w,h,d]=item.definition.size;
      const local=section?new B.Vector3(0,h*Math.max(.2,.79-index*.60/Math.max(1,item.sections.length)),d*.45):new B.Vector3(0,h*.5,0);
      const p=B.Vector3.TransformCoordinates(B.Vector3.TransformCoordinates(local,node.computeWorldMatrix(true)),toLockerSpace);
      const dx=p.x-x,dz=p.z-z,centerDistance=Math.hypot(dx,dz);
      const distance=Math.max(.05,centerDistance-Math.min(w,d)*.45);
      if(distance>1.45||p.y-y>2.15||p.y-y<-.55)return;
      const dot=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(centerDistance,.001);
      if(distance>.39&&dot<.18)return;
      const score=distance-.24*dot+.18*Math.abs(p.y-y-1.1-pitch*centerDistance);
      const match={locker,item,section,score};
      if(type==='use'&&(!use||score<use.score))use=match;
      if(type==='scan'&&(!scan||score<scan.score))scan=match;
      if(type==='pickup'&&(!pickup||score<pickup.score))pickup=match;
      if(type==='pickup'&&item.definition.kind==='cutieCard'&&(!cardPickup||score<cardPickup.score))cardPickup=match;
    }
    function target(locker,item,node){
      consider('scan',locker,item,node);consider('pickup',locker,item,node);
      if(item.sections.length)item.sections.forEach((section,index)=>consider('use',locker,item,node,section,index));
      else if(item.electronicProp||item.definition.rug||item.definition.kind==='gameMedia')consider('use',locker,item,node);
    }
    for(const [locker,{props}] of units){
      if(!loot.owned(locker))continue;
      for(const {item,visual,revealed} of props){
        target(locker,item,visual.node);
        for(const section of item.sections){
          if(!isOpen(locker,section))continue;
          for(const child of section.children){const node=revealed.get(child.id);if(node)target(locker,child,node);}
        }
      }
    }
    if(use&&scan&&use.item!==scan.item&&use.score>scan.score+.30)use=null;
    return {use,pickup,cardPickup,scan};
  }
  function toggleSection(locker,section,open=!isOpen(locker,section)){
    if(!loot.owned(locker))return;
    const key=sectionKey(locker,section);
    if(open){if(!loot.searched(locker,section.id)&&section.children.some(c=>c.jackpot&&!loot.taken(locker,c.id)))window.gameFindNotice?.('Hidden heirloom found! Hold Y to appraise.');loot.search(locker,section);shut.delete(key);}
    else shut.add(key);
    refresh(locker);
  }
  return {show,step,refresh,blocked,lift,place,loadTruck,unloadTruck,nearest,nearbyLoot,toggleSection,isOpen,
    useElectronic(item){if(item.electronicProp)electronics.interact(item.electronicProp);},
    electronicLabel(item){return item.electronicProp?electronics.label(item.electronicProp):item.definition.use;},
    get carried(){return carried;},clearAll:()=>{for(const locker of units.keys())clear(locker);shut.clear();}};
}

