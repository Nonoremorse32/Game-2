/** Preserve the fitting rig and apply Chloe's shared skin palette and expression atlas. */
export function polishChloeLook(glb,atlas){
  const jsonSize=glb.readUInt32LE(12);
  const doc=JSON.parse(glb.toString('utf8',20,20+jsonSize));
  const bin=Buffer.from(glb.subarray(28+jsonSize,28+jsonSize+glb.readUInt32LE(20+jsonSize)));
  const meshes=doc.meshes.flatMap(mesh=>mesh.primitives);
  const find=name=>meshes.find(p=>doc.materials[p.material]?.name===name);
  const head=find('Victoria original full-detail clay sculpt'),body=find('Fitted body skin');
  if(!head||!body)throw Error('Chloe skin and head primitives are missing');
  const accessor=(i,width)=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
    if(a.componentType!==5126)throw Error('Expected floating point Chloe attributes');
    const start=(v.byteOffset??0)+(a.byteOffset??0), stride=v.byteStride??width*4;
    return {count:a.count,
      get:(vertex,component)=>bin.readFloatLE(start+vertex*stride+component*4),
      set:(vertex,component,value)=>bin.writeFloatLE(value,start+vertex*stride+component*4)};
  };
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const smooth=t=>{const x=clamp(t,0,1);return x*x*(3-2*x);};
  const gaussian=(x,y,rx,ry)=>Math.exp(-((x/rx)**2+(y/ry)**2));
  const palette=[.777,.597,.625];
  function faceRelief(x,y){
    const brow=gaussian(Math.abs(x)-.23,y-.35,.22,.11);
    const eye=gaussian(Math.abs(x)-.227,y-.257,.130,.104);
    const cheeks=gaussian(Math.abs(x)-.242,y-.084,.151,.112);
    const nose=gaussian(x,y-.041,.076,.135);
    const smile=gaussian(x,y+.075,.148,.073);
    return .062-.024*(x/.50)**2-.011*((y-.18)/.48)**2
      +.013*brow+.018*eye+.018*cheeks+.033*nose+.010*smile;
  }
  const bodyColor=accessor(body.attributes.COLOR_0,4);
  const bodyPosition=accessor(body.attributes.POSITION,3);
  for(let v=0;v<bodyColor.count;v++){
    const y=bodyPosition.get(v,1);
    const warmth=1-smooth((y-.32)/.20);
    const value=clamp((bodyColor.get(v,0)-.839)*.24,-.042,.027)*warmth;
    bodyColor.set(v,0,palette[0]+value);
    bodyColor.set(v,1,palette[1]+value*.83);
    bodyColor.set(v,2,palette[2]+value*.79-.016*warmth);
  }

  const color=accessor(head.attributes.COLOR_0,4);
  const uv=accessor(head.attributes.TEXCOORD_0,2);
  const pos=accessor(head.attributes.POSITION,3);
  const normal=accessor(head.attributes.NORMAL,3);
  for(let v=0;v<color.count;v++){
    const r=color.get(v,0),g=color.get(v,1),b=color.get(v,2);
    if(!(r>.72&&g>.66&&b>.67&&r-g>.045&&r-g<.13))continue;
    const u=uv.get(v,0),w=uv.get(v,1);
    const visible=u<.97&&w<.97;
    const x=u/.96*1.2-.6,y=.85-w/.96*1.3;
    const upper=visible?gaussian(Math.abs(x)-.225,y-.265,.125,.102):0;
    const cheek=visible?gaussian(Math.abs(x)-.241,y-.098,.113,.102):0;
    color.set(v,0,palette[0]+.012*cheek+.034*upper);
    color.set(v,1,palette[1]+.006*cheek+.046*upper);
    color.set(v,2,palette[2]+.008*cheek+.042*upper);
    if(!visible)continue;
    const chin=gaussian(x,y+.255,.23,.080);
    const nose=gaussian(x,y-.070,.116,.089);
    const smile=gaussian(Math.abs(x)-.137,y+.068,.053,.058);
    const inside=(1-smooth((Math.abs(x)-.31)/.15))*smooth((y+.27)/.12)*(1-smooth((y-.475)/.106));
    const relief=faceRelief(x,y);
    pos.set(v,0,pos.get(v,0)*(1-.036*chin));
    pos.set(v,1,pos.get(v,1)+.0048*chin+.0035*smile);
    pos.set(v,2,pos.get(v,2)+.76*inside*(relief-pos.get(v,2)));
    const [nx,ny,nz]=[0,1,2].map(k=>normal.get(v,k));
    const dx=(faceRelief(x+.003,y)-faceRelief(x-.003,y))/.00204;
    const dy=(faceRelief(x,y+.003)-faceRelief(x,y-.003))/.00204;
    const delta=.87*inside;
    const norm=Math.hypot(dx,dy,1);
    const n=[nx*(1-delta)-dx/norm*delta,ny*(1-delta)-dy/norm*delta,nz*(1-delta)+delta/norm];
    const size=Math.hypot(...n);
    for(let k=0;k<3;k++)normal.set(v,k,n[k]/size);

  }
  const material=doc.materials[head.material];
  material.pbrMetallicRoughness.roughnessFactor=.91;
  const texture=doc.textures[material.pbrMetallicRoughness.baseColorTexture.index];
  const start=(bin.length+3)&~3;
  const end=(start+atlas.length+3)&~3;
  const imageView=doc.bufferViews.push({buffer:0,byteOffset:start,byteLength:atlas.length})-1;
  texture.source=doc.images.push({bufferView:imageView,mimeType:'image/png',name:'Chloe expressive face atlas'})-1;
  doc.extras={...doc.extras,chloeAppearance:'shared pale rose skin and expression atlas .349'};
  doc.buffers[0].byteLength=end;
  const json=Buffer.from(JSON.stringify(doc));
  const padded=(json.length+3)&~3;
  const output=Buffer.alloc(28+padded+end);
  output.writeUInt32LE(0x46546c67,0);output.writeUInt32LE(2,4);output.writeUInt32LE(output.length,8);
  output.writeUInt32LE(padded,12);output.writeUInt32LE(0x4e4f534a,16);
  output.fill(0x20,20,20+padded);json.copy(output,20);
  output.writeUInt32LE(end,20+padded);output.writeUInt32LE(0x004e4942,24+padded);
  bin.copy(output,28+padded);atlas.copy(output,28+padded+start);
  return output;
}
