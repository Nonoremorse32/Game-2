const GAME_GRASS_COLOR='#405b47';
// Original compact pneumatic grapnel design; a real removable item, not a texture on the cabinet.
function makeGameGrapnel(B,scene,parent=null){
  const root=new B.TransformNode('Grappling launcher',scene);root.parent=parent;
  const makeMat=(name,hex,emissive=false)=>{const m=new B.StandardMaterial('Grapnel '+name,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.35,.38,.42);if(emissive)m.emissiveColor=m.diffuseColor.scale(.65);return m;};
  const black=makeMat('blackened metal','#232634'),steel=makeMat('brushed gunmetal','#616977'),gold=makeMat('bronze accents','#ad8646'),blue=makeMat('charge indicator','#54d4ee',true),rubber=makeMat('rubber grip','#161a20');
  function box(n,w,h,d,x,y,z,m,rz=0,rx=0){const p=B.MeshBuilder.CreateBox(n,{width:w,height:h,depth:d},scene);p.parent=root;p.position.set(x,y,z);p.rotation.z=rz;p.rotation.x=rx;p.material=m;p.isPickable=false;return p;}
  function cyl(n,d,h,x,y,z,m,axis='z'){const p=B.MeshBuilder.CreateCylinder(n,{diameter:d,height:h,tessellation:12},scene);p.parent=root;p.position.set(x,y,z);if(axis==='z')p.rotation.x=Math.PI/2;else if(axis==='x')p.rotation.z=Math.PI/2;p.material=m;p.isPickable=false;return p;}
  box('Grapnel receiver',.125,.135,.26,0,.055,.055,black);
  box('Grapnel top rail',.112,.036,.25,0,.143,.05,steel);
  cyl('Cable spool housing',.145,.111,0,.06,-.055,steel,'x');
  for(const side of [-1,1]){cyl('Spool bronze hub',.083,.012,side*.06,.06,-.055,gold,'x');box('Vented side armor',.016,.073,.17,side*.068,.064,.095,steel);for(let j=0;j<3;j++)box('Cooling slot',.018,.011,.025,side*.077,.087,.045+j*.047,black);}
  cyl('Launch barrel',.084,.275,0,.095,.205,steel);cyl('Muzzle collar',.112,.052,0,.095,.356,black);cyl('Muzzle aperture',.058,.013,0,.095,.389,rubber);
  box('Angled pistol grip',.073,.145,.085,0,-.057,-.025,rubber,0,-.27);box('Grip heel',.085,.025,.10,0,-.132,-.044,steel);
  box('Trigger guard bottom',.053,.022,.105,0,-.074,.082,steel);box('Trigger guard front',.053,.075,.025,0,-.034,.139,steel);box('Trigger',.025,.055,.022,0,-.026,.065,gold,0,-.27);
  box('Charge strip',.054,.011,.074,0,.167,.04,blue);
  for(const side of [-1,1]){box('Retractable hook claw',.023,.041,.075,side*.046,.094,.409,steel,0,side*.20);box('Hook tooth',.025,.047,.026,side*.046,.11,.444,gold);}
  return root;
}
// Sign faces share small, reference-counted texture pages. The solid plate is a separate mesh.
const citySignAtlases=new WeakMap();
function citySignFace(B,scene,label,width,height,color='#ffdf95',theme='bronze'){
  let atlas=citySignAtlases.get(scene);
  if(!atlas){
    atlas={pages:[],labels:new Map()};
    citySignAtlases.set(scene,atlas);
    scene.onBeforeRenderObservable.add(()=>{
      for(const page of atlas.pages)if(page.dirty){
        page.texture.update();
        page.dirty=false;
      }
    });
  }
  const key=[label,width,height,color,theme].join('|');
  let entry=atlas.labels.get(key);
  const cellW=256,cellH=64,pageW=1024,pageH=512;
  if(!entry){
    let page=atlas.pages.find(p=>p.free.length);
    if(!page){
      const texture=new B.DynamicTexture('City signage atlas',{width:pageW,height:pageH},scene,false);
      const material=new B.StandardMaterial('One-sided city signs',scene);
      material.diffuseTexture=texture;material.emissiveTexture=texture;
      material.emissiveColor.set(.49,.47,.43);
      material.specularColor.set(0,0,0);
      material.backFaceCulling=true;
      texture.wrapU=B.Texture.CLAMP_ADDRESSMODE;texture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
      page={texture,material,free:Array.from({length:32},(_,i)=>31-i),dirty:false};
      atlas.pages.push(page);
    }
    const slot=page.free.pop(), x=slot%4*cellW,y=Math.floor(slot/4)*cellH;
    const w=248,h=Math.max(17,Math.min(60,Math.round(248*height/width)));
    const a=x+4,b=y+Math.round((64-h)*.50), c=page.texture.getContext();
    const fade=c.createLinearGradient(a,b,a,b+h);
    fade.addColorStop(0,theme==='wayfinding'?'#22444a':'#2c303c');
    fade.addColorStop(1,theme==='wayfinding'?'#132a31':'#171b25');
    c.fillStyle=fade;c.fillRect(a,b,w,h);
    c.lineWidth=1.4;c.strokeStyle=color;c.strokeRect(a+2,b+2,w-4,h-4);
    c.fillStyle='rgba(255,232,184,.18)';c.fillRect(a+5,b+5,w-10,1);
    const font=Math.min(Math.round(h*.64),Math.floor(218/Math.max(1,label.length)*1.68));
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
    c.font='bold '+font+'px '+(theme==='wayfinding'?'sans-serif':'Georgia');
    c.fillText(label,a+w/2,b+h*.52,w-16);
    page.dirty=true;
    entry={slot,page,ref:0,uv:[(a+1)/pageW,1-(b+h-1)/pageH,(a+w-1)/pageW,1-(b+1)/pageH]};
    atlas.labels.set(key,entry);
  }
  const plane=B.MeshBuilder.CreatePlane(label,{width,height,sideOrientation:B.Mesh.FRONTSIDE},scene);
  plane.material=entry.page.material;plane.isPickable=false;
  const uv=plane.getVerticesData(B.VertexBuffer.UVKind), [u1,v1,u2,v2]=entry.uv;
  for(let i=0;i<uv.length;i+=2){
    uv[i]=u1+(u2-u1)*uv[i];
    uv[i+1]=v1+(v2-v1)*uv[i+1];
  }
  plane.setVerticesData(B.VertexBuffer.UVKind,uv);
  entry.ref++;
  plane.onDisposeObservable.add(()=>{
    if(--entry.ref)return;
    entry.page.free.push(entry.slot);
    atlas.labels.delete(key);
    // Keep one reusable page warm and return empty overflow pages to the GPU.
    if(entry.page.free.length===32&&atlas.pages.length>1){
      atlas.pages.splice(atlas.pages.indexOf(entry.page),1);
      entry.page.material.dispose(false,true);
    }
  });
  return plane;
}
// Gotham uses the same metre scale as The Gates. Survey coordinates follow the city map.

// Broad phase for immutable render geometry. The ordinary Babylon frustum test
// still runs on the result. Dynamic meshes are always passed through unchanged.
function installGothamRenderIndex(B,scene){
  const baseline=scene.getActiveMeshCandidates?.bind(scene);
  if(!baseline||new URLSearchParams(location.search).get('spatial')==='0')return {add(){},stats:()=>({enabled:false})};
  const pending=new Set(),entries=new Map(),cells=new Map(),result={data:[],length:0};
  const audit=new URLSearchParams(location.search).get('spatialAudit')==='1';
  let dynamic=[],dirty=true,lastCount=-1,planes=null,frames=0,errors=0,disabled=false,lastCandidates=0;
  const cellSize=64;
  const removed=mesh=>{pending.delete(mesh);const entry=entries.get(mesh);if(entry){entry.meshes.delete(mesh);entries.delete(mesh);if(!entry.meshes.size)cells.delete(entry.key);}dirty=true;};
  scene.onNewMeshAddedObservable?.add(()=>{dirty=true;});
  scene.onMeshRemovedObservable?.add(removed);
  function add(mesh){if(mesh&&!mesh.isDisposed()&&!mesh.infiniteDistance&&!mesh.alwaysSelectAsActiveMesh){pending.add(mesh);dirty=true;}}
  function commit(mesh){
    if(mesh.isDisposed()||entries.has(mesh))return;
    mesh.computeWorldMatrix(true);
    const b=mesh.getBoundingInfo()?.boundingBox,lo=b?.minimumWorld,hi=b?.maximumWorld;
    if(!lo||!hi||![lo.x,lo.y,lo.z,hi.x,hi.y,hi.z].every(Number.isFinite))return;
    const key=Math.floor((lo.x+hi.x)/2/cellSize)+':'+Math.floor((lo.z+hi.z)/2/cellSize);
    let cell=cells.get(key);if(!cell){cell={key,meshes:new Set(),lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};cells.set(key,cell);}
    cell.lo[0]=Math.min(cell.lo[0],lo.x);cell.lo[1]=Math.min(cell.lo[1],lo.y);cell.lo[2]=Math.min(cell.lo[2],lo.z);
    cell.hi[0]=Math.max(cell.hi[0],hi.x);cell.hi[1]=Math.max(cell.hi[1],hi.y);cell.hi[2]=Math.max(cell.hi[2],hi.z);
    cell.meshes.add(mesh);entries.set(mesh,cell);
  }
  function intersects(cell,frustum){
    for(const p of frustum){const n=p.normal;if(n.x*(n.x>=0?cell.hi[0]:cell.lo[0])+n.y*(n.y>=0?cell.hi[1]:cell.lo[1])+n.z*(n.z>=0?cell.hi[2]:cell.lo[2])+p.d<-.5)return false;}
    return true;
  }
  scene.getActiveMeshCandidates=()=>{
    if(disabled||!scene.activeCamera||scene.activeCameras?.length>1)return baseline();
    try{
      // Register in bounded batches; everything not registered remains dynamic.
      if(pending.size){let n=0,changed=false;const limit=Math.min(100,pending.size);for(const m of pending){pending.delete(m);if(!m.isDisposed()){if(m.isEnabled()){commit(m);changed=true;}else pending.add(m);}if(++n>=limit)break;}if(changed)dirty=true;}
      if(dirty||lastCount!==scene.meshes.length){dynamic=scene.meshes.filter(m=>!entries.has(m));lastCount=scene.meshes.length;dirty=false;}
      const matrix=scene.getTransformMatrix();if(!matrix||!B.Frustum?.GetPlanes)return baseline();
      if(planes&&B.Frustum.GetPlanesToRef)B.Frustum.GetPlanesToRef(matrix,planes);else planes=B.Frustum.GetPlanes(matrix);
      if(planes.some(p=>!Number.isFinite(p.d)))return baseline();
      const out=result.data;out.length=0;for(const m of dynamic)out.push(m);
      const check=audit&&++frames%30===0;
      for(const cell of cells.values()){
        if(intersects(cell,planes)){for(const m of cell.meshes)out.push(m);}
        else if(check){for(const m of cell.meshes)if(m.isEnabled()&&m.isVisible&&m.isInFrustum(planes)){errors++;disabled=true;}}
      }
      if(disabled)return baseline();result.length=lastCandidates=out.length;return result;
    }catch(error){disabled=true;console.warn('Static index disabled safely',error);return baseline();}
  };
  return {add,stats:()=>({enabled:!disabled,registered:entries.size,pending:pending.size,cells:cells.size,candidates:lastCandidates,total:scene.meshes.length,errors})};
}

function createGotham(B, scene, origin) {
  const root = new B.TransformNode('Gotham harbor district', scene);
  root.position.x = origin;
  root.setEnabled(false);
  const renderIndex=installGothamRenderIndex(B,scene);window.gameSpatialStats=renderIndex.stats;
  const toCity = (x, z) => [-86 - x, z + 657.4];
  const toWorld = (u, v) => [-86 - u, v - 657.4];
  const main = [[109,366],[168,311],[254,278],[360,268],[429,265],[481,268],
    [566,275],[650,288],[730,310],[844,350],[886,388],[916,443],[904,489],
    [930,538],[906,600],[915,648],[930,695],[892,746],[889,791],[860,835],
    [804,864],[776,901],[706,930],[630,946],[537,959],[492,965],[419,959],
    [347,942],[256,914],[190,881],[145,840],[117,793],[101,744],[80,695],
    [88,644],[84,603],[111,547],[97,499],[83,454]];
  // Keep the bridge landfall fixed while cutting coves and headlands into the coast.
  function manorCoastScale(a){
    const bridgeBuffer=Math.min(1,Math.abs(Math.cos(a))*4+Math.max(0,-Math.sin(a)));
    const cove=(center,width)=>Math.exp(-(1-Math.cos(a-center))/(width*width));
    return 1+.01*Math.cos(a*9)+bridgeBuffer*(.028*Math.sin(a*3+.8)+.017*Math.sin(a*7)
      -.068*cove(3.45,.22)-.056*cove(5.4,.25)+.053*cove(2.65,.28));
  }
  const manor=Array.from({length:144},(_,i)=>{
    const a=i*Math.PI/72,r=manorCoastScale(a);
    return [514+147*Math.cos(a)*r,107+118*Math.sin(a)*r];
  });
  // Surveyed shoreline and summit. The sculpted façade is independent of this terrain.
  const arkham=[[946,508],[953,491],[973,473],[1008,451],[1046,440],[1073,435],[1108,444],
    [1131,442],[1154,456],[1173,485],[1178,511],[1174,538],[1179,570],[1165,596],
    [1138,616],[1105,626],[1072,628],[1042,623],[1011,615],[989,599],[969,577],[954,567],[947,549]];
  const arkhamY=12, arkhamRoadV=534, arkhamRampStart=955, arkhamRampEnd=1011;
  const arkhamClamp=x=>Math.max(0,Math.min(1,x));
  const arkhamEase=x=>{x=arkhamClamp(x);return x*x*(3-2*x);};
  function arkhamRamp(u){
    const run=arkhamRampEnd-arkhamRampStart,t=Math.max(0,Math.min(run,u-arkhamRampStart)),e=6,g=arkhamY/(run-e);
    return t<e?g*t*t/(2*e):t>run-e?arkhamY-g*(run-t)**2/(2*e):g*(t-e/2);
  }
  function arkhamLane(u){
    const t=arkhamClamp((u-arkhamRampStart)/(arkhamRampEnd-arkhamRampStart));
    return arkhamRoadV+8.5*Math.sin(Math.PI*t)**2;
  }
  // Depth samples from the near-facing triangles of the six original cliff GLBs,
  // in archive order 27, 28, 29, 30, 31, 33. Each 96 × 40 strip is sampled along
  // the exposed cliff face with three independently offset longitudinal sections.
  const arkhamFaceDepth=Uint8Array.from(atob('XV1iZ2xta2lnZWRlZ2tubWtqbGtsbm9zd32DiImIiIiJiYmKi4aEhIF+gISHiYqLiISGh4eGhoaGiIqOkpaZnaCel5SRj4yKiY2RlJGPk5aWlJSWlI+JhIF/jo6Ojo6OXV1iZ2xta2lnZWRlZ2tubWtqbGtsbm9zd32DiImIiIiJiYmKi4aEhIF+gISHiYqLiISGh4eGhoaGiIqOkpaZnaCel5SRj4yKiY2RlJGPk5aWlJSWlI+JhIF/jo6Ojo6OX19iZWx1d3VzcXF0eHt1b2tpaWdmaWpscHV7goqMi4uLjIyNjoSBgoF/fX+Bg4aJjIiChYeHhoWFhYeJjZGUmJ2hm5SQjo6MjI6Rk5aUkZSVko+OkJGLhoGAkI+Pj4+PYGBiZWpye4B/fn+Dhn51b2toZmVjZGVnam90e4KNkI+Pjo+QkYV+fn18e3t9foGFiYuGfoaHhoWFhIWGiIyPk5edm5SPjYyLi42PkZSWlpOTj4uJi42OiYSBkJCQkJCQYWFiZGlvd4CJjY6PiH92b2pnZWNhXWFjZWluc3mAipSTkpGSkoV8eXl4eHd5e32Ag4eLhnyFhYWFhIODhIeKjZGWm5WQjYuKiYqMj5GUl5WQjYiFhoeJjIiEkZGRkZGRYmJkZWludHqCjZiYjYN5cWtmZGJgWl9hY2RobXJ3fYaTlpWWlIZ8eHZ2d3V2eHl8gIOGioWChISFhYOCgoSHio2RmJeSjoyLiYmLjZCSlJeSjIeDgoOFh4mJk5KTk5OTZGRmZ2ltcnd9hZCalIl9dGxnZGFfW1pfY2RkaG1yd3yDjZialYh9eHV0dHV0dXd6fH+Dh4qBg4OEhYWCgYKEh4mNk5mUkI6Ni4mLjY+Rk5eZkImDf3+BgoSHlJSUlZWVZmZoaWpscHV7goqTmY2Cd29pZGFeXFddYWRlZWhtcXZ7gYqVlol+eHVzcnR0dHV3enyAhIeHfoODhIWFgoGChIeKjpSXkpCOjYuLjI6Qk5ebmYyFf319f4GElpaWlpeXaGhpbG5vcXR5f4aOl46EfHJrZmJfXFhaX2JkZWZoa3B0eX+Hj4uAeXVzcnJzc3R2d3p8gIOHgoKDg4OEhIKBg4WIi5CWlpOQj46NjY6PkJKVmY+GgX17fH6AmJiYmJmZamprbW9xdHZ5fYSLk4+Ff3ZuaGNhXVpWXWFjZGVnaGpuc3h8g4mCenZ0c3N0dHR1d3h6fYCDhn6EhISEhYWDgoOGiIqMkJSTkY+OjYyLjI2Qk5OKg397e3t9m5ubm5uba2tsbW9xdHd5fIGHj5CGfnlwamRhX1tWWV9hYmRlZ2lrbnJ2en+Ce3d0dHR0dXV2d3h5e36Ag4V7hIWFhYWFg4OEg4KBhYmNj42Mi4mIiImKjZCMhYF9fHt8nJycnZ2dbGxsbnBxdHd6fH+Ei4+HfHdya2VgX1xYVlxgYmNkZmdpa25xdXd8f3x3dXV1dnd3d3h5e31/gYOCeIWFhYSEg4KAf318fYGHi4uKiYeGhYWFh4mMh4OAfnx8nZ2enp6ebGxtbm9xcnR3e36BhYmHe3Fua2ZhXlxYgH12cGloaGhpam1ub3BwbGppamxwdHZ7iJKVl5mbnZ2VjHqDgYGAgH99enh3eXp7goeIiImIhoSCgoSGhoWDgX9+np6enp+fY2NiYWVnaGhpa25wc3Z5cmdeXFtmcn+Jj4yNjY6MiYaDf3l1bmNdWVpfZ250eX+HiImLjY+Rk5WVjIOBhYWEgoB+e3d2dniBj5eYm52fmJCKhoSDg4ODhIR/kpOTk5OTYmJhX19fYGFhY2RmaGptbmNjbXiDjpiXjoiGh4eJi42QkIuFfnl0dHV3eXyBh42Hg4KEhYeJi42Pj4h9hoaFg4GAfn5+gomQmJWSk5WYnJiSjYuJiImJi4V/kZGRkZGRW1tdWVdaXV1bWFhZW11ha3V+iJOcoZ6VjIN/fn6AgoSGiIeLjI2QkpCPjpCTlo6Ff3x8fX6AgoSHi4uDfIeLjIuNjpCSlZmenJOMi4yPk5menpuZmZmXjYN9i4uLi4uLWlpdW1dYXGBjZWdqbXF4gIePlZqeoqOakYmCgICBg4WIiomIiouPk5idoKKjnJKIhIF+fH1/g4aJjI+LgYKKk5yhoqOlpqamoJiRi4uNkZWboaWmpqWckIeCi4uLi4uLWFhbXllWV1tgZmpvcnd9hY2SlpqeoaOelo2Fg4KBhYmMjoqGhYuOkpecnqCfnJWMhoSCfn6ChYiLjY+OiH2Fjpego6SlpqanopyWj4yNjZCVmp+jpqafk4mEiYmJiYmJZmZna21nZGJiYWFiY2NiYWBiZGdqbXBzdnl7foGBfnx5d3NyeHx+f359fX6Bg4eMj5CPjYyKgX18foCChIeJlJSVlpWUkpGRjo2SmZ2dnJqYlZWVlpeXmpeSl5eXl5eXcnJxdHp4cm9tbGtra2xsamhlYVxaXV1eX2Fma3B2fYaIhH55dnZ2dnV0c3NzcnF1eXt6eHh5en1/gYOGio2RiYqOjImGg4B8eXVycHBxc3V3eXx+gIOGiYyNpKSkpKSkcnJxcnV6d3JubGtpaGhpamhmZGFbWFxdXl9iZ2xyeICLh4F7d3d2dXRzcnJycW9vdXp9e3l5eXt8foCChomMjoePjYuIhIF9enZzb21ucHFzdXh7foGEiI2LpaWlpaWlc3NxcXJ2e3Zyb21qZ2VlZmZlYmFeWVZbXV5gZGlvdXuFiYN9enl4dnRzcXBwcG9sb3R5fX17enp7e31/goaIi4uFjYyKh4N/fHh0cm9sbm9xcnV4e36BhYiJpqampqamc3NycHByeXp2cm5rZ2RjYmJiYV9dWlZUV1tgY2ZrcXd/iYV/fXx6eHZ0cnBvb25sam1ydnt9fHp6e3t9f4KEhoiDiYmJiIWCfnl2c3Bua21vcXR2eXx/hIaIpaWlpaamdHRzcXBwdHt5dHBsaGViYmFhYF9eW1lWVFRbY2ZqbnN7hYmEgoB+fHp4dXNxcW9taWhtcXV5fHx7fHx9foCChIWEgYiHhoaGgn15dnNwbmxvcnR3en2Ag4eIpqampqamdHRzcXBvcHd4dXFtaGViYWFgYF9eXFpXVVNTXGNobHB2gYqIhoSCf317eHVzcnBua2dpbXF1d3p7fHx9foCBgoKCfYaHhYSEg4B8eXZzcGxscXR3en2Ag4eIpaWlpqamc3NycW9ub3R3dHFtamZiYWFhYWFgXltYVlVSVWNoa2lmbHp+gYSEgoB+e3h2dHJxcGpqb3Z8fn5+fn9/f3+BgoJ+enOHhoWEgoF/e3h0cW5rb3R4e36Ag4aGpKSlpaWla2tqaWhnZ2diYWpqaGZjY2ZpZ2NeWVVNTlBQUFBRUlJTU1RWV1hWVFZaXWRsdX2Dh4yOkJKSkY+OjIqIhoWEg4KAfG2BgoKDhYaHhoN/fXx+gYSIioaDgYGCnZ2dnZ6eaGhnZmVlZWRjXXRycXBvb3F1dG5qaF9VUVFRUVFQUFFRU1RWV1lZWFthaG93gY2Qk5SRjpGUmJ2gl42GhIOCgoGBgX90jI2Nj5CSlJeZmZeWl5mSiYOAfn5+nJycnJycaGhmZWRkY2NkX4OBf318fH15cmtoaGJaU1NTUlJRUVFSU1VXWFpbaGtuc3qEi4uNkJOSjo6RlZmem5CIhIF/fn5+fn99hZCPkZKTlJaZnaOnqJ6TiYKAfXx8m5ubm5ubZmZkY2JhYGBhYIWNjo2MjIV4b2lmZmRcV1lWVFNSUVFRU1RWWFpbanp+gIaKiomKjI+RjoqMj5SZm5GKhYB9e3p5enl6d4uSkZKTk5SWmZ2jpp2SiIF/e3l5mZmZmZmZZWVjYmFfX15fYHWFk5mZlIl8cGlmZWVgWVhdXFpYVlVUVVZYWlxcaHGIioqKioqKi4yPj4qIi5CUmZGKhYOCf3t4dnZ2dnaLl5aWlZWVlpmeo5uSiIB+end3l5eXl5iYZ2dmZGJgX15fYGt7iJehmY+Dd21oZ2dlX1lcZGNiYWBfXl1eX19eZm19i5CPj4+Pjo6QkY6JiY2Sl5GKhIGBgYF/eXZ1dXJ9j52cmZiYmJmcoZ2Ui4KAfXl5mJiYmJiYaWloaGZjYV9fYWN0gI6bnZOKfnNsamloZl5aYGltbGtqaGViYmJiY2x2houWlZWUlJOUlZOOioyQlZGKg4CAf3+AgIB6dnJzgZKgnZubm5qdoaOYjoWCgX58mZmZmZmZaWloZ2dmZGJgYF1td4ORnJeOhHlxbGppaWNcWmBpdHdzbmpmZGRkYmpygYiMm5qamJeXmJaSjoyOlJCJg4GAf359fn9/fndudYKSoZ6cnJucnqObkIaDgoF/mJiYmJiYamppZ2ZlZGNhYF5ocHuHlJmPh352cGxramlhW1hfZm93cm5pZ2ZmZGhueoSHjZ+gnp2cnJqVko+Oko+IhoSDg4F+fHt6enhxbHaDlKKhnpycnJ6ekoiDg4SCl5eXl5eXbGxraWhnZmRjYl9lbHWBjZeTioR9dnFwbmxoX1paX2RrdnRwbWxqaGdtdoGGipKipKSjoqCcmJaTkpCKiYiHhoSBfnx5eHdzbWx5h5Wjo5+dnZ2hloyFhoiHl5eXl5eXcXFxcG5tbGpoZmJkbHR+ipWck46JgXt5eHVxaWJdXmNocHh7eXd0Z1pqcXZzcXNyc4+ZoqmnpKKgnJaUkY+OjYyKh4J+fHt5dm1zgI6ap6ekoqKln5SMjI6OnJycnJubdnZ3dnNxcG5rZ1FQT1BVW5CbmpaSi4SBf3t4cWplYFlSTlNaX2RpXD8uJh8XEAgAAAAAAI+Tk4+EeoORmZaTlJOQi4SAf358enRsd4SQnKqpp6enppuSkZORnp6enp6eeHh4eHh4eHZ3d3h5eXp6e3t8fIqTlIxya292e3ZwamJZUUpLTElLTU9RUlRWWFpcXV9hY2VnaGpsbnB/jZ6Zd3Z3gIuKiIaEg35wdIGMmKWvsK+vr6VycGocWFqkWlpaeHh4eHh4eHZ3d3h5eXp6e3t8fIqTlIxya292e3ZwamJZUUpLTElLTU9RUlRWWFpcXV9hY2VnaGpsbnB/jZ6Zd3Z3gIuKiIaEg35wdIGMmKWvsK+vr6VycGocWFqkWlpaAgJGR0dIS15hY2Vna3F1dXV1dXV3eXt9f4CCg4OCgoB/f35+foCKjZCSkpGQkZGRkpOUlJWWk5KRkpSRkJKQjIeEf3x7fH1/goWHioyMioaCfXdybGZhW1VQSkQ+NzAwAgJGR0dIS15hY2Vna3F1dXV1dXV3eXt9f4CCg4OCgoB/f35+foCKjZCSkpGQkZGRkpOUlJWWk5KRkpSRkJKQjIeEf3x7fH1/goWHioyMioaCfXdybGZhW1VQSkQ+NzAwBwdITE1MTVxgY2VnanB0eHh3d3Z3eHp8foCChISDgoCAgIGDhYeKjI+RkZCQkJCQkZKTlJSVlpaVlJSSkpKPi4aDfnt6e3x/gYSGiImKiYWBfHdxbGZhW1VPSkM9NzAwBwdJTE5OTltfYmVoam9zd3p6eXl4eHl7fX+BhIWEgoCAgIGDhYeJjI6QkZCQj4+PkZKSk5SVlpeYl5SRkpKPi4aCfnt6enx+gYSGh4iIiYaBfHdxbGZhW1VPSkM9NzAwBwdKTE5OT1tfYmZoa25yd3p9fXx7e3p7fH6BhIWFg4GAgIGDhYeJi42PkZGQj4+PkJGSkpOUlZeYl5SRkZGOi4eCfnt6ent+gYSFhoeHiIeCfHdxbGZhW1VQSkQ9NzAwBwdITE5PUFpeYmVoa21xdnl9f4B/fn5+fX2Ag4WFg4GAgIGDhYeIioyOkJGQj4+PkJGSkpOUlZaXl5WSkJCOi4eCfnx6ent+gYOEhYaGhoeCfXdybGZhW1ZQSkQ9NzAwBwdES09QUVJdYWRoamxwdHh7foGCgYCAgH9+gYSEg4F/f4CChIaHiYuMjpCQjo6Oj5CRkZKSlJWVlpSRj46MioaBfnt5eXt9gIKDg4SEhYaCfXdxa2ZgW1VPSUM9NjAwBwdCS1BRUVNbYGRnamxvc3d6fX+ChIKBg4OBgICBgYB/f4CCg4WHiIqLjY+Qjo2Ojo+QkZGSk5SUlZSSj42LiYaBfnt4eXt9f4GBgoODhISDfXdxa2ZgW1VPSUM9NjAwBwc6S1FTVVVaYGRna21wc3Z5fH+BhIOChIWEgoB9fH6AgIGChIWHiImLjY6Qj46Oj4+QkZGSk5SUlJSTkI6LiYeCfnt5eXt9f4CBgoKDg4ODfnhybGZhW1ZQSkQ9NzAwBwc5SFBTWFdYXmNna21wcnV4e32Ag4OChIWFg4F+fH6ChIWEhIWGh4iKjI2Pj46Ojo+QkJGSkpOTk5OTkY6LiYeCfnt5eXt8fn+AgIGCgoKCfnhybGZhW1VQSkQ9NzAwCQk6R01TWVlYXGNnbG5wc3Z4e31/gYOChIWGhIKAfX6DhYeKi4yLioqKi42Oj4+Pj4+QkZGSkpKSk5OTkY+MiYeDf3x5eXt9fn9/gIGCgYGAf3lybWdhXFZQSkQ+NzAwCQk7R0xQU1taW2NnbG9xdHZ4e31/gISDhIaHhYOBfn6DhYeJjI2Pj4+Pjo2Ni4iHiY+QkZGSkpKSkpKSkpCNioeEgHx6ent9fn5/gIGBgIB/f3tzbWdiXFZRS0Q+ODExBwc5Rk5TVVtbW19na21xdHZ4eXt9f4KEhIaIh4WCgH6DhYeJi42PkJGSk5GOi4iHiImKi4uHiIeEgYOEhYaGhoSCgHx6ent9fn5/f4CAf357eXh0bWhiXVdRSkU+ODExERE8PlZYWl1eX2JlZ2lrbnJ0dnl8f4KFhoiJiYeEgoCEhoiKjI6PkZKTlJWUkpGPjY2Ojo6Hh4iGgoKEhYeHiIiFhIF+fH1+fn58eHZ2dXV1dHNzcGpjXlhSTEZAOTIyEhI8QVRYWl1fYmRmZ2lpbG9xdHd5fICChYaIiIaEgX+DhYeIiouNjpCRkpOUlJWUkpGQkI+JhoeGgoCChIWFh4iJiYiEgYB9eXd0c3Nzc3NycnFxb2liXVdRS0U/ODExEhI9QlJWWVxfYWRnaWlqbW9xdHZ5e36Bg4aHiIeFgoCDhYaIiouMjo+QkZKTlJWWlpeWlJONhoeHhIGCg4SFhoeIioqGg4J/eXdzc3NycnJxcXFwb2pjXVdRS0U/ODExEhI9Q0NVWFpeYGNmaGlrbW9xc3V4en1/goSHiIiFg4GDhYaIiYqMjY+QkZKSk5SVl5iZmZaPhoaHhIOBgoOEhYaHiYqHhYSAeXdzcnJxcXFxcHBvb2pjXVdRS0U/ODExEhI8Q0RTV1ldYGJlaGlrbnByc3V3enx+gYOFh4iGhIKChYaIiYqMjY+QkZGSk5SVlpeYmZiRiIWHhYSCgYKDhIWHiImIhoWBe3dzcXFxcXBwcG9vbmpjXVhSTEU/ODExEhI7QEZSVllcX2JlaGpsb3FydHZ4enx+gIKEhoeHhYOBhYeIiouMjo+QkZKSk5SVlpeYmZmTi4WHh4WDgIKDhIWGiImJiIaDfnh0cXFxcXBwcG9vbmtkXlhSTEZAOTIyEhI5QEdQVVhbXmJkZ2tscHFydHV3eXx9f4GDhIaHhoSBhYeIiYuMjo+QkJGSkpOUlZaXmJiVjYaGh4aEgIGDhIWGh4iJiYeEf3l0cXBwcHBwb29ubmtlXllTTEZAOTIyEBA3P0ZGUlZZXF9ydH1/gICAgICBgXl7fX6AgoOFhYOAgIaHiImLjI2Oj4+QkZGSk5SVlZaVjoaDhYWCf36BgoKDhIWGh4aEgHlzb25ubm5ubW1sbGpkXVdRS0U/ODExDw81PUZGTlNtdHd/gYKDhISFhYWGhYR5enx/gIGChIOAfoSGh4iKi4yNjY6Pj5CRkpOTlJSUj4eCg4SCf3x/gIGCg4OEhYaEgHpzbm1tbWxsbGtramljXVdQSkQ+NzAwEBA0PURpb3J3e36Ag4eJiouLjIuLioeEenx+gIGCg4SBf4SGiImKi4yNjo6Pj5CRkpOTlJSUkoqCg4SDgX18e3t9f4CBgYKCgHx2b21tbW1sbGtramplXldRS0U/ODExDw8zPUZydnl7fH6AgoiLjo+RkpGQjYqHgHx+f4GCg4SDgH+GiIqLi4yNjo6PkJCRkpOTk5SUk4yEgoSEgn58e3l2fH5/gIGCgX97dW9ubW1sbGtra2pmX1hSTEY/OTIyBAQvUVN0d3h6e3x+f4SJjI+RkpKSkI2KhoF9fn+AgYODgH2Fh4mKiouMjI2Ojo+PkJGRkpKSko2GgYKCgX58enh2fH1+f4GChIWGhoSCf3prampqaWllXlhRS0U+ODExKyssQ1N1dnh5enx9foKIi42QkZKSkZCOi4aCgICAgYKDgX6DhoiJiouLjIyNjY6Pj5CQkZGRkY+IgYGBgX58enh6e3x+f4CBgoSGh4eGg4F9amlpaWhmXldRS0U+NzExKyssLVJ0dXd4eXp8fX6FiYuOj5CRkZCPjoqGhIODg4ODgoGCg4OHi4yNjY2NjY2Ojo+Pj4+Pj4+Jg3+AgH57eXh5ent8fX6AgYOEhoeIhoJ9eWhnZ2dlXldQSUQ9Ni8vKSksLVJzdXZ3eHl7fH2CiIqMjpCQkJCPjo2LiYiHh4eGhoaGhYSEioyPkZKSkZGRkZCPjo2MjIuJhYB/f358eHd4eXp7fH5/gIGDhIaHh4J+eXRlY2NgXFZPSUQ9Ni8vBgYrLFFydHV2d3h6ent+homLjY+Qj4+Ojo2Mjo2MjIuKioiIh4WEh4qNkJOWlpWVlJOSkZGQj46MiYaDf318eHd3eHl6e31+f4CCg4WGhoJ9eXRvYV9dWlVPSUM8NS8vBwcrLFBxdHV2d3h5enp7g4iJi46Pj46OjYyMjpCQkI+NjIqJh4aEhIiLjpKWl5eYmZiXlpWUk5KRj42LiIJ8eHd3eHl6e3x9f4CBgoOFhYJ+eXRvamBeWlVPSUM8NS4uCwsrLUtmcnR2dnd4eXp7foeJi42Pj46OjYyMjo+RkZCPjYuKiIaFhIaJjJCVl5eZmpqampqZmJeWlJORi4R+eXd3eHh5e3x9f4CBgoOEhYN+enVvamVeWlVQSUM8Ni8vExMsLS9RbXBzdnd4eXl6fIWIioyOj46NjIyMjo+RkZGPjoyKiYeGhISHio+VlpeZmpqbm5uampmZmJaSjIR+eXd2d3h5enx9fn+AgYKDhIR/enVwa2VfWlVQSkM9Ni8vFBQtLjBSZ2xvc3d4eXl6fH+IiYuNjYyMjIuMjpCSkpKRj42MioiHhYSGiY6Tl5iZmpubnJubmpqamJeUjYZ/eXh3eHl6e3x+f4CBgoODhIWAfHdxbGdgW1ZRS0Q+NzAwFRUuLzFSVGdqbHR4eHl6e3yFhYWGhoeGhoaGh4qPkpKSkI6Ni4mIhoWFiIyRlpmam5ubnJybm5qamZeUjoeAenl4eHl6e3x+f4CBgoOCg4SCfXhybWhhXFdRS0U+NzAwGBgxMjNHUlNeYmd1eXh8fX6AgoKBgoKBgH99fn+Ag4+Tk5GQjo2LiYiHiY2RlZqcnZ2enp6dnZ2cm5qXkYqDfHt6eXt8fX+AgYOEhIWEhIWFgHt1cGtmX1pUTkdBOjMzGxszNTZESEhIR0dHSUt2dUhJf399fHt8foB+fXt6eXiMkJOTkZCOjYuKiY2RlZqen5+goKCgn56cmpmYlI2GgH59e3p/gIGChIWGh4eGhYWGg354c25pYlxXUUpEPTY2Hh4iIistLjIyMDAwMC8uMCwnHxojIyMmJSUoLHx7enl3gouNkJKRkI6Ni4yRlZmam5yen5+enp2bmZeWlZCJg4B/fnx6goOFhoeIiYmIh4eGhoF8dnFsZV9ZU01GPzg4AwMDAwMDAwMDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4dnqDhoeJjJCQjo2RlZaVlpibnJubm5qZl5STk5KMhoKBgH58eYWHiImKi4uKiYiHhoR+eXRuaGJcVlBJQjs7hISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhIOCgYSHi4yMiomHhIKBgH9/eXZ1dHJwbWpndnl9fn9+fXh2bWpoZWRiXVZQSkQ8NS8vhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhIOCgYSHi4yMiomHhIKBgH9/eXZ1dHJwbWpndnl9fn9+fXh2bWpoZWRiXVZQSkQ8NS8v4uL//////////////////////////////+fi2MrDuLKuqaCZlZCPj46LiYeGhIOBf319fX18e3p5eXp6enp5eHd3d3Z1dXZ4eXl6e3p5eHh3dnV1dHR0c3R0c3Nzc3Jy4uL//////////////////////////////+fi2MrDuLKuqaCZlZCPj46LiYeGhIOBf319fX18e3p5eXp6enp5eHd3d3Z1dXZ4eXl6e3p5eHh3dnV1dHR0c3R0c3Nzc3Jy3d3//////////////////////////////+Xh2snDuLGsqKGYlI6NjY2MiYeFg4OCgH58fHx7enl4eHl6enl5eHd2dXV0dnZ3eHl5enl5eHd2dnV1dXRzc3JycnJycnFx19f//////////////////////////////ePf2cjBvbGrqKGWk4+MjIyLiYeFg4KCgX59e3t7enl4eHh5eXl4eHd2dnV0dXZ3d3h4eXl4eHd2dnZ2dXRzcnJycnJycXBw/////////////////////////////////Pfe187CvbGrp6OWk5CMi4uKiYiGg4KBgYB+fXx8e3l4d3h4eHl5eHh3d3Z1dXZ2d3d4eHl5eHd3d3d3dnRzcnJycnJycXFx////////////////////////////////+/bc1tDCvLOrp6OYk5CNi4qJiIeGhIKBgYB/fn59fHp4eHh3eHh5eXl4eHd2dnZ2dnd3eHl5eXh4eHl4dnV0c3Nzc3NycnFx////////////////////////////////+vTb1c/Cu7Ssp6Odk5GNi4mJiIeFg4KBgYCAf39+fHp5eHd3d3d4eHl5eHh3d3Z2dnZ3d3h5eXl5enl4d3Z0c3Nzc3NzcnFx///////////////////////////////9+PHa1c/Cu7Sup6OflJGOi4mIiIeFg4GAgIGAgH9+fXt6eXd2dnZ3eHh5eXl5eHh3dnZ2d3h4eXp6enl3d3Z1dHR0dHNzc3Fx///////////////////////////////89+/Z1M7Cu7SvqKOelJKPjImIh4eFhIKAgICAgH9+fXx7eXh2dnZ2d3d4eXp6eXl4d3Z2d3d5enp7eXh3dnZ2dXV0dHRzc3Jy///////////////////////////////69O3Z1M3Gu7OvqqOelpGPjYmIh4aFhIKAf3+AgH9+fXx7enh3dnV2dnd3eHp6enl5eHd2dnd5ent7eXh3dnZ2dXV1dHR0c3Jy///////////////////////////////48evY0szGurKuqaSemJGPjYqIh4aFhIOBf35/f39+fXx7enl3dnV1dXZ2d3l6enl5eHd2dnd4eXp7enh3dnV1dXV1dHR0c3Jy////////////////////////////////8OrX0cvGurOtqaSdmJGOjYuIh4aFhIOBf35+fn5+fXx7enl4dnV1dXV1dnd5eXl4eHd2dnZ3eHp6eXh3dnV0dHR0dHR0c3Jy//////////////////////////////Pq4NjPyMG3sKmim5eTkI2LiYeGhIOCgH9+fXx7enl4d3d3dnZ1dXR0dHRzc3N0dHR1dXZ2dnZ3dnV1dXR0dHR0dHR0dHR0dFZW///////////////////////////////48Ojf0s7HvrOtqaGalZGPjYuKiIaGhYOBgICAf399fHp6eXl4eHd3dnZ2dXV1dXV2dnd3eHl5eXl4d3d2dnZ1dXR0dHNzc3Jy////////////////////////////////8Obh0c3GvrOtqKCZlJGOjIuJiIaFhIOCgYCAfn59e3p5eHh4eHh4d3Z2dXV1dXV1dXZ2d3h4eHd3d3Z1dXV1dXRzc3NycnFx////////////////////////////////7+fh0MvFvbOtp5+Xk5CNjIqIh4SDg4KCgoGAfXx8e3l4eHd3eHh4d3d3dnV1dHR0dHV1dnd3d3Z2dnV1dHR0dHRzc3JycXBw////////////////////////////////8Ovi0srFvbSvqaGXk5GPjYyKh4SCgoKCgoKAfnx8fHt6eXh3eHh4eHh5eXh3dnV1dXV1dnZ3d3d3d3Z1dHR0dXV0c3NycXBw////////////////////////////////9e3m28rFvbSvqqWblJORkI2KiIWDgoGBgYGBf318fX18e3l4eHh5eXl6enp5eHd3dnZ3d3d4eXl5eHd1dHR0dXZ2dXRzcnFx////////////////////////////////+fDk2svFvLSuqaSflZOSkI6LiYaEg4GBgYGBgH99fn18e3p4eHh5enp6e3t7e3p5eHd3d3h5enp6eXh3dXV1dXZ2dnV0c3Jy////////////////////////////////+vTg2czEvbWuqKSflZORkI6MioiFg4KAgICAgIB/f318e3l4eHh5enp6e3t7e3t6eXh3eHl6e3t7enl4dnZ1dXZ2dnZ1dHNz///////////////////////////////9+PLe187Evbatp6KdlZKRj42LiYeFg4KAf35+fn5/f358e3l4eHh5enp6enp6enp5eHh4eHl6enp6enl4d3Z2dnV1dXV1dHNz///////////////////////////////69O7b1s/EvrespqGclZKQjoyLiIaFg4KAf359fHx9fn18e3p5eHd3eXl5eHh4eHh4d3h4eHl5eXl5eXh4d3Z2dXV1dXV0dHNz///////////////////////////////38OjZ08zDvrispqCblpKQjoyKiYeFhIKAf359fHt7fHx8e3p5eHZ1dnh4eHd2dnZ2d3d4eHh4d3d3d3d3dnZ2dXV1dHR0dHJy///////////////////////////////37ubZ0svDvbispqCalZKQjouKiIaFhIKBf359fHt6ent7e3p5d3Z1dnd4eHd3dnV1dnd3d3d3d3d3d3Z2dnZ2dXV0dHR0c3Jy//////////////////////////////Xn3dXOx8nBu6ehpZ2RjpCPjIWDh4aFhIKAf315eHd2dnV1dXRzc3JxcXFxcHBxcXFxcnNzc3R3dnNzcnNycnN1dXRzc3NzcnFxgoL////////////////////////////z7tjW1cC4sKminJiTkI6LiYiGhIOBhoR+fXx7enl5eHh3dnZ1dXR0c3Nzc3NzdHR1dnZ2dnZ2end2dnZ2dnh4eHh3d3d3dnV1////////////////////////////////6+Xc087Jvbawq6eWkpCNioiHh4aFg4KBgH9+fXx7e3t7e3p4d3V1dXZ4eXl4d3Z1dnd3d3d2dnd4eHh3dnZ1dXV1dHRzc3Jy////////////////////////////////6+bd1M7JvrexrKecko+NioiHhoWFg4KBgH9+fXx7e3t7e3p5d3Z1dXZ3eHh4eHd2dnZ3dnZ2dnZ3eHh3dnV1dXV1dHRzc3Fx////////////////////////////////6uXe1NDKwbizraihkpCNioiHhoaFg4KBgIB/fn18fHt7e3p5eHh3dnZ2d3h5eXh3d3Z2dnV1dXZ3eXl4d3Z1dXV0dHRzc3Jy/////////////////////////////////+Xf1M/Kxbi0r6qgk5COi4mIh4aFg4KAgICAf39+fXx7enp6eXl4d3V2d3h5enl5eHd2dnZ1dXZ3eHl4eHd1dXR0dHRzc3Jy/////////////////////////////////+Tg1M7Jxbm0r6ufmpGPjIuJiIeGhIKAf39/f39/fn17e3p6eXl4dnV2d3h5eXp6eXh3dnV1dXV2d3h5eHd2dXR0dHR0c3Jy/////////////////////////////////+Tg2M3IxLu0r6ydmJGPjYyKiYiGhIKAf39/f39/fn18e3t6eXh3dnV2d3h4eXl6eXh3dnV1dXR1dnd4eHh3dnV1dHR0dHJy/////////////////////////////////+Pf283Hw761r6ubl5KQjoyLiYiHhYKAf35+f39/fn18e3t7eXh2dXV2eHl4eHh5eXl4d3Z1dXR0dXV2d3d3dnV1dXR0dHNz8PD//////////////////////////////+Pf287Gwr23r6qalpOQj42LiYeGhIKAfn5+fn9+fn18e3t6eXh2dXV2eHl5eXh4eHh4eHd2dXV0dHV1dnZ2dnV1dXV1dHNz/////////////////////////////////PLe2dPGwby3rqmalZOQj42LiYeGhIKAfn19fX5+fXx7e3p5eHd2dXR1d3l6eXl4d3d3d3d2dXV0dHR0dXV1dXV0dXV1dHNz////////////////////////////////+PHd2NLIwLy2raedlJKQj42LiYeFg4KAfnx9fX5+fXx7enh3dnZ1dXR0dnh5eXl5eHd3d3d2dXR0dHNzdHR0dHR0dHV1dXR0////////////////////////////////9fDb1tHKwbqzrKafk5KRj42LiYeFg4GAfnx8fHx8fHx6eXd2dXV0dHNzdHZ4eXl5eHd3d3Z1dXR0c3Nzc3N0dHR0dHV1dXNz////////////////////////////////8u3X1M/Kwrawq6WfkZGQjo2LiYeFg4GAfnt6enp6enp5d3Z1dHRzc3JycHFzdnh5eXh4d3V1dHNzcnJycnNzc3R0dHR1dXR0////////////////////////////////9/Ld2tbRybu2saqkUVJTVVZYWVpcXV5gYmRnamtra2ttcHJ2eXl5eXl4dXJ2eXx9f4B/fn17eldYWVlYVlZJPT9jZ2dpa29v////////////////////////////////9/Ld2tbRybu2saqkUVJTVVZYWVpcXV5gYmRnamtra2ttcHJ2eXl5eXl4dXJ2eXx9f4B/fn17eldYWVlYVlZJPT9jZ2dpa29vVVVha3V/iJGboamloJyZmJaSjouPkZKTlJaZm5mWlJSWmZygoqKjpKWgnZ6enp6dnZyal5SSk5SVl5iXlpaUjouLiomIh4aFgXx6eXd2dnZ2dHFxcG9ubm5ubWpoaGdnVVVha3V/iJGboamloJyZmJaSjouPkZKTlJaZm5mWlJSWmZygoqKjpKWgnZ6enp6dnZyal5SSk5SVl5iXlpaUjouLiomIh4aFgXx6eXd2dnZ2dHFxcG9ubm5ubWpoaGdnVVVha3V+iJGboKipo52Zl5aTjouNkZKTlJWYmpycmZSTlpmdoKKipKaln6CjpKSkpKSin5uVkJGTlJWVlJOTko+NiomIiIiEfHp6eXh3d3Z1cW9vbm5ubm5ua2dnZ2ZmVVVha3V/iJKcoaarp6Gal5aUkYyLk5SUlJWXmZyfn5mUlJeanqGio6Wmo6Gkpqmqqqqop6emmZCQkpKTk5KSkZKSkY6LiYl/e3t6enl5eHhzb29vb25ub25taWdmZmVlVlZhbHZ/iZKcoqeqq6afmJaUko6KkpWVlpeYmZyfoJ6YlJWYm5+hoqSlpaKkpqeoqamnpqampZ2QkJCRkZGRkJGTko+MioV9fHt7enp6enZxcXBwcHByc3Nyb2VkY2JiVlZibHeAipOdo6epqqulnZeVk5GMkJOVmJmam52foKGdmJWWmZygoaKkpaWkpaenqKinp6empaSijo+QkJCQkZGRj42LiIF/fXx8e3x8e3l7fH18fHh0c3FvbGRiYF5eV1djbXiBi5Seo6eoqaqqopqVlJOPjpGSlZmcnZ6en6GhnpmWl5qeoaKjpKWkpaanqKinp6enpqSijouNjo+QkJCPjY2NjYuJh4aDg4ODgoF/fn18e3ZzcW9saS8vLy8vV1djbXeBipSeo6WnqKmpp5+Wk5KRjZCQkpWYm56enp+hop2YlZebn6ChoqOjo6Slp6enp6alo6KglI6Pj4+Pjo6NjY2NjIqIh4eHhYSDgYB+fXx7eHILCAUFBQUFBQUFVlZibXeBipSeoqSmp6ioqKOblJKRjpCRkZOVmJueoJ+foaGcl5WXnJ+goaKioqOlp6enpqakoZ+enY2Ojo6NjYyMjY2MioiGhoeHhYODgoB9NxMQDAkDAwMDAwMDAwMDVlZibXeAipSeoqOlp6empqWfl5KRj4+RkpOVl5mbnqCfn6Ggm5WUmJ2foKChoqKkp6inpqWjoJ6cm4+MjY2NjIyNjo2KiIaGhoaHhYFUUC0RDwAAAAAAAAAAAAAAAAAAVlZibHaAiZOdoqKjpaalpKOim5KQj42QkpSWl5ianZ6enp+goJqTlJmdnp+goKGjpqimpqSin5yamZaKiouMjI2NjYuIh4WFhYVZV1QzDw0AAAAAAAAAAAAAAAAAAAAAVlZibXeAiZOdoqKjpaWko6GhnpSQj42PkpSWl5mbnZ6enp+foJ+XkpecnZ6fn6CjpqinpqShnpyZl5SKiYuMjY2OjYmHhoOBWllYVTcMCQkJCQkJCQkJCQkJCQkJCQkJWFhibXeAiZKcoKCgoaOioZ+dm5iXkYyPk5iam5ydnZqZmJmampuZk5SYm5udnZ6hpaempKKfnJqYlZKNiImLjIyMioeEgV1bVFRRNQcHBwcHBwcHBwcHBwcHBwcHBwcHb296hY+Yoqu0uLi3uLq6urm5urq3rKOkp6yusLGztba1tLKwsrS0tba2tra0rqqln5mTfHdvUUhDRTUvKSEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAb297hY+Zoqu0uLi4trm6ubi4uLi4saiipamtr7CytLa3s7CusLOztLW1tre4ubezq6KGejg3NjUyLBYOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAb297hY+Zoqu0uLi5tre5uLe2tra2tq6ioqarra6wsrS4trGurbCysrOztba3uLm4q6CWdzg2NDMxKhkNAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAb297hZCZoqu0uLi5t7O2t7a1tLS0tbOnn6OorK2usLO2ubWvqq2wsLGytba3uLe2rJ2TdEw0MzErJR0JAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcHB7hZCZoqu0uLi5uLKztbW0s7Kys7Osn6Cmqqusr7K1uLmyq6mtrq+xtLW2trSzrZ+PclAyMCsnIyAKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKcHB7hZCZoqu0uLi5ubSvsrSzsrGxsbGqpZ2jp6mqrrG0t7i2rqaprK6xtLW2s7GxrqCLcVwwLCglIh4NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0Nb297hY+Zoqu0uLi5ubewrrGzsrCvr6+qpZyfpaeprLCztLS1s6qmqq6xtLW0sa6urqKMcGVEKycjHxsMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMb297hY+Zoqu0uLi5ubiyrK2wsa+ura2rpaGboqWoq6+ysbGys6+nqK6xs7Szrquin5uPb2RBKyYhHhcKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKhoaRm6WvuMHKzs/Pz8/Kw8DDxcTDwsHBvLiwtLm9wcTGxMTFxsfBvcPHycmWjXx3Zl1UTEVCCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAy8vW4ev0/v////////////////////////339/3/////////////u6+ik42Aa1I5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5u7vFz9ni6/L6///////9+fXy9Pf39vX08+7o5evv8/b28+y5oZmVg21SRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFtrbBy9Te5u71+vz+////+/jz7ebf1s3Dt7e1sq6qpaCblZWUk5GLdVJJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJs7O+x9Hb4+ry9/j5/P789/Pu6ubh29XIvrOysK6tqqKZkZCPjYl5bUxMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMpaWzvcHL0tri5ufq8PHv5+Lc2NTNycW8rqCgnZybmI6Gfn18eGpkWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZtbXE0drj6vL7////////+vLs5ePe1tPOv62tq6mppZ2TjIuFfHdxTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NoqKxvcbP19/o7Ozs6+vs7OLa087Mwr66saaYl5WVkol9eXdvaGJcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxco6OyvcbP1+Dp6+vr6+rr7ejd1c/Mxb65s6eWl5WUkox9enhvaGJbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbtrbEz9jh6fL7/Pz8/Pv7/Pzz6eHe2c/LxLulqKalop+OjImAeHNNTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1Nmpqos7zFztfe3t7e397d3Nzc0snBvrSwqZyJi4qHg35ycG1jY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2Njk5Ogq7W+x9DV1dXV2NXU09LS0ce+t7Ooo5uFgoF9d3NraGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhojIyZpK63wMnMzMzN0M3My8rJyca+trCfm5WAd3h0bm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5uh4eUn6qzvMXGx8fJy8fGxsXDw8O8r6WVkIx9cnFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFx1NTh6/b/////////////////////++/ZNTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU13d3p9P///////////////////3QuLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4u2dnk8Pv//////////////zExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExWlplcHyGj5OUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUWlplcHyGj5OUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUlJSUcHCRmJ2hqLO4urq6ur3AwsTGxsbGw8DAxMvQ0tLS0M3LyszO0tTW2NnY2NfW1NTV2Nrc3d3d3NnV0c/Oz9DQz8vJysvKysnGwr+7uLa0tbWzrquqq6ysqqSfnZycnIeHcHCRmJ2hqLO4urq6ur3AwsTGxsbGw8DAxMvQ0tLS0M3LyszO0tTW2NnY2NfW1NTV2Nrc3d3d3NnV0c/Oz9DQz8vJysvKysnGwr+7uLa0tbWzrquqq6ysqqSfnZycnIeHb2+Rl5yhrbS4u7u7ury+wMPGxsbGw8DAxczQ0dLS0M7Ly83P0dLS1djX1tbV1NPV2Nvd3d3d29nV0c/Oz9DQz8vJy8zKysjFwb67t7W0tbWyrqqqq6yrqaWfnZ2bl3l5cHCRl5ujr7W4u7y7u7u9v8LGxsbGxMC/xs3P0NHS0M7My87Q0M/P09bW1NLT09PW2Nra2tvc29nV0c/Pz9DQ0MzJzMzKysjEwb26t7W0tLOxrquqq6yrqKSfnZ6VknR0dXWNlJenrq6yt72/v7/AwsbJy8rKx8XCv727urbG0NLR0dPU09LR1dnZ19LOycXBvb/DxsnN0trZ1dPT1NXU1NHO0dHPzszIxMC9u7i1sKmnmZWbnJyamIGBgHNyc3V1eXl4eH+JjpGVmqSsssLExsrNz8/OzMnGw8G/vbm1sKuvuMrG1tXU1tzc2tXRzcjEwLu3s7a8v8HGy8rLysjEyMrKycjGxszMyMTBvrq1rqWclIqEe3p3dnZ3eHh2dXZ2hISDg4KAgIKGjJGXm56ipqqp2trZ2NbSz83LysbBvbeyraiinJmZprq/wsTGyMjKycbBvbm0rqm2tba3uLq6uru3u8HGy9HV1dHOysO9tauhkIaHh4eFg4OEhYWDgICAlpaWlZSSkZCRk5SVlZygpKepqqekrbCytMXM0dXSzcjDvreyrayrqqamqKipqqqpp6enqKmpqampp6OfoKCgnpyampyzu7/A2OLf2tPMw7mqmpmZmZmYl5aWl5eVkZCQn5+enZybmZiZm5ydnJuamp+jpaajo6KioaGhoqGgoaKhoa2xtLS0sq6usLGxsbGurK6wsLGxsrKyr6unqKiopqSioJ6alpaZm52em5ufoqOjoaGhoaGgoJ+en5+cl5CQn5+enZybmpianJ2enZybmpqbnqGjo6OioaGhoqGhoqKioqaxtLS0sq6usLGysa+sq62vsbKysrKyr6qoqKiopqWioJ2ZlJCPkpaYmJmdoaOioaGhoaGgoKCfn5+blYCAnp6enp2cmpmbnJ6fnp2cm5qamZijpKSjoaGhoqGho6Ojo6WxtLS0sa2usbKyr62pqqytsLKzs7OzrqqoqKmop6Win52ZlJCOkZWYmJidoaKioaGhoaGhoKCfn52Zk35+m5uenp2cmpmcnZ+goJ6dnJuamZeWlZKhoaGioqGhpKSjpKWwtLS0sa2vsrOwraqoqausr7O0tLSzrqqoqamop6Win5yZlJCOkZaYmJidoaKioaGhoaGhoKCgn5yYk35+mJicnp2cm5qdnp+hoJ+enJuamZiXlZKOioeCnqChpKSkpaatrLCzsa2vsrKuq6enqaqrrbK0tLOzrqqpqqqpp6ahnpyZlYeGj5WYmJicoaKioaGhoaGhoaCgn5uXkH19kZGQjod+g4aIi42PkpWXmJucnJqZl5SRjYqFgX15gZCZoKioqKenp62nqa2vq6ipq6ytr62rqqmrr6yrq6uqqaiioJ+cmImKh4F8f5meo6SkpKSkpKSkpKOjoZ2Yh39/g4OCgoSEhISDhISEhYSDgoGBgH+IjpSZnqCjpqKcl4+Fenp+f39/fZebmpd/f318e3t6eXl5ent8fX19fX1+f39/fYqQlZqgpKSdf39+e3h6ent8fX5/gIGCgH+AgIGBhISEhIWGhoaFhYWFhISDgoKBgX97d3Z3eHl6enp6eXl4eHp9f4GAf4B/fnx+gH9+fXx8e3p6ent8fn5+fn9/f4CAf35+fn9/f39/f4B/fXl5ent8fX6AgYKEg4KCgoKChYWEhIWGhoaFhYSDgoGBgoKCgX15dXZ3eHl6ent6enp5eXl7fX+BgoGBf3x9f4B/fn19fHt6enp7fX5+fn5/f3+AgH99fX5+f39/f4B/fnp4eXt8fX5/gIGDhIODg4KChYWEhIWGh4aEg4KBgH9/f4CAf3x4dHV3eHl6e3t7e3t7enl5e32AgoOCgHx7fX+Af35+fXx7enp6fH19fn5/f3+AgIB9fX5+fn9/f39/fnt4eHp7fH1+f4GChISEg4KChYWFhYaGhoSDgYB/fn19fX19fXt2dXZ3eHl6e3x8fXx8e3t7ent9gIODgX16fH6AgIB/fn18e3p6e319fn5/f4CAgYF/fX5+fn9/f39/f315eHp7fH1+f4CChIWFhIODhISGhoaEg4KBf359fHt7enp6enl1dXZ3eHl6fH19fn59fX19e3p7fYCCgn96e31+fn6AgH9+fHt6enx9fn5/f4CBgoKAfn1+fn5/f39/f357d3h6fH19foCBg4SGhIODg4OFhIOCgYB/fnx7enl4eHh3d3d1dXd3eHp7fH1+fn9+fX19fXt6en1/gX97eXp5eXl7fn9/fn18e3t9fX5/gIGCg4OBf31+fn5+f39/f358eHd6e3x9fn+BgoOEhIODg4OEg4KBgH9+fXt6eXh3dnZ2dnZ0dnd4eHp7fH1+fn59fXt7fX18e3t8gIB9eHZ1dXV1d3t+fn59fHx8fX5/gIGBg4OCgH1+f39/f4B/f358end5e3x9foCBgoOEhIODg4ODgoGAf359fHt5eHd2dXR0dHR0dHV2d3h5e3x8fX5/gYKDhIN/fXt6enh2dHNycnNzdHZ4ent8fHx8fHx9fn5+f35+fX19fn9/fn59fXx7end4ent8fX5/gYKCg4ODf39/fn59fHt6eXh3dXR0dHNzcnNzdHV3eHp8foCBg4SGhoeHh4eGg4B7eHZ0cnFxcnJ0dnh6fH5/gICBgICAgIGBgYGBgoKBgYKCgYB+fHt5eHZ2eHp8fn+BgYKCgoKCf39/f39+fXx7eXl3dXV3d3Z2dnZ2dnd5fH+Cg4ODg4SFhYWFhYWFg4B/fHl3dXRzc3NydHZ4e32AgoSGhoSDhISFhoaGhYWGhoaGhoWDgX99e3l4eHl8fn+AgYKCgoGBf39/f35+fHt6eXl4dXR3eXp6enp5eXp8f4CCg4ODg4SFhYWFhYWFg4B/f358enh3dnRycnR2eXt+gIOFhoWEhYWGhoaGhYWFhYaGhoWEhYWDgX9+fXt8fX5/gIKCgoCAf39/fn59fHt6eXh4dnN1eHp7e3t7e3x+gYGBgoODg4SFhYWFhYWFg4B+fn9/fnx5d3VzcXJ1d3l8f4GEhoWFhYaGhoaGhYSEhYWFhYWEhYeHh4WDgoB9fH1+gIGBgYCAf39/fn59fHt6eXl4d3Rzdnl7fHx9fn+Bg4KBgoODhISFhYWFhYWFg4B+fX5/f317eXd0cXFzdXh7fYCChYaFhoaHh4aGhoWEhIWFhYWEhIaHh4eHh4SAfHx+f4CBgYCAf3+Af359fHt6eXl4d3VydHd7fH1/gIKEhYOAgoODhISFhYWFhYWFg4F/fXx9fn58enh1cnBydHZ5fH6Ag4aGhoeHh4aGhoWEhISFhYWFhISFhoaHh4aBe3t9fn+AgX9/fn5/f359fHt6eXl4d3ZzcnZ4enx/goSGhYOBgYODhISFhYWFhYWFg4F/fXx8fH19e3l2dHFwcnV3enx/gYaGhoeHh4eHhoWEg4SFhYWFhIOEhYaGhoaCfHt9fn+AgX9/fX1+f359fHt7enl5eHd0cnR3eXt+goSEhISCgIOEhIWFhoaGhoaGhIKAfnx7fHx9fXt4dXJwcnR2eXt+gYSHh4eIh4eHh4aFhISFhYWFhIOEhYWFhYaDfHx9foCBgn5+fX1+gH9+fXx7enp5eXh1cnJ1eHp9gIGBgoOCgYOEhYWGhoaGhoaGhYKAfn17e3x8fX16d3RxcXN2eHp9gIOHiIiIiIiIh4eGhYSFhYaGhYODhIWFhYWEfXx9f4CCgX19fX1+gIB/fn18e3t6enl3dHJ0d3p9gIB/gICBgYGFhoaHh4eHh4eHhoOBf358e3x8fX19endzcXN1eHp9gIKGiYmJiYmJiIiHhoWFhoaHhoWEhIWFhYWEf31+gIGDgX19fn5+gICAf359fHx7e3p4dnN0d3p9f359fn5/gICFhoeIiIiIiIiIhoSCgH99e3t8fH19fHl0cXJ1eHp9f4KFiYqKioqKiYmIh4aFhoeHh4aEhISEhISEgH1/gIKDf3x8f39/gIGAgH59fX18e3t5d3Rzdnl8fXx7fHx9fX5+h4iIiYmJiYmJh4WDgX9+fHt7fHx9fXt2cnJ1eHp9f4KEiYuLi4uKioqJiIeGh4eHh4eFhISEhIODgX1/gYOCf3x8f39/f4GBgH9+fX19fHt6eHZ0dnl7e3p5eXp6e3t8fYiJiYmJiYmJiIaEgoB+fXx7e3x8fHt4dHJ1eHp8f4GDhouLi4uLi4qKiYiHh4eIiIeGhISDg4OCgX2AgoOAfnt7f39/f4GBgH9+fn19fHx7eXd0dXh6eXh3dnd3eHl5eoWJiYmKiomJiIaEgoB/fnx7e3t8fHt5dXJ1eHp8foCChIqLi4uLi4uKiomIh4iIiIiGhYODg4KBgX1/goJ/fHl5fX1/f4CBgH9+fn19fHx7eXd1dHd4d3V0dHR0dXZ3eICHiYmKiomJiIaEgoF/fnx7enp7enp5dnJ1d3p7fX+BgYSEiIuLi4uKiomIh4eIiIeGhYOCgYGAgICAgICAgICAgYGEhYeIh4aFhYSEg4OCgX98e3x9fHp5eHh5enp7fIOLjpCRkZGQj42LiYiHhYSCgYGBgH9+bm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ugYGEhYeIh4aFhYSEg4OCgX98e3x9fHp5eHh5enp7fIOLjpCRkZGQj42LiYiHhYSCgYGBgH9+bm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ugICAgYKDg4OCgoGBgICAf4CAgIB+fXx8fHt3eHl6e3t8fHx7e3p6eXl4d3Z1dHR0dHR1dXV2d3d4eXl4d3V2eHp7fX+Bg///////////////////////////////////gICAgYKDg4OCgoGBgICAf4CAgIB+fXx8fHt3eHl6e3t8fHx7e3p6eXl4d3Z1dHR0dHR1dXV2d3d4eXl4d3V2eHp7fX+Bg///////////////////////////////////f39/gICBgoODgoKBgYCAgH9/f3+AgYGAf317eHd4ent9fXx8e3t7enp5eHd2dnZ2dnd3d3h4eHl6enp5d3Z2eHp8foCC////////////////////////////////////f3+Af3+AgYKDg4OCgoGBgX9+f3+AgoOEgoB9e3h4eXt8fX19fXx8fHt7enl4eHh5eXl5enp6e3t8fHx7eXZ4eXt9f4GD////////////////////////////////////gICAgH9/gIGBgoODgoKBgYB/fn9/gIKDg4F/fXp3eHl7fH19fH19fX18e3t6e3t7e3t8fHx8fX5+f359enh6e3x9gIKEpP//////////////////////////////////gYGBgIB/f3+AgYKCg4KCgoF/fn1+f4CBgYKAfnx5d3h5e3x8fHx9fX19fX19fX19fX5+fn5/f4CAgH9+e3l8fH1+gIOh3///////////////////////////////////gYGAgIB/f35/f4CBgoODg4KAf359fn5/f4CBgH58eXd4ent8fHx9fX19fX5/f39/f3+AgIGBgYKCgYB/fXt9foCBg4Ss4v//////////////////////////////////gICAgICAf39+fn+AgIGCg4KBgH9+fXx9fX5/gIB+e3h3eXp7e3x8fX19fX5/gICBgYGCgoODhISDgoGAfnx9gIKEharh////////////////////////////////////e3uBgYGBgIB/fn5+gIGCg4SDgoGAfnx7fHx9fn+AfXp3d3d5ent8fH1+fn9/gIGCg4ODgoB+fXx6d3Z1dXV2gIOFh7bl////////////////////////////////////eHiCgoKCgoKBgYB/gIGCg4SFhYWDgX9+fHx9fn9/gH98eXd1dHJwb25tbGtqamlpaWlpamtsbW1ub3BxcnJycnJzdHZ4////////////////////////////////////d3eBgoKCgoKCgoGAf4CBgoODhISEgoF/fXt7e3x9fn5+e3h2dHJxb25tbGtqaWlpaWlpaWprbG1ub3BxcnJycnJzdHV3////////////////////////////////////dnZ/gYGCgoKCgoKBgYCAgIGBgYGCgoF/fnx7enp6eXl5eXl3dHNxcG9tbGtqaWlpaWhoaWlqa21ub3BwcXJxcnJzdHV2////////////////////////////////////ZGR6fn19fn5/gH99fH19fXyAg4SFhIKCgYB+fn9+fXx7enl4bWxrampqampqampqbGtramprbG1tbm9xc3V4e3x9fv//////////////////////////////////////gYGAgICAgICAgYGCg4SEhYWEhISEhIOCgX9+fXx8fHx7enl4d3Z1dHNzcnJxb25tbG1vcHJ0dnd3dnZ2d3h3eHp+hv//////////////////////////////////////gYGBgYCAf39/gICBgoODhIWGh4eGhYOCgX9+fHt7e3t7e3t6eXl4d3Z1dXNwbm5tbGxucHJ0dnh5eXl5eHh4d3l8hf//////////////////////////////////////gICCgoGBgIB/f4CAgYKCg4SFhoeHhoSDgoB/fXt6enp6ent7e3x7enl3dXNxb21tbGttb3F0dXd5e3t6eXh4eHh7gv//////////////////////////////////////f3+DgoKBgYB/fn9/gIGBgoKDhIaHhoWEg4GAfn17eXl5eXl6enp7fHt5dnRycG1sbGtsbnFzdXZ4ent7enl5eHh6goj/////////////////////////////////////f3+Dg4OCgoGAf35+f4CAgYGCg4SFh4aFhIKBf358enl4eHh4eXp6ent6eHVzcW9sa2tsbnBydHZ4eXt8fHt6enl5gYP/////////////////////////////////////gICBg4SEg4KBgH9/fn5/gICBgYOEhYaFhIOCgH99e3p4d3d3eHh5eXp6eXd1c3Bua2tsbW9xc3V3eXp8fX18e3p6gIP/////////////////////////////////////fn6CgoSEhIOCgYGAf35+f39/gIGCg4SFhYSDgYB+fXt6eHd2d3d3eHh4eXl4dXNwbmtsbW9xcnR2eHp8fX5+fXx7fYOH////////////////////////////////////fHyDg4ODhISDgoKBgH9+fn5/f4CAgYGCg4SDgoB/fnx7eXh3dnZ2d3d3eHh5eHVzcG1sbW9xcnR2eHp8fX5/f35+fX6H////////////////////////////////////fHyEhIODg4SEg4OCgYB/f359fn5/f3+AgYKDgYB+fnx8e3p4d3Z1dnZ2d3d3eHd1cnBtbW9xc3V2eHp7fX5/gICAfn+B3v//////////////////////////////////e3uEhIODg4OEhIODgoGBgH9+fn19fX1+f4CAf359fXx8e3t5eHd2dXV1dnZ2d3d2dHFvbnByc3V2eHp7fH1+gIGAgIGD4v//////////////////////////////////e3uEhYSEhISEhISDg4KCgYB/fn59fXx9fX19fX19fXx8e3t6eXh3dnV2dnZ2dnZ2dXNycHFzdHZ3eXp7fH1+f4GBgYOE5f//////////////////////////////////cnJ2en+BgYKCgYB/fn59fHx8e3l4d3V1dHV2d3l6e3t6eXh3dXRzcnJxcG9ubm1ucHFxcHBwcHBwcnh2dHV1dnZ3d3h4fYKDg///////////////////////////////gYGCgoOEhISFhYSDgoGAf35+fn19fX19fn59fn59fX18e3t6enp5eXl5eXl5eHd1cnJ1d3h5eXp7e3x8fX19f4GChIWIi///////////////////////////////////fn6CgoKDg4ODg4OEhYSDgoGAf39/f39/fnx7fHx8fH19fXx8e3t7e3t7e3t6enl3dXFzdXh6e3x9fn5+fXx7fYGEhYeL7///////////////////////////////////e3uCgoKCgYGBgYGBgoODhIOCgYGAgH9+fHt6enl5eXp7fH1+fX18fHx8fHx8e3p5d3Nxc3Z4e31/gH99fXx7e36CiIqP////////////////////////////////////eXmDhISDgoKBgICAgYGCgoOEhIODgYB+fXt6enl5eXl5ent8fn9/f39/f35+fXx7enZxcnV3enx/gIB/fn59fHyAiY6S////////////////////////////////////eHiBhYWEg4KCgYB/f4CAgYGCgoOCgYB+fXt6eXh4d3d4eHl6e3x+f4GBgYB/fn18e3hzcXN2eHt9foCAf39+fXx9hI7/////////////////////////////////////fHyChoaFhISDgoGAf39/gICBgYGCgYB/fXx7enl4eHd3d3h4eXt8fX+AgoGAf359e3l2cnN1d3p8fX+AgIB/fn59gYr+////////////////////////////////////d3eDhoiHhoWEg4KBgH9/f39/f4CAgYF/fXx8e3p5eXh3d3Z3eHl6e31+gIGBgH59fHl3dHR1d3l6fH5/gIGAgH9/f4b7////////////////////////////////////enqCh4eIh4aFhIOCgoGAf35+fn5/f39/fX18fHt6enl4eHd2dnd4ent8fX+AgH9+e3p3dXZ3eHl6e3x+f4GCgYGAgIOJ////////////////////////////////////fHyCh4aHh4eGhYSDgoGBgH9+fX19fX5+fXx8fHx7enp5eHh3dnZ2d3l6e3x+f39+fHp3dnd4eXp7fH19f4CCgoKBgYGH/P//////////////////////////////////fn6FhoaFhoaHhoWEg4KBgYB/fn18fHx8fHx8e3t7e3p6eXh4d3Z2dXZ3eXp7e3t6enl3eHh5ent8fX5+f4CBgoOCgoGE////////////////////////////////////f3+FhYWEhIWFhoaFhIOCgYCAf359fHt6e3t7enp6ent6eXl4d3d2dXV1dXZ4eHd2dnVzeHp6e3x9fn9/f4CBgoODg4KC////////////////////////////////////gIB/gYOEhISEhYWFhYSDgoGAf39+fXx7e3t7enp6enp6enp5eHd3dnV1dHR1dHNycnFvbWpwfX5+f4CAgIGCg4SEhIP/////////////////////////////////////bm5vcG9ua2lnZWFdWYiHhoaFhYSDgoFpf39/f35+fn5+fn5+fX18e3p5eXh3dnV0c3Jxb2xoZWZoaWlpaWlnZXd8h4iHh///////////////////////////////////aWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpa4CAgYCAf39/f39+fn19fHx7e3p4d3V0c3Jxb2xoZGRhXWRrcnmAh46VnKOqsbi/xs3t7u7t7Orl3tvY19fY2NjY2dfTz8/PaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpa4CAgYCAf39/f39+fn19fHx7e3p4d3V0c3Jxb2xoZGRhXWRrcnmAh46VnKOqsbi/xs3t7u7t7Orl3tvY19fY2NjY2dfTz8/P'),c=>c.charCodeAt(0));
  const arkhamCenterU=1080, arkhamCenterV=534, arkhamSlices=320;
  const arkhamBeds=[
    [0,12],[.112,11.88],[.158,11.52],[.205,10.42],[.242,8.86],
    [.33,8.48],[.395,8.37],[.441,7.66],[.482,5.48],
    [.565,4.96],[.642,4.63],[.704,3.67],[.740,1.71],
    [.813,.94],[.881,.47],[.938,-.42],[1,-1.27]
  ];
  function shoreDistance(dx,dz){
    let outer=Infinity;
    for(let i=0;i<arkham.length;i++){
      const a=arkham[i],b=arkham[(i+1)%arkham.length];
      const ex=b[0]-a[0],ez=b[1]-a[1],ox=a[0]-arkhamCenterU,oz=a[1]-arkhamCenterV;
      const det=dx*ez-dz*ex;
      if(Math.abs(det)<1e-9)continue;
      const ray=(ox*ez-oz*ex)/det,t=(ox*dz-oz*dx)/det;
      if(ray>=0&&t>=-1e-8&&t<=1+1e-8)outer=Math.min(outer,ray);
    }
    return outer;
  }
  function sampleCliffFace(model,section,along,height){
    const x=(section+.17+along*.66)*95/3,y=(.09+.82*arkhamClamp(height))*39;
    const a=Math.floor(x),b=Math.floor(y),f=x-a,g=y-b,k=model*3840+b*96+a;
    const blend=(arkhamFaceDepth[k]*(1-f)+arkhamFaceDepth[k+1]*f)*(1-g)+
      (arkhamFaceDepth[k+96]*(1-f)+arkhamFaceDepth[k+97]*f)*g;
    return (blend-128)/127;
  }
  function cliffProfile(angle,bed,y){
    const sector=((angle/(Math.PI*2)+1)%1)*16;
    // Seams in the upper, middle and tidal beds are offset in plan.
    const phase=sector+(bed%5)*.195+Math.floor(bed/5)*.43+.18*Math.sin(angle*3+bed*.43);
    const j=Math.floor(phase),t=phase-j,w=arkhamEase(t);
    const read=(i,s)=>{
      const slot=((i%16)+16)%16;
      const model=(slot*5+Math.floor(bed/4)*3+Math.floor(slot/3))%6;
      const section=(Math.floor(slot/2)+bed+slot%2)%3;
      return sampleCliffFace(model,section,slot%2===0?s:1-s,y);
    };
    return read(j,t)*(1-w)+read(j+1,t)*w;
  }
  const arkhamRings=Array.from({length:arkhamSlices},(_,i)=>{
    const angle=i*Math.PI*2/arkhamSlices,dx=Math.cos(angle),dz=Math.sin(angle);
    const outer=shoreDistance(dx,dz),inner=Math.min(outer-12,Math.min(
      (dx<0?66.2:71.8)/Math.max(Math.abs(dx),1e-6),44.3/Math.max(Math.abs(dz),1e-6)));
    const width=outer-inner;
    const pointyCove=Math.cos(angle*3+.9);
    const longFault=.090*Math.sin(5*angle-.5)+.039*Math.cos(13*angle+1.2);
    const triangular=x=>4*Math.abs(x-Math.floor(x+.5))-1;
    const jointPhase=angle/(Math.PI*2)*39+.34*Math.sin(angle*6+.9);
    const seam=jointPhase-Math.floor(jointPhase);
    const cleft=Math.pow(Math.max(0,1-Math.min(seam,1-seam)/.26),2);
    const shoreRibs=triangular(jointPhase)*1.25+triangular(jointPhase*.512+.34)*1.31;
    const stratified=arkhamBeds.map(([q,y],j)=>{
      const crest=Math.sin(Math.PI*q);
      const rockFace=cliffProfile(angle,j,(y+1.3)/13.3);
      const split=triangular(jointPhase+j*.173+.15*Math.cos(angle*7-j*.19));
      const terrace=longFault+.062*Math.cos(angle*8+j*.92)+.043*split;
      const jetty=Math.exp(-((q-.77)**2)/.019)*shoreRibs;
      const radius=inner+width*(q+crest*terrace)+
        crest*(rockFace*4.20+split*1.20-(1.55+.68*Math.cos(j*.65))*cleft+jetty);
      const slope=y+crest*(1.36*pointyCove+1.01*Math.sin(angle*4-j*.29)+
        (.69*split-.79*cleft)+.73*rockFace);
      return [radius,slope,rockFace];
    });
    // Maintain the succession of rock beds where the summit meets a headland.
    for(let j=1;j<stratified.length-1;j++){
      const [radius]=stratified[j],previous=stratified[j-1][0];
      const outerMargin=(stratified.length-1-j)*.41;
      stratified[j][0]=Math.max(previous+.41,Math.min(outer-outerMargin,radius));
    }
    return {dx,dz,inner,outer,beds:stratified};
  });
  function arkhamRoadCut(u,v,y){
    if(u>=1013)return y;
    const ramp=arkhamRamp(u),lateral=v-arkhamLane(u),dist=Math.abs(lateral);
    // Leave two exposed shoulders along the bend as part of the same beds.
    // Their staggered crests rise beyond the walk and its stone parapet.
    const north=lateral<0,offset=dist-(north?17.1:20.5);
    const along=(u-(north?981:993))/(north?15.5:13);
    const ridge=Math.exp(-(along*along+offset*offset/52));
    const fissure=.84+.16*Math.sin(u*.82+lateral*.17);
    const shoulder=ridge*fissure*(north?4.7:3.6)*
      arkhamEase((dist-8.8)/4.1)*(1-arkhamEase((u-1002)/11));
    return ramp+(y-ramp)*arkhamEase((dist-8.8)/18.5)+shoulder;
  }
  function arkhamHeight(u,v){
    const x=u-arkhamCenterU,z=v-arkhamCenterV,r=Math.hypot(x,z);
    const phase=((Math.atan2(z,x)/(Math.PI*2)+1)%1)*arkhamSlices;
    const i=Math.floor(phase),a=arkhamRings[i],b=arkhamRings[(i+1)%arkhamSlices],f=phase-i;
    if(r<=a.inner+(b.inner-a.inner)*f)return arkhamRoadCut(u,v,arkhamY);
    const sample=(k,j)=>a.beds[k][j]+(b.beds[k][j]-a.beds[k][j])*f;
    for(let k=1;k<arkhamBeds.length;k++){
      const outer=sample(k,0);
      if(r<=outer){
        const inner=sample(k-1,0),y=sample(k-1,1);
        return arkhamRoadCut(u,v,y+(sample(k,1)-y)*arkhamClamp((r-inner)/(outer-inner)));
      }
    }
    return arkhamRoadCut(u,v,-1.27);
  }
  function arkhamGrade(u,v){return Math.hypot(arkhamHeight(u+.5,v)-arkhamHeight(u-.5,v),arkhamHeight(u,v+.5)-arkhamHeight(u,v-.5));}
  const islands = [main,manor,arkham];
  const islandBounds=new Map(islands.map(p=>[p,[Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1]))]]));
  const bridges = [
    { name:'Storage Causeway', path:[[-16,647],[33,648],[91,654]], width:15, brass:true },
    { name:'Manor Bridge', path:[[508,272],[508,239],[510,222],[510,213]], width:15, brass:true },
    { name:'Arkham Bridge', path:[[901,514],[926,525],[945,534],[955,534]], width:15 },
  ];
  const harborDecks=[
    {u:874,v:786,w:54,d:12,drive:false},
    {u:854,v:817,w:73,d:17,drive:true},
    {u:842,v:834,w:21,d:40,drive:true},
    {u:848,v:865,w:59,d:11,drive:true},
    {u:904,v:834,w:8,d:31,drive:false},
    {u:825,v:844,w:17,d:12,drive:true}
  ];
  const ferryBoarding=[{u:924.8,v:791.08,w:6.4,d:1.84,drive:false},{u:930.25,v:788.75,w:5.1,d:4.17,drive:false}];
  const laughingPier={u:546,v:942,w:92,d:97,drive:false};
  const quayWheel={u:615,v:1080,radius:18.2,height:19.0,bay:1074.8};
  const wheelApproach={u:606,v:1039,w:18,d:25,drive:false};
  const wheelWharf={u:590,v:1064,w:50,d:32,drive:false};
  const isLaughingPier=deck=>deck===laughingPier||deck===wheelApproach||deck===wheelWharf;
  const gardenGround={u:524,v:902,w:52,d:40};
  const signalGround={u:642,v:900,w:43,d:30};
  const waterfrontWalk=[
    [[641,887],[641,896]],[[641,896],[592,896]],[[592,896],[590,948]],
    [[592,896],[550,896]],[[550,896],[550,908]],[[641,896],[663,896]],[[663,896],[663,906]]
  ];
  const harborWalkable=[...harborDecks,...ferryBoarding,laughingPier,wheelApproach,wheelWharf];
  const harborDeckAt=(u,v,r=0)=>harborWalkable.find(d=>
    u>=d.u+r&&u<=d.u+d.w-r&&v>=d.v+r&&v<=d.v+d.d-r);
  const ridgeMouths=[
    {a:[200,350],b:[304,334],toward:[18,-28.92]},
    {a:[396,339],b:[500,339],toward:[-13,-15]}
  ];
  function ridgeStreetBoundary(mouth,u,v){
    const {a,b,toward}=mouth,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    const nx=dz/l,nz=-dx/l;
    const shift=(6.5-(u-a[0])*nx-(v-a[1])*nz)/(toward[0]*nx+toward[1]*nz);
    return [u+shift*toward[0],v+shift*toward[1]];
  }
  const ridgePath=[
    [...ridgeStreetBoundary(ridgeMouths[0],272,338.92),0],[290,310,3.2],[319,303,5.9],[348,302,6.2],
    [418,302,6.2],[447,307,5.6],[467,324,2.2],[...ridgeStreetBoundary(ridgeMouths[1],480,339),0]
  ];
  const ridgeDeckHalf=5.2, ridgeWalkHalf=7.0;
  const ridgeSegments=ridgePath.slice(1).map((b,i)=>{
    const a=ridgePath[i], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    return {a,b,length,ux:(b[0]-a[0])/length,uz:(b[1]-a[1])/length};
  });
  function ridgeOffset(i,d){
    const a=ridgeSegments[Math.max(0,i-1)],b=ridgeSegments[Math.min(i,ridgeSegments.length-1)];
    const divisor=1+a.ux*b.ux+a.uz*b.uz,[u,v]=ridgePath[i];
    const x=u-(a.uz+b.uz)*d/divisor,z=v+(a.ux+b.ux)*d/divisor;
    if(i===0)return ridgeStreetBoundary(ridgeMouths[0],x,z);
    if(i===ridgePath.length-1)return ridgeStreetBoundary(ridgeMouths[1],x,z);
    return [x,z];
  }
  function ridgeJoinFootprints(half){
    const last=ridgePath.length-1;
    return [0,last-1].map(i=>[
      ridgeOffset(i,-half),ridgeOffset(i+1,-half),ridgeOffset(i+1,half),ridgeOffset(i,half)
    ]);
  }
  function ridgeAt(u,v,range=ridgeWalkHalf+1){
    if(u<258||u>494||v<269||v>351)return null;
    let nearest=null;
    for(const seg of ridgeSegments){
      const {a,b,length,ux,uz}=seg;
      const t=Math.max(0,Math.min(1,((u-a[0])*ux+(v-a[1])*uz)/length));
      const dist=Math.hypot(u-a[0]-t*length*ux,v-a[1]-t*length*uz);
      if((!nearest||dist<nearest.dist)&&dist<range)
        nearest={dist,y:a[2]+(b[2]-a[2])*t};
    }
    return nearest;
  }
  const ridgeHouseLots=[
    {u:291,v:287,w:8.0,d:12,level:4.35},
    {u:301,v:285,w:8.0,d:13,level:5.12},
    {u:311,v:283,w:8.0,d:13,level:5.75},
    {u:327,v:278,w:16,d:16,level:6.2},
    {u:346,v:278,w:19,d:16,level:6.2},
    {u:390,v:278,w:17,d:16,level:6.2},
    {u:409,v:278,w:18,d:16,level:6.2}
  ];
  const ridgeTerraces=[[289,284,300,302,4.35],[300,282,310,301,5.12],[310,280,321,299,5.75],
    [322,275,365,297,6.2],[388,275,429,297,6.2]];
  const ridgeTerraceAt=(u,v)=>ridgeTerraces.find(([a,b,c,d])=>u>a&&u<c&&v>b&&v<d);
  const onRidgeTerrace=(u,v)=>Boolean(ridgeTerraceAt(u,v));
  const underpassAt=(u,v)=>u>367.2&&u<382.8&&v>284&&v<340;
  // Shared physical ground for the Burnside escarpment and its two road embankments.
  function ridgeGround(u,v,deck=ridgeAt(u,v,24)){
    if(u<260||u>492||v<266||v>350)return 0;
    if(v>315&&streetEdge(u,v)<2.65)return 0;
    const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    const cut=(v>282&&v<341)?ease((Math.abs(u-375)-7.9)/5.6):1;
    if(!cut)return 0;
    const shelf=(gap,width,level)=>{
      if(gap>=width)return 0;
      const f=Math.max(0,gap/width),t=ease(f);
      const seam=Math.sin(u*.31+v*.23);
      const slot=Math.floor(u/7),shape=sampleCliffFace((slot+6)%6,slot%3,u/7-slot,1-f);
      const beds=.087*Math.sin(f*22+seam*.60)+.048*Math.sin(f*41+u*.27-v*.17);
      const fault=.035*Math.cos(u*.88-v*.31)+.075*shape;
      const steps=beds+fault;
      return level*Math.max(0,1-t+steps*Math.sin(Math.PI*f));
    };
    let earth=0;
    if(deck){
      const width=14+2.1*Math.cos(u*.12)+1.4*Math.sin(u*.29);
      earth=shelf(deck.dist-6.75,width,Math.max(0,deck.y-.165));
    }
    for(const [a,b,c,d,h] of ridgeTerraces){
      const gap=Math.hypot(Math.max(0,a+.12-u,u-c+.12),Math.max(0,b+.12-v,v-d+.12));
      earth=Math.max(earth,shelf(gap,11.4+1.7*Math.sin(u*.33),h-.105));
    }
    if(v>313&&(!deck||deck.dist>6.8)){
      // Leave ordinary roads and their sidewalks at street level where the grade ends.
      const streetSide=ease((streetEdge(u,v)-1.75)/4.2);
      const shoulder=deck?1-ease((deck.dist-6.8)/3.8):0;
      earth*=Math.max(streetSide,shoulder);
    }
    for(const x of [340,414]){
      if(v<309||v>325.9||Math.abs(u-x)>1.85)continue;
      const tread=6.315*(1-(v-309)/16.9);
      earth=Math.min(earth,Math.max(0,tread-.24));
    }
    return earth*cut;
  }
  const ridgeLevel=(u,v,y)=>{
    const terrace=ridgeTerraceAt(u,v);
    if(terrace&&y>terrace[4]-1.4)return terrace[4];
    const deck=ridgeAt(u,v,24);
    if(deck&&deck.dist<=ridgeWalkHalf&&(!underpassAt(u,v)||y>=2.5))
      return deck.y+(deck.dist>ridgeDeckHalf?.115:Math.min(.042,deck.y*.05));
    const ground=ridgeGround(u,v,deck);
    return ground>.075?ground:null;
  };
  const districtObstacles=[];
  const roads = [
    [[[490,924],[490,876],[500,730],[500,504],[500,339],[507,303],[508,272]],19],
    [[[118,503],[261,504],[393,505],[500,504],[681,504],[870,505],[907,515]],18],
    [[[117,728],[256,730],[394,729],[500,730],[685,727],[855,727],[901,698]],18],
    [[[150,816],[244,883],[397,878],[490,876],[701,879],[814,844],[851,802],[870,727],[871,597],[870,505]],13],
    [[[393,505],[393,624],[394,729],[397,878]],12],
    [[[680,385],[681,504],[683,617],[685,727],[701,879]],13],
    [[[125,503],[132,621],[134,728],[150,816]],12],
    [[[140,622],[266,623],[393,624],[500,624]],11],
    [[[500,603],[615,603],[683,617],[871,597]],12],
    [[[500,339],[578,321],[635,341],[680,385],[747,371],[843,390],[881,432]],13],
    [[[145,397],[200,350],[304,334],[396,339],[500,339]],13],
    [[[84,654],[134,658]],15],
    [[[225,504],[226,622],[226,642]],10],
    [[[317,505],[317,624],[319,728],[321,815],[326,869]],12],
    [[[391,340],[392,366]],10],
    [[[322,438],[397,438],[500,438],[567,438],[635,439],[682,437]],12],
    [[[231,350],[232,433],[232,503]],11],
    [[[568,438],[568,504]],11],
    [[[634,342],[635,438],[635,504]],12],
    [[[610,507],[610,600],[610,728]],11],
    [[[765,506],[765,599]],11],
    [[[500,662],[566,662],[610,662],[683,663]],11],
    [[[135,815],[245,814],[321,815],[396,815]],11],
    [[[500,818],[544,818],[681,819],[704,821]],12],
    [[[540,733],[544,818],[544,875]],11],
    [[[844,390],[840,467],[870,505]],10],
    [[[765,506],[765,460]],10],
    [[[374.8,337.9],[374.8,289.5]],8.0],
    [[[840.4,814],[854.5,825.5],[875,825.5]],8.3],
    [[[805,846.8],[828,848.5],[850,850]],8.0],
  ];
  // The height describes the exterior envelope. Ground-floor rooms are what this release opens.
  const buildings = [
    ['old-1','8 Kane Street',177,548,12,22,8,'brick','home','south'],
    ['old-2','14 Kane Street',250,548,15,24,11,'brickRed','home','south'],
    ['old-3','37 Finger Avenue',205,652,12,24,11,'stone','home','north'],
    ['old-4','45 Finger Avenue',286,652,19,24,8,'brickRed','home','north'],
    ['hill-1','6 Burnside Lane',190,375,20,18,8,'plaster','home','north'],
    ['hill-2','12 Burnside Lane',281,365,23,22,10,'brick','home','north'],
    ['hill-3','Hilltop Villa',366,374,29,25,11,'plaster','home','north'],
    ['hill-4','Garden Estate',437,366,35,28,13,'stone','home','north'],
    ['wayne','Wayne Tower',552,543,48,42,108,'tower','tower','north'],
    ['police','GCPD Headquarters',749,638,54,38,29,'stone','police','south'],
    ['theatre','Monarch Theatre',434,773,43,30,19,'brickRed','theatre','north'],
    ['cityhall','Gotham City Hall',583,759,58,35,32,'plaster','civic','north'],
    ['iceberg','Iceberg Lounge',739,804,44,30,13,'slate','club','west'],
    ['asylum','Arkham Asylum',1036.8,497,51.2,74,36,'asylumStone','asylum','west'],
    ['central-terminal','Gotham Central Station',702,443,46,34,24,'limestone','station','east'],
  ].map(([id,name,u,v,w,d,h,skin,kind,face])=>({id,name,u,v,w,d,h,skin,kind,face,open:false,detail:null,proxy:null,room:null}));
  for(let i=0;i<ridgeHouseLots.length;i++){
    buildings.push({id:'ridge-'+i,name:'Burnside Terrace '+(i+1),...ridgeHouseLots[i],
      h:12+i%3,skin:i%2?'brownstone':'brickRed',kind:'home',face:'south',open:false,detail:null,proxy:null,room:null});
  }
  const originalPark=[333,562,42,37];
  const parkOutline=[[352.55,516.0],[383.7,516.0],[384.34,615.45],
    [326.95,615.45],[326.73,544.25],[352.55,544.25]];
  const parkEntryPoints=[[367.6,516.0],[384.04,567.8],[355.4,615.45],[326.81,570.65]];
  const parkContains=(u,v)=>u>326.6&&u<384.6&&v>515.8&&v<615.7&&inside(u,v,parkOutline);
  const botanicalParcel=[514,893,83,25];
  const parks = [
    [164,448,49,37],[582,390,35,35],[765,416,47,52],originalPark,
    [155,780,49,23],[283,893,66,21],botanicalParcel,[781,532,47,41]
  ];
  const colors={
    asylumStone:'#646c78', asylumTrim:'#969eaa', asylumRoof:'#394754', foreshore:'#3a434b', loam:'#323d34', sod:GAME_GRASS_COLOR, hedge:'#394d40',
    leaf:'#405847', bark:'#554540', walk:'#666873', asphalt:'#343947', mortar:'#34313b',
    brick:'#605354', brickRed:'#744b4a', stone:'#6a6b74', plaster:'#a19a8d',
    tower:'#4b5c71', slate:'#344858', metal:'#283640', tin:'#627178', roof:'#303849',
    grit:'#4d5359', ivory:'#a29378', brass:'#9a6e48', yellow:'#bf9c56', paint:'#c4c6ba',
    dark:'#202635', glass:'#30465c', dusk:'#233950', white:'#ffe8b2',
    amber:'#edb565', cold:'#82c7e4', red:'#eb5948', pink:'#eb7fa7', green:'#80c6b0',
    timber:'#594238', tile:'#6a666a', rug:'#653c44', velvet:'#343b56',
    rock:'#3b4656', shale:'#566277', pool:'#225769', fence:'#313e46',
    brownstone:'#6f4e42', limestone:'#938678', concrete:'#676e74', zinc:'#39535c',
    oxidized:'#41685d', blueGlass:'#2e455d', blueSteel:'#32414b', canvas:'#722c40',
    terracotta:'#754d45', cream:'#bfb394', rubber:'#171e27', silver:'#919a9f',
    mint:'#56bf80', hydrantRed:'#9e392c', cobbles:'#96908b', mulch:'#65534a', streetDirt:'#51483e', yellowPaint:'#bb9b56',
    leafSun:'#667655', leafCool:'#455c49', leafDark:'#354837', copperLeaf:'#8b6b48', windowWarm:'#c88c58',
    reveal:'#242831', bronzeStatue:'#566960', copperRoof:'#426e62',
    parkBrick:'#817774', flowerCream:'#e4ba8a', flowerRose:'#c2838b',
    parkWater:'#2a5662', streamWater:'#91b9c1', conservatoryGlass:'#94b5a5',
    lilyGreen:'#537f43', lilyLight:'#78924a', lilyDeep:'#375f43', lilyVein:'#a0b56b', petalPink:'#e69bb2', petalIvory:'#fff0d5', petalGold:'#e6b34d',
    koiOrange:'#e3a15c', koiWhite:'#efe4cb', koiRed:'#a84c39', koiBlack:'#35494d', koiFin:'#c87955', fishEye:'#161d25',
    gardenLeaf:'#5d8241', gardenYoung:'#96ad56', gardenVine:'#4b6937', gardenFruit:'#b74f36', gardenGold:'#d9ae4e', gardenSoil:'#514135', floraMixed:'#ffffff', tomatoRed:'#c34831', tomatoGold:'#d6a13c', tomatoGreen:'#789343'
  };
  const materials={};
  for(const [name,hex] of Object.entries(colors)){
    const m=new B.StandardMaterial('Gotham '+name,scene);
    m.diffuseColor=B.Color3.FromHexString(hex);
    m.specularColor.set(.08,.079,.094);
    if(['white','amber','cold','red','pink','green','cyan','rose','mint'].includes(name)){
      m.emissiveColor=m.diffuseColor.scale(.72);
      m.specularColor.set(0,0,0);
    }
    if(['glass','dusk','blueGlass','pool','tile','tin','brass','silver'].includes(name)){
      const metal=['brass','tin','silver'].includes(name);
      m.specularColor.set(metal?.34:.19,metal?.27:.25,metal?.19:.34);
      m.specularPower=metal?34:72;
    }
    if(name==='asphalt'){
      m.specularColor.set(.055,.068,.084);
      m.specularPower=19;
    }
    materials[name]=m;
  }
  materials.floraMixed.backFaceCulling=false;
  materials.floraMixed.specularColor.set(.025,.025,.025);
  // Starting layout state from .249, independent of surface texture generation.
  let rng=3357028114;
  const earthScale=8;
  function random(){
    rng=(Math.imul(1664525,rng)+1013904223)>>>0;
    return rng/4294967296;
  }
  function texture(key, pattern){
    const size=256, tex=new B.DynamicTexture('Gotham '+key+' color',{width:size,height:size},scene,true);
    const c=tex.getContext(), img=c.createImageData(size,size), heights=new Float32Array(size*size);
    const isRoad=key==='asphalt', bricks=pattern==='brick', slabs=pattern==='slab', setts=pattern==='setts';
    const ashlar=pattern==='ashlar', masonry=bricks||slabs||setts||ashlar;
    const unit=bricks?16:setts?32:ashlar?64:128;
    const mortarWidth=bricks?1.22:setts?2.4:1.7;
    function hash(x,y){
      const n=Math.imul(x+511,374761393)^Math.imul(y+819,668265263);
      return ((Math.imul(n^(n>>>13),1274126177)>>>8)&255)/255;
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=y*size+x, row=Math.floor(y/unit), tile=Math.floor((x+(row%2)*unit)/ (unit*2));
      const dx=(x+(row%2)*unit)%(unit*2),dy=y%unit;
      const seam=Math.min(dx,2*unit-dx,dy,unit-dy);
      const relief=masonry?Math.min(1,seam/mortarWidth):0;
      const broad=(Math.sin(x*Math.PI/32+Math.cos(y*Math.PI/64))*Math.cos(y*Math.PI/32))*.5;
      const weather=hash(x,y), grain=(weather-.5)*(isRoad?25:17);
      const tileTone=masonry?(hash(tile,row)-.5)*32:0;
      const crack=slabs&&Math.abs((x+Math.sin(y*.15)*6+Math.sin(y*.04)*9)%133)<.65?17:0;
      const pebbles=isRoad&&weather>.963?21:0;
      const cloud=Math.cos(x*Math.PI/128+1.7*Math.sin(y*Math.PI/128))*
        Math.sin(y*Math.PI/64-.6*Math.sin(x*Math.PI/128));
      const oil=isRoad?22*Math.max(0,cloud-.21)+9*Math.pow(Math.abs(broad),3):0;
      const dirt=masonry?9*Math.max(0,cloud+.35)+5*(1-relief)*weather:0;
      const floor=masonry?Math.round((1-relief)*(bricks?50:42)):0;
      const grassVariation=key==='sod'?18*Math.sin(x*.047+Math.cos(y*.062))*Math.cos(y*.052)+8*Math.sin(x*.19+y*.11):0;
      const shade=(isRoad?172:203)+grain+tileTone+broad*12+pebbles-floor-crack+grassVariation-oil-dirt;
      img.data[i*4]=shade;img.data[i*4+1]=shade+(key==='sod'?-2:0);img.data[i*4+2]=shade-4;img.data[i*4+3]=255;
      heights[i]=relief*(bricks?.86:.57)+weather*(isRoad?.13:.065)-(crack?.25:0);
    }
    c.putImageData(img,0,0);
    tex.wrapU=B.Texture.WRAP_ADDRESSMODE;tex.wrapV=B.Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel=8;tex.update();
    materials[key].diffuseTexture=tex;
    if(pattern==='earth'||key==='timber'||key==='plaster'||key==='roof')return;
    const bump=new B.DynamicTexture('Gotham '+key+' normal',{width:size,height:size},scene,true);
    const normalContext=bump.getContext(), normalImg=normalContext.createImageData(size,size);
    const at=(x,y)=>heights[(y&255)*size+(x&255)];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const a=(at(x-1,y)-at(x+1,y))*.69,b=(at(x,y+1)-at(x,y-1))*.69;
      const d=Math.hypot(a,b,1);
      normalImg.data[i]=128+a/d*127;normalImg.data[i+1]=128+b/d*127;
      normalImg.data[i+2]=128+127/d;normalImg.data[i+3]=255;
    }
    normalContext.putImageData(normalImg,0,0);bump.update();
    bump.anisotropicFilteringLevel=4;
    materials[key].bumpTexture=bump;
  }
  for(const k of ['asphalt','walk','stone','brick','brickRed','plaster','tile','roof','brownstone','terracotta','concrete','limestone','timber','cobbles','sod','mulch','parkBrick']){
    const pattern=['brick','brickRed','brownstone','terracotta'].includes(k)?'brick':
      ['walk','stone','concrete','limestone','tile','parkBrick'].includes(k)?'slab':k==='cobbles'?'setts':
      ['sod','mulch'].includes(k)?'earth':'grain';
    texture(k,pattern);
  }
  materials.windowWarm.emissiveColor=materials.windowWarm.diffuseColor.scale(.30);

  // All nearby panes share three small painted surface maps. Lower floors get blinds,
  // display silhouettes and reflected sky even while the actual room is streamed out.
  const glazingKeys=['paneDark','paneAmber','paneShop','paneOffice'];
  const glazingPalette=[
    ['#4d6680','#273c54','#121e2b',false,false],
    ['#856749','#d5a36b','#663c29',true,false],
    ['#6d564f','#d39b65','#53352b',true,true],
    ['#718e90','#4f7276','#223745',true,false]
  ];
  for(let i=0;i<glazingKeys.length;i++){
    const [upper,center,lower,lit,retail]=glazingPalette[i];
    const tex=new B.DynamicTexture('Gotham '+glazingKeys[i],{width:64,height:64},scene,true);
    const c=tex.getContext(), background=c.createLinearGradient(0,0,0,64);
    background.addColorStop(0,upper);background.addColorStop(.37,center);background.addColorStop(1,lower);
    c.fillStyle=background;c.fillRect(0,0,64,64);
    if(retail){
      c.fillStyle='#302832';
      c.fillRect(0,52,64,12);c.fillRect(6,42,13,10);c.fillRect(24,37,12,15);c.fillRect(45,45,14,7);
      c.fillStyle='rgba(255,219,152,.76)';c.fillRect(8,8,8,2);c.fillRect(48,8,8,2);
    }else if(lit){
      c.fillStyle='rgba(26,28,40,.28)';
      for(let j=3;j<44;j+=4)c.fillRect(0,j,64,1);
      c.fillStyle='rgba(38,28,30,.34)';c.fillRect(1,0,11,64);c.fillRect(54,0,10,64);
    }else{
      c.fillStyle='rgba(15,27,42,.46)';
      for(let j=0;j<8;j++)c.fillRect(j*8,34+(j*13)%15,8,30);
    }
    const sheen=c.createLinearGradient(0,18,64,38);
    sheen.addColorStop(0,'rgba(160,189,212,0)');sheen.addColorStop(.42,'rgba(160,189,212,0)');
    sheen.addColorStop(.52,'rgba(181,207,220,.19)');sheen.addColorStop(.67,'rgba(175,200,219,0)');
    c.fillStyle=sheen;c.fillRect(0,0,64,64);
    tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;tex.update();
    const m=new B.StandardMaterial('Gotham '+glazingKeys[i],scene);
    m.diffuseTexture=tex;m.emissiveTexture=tex;
    m.emissiveColor.set(lit?.53:.19,lit?.49:.23,lit?.46:.29);
    m.specularColor.set(.20,.25,.31);m.specularPower=63;
    materials[glazingKeys[i]]=m;
  }

  const shadowTexture=new B.DynamicTexture('Shared contact shadow',{width:64,height:64},scene,true);
  const shadowPaint=shadowTexture.getContext(), shadowFade=shadowPaint.createRadialGradient(32,32,0,32,32,31);
  shadowFade.addColorStop(0,'rgba(8,13,23,.76)');
  shadowFade.addColorStop(.36,'rgba(8,13,23,.57)');
  shadowFade.addColorStop(.68,'rgba(10,17,26,.24)');
  shadowFade.addColorStop(1,'rgba(10,17,26,0)');
  shadowPaint.fillStyle=shadowFade;shadowPaint.fillRect(0,0,64,64);
  shadowTexture.wrapU=shadowTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  shadowTexture.hasAlpha=true;shadowTexture.update();
  const shadowMaterial=new B.StandardMaterial('Paved surface contact shadows',scene);
  shadowMaterial.diffuseTexture=shadowTexture;
  shadowMaterial.useAlphaFromDiffuseTexture=true;
  shadowMaterial.disableLighting=true;shadowMaterial.disableDepthWrite=true;
  materials.contactShade=shadowMaterial;
  materials.conservatoryGlass.alpha=.29;
  materials.conservatoryGlass.backFaceCulling=false;
  materials.conservatoryGlass.disableDepthWrite=true;
  materials.conservatoryGlass.specularColor.set(.36,.43,.43);
  materials.conservatoryGlass.specularPower=75;
  materials.streamWater.emissiveColor.set(.13,.23,.27);
  materials.streamWater.specularColor.set(.40,.48,.53);
  materials.parkWater.specularColor.set(.45,.57,.61);
  materials.parkWater.specularPower=62;

  function node(name,parent=root){
    const t=new B.TransformNode(name,scene);t.parent=parent;return t;
  }
  function group(name,parent=root){return {root:node(name,parent),by:new Map()};}
  // Lightweight colliders are captured before decorative geometry is merged.
  const solidCells=new Map(),anchorCells=new Map(),solidCellSize=16;
  function registerSpatial(grid,g,b){
    const cells=[];for(let x=Math.floor(b.u/solidCellSize);x<=Math.floor((b.u+b.w)/solidCellSize);x++)for(let z=Math.floor(b.v/solidCellSize);z<=Math.floor((b.v+b.d)/solidCellSize);z++){const k=x+':'+z;let s=grid.get(k);if(!s)grid.set(k,s=new Set());s.add(b);cells.push([k,s]);}
    b.root=g.root;g.root.onDisposeObservable.addOnce(()=>{for(const [k,s] of cells){s.delete(b);if(!s.size)grid.delete(k);}});
  }
  function spatialLocal(grid,u,v,r){const x0=Math.floor((u-r)/solidCellSize),x1=Math.floor((u+r)/solidCellSize),z0=Math.floor((v-r)/solidCellSize),z1=Math.floor((v+r)/solidCellSize);if(x0===x1&&z0===z1)return grid.get(x0+':'+z0)||[];const out=new Set();for(let x=Math.floor((u-r)/solidCellSize);x<=Math.floor((u+r)/solidCellSize);x++)for(let z=Math.floor((v-r)/solidCellSize);z<=Math.floor((v+r)/solidCellSize);z++)for(const b of grid.get(x+':'+z)||[])out.add(b);return out;}
  const barrierName=name=>/continuous (?:curved stone parapet|mitred bridge handrail|gold mezzanine guardrail|maritime wharf guardrail)|segmented rock-cut road parapet|curved iron bridge handrail|lake bridge gold safety rail|wrought iron park fence rail|arkham fence horizontal rails|outer fence welded horizontal crossrail|slender parapet opening rail|harbor overlook patinated railing|balcony brass top railing|sloping stair handrail|public stair handrail|ferry walk iron safety railing/i.test(name)&&!/temporary/i.test(name);
  function addSegmentCollider(g,name,a,b,width,height){if(!barrierName(name)||/temporary/i.test(g.root.name)||Math.hypot(a[0]-b[0],a[2]-b[2])<.15)return;const pad=Math.max(.08,width*.5,height*.5);registerSpatial(solidCells,g,{u:Math.min(a[0],b[0])-pad,v:Math.min(a[2],b[2])-pad,w:Math.abs(a[0]-b[0])+2*pad,d:Math.abs(a[2]-b[2])+2*pad,a,b,pad,height,bottom:Math.min(a[1],b[1])-1.1,top:Math.max(a[1],b[1])+height*.5});}
  function addBoxCollider(g,name,u,y,v,w,h,d){if(!/^(?:open estate gate pillar|gate wing stone wall|garden fence top rail|(?:solid )?(?:estate|manor) perimeter wall|stone boundary wall|reinforced parking perimeter|street-facing safety parapet|containment cell (?:rear solid|side solid) wall)$/i.test(name))return;registerSpatial(solidCells,g,{u:u-w/2,v:v-d/2,w,d,bottom:y-h/2-(name==='garden fence top rail'?.8:0),top:y+h/2});}
  function solidBlocked(u,v,r,y,body=1.35){for(const b of spatialLocal(solidCells,u,v,r+.2)){if(b.root.isDisposed()||!b.root.isEnabled())continue;const dy=b.root.getAbsolutePosition().y;if(y+body<=b.bottom+dy||y>=b.top+dy+.025)continue;if(b.a){const dx=b.b[0]-b.a[0],dz=b.b[2]-b.a[2],t=Math.max(0,Math.min(1,((u-b.a[0])*dx+(v-b.a[2])*dz)/(dx*dx+dz*dz))),h=b.a[1]+(b.b[1]-b.a[1])*t+dy;if(y+body>h-1.1&&y<h+b.height*.5+.025&&Math.hypot(u-b.a[0]-t*dx,v-b.a[2]-t*dz)<r+b.pad)return true;}else if(Math.hypot(Math.max(0,b.u-u,u-b.u-b.w),Math.max(0,b.v-v,v-b.v-b.d))<r+.012)return true;}return false;}
  function add(g,mesh,u,y,v,key,batched=true){
    const [x,z]=toWorld(u,v);
    mesh.parent=g.root;mesh.position.set(x,y,z);mesh.material=materials[key];mesh.isPickable=false;
    if(batched){if(!g.by.has(key))g.by.set(key,[]);g.by.get(key).push(mesh);}
    return mesh;
  }
  const primitiveSignature=new WeakMap(),primitiveData=new Map();let sharedPrimitives=0;
  // Reuse CPU-side primitive templates, including their original dimensions and UVs.
  const templateEnabled=new URLSearchParams(location.search).get('templates')!=='0',instanceEnabled=new URLSearchParams(location.search).get('instances')!=='0';
  function primitiveMesh(name,type,options){if(!templateEnabled)return null;let mesh=null;try{const key=type+JSON.stringify(options);let data=primitiveData.get(key);if(!data){const factory=B.VertexData[type];if(typeof factory!=='function')return null;data=factory.call(B.VertexData,options);if(primitiveData.size>=192)primitiveData.delete(primitiveData.keys().next().value);primitiveData.set(key,data);}else sharedPrimitives++;mesh=new B.Mesh(name,scene);const copy=new B.VertexData();for(const kind of ['positions','normals','uvs','indices','colors','uvs2','tangents'])if(data[kind])copy[kind]=data[kind].slice();copy.applyToMesh(mesh);return mesh;}catch(error){mesh?.dispose();return null;}}
  let thinSets=0,thinCopies=0;
  function samePrimitive(a,b){if(a.material!==b.material)return false;for(const kind of a.getVerticesDataKinds()){const x=a.getVerticesData(kind),y=b.getVerticesData(kind);if(!x||!y||x.length!==y.length)return false;for(let j=0;j<x.length;j++)if(x[j]!==y[j])return false;}const x=a.getIndices(),y=b.getIndices();if(!x||!y||x.length!==y.length)return false;for(let j=0;j<x.length;j++)if(x[j]!==y[j])return false;return true;}
  function thinRepeated(meshes,g){if(meshes.length<24||!staticBatch(g)||!scene.getEngine().getCaps().instancedArrays||!instanceEnabled)return meshes;const groups=new Map();for(const m of meshes){const key=primitiveSignature.get(m);if(!key||m.scaling.x<=0||m.scaling.y<=0||m.scaling.z<=0||Math.abs(m.scaling.x-m.scaling.y)>.001||Math.abs(m.scaling.x-m.scaling.z)>.001)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m);}const used=new Set();let limit=4;for(const list of groups.values()){if(limit<=0||list.length<24||!list.every(m=>samePrimitive(list[0],m)))continue;const source=list[0];let base=null;try{base=new B.Mesh('Instanced '+source.name,scene);if(typeof base.thinInstanceSetBuffer!=='function'){base.dispose();continue;}source.geometry.applyToMesh(base);base.material=source.material;base.parent=g.root;base.isPickable=false;const matrices=new Float32Array(list.length*16),inv=g.root.computeWorldMatrix(true).clone().invert();for(let j=0;j<list.length;j++){const matrix=list[j].computeWorldMatrix(true).multiply(inv);matrix.copyToArray(matrices,j*16);}base.thinInstanceSetBuffer('matrix',matrices,16,true);base.computeWorldMatrix(true);base.thinInstanceRefreshBoundingInfo?.(true);}catch(error){base?.dispose();console.warn('Instancing fallback',error);continue;}for(const m of list){used.add(m);m.dispose();}limit--;thinSets++;thinCopies+=list.length;}return used.size?meshes.filter(m=>!used.has(m)):meshes;}
  window.gamePrimitiveStats=()=>({templates:primitiveData.size,reused:sharedPrimitives,thinSets,thinCopies});
  function staticBatch(group){return /^(Gotham islands|Wayne Manor mountain|Robinson Park|Wayne estate grounds|Finger Avenue municipal|Batcave headquarters|Batcave actual|Batcave lake|Street detail|Distant |Gotham elevated perimeter rail|Harbor skyline|Storage causeway|Gotham entrance|.* street level$|.* upper facade$)/.test(group.root.name);}
  function* finishSteps(g){
    if(g.sculptedLeaves){
      for(const [key,{positions,indices,colors}] of g.sculptedLeaves){
        const leaf=organicMesh('Batched sculpted forest leaves · '+key,positions,indices,key,g.root);
        leaf.material=twoSidedFinish(key);
        leaf.setVerticesData(B.VertexBuffer.ColorKind,colors);yield;
      }
      g.sculptedLeaves.clear();
    }
    for(const list of g.by.values()){
      if(list.length<2)continue;
      const compatible=new Map();
      // Huge static batches used to render every triangle of a material even if only a corner was visible.
      // Build spatial batches so Babylon's normal camera-frustum culling can reject whole blocks.
      const caveChunk=/^(Batcave headquarters|Batcave actual|Batcave lake)/.test(g.root.name);
      const chunked=caveChunk||/^(Gotham islands|Wayne Manor mountain|Robinson Park|Wayne estate grounds|Finger Avenue municipal)/.test(g.root.name);
      for(const mesh of list){
        let format=mesh.getVerticesDataKinds().sort().join(',');
        if(chunked){mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo().boundingBox,center=b.centerWorld,span=b.maximumWorld.subtract(b.minimumWorld);const scale=caveChunk?32:64;format+=':'+((span.x>scale*2||span.z>scale*2)?'large':Math.floor(center.x/scale)+','+Math.floor(center.z/scale));}
        if(!compatible.has(format))compatible.set(format,[]);
        compatible.get(format).push(mesh);
      }
      for(const list of compatible.values()){
        const meshes=thinRepeated(list,g);if(meshes.length<2)continue;
        const merged=B.Mesh.MergeMeshes(meshes,true,true);
        if(!merged)continue;
        merged.bakeTransformIntoVertices(g.root.computeWorldMatrix(true).clone().invert());
        merged.parent=g.root;merged.isPickable=false;if(staticBatch(g))renderIndex.add(merged);yield;
      }
    }
    g.by.clear();
  }
  function finish(g){for(const _ of finishSteps(g)){} }
  function release(g){
    if(!g)return;
    g.root.dispose(false,false);
  }
  // Reuse the imported architectural meshes across buildings and storeys.
  const wallKit=window.GothamWallKit||{};
  const sculptMasters=new Map(),sculptMaterials=new Map(),sculptGeometries=new Map(),bakedFacadeMaterials=new Map();
  function sculptMaster(id,key){
    const cache=id+':'+key;
    if(sculptMasters.has(cache))return sculptMasters.get(cache);
    const source=wallKit[id];if(!source||!source.p||!source.ix)return null;
    const positions=new Float32Array(Uint8Array.from(atob(source.p),c=>c.charCodeAt(0)).buffer);
    const indices=new Uint16Array(Uint8Array.from(atob(source.ix),c=>c.charCodeAt(0)).buffer);
    let mesh;
    if(sculptGeometries.has(id))mesh=sculptGeometries.get(id).clone('Source architecture '+id+' '+key,null,true);
    else{
      const normals=source.normals?new Float32Array(Uint8Array.from(atob(source.normals),c=>c.charCodeAt(0)).buffer):[],uvs=[];
      if(!source.normals)B.VertexData.ComputeNormals(positions,indices,normals);
      for(let i=0;i<positions.length;i+=3)uvs.push(positions[i]+.5,positions[i+1]+.5);
      mesh=new B.Mesh('Source architecture '+id+' '+key,scene);
      const data=new B.VertexData();Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(mesh);sculptGeometries.set(id,mesh);
    }
    if(!sculptMaterials.has(key)){
      const mat=new B.StandardMaterial('Sculpted masonry '+key,scene);
      const base=materials[key]||materials.stone;
      mat.diffuseColor=base.diffuseColor.scale(.78).add(new B.Color3(.13,.12,.11));
      mat.emissiveColor=mat.diffuseColor.scale(.22);
      mat.specularColor.set(.02,.02,.02);
      if(masonryRepeats.has(key)){
        mat.diffuseColor.copyFrom(base.diffuseColor);
        mat.emissiveColor.copyFrom(base.emissiveColor);
        if(id.endsWith('Wall'))mat.diffuseTexture=base.diffuseTexture;
        else mat.diffuseColor.scaleInPlace(.83);
      }
      mat.backFaceCulling=false;sculptMaterials.set(key,mat);
    }
    mesh.material=sculptMaterials.get(key);mesh.isVisible=false;mesh.isPickable=false;
    if(/^(slate|basalt)(Wall|Corner)$/.test(id)||id==='brickQuoin'||id==='brickBlock'){
      // The visible instances use independent wall width, height and depth.
      // Babylon compiles their shared material using the hidden source mesh.
      mesh.scaling.z=1.001;mesh.computeWorldMatrix(true);
    }
    sculptMasters.set(cache,mesh);return mesh;
  }
  function wallPart(g,id,key,u,y,v,w,h,d,angle=0){
    const master=sculptMaster(id,key);if(!master)return null;
    const m=master.createInstance('Architectural module '+id);
    const [x,z]=toWorld(u,v);m.parent=g.root;m.isPickable=false;m.isVisible=true;
    m.position.set(x,y,z);m.rotation.y=angle;m.scaling.set(w,h,d);return m;
  }
  const masonryStyles=[
    {wall:'slateWall',corner:'slateCorner',skin:'slate masonry',color:'#465768'},
    {wall:'basaltWall',corner:'basaltCorner',skin:'basalt masonry',color:'#605852'}
  ];
  for(const style of masonryStyles){
    const mat=new B.StandardMaterial(style.skin,scene);
    mat.diffuseColor=B.Color3.FromHexString(style.color);
    mat.specularColor.set(.015,.015,.015);
    materials[style.skin]=mat;
  }
  const masonryRepeats=new Map(),masonryMaps=new Map();
  function landmarkMasonry(key,part,meters,color){
    const source=wallKit.bakes?.[part];
    if(!source)return;
    const mat=materials[key]||new B.StandardMaterial(key,scene);
    if(!masonryMaps.has(part)){
      const {n,pixels}=source,shade=Uint8Array.from(atob(pixels),c=>c.charCodeAt(0));
      const tile=new B.DynamicTexture('Carved '+part+' masonry',{width:n,height:n},scene,true);
      const ctx=tile.getContext(),img=ctx.createImageData(n,n);
      for(let i=0;i<shade.length;i++){
        const light=Math.min(250,Math.round(224+(shade[i]-170)*(part.endsWith('Wall')?1.55:1.16)));
        img.data.set([light,light,light,255],i*4);
      }
      ctx.putImageData(img,0,0);tile.update();
      tile.wrapU=tile.wrapV=B.Texture.WRAP_ADDRESSMODE;tile.anisotropicFilteringLevel=4;
      masonryMaps.set(part,tile);
    }
    mat.diffuseTexture=masonryMaps.get(part);
    if(color)mat.diffuseColor=B.Color3.FromHexString(color);
    mat.emissiveColor=mat.diffuseColor.scale(.075);
    mat.specularColor.set(.022,.022,.022);
    materials[key]=mat;masonryRepeats.set(key,meters);
  }
  landmarkMasonry('stationBlocks','slateWall',3.25,'#737986');
  landmarkMasonry('harborBlocks','basaltWall',3.05,'#77706b');
  landmarkMasonry('harborBrick','brick',1.48,'#85574c');
  landmarkMasonry('harborBrickTrim','brickCorner',1.26,'#755348');
  function quoinStack(g,id,key,u,v,w,d,base,height,width,direction){
    const [sx,sz]=direction,angle=sx===-1?(sz===1?0:Math.PI/2):(sz===1?-Math.PI/2:Math.PI);
    const count=Math.max(1,Math.round(height/(width*1.27))),h=height/count;
    const x=u+sx*(w-width)/2,z=v+sz*(d-width)/2;
    for(let i=0;i<count;i++)wallPart(g,id,key,x,base+(i+.5)*h,z,width,h,width,angle);
  }
  function masonryStyle(id){
    // Hash the lot ID so streaming and reloading never change a building's pair.
    let hash=2166136261;
    for(const char of String(id))hash=Math.imul(hash^char.charCodeAt(0),16777619);
    hash^=hash>>>16;
    hash=Math.imul(hash,0x85ebca6b);
    return masonryStyles[((hash^hash>>>13)>>>0)%masonryStyles.length];
  }
  function architectureSkin(b){
    return ['blueGlass','zinc','blueSteel'].includes(b.skin)?'stone':b.skin;
  }
  function usesSculptFacade(b){
    return b.kind!=='station'&&b.kind!=='manor'&&b.v>265&&b.u<940&&wallKit.slateCorner&&wallKit.basaltCorner&&wallKit.bakes?.brick;
  }
  function bakedArchitectureMaterial(skin,part){
    const key='Gotham sculpt '+skin+' '+part;
    if(bakedFacadeMaterials.has(key))return bakedFacadeMaterials.get(key);
    const brick=part==='brickWall'||part==='brickWindow';
    const windows=part.endsWith('Window');
    const repeated=brick||windows;
    const {n,pixels}=wallKit.bakes[brick?'brick':windows?part.slice(0,-6):part];
    const shade=Uint8Array.from(atob(pixels),c=>c.charCodeAt(0));
    const tile=new B.DynamicTexture(key,{width:256,height:256},scene,true);
    const ctx=tile.getContext(),image=ctx.createImageData(256,256);
    const base=(materials[skin]||materials.stone).diffuseColor;
    const rgb=[base.r,base.g,base.b].map((v,k)=>brick?v*140+[55,32,23][k]:(v*.78+.12)*255);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const tx=repeated?x%128/128:x/256,ty=repeated?y%128/128:y/256;
      const sx=brick?.02+.96*((tx*2)%1):tx,sy=brick?.02+.96*((ty*2)%1):ty;
      const sh=shade[Math.floor(sy*n)*n+Math.floor(sx*n)];
      const opening=windows&&tx>=.285&&tx<=.715&&ty>=.295&&ty<=.70;
      const offset=(y*256+x)*4;
      if(opening){
        const warm=(x<128&&y<128),color=warm?[171,115,69]:[53,76,101];
        const frame=tx<.31||tx>.69||ty<.325||ty>.67||Math.abs(tx-.5)<.012;
        const l=1.35-ty*.78+tx*.10;
        for(let k=0;k<3;k++)image.data[offset+k]=frame?[34,39,45][k]:color[k]*l;
      }else for(let k=0;k<3;k++)image.data[offset+k]=Math.min(255,rgb[k]*sh/170);
      image.data[offset+3]=255;
    }
    ctx.putImageData(image,0,0);tile.update();
    tile.wrapU=tile.wrapV=B.Texture.WRAP_ADDRESSMODE;tile.anisotropicFilteringLevel=4;
    const mat=new B.StandardMaterial(key,scene);mat.diffuseTexture=tile;mat.emissiveTexture=tile;mat.emissiveColor.set(.16,.16,.16);mat.specularColor.set(.02,.02,.02);
    bakedFacadeMaterials.set(key,mat);return mat;
  }
  function sculptWall(g,name,u,y,v,w,h,d,key){
    const horizontal=w>=d,span=horizontal?w:d,depth=horizontal?d:w;
    if(span<1.5||h<2.1||depth>1.6||span/depth<2.2)return null;
    const id=/funhouse|theater|after-hours/i.test(name)?'44m':'46m';
    const size=wallKit[id]?.size;if(!size)return null;
    const target=h*size[0]/size[1],thick=h*size[2]/size[1];
    const count=Math.max(1,Math.round(span/target)),width=span/count;
    let first=null;
    for(let i=0;i<count;i++){
      const s=-span/2+(i+.5)*width;
      const m=wallPart(g,id,key,u+(horizontal?s:0),y,v+(horizontal?0:s),width+.012,h,thick,horizontal?0:Math.PI/2);
      if(!first)first=m;
    }
    return first;
  }
  function modularFacadePlan(b){
    if(b.sculptPlan)return b.sculptPlan;
    const ground=Math.min(4.15,b.h-.4),available=b.h-ground;
    const floors=available>.5?Math.max(1,Math.round(available/3.55)):0;
    const storey=floors?available/floors:0;
    const [u,v]=b.plan.mid,skin=architectureSkin(b);
    const panel=wallKit.legacyPanelSize,corner=wallKit.legacyCornerSize;
    const cw=Math.min(ground*corner[0]/corner[1],b.w*.23);
    const cd=Math.min(ground*corner[2]/corner[1],b.d*.23);
    const nominal=ground*panel[0]/panel[1];
    const masonry=masonryStyle(b.id);
    const upperStone=(b.kind==='home'||b.style==='townhouse')&&masonry===masonryStyles[0];
    const stoneWidth=Math.min(ground*.71,Math.min(b.w,b.d)*.25);
    const stoneFloors=floors>=2?1:0;
    const sides=[[-1,0],[1,0],[0,-1],[0,1]].map(([du,dv])=>{
      const span=du?b.d:b.w,edge=du?b.w/2:b.d/2,cornerSpan=du?cd:cw;
      const limit=span/2-cornerSpan,front=du===b.plan.d[0]&&dv===b.plan.d[1];
      const door=front?doorWidth(b):0;
      const point=(s,inset=0)=>[u+du*(edge-inset)+(dv?s:0),v+dv*(edge-inset)+(du?s:0)];
      const run=(left,right)=>({left,right,count:Math.max(1,Math.round((right-left)/nominal))});
      const runs=front?[run(-limit,-door/2),run(-door/2,door/2),run(door/2,limit)]:[run(-limit,limit)];
      return {du,dv,span,point,runs,limit,angle:Math.atan2(-du,dv)};
    });
    return b.sculptPlan={u,v,skin,masonry,stoneWidth,ground,storey,floors,stoneFloors,upperStone,sides};
  }
  const streetOpeningStyles={
    retailDoor:{frame:'#5b7a74',panel:'#3e5654',pane:'#668086',door:true},
    homeDoor:{frame:'#b1a291',panel:'#775347',pane:'#775347',door:true},
    retailWindow:{frame:'#6e827a',pane:'#829ba4'},
    retailWindowAlt:{frame:'#8d7e67',pane:'#769299'},
    retailBay:{frame:'#78816a',pane:'#829da0'},
    homeWindow:{frame:'#a8aaa1',pane:'#567b8f'}
  };
  const openingMasters=new Map();
  function streetOpeningMaster(id){
    if(openingMasters.has(id))return openingMasters.get(id);
    const source=wallKit[id],style=streetOpeningStyles[id];
    const decode=text=>Uint8Array.from(atob(text),char=>char.charCodeAt(0)).buffer;
    const positions=new Float32Array(decode(source.p)),indices=new Uint16Array(decode(source.ix));
    const normals=new Float32Array(decode(source.normals));
    const frame=B.Color3.FromHexString(style.frame),pane=B.Color3.FromHexString(style.pane);
    const leaf=style.door?B.Color3.FromHexString(style.panel):frame;
    const colors=[];
    for(let i=0;i<positions.length;i+=3){
      const x=Math.abs(positions[i]),y=positions[i+1],z=positions[i+2];
      const mullion=x<.038;
      let glass=false,painted=false;
      if(id==='homeDoor'){
        painted=x<.29&&y>-.44&&y<.22&&z>-.36;
      }else if(id==='retailDoor'){
        painted=x<.29&&y>-.44&&y<.20&&z>-.36;
        glass=painted&&x<.211&&!mullion&&y>-.245&&y<.071||
          x<.34&&!mullion&&y>.29&&y<.423-x*.19;
      }else if(id==='homeWindow'){
        glass=x<.32&&!mullion&&y>-.335&&y<.43-x*x*1.68&&Math.abs(y-.155)>.025&&Math.abs(y+.086)>.018;
      }else if(id==='retailBay'){
        glass=y>-.325&&y<.326&&x>.041&&(x<.228||x>.296&&x<.465)&&Math.abs(y-.100)>.017&&Math.abs(y+.076)>.017;
      }else{
        glass=x<.337&&!mullion&&y>-.332&&y<.39-.25*x&&Math.abs(y-.109)>.035&&Math.abs(y+.19)>.022;
      }
      glass=glass&&z>-.49&&normals[i+2]>.30;
      if(glass){
        // Keep each recessed glass pane visually continuous under street lighting.
        const side=id==='retailBay'&&x>.257?Math.sign(positions[i])*.65:0;
        normals[i]=side;
        normals[i+1]=0;
        normals[i+2]=Math.sqrt(1-side*side);
      }
      const shade=z<-.47?.72:glass?.91+.15*(y+.5):1;
      const c=(glass?pane:painted?leaf:frame).scale(shade);
      colors.push(c.r,c.g,c.b,1);
    }
    const material=new B.StandardMaterial('Street opening finish '+id,scene);
    material.diffuseColor.set(1,1,1);
    material.emissiveColor.set(.074,.070,.065);
    material.specularColor.set(.11,.12,.12);
    material.specularPower=36;
    const surface=new B.VertexData();
    Object.assign(surface,{positions,indices,normals,colors});
    const mesh=new B.Mesh('Source street opening '+id,scene);
    surface.applyToMesh(mesh);
    mesh.material=material;mesh.isVisible=false;mesh.isPickable=false;
    mesh.scaling.z=1.001;mesh.computeWorldMatrix(true);
    // Use one shared geometry and finish per sculpt for every streamed lot.
    openingMasters.set(id,mesh);
    return mesh;
  }
  const cutoutHouseId='ridge-6';
  const cutoutFloorHeight=4.15;
  const cutoutHouse=b=>b.id===cutoutHouseId&&Boolean(wallKit.homeDoor&&wallKit.homeWindow);
  const cutoutDoorWidth=2.16;
  function archOpening(half,bottom,shoulder,crown){
    return [[-half,bottom],[half,bottom],...Array.from({length:11},(_,i)=>{
      const a=Math.PI*i/10;
      return [half*Math.cos(a),shoulder+(crown-shoulder)*Math.sin(a)];
    })];
  }
  const sashOutlines={
    homeDoor:archOpening(.305,-.477,.194,.319),
    homeWindow:archOpening(.331,-.355,.184,.374)
  };
  function splitFace(poly,distance){
    const kept=[],removed=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b);
      (da>=-1e-7?kept:removed).push(a);
      if(da>1e-7&&db< -1e-7||da< -1e-7&&db>1e-7){
        const fraction=da/(da-db),point=a.map((v,k)=>v+(b[k]-v)*fraction);
        kept.push(point);removed.push(point);
      }else if(Math.abs(da)<=1e-7&&db< -1e-7){
        removed.push(a);
      }else if(da< -1e-7&&Math.abs(db)<=1e-7){
        removed.push(b);
      }
    }
    return [kept,removed];
  }
  function splitOutline(poly,outline){
    const outside=[];
    let inside=poly;
    for(let i=0;i<outline.length&&inside.length>=3;i++){
      const [x,y]=outline[i],[a,b]=outline[(i+1)%outline.length];
      const halves=splitFace(inside,p=>(a-x)*(p[1]-y)-(b-y)*(p[0]-x));
      inside=halves[0];
      if(halves[1].length>=3)outside.push(halves[1]);
    }
    return [inside,outside];
  }
  const faceBuffer=()=>({positions:[],normals:[],uvs:[],indices:[],colors:[]});
  function putFace(out,poly){
    for(let i=1;i+1<poly.length;i++){
      const a=poly[0],b=poly[i],c=poly[i+1];
      const ab=b.slice(0,3).map((x,j)=>x-a[j]),ac=c.slice(0,3).map((x,j)=>x-a[j]);
      if(Math.hypot(ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0])<1e-9)continue;
      const base=out.positions.length/3;
      for(const p of [a,b,c]){
        out.positions.push(...p.slice(0,3));out.normals.push(...p.slice(3,6));out.uvs.push(p[6],p[7]);
        if(p.length===12)out.colors.push(...p.slice(8));
      }
      out.indices.push(base,base+1,base+2);
    }
  }
  function bufferedMesh(name,buffer,parent,material){
    const data=new B.VertexData();
    const {positions,normals,uvs,indices,colors}=buffer;
    Object.assign(data,{positions,normals,uvs,indices});
    if(colors.length)data.colors=colors;
    const mesh=new B.Mesh(name,scene);
    data.applyToMesh(mesh);
    mesh.parent=parent;mesh.material=material;mesh.isPickable=false;
    return mesh;
  }
  const splitOpenings=new Map();
  function hingedMaster(id){
    if(splitOpenings.has(id))return splitOpenings.get(id);
    const source=streetOpeningMaster(id),outline=sashOutlines[id],outer=faceBuffer(),leaf=faceBuffer();
    const positions=source.getVerticesData(B.VertexBuffer.PositionKind);
    const normals=source.getVerticesData(B.VertexBuffer.NormalKind);
    const colors=source.getVerticesData(B.VertexBuffer.ColorKind);
    const points=Array.from({length:positions.length/3},(_,i)=>[
      ...positions.slice(3*i,3*i+3),...normals.slice(3*i,3*i+3),positions[3*i]+.5,positions[3*i+1]+.5,...colors.slice(4*i,4*i+4)
    ]);
    const indices=source.getIndices();
    for(let i=0;i<indices.length;i+=3){
      const [inner,rim]=splitOutline([points[indices[i]],points[indices[i+1]],points[indices[i+2]]],outline);
      putFace(leaf,inner);
      for(const poly of rim)putFace(outer,poly);
    }
    // Assign finish after splitting the sculpt so interpolation stops at the join.
    const frameFinish=source.material.clone(id+' limestone casing');
    frameFinish.diffuseColor=B.Color3.FromHexString('#aaa79b');
    frameFinish.backFaceCulling=false;
    outer.colors.length=0;
    const insertFinish=source.material.clone(id+' inner finish');
    insertFinish.backFaceCulling=false;
    if(id==='homeDoor'){
      insertFinish.diffuseColor=B.Color3.FromHexString('#754b39');
      leaf.colors.length=0;
    }else{
      const trim=B.Color3.FromHexString('#687988'),glass=B.Color3.FromHexString('#5d88aa');
      for(let i=0;i<leaf.colors.length;i+=4){
        const mix=Math.max(0,Math.min(1,(leaf.colors[i+2]-leaf.colors[i]+.034)/.20));
        const paint=B.Color3.Lerp(trim,glass,mix);
        leaf.colors[i]=paint.r;leaf.colors[i+1]=paint.g;leaf.colors[i+2]=paint.b;
      }
    }
    const frame=bufferedMesh('Sculpted '+id+' casing master',outer,null,frameFinish);
    const panel=bufferedMesh('Sculpted '+id+' hinged master',leaf,null,insertFinish);
    for(const m of [frame,panel]){m.isVisible=false;m.scaling.z=1.001;m.computeWorldMatrix(true);}
    const result={frame,panel};
    splitOpenings.set(id,result);return result;
  }
  const fixedStoneProfiles=new Map();
  function fixedStoneProfile(id){
    if(fixedStoneProfiles.has(id))return fixedStoneProfiles.get(id);
    const master=sculptMaster(id,'cutout profile');
    const positions=master.getVerticesData(B.VertexBuffer.PositionKind),normals=master.getVerticesData(B.VertexBuffer.NormalKind);
    const width=cutoutFloorHeight*wallKit[id].size[0]/wallKit[id].size[1];
    const depth=.72;
    const vertices=Array.from({length:positions.length/3},(_,i)=>{
      const k=i*3,nx=normals[k]/width,ny=normals[k+1]/cutoutFloorHeight,nz=normals[k+2]/depth;
      const length=Math.hypot(nx,ny,nz)||1;
      return [positions[k]*width,(positions[k+1]+.5)*cutoutFloorHeight,positions[k+2]*depth,
        nx/length,ny/length,nz/length,positions[k]+.5,positions[k+1]+.5];
    });
    const result={width,vertices,indices:master.getIndices()};
    fixedStoneProfiles.set(id,result);return result;
  }
  function testOpenings(b,side,floor){
    const front=side.du===b.plan.d[0]&&side.dv===b.plan.d[1],door=front&&floor===0;
    const positions=front?[-.33,-.159,...(door?[]:[0]),.159,.33]:[-.25,.25];
    const entries=positions.map(s=>({type:'homeWindow',at:s*side.span,width:1.76,height:2.15,
      bottom:floor===2?.725:1.02,depth:.285}));
    if(door)entries.push({type:'homeDoor',at:0,width:cutoutDoorWidth,height:3.18,bottom:.07,depth:.285});
    return entries.map(({type,at,width,height,bottom,depth},i)=>{
      const y=bottom+height/2;
      const outline=sashOutlines[type].map(([s,t])=>[at+s*width,y+t*height]);
      return {key:floor+':'+side.du+':'+side.dv+':'+i,type,at,width,height,depth,y,outline};
    });
  }
  function openingCutter(openings){
    const holes=openings.map(o=>({outline:o.outline,left:o.at-o.width/2,right:o.at+o.width/2,
      bottom:Math.min(...o.outline.map(p=>p[1])),top:Math.max(...o.outline.map(p=>p[1]))}));
    return (target,poly)=>{
      if(poly.length<3)return;
      const x=poly.map(p=>p[0]),y=poly.map(p=>p[1]);
      let pieces=[poly];
      for(const hole of holes){
        if(Math.max(...x)<hole.left||Math.min(...x)>hole.right||Math.max(...y)<hole.bottom||Math.min(...y)>hole.top)continue;
        pieces=pieces.flatMap(p=>splitOutline(p,hole.outline)[1]);
      }
      for(const p of pieces)putFace(target,p);
    };
  }
  function mountHouseOpenings(b,facade,openings,floor,leaves,material){
    const {x,z}=facade.position,angle=facade.rotation.y,allReveals=faceBuffer();
    for(const feature of openings){
      const {key,type,at,width,height,depth,y,outline}=feature;
      const {frame,panel}=hingedMaster(type);
      const staticFrame=frame.createInstance('Fixed '+type+' casing');
      staticFrame.parent=facade;staticFrame.isVisible=true;staticFrame.isPickable=false;
      staticFrame.position.set(at,y,.066);
      staticFrame.scaling.set(width,height,depth);
      const sash=panel.createInstance((leaves?'Moving ':'Fixed ')+type+' sash');
      sash.isVisible=true;sash.isPickable=false;sash.scaling.set(width,height,depth);
      if(leaves){
        const pivot=-sashOutlines[type][0][0]*width;
        const hinge=node('Hinge '+key,facade);
        hinge.position.set(at-pivot,y,.066);
        hinge.rotation.y=b.cutoutOpen.has(key)?-1.27:0;
        sash.parent=hinge;sash.position.x=pivot;
        leaves.push({key,type,hinge,floor,u:-86-(x+at*Math.cos(angle)),v:657.4+z-at*Math.sin(angle),angle,width,height,y});
      }else{
        sash.parent=facade;sash.position.set(at,y,.066);
      }
      const reveal=allReveals;
      for(let i=0;i<outline.length;i++){
        const [a,c]=outline[i],[x,z]=outline[(i+1)%outline.length],d=Math.hypot(x-a,z-c);
        const jamb=(s,t,depth,along)=>[s,t,depth,(z-c)/d,(a-x)/d,0,along,depth+.23];
        putFace(reveal,[jamb(a,c,-.23,0),jamb(x,z,-.23,d),jamb(x,z,.057,d),jamb(a,c,.057,0)]);
      }
    }
    if(allReveals.indices.length)bufferedMesh('Masonry opening returns',allReveals,facade,material);
  }
  function cutoutBrickFront(b,g,plan,height){
    const side=plan.sides.find(({du,dv})=>du===b.plan.d[0]&&dv===b.plan.d[1]);
    const {point,angle,span}=side,[x,z]=toWorld(...point(0));
    const facade=node('Brick street front with five matching openings',g.root);
    facade.position.set(x,2*cutoutFloorHeight,z);facade.rotation.y=angle;
    const openings=testOpenings(b,side,2),face=faceBuffer();
    const brick=bakedArchitectureMaterial(plan.skin,'brickWall');
    const edge=span/2;
    const v=(x,y)=>[x,y,0,0,0,1,x/6,y/6];
    openingCutter(openings)(face,[v(-edge,0),v(-edge,height),v(edge,height),v(edge,0)]);
    bufferedMesh('Brick cutouts with continuous courses',face,facade,brick);
    mountHouseOpenings(b,facade,openings,2,null,sculptMaster(plan.masonry.wall,plan.masonry.skin).material);
    bakedFacade(g,plan,2*cutoutFloorHeight,height,1,true,side);
  }
  function cutoutStoneBand(b,g,plan,floor,leaves){
    const {u,v,sides,stoneWidth,masonry:{wall,corner,skin}}=plan;
    const {width,vertices,indices}=fixedStoneProfile(wall);
    const base=floor*cutoutFloorHeight;
    const material=sculptMaster(wall,skin).material;
    for(const side of sides){
      const {du,dv,point,angle,span}=side,end=span/2-stoneWidth;
      const openings=testOpenings(b,side,floor);
      const [fu,fv]=point(0),[wx,wz]=toWorld(fu,fv);
      const facade=node('Full-scale cut stone '+floor+' '+du+':'+dv,g.root);
      facade.position.set(wx,base,wz);facade.rotation.y=angle;
      const face=faceBuffer(),lining=faceBuffer();
      const cutFace=openingCutter(openings);
      const count=Math.ceil(2*end/width),start=-count*width/2+width/2;
      for(let tile=0;tile<count;tile++){
        const mid=start+tile*width;
        const points=vertices.map(p=>[p[0]+mid,...p.slice(1)]);
        for(let i=0;i<indices.length;i+=3){
          const triangle=[points[indices[i]],points[indices[i+1]],points[indices[i+2]]];
          const [left]=splitFace(triangle,p=>p[0]+end);
          const [inside]=splitFace(left,p=>end-p[0]);
          cutFace(face,inside);
        }
      }
      const line=(x,y)=>[x,y,-.23,0,0,1,x/width,y/cutoutFloorHeight];
      cutFace(lining,[line(-span/2,0),line(-span/2,cutoutFloorHeight),line(span/2,cutoutFloorHeight),line(span/2,0)]);
      bufferedMesh('Unstretched stone with actual apertures',face,facade,material);
      bufferedMesh('Interior masonry with matching apertures',lining,facade,material);
      mountHouseOpenings(b,facade,openings,floor,leaves,material);
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const angle=sx===-1?(sz===1?0:Math.PI/2):(sz===1?-Math.PI/2:Math.PI);
      wallPart(g,corner,skin,u+sx*(b.w-stoneWidth)/2,base+cutoutFloorHeight/2,
        v+sz*(b.d-stoneWidth)/2,stoneWidth,cutoutFloorHeight,stoneWidth,angle);
    }
  }
  function cutoutStair(b){
    const {span,depth}=b.plan;
    return {side:-span*.29,half:.92,start:-depth/2+2.56,end:depth/2-2.80};
  }
  function cutoutInterior(b,g){
    const {d,span,depth,pos}=b.plan,{side,half,start,end}=cutoutStair(b);
    const put=(name,s,y,t,w,h,l,key)=>{
      const [u,v]=pos(s,t);
      return box(g,name,u,y,v,d[0]?l:w,h,d[0]?w:l,key);
    };
    put('Oak entry floor',0,.008,0,span-.49,.06,depth-.49,'timber');
    const h=cutoutFloorHeight;
    for(const [a,c] of [[-span/2+.24,side-half],[side+half,span/2-.24]]){
      put('Oak upstairs landing',(a+c)/2,h-.075,0,c-a,.15,depth-.48,'timber');
    }
    for(const [a,c] of [[-depth/2+.24,start],[end,depth/2-.24]]){
      put('Oak landing across the stairwell',side,h-.075,(a+c)/2,half*2,.15,c-a,'timber');
    }
    const steps=25,run=(end-start)/steps;
    for(let i=0;i<steps;i++){
      const step=(i+1)*h/steps;
      put('Oak staircase tread',side,step-.10,start+(i+.5)*run,half*2,.20,run+.012,'timber');
    }
    for(const floor of [0,1]){
      put('Warm landing light',0,floor*h+3.72,1.80,1.35,.12,.38,'windowWarm');
      put('Oak window seat',span*.23,floor*h+.36,-depth*.29,1.85,.64,.57,'timber');
    }
  }
  function cutoutFloor(b,u,v,y){
    const {mid,side,d}=b.plan,dx=u-mid[0],dz=v-mid[1],level=b.level||0;
    const s=dx*side[0]+dz*side[1],t=dx*d[0]+dz*d[1];
    const flight=cutoutStair(b);
    if(Math.abs(s-flight.side)<flight.half&&t>=flight.start&&t<=flight.end){
      const step=Math.min(25,1+Math.floor(25*(t-flight.start)/(flight.end-flight.start)));
      return level+step*cutoutFloorHeight/25;
    }
    return level+(y>level+cutoutFloorHeight-.55?cutoutFloorHeight:.038);
  }
  function cutoutAction(b,u,v,y){
    if(y<(b.level||0)-.7||Math.hypot(u-b.plan.mid[0],v-b.plan.mid[1])>Math.max(b.w,b.d)*.81)return null;
    if(!b.detail||cutoutHouse(b)&&!b.detail.full){
      if(b.detail)unloadShell(b);
      loadShell(b);
    }
    const level=b.level||0;
    const candidates=b.detail.cutoutLeaves.filter(leaf=>Math.abs(y-level-leaf.floor*cutoutFloorHeight)<.85)
      .map(leaf=>[leaf,Math.hypot(u-leaf.u,v-leaf.v)])
      .filter(([,distance])=>distance<2.45).sort((a,c)=>a[1]-c[1]);
    if(!candidates.length)return null;
    const [{key,type}]=candidates[0];
    const door=type==='homeDoor',open=b.cutoutOpen.has(key),name=door?'door':'window';
    return {title:(open?'Close ':'Open ')+name,kind:'door',run(){
      if(door&&open&&nearEntrance(u,v,b,0))return {message:'Step clear of the doorway'};
      if(open)b.cutoutOpen.delete(key);else b.cutoutOpen.add(key);
      if(door){b.open=!open;if(b.open&&!cutoutHouse(b))loadInterior(b);}
      return {message:(door?'Door':'Window')+(open?' closed':' open')};
    }};
  }
  function masonryRing(b,g,plan,base,h){
    const {u,v,sides,stoneWidth,masonry:{wall,corner,skin}}=plan;
    const countFor=span=>Math.max(1,Math.round((span-2*stoneWidth)/(h*wallKit[wall].size[0]/wallKit[wall].size[1])));
    for(const {du,dv,point,angle,span} of sides){
      const count=countFor(span),width=(span-2*stoneWidth)/count;
      for(let i=0;i<count;i++){
        const [x,z]=point(-span/2+stoneWidth+(i+.5)*width);
        wallPart(g,wall,skin,x,base+h/2,z,width,h,.72,angle);
      }
      // The recessed mortar bed runs straight behind the pieces and around
      // the corner. It also fills the small interior flaws in the donor mesh.
      const [x,z]=point(0,.145);
      box(g,'Continuous masonry bed',x,base+h/2,z,du?.18:span-.11,h,du?span-.11:.18,skin);
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const angle=sx===-1?(sz===1?0:Math.PI/2):(sz===1?-Math.PI/2:Math.PI);
      wallPart(g,corner,skin,u+sx*(b.w-stoneWidth)/2,base+h/2,v+sz*(b.d-stoneWidth)/2,stoneWidth,h,stoneWidth,angle);
    }
  }
  // Both distance tiers keep the same storey heights and corner positions.
  function bakedFacade(g,plan,bottom,height,rows,upper=false,skip=null,streetWindows=false){
    const brick=upper&&!plan.upperStone;
    const buffers=new Map();
    for(const side of plan.sides){
      if(side===skip)continue;
      const {du,dv,span,point,limit,runs}=side;
      const part=brick?'brickWall':plan.masonry.corner+(du?'Side':'');
      const windowPart=brick?'brickWindow':plan.masonry.wall+((upper||streetWindows)?'Window':'');
      const end=brick?limit:span/2-plan.stoneWidth;
      const wallSize=wallKit[plan.masonry.wall].size;
      const count=brick?0:Math.max(1,Math.round(2*end/(height/rows*wallSize[0]/wallSize[1])));
      const middle=brick?runs.map(({left,right,count})=>[windowPart,left,right,count]):[[windowPart,-end,end,count]];
      const strips=[[part,-span/2,-end,1],...middle,[part,end,span/2,1]];
      for(const [id,left,right,count] of strips){
        if(!buffers.has(id))buffers.set(id,{positions:[],indices:[],normals:[],uvs:[]});
        const {positions,indices,normals,uvs}=buffers.get(id),start=positions.length/3;
        const [ax,az]=toWorld(...point(left)),[bx,bz]=toWorld(...point(right));
        positions.push(ax,bottom,az,bx,bottom,bz,bx,bottom+height,bz,ax,bottom+height,az);
        for(let i=0;i<4;i++)normals.push(-du,0,dv);
        if(du<0||dv>0)indices.push(start,start+1,start+2,start,start+2,start+3);
        else indices.push(start,start+2,start+1,start,start+3,start+2);
        const scale=brick||id.endsWith('Window')?.5:1;
        const startU=brick&&id===part&&left>0?.5:0;
        const endU=startU+count*scale;
        uvs.push(startU,0,endU,0,endU,rows*scale,startU,rows*scale);
      }
    }
    for(const [part,buffer] of buffers){
      const m=new B.Mesh('Sculpt façade '+part,scene),data=new B.VertexData();
      Object.assign(data,buffer);data.applyToMesh(m);
      m.parent=g.root;m.isPickable=false;m.material=bakedArchitectureMaterial(brick?plan.skin:plan.masonry.skin,part);
    }
  }
  // Derive a repeating ground-floor bay layout from the storey rhythm above.
  // The front centre bay is an actual door; all other bays are working sashes.
  function modularGroundOpenings(b,plan,side){
    const front=side.du===b.plan.d[0]&&side.dv===b.plan.d[1];
    const usable=Math.max(1.6,side.span-2*Math.min(plan.stoneWidth*.64,side.span*.12));
    const nominal=Math.max(2.4,plan.ground*wallKit[plan.masonry.wall].size[0]/wallKit[plan.masonry.wall].size[1]);
    let count=Math.max(1,Math.round(usable/nominal));if(front&&count%2===0)count++;
    const pitch=usable/count,entries=[];
    for(let j=0;j<count;j++){
      const at=(j-(count-1)/2)*pitch,door=front&&j===(count-1)/2;
      const type=door?'homeDoor':'homeWindow';
      const width=Math.min(door?2.55:2.24,pitch*.84),height=Math.min(door?3.20:2.36,plan.ground*(door?.85:.64));
      const y=door?.035+height*.477:plan.ground*.55,depth=.285;
      entries.push({key:'ground:'+side.du+':'+side.dv+':'+j,type,at,width,height,depth,y,outline:sashOutlines[type].map(([s,t])=>[at+s*width,y+t*height])});
    }
    return entries;
  }
  function modularGround(b,g,plan,leaves){
    b.cutoutOpen??=new Set();
    const material=bakedArchitectureMaterial(plan.masonry.skin,plan.masonry.wall);
    for(const side of plan.sides){
      const {point,span,angle}=side,[x,z]=toWorld(...point(0));
      const facade=node('Ground floor apertures',g.root);facade.position.set(x,0,z);facade.rotation.y=angle;
      const openings=modularGroundOpenings(b,plan,side),cut=openingCutter(openings),outer=faceBuffer(),inner=faceBuffer();
      const p=(x,y,z)=>[x,y,z,0,0,z===0?1:-1,x/3.4,y/plan.ground];
      const edge=span/2;
      cut(outer,[p(-edge,0,0),p(-edge,plan.ground,0),p(edge,plan.ground,0),p(edge,0,0)]);
      cut(inner,[p(edge,0,-.23),p(edge,plan.ground,-.23),p(-edge,plan.ground,-.23),p(-edge,0,-.23)]);
      bufferedMesh('Stone frontage with open apertures',outer,facade,material);
      bufferedMesh('Inner wall with open apertures',inner,facade,material);
      mountHouseOpenings(b,facade,openings,0,leaves,material);
      const door=openings.find(o=>o.type==='homeDoor');if(door)b.groundDoorHalf=door.width*.305;
      // One shared cornice strip per face, instead of a solid wall mesh.
      const [u,v]=point(0,-.035);box(g,'Ground course above openings',u,plan.ground-.05,v,side.du?.17:span,.10,side.du?span:.17,plan.masonry.skin);
    }
  }
  function modularGroundProxy(b,g,plan){
    bakedFacade(g,plan,0,plan.ground,1,false,null,true);
    const side=plan.sides.find(s=>s.du===b.plan.d[0]&&s.dv===b.plan.d[1]),door=modularGroundOpenings(b,plan,side).find(o=>o.type==='homeDoor');
    if(!door)return;const [u,v]=side.point(0,-.075),w=door.width,h=door.height*.9;
    box(g,'Distant entrance casing',u,h/2,v,side.du?.13:w,h,side.du?w:.13,'stone');
    const [x,z]=side.point(0,-.15);
    box(g,'Distant entrance panel',x,h*.45,z,side.du?.09:w*.72,h*.85,side.du?w*.72:.09,'blueSteel');
  }
  function modularGroundAction(b,u,v,y){
    if(Math.abs(y-(b.level||0))>.85)return null;
    const plan=modularFacadePlan(b);let best=null,dist=2.45;
    for(const s of plan.sides)for(const o of modularGroundOpenings(b,plan,s)){
      const [a,c]=s.point(0),x=a-o.at*Math.cos(s.angle),z=c-o.at*Math.sin(s.angle),d=Math.hypot(u-x,v-z);
      if(d<dist){dist=d;best=o;}
    }
    if(!best)return null;
    return {title:'Open '+(best.type==='homeDoor'?'door':'window'),kind:'door',run(){
      if(b.detail&&!b.detail.full)unloadShell(b);loadShell(b,true);
      const action=cutoutAction(b,u,v,y);return action?.run()||{message:'Opening is out of reach'};
    }};
  }
  function modularBuilding(b,shell,upper,full,leaves){
    const plan=modularFacadePlan(b),{u,v,ground,storey,floors,stoneFloors}=plan;
    if(full)modularGround(b,shell,plan,leaves);else modularGroundProxy(b,shell,plan);
    if(stoneFloors){
      bakedFacade(upper,plan,ground,storey,1,false,null,true);
    }
    const brickFloors=floors-stoneFloors;
    if(brickFloors){
      const ledge=ground+stoneFloors*storey;
      bakedFacade(upper,plan,ledge,brickFloors*storey,brickFloors,true);
      box(upper,'stone course between stone and brick',u,ledge,v,b.w+.035,.13,b.d+.035,plan.skin);
    }
    box(upper,'roof deck',u,b.h+.12,v,b.w+.12,.25,b.d+.12,'roof');
    if(b.style==='townhouse'||b.kind==='home'){
      const rise=Math.min(1.65,b.d*.12);
      for(const side of [-1,1]){
        const roof=box(upper,'pitched roof',u,b.h+rise/2,v+side*b.d/4,b.w+.24,.16,Math.hypot(b.d/2,rise)+.15,'roof');
        roof.rotation.x=side*Math.atan2(rise,b.d/2);
      }
    }else{
      box(upper,'roof parapet',u,b.h+.35,v,b.w+.24,.38,b.d+.24,'stone');
      if(b.style==='tower'||b.kind==='tower'){
        box(upper,'tower crown',u,b.h+1.7,v,b.w*.66,3.1,b.d*.62,'roof');
        cylinder(upper,'tower antenna',u,b.h+6.2,v,.24,6,'metal',.08);
      }
    }
  }
  function box(g,name,u,y,v,w,h,d,key,batched=true){
    addBoxCollider(g,name,u,y,v,w,h,d);
    if(batched&&!masonryRepeats.has(key)&&v>265&&u<940&&/wall|ground floor masonry|ground-level base course|stone head above shopfront|recessed street facade|street-level frontage/i.test(name)&&!/glass|lamp|light|mirror|sconce|seawall|cap|coping|rail|lining|glazing|clock|asylum|arkham|manor/i.test(name)&&!glazingKeys.includes(key)){
      const replacement=sculptWall(g,name,u,y,v,w,h,d,key);
      if(replacement)return replacement;
    }
    const m=primitiveMesh(name,'CreateBox',{width:w,height:h,depth:d})||B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
    if(materials[key].diffuseTexture&&!glazingKeys.includes(key)&&
      !['lightPatch','entryWarm','entryCool','entryRose'].includes(key)){
      const p=m.getVerticesData(B.VertexBuffer.PositionKind);
      const n=m.getVerticesData(B.VertexBuffer.NormalKind),uv=[];
      const scale=masonryRepeats.get(key)??(key==='sod'?earthScale:key==='asphalt'?5:key==='walk'?3.6:key==='cobbles'?2.7:2.6);
      for(let i=0;i<p.length;i+=3){
        const a=p[i]+u,b=p[i+1]+y,c=p[i+2]+v;
        if(Math.abs(n[i+1])>.6)uv.push((key==='sod'?u-p[i]:a)/scale,c/scale);
        else if(Math.abs(n[i])>.6)uv.push(c/scale,b/scale);
        else uv.push(a/scale,b/scale);
      }
      m.setVerticesData(B.VertexBuffer.UVKind,uv);
    }else if(batched&&!materials[key].diffuseTexture)primitiveSignature.set(m,'box:'+w+':'+h+':'+d);
    // Bake a soft base-to-top gradient into static opaque masonry.
    if(batched&&h>1.4&&/masonry|stone pillar|brick wall|stone facade/i.test(name)&&materials[key].alpha===1){
      const pos=m.getVerticesData(B.VertexBuffer.PositionKind),colors=new Float32Array(pos.length/3*4);
      for(let j=0,k=0;j<pos.length;j+=3,k+=4){const light=.88+.12*Math.max(0,Math.min(1,pos[j+1]/h+.5));colors.set([light,light,light,1],k);}
      m.setVerticesData(B.VertexBuffer.ColorKind,colors);primitiveSignature.delete(m);
    }
    return add(g,m,u,y,v,key,batched);
  }
  function contactShade(g,name,u,v,y,w,d,yaw=0){
    const shadow=add(g,B.MeshBuilder.CreateGround(name,{width:w,height:d},scene),u,y+.006,v,'contactShade');
    shadow.rotation.y=yaw;
    return shadow;
  }
  function cylinder(g,name,u,y,v,width,height,key,top=width){
    const opts={height,diameterTop:top,diameterBottom:width,tessellation:8};const m=primitiveMesh(name,'CreateCylinder',opts)||B.MeshBuilder.CreateCylinder(name,opts,scene);primitiveSignature.set(m,'cylinder:'+width+':'+height+':'+top);return add(g,m,u,y,v,key);
  }
  function rock(g,name,u,y,v,w,h,d,key){
    const m=add(g,B.MeshBuilder.CreatePolyhedron(name,{type:1,size:1,flat:true},scene),u,y,v,key);
    m.scaling.set(w/2,h/2,d/2);m.rotation.y=random()*6;
    return m;
  }
  function beam(g,name,a,b,width,height,key){
    addSegmentCollider(g,name,a,b,width,height);
    const [u,y,v]=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
    const dx=-(b[0]-a[0]),dy=b[1]-a[1],dz=b[2]-a[2];
    const t=new B.Vector3(dx,dy,dz).normalize();
    const ref=Math.abs(t.y)>.91?new B.Vector3(1,0,0):B.Vector3.Up();
    const x=B.Vector3.Cross(ref,t).normalize(),z=B.Vector3.Cross(x,t).normalize();
    const m=box(g,name,u,y,v,width,Math.hypot(dx,dy,dz),height,key);
    m.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(x,t,z);
    return m;
  }
  function lines(points,key,g,w,y,h=.025){
    for(let i=0;i<points.length-1;i++){
      const [u,v]=points[i],[a,b]=points[i+1];
      const length=Math.hypot(a-u,b-v);
      const m=box(g,key+' strip',(u+a)/2,y,(v+b)/2,w,h,length,key);
      m.rotation.y=Math.atan2(u-a,b-v);
    }
  }
  function surface(g,name,polygon,y,key){
    const center=polygon.reduce((p,q)=>[p[0]+q[0]/polygon.length,p[1]+q[1]/polygon.length],[0,0]);
    const points=[center,...polygon], pos=[], uv=[], idx=[], normal=[];
    for(const [u,v] of points){const [x,z]=toWorld(u,v);pos.push(x,y,z);uv.push(u/8,v/8);normal.push(0,1,0);}
    for(let i=1;i<points.length;i++){
      const next=i===points.length-1?1:i+1;
      const a=points[i],b=points[next], winding=(a[0]-center[0])*(b[1]-center[1])-(a[1]-center[1])*(b[0]-center[0]);
      idx.push(...(winding>=0?[0,next,i]:[0,i,next]));
    }
    const m=new B.Mesh(name,scene),data=new B.VertexData();
    Object.assign(data,{positions:pos,indices:idx,normals:normal,uvs:uv});data.applyToMesh(m);
    return add(g,m,-86,y-y,657.4,key);
  }
  function sign(g,label,u,y,v,width,height,face='south',color='#ffdf95',mount='wall'){
    const [du,dv]=faceInfo[face];
    const yaw={south:Math.PI,north:0,east:Math.PI*.5,west:-Math.PI*.5}[face];
    const supports=mount==='post'?(width>4.5?[-1,1]:[0]):[-1,1];
    for(const side of supports){
      const lateral=side*Math.min(width*.40,8),a=u+dv*lateral,b=v-du*lateral;
      if(mount==='post'){
        const heightToGround=y+height*.30;
        cylinder(g,'cast sign standard',a-du*.14,heightToGround/2,b-dv*.14,.14,heightToGround,'metal',.11);
        cylinder(g,'sign standard shoe',a-du*.14,.11,b-dv*.14,.245,.22,'stone',.195);
      }else{
        beam(g,'bolted sign mounting arm',[a-du*.067,y,b-dv*.067],
          [a-du*.71,y-.16,b-dv*.71],.075,.088,'metal');
      }
    }
    const backing=box(g,'opaque metal sign cabinet',u-du*.073,y,v-dv*.073,width+.12,height+.096,.115,
      mount==='post'?'zinc':'metal');
    backing.rotation.y=yaw;
    const p=citySignFace(B,scene,label,width,height,color,mount==='post'?'wayfinding':'bronze');
    const [x,z]=toWorld(u,v);
    p.parent=g.root;p.position.set(x,y,z);p.rotation.y=yaw;
  }
  function inside(u,v,p){
    let value=false;
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const a=p[i],b=p[j],az=a[1],bz=b[1];
      if((az>v)!==(bz>v)&&u<(b[0]-a[0])*(v-az)/(bz-az)+a[0])value=!value;
    }
    return value;
  }
  function distance(u,v,a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz)));
    return Math.hypot(u-a[0]-t*dx,v-a[1]-t*dz);
  }
  const bridgeSegments=bridges.flatMap(b=>b.path.slice(1).map((q,i)=>({a:b.path[i],b:q,half:b.width/2})));
  function onBridge(u,v,w=0){for(const q of bridgeSegments){const limit=q.half-w;if(limit<=0||u<Math.min(q.a[0],q.b[0])-limit||u>Math.max(q.a[0],q.b[0])+limit||v<Math.min(q.a[1],q.b[1])-limit||v>Math.max(q.a[1],q.b[1])+limit)continue;if(distance(u,v,q.a,q.b)<limit)return true;}return false;}
  function land(u,v,w=0){
    if(onBridge(u,v,w))return true;
    if(manorShore(u,v,w))return true;
    if(harborDeckAt(u,v))return w===0||[[-w,-w],[-w,w],[w,-w],[w,w]].every(([x,z])=>
      harborDeckAt(u+x,v+z)||inside(u+x,v+z,main));
    for(const p of islands){const bounds=islandBounds.get(p);if(u<bounds[0]||u>bounds[1]||v<bounds[2]||v>bounds[3]||!inside(u,v,p))continue;if(!w)return true;let blocked=false;for(let j=0;j<p.length;j++){const a=p[j],b=p[(j+1)%p.length];if(u<Math.min(a[0],b[0])-w||u>Math.max(a[0],b[0])+w||v<Math.min(a[1],b[1])-w||v>Math.max(a[1],b[1])+w)continue;if(distance(u,v,a,b)<w){blocked=true;break;}}if(!blocked)return true;}return false;
  }
  const districtProfiles={
    townhouse:{skins:['brownstone','brickRed','limestone','terracotta'], width:[9,14], depth:[18,24], height:[10,21], names:['Residences','House','Terrace','Apartments']},
    midrise:{skins:['brickRed','limestone','concrete','brownstone'],width:[14,24],depth:[22,32],height:[19,40],names:['Deli','Pharmacy','Records','Bookshop','Coffee','Laundromat','Florist','Hotel']},
    loft:{skins:['terracotta','concrete','brick','blueSteel'],width:[19,32],depth:[24,41],height:[14,34],names:['Printworks','Market','Foundry','Workshop','Exchange','Lofts']},
    tower:{skins:['limestone','blueGlass','zinc','blueSteel','oxidized'],width:[24,39],depth:[25,42],height:[52,133],names:['Plaza','Center','House','Exchange','Tower','Building']},
  };
  const districtNames={
    Kane:'Kane Street', Finger:'Finger Avenue', Burnside:'Burnside Avenue', Grant:'Grant Street',
    Diamond:'Diamond Square', Sprang:'Sprang Plaza', Bristol:'Bristol Street', Trigate:'Trigate Boulevard',
    Crown:'Crown Avenue', Foundry:'Foundry Street', Pier:'Pier Avenue', Dock:'Dock Street'
  };
  // Each row defines building frontage along a street, in metres. Service yards and side alleys
  // come from the differences in parcel depth rather than oversized uniform setbacks.
  const frontages=[
    ['Kane', 'v', 514,152,385, 'north','townhouse'],
    ['Kane', 'v', 612,153,379, 'south','midrise'],
    ['Kane', 'u', 217,525,607, 'east','townhouse'],
    ['Kane', 'u', 235,529,607, 'west','townhouse'],
    ['Kane', 'u', 308,522,602, 'east','townhouse'],
    ['Kane', 'u', 327,520,607, 'west','midrise'],
    ['Finger', 'v', 633,151,382, 'north','townhouse'],
    ['Finger', 'v', 717,150,379, 'south','townhouse'],
    ['Finger', 'u', 147,665,716, 'west','midrise'],
    ['Finger', 'u', 309,637,715, 'east','townhouse'],
    ['Finger', 'u', 329,635,716, 'west','townhouse'],
    ['Burnside','v',492,151,488,'south','midrise'],
    ['Burnside','v',448,241,484,'north','townhouse'],
    ['Burnside','v',426,244,486,'south','townhouse'],
    ['Burnside','u',241,370,482,'west','townhouse'],
    ['Burnside','u',222,391,484,'east','townhouse'],
    ['Bristol','v',740,156,383,'north','midrise'],
    ['Bristol','v',805,207,381,'south','townhouse'],
    ['Bristol','v',825,170,380,'north','loft'],
    ['Bristol','v',866,211,381,'south','townhouse'],
    ['Grant','u',405,527,711,'west','midrise'],
    ['Grant','u',486,516,714,'east','midrise'],
    ['Grant','u',408,740,855,'west','midrise'],
    ['Diamond','v',492,511,859,'south','tower'],
    ['Diamond','v',516,517,865,'north','tower'],
    ['Diamond','v',450,510,674,'north','tower'],
    ['Diamond','v',424,512,674,'south','tower'],
    ['Diamond','u',513,357,483,'west','tower'],
    ['Sprang','u',601,543,595,'east','tower'],
    ['Sprang','u',619,520,594,'west','tower'],
    ['Sprang','u',669,526,598,'east','tower'],
    ['Sprang','u',696,522,582,'west','tower'],
    ['Sprang','v',587,701,859,'south','midrise'],
    ['Trigate','v',615,515,670,'north','tower'],
    ['Trigate','v',652,517,672,'south','midrise'],
    ['Trigate','v',673,518,671,'north','midrise'],
    ['Trigate','v',715,517,673,'south','tower'],
    ['Crown','v',717,702,848,'south','tower'],
    ['Crown','u',856,617,709,'east','midrise'],
    ['Crown','u',698,637,707,'west','midrise'],
    ['Crown','v',741,707,843,'north','tower'],
    ['Foundry','v',743,550,672,'north','midrise'],
    ['Foundry','v',808,555,688,'south','midrise'],
    ['Foundry','v',830,556,688,'north','loft'],
    ['Pier','v',866,559,812,'south','loft'],
    ['Pier','v',890,652,777,'north','loft'],
    ['Dock','u',843,748,820,'east','loft'],
    ['Dock','v',444,704,746,'south','midrise'],
    ['Dock','v',481,711,849,'south','midrise'],
    ['Dock','v',387,704,804,'north','tower'],
    ['Dock','u',824,400,484,'east','midrise']
  ];
  const streetSegments=roads.flatMap(([points,w])=>points.slice(1).map((end,i)=>[points[i],end,w]));
  const overlap=(a,b,clearance)=>a.u<b.u+b.w+clearance&&a.u+a.w>b.u-clearance&&
    a.v<b.v+b.d+clearance&&a.v+a.d>b.v-clearance;
  function clearLot(lot){
    const {u,v,w,d}=lot;
    const footprint=[[u,v],[u+w,v],[u,v+d],[u+w,v+d],[u+w/2,v+d/2]];
    if(footprint.some(([x,z])=>!inside(x,z,main)))return false;
    if(waterfrontWalk.some(([a,b])=>overlap(lot,{u:Math.min(a[0],b[0])-3.6,v:Math.min(a[1],b[1])-3.6,w:Math.abs(a[0]-b[0])+7.2,d:Math.abs(a[1]-b[1])+7.2},.45)))return false;
    if(buildings.some(b=>overlap(lot,b,2.35))||[gardenGround,signalGround,laughingPier].some(b=>overlap(lot,b,2)))return false;
    if(overlap(lot,{u:698,v:514,w:74,d:2.2},.13))return false;
    if(parks.some(([u,v,w,d])=>overlap(lot,{u,v,w,d},1.6)))return false;
    // Sample the footprint edges and interior so even an oblique road crossing a corner wins.
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
      const x=u+w*i*.25,z=v+d*j*.25;
      if(streetSegments.some(([a,b,width])=>distance(x,z,a,b)<width/2+2.85))return false;
    }
    return true;
  }
  function fillFrontages(){
    for(const [district,axis,line,start,end,face,style] of frontages){
      const profile=districtProfiles[style],horizontal=axis==='v';
      const positive=face==='north'||face==='west';
      for(let edge=start;edge<end-profile.width[0];){
        const span=Math.min(end-edge,profile.width[0]+(profile.width[1]-profile.width[0])*random());
        const depth=profile.depth[0]+(profile.depth[1]-profile.depth[0])*random();
        const cross=positive?line:line-depth;
        const lot=horizontal?{u:edge,v:cross,w:span,d:depth}:{u:cross,v:edge,w:depth,d:span};
        if(!clearLot(lot)){edge+=Math.max(4,span*.34);continue;}
        const id=buildings.length, skin=profile.skins[id%profile.skins.length];
        const number=Math.round(edge/3)*2+(positive?1:0);
        const street=districtNames[district], title=profile.names[id%profile.names.length];
        const shopNames=['Peregrine Coffee','Last Stop Deli','Arc & Needle Records','North Pier Pharmacy',
          'Night Owl Market','Blackstone Books','Kane Florist','Harbor Tailor','Jubilee Diner','Copper Room',
          'Rook & Co.','Bell Street Hotel','Cathedral Bakery','Crown Dry Cleaning','Bridge Street Pizza','Baltic Grocery'];
        const name=style==='townhouse'?`${number} ${street}`:style==='midrise'?shopNames[id%shopNames.length]:
          `${district} ${title} · ${number}`;
        const h=Math.round(profile.height[0]+(profile.height[1]-profile.height[0])*random()**(style==='tower'?1.12:1));
        buildings.push({id:'parcel-'+id,name,address:`${number} ${street}`,...lot,h,skin,kind:'infill',style,
          face,open:false,detail:null,proxy:null,room:null});
        edge+=span+3.4+(id%7===0?3:0);
      }
    }
  }
  fillFrontages();
  // Put taller corner buildings on the approaches, then graduate into the financial skyline.
  const highRises=buildings.filter(b=>b.kind==='tower'||b.style==='tower');
  for(const b of buildings){
    if(b.style!=='midrise'||b.w<16||b.d<20)continue;
    const downtown=b.u>492&&b.v<780;
    const gateway=b.u>247&&b.u<490&&b.v>607&&b.v<830;
    const separation=downtown?43:57;
    if(!(downtown||gateway)||highRises.some(a=>Math.hypot(a.u+a.w/2-b.u-b.w/2,a.v+a.d/2-b.v-b.d/2)<separation))continue;
    b.style='tower';
    b.skin=(downtown?['zinc','blueGlass','limestone','blueSteel']:['limestone','blueSteel','oxidized'])[highRises.length%(downtown?4:3)];
    b.h=Math.round((downtown?56:45)+(downtown?63:28)*random());
    highRises.push(b);
  }
  function createArkhamRockMaterial(){
    const rockMaterial=materials.rock.clone('Arkham exposed slate beds');
    rockMaterial.backFaceCulling=false;rockMaterial.diffuseColor.set(.60,.63,.70);
    rockMaterial.specularColor.set(.018,.021,.029);
    const size=192,cell=32;
    const rockMaps=(label)=>new B.DynamicTexture(label,{width:size,height:size},scene,true);
    const stone=rockMaps('Arkham jointed slate color'),normal=rockMaps('Arkham jointed slate relief');
    const ctx=stone.getContext(),pixels=ctx.createImageData(size,size),height=new Float32Array(size*size);
    const hash=(x,y)=>{
      x=((x%6)+6)%6;y=((y%6)+6)%6;
      const a=Math.imul(x+123,374761393)^Math.imul(y+431,668265263);
      return ((Math.imul(a^(a>>>13),1274126177)>>>8)&65535)/65535;
    };
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x+y*.33,v=y*.78+x*.12,bx=Math.floor(u/cell),by=Math.floor(v/cell);
      let a=Infinity,b=Infinity,tonal=.60;
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const p=bx+i,q=by+j,n=hash(p,q),m=hash(q+2,p+5);
        const r=Math.hypot(u-(p+.22+.56*n)*cell,(v-(q+.22+.56*m)*cell)*1.84);
        if(r<a){b=a;a=r;tonal=n;}else if(r<b)b=r;
      }
      const seed=(Math.imul(x+73,92837111)^Math.imul(y+139,689287499))>>>0;
      const grain=(((seed^(seed>>>17))&31)-15.5),crack=Math.max(0,1-(b-a)/2.9);
      const k=y*size+x,tone=186+21*tonal+14*Math.cos(y*.132+x*.048)+grain*.64-50*crack;
      pixels.data.set([tone*.95,tone*.98,tone,255],k*4);
      height[k]=tonal*.17+grain*.005-.49*crack;
    }
    ctx.putImageData(pixels,0,0);stone.update(false);stone.anisotropicFilteringLevel=4;
    const normalCtx=normal.getContext(),normalImg=normalCtx.createImageData(size,size);
    const at=(x,y)=>height[((y+size)%size)*size+(x+size)%size];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=at(x-1,y)-at(x+1,y),dy=at(x,y+1)-at(x,y-1),t=Math.hypot(dx,dy,1);
      normalImg.data.set([128+dx/t*125,128+dy/t*125,128+125/t,255],(y*size+x)*4);
    }
    normalCtx.putImageData(normalImg,0,0);normal.update(false);normal.level=.38;
    rockMaterial.diffuseTexture=stone;rockMaterial.bumpTexture=normal;return rockMaterial;
  }
  function buildArkhamMountain(g){const rockMaterial=arkhamRockMaterial;
    // One connected, closed shoreline with separate normals at the visible
    // ledges. Rendering and collision use the same surveyed cross-sections.
    const layerGroups=[[0,2],[2,4],[4,6],[6,8],[8,10],[10,12],[12,14],[14,16],[16,17]];
    const layerTones=[.88,.76,1.02,.82,.952,.72,.90,.83,.58];
    function bedPoint(r,k){
      if(k<arkhamBeds.length)return r.beds[k];
      return [r.outer+1.8,-4.5,0];
    }
    function addLayer(first,last,index){
      const positions=[],indices=[],uvs=[],colors=[],normals=[],substeps=3;
      const rows=(last-first)*substeps+1;
      for(let i=0;i<=arkhamSlices;i++){
        const r=arkhamRings[i%arkhamSlices],a=i*Math.PI*2/arkhamSlices;
        for(let n=0;n<rows;n++){
          const bed=first+n/substeps,j=Math.floor(bed),t=bed-j,A=bedPoint(r,j),B=bedPoint(r,Math.min(j+1,17));
          const radius=A[0]+(B[0]-A[0])*t,u=arkhamCenterU+r.dx*radius,v=arkhamCenterV+r.dz*radius;
          const relief=A[2]+(B[2]-A[2])*t;
          const rawY=A[1]+(B[1]-A[1])*t;
          const roadDistance=Math.abs(v-arkhamLane(u));
          const roadBed=u<1013?.38*(1-arkhamEase((roadDistance-9.0)/3.2)):0;
          const y=arkhamRoadCut(u,v,rawY)-.044-roadBed,[x,z]=toWorld(u,v);
          positions.push(x,y,z);uvs.push(i*.315,(rawY+bed*1.64+.34*Math.sin(a*4))/4.55);
          const local=.925+.073*Math.cos(a*17+bed*.28)+.10*relief;
          const wet=.625+.375*arkhamEase((rawY+1.7)/3.9);
          const edge=1-.11*Math.sin(Math.PI*Math.min(1,n/Math.max(1,rows*.22)+.5))**2;
          const angularJoint=1-.26*Math.max(0,1-Math.abs(Math.sin(i*.17+bed*.83))/.15)**2;
          const tone=layerTones[index]*local*wet*edge*angularJoint;
          colors.push(tone*.95,tone*.983,tone,1);
          if(i&&n){
            const c=positions.length/3-1,a0=c-rows-1,b=c-1,d=c-rows;
            if((i+n)%2)indices.push(a0,b,d,b,c,d);
            else indices.push(a0,b,c,a0,c,d);
          }
        }
      }
      B.VertexData.ComputeNormals(positions,indices,normals);
      if(normals[1]<0){
        for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
        B.VertexData.ComputeNormals(positions,indices,normals);
      }
      // Smooth the connection across the wrapped UV seam.
      for(let j=0;j<rows;j++){
        const a=j*3,b=(arkhamSlices*rows+j)*3;
        const x=normals[a]+normals[b],y=normals[a+1]+normals[b+1],z=normals[a+2]+normals[b+2];
        const h=Math.hypot(x,y,z)||1;
        for(const k of [a,b]){normals[k]=x/h;normals[k+1]=y/h;normals[k+2]=z/h;}
      }
      const m=new B.Mesh('Arkham connected bedrock layer '+(index+1),scene),data=new B.VertexData();
      Object.assign(data,{positions,indices,uvs,colors,normals});data.applyToMesh(m);
      if(index===1||index===3||index===5||index===7){
        m.convertToFlatShadedMesh();
        const flat=m.getVerticesData(B.VertexBuffer.NormalKind);
        for(let j=0;j<indices.length;j++){
          const src=indices[j]*3,n=j*3;
          const mix=.36+.32*arkhamEase((.67-Math.abs(flat[n+1]))/.55);
          const x=flat[n]*mix+normals[src]*(1-mix),y=flat[n+1]*mix+normals[src+1]*(1-mix),
            z=flat[n+2]*mix+normals[src+2]*(1-mix),l=Math.hypot(x,y,z)||1;
          flat[n]=x/l;flat[n+1]=y/l;flat[n+2]=z/l;
        }
        m.setVerticesData(B.VertexBuffer.NormalKind,flat);
      }
      m.parent=g.root;m.material=rockMaterial;m.isPickable=false;
    }
    layerGroups.forEach(([first,last],i)=>addLayer(first,last,i));
    // Fan across the level rock shelf under the existing institution and security wall.
    const cap=arkhamRings.map(r=>[arkhamCenterU+r.dx*r.inner,arkhamCenterV+r.dz*r.inner]);
    const summit=surface(g,'Arkham mountaintop natural plateau',cap,arkhamY-.044,'shale');
    summit.material=rockMaterial;
    function strip(name,left,right,key,lift,end=1038){
      const p=[],ix=[],uv=[];
      for(let u=955;u<=end;u++){
        for(const offset of [left,right]){
          const v=arkhamLane(u)+offset,[x,z]=toWorld(u,v);
          p.push(x,arkhamRamp(u)+lift,z);uv.push(u/5,v/5);
        }
        const i=p.length/3-2;
        if(i>=2)ix.push(i-2,i,i-1,i-1,i,i+1);
      }
      const m=organicMesh(name,p,ix,key,g.root);m.setVerticesData(B.VertexBuffer.UVKind,uv);
      if(m.getVerticesData(B.VertexBuffer.NormalKind)[1]<0)m.flipFaces(true);
    }
    strip('Arkham graded two-lane road',-5.75,5.75,'asphalt',.025);
    for(const side of [-1,1]){
      strip('Arkham raised roadside path',Math.min(side*5.75,side*7.45),Math.max(side*5.75,side*7.45),'walk',.07,1025);
      for(let u=958;u<1009;u+=3){
        const next=u+3,z=arkhamLane(u)+side*7.53,end=arkhamLane(next)+side*7.53,y=arkhamRamp(u),tip=arkhamRamp(next);
        beam(g,'Segmented rock-cut road parapet',[u,y+.32,z],[next,tip+.32,end],.38,.74,'asylumStone');
        beam(g,'Dressed parapet cap',[u,y+.72,z],[next,tip+.72,end],.53,.15,'asylumTrim');
        if(u%9!==4)continue;
        box(g,'Ramp granite lantern pier',u,y+.61,z,.62,1.22,.60,'asylumStone');
        box(g,'Ramp lantern amber glass',u,y+1.36,z,.26,.32,.26,'windowWarm');
        box(g,'Ramp lantern iron cap',u,y+1.58,z,.41,.13,.41,'metal');
      }
    }
    for(let u=961;u<1021;u+=7)
      beam(g,'Approach lane center stripe',[u,arkhamRamp(u)+.041,arkhamLane(u)],
        [u+2.3,arkhamRamp(u+2.3)+.041,arkhamLane(u+2.3)],.085,.016,'yellowPaint');
  }
  const landGroup=group('Gotham islands, boulevards and causeways');
  const arkhamRockMaterial=createArkhamRockMaterial();let arkhamTerrainGroup=null;
  surface(landGroup,'Gotham grass',main,-.02,'sod');
  function buildGothamShore(){
    const slate=scene.getMaterialByName('Arkham exposed slate beds');
    const stone=new B.StandardMaterial('Gotham coastal bedrock',scene);
    stone.diffuseTexture=slate.diffuseTexture;stone.bumpTexture=slate.bumpTexture;
    stone.diffuseColor.set(.62,.64,.63);stone.specularColor.set(.025,.025,.027);
    stone.emissiveColor.set(.026,.028,.03);stone.backFaceCulling=false;stone.twoSidedLighting=true;
    materials.gothamCoastalRock=stone;
    const quay=(u,v)=>u>829&&v>778&&v<884;
    const crossing=(u,v)=>bridges.some(b=>b.path.slice(1).some((q,i)=>
      distance(u,v,b.path[i],q)<b.width/2+6.5));
    const offsets=[[-1.45,-.045],[0,-.029],[.48,-.36],[1.27,-.64],[2.13,-1.62],[3.21,-1.73],
      [4.18,-2.57],[6.25,-2.75],[8.5,-4.2]];
    const coast=[];
    let meters=0;
    const normal=(a,b)=>{const dx=b[0]-a[0],dv=b[1]-a[1],h=Math.hypot(dx,dv);return [dv/h,-dx/h];};
    for(let i=0;i<main.length;i++){
      const a=main[i],b=main[(i+1)%main.length],n=normal(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const before=normal(main[(i+main.length-1)%main.length],a),after=normal(b,main[(i+2)%main.length]);
      const count=Math.ceil(len/1.85);
      for(let k=0;k<count;k++){
        const f=k/count,u=a[0]+(b[0]-a[0])*f,v=a[1]+(b[1]-a[1])*f;
        const start=Math.max(0,1-f*12),end=Math.max(0,1-(1-f)*12);
        const nx=n[0]+(before[0]-n[0])*start*.5+(after[0]-n[0])*end*.5;
        const nz=n[1]+(before[1]-n[1])*start*.5+(after[1]-n[1])*end*.5;
        coast.push({u,v,nx,nz,d:meters+len*f});
      }
      meters+=len;
    }
    const p=[],ix=[],uv=[],colors=[],normals=[];
    const rows=offsets.length;
    for(let i=0;i<=coast.length;i++){
      const {u,v,nx,nz,d}=coast[i%coast.length];
      const q=coast[(i+coast.length-1)%coast.length];
      const port=quay(u,v),previousPort=quay(q.u,q.v);
      if(i&&port&&previousPort){
        const length=Math.hypot(u-q.u,v-q.v);
        const wall=box(landGroup,'working dock seawall',(u+q.u)/2,-1.3,(v+q.v)/2,1.7,2.61,length+.18,'stone');
        wall.rotation.y=Math.atan2(q.u-u,v-q.v);
      }
      const step=(1+i%coast.length)%coast.length,phase=(step/coast.length)*Math.PI*2;
      const scale=1+.23*Math.sin(phase*13)+.21*Math.cos(phase*37)+.17*Math.sin(phase*79);
      const bank=ridgeGround(u-1.3*nx,v-1.3*nz);
      for(let j=0;j<rows;j++){
        const [width,y]=offsets[j],band=j/(rows-1);
        const slot=Math.floor(d/15),relief=sampleCliffFace(slot%6,slot%3,d/15-slot,1-band);
        const seam=Math.sin(phase*139+j*.54);
        const detail=j<=1?0:(.27*Math.cos(phase*69+j*.83)+.23*seam+.49*relief)*Math.sin(band*Math.PI);
        const reach=width*scale+detail,widthSafe=(crossing(u,v)||(u>=546&&u<=638&&v>938))?Math.min(.7,width*.19):reach;
        const [x,z]=toWorld(u+nx*widthSafe,v+nz*widthSafe);
        const bluff=u>=546&&u<=638&&v>938?0:bank*Math.max(0,1-j/6)**1.3;
        p.push(x,u>=546&&u<=638&&v>938?Math.min(-.08,y+detail):y+detail+bluff,z);uv.push((i===coast.length?meters:d)/4,(width-y+bluff)/4.7);
        const tone=.86-.23*band+.10*relief-.047*(j%2);
        colors.push(tone*.98,tone,tone*1.03,1);
        if(i&&j&&!(port&&previousPort)){
          const n=i*rows+j,a=n-rows-1,b=n-rows,c=n-1;
          ix.push(a,b,c,b,n,c);
        }
      }
    }
    B.VertexData.ComputeNormals(p,ix,normals);
    const mesh=new B.Mesh('Layered bedrock around Gotham Island',scene),data=new B.VertexData();
    Object.assign(data,{positions:p,indices:ix,uvs:uv,colors,normals});data.applyToMesh(mesh);
    mesh.parent=landGroup.root;mesh.material=stone;mesh.isPickable=false;
  }
  // Connect the gaps behind the Old Gotham plots and Wayne Tower with service streets.
  const garageSite={u:218.65,v:657.0,width:42.8,depth:34.9,step:3.25,entry:226.15};
  const rearLanes=[
    [[[226,642],[garageSite.entry,657.12]],10],
    [[[142,766],[319.8,766]],6.4],
    [[[319.9,767],[395.2,767]],6.4],
    [[[526,504],[526,603]],5.8]
  ];
  roads.push(...rearLanes);
  for(const [path,w] of rearLanes)streetSegments.push([path[0],path[1],w]);
  const streetNetwork=[
    ...streetSegments.map(([a,b,w])=>({a,b,w,bridge:false})),
    ...bridges.flatMap(({path,width})=>path.slice(1).map((b,i)=>({a:path[i],b,w:width,bridge:true})))
  ];
  for(const seg of streetNetwork){
    const {a,b}=seg, l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    seg.l=l;seg.dir=[(b[0]-a[0])/l,(b[1]-a[1])/l];
    seg.side=[-seg.dir[1],seg.dir[0]];
  }
  const grid=new Map(), streetCell=25;
  for(const seg of streetNetwork){
    const {a,b,w}=seg,pad=w/2+8;
    for(let x=Math.floor((Math.min(a[0],b[0])-pad)/streetCell);x<=Math.floor((Math.max(a[0],b[0])+pad)/streetCell);x++){
      for(let z=Math.floor((Math.min(a[1],b[1])-pad)/streetCell);z<=Math.floor((Math.max(a[1],b[1])+pad)/streetCell);z++){
        const key=x+':'+z;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(seg);
      }
    }
  }
  const streetsNear=(u,v)=>grid.get(Math.floor(u/streetCell)+':'+Math.floor(v/streetCell))||[];
  function streetEdge(u,v){
    let edge=Infinity;
    for(const seg of streetsNear(u,v)){
      edge=Math.min(edge,distance(u,v,seg.a,seg.b)-seg.w/2);
    }
    return edge;
  }
  function streetPoint(seg,t,offset=0){
    return [seg.a[0]+seg.dir[0]*t+seg.side[0]*offset,seg.a[1]+seg.dir[1]*t+seg.side[1]*offset];
  }
  const approaches=[];
  const junctions=new Map();
  const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
  for(let i=0;i<streetNetwork.length;i++)for(let j=i+1;j<streetNetwork.length;j++){
    const a=streetNetwork[i],b=streetNetwork[j];
    const determinant=cross(a.dir,b.dir);
    if(Math.abs(determinant)<.56||a.bridge||b.bridge)continue;
    const gap=[b.a[0]-a.a[0],b.a[1]-a.a[1]];
    const t=cross(gap,b.dir)/determinant,q=cross(gap,a.dir)/determinant;
    if(t< -1.5||q< -1.5||t>a.l+1.5||q>b.l+1.5)continue;
    const point=streetPoint(a,t);
    let junction=[...junctions.values()].find(k=>Math.hypot(k.point[0]-point[0],k.point[1]-point[1])<4);
    if(!junction){
      junction={point,approaches:[],width:Math.max(a.w,b.w)};
      junctions.set(junctions.size,junction);
    }
    for(const [seg,along,other] of [[a,t,b],[b,q,a]])for(const sign of [-1,1]){
      const advance=other.w/2/Math.abs(determinant)+2.9;
      const at=along+sign*advance;
      if(at<1||at>seg.l-1)continue;
      const [u,v]=streetPoint(seg,at),heading=[seg.dir[0]*sign,seg.dir[1]*sign];
      if(junction.approaches.some(k=>k.heading[0]*heading[0]+k.heading[1]*heading[1]>.96))continue;
      const leg={u,v,seg,at,heading,center:point};
      junction.approaches.push(leg);approaches.push(leg);
    }
  }
  const rampAt=(u,v)=>approaches.some(p=>{
    const dx=u-p.u,dz=v-p.v;
    return Math.abs(dx*p.heading[0]+dz*p.heading[1])<2.18&&Math.abs(dx*p.seg.side[0]+dz*p.seg.side[1])<p.seg.w/2+2.7;
  });
  function pavementHeight(u,v){
    if(onBridge(u,v))return bridgeTop;
    const edge=streetEdge(u,v);
    if(edge<.04||edge>2.8)return 0;
    const crown=Math.min(1,edge/.24,(2.8-edge)/.65);
    return crown*(rampAt(u,v)?.033:.154);
  }
  const streetBatches=new Map();
  function streetTriangle(key,points,wallNormal=null){
    let data=streetBatches.get(key);
    if(!data){data={positions:[],indices:[],normals:[],uvs:[]};streetBatches.set(key,data);}
    const start=data.positions.length/3;
    const [a,b,c]=points;
    const ax=a[0]-b[0],az=b[2]-a[2],bx=a[0]-c[0],bz=c[2]-a[2];
    const normal=wallNormal||[0,1,0],ay=a[1]-b[1],by=a[1]-c[1];
    const facing=(ay*bz-az*by)*normal[0]+(az*bx-ax*bz)*normal[1]+(ax*by-ay*bx)*normal[2];
    data.indices.push(...(facing<0?[start,start+1,start+2]:[start,start+2,start+1]));
    const scale=key==='asphalt'?5:key==='walk'?3.6:2.7;
    for(const [u,y,v] of points){
      const [x,z]=toWorld(u,v);
      data.positions.push(x,y,z);
      data.normals.push(...normal);
      data.uvs.push((wallNormal&&Math.abs(normal[0])>.5?v:u)/scale,(wallNormal?y:v)/scale);
    }
  }
  function streetQuad(key,a,b,c,d){
    streetTriangle(key,[a,b,c]);streetTriangle(key,[a,c,d]);
  }
  function streetPatch(key,seg,start,end,left,right,level){
    const pt=(t,s)=>{const [u,v]=streetPoint(seg,t,s);return [u,level,v];};
    streetQuad(key,pt(start,left),pt(end,left),pt(end,right),pt(start,right));
  }
  function roadEnd(seg,t){
    const [u,v]=streetPoint(seg,t),r=seg.w/2;
    const same=streetNetwork.some(k=>k!==seg&&distance(u,v,k.a,k.b)<k.w/2-.45);
    if(same&&r<=Math.max(...streetsNear(u,v).filter(k=>k!==seg&&distance(u,v,k.a,k.b)<k.w/2-.45).map(k=>k.w/2)))return;
    const p=[u,0,v];
    for(let n=0;n<20;n++){
      const a=n*Math.PI/10,b=(n+1)*Math.PI/10;
      streetTriangle('asphalt',[p,[u+Math.cos(a)*r,0,v+Math.sin(a)*r],[u+Math.cos(b)*r,0,v+Math.sin(b)*r]]);
    }
  }
  function ridgeStreetMerge(u,v){
    return Math.hypot(u-272,v-338.92)<11||Math.hypot(u-480,v-339)<11||
      (u<311||u>448)&&v>315&&ridgeAt(u,v)?.dist<ridgeDeckHalf+1.6;
  }
  function roadMarkings(seg,length=seg.l){
    if(seg.w<11)return;
    for(let k=3.2;k<length-3;k+=10.8){
      const [u,v]=streetPoint(seg,k);
      if(ridgeStreetMerge(u,v))continue;
      if(streetsNear(u,v).some(other=>other!==seg&&Math.abs(cross(seg.dir,other.dir))>.28&&
        distance(u,v,other.a,other.b)<other.w/2+5.1))continue;
      streetPatch('yellowPaint',seg,k-1.46,k+1.46,-.055,.055,.010);
      if(seg.w>=17)streetPatch('yellowPaint',seg,k-1.46,k+1.46,.16,.25,.010);
    }
  }
  function pavement(seg,length=seg.l){
    const r=seg.w/2;
    const pt=(t,s,h)=>{const [u,v]=streetPoint(seg,t,s);return [u,h,v];};
    for(const sign of [-1,1]){
      for(let at=.5;at<length-.5;at+=1.05){
        const end=Math.min(length-.4,at+1.05);
        const center=streetPoint(seg,(at+end)/2,sign*(r+.83));
        const [u,v]=center;
        if(!land(u,v)||buildings.some(b=>overlap(b,{u:u-.35,v:v-.35,w:.70,d:.70},.12)))continue;
        const clearAt=(t,s)=>{
          const p=streetPoint(seg,t,sign*s);
          return streetsNear(...p).every(k=>k===seg||distance(...p,k.a,k.b)>k.w/2+.13);
        };
        if(!clearAt(at,r+.11)||!clearAt(end,r+.11))continue;
        const heightAt=t=>rampAt(...streetPoint(seg,t,sign*(r+.83)))?.033:.154;
        const a=heightAt(at),b=heightAt(end);
        const s=offset=>sign*(r+offset);
        if(clearAt(at,r+2.75)&&clearAt(end,r+2.75)){
          streetQuad('walk',pt(at,s(.29),a),pt(end,s(.29),b),pt(end,s(2.75),b-.015),pt(at,s(2.75),a-.015));
        }
        const c=pt(at,s(.035),a*.64),d=pt(end,s(.035),b*.64);
        streetQuad('stone',c,d,pt(end,s(.29),b),pt(at,s(.29),a));
        const e=[c[0],-.011,c[2]],f=[d[0],-.011,d[2]];
        const outward=[sign*seg.side[0],0,-sign*seg.side[1]];
        streetTriangle('stone',[e,f,d],outward);
        streetTriangle('stone',[e,d,c],outward);
        if(Math.floor(at/1.05)%3===1){
          const k=at+.09;
          streetQuad('mortar',pt(k,s(.06),a*.75+.009),pt(k+.046,s(.06),a*.75+.009),
            pt(k+.046,s(.342),a+.008),pt(k,s(.342),a+.008));
        }
      }
    }
  }
  // A single joined ribbon gives each bridge an uninterrupted deck and shared, mitred rail edges.
  // Its asphalt sits above the structural deck and the roads that meet it.
  const bridgeTop=.025;
  function buildBridge(bridge){
    const {path,width:w}=bridge,r=w/2;
    const segments=path.slice(1).map((b,i)=>{
      const a=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),dir=[(b[0]-a[0])/l,(b[1]-a[1])/l];
      return {a,b,l,dir,side:[-dir[1],dir[0]],w};
    });
    function border(i,offset,y){
      const old=segments[Math.max(0,i-1)].side,next=segments[Math.min(segments.length-1,i)].side;
      const dx=old[0]+next[0],dz=old[1]+next[1],div=dx*next[0]+dz*next[1];
      return [path[i][0]+dx*offset/div,y,path[i][1]+dz*offset/div];
    }
    for(let i=0;i<segments.length;i++){
      const seg=segments[i];
      const travel=r-1.62;
      streetQuad('asphalt',border(i,-travel,bridgeTop),border(i+1,-travel,bridgeTop),
        border(i+1,travel,bridgeTop),border(i,travel,bridgeTop));
      for(const sign of [-1,1]){
        const edge=sign*r,outer=sign*(r+.22),pedestrian=sign*travel;
        streetQuad('walk',border(i,pedestrian,bridgeTop),border(i+1,pedestrian,bridgeTop),
          border(i+1,edge,bridgeTop),border(i,edge,bridgeTop));
        streetQuad('stone',border(i,edge,bridgeTop),border(i+1,edge,bridgeTop),
          border(i+1,outer,.095),border(i,outer,.095));
        const a=border(i,outer,.095),b=border(i+1,outer,.095);
        const c=border(i+1,outer,-.475),d=border(i,outer,-.475);
        const outward=[-seg.side[0]*sign,0,seg.side[1]*sign];
        streetTriangle('stone',[a,b,c],outward);streetTriangle('stone',[a,c,d],outward);
        for(const y of [.38,1.08]){
          beam(landGroup,'continuous mitred bridge handrail',border(i,edge,y),border(i+1,edge,y),
            .137,.125,bridge.brass?'brass':'metal');
        }
        for(let t=2.5;t<seg.l-1.8;t+=4.8){
          const [x,z]=streetPoint(seg,t,edge);
          box(landGroup,'bridge rail stanchion',x,.55,z,.125,1.10,.13,'tin');
          const stripe=sign*(travel-.14);
          streetPatch('paint',seg,t-.43,t+.43,stripe-.048,stripe+.048,bridgeTop+.007);
        }
        if(i<segments.length-1){
          const [x,,z]=border(i+1,edge,0);
          box(landGroup,'bridge joint rail support',x,.55,z,.15,1.10,.15,'metal');
        }
      }
      for(let t=8;t<seg.l-4;t+=19){
        const [u,v]=streetPoint(seg,t);
        const footing=box(landGroup,'pier with concrete cap',u,-1.43,v,4.1,2.65,3.8,'stone');
        footing.rotation.y=Math.atan2(-seg.dir[0],seg.dir[1]);
        const cap=box(landGroup,'bridge support crosshead',u,-.41,v,w+.15,.33,2.45,'concrete');
        cap.rotation.y=footing.rotation.y;
      }
      for(let t=4;t<seg.l-2;t+=10.8)streetPatch('yellowPaint',seg,t-1.4,t+1.4,-.052,.052,bridgeTop+.01);
    }
    for(const i of [0,path.length-1]){
      const a=border(i,-r,bridgeTop+.004),b=border(i,r,bridgeTop+.004);
      beam(landGroup,'recessed end expansion strip',a,b,.118,.013,'metal');
    }
  }
  // Non-overlapping connected road and sidewalk geometry.
  function buildJoinedStreets(){
    const ar=p=>p.reduce((a,b,i)=>{const c=p[(i+1)%p.length];return a+b[0]*c[1]-b[1]*c[0];},0),cc=p=>ar(p)<0?p.slice().reverse():p,ok=p=>p.length>=3&&Math.abs(ar(p))>1e-6;
    const bb=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))],hit=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
    const ev=(p,a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    function clip(p,a,b,inside){const out=[];for(let j=0;j<p.length;j++){const x=p[j],y=p[(j+1)%p.length],f=ev(x,a,b),g=ev(y,a,b),i=inside?f>=-1e-9:f<=1e-9,k=inside?g>=-1e-9:g<=1e-9;if(i)out.push(x);if(i!==k&&Math.abs(f-g)>1e-12){const t=f/(f-g);out.push([x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t]);}}return out;}
    function sub(p,c){const out=[];for(let i=0;i<c.length&&ok(p);i++){const a=c[i],b=c[(i+1)%c.length],q=clip(p,a,b,false);if(ok(q))out.push(q);p=clip(p,a,b,true);}return out;}
    function keys(b){const a=[];for(let x=Math.floor(b[0]/24);x<=Math.floor(b[2]/24);x++)for(let z=Math.floor(b[1]/24);z<=Math.floor(b[3]/24);z++)a.push(x+':'+z);return a;}
    function put(map,p){p=cc(p);const a={p,b:bb(p)};for(const k of keys(a.b)){if(!map.has(k))map.set(k,[]);map.get(k).push(a);}}
    function remove(p,map){const b=bb(p),items=new Set();for(const k of keys(b))for(const a of map.get(k)||[])if(hit(b,a.b))items.add(a);let pieces=[cc(p)];for(const a of items){pieces=pieces.flatMap(q=>hit(bb(q),a.b)?sub(q,a.p):[q]);if(!pieces.length)break;}return pieces;}
    const shape=(s,a,b,l,r)=>cc([streetPoint(s,a,l),streetPoint(s,b,l),streetPoint(s,b,r),streetPoint(s,a,r)]);
    const disk=(u,v,r)=>Array.from({length:32},(_,i)=>[u+r*Math.cos(i*Math.PI/16),v+r*Math.sin(i*Math.PI/16)]);
    const roadsMap=new Map(),walkMap=new Map(),buildingMap=new Map(),ridgeRoadMap=new Map(),ridgeWalkMap=new Map(),raw=[],walks=[];
    for(const footprint of ridgeJoinFootprints(ridgeDeckHalf))put(ridgeRoadMap,footprint);
    for(const footprint of ridgeJoinFootprints(ridgeWalkHalf))put(ridgeWalkMap,footprint);
    const approach=streetNetwork.find(k=>!k.bridge&&k.b[0]===508&&k.b[1]===272),cut=approach?Math.max(0,approach.l-12):0;
    const level=(u,v)=>approach?Math.max(0,Math.min(1,((u-approach.a[0])*approach.dir[0]+(v-approach.a[1])*approach.dir[1]-cut)/12))*bridgeTop:0;
    const face=(p,key,y)=>{for(let i=1;i<p.length-1;i++)streetTriangle(key,[p[0],p[i],p[i+1]].map(([u,v])=>[u,y(u,v),v]));};
    for(const seg of streetNetwork){
      if(seg.bridge)continue;const end=seg===approach?cut:seg.l,r=seg.w/2;
      raw.push({p:shape(seg,0,end,-r,r),y:()=>0});
      for(const t of [0,end]){if(seg===approach&&t===end)continue;const [u,v]=streetPoint(seg,t);raw.push({p:disk(u,v,r),y:()=>0});walks.push({p:disk(u,v,r+2.75)});}
      if(seg===approach){
        raw.push({p:cc([streetPoint(seg,cut,-r),[502.12,272],[513.88,272],streetPoint(seg,cut,r)]),y:level});
        for(const side of [-1,1])walks.push({p:cc([streetPoint(seg,cut,side*r),[508+side*5.88,272],[508+side*7.5,272],streetPoint(seg,cut,side*(r+2.45))]),taper:true});
      }
      for(let t=0;t<end;t+=2.4)for(const side of [-1,1])walks.push({p:shape(seg,t,Math.min(end,t+2.4),Math.min(side*r,side*(r+2.75)),Math.max(side*r,side*(r+2.75)))});
    }
    let nRoad=0,nWalk=0;
    for(const {p,y} of raw){for(const a of remove(p,roadsMap))for(const q of remove(a,ridgeRoadMap)){face(q,'asphalt',y);nRoad++;}put(roadsMap,p);}
    for(const seg of streetNetwork.filter(k=>k.bridge))put(roadsMap,shape(seg,0,seg.l,-seg.w/2,seg.w/2));
    for(const b of buildings)put(buildingMap,[[b.u-.06,b.v-.06],[b.u+b.w+.06,b.v-.06],[b.u+b.w+.06,b.v+b.d+.06],[b.u-.06,b.v+b.d+.06]]);
    for(const {p,taper} of walks){
      const center=p.reduce((a,b)=>[a[0]+b[0]/p.length,a[1]+b[1]/p.length],[0,0]);
      if(!land(...center)&&!p.some(q=>land(...q)))continue;
      for(const join of remove(p,ridgeWalkMap))for(const a of remove(join,roadsMap))for(const b of remove(a,buildingMap))for(const q of remove(b,walkMap)){
        if(!q.some(k=>land(...k)))continue;
        const y=(u,v)=>taper?Math.max(bridgeTop,.145-.12*level(u,v)/bridgeTop):rampAt(u,v)?.034:.154;
        face(q,'walk',y);nWalk++;
        for(let j=0;j<q.length;j++){const a=q[j],b=q[(j+1)%q.length],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(Math.abs(streetEdge(...m))>.13||Math.hypot(a[0]-b[0],a[1]-b[1])<.035)continue;
          const normal=[b[1]-a[1],0,b[0]-a[0]],l=Math.hypot(normal[0],normal[2])||1;normal[0]/=l;normal[2]/=l;
          streetTriangle('stone',[[a[0],0,a[1]],[b[0],0,b[1]],[b[0],y(...b),b[1]]],normal);streetTriangle('stone',[[a[0],0,a[1]],[b[0],y(...b),b[1]],[a[0],y(...a),a[1]]],normal);}
      }put(walkMap,p);
    }
    for(const seg of streetNetwork){if(seg.bridge)continue;const end=seg===approach?cut:seg.l;for(let k=7;k<end-3;k+=17.3){const side=seg.w*.30*(Math.floor(k/8)%2===0?1:-1),[u,v]=streetPoint(seg,k,side);if(streetsNear(u,v).some(o=>o!==seg&&distance(u,v,o.a,o.b)<o.w/2))continue;streetPatch('grit',seg,k-.67,k+1.21,side-.39,side+.47,.003);streetPatch('roof',seg,k+.70,k+.74,side-.43,side+.49,.005);}roadMarkings(seg,end);}
    console.info('Joined Gotham road and sidewalk polygons',nRoad,nWalk);
  }
  buildJoinedStreets();
  buildGothamShore();
  for(const bridge of bridges)buildBridge(bridge);
  for(const p of approaches){
    const {seg,at}=p;
    if(seg.w<9||ridgeAt(...streetPoint(seg,at))?.dist<ridgeWalkHalf+1)continue;
    const width=seg.w*.5-.30,sign=p.heading[0]*seg.dir[0]+p.heading[1]*seg.dir[1]>0?1:-1;
    for(let x=-width+.30;x<width-.17;x+=.79){
      streetPatch('paint',seg,at-.94,at+.94,x-.21,x+.21,.015);
    }
    for(const side of [-1,1]){
      const [u,v]=streetPoint(seg,at,side*(seg.w*.5+.91));
      if(!land(u,v,1)||streetEdge(u,v)<.20||buildings.some(b=>u>b.u-.8&&u<b.u+b.w+.8&&v>b.v-.8&&v<b.v+b.d+.8))continue;
      const y=pavementHeight(u,v)+.006;
      const a=side*(seg.w*.5+.58),b=side*(seg.w*.5+1.30);
      streetPatch('yellowPaint',seg,at-.56,at+.56,Math.min(a,b),Math.max(a,b),y);
      for(let row=-2;row<=2;row++)for(let col=-1;col<=1;col++){
        const s=side*(seg.w*.5+.94)+col*.17,t=at+row*.19;
        streetPatch('brass',seg,t-.045,t+.045,s-.045,s+.045,y+.008);
      }
    }
    const stop=at+sign*2.1, side=sign>0?-1:1;
    streetPatch('paint',seg,stop-.12,stop+.12,Math.min(.20*side,width*side),Math.max(.20*side,width*side),.016);
  }
  for(const [key,data] of streetBatches){
    const mesh=new B.Mesh(key+' street surface',scene),vertices=new B.VertexData();
    Object.assign(vertices,data);vertices.applyToMesh(mesh);
    add(landGroup,mesh,-86,0,657.4,key,false);
  }
  streetBatches.clear();
  for(const subplot of parks){
    if(subplot===originalPark||subplot===botanicalParcel)continue;
    const [u,v,w,d]=subplot;
    box(landGroup,'park footpath',u+w*.52,.022,v+d/2,2.25,.035,d,'cobbles');
    box(landGroup,'park footpath',u+w/2,.023,v+d*.55,w,.035,2.26,'cobbles');
  }
  // Reduce the unused ground at important front doors with paved forecourts broken up by medians,
  // brick edges and planting strips. Keep the vehicular network and the pedestrian approaches connected.
  const forecourts=[
    {at:[776,689],size:[38,24],lanes:[[-8,8],[-3,3]]},
    {at:[603,743],size:[28,12],lanes:[[-5,5],[-2,2]]},
    {at:[118,670],size:[17,19],lanes:[[-3,3],[-4,4]]},
    {at:[750,835],size:[27,14],lanes:[[-3,3],[-2,2]]}
  ];
  for(const {at:[u,v],size:[w,d],lanes:[xs,zs]} of forecourts){
    for(let x=-w/2;x<w/2;x+=2.5)for(let z=-d/2;z<d/2;z+=2.5){
      const cx=u+x+1.25,cz=v+z+1.25;
      const lot={u:cx-1.25,v:cz-1.25,w:2.5,d:2.5};
      if(streetEdge(cx,cz)<2.78||!land(cx,cz,1.7)||buildings.some(b=>overlap(b,lot,.04)))continue;
      const isPath=x>xs[0]&&x<xs[1]||z>zs[0]&&z<zs[1];
      if(isPath)box(landGroup,'inlaid flagstone plaza path',cx,.026,cz,2.48,.047,2.48,'cobbles');

    }
  }
  finish(landGroup);

  const faceInfo={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]};
  function basis(b){
    const d=faceInfo[b.face], side=[d[1],-d[0]];
    const mid=[b.u+b.w/2,b.v+b.d/2];
    const depth=d[0]?b.w:b.d, span=d[0]?b.d:b.w;
    const pos=(s,t)=>[mid[0]+side[0]*s+d[0]*t,mid[1]+side[1]*s+d[1]*t];
    return {d,side,mid,depth,span,pos,door:pos(0,depth/2)};
  }
  for(const b of buildings)b.plan=basis(b);

  function cityDistrict(b){
    const [u,v]=b.plan.mid;
    if(v<490&&u<501)return 'burnside';
    if(v>747&&u>500)return 'harbor';
    if(u>505)return 'financial';
    return 'historic';
  }

  function districtSilhouette(b,g){
    const {mid:[u,v],pos,depth,d,span}=b.plan, district=cityDistrict(b);
    if((district==='historic'||district==='burnside') && (b.style==='townhouse'||b.kind==='home'||b.style==='midrise')){
      const signature=Math.floor(b.u+b.v)%4;
      const corner=(signature===0||signature===3)?-.30:.30;
      const [a,z]=pos(corner*span,depth*.34);
      if(b.style==='midrise'&&signature!==2){
        const w=Math.min(5.5,b.w*.47,b.d*.47);
        cylinder(g,'Old Gotham corner turret',a,b.h-1.40,z,w,5.2,'brickRed');
        cylinder(g,'limestone turret eave',a,b.h+1.30,z,w+.45,.30,'limestone');
        cylinder(g,'steep slate turret roof',a,b.h+2.9,z,w+.24,3.18,'roof',.18);
        cylinder(g,'wrought iron roof finial',a,b.h+4.58,z,.11,.66,'metal',.045);
      }else{
        const w=Math.min(span*.16,2.42);
        for(const k of [-1,1]){
          const [x,z]=pos(k*span*.24,depth/2-.34);
          box(g,'Old Gotham stepped roof gable',x,b.h+.85,z,d[0]?1.10:w,1.7,d[0]?w:1.10,'brickRed');
          box(g,'Old Gotham raised gable cap',x,b.h+1.91,z,d[0]?.93:w*.62,.52,d[0]?w*.62:.93,'limestone');
        }
      }
    }else if(district==='financial'&&(b.style==='tower'||b.kind==='tower')){
      const w=b.w*.25,l=b.d*.35,y=b.h+(b.style?2.9:17),a=u+b.w*.07;
      box(g,'financial district inset bronze crown',a,y,v,w,4.3,l,'brass');
      for(const side of [-1,1]){
        box(g,'Art Deco crown end fin',a+side*w*.43,y+.79,v,.23,5.55,l+.44,'stone');
        box(g,'illuminated high-rise cornice',a,y+1.74,v+side*l*.51,w*.84,.15,.11,'windowWarm');
      }
    }else if(district==='harbor'&&(b.style==='loft'||b.style==='midrise')){
      const [a,z]=pos(-span*.24,-b.plan.depth*.18);
      box(g,'dock loft iron roof monitor',a,b.h+.85,z,d[0]?3.75:2.73,1.7,d[0]?2.73:3.75,'metal');
      const pitch=box(g,'sloped harbor roof monitor',a,b.h+1.80,z,d[0]?4.1:2.98,.21,d[0]?2.98:4.1,'oxidized');
      pitch.rotation[d[0]?'z':'x']=.17;
      box(g,'industrial roof monitor glazing',a,b.h+1.31,z,d[0]?3.81:2.77,.39,d[0]?2.77:3.81,'glass');
    }
  }

  function facadeCharacter(b,g,full){
    const f=b.plan,{d,span,depth,pos}=f,district=cityDistrict(b);
    const out=depth/2;
    if(b.kind==='station')return;
    const oriented=(name,s,y,t,w,h,l,material)=>{
      const [u,v]=pos(s,t);
      return box(g,name,u,y,v,d[0]?l:w,h,d[0]?w:l,material);
    };
    if((district==='historic'||district==='burnside') && (b.kind==='home'||b.style==='townhouse'||b.style==='midrise')){
      const n=Math.min(3,Math.floor((b.h-4)/3.0));
      const width=Math.min(span*.20,2.35);
      if(full)for(const side of [-1,1])for(let floor=0;floor<n;floor++){
        const s=side*span*.29,y=5.72+floor*3.0;
        oriented('projecting Old Gotham oriel bay',s,y,out+.16,width,2.17,.58,'brownstone');
        oriented('deep bay window sill',s,y-1.03,out+.32,width+.26,.23,.76,'limestone');
        oriented('oriel bay pane',s,y+.10,out+.47,width*.68,1.46,.052,
          (floor+Math.round(b.u))%3===0?'paneAmber':'paneDark');
        oriented('bay window mullion',s,y+.10,out+.50,.079,1.62,.071,'metal');
        oriented('overhanging bay cornice',s,y+1.12,out+.35,width+.29,.21,.83,'roof');
      }
      if(full&&district==='burnside'){
        const w=Math.min(span-1,doorWidth(b)+2.1);
        oriented('Burnside dressed granite entrance landing',0,.091,out+.48,w,.18,.89,'limestone');
        for(const side of [-1,1]){
          oriented('Burnside wrought-iron stoop rail',side*w*.48,.91,out+.57,.078,.085,1.01,'oxidized');
          for(const at of [.15,.54,.99])oriented('Burnside square iron baluster',
            side*w*.48,.50,out+at,.065,.87,.065,'metal');
        }
      }
      for(const side of [-1,1]){
        oriented('dressed stone doorway quoin',side*(doorWidth(b)/2+.23),1.82,out+.29,.21,3.64,.34,'limestone');
      }
    }else if(district==='financial'){
      const W=Math.min(span*.85,18);
      oriented('downtown bronze entrance header',0,3.32,out+.19,W,.30,.34,'brass');
      if(full&&span>12){
        const lintel=Math.min(8.8,W*.60);
        oriented('Art Deco bronze canopy rim',0,3.42,out+.93,lintel,.20,1.59,'brass');
        oriented('art deco lobby opal light strip',0,3.30,out+1.36,lintel-.25,.045,.22,'windowWarm');
        for(const side of [-1,1]){
          const x=side*(doorWidth(b)*.5+.51);
          oriented('bronze fluted lobby door jamb',x,1.58,out+.43,.48,3.15,.35,'brass');
          for(let rib=-1;rib<=1;rib++)oriented('ribbed lobby jamb highlight',x+rib*.135,1.58,out+.62,.042,2.91,.025,'ivory');
        }
      }
      if(full&&span>12)for(const side of [-1,1]){
        oriented('dark polished stone entry pilaster',side*W*.44,1.76,out+.25,.36,3.52,.49,'dark');
        oriented('bronze entrance pilaster collar',side*W*.44,3.42,out+.30,.52,.19,.54,'brass');
      }
    }else if(b.style||b.kind==='club'){
      const W=Math.min(11,span*.62);
      oriented('riveted dock lintel',0,3.35,out+.21,W,.33,.47,'oxidized');
      if(full&&b.style==='loft'&&span>12){
        const x=span*.29,w=Math.min(3.75,span*.30);
        oriented('harbor loading door rolled steel panel',x,1.56,out+.345,w,2.52,.095,'zinc');
        for(let slot=0;slot<9;slot++)oriented('shadow between dock shutter slats',
          x,.44+slot*.276,out+.40,w-.084,.035,.028,'blueSteel');
        oriented('loading door overhead steel hood',x,2.95,out+.48,w+.31,.34,.32,'oxidized');
        oriented('dock impact bumper and loading step',x,.22,out+.56,w+.19,.28,.47,'metal');
      }
      if(full)for(let n=-2;n<=2;n++){
        oriented('harbor lintel bolt head',n*W*.17,3.35,out+.463,.105,.098,.06,'silver');
      }
    }
    const [u,v]=pos(0,out+Math.min(1.24,b.style==='townhouse'?.87:1.24));
    const [x,z]=pos(0,out+.19);
    // Shared light falloffs tint the entry, paving and nearby walls without per-building light passes.
    const warm=district!=='harbor'||b.kind==='club';
    oriented('entry wall light fixture',doorWidth(b)/2+.43,2.88,out+.31,.16,.27,.15,warm?'windowWarm':'cold');
    if(full){
      const mat=b.kind==='theatre'||b.kind==='club'?'entryRose':warm?'entryWarm':'entryCool';
      const wash=box(g,'light spilling across entrance paving',u,.183,v,Math.min(5.5,span*.53),.006,2.19,mat);
      wash.rotation.y=({south:Math.PI,north:0,east:Math.PI/2,west:-Math.PI/2})[b.face];
      const pane=add(g,B.MeshBuilder.CreatePlane('soft entry light on facade',{
        width:Math.min(5,span*.64),height:3.55,sideOrientation:B.Mesh.DOUBLESIDE
      },scene),x,1.95,z,mat);
      pane.rotation.y=wash.rotation.y;
    }
  }

  function* farBuildingSteps(b){
    if(b.kind==='asylum'){const g=group('Distant new Arkham Asylum');g.root.setEnabled(false);let done=false;try{arkhamArchitecture(b,g,g,true);yield;yield* finishSteps(g);g.root.position.y=arkhamY;g.root.setEnabled(true);done=true;return g;}finally{if(!done)release(g);}}
    const g=group('Distant '+b.name);g.root.position.y=b.level||0;g.root.setEnabled(false);let done=false;try{
    if(usesSculptFacade(b)){
      const plan=modularFacadePlan(b),{u,v,ground,storey,floors,stoneFloors}=plan;
      modularGroundProxy(b,g,plan);yield;
      if(stoneFloors)bakedFacade(g,plan,ground,stoneFloors*storey,stoneFloors,false,null,true);
      if(floors>stoneFloors)bakedFacade(g,plan,ground+stoneFloors*storey,(floors-stoneFloors)*storey,floors-stoneFloors,true);
      box(g,'far roof',u,b.h+.12,v,b.w+.2,.25,b.d+.2,'roof');
      if(b.style==='tower'||b.kind==='tower')box(g,'far crown',u,b.h+1.7,v,b.w*.66,3.1,b.d*.62,'roof');
      yield* finishSteps(g);g.root.setEnabled(true);done=true;return g;
    }
    if(b.style){infillUpper(b,g,0);districtSilhouette(b,g);yield* finishSteps(g);g.root.setEnabled(true);done=true;return g;}
    const center=b.plan.mid;
    const inheritedStyle=b.kind==='home'||b.kind==='manor'?'townhouse':b.kind==='tower'?'tower':'midrise';
    windowVolume({...b,style:inheritedStyle},g,center[0],center[1],0,b.h,b.w,b.d);yield;
    box(g,'far cornice',center[0],b.h,center[1],b.w+.44,.48,b.d+.48,'ivory');
    box(g,'silhouette parapet',center[0],b.h+.45,center[1],b.w*.89,1.0,b.d*.88,'roof');
    if(b.kind==='tower'){
      box(g,'spire base',center[0],b.h*1.03,center[1],b.w*.44,b.h*.14,b.d*.44,'stone');
      cylinder(g,'Wayne Tower spire',center[0],b.h*1.18,center[1],3.4,b.h*.18,'tin',.12);
    }
    if(b.h>18){
      for(const y of [b.h*.29,b.h*.57,b.h*.75]){
        box(g,'far window glow',center[0],y,b.v-.04,b.w*.47,.70,.10,'amber');
        box(g,'far window glow',b.u-.05,y,center[1],.10,.66,b.d*.43,'cold');
      }
    }
    yield* finishSteps(g);g.root.setEnabled(true);done=true;return g;
    }finally{if(!done)release(g);}
  }
  function farBuilding(b){return finishNow(farBuildingSteps(b));}

  const frontMaterials=new Map();
  function frontageMaterial(b) {
    const key=b.skin+' '+b.style;
    if(frontMaterials.has(key))return frontMaterials.get(key);
    const glass=['blueGlass','zinc','blueSteel'].includes(b.skin);
    const decorated=!glass&&b.style==='tower';
    const t=new B.DynamicTexture('Glazing and masonry · '+key,{width:256,height:256},scene,true);
    const c=t.getContext();
    c.fillStyle=colors[b.skin];c.fillRect(0,0,256,256);
    for(let y=0;y<256;y+=8){
      c.fillStyle=y%16?'rgba(12,15,24,.13)':'rgba(214,186,163,.13)';
      c.fillRect(0,y,256,1);
    }
    for(let i=0;i<420;i++){
      c.fillStyle=i%3?'rgba(20,16,19,.11)':'rgba(235,220,206,.14)';
      c.fillRect(random()*256,random()*256,1+random()*4,1+random()*4);
    }
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const x=col*64,y=row*64,w=glass?55:decorated?36:31;
      const l=x+(64-w)/2,h=glass?52:41;
      const glow=(row*7+col*13+(b.skin.charCodeAt(0)%7))%9;
      const isLit=glow<3;
      const z=c.createLinearGradient(l,y+7,l+w*.73,y+8+h);
      z.addColorStop(0,isLit?(glow===0?'#f6cd92':'#c99665'):(glass?'#6a7f92':'#566275'));
      z.addColorStop(.57,isLit?'#a16e51':'#3b4c61');
      z.addColorStop(1,isLit?'#593f3a':'#252e3e');
      c.fillStyle='rgba(18,22,28,.86)';c.fillRect(l-3,y+5,w+6,h+5);
      c.fillStyle=z;c.fillRect(l,y+8,w,h);
      c.fillStyle=isLit?'rgba(255,220,167,.46)':'rgba(164,191,208,.25)';
      c.fillRect(l+2,y+10,w-4,2);
      c.fillStyle='rgba(21,25,32,.58)';
      c.fillRect(l+w*.51,y+8,2,h);
      c.fillRect(l,y+8+h*.42,w,2);
      for(let k=0;k<3;k++){
        const low=(k*7+col*12+row*7)%16+5;
        c.fillRect(l+3+k*w*.26,y+7+h-low,5+k,low);
      }
      c.fillStyle=glass?'#818e92':decorated?'#aea291':'#b29b87';
      c.fillRect(l-3,y+9+h,w+6,2);
      if(decorated){
        c.fillRect(x+5,y+3,5,60);
        c.fillRect(x+53,y+3,3,60);
      }
      if(b.style==='loft'){
        c.fillStyle='rgba(21,25,32,.55)';
        c.fillRect(l+w*.25,y+8,1,h);c.fillRect(l+w*.76,y+8,1,h);
      }
    }
    t.wrapU=B.Texture.WRAP_ADDRESSMODE;t.wrapV=B.Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel=4;t.update();
    const m=new B.StandardMaterial('Gotham patterned frontage '+key,scene);
    m.diffuseTexture=t;m.emissiveTexture=t;
    m.emissiveColor.set(.15,.17,.22);
    m.specularColor.set(glass?.19:.03,glass?.23:.03,glass?.29:.04);
    m.specularPower=glass?64:16;
    const materialKey='facade '+key;
    materials[materialKey]=m;frontMaterials.set(key,materialKey);
    return materialKey;
  }
  function windowVolume(b,g,u,v,bottom,top,w,d,skipFace=null){
    if(top-bottom<.05)return;
    const key=frontageMaterial(b);
    const storey=b.style==='tower'?4.1:3.36,bay=b.style==='tower'?3.45:2.65;
    const rows=Math.max(1,Math.round((top-bottom)/storey));
    const vertices=new B.VertexData(), positions=[], indices=[], normals=[], uvs=[];
    const [x,z]=toWorld(u,v);
    const faces=[
      [-1,0,d,[[x-w/2,z-d/2],[x-w/2,z+d/2]]],
      [1,0,d,[[x+w/2,z+d/2],[x+w/2,z-d/2]]],
      [0,-1,w,[[x+w/2,z-d/2],[x-w/2,z-d/2]]],
      [0,1,w,[[x-w/2,z+d/2],[x+w/2,z+d/2]]]
    ];
    for(const [nx,nz,length,[a,c]] of faces){
      if(skipFace&&nx===-skipFace[0]&&nz===skipFace[1])continue;
      const base=positions.length/3,columns=Math.max(1,Math.round(length/bay));
      positions.push(a[0],bottom,a[1],c[0],bottom,c[1],c[0],top,c[1],a[0],top,a[1]);
      for(let i=0;i<4;i++)normals.push(nx,0,nz);
      indices.push(base,base+2,base+1,base,base+3,base+2);
      const q=Math.floor(b.v%4)*.25,j=Math.floor(b.u%4)*.25;
      uvs.push(q,j,q+columns/4,j,q+columns/4,j+rows/4,q,j+rows/4);
    }
    Object.assign(vertices,{positions,indices,normals,uvs});
    const m=new B.Mesh('Facade window grid with independent wall coordinates',scene);
    vertices.applyToMesh(m);add(g,m,-86,0,657.4,key);
  }
  // Reuse the cube topology for hundreds of sized masonry pieces, retaining physical edges in one mesh per material.
  const cube=B.MeshBuilder.CreateBox('Masonry geometry topology',{size:1},scene);
  const cubePosition=cube.getVerticesData(B.VertexBuffer.PositionKind);
  const cubeNormal=cube.getVerticesData(B.VertexBuffer.NormalKind),cubeIndex=cube.getIndices();
  cube.dispose();
  function facadeRelief(b,g,u,v,base,top,w,d){
    const levels=Math.max(1,Math.round((top-base)/(b.style==='tower'?4.1:3.35)));
    const height=(top-base)/levels;
    const glass=['blueGlass','zinc','blueSteel'].includes(b.skin),skin=glass?'blueSteel':b.skin;
    const trim=glass?'tin':b.skin==='limestone'?'stone':'limestone';
    const meshes=new Map();
    function piece(x,y,z,sx,sy,sz,key,normal=null){
      if(!meshes.has(key))meshes.set(key,{positions:[],indices:[],normals:[],uvs:[]});
      const out=meshes.get(key),[wx,wz]=toWorld(x,z);
      const first=out.positions.length/3;
      if(normal){
        const reverseIndex=[];
        for(let k=0;k<cubePosition.length;k+=3){
          if(cubeNormal[k]*normal[0]+cubeNormal[k+2]*normal[1]<.5)continue;
          reverseIndex[k/3]=out.positions.length/3;
          const vx=wx+cubePosition[k]*sx,vy=y+cubePosition[k+1]*sy,vz=wz+cubePosition[k+2]*sz;
          out.positions.push(vx,vy,vz);out.normals.push(cubeNormal[k],cubeNormal[k+1],cubeNormal[k+2]);
          out.uvs.push((Math.abs(cubeNormal[k])>.5?vz:vx)/2.6,vy/2.6);
        }
        for(let k=0;k<cubeIndex.length;k+=3){
          const a=reverseIndex[cubeIndex[k]],b=reverseIndex[cubeIndex[k+1]],c=reverseIndex[cubeIndex[k+2]];
          if(a!==undefined&&b!==undefined&&c!==undefined)out.indices.push(a,b,c);
        }
        return;
      }
      for(let k=0;k<cubePosition.length;k+=3){
        const vx=wx+cubePosition[k]*sx,vy=y+cubePosition[k+1]*sy,vz=wz+cubePosition[k+2]*sz;
        out.positions.push(vx,vy,vz);
        out.normals.push(cubeNormal[k],cubeNormal[k+1],cubeNormal[k+2]);
        out.uvs.push((Math.abs(cubeNormal[k])>.5?vz:vx)/2.6,(Math.abs(cubeNormal[k+1])>.5?vz:vy)/2.6);
      }
      for(const n of cubeIndex)out.indices.push(first+n);
    }
    piece(u,(base+top)/2,v,w-.55,top-base,d-.55,skin);
    const fronts=[[-1,0,d,w/2],[1,0,d,w/2],[0,-1,w,d/2],[0,1,w,d/2]];
    for(const [nx,nz,span,edge] of fronts){
      const count=Math.max(2,Math.round(span/(b.style==='tower'?3.28:2.7)));
      const bay=span/count, opening=bay*(glass?.80:b.style==='loft'?.68:.59), pier=bay-opening;
      const rowBase=height*(glass?.23:.31), winH=height-rowBase-.19;
      const put=(s,y,t,bw,bh,depth,key)=>piece(
        u+nx*(edge+t)+nz*s,y,v+nz*(edge+t)+nx*s,nx?depth:bw,bh,nx?bw:depth,key,
        ['reveal','glass','windowWarm','dusk'].includes(key)?[-nx,nz]:null);
      for(let i=0;i<=count;i++){
        const outer=i===0||i===count, pos=-span/2+i*bay;
        const column=outer?Math.max(.22,pier*.6):pier;
        put(pos,(base+top)/2,outer?.09:-.055,column,top-base+.01,.49,outer?trim:skin);
        if(glass||outer||i%3===0){
          put(pos,(base+top)/2,.19,glass?.16:outer?.26:.19,top-base,.24,trim);
        }
      }
      for(let floor=0;floor<levels;floor++){
        const y=base+floor*height;
        put(0,y+rowBase*.50,-.056,span,rowBase,.47,skin);
        put(0,y+.065,.05,span+.15,.135,.44,trim);
        for(let i=0;i<count;i++){
          const x=-span/2+(i+.5)*bay, lit=(i*7+floor*13+b.u+nx*3+nz*11)%11;
          const cy=y+rowBase+winH/2;
          put(x,cy,-.245,opening+.10,winH+.09,.10,'reveal');
          put(x,cy,-.185,opening-.12,winH-.16,.045,lit<2?'paneAmber':lit<3?'paneOffice':'paneDark');
          put(x,cy,-.104,.065,winH-.10,.09,glass?'tin':'metal');
          if(!glass)put(x,cy+winH*.15,-.10,opening-.12,.056,.076,'metal');
          if(!glass){
            put(x,y+rowBase-.033,.083,opening+.23,.14,.48,trim);
            put(x,cy+winH/2,.017,opening+.13,.159,.33,trim);
          }
          if(lit>=2&&lit<5){
            put(x+(i%2?1:-1)*opening*.24,cy-.04,-.150,opening*.27,winH*.76,.06,'blueSteel');
          }
        }
      }
    }
    for(const [key,data] of meshes){
      const m=new B.Mesh(b.name+' modeled masonry, reveals and frames',scene);
      const vertices=new B.VertexData();Object.assign(vertices,data);vertices.applyToMesh(m);
      add(g,m,-86,0,657.4,key);
    }
  }
  function infillUpper(b,g,base,detailed=false){
    const [u,v]=b.plan.mid;
    const tower=b.style==='tower';
    const podium=tower?Math.min(16,b.h*.27):b.h;
    const trim=b.skin==='blueGlass'?'tin':b.skin==='zinc'?'oxidized':'limestone';
    const mass=(x,z,from,to,w,d)=>{
      if(detailed&&from<21){
        const height=Math.min(to,from<5?22:24);
        facadeRelief(b,g,x,z,from,height,w,d);
        windowVolume(b,g,x,z,height,to,w,d);
      }else windowVolume(b,g,x,z,from,to,w,d);
    };
    mass(u,v,base,podium,b.w,b.d);
    box(g,'layered primary cornice',u,podium,v,b.w+.57,.39,b.d+.57,trim);
    if(detailed)box(g,'cornice lower bed molding',u,podium-.29,v,b.w+.34,.13,b.d+.34,b.skin);
    if(tower){
      const offset=b.id.endsWith('4')?b.w*.05:0;
      const cut=b.h*(b.id.charCodeAt(b.id.length-1)%3===0?.76:.88);
      mass(u+offset,v,podium,cut,b.w*.84,b.d*.83);
      box(g,'stepped tower shoulder',u+offset,cut,v,b.w*.86,.69,b.d*.85,trim);
      mass(u+offset,v,cut,b.h,b.w*.69,b.d*.66);
      if(detailed){
        for(const side of [-1,1])for(const slot of [-.30,-.13,.13,.30]){
          box(g,'Art Deco vertical facade rib',u+offset+slot*b.w,(cut+podium)/2,v+side*b.d*.419,
            .21,cut-podium,.29,trim);
          box(g,'Oblique side pilaster',u+offset+side*b.w*.424,(cut+podium)/2,v+slot*b.d,
            .25,cut-podium,.22,trim);
        }
      }
      const crown=b.id.charCodeAt(b.id.length-1)%4;
      if(crown===0){
        for(const side of [-1,1]){
          box(g,'split Art Deco fin',u+side*b.w*.16,b.h+2.6,v,b.w*.18,5.2,b.d*.37,trim);
        }
      }else if(crown===1){
        cylinder(g,'pointed copper crown',u,b.h+3.7,v,b.w*.47,7.4,'oxidized',.28);
      }else{
        box(g,'rooftop mechanical penthouse',u,b.h+1.35,v,b.w*.36,2.7,b.d*.26,'roof');
      }
      if(crown!==2){
        cylinder(g,'high-rise antenna',u,b.h+7.6,v,.26,5.7,'metal',.08);
        box(g,'aviation warning lamp',u,b.h+10.51,v,.38,.24,.38,'red');
      }
    }
    const roofW=tower?b.w*.69:b.w,roofD=tower?b.d*.66:b.d;
    box(g,'roof deck',u,b.h+.22,v,roofW+.26,.52,roofD+.28,'roof');
    if(b.style==='townhouse'){
      const ridge=Math.min(1.95,b.w*.14),run=b.w*.20;
      for(const side of [-1,1]){
        const mansard=box(g,'standing seam mansard plane',u+side*(b.w*.5-run*.5),b.h+ridge*.5,v,
          Math.hypot(run,ridge),.20,b.d+.41,'roof');
        mansard.rotation.z=side*Math.atan2(ridge,run);
        box(g,'mansard slate cornice at ridge',u+side*(b.w*.5-run),b.h+ridge,v,.24,.24,b.d+.41,'tin');
      }
      box(g,'attic shoulders',u,b.h+ridge*.5,v,b.w-2*run,ridge,b.d+.21,b.skin);
      box(g,'attic roof',u,b.h+ridge,v,b.w-2*run+.23,.20,b.d+.31,'roof');
      box(g,'chimney stack and cap',u+b.w*.17,b.h+ridge+.61,v-b.d*.28,.88,1.22,.78,'brickRed');
      box(g,'chimney flashing',u+b.w*.17,b.h+ridge+1.25,v-b.d*.28,1.00,.18,.89,'stone');
    }
    if(b.style==='loft'||b.style==='midrise'){
      box(g,'rooftop HVAC housing',u+b.w*.21,b.h+.98,v,2.45,1.28,2.4,'concrete');
      box(g,'rooftop air intake',u+b.w*.21,b.h+1.57,v,2.57,.18,2.5,'silver');
      cylinder(g,'roof water-tank stand',u-b.w*.25,b.h+1.20,v,.78,2.4,'metal');
      cylinder(g,'roof water tank',u-b.w*.25,b.h+2.63,v,2.06,1.69,'timber');
      cylinder(g,'roof water tank cap',u-b.w*.25,b.h+3.62,v,2.30,.37,'metal',1.12);
    }
  }
  const doorWidth=b=>b.kind==='home'||b.style==='townhouse'?1.26:b.style?1.86:2.9;
  function infillFront(b,g,upper,full){
    if(!full){
      const {mid,d,span,depth,pos}=b.plan;
      const [u,v]=mid,door=doorWidth(b), half=(span-door)/2;
      const thickness=.26,level=4.15;
      const put=(x,y,t,w,h,a,key)=>{
        const [u,v]=pos(x,t);
        return box(g,'mid-distance street detail',u,y,v,d[0]?a:w,h,d[0]?w:a,key);
      };
      windowVolume(b,g,u,v,0,level,b.w-.25,b.d-.25,d);
      for(const side of [-1,1]){
        put(side*(span/2-.14),level/2,depth/2,.28,level,.34,b.skin);
        put(side*(half+door)/2,level*.49,depth/2-.09,half,level-.18,.28,b.skin);
        put(side*(half+door)/2,2.0,depth/2+.075,half*.60,1.9,.052,'glass');
        put(side*(half+door)/2,.22,depth/2,half,.44,thickness,'stone');
      }
      put(0,3.53,depth/2,door+.54,.94,.32,b.skin);
      put(0,.06,depth/2+.23,door+.52,.12,.73,'stone');
      const panel=put(0,1.5,depth/2+.13,door,3,.11,'blueSteel');
      g.by.get('blueSteel').pop();panel.setEnabled(!b.open);
      infillUpper(b,upper,level,false);
      return panel;
    }
    const f=b.plan, ground=4.15, door=doorWidth(b), pier=b.skin==='blueGlass'?'blueSteel':b.skin;
    const put=(label,s,y,t,w,h,a,m)=>{
      const [u,v]=f.pos(s,t);
      return box(g,label,u,y,v,f.d[0]?a:w,h,f.d[0]?w:a,m);
    };
    const t=f.depth/2, solid=(f.span-door)/2;
    put('stone head above shopfront',0,3.63,t,f.span,1.04,.32,pier);
    put('rear wall',0,ground/2,-t,f.span,ground,.32,pier);
    const shop=b.style==='midrise'||b.style==='loft'||b.style==='tower';
    for(const side of [-1,1]){
      const center=side*(solid+door)/2;
      // Weathered knee walls below the glazing make up the street-level shell.
      put('party wall',side*f.span/2,ground/2,0,.29,ground,f.depth,pier);
      put('ground-level base course',center,.32,t,solid,.64,.32,'stone');
      const glazing=shop?'glass':pier;
      put('street-level frontage',center,1.88,t,solid,2.48,.32,glazing);
      const bays=Math.max(1,Math.round(solid/(shop?2.6:2.25)));
      for(let n=0;n<bays;n++){
        const x=side*(door/2+(n+.5)*solid/bays);
        const w=Math.min(solid/bays-.28,shop?2.34:1.38);
        put('recessed street window frame',x,1.96,t+.17,w+.18,2.23,.075,'dark');
        const occupancy=(n*7+Math.round(b.v)+Math.round(b.u)+side+10)%11;
        const pane=occupancy<4?(b.style==='tower'?'paneOffice':shop?'paneShop':'paneAmber'):'paneDark';
        put('street window with interior lighting',x,2.0,t+.22,w,1.95,.064,pane);
        if(full){
          const trim=b.style==='loft'?'oxidized':b.style==='tower'?'brass':'limestone';
          put('deep window head',x,3.025,t+.26,w+.18,.19,.23,trim);
          for(const edge of [-1,1]){
            put('window reveal jamb',x+edge*(w*.5+.04),2.0,t+.24,.085,1.94,.20,trim);
          }
        }
        put('window bottom rail',x,1.0,t+.28,w+.27,.14,.19,'stone');
        put('window mullion',x,2.0,t+.26,.052,1.95,.057,'metal');
        put('showroom shadow',x,1.23,t+.256,w*.76,.34,.012,'blueSteel');
      }
      put('stone door surround',side*(door/2+.143),1.54,t+.13,.3,3.08,.42,'limestone');
      for(let n=0;n<Math.floor(f.depth/4.1);n++){
        const at=-t+2.25+n*4.1;
        put('side window lintel',side*(f.span/2+.17),3.15,at,.20,.21,1.76,'stone');
        put('side window glass',side*(f.span/2+.17),2.22,at,.08,1.74,1.42,n%4===1?'amber':'glass');
        put('side window sill',side*(f.span/2+.21),1.30,at,.31,.11,1.72,'stone');
        put('side wall glazing mullion',side*(f.span/2+.23),2.22,at,.07,1.75,.075,'metal');
      }
    }
    put('stone threshold',0,.060,t+.26,door+.49,.12,.76,'stone');
    const doorPanel=put('street entrance',0,1.5,t+.018,door,3,.12,'blueSteel');
    g.by.get('blueSteel').pop();
    doorPanel.setEnabled(!b.open);
    if(shop){
      const pediment=put('cantilevered entrance canopy',0,3.17,t+.82,door+1.24,.17,1.7,b.style==='midrise'?'canvas':'metal');
      pediment.rotation.x=f.d[0]?0:.03;
      put('recessed entrance lighting',0,3.067,t+.68,door+.71,.067,.16,'white');
      if(b.style==='midrise'){
        for(const side of [-1,1]){
          const span=Math.max(1,(f.span-4.2)*.46),across=side*(f.span/2-span/2-.30);
          put('striped shop awning',across,3.30,t+.65,span,.15,1.35,b.skin==='brickRed'?'oxidized':'canvas');
          for(let i=0;i<span-.37;i+=.64){
            put('awning canvas stripe',across-span/2+i+.28,3.385,t+.65,.19,.027,1.37,'cream');
          }
          put('awning valance',across,3.22,t+1.30,span,.22,.08,'canvas');
          put('sidewalk planter',across,.31,t+1.31,.88,.62,.45,'concrete');
          put('planter foliage',across,.67,t+1.31,.85,.23,.46,'hedge');
        }
      }
    }else{
      for(const side of [-1,1]){
        put('front stoop railing',side*(door/2+.31),.75,t+.45,.065,.89,.08,'metal');
        put('front stoop handrail',side*(door/2+.31),1.19,t+.45,.095,.065,.67,'metal');
        put('house sconce',side*(door/2+.48),2.54,t+.31,.18,.31,.14,'amber');
      }
    }
    if(b.style==='townhouse'){
      const stoopHeight=.125;
      for(let n=0;n<3;n++){
        put('granite townhouse stoop tread',0,stoopHeight*.5-n*.025,t+.27+n*.19,door+.72,
          Math.max(.025,stoopHeight-n*.050),.33,'stone');
      }
      const offset=Math.min(f.span*.32,3.1);
      for(const side of [-1,1]){
        put('brownstone garden retaining curb',side*offset,.18,t+.66,Math.min(1.8,f.span*.18),.36,.18,'stone');
        put('dressed street threshold sidewall',side*(door/2+.40),.23,t+.46,.18,.47,.85,'limestone');
      }
    }
    if(b.style==='loft'||b.style==='midrise'){
      for(const side of [-1,1]){
        put('rainwater leader',side*(f.span*.48),2.15,t+.22,.095,4.30,.107,'metal');
        put('rainwater outlet',side*(f.span*.48),.36,t+.34,.113,.12,.24,'metal');
      }
    }
    infillUpper(b,upper,ground,full);
    return doorPanel;
  }
  const skyline=group('Harbor skyline silhouettes');
  for(let i=0;i<30;i++){
    const u=166+i*25.7,v=1115+random()*112,h=14+random()*42,w=11+random()*14;
    box(skyline,'distant Gotham silhouette',u,h/2-3,v,w,h,12+random()*8,i%3?'tower':'dark');
    const rear=h*.52+12*Math.sin(i*3.71)+18;
    box(skyline,'faded industrial skyline behind the piers',u+10,rear/2-3,v+65,w*.83,rear,12,'slate');
    box(skyline,'stepped skyline crown',u,h-2.3,v,w*.56,6.8,10,'slate');
    if(i%4===0)cylinder(skyline,'city antenna',u,h+3,v,.42,12,'tin',.07);
    for(let n=0;n<4;n++)box(skyline,'skyline glowing window',u+(n%2?1:-1)*w*.24,h*.27+(n>>1)*h*.31,v-8.8,.65,1.6,.10,n%3?'amber':'cold');
  }
  finish(skyline);

  function facade(b,outer,upper){
    const f=b.plan,d=f.d, mid=f.mid, body=b.kind==='station'&&materials.stationBlocks?'stationBlocks':b.skin;
    const ground=4.15, door=b.kind==='home'?1.26:2.9;
    const jamb=(f.span-door)/2;
    const put=(g,label,s,y,t,w,h,a,m)=>{
      const [u,v]=f.pos(s,t);
      return box(g,label,u,y,v,d[0]?a:w,h,d[0]?w:a,m);
    };
    for(const side of [-1,1]){
      put(outer,'ground floor masonry',side*(jamb+door)/2,ground/2,f.depth/2,jamb,ground,.35,body);
      put(outer,'foundation course',side*(jamb+door)/2,.34,f.depth/2+.14,jamb,.68,.30,'stone');
      put(outer,'stone entrance surround',side*(door/2+.20),1.58,f.depth/2+.22,.37,3.16,.36,'ivory');
    }
    put(outer,'entrance lintel',0,3.52,f.depth/2,door+.14,1.29,.42,body);
    put(outer,'entrance pediment',0,3.16,f.depth/2+.24,door+.89,.24,.48,'ivory');
    const [rearX,rearZ]=f.pos(0,-f.depth/2);
    box(outer,'rear wall',rearX,ground/2,rearZ,d[0]?.38:f.span,ground,d[0]?f.span:.38,body);
    for(const side of [-1,1]){
      const [u,v]=f.pos(side*f.span/2,0);
      box(outer,'party wall',u,ground/2,v,d[0]?f.depth:.38,ground,d[0]?.38:f.depth,body);
    }
    const doorMesh=put(outer,'street entrance',0,1.42,f.depth/2+.08,door,2.84,.105,'metal');
    // Keep the operable door separate from the merged facade.
    const list=outer.by.get('metal');if(list&&list.at(-1)===doorMesh)list.pop();
    doorMesh.setEnabled(!b.open);
    put(outer,'threshold step',0,.06,f.depth/2+.52,door+.55,.12,1.04,'stone');
    const frontage=[[-1,0],[1,0],[0,-1],[0,1]];
    for(const [fx,fz] of frontage){
      const len=fx?b.d:b.w, center=b.plan.mid;
      const isFront=fx===d[0]&&fz===d[1];
      if(isFront&&b.kind==='station')continue;
      const near=fx?b.w/2:b.d/2;
      const paint=b.kind==='tower'?'tin':'ivory';
      for(let u=-len/2+1.32;u<len/2-1;u+=b.kind==='home'?2.6:3.7){
        if(isFront&&Math.abs(u)<door/2+1.0)continue;
        const x=center[0]+fx*(near+.241)+(fx?0:u);
        const z=center[1]+fz*(near+.241)+(fx?u:0);
        box(outer,'recessed opening surround',x,2.16,z,fx?.16:1.51,1.84,fx?1.51:.16,'dark');
        const lit=Math.abs(Math.floor(u*2)+Math.round(b.u)+fx*3+fz*7)%9;
        const light=lit<3?(b.kind==='home'?'paneAmber':'paneShop'):lit===3?'paneOffice':'paneDark';
        box(outer,'ground glazing',x+fx*.095,2.18,z+fz*.095,fx?.045:1.24,1.53,fx?1.24:.045,light);
        box(outer,'bronze glazing mullion',x+fx*.13,2.18,z+fz*.13,fx?.06:.105,1.55,fx?.105:.06,paint);
        box(outer,'projecting sill',x+fx*.135,1.34,z+fz*.135,fx?.34:1.66,.11,fx?1.66:.34,'stone');
      }
    }
    box(upper,'upper masonry envelope',mid[0],(ground+b.h)/2,mid[1],b.w,b.h-ground,b.d,body);
    for(const y of [ground+.33,b.h-.52]){
      box(upper,'stone string course',mid[0],y,mid[1],b.w+.48,.23,b.d+.49,'ivory');
    }
    const step=b.kind==='tower'?4.2:3.5,windowHeight=b.kind==='tower'?2.5:1.64;
    for(let y=ground+1.69;y<b.h-1.30;y+=step){
      for(const [dx,dz] of frontage){
        if(b.kind==='station'&&dx===d[0]&&dz===d[1])continue;
        const extent=dx?b.w/2:b.d/2, length=dx?b.d:b.w;
        const windowStep=b.kind==='tower'?3.75:b.kind==='home'?2.9:4.15;
        for(let t=-length/2+1.6;t<length/2-.9;t+=windowStep){
          const u=mid[0]+dx*(extent+.092)+(dz?t:0),v=mid[1]+dz*(extent+.092)+(dx?t:0);
          if(b.kind!=='tower'){
            box(upper,'upper masonry reveal',u,y,v,dx?.109:1.60,windowHeight+.29,dx?1.60:.109,'dark');
          }
          const lit=Math.abs(Math.round(t*4+y*13+b.u))%9;
          const tone=lit<2?'windowWarm':lit===2?'dusk':'glass';
          box(upper,'upper glazing',u+dx*.085,y,v+dz*.085,dx?.05:1.36,windowHeight,dx?1.36:.05,tone);
          if(b.kind!=='tower')box(upper,'upper sill',u+dx*.101,y-windowHeight/2-.09,v+dz*.10,dx?.30:1.74,.12,dx?1.74:.3,'stone');
        }
      }
    }
    if(['tower','manor','asylum','police','civic'].includes(b.kind)){
      for(const side of [-1,1]){
        for(const offset of [-.39,-.21,.21,.39]){
          box(upper,'projecting masonry pier',mid[0]+b.w*offset,(b.h+ground)/2,mid[1]+side*(b.d/2+.38),
            b.kind==='tower'?1.16:.85,(b.h-ground)*.98,.81,b.kind==='tower'?'tin':'stone');
          box(upper,'pillaster capital',mid[0]+b.w*offset,b.h-1.15,mid[1]+side*(b.d/2+.56),
            1.50,.34,1.13,'ivory');
        }
        box(upper,'pressed stone facade wing',mid[0]+side*(b.w*.48),b.h*.66,mid[1],.85,b.h*.53,1.91,
          b.kind==='tower'?'tower':'stone');
        if(b.kind==='asylum'){
          cylinder(upper,'Arkham slate turret',mid[0]+side*b.w*.41,b.h+3.8,mid[1]-b.d*.33,
            7.2,7.6,'roof',.21);
        }
        if(b.kind==='police'||b.kind==='civic'){
          for(let j=-2;j<=2;j++){
            box(upper,'crenellated stone parapet',mid[0]+side*b.w*.39,b.h+1.32,mid[1]+j*2.22,
              2.4,.74,1.22,'stone');
          }
        }
      }
      if(b.kind==='tower')for(const side of [-1,1]){
        box(upper,'crown vertical brass inset',mid[0]+side*b.w*.21,b.h+9.0,mid[1]+b.d*.265,.36,13.4,.22,'brass');
      }
    }
    if(b.kind==='home'){
      const residentialTrim='limestone';
      for(const sign of [-1,1]){
        put(outer,'low stone door cheek',sign*(door/2+.37),.248,f.depth/2+.42,.25,.50,.67,residentialTrim);
        put(outer,'door-side bracket lantern',sign*(door/2+.64),2.39,f.depth/2+.41,.14,.33,.18,'windowWarm');
        put(outer,'lantern iron cap',sign*(door/2+.64),2.584,f.depth/2+.41,.24,.084,.26,'metal');
        put(upper,'masonry quoin strip',sign*(f.span/2-.13),(ground+b.h)/2,f.depth/2+.13,.37,b.h-ground,.27,'stone');
        put(outer,'cast rainwater downpipe',sign*(f.span/2-.37),ground*.46,f.depth/2+.30,.096,ground*.90,.104,'metal');
      }
      put(outer,'deep stone canopy over front door',0,3.34,f.depth/2+.54,door+.69,.24,.98,residentialTrim);
    }
    if(b.kind==='home'||b.kind==='manor'){
      const ridge=b.kind==='manor'?3.0:1.6;
      const near=box(upper,'standing seam pitched roof',mid[0],b.h+ridge*.48,mid[1]-b.d*.25,b.w+.45,.21,Math.hypot(b.d/2,ridge)+.3,'roof');
      near.rotation.x=-Math.atan2(ridge,b.d/2);
      const far=box(upper,'opposite mansard roof',mid[0],b.h+ridge*.48,mid[1]+b.d*.25,b.w+.45,.21,Math.hypot(b.d/2,ridge)+.3,'roof');
      far.rotation.x=Math.atan2(ridge,b.d/2);
      box(upper,'stone chimney',mid[0]+b.w*.30,b.h+ridge,mid[1]+b.d*.12,1.12,2.25,1.18,'brickRed');
      if(b.kind==='manor'){
        for(const k of [-1,1]){
          box(upper,'manor corner tower',mid[0]+k*(b.w*.40),b.h+1.5,mid[1]+b.d*.32,7.5,7.5,7.5,'stone');
          cylinder(upper,'manor slate pavilion',mid[0]+k*(b.w*.40),b.h+7.2,mid[1]+b.d*.32,9.3,7.0,'roof',.3);
        }
      }
    }else{
      box(upper,'flat roof',mid[0],b.h,mid[1],b.w+.54,.42,b.d+.54,'roof');
      for(const x of [-1,1])box(upper,'parapet',mid[0]+x*b.w/2,b.h+.50,mid[1],.32,1.0,b.d+.4,body);
      for(const z of [-1,1])box(upper,'coping',mid[0],b.h+.50,mid[1]+z*b.d/2,b.w+.4,1.0,.30,body);
      box(upper,'glass clerestory',mid[0]+b.w*.16,b.h+1.20,mid[1],b.w*.32,2.2,b.d*.36,'glass');
      box(upper,'steel service roof',mid[0]+b.w*.16,b.h+2.36,mid[1],b.w*.34,.33,b.d*.38,'tin');
      if(b.kind==='tower'){
        for(const [h,w,dep] of [[4, .85,.80],[8,.65,.63],[12,.49,.44],[17,.24,.29]]){
          box(upper,'Art Deco crown setback',mid[0],b.h+h,mid[1],b.w*w,5.52,b.d*dep,'stone');
          box(upper,'Wayne crown beacon strip',mid[0],b.h+h+2.13,mid[1]-b.d*dep/2,b.w*w*.78,.26,.21,'amber');
        }
        cylinder(upper,'Wayne tower mast',mid[0],b.h+25,mid[1],1.7,12,'tin',.18);
        cylinder(upper,'aviation obstruction light',mid[0],b.h+31,mid[1],.65,.56,'red');
      }
      if(b.kind==='police'||b.kind==='civic'||b.kind==='asylum'){
        const y=b.h+3.0;
        box(upper,'clock tower base',mid[0],y,mid[1],8.8,6.0,7.7,'stone');
        cylinder(upper,'civic rooftop cap',mid[0],y+5.8,mid[1],10.7,6.2,'roof',.65);
      }
    }
    return doorMesh;
  }

  function interior(b,g){
    const {mid,d,pos,depth,span}=b.plan;
    const home=b.kind==='home'||b.kind==='manor'||b.style==='townhouse';
    const floor=home?'timber':b.kind==='club'?'slate':'tile';
    box(g,'walkable interior flooring',mid[0],.006,mid[1],b.w-.33,.048,b.d-.33,floor);
    function item(name,s,y,t,w,h,l,key) {
      const [u,v]=pos(s,t);
      return box(g,name,u,y,v,d[0]?l:w,h,d[0]?w:l,key);
    }
    for(const side of [-1,1]){
      item('interior wainscot',side*(span/2-.205),.44,0,.12,.88,depth-.38,home?'timber':'stone');
      item('trim cap',side*(span/2-.24),.92,0,.13,.11,depth-.37,'brass');
    }
    item('back panelling',0,.48,-depth/2+.22,span-.35,.96,.12,'timber');
    item('ceiling lighting',0,3.94,depth*.19,Math.min(3.3,span*.37),.075,.37,'white');
    item('ceiling lighting',0,3.94,-depth*.22,Math.min(3.3,span*.37),.075,.37,'white');
    const furniture=[];
    function furnitureItem(name,s,h,t,w,l,k){
      const [u,v]=pos(s,t);
      item(name,s,h/2,t,w,h,l,k);
      furniture.push({u,v,w:(d[0]?l:w)/2,d:(d[0]?w:l)/2});
    }
    if(home){
      const s=span*.24,t=-depth*.04;
      furnitureItem('upholstered couch',-s,.68,t,2.36,.93,'velvet');
      item('sofa cushions',-s,.73,t+.14,2.23,.22,.63,'rug');
      item('sofa back',-s,1.03,t-.34,2.4,.64,.29,'velvet');
      item('woven area rug',-s,.037,t+1.55,Math.min(3.9,span*.40),.025,3.46,'rug');
      furnitureItem('walnut dining table',s,.76,t-.12,Math.min(2.55,span*.23),1.27,'timber');
      for(const k of [-1,1])item('wooden dining chair',s+k*.71,.48,t-1.15,.52,.22,.47,'timber');
      furnitureItem('bookshelves',-s,2.25,-depth*.43,Math.min(3.7,span*.31),.55,'timber');
      for(let j=0;j<8;j++)item('stacked books',-s-1.12+j*.28,.40+(j%3)*.60,-depth*.405,
        .12+(j%2)*.08,.26,.13,j%2?'rug':'ivory');
      furnitureItem('kitchen worktop',s,.95,-depth*.42,Math.min(4.5,span*.34),.68,'ivory');
      item('upper kitchen cabinets',s,2.01,-depth*.47,Math.min(4.5,span*.34),.66,.38,'timber');
      if(b.kind==='home'||b.style==='townhouse'){
        // Separate the kitchen from the street-facing living area with a walk-through opening.
        const passage=1.7, partition=(span-passage)/2;
        for(const side of [-1,1]){
          furnitureItem('plaster interior partition',side*(partition+passage)/2,3.05,-depth*.20,partition,.17,'plaster');
          item('door casing',side*(passage/2+.08),1.25,-depth*.20,.16,2.50,.35,'timber');
        }
        item('interior doorway head',0,2.69,-depth*.20,passage+.24,.28,.29,'timber');
        furnitureItem('bedstead',-s,.65,-depth*.33,1.66,1.76,'velvet');
        item('folded coverlet',-s,.72,-depth*.28,1.58,.14,.74,'rug');
      }
      if(b.kind==='manor'){
        item('marble entry runner',0,.039,depth*.24,5.2,.025,depth*.46,'rug');
        for(const k of [-1,1])furnitureItem('manor entry column',k*8.5,3.9,depth*.12,.61,.65,'ivory');
        const [x,v]=pos(0,-depth*.25);
        sign(g,'ESTATE ARCHIVES',x,2.78,v,5.4,.56,b.face,'#ffdf95','post');
      }
    }else if(b.kind==='theatre'){
      const stageWidth=span*.61;
      furnitureItem('auditorium stage',0,.54,-depth*.38,stageWidth,3.5,'timber');
      item('movie screen',0,2.48,-depth*.43,stageWidth-1,2.82,.19,'white');
      for(let j=0;j<4;j++)for(let k=-3;k<=3;k++){
        if(k===0)continue;
        furnitureItem('cinema seating',k*1.27,.65,-depth*.11+j*1.63,.82,.62,'rug');
        item('cinema seat back',k*1.27,.89,-depth*.11+j*1.63+.30,.81,.48,.16,'rug');
      }
      furnitureItem('ticket counter',span*.27,1.09,depth*.20,4.4,.85,'timber');
    }else if(b.style==='midrise'||b.style==='loft'){
      const shop=b.style==='midrise';
      furnitureItem(shop?'shop checkout':'packing bench',span*.24,1.04,depth*.18,Math.min(span*.36,4.5),1.12,'timber');
      item('worktop',span*.24,1.12,depth*.18,Math.min(span*.36,4.5)+.14,.12,1.25,'stone');
      for(const side of [-1,1]){
        for(let row=0;row<3;row++){
          const t=-depth*.29+row*depth*.17;
          furnitureItem(shop?'display cabinet':'warehouse rack',side*span*.35,1.5,t,1.27,2.34,shop?'ivory':'metal');
          for(let j=0;j<4;j++){
            const k=(j+row+Math.round(b.u))%4;
            item(shop?'display stock':'sealed cartons',side*span*.35,.87+(j%2)*.54,t+(j-1.5)*.54,
              .59,.37,.42,['canvas','oxidized','terracotta','timber'][k]);
          }
        }
      }
      item('shop floor runner',0,.039,depth*.14,1.8,.025,depth*.36,'rug');
    }else if(b.kind==='station'){
      item('station concourse center aisle',0,.044,1,6.2,.043,depth*.82,'ivory');
      item('main ticket board',0,3.07,-depth*.40,12,1.14,.14,'glass');
      for(const side of [-1,1]){
        furnitureItem('stone ticket counter',side*8.5,1.14,-5.8,4.8,1.28,'limestone');
        item('bronze ticket counter grille',side*8.5,1.78,-6.0,4.67,1.37,.10,'brass');
        for(let k=0;k<3;k++)furnitureItem('concourse bench',side*10.5,.66,5-k*3.2,3.25,.87,'timber');
      }
    }else if(b.kind==='club'){
      item('dance platform' ,0,.042,0,span*.48,.057,depth*.39,'glass');
      furnitureItem('back bar',0,1.11,-depth*.42,span*.71,1.15,'timber');
      item('underlit bar front',0,1.21,-depth*.36,span*.71,.07,.18,'cold');
      for(const side of [-1,1])for(let k=0;k<3;k++){
        furnitureItem('lounge booth',side*span*.37,.72,-depth*.19+k*4.6,2.5,1.10,'velvet');
        furnitureItem('lounge table',side*span*.30,.73,-depth*.19+k*4.6-1.36,1.24,.83,'timber');
      }
    }else{
      furnitureItem('reception desk',0,1.09,depth*.17,Math.min(10,span*.45),1.35,'timber');
      item('counter worktop',0,1.14,depth*.17,Math.min(10,span*.45)+.18,.125,1.52,'stone');
      for(const side of [-1,1]){
        for(let k=0;k<3;k++){
          const s=side*span*.30,t=-depth*.19+k*3.9;
          furnitureItem(b.kind==='asylum'?'bench and examination station':'desk and equipment',s,.82,t,2.35,1.01,b.kind==='asylum'?'tin':'timber');
          item('desktop terminal',s,.98,t-.16,.48,.42,.20,'cold');
          item('desk chair',s,.48,t+1.07,.62,.23,.64,'velvet');
        }
        furnitureItem('records cabinet',side*span*.28,1.75,-depth*.42,3.9,.62,'tin');
      }
      item('lobby stone runner',0,.034,depth*.34,span*.22,.024,depth*.28,'ivory');
    }
    return furniture;
  }

  function fireEscape(b,g){
    if(b.h<8.4||(!b.style&&b.kind!=='home')||Math.round(b.u)%3===1)return;
    const face=b.plan,side=face.side;
    const lateral=face.span/2+1.10;
    const [u,v]=face.pos(lateral,-face.depth*.13);
    if(streetEdge(u,v)<.65||garageArea(u,v,.7)||buildings.some(other=>other!==b&&
      overlap(other,{u:u-1.39,v:v-1.39,w:2.78,d:2.78},.32)))return;
    const pos=(s,y,t)=>{
      const [u,v]=face.pos(lateral+s,t-face.depth*.13);
      return [u,y,v];
    };
    const floors=Math.min(3,Math.max(1,Math.floor((b.h-1.6)/3.35)));
    for(let i=0;i<floors;i++){
      const height=4.05+i*3.27;
      for(let step=0;step<10;step++){
        const [u,y,v]=pos(.065,height,-1.32+step*.289);
        box(g,'fire escape galvanized grated landing',u,y,v,side[0]?1.50:.11,.10,side[0]?.11:1.50,'metal');
      }
      for(const y of [height+.49,height+.97]){
        beam(g,'fire escape steel rail',pos(.83,y,-1.36),pos(.83,y,1.36),.055,.055,'metal');
      }
      for(let n=0;n<=10;n++){
        const t=-1.36+n*.272;
        beam(g,'riveted fire escape baluster',pos(.83,height+.05,t),pos(.83,height+.97,t),.039,.040,'metal');
      }
      for(const t of [-1.20,1.19]){
        beam(g,'wall-anchored fire escape bracket',pos(-1.03,height-.87,t),pos(.77,height-.04,t),.088,.090,'metal');
      }
      if(i>0){
        const end=i%2?1:-1,start=height-3.27;
        for(let j=0;j<11;j++){
          const [u,y,v]=pos(.11,start+j*.298,end*(-1.05+j*.211));
          box(g,'open steel fire stair tread',u,y,v,side[0]?.69:.19,.095,side[0]?.19:.69,'metal');
        }
        for(const t of [-.28,.44])beam(g,'diagonal fire escape stringer',pos(t,start,end*-1.1),
          pos(t,height,end*1.14),.067,.15,'metal');
      }else{
        for(const t of [-1.0,-.57])beam(g,'drop ladder rail',pos(.85,1.75,t),pos(.85,height,t),.045,.045,'metal');
        for(let n=0;n<7;n++)beam(g,'drop ladder rung',pos(.85,1.87+n*.32,-1),pos(.85,1.87+n*.32,-.57),.044,.044,'metal');
      }
    }
  }


  // 73 x 43 front depth samples from hy3d-model (26).glb, SHA256 c72e3eede3b253b07db984eac9e90de46c0fa12b749b5c0f75f5943718bd3155.
  // The duplicated source rear and rocky pedestal are excluded.
  // Original uploaded GLB, clipped horizontally above its attached rock pedestal and
  // quadric-decimated for mobile. Encoded indexed vertices, not a facade height map.
  // The original sculpt guides the silhouette, bays and tower proportions.
  // Build each elevation as the same dressed masonry and standing-seam slate.
  const arkhamGateU=1019;
  if(wallKit.bakes?.brick){
    landmarkMasonry('asylumStone','brick',1.43,'#965d50');
    landmarkMasonry('asylumTrim','brickCorner',1.24,'#765047');
  }else texture('asylumStone','ashlar');
  materials.arkhamRoofTwoSided=materials.asylumRoof.clone('Arkham dark slate roof');
  materials.arkhamRoofTwoSided.backFaceCulling=false;
  materials.arkhamGlass=materials.glass.clone('Arkham shaded glass');
  materials.arkhamAmber=materials.windowWarm.clone('Arkham warm window and clock glass');
  materials.arkhamAmber.emissiveColor.set(.29,.162,.055);

  function arkhamArchitecture(b,g,upper,far=false){
    const mid=b.plan.mid[1],front=b.u,tile=masonryRepeats.get('asylumStone')||2.6;
    function masonryMesh(target,name,positions,indices,key){
      const mesh=organicMesh(name,positions,indices,key,target.root);
      const scale=masonryRepeats.get(key);
      if(scale){
        const normals=mesh.getVerticesData(B.VertexBuffer.NormalKind),uv=[];
        for(let i=0;i<positions.length;i+=3){
          const x=positions[i],y=positions[i+1],z=positions[i+2];
          if(Math.abs(normals[i+1])>.72)uv.push(x/scale,z/scale);
          else uv.push((Math.abs(normals[i])>Math.abs(normals[i+2])?z:x)/scale,y/scale);
        }
        mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
      }
      if(!target.by.has(key))target.by.set(key,[]);
      target.by.get(key).push(mesh);
      return mesh;
    }
    function archGlazing(target,u,y,v,width,height,face,key){
      const p=[],ix=[],curve=[[-width/2,0],[width/2,0]];
      for(let j=0;j<=12;j++){
        const a=j*Math.PI/12;
        curve.push([width*.5*Math.cos(a),height*.64+height*.36*Math.sin(a)]);
      }
      for(const [x,h] of curve){
        const [wx,wz]=toWorld(face==='side'?u+x:u,v+(face==='side'?0:x));
        p.push(wx,y+h,wz);
      }
      for(let j=1;j<curve.length-1;j++)ix.push(0,j,j+1);
      const m=masonryMesh(target,'Glazing fitted inside the stone arch',p,ix,key);
      m.material.backFaceCulling=false;
    }
    // Solid front plane with voussoirs and the masonry infill above the actual open arch.
    function arch(target,plane,v,base,width,height,crown,thickness,key,glaze){
      const r=width*.5,h=height*.36,spring=base+height-h,masonryTop=base+crown;
      const outward=plane-.38;
      const frontP=[],frontI=[],uv=[];
      for(let j=0;j<=14;j++){
        const angle=Math.PI*(1-j/14),z=v+(r+thickness)*Math.cos(angle);
        const y=spring+(h+thickness)*Math.sin(angle);
        for(const level of [y-.02,masonryTop]){
          const [wx,wz]=toWorld(plane,z);frontP.push(wx,level,wz);uv.push(z/tile,level/tile);
        }
        if(j){const p=j*2;frontI.push(p-2,p-1,p,p,p-1,p+1);}
      }
      const m=masonryMesh(target,'Coursed wall above opening',frontP,frontI,'asylumStone');
      m.setVerticesData(B.VertexBuffer.UVKind,uv);
      if(m.getVerticesData(B.VertexBuffer.NormalKind)[0]<0)m.flipFaces(true);
      for(let j=0;j<14;j++){
        const a=Math.PI*j/14,c=Math.PI*(j+1)/14,points=[],indices=[];
        for(const u of [outward,plane+.25]) for(const angle of [a,c]) for(const off of [0,thickness]){
          const [x,z]=toWorld(u,v+(r+off)*Math.cos(angle));
          points.push(x,spring+(h+off)*Math.sin(angle),z);
        }
        indices.push(0,1,2,1,3,2,4,6,5,5,6,7,0,2,4,2,6,4,1,5,3,3,5,7,0,4,1,1,4,5,2,3,6,3,7,6);
        const stone=masonryMesh(target,'Carved arch voussoir',points,indices,j===6||j===7?'asylumTrim':key);
        const n=stone.getVerticesData(B.VertexBuffer.NormalKind);
        if(n[0]<0)stone.flipFaces(true);
      }
      for(const side of [-1,1]){
        const z=v+side*(r+thickness*.5);
        box(target,'Deep squared opening jamb',plane-.19,(base+spring)/2,z,.82,spring-base,thickness,key);
        box(target,'Dressed jamb foot',plane-.19,base+.12,z,.97,.24,thickness+.11,'asylumTrim');
      }
      if(glaze){
        archGlazing(target,plane+.246,base,v,width,height,'front',glaze);
        for(let j=-2;j<=2;j++){
          const dz=j*width*.147,top=spring+h*Math.sqrt(1-(dz/r)**2);
          box(target,'Iron bars mounted inside the reveal',plane+.035,(base+top)/2,v+dz,.078,top-base,.085,'metal');
        }
        box(target,'Sloped window sill',plane-.124,base-.055,v,.94,.145,width+.54,'asylumTrim');
      }
    }
    function cap(target,u,v,w,d,base,peak){
      const p=[],indices=[];
      for(const [y,scale] of [[base,1],[base+(peak-base)*.72,.23],[peak,.035]]){
        for(const [a,c] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const [x,z]=toWorld(u+a*w*scale/2,v+c*d*scale/2);p.push(x,y,z);
        }
      }
      for(const i of [0,4])for(let j=0;j<4;j++){
        const a=i+j,b=i+(j+1)%4;indices.push(a,a+4,b,b,a+4,b+4);
      }
      indices.push(8,10,9,8,11,10);
      masonryMesh(target,'Beveled steep slate tower cap',p,indices,'arkhamRoofTwoSided');
      for(const side of [-1,1])for(const offset of [-.47,0,.47])
        beam(target,'Standing seam on the tower roof',[u+side*w*.503,base+.04,v+offset*d],
          [u+side*w*.117,base+(peak-base)*.72+.028,v+offset*d*.23],.044,.048,'blueSteel');
      box(target,'Deep slate eave with a stone cornice',u,base-.16,v,w+.22,.32,d+.22,'asylumTrim');
      cylinder(target,'Bronze roof finial',u,peak+.68,v,.29,1.39,'metal',.045);
    }
    function bay(target,plane,v,bottom,span,level,lit){
      const pane=1.64,r=.33,base=bottom+.86,h=2.98,half=(pane+2*r)/2,flank=span/2-half;
      box(target,'Coursed wall beneath the ashlar sill',plane+.55,bottom+.42,v,1.10,.84,span,'asylumStone');
      for(const side of [-1,1])
        box(target,'Masonry pier beside the recessed bay',plane+.55,(base+bottom+level)/2,
          v+side*(half+flank/2),1.10,bottom+level-base,flank+.004,'asylumStone');
      arch(target,plane,v,base,pane,h,level-.86,r,'asylumTrim',lit?'arkhamAmber':'arkhamGlass');
    }
    // The alignment of the portal, lancets, clock well and crown is shared from ground to spire.
    const tower=front-.05,portal=front-.43,wallHeight=30.6,portalH=6.53,portalW=4.0;
    arch(g,portal,mid,.075,portalW,portalH,8.6,.62,'asylumTrim');
    for(const side of [-1,1]){
      const v=mid+side*4.05;
      box(g,'Entrance masonry flanking wall',front+.11,4.24,v,1.68,8.48,2.85,'asylumStone');
      for(const [y,w,h,d] of [[.46,2.04,.81,1.72],[2.45,1.40,3.25,1.18],[4.54,1.73,.48,1.49],[6.12,1.22,2.84,1.0]]){
        box(g,'Stepped front entrance buttress',front-.61,y,v,w,h,d,'asylumStone');
      }
      box(g,'Wall-lantern bracket',front-1.19,3.83,v,.76,.115,.18,'metal');
      box(g,'Inset amber wall lantern',front-1.48,3.50,v,.37,.61,.41,'arkhamAmber');
      box(g,'Cast lantern top',front-1.48,3.86,v,.55,.17,.55,'metal');
      box(g,'Cast lantern foot',front-1.48,3.14,v,.43,.14,.45,'metal');
      box(upper,'Clock tower front corner dressed pier',tower-.33,19.55,mid+side*5.30,1.48,22.10,1.04,'asylumTrim');
      for(const y of [9.4,14.5,21.5,29.9])
        box(upper,'Stone tower corner band',tower-.47,y,mid+side*5.30,1.75,.44,1.41,'asylumTrim');
    }
    for(const side of [-1,1]){
      const v=mid+side*6.14;
      box(g,'Ground-level return wall at clock tower',front+.42,2.51,v,1.19,5.02,1.18,'asylumStone');
      box(upper,'Clock tower stepped shoulder return wall',front+.44,10.02,v,1.19,10.00,1.18,'asylumStone');
      box(upper,'Clock tower shoulder coping',front+.28,15.08,v,1.48,.27,1.43,'asylumTrim');
    }
    for(const off of [-3.23,0,3.23])bay(upper,tower,mid+off,13.83,3.23,5.52,off!==0);
    for(const [bottom,top] of [[8.66,13.83],[19.35,24.85],[29.72,wallHeight]]){
      box(upper,'Tower solid brick band',tower+.57,(bottom+top)/2,mid,1.14,top-bottom,11.08,'asylumStone');
      if(!far&&wallKit.brickBlock&&bottom<9){
        const rows=Math.max(1,Math.round((top-bottom)/1.45)),height=(top-bottom)/rows;
        const columns=Math.max(1,Math.round(10.7/1.22)),width=10.7/columns;
        for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
          wallPart(upper,'brickBlock','asylumStone',tower-.044,bottom+(row+.5)*height,mid-5.35+(col+.5)*width,width,height,.18,Math.PI/2);
        }
      }
    }
    for(const [y,w,h,d] of [[8.88,.95,.40,11.17],[12.88,.80,.27,10.88],
      [19.77,.63,.33,11.06],[23.91,.69,.37,11.02]]){
      box(upper,'Clock tower dressed projecting belt course',tower+.028,y,mid,w,h,d,'asylumTrim');
    }
    for(const off of [-2.92,0,2.92]){
      const v=mid+off;
      archGlazing(upper,tower-.054,20.58,v,1.45,2.51,'front','arkhamGlass');
      for(const side of [-1,1])box(upper,'Stone jamb of blind tower lancet',tower-.19,21.43,v+side*.80,.37,1.73,.23,'asylumTrim');
      for(let j=0;j<8;j++){
        const a=j*Math.PI/8,b=(j+1)*Math.PI/8;
        const p=t=>[tower-.21,22.28+Math.sin(t)*.79,v+Math.cos(t)*.80];
        beam(upper,'Carved head of tower lancet',p(a),p(b),.23,.23,'asylumTrim');
      }
      box(upper,'Blind lancet dressed sill',tower-.13,20.55,v,.59,.20,1.91,'asylumTrim');
    }
    const clockY=27.3,bayBottom=24.85;
    for(const side of [-1,1]){
      box(upper,'Masonry beside the clock recess',tower+.59,(bayBottom+29.72)/2,mid+side*4.05,1.18,4.87,3.0,'asylumStone');
    }
    function clock(name,u,r,t,key){
      const m=add(upper,B.MeshBuilder.CreateCylinder(name,{height:t,diameter:r*2,tessellation:48},scene),u,clockY,mid,key);
      m.rotation.z=Math.PI/2;
    }
    const clockWell=[],clockWellIndices=[],clockUv=[];
    for(let j=0;j<=48;j++){
      const angle=j*Math.PI/24,dy=Math.cos(angle),dz=Math.sin(angle);
      const boxR=Math.min(2.44/Math.max(.001,Math.abs(dy)),2.56/Math.max(.001,Math.abs(dz)));
      for(const r of [2.15,boxR]){
        const [x,z]=toWorld(tower,mid+dz*r),y=clockY+dy*r;
        clockWell.push(x,y,z);clockUv.push(z/tile,y/tile);
      }
      const k=j*2;
      if(j)clockWellIndices.push(k-2,k-1,k,k,k-1,k+1);
    }
    const well=masonryMesh(upper,'Masonry cut to receive the circular clock',clockWell,clockWellIndices,'asylumStone');
    well.setVerticesData(B.VertexBuffer.UVKind,clockUv);
    if(well.getVerticesData(B.VertexBuffer.NormalKind)[0]<0)well.flipFaces(true);
    clock('Chamfered stone clock surround',tower-.17,2.37,.54,'asylumTrim');
    clock('Deep clock pocket',tower-.463,2.02,.048,'dark');
    clock('Cast bronze dial surround',tower-.493,1.9,.052,'brass');
    clock('Set-in opal clock face',tower-.53,1.70,.038,'arkhamAmber');
    for(let j=0;j<12;j++){
      const a=Math.PI*j/6,p=r=>[tower-.559,clockY+Math.cos(a)*r,mid+Math.sin(a)*r];
      beam(upper,'Applied clock numerals and minute index',p(j%3===0?1.32:1.45),p(1.53),j%3===0?.10:.052,.056,'metal');
    }
    beam(upper,'Clock hour hand',[tower-.577,clockY,mid],[tower-.577,clockY+.54,mid-.53],.125,.08,'metal');
    beam(upper,'Clock minute hand',[tower-.592,clockY,mid],[tower-.592,clockY+1.01,mid+.68],.078,.067,'metal');
    box(upper,'Clock tower continuous sandstone cornice',1042.30,wallHeight,mid,12.22,.65,12.26,'asylumTrim');
    box(upper,'Clock tower main structural masonry',1042.88,19.65,mid,11.3,21.7,10.88,'asylumStone');
    for(const side of [-1,1]){
      const v=mid+side*5.48;
      for(const y of [13.00,19.77,23.91,29.77])
        box(upper,'Dressed cornice wrapping clock tower sides',1042.88,y,v,11.35,.32,.40,'asylumTrim');
      for(const u of [1038.23,1047.68])
        box(upper,'Clock tower side corner pilaster',u,19.95,v,.72,20.70,.58,'asylumTrim');
      for(const [y,key] of [[15.12,'arkhamAmber'],[25,'arkhamGlass']]){
        const u=1043.12,edge=v+side*.10,h=3.04;
        archGlazing(upper,u,y,edge,1.81,h,'side',key);
        for(const k of [-1,1])box(upper,'Side lancet squared stone jamb',
          u+k*.97,y+.97,v+side*.15,.24,1.97,.32,'asylumTrim');
        for(let j=0;j<10;j++){
          const point=a=>[u+.97*Math.cos(a),y+1.96+1.08*Math.sin(a),v+side*.18];
          beam(upper,'Side lancet carved arch trim',point(j*Math.PI/10),point((j+1)*Math.PI/10),.182,.20,'asylumTrim');
        }
        for(const k of [-1,0,1])
          box(upper,'Side tower iron grille',u+k*.48,y+1.03,v+side*.205,.084,2.04,.082,'metal');
        box(upper,'Side tower dressed sill',u,y-.062,v+side*.17,2.35,.19,.59,'asylumTrim');
      }
    }
    if(!far&&wallKit.brickQuoin)for(const side of [-1,1]){
      quoinStack(upper,'brickQuoin','asylumStone',1042.91,mid,11.36,10.96,8.8,21.6,1.07,[1,side]);
    }
    cap(upper,1042.3,mid,12.1,12.15,31.14,40.20);
    cap(upper,1038.22,mid-5.09,2.55,2.34,29.62,33.66);
    cap(upper,1038.22,mid+5.09,2.55,2.34,29.62,33.66);

    for(const side of [-1,1]){
      for(const off of [9.5,15.0,20.5,26.0]){
        const v=mid+side*off;
        for(const [target,bottom] of [[g,.045],[upper,5.05],[upper,10.05]])
          bay(target,front,v,bottom,5.5,4.96,Math.round(off+bottom)%4!==0);
        for(const y of [4.99,9.99,15.04])box(upper,'Sculpted ward course and drip edge',front+.02,y,v,.83,.25,5.54,'asylumTrim');
        const z=v+side*2.72;
        box(g,'Dressed stone front pilaster base',front-.28,2.05,z,1.05,4.10,.88,'asylumTrim');
        box(upper,'Dressed stone front pilaster shaft',front-.13,9.47,z,.79,10.78,.61,'asylumStone');
      }
      const v=mid+side*32.9,u=front+3.22,plane=front-.42;
      for(const [target,bottom] of [[g,.04],[upper,5.10],[upper,10.16],[upper,15.22]])
        bay(target,plane,v,bottom,7.9,5.05,bottom!==10.16);
      box(upper,'Corner turret solid sides and rear wall',u+.62,10.0,v,6.75,20.0,7.23,'asylumStone');
      for(const k of [-1,1]){
        box(g,'Deep turret angled buttress plinth',plane-.11,2.17,v+k*3.80,1.62,4.34,1.12,'asylumTrim');
        box(upper,'Ashlar turret corner pier',plane-.17,11.87,v+k*3.80,1.24,16.17,.80,'asylumTrim');
      }
      cap(upper,u,v,8.91,8.99,20.45,27.13);
    }
    function roof(u,v,w,d,eave,rise){
      const [x1,z1]=toWorld(u-w/2,v-d/2),[x2,z2]=toWorld(u+w/2,v+d/2),z=(z1+z2)/2;
      const p=[x1,eave,z1,x2,eave,z1,x2,eave,z2,x1,eave,z2,x1,eave+rise,z,x2,eave+rise,z];
      organicMesh('Joined slate roof over rebuilt rear wing',p,[0,4,1,1,4,5,4,3,5,5,3,2,0,3,4,1,5,2],
        'arkhamRoofTwoSided',upper.root);
      for(const side of [-1,1])box(upper,'Slate eave and copper gutter',u,eave-.01,v+side*d*.50,w+.12,.20,.29,'asylumTrim');
      for(let x=u-w/2+.7;x<u+w/2;x+=1.12)for(const side of [-1,1])
        beam(upper,'Raised slate roof seam',[x,eave+rise+.025,v],[x,eave+.055,v+side*d/2],.036,.046,'blueSteel');
    }
    // Independent rear wall volumes overlap the cut only within the masonry seam.
    for(const side of [-1,1]){
      const v=mid+side*23.3;
      box(upper,'Full-depth slate-roofed asylum ward',1064.7,6.7,v,44.9,13.4,27.2,'asylumStone');
      box(upper,'Raised matching ward masonry behind front bays',1044.0,10.8,v,13.8,8.55,27.2,'asylumStone');
      roof(1044.4,v,13.7,27.8,15.18,3.36);
      roof(1064.6,v,45.3,27.8,13.53,4.0);
      for(const y of [.52,4.96,9.6,13.15]){
        box(upper,'Ward continuous dressed string course',1064.7,y,v+side*13.62,44.93,.24,.41,'asylumTrim');
        box(upper,'Rear ward dressed string course',1087.2,y,v,.34,.24,27.45,'asylumTrim');
      }
      for(let j=0;j<8;j++){
        const u=1045.3+j*5.42,z=v+side*13.66;
        if(j%2===0)box(upper,'Rear ward buttress carved masonry',u,4.48,z,.83,8.95,1.08,'asylumTrim');
        for(const y of [2.71,7.1,11.25]){
          if(far&&y<4)continue;
          const x=u+1.7;
          archGlazing(upper,x,y-1.22,z+side*.095,1.33,2.35,'side',j%4===0?'arkhamAmber':'arkhamGlass');
          box(upper,'Dressed sill under tall ward window',x,y-1.2,z+side*.15,1.68,.14,.52,'asylumTrim');
          for(const k of [-.44,0,.44])box(upper,'Recessed iron ward glazing bar',x+k,y-.22,z+side*.17,.08,1.97,.10,'metal');
        }
      }
      if(!far&&wallKit.brickQuoin){
        quoinStack(upper,'brickQuoin','asylumStone',1064.77,v,44.98,27.28,.045,13.35,1.24,[1,side]);
      }
      for(const k of [-1,0,1])for(const y of [2.3,7,11]){
        const z=v+k*6.2;
        archGlazing(upper,1087.25,y-1.04,z,1.55,2.40,'rear',k===0?'arkhamAmber':'arkhamGlass');
        box(upper,'Rear stone lintel and sill',1087.33,y-1.04,z,.42,.20,1.93,'asylumTrim');
        for(const j of [-.42,0,.42])box(upper,'Rear window iron grille',1087.40,y-.06,z+j,.095,1.9,.075,'metal');
      }
    }
    // The upper tower and its rear stonework continue into a lower central hall and secure sally port.
    box(upper,'Central service hall above secure sally port',1069.3,9.4,mid,37.9,11.1,20.3,'asylumStone');
    roof(1071.9,mid,32.3,20.5,15.25,4.2);
    for(const side of [-1,1]){
      box(g,'Deep sally port masonry jamb',1087.03,2.05,mid+side*6.2,2.0,4.1,8.45,'asylumStone');
      box(g,'Rear reinforced gate trim',1088.18,1.94,mid+side*1.92,.42,3.88,.34,'asylumTrim');
    }
    box(g,'Rear threshold under the steel gate',1088.0,.048,mid,2.29,.096,4.55,'stone');
    box(g,'Rear reinforced gate lintel',1088.18,3.81,mid,.49,.34,4.40,'asylumTrim');
    if(far)return null;
    const door=group('Operable Arkham entrance grille',g.root);
    const doorX=b.u+.22;
    for(const y of [.22,1.93,3.57])box(door,'Entrance gate horizontal iron frame',doorX,y,mid,.22,.14,3.82,'metal');
    for(let i=-7;i<=7;i++){
      const top=3.58+(1-(i/8)**2)*1.10;
      box(door,'Entrance gate vertical barred leaf',doorX,top*.50,mid+i*.247,.12,top,.082,'metal');
    }
    finish(door);
    const rearDoor=box(g,'Operable rear sally port steel gate',1088.18,1.8,mid,.27,3.60,3.64,'metal',false);
    rearDoor.setEnabled(!b.rearOpen);
    return {door:door.root,rearDoor};
  }
  function* arkhamCourtyard(g){
    const a=1088,b=1142,c=495,d=573,m=534;
    box(g,'Arkham paved secure exercise courtyard',(a+b)/2,.025,m,b-a,.09,d-c,'concrete');
    function fence(x1,z1,x2,z2){
      const l=Math.hypot(x2-x1,z2-z1),n=Math.ceil(l/2.65),dx=(x2-x1)/n,dz=(z2-z1)/n,ax=Math.abs(x2-x1)>Math.abs(z2-z1);
      districtObstacles.push({u:Math.min(x1,x2)-.20,v:Math.min(z1,z2)-.20,w:Math.abs(x2-x1)+.40,d:Math.abs(z2-z1)+.40,bottom:0,top:5.3});
      box(g,'Arkham security fence concrete footing',(x1+x2)/2,.28,(z1+z2)/2,ax?l:.48,.56,ax?.48:l,'stone');
      for(const y of [.7,2.35,4.4,5.05])beam(g,'Arkham fence horizontal rails',[x1,y,z1],[x2,y,z2],.10,.12,'metal');
      for(let i=0;i<=n;i++){
        const u=x1+dx*i,v=z1+dz*i;
        box(g,'Arkham fence heavy post',u,2.7,v,.23,5.4,.23,'metal');
        beam(g,'Arkham fence crown',[u,4.6,v],[u+(ax?0:-.65),5.4,v+(ax?(z1===c?.65:-.65):0)],.09,.09,'tin');
      }
      for(let i=0;i<n;i++)for(let k=1;k<6;k++){const t=i+k/6;box(g,'Arkham vertical steel bars',x1+dx*t,2.78,z1+dz*t,.075,4.45,.075,'metal');}
    }
    fence(a,c,b,c);fence(a,d,b,d);fence(b,c,b,d);fence(a,c,a,497);fence(a,571,a,d);
    // The ward rear wall closes the west edge of the fenced yard.
    for(const v of [m-16,m+16]){
      yield;
      box(g,'Exercise yard gravel rectangle',(a+b)/2,.082,v,30,.025,16.8,'grit');
      for(const q of [-1,1]){
        box(g,'Recessed courtyard drain edge',(a+b)/2,.099,v+q*8.2,30,.014,.12,'metal');
        box(g,'Court observation walkway',(a+b)/2,.080,v+q*10.0,37,.022,2.55,'walk');
      }
    }
    box(g,'Rear yard central supervised pedestrian path',(a+b)/2,.088,m,54,.030,4.8,'cobbles');
    for(const v of [c+2,d-2]){
      yield;
      box(g,'Arkham yard observation post',b-2,2.6,v,3.6,5.2,3.6,'asylumStone');
      box(g,'Arkham observation post roof',b-2,5.35,v,4.2,.45,4.2,'asylumRoof');
      box(g,'Arkham observation glazing',b-3.85,3.9,v,.12,1.1,2.4,'paneDark');
    }
    for(const v of [m-16,m+16]){
      yield;
      box(g,'Arkham exercise yard stone bench',(a+b)/2,.51,v,4.3,.16,.64,'stone');
      for(const k of [-1,1])box(g,'Arkham bench support',(a+b)/2+k*1.6,.26,v,.32,.52,.52,'stone');
    }
    for(const [u,v] of [[a+3,c+3],[a+3,d-3],[b-5,c+7],[b-5,d-7]]){
      yield;
      cylinder(g,'Arkham courtyard floodlight pole',u,3.5,v,.23,7,'metal');
      box(g,'Arkham floodlight casing',u,7,v,.70,.37,.55,'metal');
      box(g,'Arkham floodlight lens',u-.38,7,v,.08,.25,.40,'white');
    }
    for(const v of [c+7,d-7]){
      yield;
      box(g,'Cantilevered yard inspection shelter',b-9,3.7,v,7.2,.21,3.9,'asylumRoof');
      for(const x of [b-12,b-6])box(g,'Yard shelter iron upright',x,1.84,v,.19,3.69,.19,'metal');
    }
  }

  // The main entry is distinct from the high-security rear courtyard.
  // The summit enclosure is continuous except for the road opening between the gate piers.
  function* arkhamPerimeter(g){
    const north=490.8,south=577.2,east=1151,west=arkhamGateU,gate=arkhamRoadV;
    const spans=[[west,north,east,north],[west,south,east,south],[east,north,east,south],
      [west,north,west,gate-5.85],[west,gate+5.85,west,south]];
    for(const [u1,v1,u2,v2] of spans){
      yield;
      const horizontal=v1===v2,l=Math.hypot(u2-u1,v2-v1),posts=Math.ceil(l/4.8);
      const at=t=>[u1+(u2-u1)*t,v1+(v2-v1)*t];
      const [cx,cz]=at(.5);
      districtObstacles.push({u:cx-(horizontal?l+.42:.81)/2,v:cz-(horizontal?.81:l+.42)/2,
        w:horizontal?l+.42:.81,d:horizontal?.81:l+.42,bottom:0,top:6.05});
      // The masonry plinth has visible dressed courses and a projecting coping.
      box(g,'Site perimeter solid dressed stone wall',cx,.81,cz,horizontal?l+.31:1.24,1.62,horizontal?1.24:l+.31,'asylumStone');
      for(const y of [.26,1.64])box(g,'Site perimeter ashlar footing and coping',cx,y,cz,horizontal?l+.46:1.48,.25,horizontal?1.48:l+.46,'asylumTrim');
      for(let j=0;j<=posts;j++){
        const [u,v]=at(j/posts);
        box(g,'Reinforced outer fence pilaster',u,1.10,v,1.71,2.2,1.71,'asylumStone');
        box(g,'Pilaster weathered coping cap',u,2.18,v,1.90,.24,1.90,'asylumTrim');
        box(g,'Heavy security fence post',u,3.83,v,.23,3.29,.23,'metal');
        const dir=horizontal?(v1===north?-1:1):(u1===west?-1:1);
        const out=[u+(horizontal?0:.59*dir),v+(horizontal?.59*dir:0)];
        beam(g,'Angled perimeter anti-climb arm',[u,5.22,v],[out[0],6.06,out[1]],.13,.13,'metal');
        if(j===posts)continue;
        const [nu,nv]=at((j+1)/posts);
        for(const y of [2.22,3.18,5.26])beam(g,'Outer fence welded horizontal crossrail',[u,y,v],[nu,y,nv],.13,.11,'blueSteel');
        beam(g,'Continuous anti-climb crown line',[out[0],6.06,out[1]],
          [out[0]+nu-u,6.06,out[1]+nv-v],.069,.080,'tin');
        for(let k=1;k<=11;k++){
          const [x,z]=at((j+k/12)/posts);
          box(g,'Heavy welded vertical perimeter picket',x,3.72,z,.095,3.54,.095,'metal');
        }
        if(j%4===1){
          const [x,z]=at((j+.5)/posts),insideU=x-(horizontal?0:dir*.63),insideV=z-(horizontal?dir*.63:0);
          box(g,'Summit perimeter lamp shield',insideU,3.84,insideV,.60,.28,.33,'metal');
          box(g,'Summit perimeter lamp lens',insideU,3.67,insideV,.48,.091,.25,'arkhamAmber');
        }
      }
    }
  }

  function* arkhamArrival(g){
    const u=arkhamGateU,v=arkhamRoadV;
    // Level paved forecourt and a deliberately wide, open vehicle passage.
    box(g,'Arkham granite arrival forecourt',1029.6,.008,v,17.9,.055,22.3,'cobbles');
    for(const side of [-1,1])box(g,'Arkham facade footway stone flags',1039,.032,v+side*23.2,5.5,.10,31.9,'walk');
    for(const side of [-1,1]){
      yield;
      const z=v+side*5.85;
      districtBarrier(g,'Arkham gate masonry pier',u,z,1.8,1.8,0,5.0,'asylumStone');
      box(g,'Arkham gateway stone base',u,.36,z,2.3,.72,2.3,'asylumTrim');
      box(g,'Arkham gateway carved capital',u,4.88,z,2.25,.48,2.25,'asylumTrim');
      cylinder(g,'Arkham gothic gate pier spire',u,5.83,z,1.9,1.6,'asylumRoof',.14);
      box(g,'Arkham lantern bracket',u-.89,3.15,z,.62,.14,.26,'metal');
      box(g,'Arkham gate lantern warm glass',u-1.23,3.05,z,.38,.54,.38,'windowWarm');
      box(g,'Arkham gate lantern cap',u-1.23,3.39,z,.52,.17,.52,'metal');
      // The iron gate leaves are visibly folded open along the approaches, keeping the road clear.
      const end=u+4.1;
      for(const y of [.45,2.9,3.25])beam(g,'Open wrought iron gate leaf rail',[u+.9,y,z],[end,y,z],.12,.13,'metal');
      for(let i=0;i<=8;i++){
        const x=u+.9+i*.4;
        box(g,'Open wrought iron gate leaf spindle',x,1.89,z,.10,2.95,.11,'metal');
        cylinder(g,'Open gate spear finial',x,3.48,z,.22,.3,'metal',.025);
      }
      districtObstacles.push({u:u+.8,v:z-.17,w:3.6,d:.34,bottom:0,top:3.65});
    }
    // Tall arch with room for the Batmobile and a clean, straight approach.
    for(let i=0;i<16;i++){
      yield;
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
      beam(g,'Arkham main gate curved arch',[u,4.65+2.2*Math.sin(a),v+5.85*Math.cos(a)],[u,4.65+2.2*Math.sin(b),v+5.85*Math.cos(b)],.54,.65,'asylumTrim');
    }
    box(g,'Arkham main gate sign support',u,6.30,v,.38,.93,5.7,'asylumStone');
    sign(g,'ARKHAM ASYLUM',u-.27,6.30,v,5.4,.65,'west','#f0d9a6');
    // Low landscaping outside the clear driving lane, no sand and no road obstacles.
    for(const side of [-1,1]){
      yield;
      const z=v+side*12;
      if(land(1028,z,2)){
        box(g,'Arkham stone planter',1028,.28,z,4.6,.56,2.8,'stone');
        box(g,'Arkham planter soil',1028,.57,z,4.2,.06,2.4,'mulch');
        for(let i=0;i<3;i++)shrub(g,1026.6+i*1.4,z,.64,.60);
      }
    }
  }
  function* detailedSteps(b,full){
    if(b.kind==='asylum'){const shell=group('New Arkham street level'),upper=group('New Arkham upper and roof',shell.root);shell.root.setEnabled(false);let done=false;try{const {door,rearDoor}=arkhamArchitecture(b,shell,upper);yield;yield* finishSteps(shell);yield* finishSteps(upper);shell.root.position.y=arkhamY;shell.root.setEnabled(true);done=true;return {shell,upper,door,rearDoor,marquee:[],full};}finally{if(!done)release(shell);}}
    const shell=group(b.name+' street level');
    const upper=group(b.name+' upper facade',shell.root);shell.root.setEnabled(false);let done=false;try{
    const modular=usesSculptFacade(b),testHouse=cutoutHouse(b);
    const cutoutLeaves=[];
    let door=null;
    if(testHouse&&full){
      b.cutoutOpen??=new Set();
      const plan=modularFacadePlan(b);
      cutoutStoneBand(b,shell,plan,0,cutoutLeaves);yield;
      cutoutStoneBand(b,upper,plan,1,cutoutLeaves);yield;
      cutoutInterior(b,shell);yield;
      const brickHeight=b.h-2*cutoutFloorHeight;
      if(brickHeight>.1)cutoutBrickFront(b,upper,plan,brickHeight);
      box(upper,'Roof over the two stone storeys',plan.u,b.h+.12,plan.v,b.w+.2,.24,b.d+.2,'roof');
      for(const sign of [-1,1]){
        const roof=box(upper,'Burnside pitched slate roof',plan.u,b.h+.96,plan.v+sign*b.d/4,b.w+.28,.16,Math.hypot(b.d/2,1.65)+.19,'roof');
        roof.rotation.x=sign*Math.atan2(1.65,b.d/2);
      }
    }else if(modular)modularBuilding(b,shell,upper,full,cutoutLeaves);
    else door=b.style?infillFront(b,shell,upper,full):facade(b,shell,upper);
    if(b.kind==='station')terminalFacade(b,shell,upper);yield;
    if(b.level){
      shell.root.position.y=b.level;
      const [x,z]=b.plan.mid;
      box(shell,'raised brownstone basement foundation',x,-2.86,z,b.w+.16,5.7,b.d+.16,'brownstone');
    }
    const residential=b.kind==='home'||b.style==='townhouse';
    const label=(b.style==='townhouse'?b.address:b.name).toUpperCase();
    const [u,v]=b.plan.pos(0,b.plan.depth/2+.62);
    sign(shell,label,u,residential?3.58:3.71,v,residential?Math.min(6,b.w*.75):Math.min(17,b.plan.span*.78),
      residential?.43:.83,b.face,b.kind==='club'||b.style==='tower'?'#8ddcf9':b.kind==='theatre'?'#ffc2cf':'#ffde97');
    const marquee=[];
    if(b.kind==='theatre'||b.kind==='club'){
      const d=b.plan.d, depth=2.4;
      const mid=b.plan.pos(0,b.plan.depth/2+depth/2);
      box(shell,'illuminated marquee canopy',mid[0],3.10,mid[1],d[0]?depth:12,.20,d[0]?12:depth,'tin');
      for(let k=-8;k<=8;k++){
        const p=b.plan.pos(k*.65,b.plan.depth/2+depth);
        const bulb=box(shell,'marquee chase bulb',p[0],3.19,p[1],.18,.22,.18,k%3===0?'pink':'amber',false);
        marquee.push(bulb);
      }
    }
    districtSilhouette(b,upper);yield;
    if(!modular)facadeCharacter(b,shell,full);yield;
    if(full)fireEscape(b,upper);yield;
    yield* finishSteps(shell);yield* finishSteps(upper);shell.root.setEnabled(true);done=true;
    return {shell,upper,door,marquee,full,cutoutLeaves};
    }finally{if(!done)release(shell);}
  }

  function finishNow(iter){let r;do{r=iter.next();}while(!r.done);return r.value;}
  function detailed(b,full){return finishNow(detailedSteps(b,full));}

  function* interiorSteps(b){
    const detail=b.detail;if(!detail)return null;
    const groupForRoom=group(b.name+' ground floor interior',detail.shell.root);groupForRoom.root.setEnabled(false);let done=false;try{
      const fixtures=interior(b,groupForRoom);yield;yield* finishSteps(groupForRoom);
      done=true;return {group:groupForRoom,fixtures};
    }finally{if(!done)release(groupForRoom);}
  }
  function loadInterior(b){if(b.room)return;cancelSite('interior',b);b.room=finishNow(interiorSteps(b));if(b.room)b.room.group.root.setEnabled(true);}

  function unloadInterior(b){
    cancelSite('interior',b);if(!b.room)return;
    release(b.room.group);
    b.room=null;
  }

  const streetTiles=new Map();
  // Cooperative jobs: generate small pieces in separate render frames; keep unfinished tiles hidden.
  let streetJob=null,plantJob=null,districtJob=null,jobTurn=0,heavyAt=-Infinity,heavyFrame=-1,worldFrame=0;
  const siteJobs=new Map(),proxyCache=new Map();let proxyCacheVertices=0,maxBuildSlice=0,jobCompletions=0;
  function cacheProxy(b){if(!b.proxy)return;let group=b.proxy;b.proxy=null;group.root.setEnabled(false);let vertices=0;for(const m of group.root.getChildMeshes())vertices+=m.getTotalVertices();const old=proxyCache.get(b);if(old){release(old.group);proxyCacheVertices-=old.vertices;}proxyCache.set(b,{group,vertices});proxyCacheVertices+=vertices;while(proxyCache.size>10||proxyCacheVertices>95000){const [key,entry]=proxyCache.entries().next().value;proxyCache.delete(key);proxyCacheVertices-=entry.vertices;release(entry.group);}}
  function reuseProxy(b){const entry=proxyCache.get(b);if(!entry)return false;proxyCache.delete(b);proxyCacheVertices-=entry.vertices;b.proxy=entry.group;b.proxy.root.setEnabled(true);return true;}
  function clearProxyCache(){for(const entry of proxyCache.values())release(entry.group);proxyCache.clear();proxyCacheVertices=0;}
  function cancelSite(type,b){const job=siteJobs.get(type);if(job&&(!b||job.b===b)){siteJobs.delete(type);job.iter.return();}}
  function cancelAllSites(){for(const type of [...siteJobs.keys()])cancelSite(type);}
  function requestSite(type,b,full=false,downgrade=false){const old=siteJobs.get(type);if(old){if(old.b===b&&old.full===full&&old.downgrade===downgrade){old.wanted=true;return true;}return false;}const previous=b.detail,iter=type==='detail'?detailedSteps(b,full):type==='proxy'?farBuildingSteps(b):interiorSteps(b);siteJobs.set(type,{type,b,full,downgrade,previous,iter,wanted:true});return true;}
  function commitSite(job,value){const {b,type,previous,downgrade}=job;if(!value)return;if(type==='detail'){if(b.detail!==previous||b.room){release(value.shell);return;}b.detail=value;b.detailChangedAt=elapsed;if(previous)release(previous.shell);if(b.proxy)cacheProxy(b);}else if(type==='proxy'){if(b.proxy||(!downgrade&&b.detail)||downgrade&&b.detail!==previous){release(value);return;}b.proxy=value;if(downgrade&&b.detail===previous)unloadShell(b);}else if(b.room||b.detail!==previous){release(value.group);}else{b.room=value;b.room.group.root.setEnabled(b.open);}}
  window.gameBuildQueueStats=()=>({pending:siteJobs.size+(districtJob?1:0)+(streetJob?1:0)+(plantJob?1:0),completed:jobCompletions,maxSliceMs:Math.round(maxBuildSlice*10)/10,cachedProxies:proxyCache.size,cachedVertices:proxyCacheVertices});
  function measure(name,fn){return window.gameFrameMeasure?window.gameFrameMeasure(name,fn):fn();}
  function claimHeavy(urgent=false){const now=performance.now();if(heavyFrame===worldFrame||now-heavyAt<(urgent?40:90))return false;heavyFrame=worldFrame;heavyAt=now;return true;}
  function cancelStreet(){streetJob?.iter.return();streetJob=null;}
  function cancelPlants(){plantJob?.iter.return();plantJob=null;}
  function advanceBuildJobs(){
    const start=performance.now();if(heavyFrame===worldFrame)return;
    let count=0;
    while(count++<100&&performance.now()-start<(window.gameFPS>48?3.8:2.5)){
      const active=[...siteJobs.values(),...(districtJob?[districtJob]:[]),...(streetJob?[{...streetJob,type:'street'}]:[]),...(plantJob?[{...plantJob,type:'plant'}]:[])];
      if(!active.length)break;const job=active[jobTurn++%active.length],before=performance.now();
      let result;try{result=measure(job.type+' construction slice',()=>job.iter.next());}
      catch(error){console.warn('Streaming job failed',error);if(job.type==='street')cancelStreet();else if(job.type==='plant')cancelPlants();else if(job.type==='district')districtJob=null;else cancelSite(job.type);continue;}
      maxBuildSlice=Math.max(maxBuildSlice,performance.now()-before);if(!result.done)continue;jobCompletions++;
      if(job.type==='street'){streetTiles.set(job.key,result.value);streetJob=null;}
      else if(job.type==='plant'){result.value.last=elapsed;vegetationCells.set(job.key,result.value);plantJob=null;}
      else if(job.type==='district'){districtJob=null;}
      else{siteJobs.delete(job.type);commitSite(job,result.value);}
    }
  }

  function foliage(g,name,u,y,v,w,h,d,key){
    const mesh=add(g,B.MeshBuilder.CreateIcoSphere(name,{radius:1,subdivisions:2,flat:false},scene),u,y,v,key);
    mesh.scaling.set(w*.5,h*.5,d*.5);
    const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind), colors=[];
    for(let i=0;i<positions.length;i+=3){
      const leaf=Math.sin(positions[i]*13+positions[i+1]*11+positions[i+2]*9+u*.9)*.14;
      const shade=.77+Math.max(-.38,positions[i+1])*.17+leaf;
      colors.push(shade,shade+.032,shade*.95,1);
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind,colors);
    return mesh;
  }
  // One sculpt trial near the city arrival; keep original tree until replacement is ready.
  const sculptTreeCandidates=[];
  let sculptTreeQueued=false;
  async function installTrialTree(){
    const candidate=sculptTreeCandidates.sort((a,b)=>a.distance-b.distance)[0];
    if(!candidate)return;
    try{
      const response=await fetch('assets/tree-sculpt-trial.glb');
      if(!response.ok)throw Error('Tree asset unavailable');
      const buffer=await response.arrayBuffer(), view=new DataView(buffer);
      const jsonLength=view.getUint32(12,true);
      const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)));
      const start=28+jsonLength;
      const posView=meta.bufferViews[meta.accessors[1].bufferView],idxView=meta.bufferViews[meta.accessors[0].bufferView];
      const positions=new Float32Array(buffer,start+posView.byteOffset,meta.accessors[1].count*3);
      const indices=new Uint32Array(buffer,start+idxView.byteOffset,meta.accessors[0].count);
      const p=[],idx=[],colors=[],map=new Map();
      const [cu,cv]=toCity(candidate.position[0],candidate.position[2]);
      let planting=null;
      const clearance=2.15*candidate.scale;
      for(let radius=0;radius<=18&&!planting;radius+=.5){
        for(let n=0;n<32;n++){
          const angle=n*Math.PI/16,u=cu+radius*Math.cos(angle),v=cv+radius*Math.sin(angle);
          if(!vegetationGround(u,v)||streetEdge(u,v)<3.15+clearance)continue;
          if(Array.from({length:12},(_,k)=>k*Math.PI/6).every(t=>vegetationGround(u+clearance*Math.cos(t),v+clearance*Math.sin(t)))){planting=[u,v];break;}
        }
      }
      if(!planting)throw Error('No clear grass near trial tree');
      // Upper-left healthy tree: a disconnected component, separated by the measured Y gap and X gap.
      const valid=i=>positions[i*3]<.12&&positions[i*3+1]>.04;
      const vertex=i=>{
        if(map.has(i))return map.get(i);
        const k=p.length/3;map.set(i,k);
        const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
        const h0=(y-.0853973)/.8741375;
        const taper=h0<.13?.23+.77*Math.min(1,h0/.13):1;
        p.push((x+.3099)*4.9*candidate.scale*taper,(y-.0853973)*4.9*candidate.scale-.045,(z+.0224)*4.9*candidate.scale*taper);
        // Preserve every source vertex; use a soft, shape-aware bark/canopy boundary.
        const h=(y-.0853973)/.8741375, radial=Math.hypot(x+.3099,z+.0224);
        const smooth=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t);};
        const leaf=smooth(.37,.58,h+Math.min(.13,radial*.38));
        const variation=.5+.24*Math.sin(x*24+z*17)+.16*Math.sin(y*31-z*19)+.10*Math.sin(x*83+y*71);
        const ridge=.5+.5*Math.sin(Math.atan2(z+.0224,x+.3099)*19+y*8);
        const highlight=smooth(.48,.95,h)*(.55+.45*variation);
        const bark=[.20+.11*ridge,.145+.075*ridge,.105+.05*ridge];
        const green=[.12+.11*variation+.14*highlight,.22+.15*variation+.16*highlight,.13+.085*variation+.045*highlight];
        colors.push(...bark.map((v,i)=>v+(green[i]-v)*leaf),1);
        return k;
      };
      for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if(valid(a)&&valid(b)&&valid(c))idx.push(vertex(a),vertex(b),vertex(c));}
      if(p.length/3!==7681||!idx.length)throw Error('Unexpected tree component');
      const mesh=new B.Mesh('Imported healthy tree trial',scene),data=new B.VertexData(),normals=[];
      // Source GLB uses right-handed triangle winding; Babylon's default scene is left-handed.
      for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}
      B.VertexData.ComputeNormals(p,idx,normals);data.positions=p;data.indices=idx;data.normals=normals;data.colors=colors;data.applyToMesh(mesh);
      const material=new B.StandardMaterial('Trial tree green and bark',scene);material.diffuseColor=new B.Color3(1,1,1);material.specularColor=new B.Color3(.015,.015,.015);material.emissiveColor=new B.Color3(.045,.055,.035);material.backFaceCulling=true;
      mesh.material=material;mesh.parent=candidate.parent;const [px,pz]=toWorld(...planting);mesh.position.set(px,.015,pz);mesh.isPickable=false;
      const roots=group('Trial sculpt exposed roots',candidate.parent);
      for(let k=0;k<5;k++){
        const angle=k*2.399,reach=(.46+.12*(k%3))*candidate.scale;
        beam(roots,'Tapered exposed root',[planting[0],.15*candidate.scale,planting[1]],[planting[0]+Math.cos(angle)*reach,.025,planting[1]+Math.sin(angle)*reach],.085*candidate.scale,.10*candidate.scale,'bark');
      }
      candidate.old.dispose(false);
    }catch(error){console.warn('Tree trial kept original:',error);}
  }
  function streetTree(g,u,v,scale,base=.04){
    registerSpatial(anchorCells,g,{u,v,w:0,d:0,y:base+3.2*scale,kind:'tree'});
    const distance=Math.hypot(u-518.9,v-284.4);
    if(distance<100){
      const original=g, isolated=group('Trial candidate tree',g.root);
      g=isolated;
      const [x,z]=toWorld(u,v);
      sculptTreeCandidates.push({distance,scale,parent:original.root,position:[x,base,z],old:isolated.root});
      if(!sculptTreeQueued){sculptTreeQueued=true;Promise.resolve().then(installTrialTree);}
    }
    const lean=Math.sin(u*8.4+v)*.22;
    const crown=3.52*scale;
    contactShade(g,'shadow under hardwood',u-.24*scale,v+.20*scale,base,3.7*scale,3.15*scale,.35);
    const trunk=cylinder(g,'tapered mature tree trunk',u,base+scale*1.29,v,.34*scale,2.58*scale,'bark',.125*scale);
    trunk.rotation.z=lean*.3;
    for(let i=0;i<6;i++){
      const a=i*2.4+u*.24,reach=(.6+(i%3)*.23)*scale;
      const dx=Math.cos(a)*reach,dz=Math.sin(a)*reach;
      beam(g,'visible forked hardwood branch',[u,base+scale*(1.42+i*.12),v],[u+dx,base+crown+scale*(i%3-1)*.52,v+dz],
        .12*scale,.13*scale,'bark');
      foliage(g,'shaped outer leaf cluster',u+dx,base+crown+scale*(i%3-1)*.46,v+dz,
        (1.50+(i%3)*.24)*scale,(1.57+(i%2)*.42)*scale,(1.41+(i%4)*.15)*scale,
        ['leafDark','leafCool','leafSun','leaf','leafCool','leafSun'][i]).rotation.y=a;
    }
    foliage(g,'crown center',u+lean,base+crown+.36*scale,v,1.91*scale,1.97*scale,1.94*scale,'leaf');
    for(let i=0;i<3;i++){
      const a=i*2.1+v,dx=Math.cos(a)*.43*scale,dz=Math.sin(a)*.43*scale;
      beam(g,'exposed tree root',[u,base+.13*scale,v],[u+dx,base+.035,v+dz],
        .10*scale,.10*scale,'bark');
    }
  }
  function shrub(g,u,v,scale,base=.02,autumn=false){
    if(base<.17&&ridgeAt(u,v)?.dist<ridgeDeckHalf+.8&&!underpassAt(u,v))return;
    for(const [x,y,z,k] of [[-.26,.33,0,0],[.25,.36,.11,1],[0,.52,-.16,2]]){
      foliage(g,'pruned shrub mass',u+x*scale,base+y*scale,v+z*scale,scale,.82*scale,.89*scale,
        autumn&&k===2?'copperLeaf':['leafDark','leafCool','leafSun'][k]);
    }
  }
  function planter(g,u,v,tree,scale=.9){
    if(ridgeAt(u,v)?.dist<ridgeDeckHalf+1.0&&!underpassAt(u,v))return;
    const y=pavementHeight(u,v),w=tree?1.67:1.24;
    box(g,'inset planting bed',u,y+.034,v,w,.07,w,'mulch');
    for(const k of [-1,1]){
      box(g,'protective planter edge',u+k*w/2,y+.103,v,.085,.13,w+.09,'stone');
      box(g,'protective planter edge',u,y+.103,v+k*w/2,w+.09,.13,.085,'stone');
    }
    if(tree)streetTree(g,u,v,scale,y+.058);
    else shrub(g,u,v,scale,y+.053);
  }
  function lamp(g,u,v,cold=false){
    if(ridgeAt(u,v)?.dist<ridgeDeckHalf+.45&&!underpassAt(u,v))return;
    const y=pavementHeight(u,v);
    cylinder(g,'cast iron lamp',u,y+1.76,v,.14,3.52,'metal',.077);
    cylinder(g,'streetlight lens',u,y+3.67,v,.32,.28,cold?'cold':'amber',.22);
    cylinder(g,'streetlight crown',u,y+3.87,v,.44,.16,'metal',.19);
    cylinder(g,'lamp plinth',u,y+.17,v,.29,.34,'stone');
    contactShade(g,'lamp plinth contact',u,v,y,.68,.72);
    const wash=box(g,'streetlight spilling across paving',u,y+.017,v,3.7,.006,3.9,cold?'entryCool':'lightPatch');
    wash.rotation.y=.18;
  }
  const glow=new B.DynamicTexture('Amber pools on paving',{width:64,height:64},scene,true);
  const gc=glow.getContext(),gradient=gc.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(222,168,97,.30)');
  gradient.addColorStop(1,'rgba(222,168,97,0)');
  gc.fillStyle=gradient;gc.fillRect(0,0,64,64);glow.hasAlpha=true;glow.update();
  const glowMaterial=new B.StandardMaterial('Street pools',scene);
  glowMaterial.diffuseTexture=glow;glowMaterial.useAlphaFromDiffuseTexture=true;
  glowMaterial.emissiveColor.set(.98,.83,.66);
  glowMaterial.disableLighting=true;glowMaterial.disableDepthWrite=true;
  materials.lightPatch=glowMaterial;

  for(const [key,rgb] of [['entryWarm','246,174,97'],['entryCool','119,190,236'],['entryRose','242,108,161']]){
    const texture=new B.DynamicTexture('City reflected '+key,{width:64,height:64},scene,true);
    const ctx=texture.getContext(),fade=ctx.createRadialGradient(32,32,3,32,32,31);
    fade.addColorStop(0,'rgba('+rgb+',.48)');fade.addColorStop(.48,'rgba('+rgb+',.19)');
    fade.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);texture.hasAlpha=true;texture.update();
    const m=new B.StandardMaterial('City '+key,scene);
    m.diffuseTexture=texture;m.useAlphaFromDiffuseTexture=true;
    m.disableLighting=true;m.disableDepthWrite=true;
    m.emissiveColor.set(.79,.78,.76);
    materials[key]=m;
  }

  function hydrant(g,u,v){
    const y=pavementHeight(u,v);
    cylinder(g,'hydrant cast iron shoe',u,y+.066,v,.31,.13,'metal');
    cylinder(g,'valve body',u,y+.35,v,.23,.55,'hydrantRed',.205);
    cylinder(g,'hydrant upper flange',u,y+.605,v,.29,.075,'terracotta');
    cylinder(g,'domed hydrant cap',u,y+.657,v,.254,.091,'hydrantRed',.18);
    cylinder(g,'pentagonal operating nut',u,y+.726,v,.097,.066,'metal',.090);
    for(const side of [-1,1]){
      const cap=cylinder(g,'hydrant hose nozzle with cap',u+side*.146,y+.42,v,.134,.113,'hydrantRed');
      cap.rotation.z=Math.PI/2;
      const nut=cylinder(g,'hydrant hose cap nut',u+side*.207,y+.42,v,.06,.028,'metal');
      nut.rotation.z=Math.PI/2;
    }
  }
  function curbProps(g,u,v,seg,side){
    const y=pavementHeight(u,v);
    cylinder(g,'bent curbside parking-meter stem',u,y+.58,v,.069,1.16,'metal');
    box(g,'slotted parking meter head',u,y+1.17,v,.19,.26,.16,'zinc');
    const [x,z]=[u-seg.side[0]*side*1.49,v-seg.side[1]*side*1.49];
    const outline=box(g,'storm drain iron surround',x,.013,z,.566,.022,.33,'metal');
    const angle=Math.atan2(seg.dir[0],seg.dir[1])+Math.PI/2;
    outline.rotation.y=angle;
    for(let i=-2;i<=2;i++){
      const drain=box(g,'storm grate slot',(x+seg.dir[0]*i*.089),.028,(z+seg.dir[1]*i*.089),
        .041,.008,.287,'tin');
      drain.rotation.y=angle;
    }
    cylinder(g,'cast manhole cover',x-seg.side[0]*side*.84,.014,z-seg.side[1]*side*.84,.64,.03,'grit');
  }
  function trafficSignal(g,leg){
    const {u,v,seg,heading}=leg,[dx,dz]=heading;
    const right=[dz,-dx], span=seg.w/2;
    const lightAt=(a,b)=>[u+right[0]*a+dx*b,v+right[1]*a+dz*b];
    const [x,z]=lightAt(span+1.10,-1.31), poleY=pavementHeight(x,z);
    if(!land(x,z)||streetEdge(x,z)<.38||buildings.some(b=>overlap(b,{u:x,v:z,w:0,d:0},.55)))return;
    cylinder(g,'traffic mast shoulder base',x,poleY+.137,z,.38,.27,'stone');
    cylinder(g,'tapered traffic mast',x,poleY+2.62,z,.19,5.05,'metal',.123);
    const [tipX,tipZ]=lightAt(Math.min(span*.21,1.4),-1.31);
    beam(g,'outreach traffic mast arm',[x,4.98,z],[tipX,4.76,tipZ],.17,.16,'metal');
    const makeHead=(s,offset,y)=>{
      const [a,b]=lightAt(s,offset);
      const theta=Math.atan2(-dx,dz);
      const casing=box(g,'driver-facing traffic signal case',a,y,b,.34,.88,.32,'metal');
      casing.rotation.y=theta;
      for(let index=0;index<3;index++){
        const h=y+.277-index*.269;
        const visor=cylinder(g,'traffic signal visor',a+dx*.20,h,b+dz*.20,.215,.146,'rubber',.195);
        visor.rotation.set(Math.PI/2,theta,0);
        const light=add(g,B.MeshBuilder.CreateCylinder('outward traffic signal lens',{
          height:.023,diameter:.155,tessellation:16
        },scene),a+dx*.27,h,b+dz*.27,'rubber',false);
        light.rotationQuaternion=B.Quaternion.RotationYawPitchRoll(theta,Math.PI/2,0);
        g.signalsOnStreet.push({mesh:light,index,across:Math.abs(dx)>Math.abs(dz)});
      }
    };
    makeHead(Math.min(span*.21,1.4),-1.31,4.30);
    makeHead(span+.95,-1.10,2.74);
  }
  function batchSignalFaces(g){
    const channels=new Map();
    for(const face of g.signalsOnStreet){
      const key=Number(face.across)*3+face.index;
      if(!channels.has(key))channels.set(key,[]);
      channels.get(key).push(face);
    }
    g.signalsOnStreet=[];
    for(const faces of channels.values()){
      const {across,index}=faces[0];
      if(faces.length===1){g.signalsOnStreet.push(faces[0]);continue;}
      const mesh=B.Mesh.MergeMeshes(faces.map(face=>face.mesh),true,true);
      if(!mesh)continue;
      mesh.bakeTransformIntoVertices(g.root.computeWorldMatrix(true).clone().invert());
      mesh.parent=g.root;mesh.isPickable=false;
      g.signalsOnStreet.push({mesh,across,index});
    }
  }
  function streetVehicle(g,u,v,model,color){
    const long=model==='van',w=long?1.95:1.78, length=long?4.64:4.25;
    contactShade(g,'vehicle tire and chassis shadow',u,v,.008,w*1.48,length*1.21);
    box(g,'vehicle main body',u,.66,v,w,.59,length,color);
    box(g,'vehicle sill',u,.38,v,w*.976,.28,length*.89,'rubber');
    const hood=box(g,'sculpted bonnet',u,.91,v+length*.29,w*.93,.20,length*.32,color);
    hood.rotation.x=.069;
    box(g,'passenger cabin',u,long?1.40:1.22,v-.38,w*.90,long?.99:.65,long?2.75:2.17,'blueGlass');
    box(g,'painted cabin roof',u,long?1.94:1.59,v-.52,w*.95,.11,long?2.77:2.12,color);
    box(g,'grille',u,.63,v+length*.5,.79,.24,.11,'metal');
    for(const side of [-1,1]){
      box(g,'door glazing divider',u+side*w*.46,1.29,v-.28,.08,.56,.12,'metal');
      box(g,'vehicle mirror',u+side*w*.527,1.18,v+.55,.20,.13,.13,color);
      for(const end of [-1,1]){
        const tire=cylinder(g,'rubber road wheel',u+side*w*.47,.33,v+end*length*.315,.64,.22,'rubber');
        tire.rotation.z=Math.PI/2;
        const cap=cylinder(g,'alloy wheel hub',u+side*w*.533,.33,v+end*length*.315,.36,.053,'silver');
        cap.rotation.z=Math.PI/2;
      }
      box(g,'headlamp',u+side*w*.34,.75,v+length*.51,.315,.122,.071,'white');
      box(g,'tail lamp',u+side*w*.36,.75,v-length*.512,.275,.12,.062,'red');
    }
  }

  const parked=[
    [176,509.7,false,'terracotta'],[289,511,false,'concrete'],
    [282,616.4,false,'oxidized'],[338,635.1,false,'ivory'],
    [155,723,false,'slate'],[344,734.6,false,'brownstone'],
    [517,513.4,false,'blueSteel'],[713,513.5,false,'terracotta'],
    [754,592.2,false,'limestone'],[653,616,false,'oxidized'],
    [616,704,true,'ivory'],[401,768,true,'terracotta'],
    [472,870.4,false,'blueSteel'],[736,872.2,false,'concrete']
  ];
  function parkingBounds([u,v,north]){
    const w=north?1.95:4.68,d=north?4.68:1.95;
    return {u:u-w/2,v:v-d/2,w,d};
  }
  function parkVehicle(g,u,v,north,color,i){
    const parkedCar=group('Parked Gotham vehicle',g.root);
    streetVehicle(parkedCar,-86,657.4,i%4===0?'van':'car',color);
    finish(parkedCar);
    // The staging parcel converts to zero before the instance is placed on its assigned curb.
    const [x,z]=toWorld(u,v);
    parkedCar.root.position.set(x,0,z);
    parkedCar.root.rotation.y=north?0:Math.PI/2;
  }

  const freightLots=[[815,842],[801,856],[839,813],[808,877],[760,883]];
  function freight(g,u,v){
    for(let i=0;i<4;i++){
      const x=u+i%2*3.0,z=v+Math.floor(i/2)*6.3;
      const top=i%3===0?2:1;
      for(let n=0;n<top;n++){
        const y=1.18+n*2.38,skin=['terracotta','oxidized','blueSteel','concrete'][i];
        box(g,'corrugated intermodal container',x,y,z,2.45,2.36,5.92,skin);
        for(const k of [-1,1]){
          for(let j=0;j<9;j++)box(g,'container side ribs',x+k*1.25,y,z-2.54+j*.63,.075,2.19,.071,skin);
          box(g,'container cargo door bar',x+k*.52,y,z+3.0,.067,2.12,.068,'metal');
        }
        box(g,'container number plate',x-.52,y+.78,z+3.031,.36,.18,.04,'cream');
      }
    }
  }
  function shelter(g,u,v){
    for(const k of [-1,1]){
      box(g,'bus stop powder coated column',u+k*1.72,1.35,v-.60,.13,2.70,.15,'metal');
      box(g,'bus shelter side glazing',u+k*1.79,1.45,v-.05,.09,2.21,1.23,'dusk');
    }
    box(g,'transit shelter roof',u,2.74,v-.03,3.89,.17,1.71,'zinc');
    box(g,'bus shelter interior light',u,2.62,v-.31,2.23,.044,.16,'cold');
    box(g,'bus shelter waiting bench',u,.51,v-.38,2.83,.15,.56,'timber');
    sign(g,'GOTHAM TRANSIT',u,2.83,v+.85,2.73,.31,'south','#9cd8e4');
  }

  function apron(g,b){
    if(b.level||b.kind==='station')return;
    const {door,d,side,span}=b.plan;
    let length=1.2;
    const home=b.kind==='home'||b.style==='townhouse';
    // A short path from the door replaces the single concrete slab that used to fill the whole parcel.
    for(let k=1.3;k<(home?22:13);k+=.68){
      const x=door[0]+d[0]*k,z=door[1]+d[1]*k;
      if(!land(x,z)||streetEdge(x,z)<2.13||buildings.some(other=>other!==b&&overlap(other,{u:x-.78,v:z-.78,w:1.56,d:1.56},.04)))break;
      length=k;
    }
    const hallway=home?1.93:Math.min(5,span*.29);
    if(home&&length>3.4){
      const border=Math.min(length-.70,7.5),wing=Math.min(5.9,(span-2.78)*.48);
      for(const sign of [-1,1]){
        const pathOffset=sign*(hallway*.5+wing*.56);
        const [px,pz]=b.plan.pos(pathOffset,b.plan.depth/2+border*.5);
        if(streetEdge(px,pz)<2.6||buildings.some(k=>k!==b&&overlap(k,{u:px-1,v:pz-1,w:2,d:2},.75)))continue;
        box(g,'planted front garden bed',px,.027,pz,d[0]?border:wing,.049,d[0]?wing:border,'sod');
        const [a,c]=b.plan.pos(pathOffset,b.plan.depth/2+border);
        box(g,'low masonry garden enclosure',a,.18,c,d[0]?.31:wing,.36,d[0]?wing:.31,'brick');
        box(g,'garden wall dressed cap',a,.375,c,d[0]?.42:wing+.13,.091,d[0]?wing+.13:.42,'stone');
        for(let k=0;k<wing;k+=.34){
          const [ix,iz]=b.plan.pos(pathOffset+k-wing*.5,b.plan.depth/2+border);
          box(g,'wrought iron garden fence spindle',ix,.56,iz,.045,.41,.045,'metal');
        }
        box(g,'garden fence top rail',a,.773,c,d[0]?.055:wing,.043,d[0]?wing:.055,'metal');
        shrub(g,a-d[0]*1.1,c-d[1]*1.1,1.12,.054,sign===1);
        const [tx,tz]=b.plan.pos(pathOffset,b.plan.depth/2+border*.49);
        if(wing>2.2&&b.u%4<2)streetTree(g,tx,tz,.67,.034);
      }
    }
    const [u,v]=b.plan.pos(0,b.plan.depth/2+length*.5);
    box(g,'setted front approach',u,.018,v,d[0]?length:hallway,.037,d[0]?hallway:length,'cobbles');
    const apronShade=b.plan.pos(0,b.plan.depth/2+Math.min(length*.39,.76));
    contactShade(g,'stoop shading on the setts',...apronShade,.04,
      d[0]?1.42:hallway+.35,d[0]?hallway+.35:1.42);
    for(const sign of [-1,1]){
      const offset=Math.min(span*.34,hallway*.78+.57)*sign;
      const x=door[0]+side[0]*offset+d[0]*Math.min(length*.54,1.48);
      const z=door[1]+side[1]*offset+d[1]*Math.min(length*.54,1.48);
      if(streetEdge(x,z)<.60||!land(x,z))continue;
      if(home){
        shrub(g,x,z,.83,.037,sign>0);
        box(g,'brownstone garden soil',x,.016,z,1.22,.035,1.38,'mulch');
      }else if(b.style==='loft'&&sign>0&&length>3.0){
        box(g,'loading frontage oak pallet',x,.10,z,.85,.16,1.08,'timber');
        box(g,'sealed freight crate',x,.44,z,.66,.53,.82,'brownstone');
        for(const rail of [-1,1])box(g,'steel shipping strap',x+rail*.22,.717,z,.034,.027,.84,'metal');
      }else if(b.style==='midrise'){
        const y=.07;
        box(g,'cast aluminum litter bin',x,y+.46,z,.42,.92,.42,'metal');
        box(g,'domed litter bin lid',x,y+.95,z,.46,.10,.46,'zinc');
      }else if(span>=20){
        planter(g,x,z,false,1.04);
      }
    }
  }
  function squareFurnishings(g,inCell){
    for(const [u,v] of [[730,687],[748,685],[798,685],[819,685],[805,701],[750,701],[544,799],[610,806],
      [669,804],[713,848],[764,852],[111,631],[110,684],[143,676],[174,686],[225,695],[300,695]]){
      if(!inCell(u,v)||streetEdge(u,v)<1.04||!land(u,v,2)||buildings.some(b=>overlap(b,{u:u-1.16,v:v-1.16,w:2.32,d:2.32},.45)))continue;
      box(g,'raised square garden wall',u,.22,v,2.45,.44,2.45,'stone');
      box(g,'raised garden topsoil',u,.449,v,2.21,.04,2.21,'mulch');
      for(const side of [-1,1])shrub(g,u+side*.55,v-.38,.75,.46,side===1);
      streetTree(g,u,v+.24,.83,.46);
      const bz=v+2.15;
      if(streetEdge(u,bz)>1.23&&!buildings.some(b=>overlap(b,{u:u-.99,v:bz-.31,w:1.98,d:.62},.30))){
        for(const k of [-1,1])box(g,'cast iron bench supports',u+k*.68,.23,bz,.11,.49,.50,'metal');
        for(let i=0;i<4;i++){
          box(g,'wooden park bench seat slat',u,.48,bz-.21+i*.132,1.93,.078,.101,'timber');
          box(g,'wooden park bench back slat',u,.60+i*.125,bz+.232,1.93,.094,.071,'timber');
        }
      }
    }
  }

  const wetTex=new B.DynamicTexture('Irregular wet pavement reflection',{width:128,height:64},scene,true);
  const wetPaint=wetTex.getContext(), wetGradient=wetPaint.createRadialGradient(64,32,3,64,32,32);
  wetGradient.addColorStop(0,'rgba(150,171,189,.52)');
  wetGradient.addColorStop(.23,'rgba(92,115,139,.43)');
  wetGradient.addColorStop(.6,'rgba(47,68,89,.39)');
  wetGradient.addColorStop(1,'rgba(23,43,66,0)');
  wetPaint.save();wetPaint.translate(64,0);wetPaint.scale(1.94,1);wetPaint.translate(-64,0);
  wetPaint.fillStyle=wetGradient;wetPaint.fillRect(0,0,128,64);wetPaint.restore();
  wetTex.hasAlpha=true;wetTex.update();
  const wetMaterial=new B.StandardMaterial('Shallow rain puddle',scene);
  wetMaterial.diffuseTexture=wetTex;
  wetMaterial.useAlphaFromDiffuseTexture=true;wetMaterial.disableLighting=true;
  wetMaterial.emissiveColor.set(.37,.49,.64);
  wetMaterial.disableDepthWrite=true;
  materials.streetWet=wetMaterial;

  function wetCurb(g,u,v,seg,side,index){
    const shift=seg.w/2-.88;
    const x=u+seg.side[0]*side*shift,z=v+seg.side[1]*side*shift;
    if(streetEdge(x,z)>-.32||rampAt(x,z)||onBridge(x,z))return;
    const p=add(g,B.MeshBuilder.CreateGround('standing water at street gutter',{
      width:1.42+index%3*.10,height:2.75+(index%4)*.44,subdivisions:1
    },scene),x,.014,z,'streetWet');
    p.rotation.y=Math.atan2(-seg.dir[0],seg.dir[1])+.095*(side<0?-1:1);
  }

  const serviceSites=[[238.4,645],[255.5,655],[242,687],[273,662],[342,607],[372,600],[536,571],[513,574],
    [593,647],[699,749],[795,694],[713,851]];
  function deliveryBay(g,u,v){
    const w=3.35,d=6.8;
    if(parkContains(u,v)||!land(u,v,4)||streetEdge(u,v)<3.50||garageArea(u,v,3.8)||
      buildings.some(b=>overlap(b,{u:u-w/2,v:v-d/2,w,d},.22)))return;
    box(g,'recessed brick service apron',u,.018,v,w,.036,d,'cobbles');
    const du=u-.63,dv=v+1.44;
    box(g,'commercial roll-away dumpster body',du,.62,dv,1.37,1.10,.93,'oxidized');
    const lid=box(g,'hinged ribbed steel dumpster lid',du,1.21,dv,1.43,.105,1.04,'metal');
    lid.rotation.x=-.055;
    for(let i=0;i<6;i++)box(g,'pressed steel dumpster lid rib',du-.57+i*.225,1.276,dv,.061,.028,.91,'zinc');
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const tire=cylinder(g,'industrial dumpster caster',du+side*.55,.125,dv+end*.34,.23,.105,'rubber');
        tire.rotation.z=Math.PI/2;
      }
      box(g,'service yard safety bollard',u+side*1.48,.41,v-2.47,.122,.79,.122,'yellowPaint');
    }
    box(g,'weatherproof power cabinet',u+.80,.56,v+1.8,.72,1.11,.39,'zinc');
    box(g,'louvered breaker cabinet door',u+.80,.71,v+1.59,.61,.54,.048,'metal');
    for(let i=0;i<5;i++)box(g,'breaker ventilation slots',u+.80,.53+i*.082,v+1.556,.44,.040,.031,'tin');
    for(let i=0;i<3;i++)box(g,'used wooden delivery pallet',u+.75,.078+i*.103,v+.88,1.20,.083,.88,'timber');
  }

  const cityViewpoints=[
    {u:878,v:781,width:13,depth:14,name:'HARBOR OVERLOOK',face:'west'},
    {u:898,v:667,width:13,depth:13,name:'EAST HARBOR WALK',face:'west'}
  ].filter(({u,v,width,depth})=>{
    const rect={u:u-width/2,v:v-depth/2,w:width,d:depth};
    return [[rect.u,rect.v],[rect.u+width,rect.v],[rect.u,rect.v+depth],[rect.u+width,rect.v+depth]]
      .every(([a,b])=>land(a,b,1.4)&&streetEdge(a,b)>2.9)&&!buildings.some(b=>overlap(rect,b,1.8));
  });

  function dressViewpoint(g,p){
    const {u,v,width,depth,name,face}=p,edge=u+width/2-.52;
    box(g,'waterfront stone overlook floor',u,.021,v,width,.071,depth,'parkBrick');
    box(g,'shoreline low granite base',edge,.23,v,.37,.45,depth,'stone');
    for(const h of [.75,1.14])beam(g,'harbor overlook patinated railing',[edge,h,v-depth/2],
      [edge,h,v+depth/2],.073,.081,'oxidized');
    for(let z=v-depth/2;z<v+depth/2+.1;z+=.58){
      cylinder(g,'overlook railing upright',edge,.77,z,.079,.76,'metal',.072);
    }
    for(const side of [-1,1]){
      bench(g,u-1.1,v+side*3.4,u+8,v+side*3.4);
      lamp(g,u-width*.36,v+side*(depth/2-.62),true);
      box(g,'low dock timber planter',u-1, .26,v+side*(depth/2-.64),3,.50,.83,'timber');
      shrub(g,u-1,v+side*(depth/2-.64),.84,.50);
    }
    sign(g,name,u-width/2+.57,2.3,v-2.4,3.04,.41,face,'#d1e1d8','post');
  }

  function* buildStreetSteps(key,ux,vx){
    const g=group('Street detail '+key);g.root.setEnabled(false);let finished=false;try{
    g.signalsOnStreet=[];
    const inCell=(u,v)=>Math.floor(u/115)===ux&&Math.floor(v/115)===vx;
    for(const seg of streetNetwork){
      if(seg.bridge||seg.l<13)continue;
      for(let k=5;k<seg.l-5;k+=9.4){
        yield;
        for(const side of [-1,1]){
          const [u,v]=streetPoint(seg,k,side*(seg.w/2+1.45));
          const clear=(x,z,r)=>inCell(x,z)&&!inPlantRect(x,z,gardenGround,1)&&land(x,z,1.0)&&streetEdge(x,z)>.60&&!rampAt(x,z)&&
            !ridgeStreetMerge(x,z)&&
            !buildings.some(b=>overlap(b,{u:x-r,v:z-r,w:r*2,d:r*2},.36));
          if(!clear(u,v,.76)||garageArea(u,v,1.6)||
             (u>700&&u<770&&v>512.8&&v<517.3)||
             (u>748&&u<760&&v>443&&v<477))continue;
          const n=Math.round(k/9.4);
          if(n%2===1){
            const [x,z]=streetPoint(seg,k);
            wetCurb(g,x,z,seg,side,n);
          }
          if(n%4===0){
            lamp(g,u,v,seg.w>16&&side===1);
            curbProps(g,u,v,seg,side);
          }else if(n%4===2){
            // Leave each Robinson Park gate approach free of street furniture.
            const gateClear=(x,z)=>parkEntryPoints.every(([a,b])=>Math.hypot(x-a,z-b)>4.25);
            if(gateClear(u,v))hydrant(g,u,v);
            else {
              for(const shift of [4.6,-4.6,6.0,-6.0]){
                if(k+shift<2||k+shift>seg.l-2)continue;
                const [x,z]=streetPoint(seg,k+shift,side*(seg.w/2+1.45));
                if(gateClear(x,z)&&clear(x,z,.76)&&!garageArea(x,z,1.6)){
                  hydrant(g,x,z);break;
                }
              }
            }
          }else{
            planter(g,u,v,n%3!==0,.83+((n+ux+vx)%4)*.12);
          }
        }
      }
    }
    for(const b of buildings)if(inCell(...b.plan.door)){apron(g,b);yield;}
    squareFurnishings(g,inCell);yield;
    for(const view of cityViewpoints)if(inCell(view.u,view.v)){dressViewpoint(g,view);yield;}
    for(const court of alleyCourts)if(inCell(court.u,court.v)){decorateAlley(g,court);yield;}
    for(const court of residentialCourts)if(inCell(court.u,court.v)){decorateResidentialCourt(g,court);yield;}
    for(const [u,v] of serviceSites)if(inCell(u,v)){deliveryBay(g,u,v);yield;}
    for(const subplot of parks){
      if(subplot===originalPark||subplot===botanicalParcel)continue;
      const [u,v,w,d]=subplot;
      for(const side of [-1,1])for(let n=0;n<Math.floor(w/1.7);n++){
        const x=u+1+n*1.7,z=v+d/2+side*(d/2-1.05);
        if(Math.abs(x-u-w*.52)>1.9&&inCell(x,z))shrub(g,x,z,.91,.052,n%5===2);
      }
      for(let i=0;i<10;i++){
        const x=u+6+(i%5)*(w-12)/4,z=v+7+Math.floor(i/5)*(d-14);
        if(inCell(x,z)){streetTree(g,x,z,.84+((i*7)%5)*.13);yield;}
      }
      if(inCell(u+w*.53,v+d*.55)){
        const x=u+w*.53,z=v+d*.55;
        cylinder(g,'park fountain rim',x,.17,z,5.85,.33,'stone');
        cylinder(g,'park fountain water',x,.348,z,5.28,.04,'pool');
        cylinder(g,'park fountain pedestal',x,.62,z,.58,1.24,'ivory');
        for(let j=0;j<3;j++)makeFish(g,x,z,1.05+j*.40,1.05+j*.40,.368,j*2.399,.48,['koiOrange','koiWhite','koiRed'][j]);
        for(const k of [-1,1])bench(g,x+k*4.7,z+k*3.0,x,z);
      }
    }
    for(const [u,v,h] of [[117,645.3,'GOTHAM HARBOR'],[516.7,350,'BURNSIDE HEIGHTS'],[518,491,'DIAMOND DISTRICT'],
      [414,712,'OLD GOTHAM']]){
      if(!inCell(u,v))continue;
      sign(g,h,u,3.04,v,4.65,.57,'south','#bee3dc','post');
    }
    for(const junction of junctions.values()){
      if(junction.width<11||junction.approaches.length<3)continue;
      for(const leg of junction.approaches){
        const [dx,dz]=leg.heading,side=leg.seg.w/2+1.1;
        if(inCell(leg.u+dz*side-dx*1.31,leg.v-dx*side-dz*1.31)){trafficSignal(g,leg);yield;}
      }
    }
    for(const [i,[u,v,north,color]] of parked.entries())if(inCell(u,v)){parkVehicle(g,u,v,north,color,i);yield;}
    for(const [u,v] of freightLots){
      if(inCell(u,v)&&!buildings.some(b=>overlap(b,{u:u-2,v:v-3,w:8,d:13},1)))freight(g,u,v);
    }
    for(const [u,v] of [[150,511.2],[303,632.7],[417,720],[521,593],[845,735]]){
      if(inCell(u,v))shelter(g,u,v);
    }
    batchSignalFaces(g);yield;
    yield* finishSteps(g);g.root.setEnabled(true);finished=true;return g;
    }finally{if(!finished)release(g);}
  }

  // Low-poly organic surface meshes: shared vertex layouts batch with the city geometry.
  const twoSidedFinishes=new Map();
  function twoSidedFinish(key){
    if(!twoSidedFinishes.has(key)){
      const face=materials[key].clone('Two-sided sculpted '+key);
      face.backFaceCulling=false;face.twoSidedLighting=true;
      if(key.startsWith('leaf')||key==='gardenLeaf')face.emissiveColor.set(.042,.083,.041);
      twoSidedFinishes.set(key,face);
    }
    return twoSidedFinishes.get(key);
  }
  function organicMesh(name,positions,indices,material,parent){
    const m=new B.Mesh(name,scene),data=new B.VertexData(),normals=[],uvs=[];
    B.VertexData.ComputeNormals(positions,indices,normals);
    for(let i=0;i<positions.length;i+=3)uvs.push(positions[i]+.5,positions[i+2]+.5);
    Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
    m.material=materials[material];m.parent=parent;m.isPickable=false;return m;
  }
  function organicLeaf(g,name,u,y,v,length,width,angle,key,pitch=0){
    const p=[0,0,-length*.5,-width*.36,.025,-length*.18,-width*.5,.02,length*.13,0,.03,length*.5,
      width*.5,.02,length*.13,width*.36,.025,-length*.18,0,.10*length,0];
    const ix=[];
    const back=p.slice();p.push(...back);
    for(let i=0;i<6;i++)ix.push(6,(i+1)%6,i,13,i+7,(i+1)%6+7);
    const m=organicMesh(name,p,ix,key,g.root);
    add(g,m,u,y,v,key);m.rotation.y=angle;m.rotation.x=pitch;
    return m;
  }
  // Packed colored geometry: a flower is one connected visual asset, rather than a sphere.
  const plantColor={
    stem:[.20,.39,.15],leaf:[.32,.56,.19],young:[.47,.65,.25],
    pink:[.94,.49,.64],rose:[.77,.25,.43],white:[.96,.92,.80],gold:[.96,.70,.20],
    violet:[.58,.42,.83],center:[.78,.43,.095],grass:[.33,.51,.27],
    grassLight:[.46,.62,.30],grassDark:[.24,.40,.23],stemTan:[.76,.67,.51],
    cap:[.67,.35,.18],capLight:[.86,.62,.35],fungus:[.72,.56,.37]
  };
  function plantBatch(){return {p:[],ix:[],c:[],wind:[]};}
  function plantVertex(q,x,y,z,color,weight=0,phase=0){
    const i=q.p.length/3;q.p.push(x,y,z);q.c.push(...color,1);q.wind.push(weight,phase);return i;
  }
  function plantFace(q,points,color,weights,phase){
    const a=q.p.length/3;
    points.forEach((p,i)=>plantVertex(q,...p,color,weights?.[i]||0,phase));
    for(let i=1;i<points.length-1;i++)q.ix.push(a,a+i,a+i+1);
  }
  function plantStem(q,x,y,z,h,r,phase,lean=.045){
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,b=(i+1)*Math.PI/2;
      plantFace(q,[[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],
        [x+lean+Math.cos(b)*r*.62,y+h,z+Math.sin(b)*r*.62],[x+lean+Math.cos(a)*r*.62,y+h,z+Math.sin(a)*r*.62]],plantColor.stem,[0,0,h*.72,h*.72],phase);
    }
  }
  function plantLeaf(q,x,y,z,a,len,w,phase,weight){
    const dx=Math.cos(a),dz=Math.sin(a),ox=-dz*w*.5,oz=dx*w*.5;
    const base=[x,y,z],left=[x+dx*len*.48+ox,y+len*.19,z+dz*len*.48+oz],
      right=[x+dx*len*.48-ox,y+len*.19,z+dz*len*.48-oz],
      tip=[x+dx*len,y+len*.26,z+dz*len],rib=[x+dx*len*.50,y+len*.26,z+dz*len*.50];
    plantFace(q,[base,left,tip,rib],plantColor.leaf,[weight,weight,weight,weight],phase);
    plantFace(q,[base,rib,tip,right],plantColor.young,[weight,weight,weight,weight],phase);
  }
  function flowerGeometry(q,x,y,z,h,r,kind,seed,animated=true){
    const phase=seed*1.73,wt=animated?h*.75:0,lean=.045,top=x+lean,ty=y+h;
    plantStem(q,x,y,z,h,.018,phase,lean);
    plantLeaf(q,x+.014,y+h*.35,z,seed,.22,.095,phase,animated?h*.20:0);
    plantLeaf(q,x+.025,y+h*.61,z,seed+2.8,.19,.085,phase,animated?h*.38:0);
    const petal=[plantColor.white,plantColor.pink,plantColor.gold,plantColor.violet,plantColor.rose][kind%5];
    const count=kind===2?10:kind===4?7:8;
    for(let k=0;k<count;k++){
      const a=k*Math.PI*2/count+seed*.21,dx=Math.cos(a),dz=Math.sin(a),ox=-dz,oz=dx;
      const p=(distance,side,height)=>[top+dx*distance+ox*side,ty+height,z+dz*distance+oz*side];
      const base=p(r*.15,0,0),left=p(r*.60,r*.25,r*.12),tip=p(r,0,r*(kind===4?.40:.16)),right=p(r*.60,-r*.25,r*.12),ridge=p(r*.65,0,r*.22);
      plantFace(q,[base,left,tip,ridge],petal,[wt,wt,wt,wt],phase);
      plantFace(q,[base,ridge,tip,right],petal.map(c=>c*.90),[wt,wt,wt,wt],phase);
    }
    if(kind===4)for(let k=0;k<5;k++){
      const a=k*1.256+seed,dx=Math.cos(a),dz=Math.sin(a);
      plantFace(q,[[top,ty+.015,z],[top+dx*r*.48-dz*r*.16,ty+r*.42,z+dz*r*.48+dx*r*.16],
        [top+dx*r*.52,ty+r*.67,z+dz*r*.52],[top+dx*r*.48+dz*r*.16,ty+r*.42,z+dz*r*.48-dx*r*.16]],plantColor.pink,[wt,wt,wt,wt],phase);
    }
    for(let k=0;k<10;k++){
      const a=k*Math.PI/5,b=(k+1)*Math.PI/5,rr=r*.26;
      plantFace(q,[[top,ty+r*.14,z],[top+Math.cos(a)*rr,ty+r*.045,z+Math.sin(a)*rr],
        [top+Math.cos(b)*rr,ty+r*.045,z+Math.sin(b)*rr]],kind===2?plantColor.center:plantColor.gold,[wt,wt,wt],phase);
    }
    if(!animated)q.wind.fill(0);
  }
  function coloredPlantMesh(name,q,parent,updatable=false){
    if(!q.ix.length)return null;
    const m=new B.Mesh(name,scene),data=new B.VertexData(),normals=[],uvs=[];
    B.VertexData.ComputeNormals(q.p,q.ix,normals);
    for(let i=0;i<q.p.length;i+=3)uvs.push(0,0);
    Object.assign(data,{positions:q.p,indices:q.ix,normals,uvs,colors:q.c});data.applyToMesh(m,updatable);
    m.material=materials.floraMixed;m.parent=parent;m.isPickable=false;return m;
  }
  function modeledFlower(g,u,y,v,h,r,kind,seed){
    const q=plantBatch();flowerGeometry(q,0,0,0,h,r,kind,seed,false);
    return add(g,coloredPlantMesh('individual sculpted flower with petals and leaves',q,g.root),u,y,v,'floraMixed');
  }
  function modeledTomato(g,u,y,v,r,key,seed){
    const pos=[],ix=[],rings=[[-.78,.18],[-.66,.65],[-.32,.97],[.13,1],[.49,.91],[.68,.60],[.60,.15]],n=12;
    for(const [height,width] of rings)for(let j=0;j<n;j++){
      const a=j*Math.PI*2/n,rr=r*width*(1+.075*Math.cos(a*5+seed));
      pos.push(rr*Math.cos(a),height*r,rr*Math.sin(a));
    }
    for(let j=0;j<rings.length-1;j++)for(let k=0;k<n;k++){
      const a=j*n+k,b=j*n+(k+1)%n,c=a+n,d=b+n;ix.push(a,b,c,b,d,c);
    }
    const m=organicMesh('lobed tomato with recessed stem crown',pos,ix,key,g.root);
    add(g,m,u,y,v,key);
    const q=plantBatch();
    for(let k=0;k<5;k++)plantLeaf(q,0,r*.67,0,k*1.256+seed,r*.73,r*.28,0,0);
    const top=coloredPlantMesh('tomato green star calyx',q,g.root);
    add(g,top,u,y,v,'floraMixed');
    beam(g,'tomato attached fruit stem',[u,y+r*.63,v],[u-.04,y+r+.045,v+.025],.018,.018,'gardenVine');
  }
  function sculptedLily(g,u,v,y,r,angle,key,flower){
    const pos=[0,.012,0],ind=[],n=24;
    for(let i=0;i<=n;i++){
      const a=.30+(Math.PI*2-.60)*i/n,rr=r*(1+.028*Math.sin(i*2.1));
      pos.push(rr*Math.sin(a),.014*Math.cos(a*2),rr*Math.cos(a));
    }
    for(let i=1;i<=n;i++)ind.push(0,i+1,i);
    const leaf=organicMesh('notched floating water lily leaf',pos,ind,key,g.root);
    add(g,leaf,u,y,v,key);leaf.rotation.y=angle;
    for(let k=0;k<5;k++){
      const a=angle+.70+k*1.04;
      beam(g,'fine radial lily vein',[u,y+.025,v],[u-Math.sin(a)*r*.82,y+.023,v+Math.cos(a)*r*.82],.016,.012,'lilyVein');
    }
    if(!flower)return;
    const petal=flower===1?'petalPink':'petalIvory';
    for(let ring=0;ring<2;ring++){
      const count=ring?7:10,reach=r*(ring?.21:.40);
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count+ring*.3;
        organicLeaf(g,'sculpted lotus petal',u-Math.sin(a)*reach,y+.055+ring*.055,v+Math.cos(a)*reach,
          r*(ring?.48:.72),r*(ring?.19:.25),a,petal,-.37-ring*.20);
      }
    }
    cylinder(g,'golden water lily stamen',u,y+.12,v,r*.28,.065,'petalGold');
  }
  // Fish use tapered cross-section rings, forked tails and independent tail motion.
  // Bodies ride just below/through the opaque stylized water surface so they are readable from overhead.
  function makeFish(g,cu,cv,rx,rz,waterY,phase,scale,key){
    const f=new B.TransformNode('swimming ornamental koi',scene);f.parent=g.root;
    const rings=[[-.46,.025,.035],[-.32,.082,.078],[-.10,.137,.112],[.15,.143,.113],[.33,.092,.072],[.43,.018,.024]];
    const p=[],ix=[],n=10;
    for(const [z,w,h] of rings)for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n;p.push(Math.cos(a)*w*scale,Math.sin(a)*h*scale,z*scale);
    }
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;ix.push(a,c,b,b,c,d);
    }
    organicMesh('tapered koi body',p,ix,key,f);
    const tail=new B.TransformNode('flexing forked koi tail',scene);tail.parent=f;tail.position.z=-.43*scale;
    function fin(name,coords,tri,mat,parent){
      const two=tri.slice(),count=coords.length/3;
      for(let i=0;i<tri.length;i+=3)two.push(tri[i]+count,tri[i+2]+count,tri[i+1]+count);
      return organicMesh(name,coords.concat(coords).map(x=>x*scale),two,mat,parent);
    }
    fin('forked translucent-looking tail',[0,0,0,-.19,.014,-.27,0,.01,-.18,.19,.014,-.27],[0,1,2,0,2,3],'koiFin',tail);
    for(const k of [-1,1]){
      fin('pectoral swimming fin',[k*.10,.018,.12,k*.24,.01,-.08,k*.09,.01,-.17],[0,1,2],'koiFin',f);
      const eye=B.MeshBuilder.CreateSphere('tiny koi eye',{diameter:.036*scale,segments:4},scene);
      eye.parent=f;eye.position.set(k*.071*scale,.052*scale,.33*scale);eye.material=materials.fishEye;eye.isPickable=false;
    }
    const marking=B.MeshBuilder.CreateSphere('koi dorsal color patch',{diameter:1,segments:6},scene);
    marking.parent=f;marking.scaling.set(.17*scale,.036*scale,.23*scale);
    marking.position.set(0,.105*scale,.04*scale);marking.material=materials[key==='koiWhite'?'koiRed':'koiWhite'];marking.isPickable=false;
    const fish={f,tail,cu,cv,rx,rz,waterY,phase,scale,speed:.16+.055*(phase%3)};
    (g.fish||(g.fish=[])).push(fish);poseFish(fish,0);return fish;
  }
  function poseFish(o,t){
    const a=o.phase+t*o.speed,r=1+.065*Math.sin(t*.55+o.phase*2);
    const u=o.cu+Math.cos(a)*o.rx*r,v=o.cv+Math.sin(a)*o.rz*r;
    const [x,z]=toWorld(u,v);
    o.f.position.set(x,o.waterY+.025*o.scale+Math.sin(t*1.7+o.phase)*.012,z);
    o.f.rotation.y=Math.atan2(Math.sin(a)*o.rx,Math.cos(a)*o.rz);
    o.tail.rotation.y=Math.sin(t*5.6+o.phase)*.32;
  }

  const pondTexture=new B.DynamicTexture('Robinson Park wind ripples',{width:256,height:128},scene,true);
  const pondPaint=pondTexture.getContext(), pondPixels=pondPaint.createImageData(256,128);
  for(let z=0;z<128;z++)for(let x=0;x<256;x++){
    const u=x/256*Math.PI*2,v=z/128*Math.PI*2;
    const low=Math.cos(2*u+v)*Math.sin(3*v-u);
    const thread=Math.pow(.5+.5*Math.sin(9*v+3*u+1.45*Math.sin(2*u-v)),10)*(0.50+.28*Math.sin(5*u-2*v));
    const i=(z*256+x)*4;
    const gray=143+low*22+thread*75;
    pondPixels.data[i]=gray*.89;
    pondPixels.data[i+1]=gray*.98;
    pondPixels.data[i+2]=gray;
    pondPixels.data[i+3]=255;
  }
  pondPaint.putImageData(pondPixels,0,0);pondTexture.update();
  pondTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;
  pondTexture.wrapV=B.Texture.WRAP_ADDRESSMODE;
  pondTexture.anisotropicFilteringLevel=4;
  materials.parkWater.diffuseTexture=pondTexture;
  materials.parkWater.emissiveTexture=pondTexture;
  materials.parkWater.emissiveColor.set(.035,.071,.083);
  materials.parkWater.specularColor.set(.19,.26,.28);
  materials.parkWater.specularPower=42;

  const robinson=group('Robinson Park');
  const parkFences=[], parkFurniture=[], parkPaths=[];
  const fountain=[355.5,568], pond={u:340.3,v:593.4,rx:9.15,rz:10.4};
  const greenhouse={u:367.6,v:535.0,w:14,d:20};
  const stage={u:372.45,v:593.1,r:4.05};
  const pondBridge={west:328.2,east:352.6,halfWidth:1.63};
  function ellipse(u,v,rx,rz,count=48,offset=0){
    return Array.from({length:count},(_,i)=>{
      const a=offset+(i/count)*Math.PI*2;
      return [u+Math.cos(a)*rx,v+Math.sin(a)*rz];
    });
  }
  function parkRing(name,u,v,inner,outer,y,key){
    const first=ellipse(u,v,inner,inner,48),second=ellipse(u,v,outer,outer,48);
    const m=new B.Mesh(name,scene), data=new B.VertexData(),positions=[],indices=[],uvs=[],normals=[];
    for(let i=0;i<48;i++){
      const j=(i+1)%48,base=positions.length/3;
      for(const [a,b] of [first[i],second[i],second[j],first[j]]){
        positions.push(toWorld(a,b)[0],y,toWorld(a,b)[1]);normals.push(0,1,0);uvs.push(a/2.7,b/2.7);
      }
      indices.push(base,base+2,base+1,base,base+3,base+2);
    }
    Object.assign(data,{positions,indices,normals,uvs});
    data.applyToMesh(m);add(robinson,m,-86,0,657.4,key);
  }
  // Generate a single non-overlapping paved network. Keep curbs only on its exposed edges.
  const parkQuads=[],parkEdges=[];
  const area2=p=>p.reduce((a,b,i)=>{const c=p[(i+1)%p.length];return a+b[0]*c[1]-b[1]*c[0];},0);
  const ccw=p=>area2(p)<0?[...p].reverse():p;
  const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
  const overlaps=(a,b,pad=0)=>a[0]<=b[2]+pad&&a[2]+pad>=b[0]&&a[1]<=b[3]+pad&&a[3]+pad>=b[1];
  const edgeValue=(p,a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  function halfPlane(poly,a,b,keepInside){
    const result=[];
    for(let i=0;i<poly.length;i++){
      const p=poly[i],q=poly[(i+1)%poly.length];
      const vp=edgeValue(p,a,b),vq=edgeValue(q,a,b);
      const ip=keepInside?vp>=-1e-9:vp<=1e-9,iq=keepInside?vq>=-1e-9:vq<=1e-9;
      if(ip)result.push(p);
      if(ip!==iq&&Math.abs(vp-vq)>1e-12){
        const t=vp/(vp-vq);result.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
      }
    }
    return result;
  }
  const goodPoly=p=>p.length>=3&&Math.abs(area2(p))>1e-7;
  function subtractConvex(poly,clip){
    const result=[];let remainder=poly;
    for(let i=0;i<clip.length&&goodPoly(remainder);i++){
      const a=clip[i],b=clip[(i+1)%clip.length];
      const outside=halfPlane(remainder,a,b,false);
      if(goodPoly(outside))result.push(outside);
      remainder=halfPlane(remainder,a,b,true);
    }
    return result;
  }
  function parkPath(points,width){
    const control=points.map(([u,v])=>new B.Vector3(u,0,v));
    const spline=B.Curve3.CreateCatmullRomSpline(control,10,false).getPoints().map(p=>[p.x,p.z]);
    const id=parkPaths.length;
    parkPaths.push({points:spline,width});
    const left=[],right=[];
    for(let i=0;i<spline.length;i++){
      const a=spline[Math.max(0,i-1)],b=spline[Math.min(spline.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)||1,p=spline[i];
      left.push([p[0]-dz/d*width/2,p[1]+dx/d*width/2]);
      right.push([p[0]+dz/d*width/2,p[1]-dx/d*width/2]);
    }
    for(let i=1;i<left.length;i++){
      const poly=ccw([left[i-1],right[i-1],right[i],left[i]]);
      if(!goodPoly(poly))continue;
      parkQuads.push({poly,bb:bounds(poly),id});
      parkEdges.push({a:left[i-1],b:left[i],id},{a:right[i-1],b:right[i],id});
    }
  }
  parkPath([[367.6,514.95],[367.6,525.5],[367.6,543.2],[365.3,550],[358.1,559.4]],3.65);
  parkPath([[325.25,570.65],[333.3,570.7],[340.4,569.5],[347.2,567.9]],3.45);
  parkPath([[385.3,567.8],[379.1,567.8],[370.4,567.3],[364.0,567.4]],3.65);
  parkPath([[355.4,616.35],[355.4,605.5],[355.0,591.7],[355.7,579.6],[355.7,577.1]],3.65);
  parkPath([[355.0,594.0],[362.5,591.0],[367.1,588.6],[372.5,587.2],[376.6,579.8],[377.7,567.7]],2.55);
  parkPath([[332.7,570.6],[330.5,577],[329.15,584],[328.0,590.5],[328.2,593.4]],2.48);
  parkPath([[352.4,593.4],[354.1,593.9],[355.1,594.0]],2.36);
  parkPath([[355.4,605.5],[347.2,611.0],[337.0,611.0],[331.2,605.6],[330.9,601.3],[328.2,593.4]],2.15);
  parkPath([[365.5,548.7],[377.1,548.8],[378.7,556.0],[377.7,567.7]],2.55);
  parkPath([[332.7,570.6],[333.0,561.3],[336.5,552.3],[344.7,550.5],[355.4,552.4],[365.0,550.4]],2.35);

  const parkFountainOutline=ellipse(...fountain,10.42,10.42,48);
  const parkStageOutline=ellipse(stage.u,stage.v,10.15,9.1,42);
  const parkPondOutline=ellipse(pond.u,pond.v,pond.rx+1.02,pond.rz+1.02,54);
  const parkGreenhouseOutline=[
    [greenhouse.u-greenhouse.w/2-.11,greenhouse.v-greenhouse.d/2-.11],
    [greenhouse.u+greenhouse.w/2+.11,greenhouse.v-greenhouse.d/2-.11],
    [greenhouse.u+greenhouse.w/2+.11,greenhouse.v+greenhouse.d/2+.11],
    [greenhouse.u-greenhouse.w/2-.11,greenhouse.v+greenhouse.d/2+.11]
  ];
  const parkBridgeOutline=[[pondBridge.west,pond.v-pondBridge.halfWidth],[pondBridge.east,pond.v-pondBridge.halfWidth],
    [pondBridge.east,pond.v+pondBridge.halfWidth],[pondBridge.west,pond.v+pondBridge.halfWidth]];
  const parkPavedDestinations=[parkFountainOutline,parkStageOutline,parkPondOutline,parkGreenhouseOutline,parkBridgeOutline]
    .map(p=>({poly:ccw(p),bb:bounds(p),id:-1}));
  function buildParkWalks(){
    const positions=[],indices=[],uvs=[],normals=[],occupied=[...parkPavedDestinations];
    for(const q of parkQuads){
      let pieces=[q.poly];
      for(const c of occupied){
        if(!overlaps(q.bb,c.bb))continue;
        pieces=pieces.flatMap(p=>overlaps(bounds(p),c.bb)?subtractConvex(p,c.poly):[p]);
        if(!pieces.length)break;
      }
      for(const p of pieces){
        if(!goodPoly(p))continue;
        const poly=ccw(p),base=positions.length/3;
        for(const [u,v] of poly){
          const [x,z]=toWorld(u,v);positions.push(x,.049,z);normals.push(0,1,0);uvs.push(u/2.7,v/2.7);
        }
        for(let i=1;i<poly.length-1;i++)indices.push(base,base+i+1,base+i);
      }
      occupied.push(q);
    }
    if(indices.length){
      const m=new B.Mesh('joined Robinson Park paving',scene),data=new B.VertexData();
      Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
      add(robinson,m,-86,0,657.4,'cobbles');
    }
  }
  // Convex segment clipping with a curb-width margin; no trim survives inside another walk or plaza.
  function exposedParkEdge(a,b,blockers,margin=.10){
    let spans=[[0,1]],bb=bounds([a,b]);
    for(const c of blockers){
      if(!overlaps(bb,c.bb,margin))continue;
      let lo=0,hi=1;
      for(let i=0;i<c.poly.length;i++){
        const p=c.poly[i],q=c.poly[(i+1)%c.poly.length],m=margin*Math.hypot(q[0]-p[0],q[1]-p[1]);
        const f=edgeValue(a,p,q)+m,g=edgeValue(b,p,q)+m,d=g-f;
        if(Math.abs(d)<1e-10){if(f<0){lo=1;hi=0;break;}continue;}
        const t=-f/d;if(d>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
        if(lo>=hi)break;
      }
      if(lo>=hi)continue;
      spans=spans.flatMap(([x,y])=>hi<=x||lo>=y?[[x,y]]:[[x,Math.max(x,lo)],[Math.min(y,hi),y]].filter(([j,k])=>k-j>1e-5));
      if(!spans.length)break;
    }
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    return spans.filter(([x,y])=>(y-x)*length>.035).map(([x,y])=>[at(x),at(y)]);
  }
  buildParkWalks();
  for(const e of parkEdges){
    const blockers=parkPavedDestinations.concat(parkQuads.filter(q=>q.id!==e.id));
    for(const span of exposedParkEdge(e.a,e.b,blockers))lines(span,'stone',robinson,.17,.050,.083);
  }
  function parkTrim(outline,blockers,width,y,height){
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      for(const span of exposedParkEdge(a,b,blockers,width/2))lines(span,'stone',robinson,width,y,height);
    }
  }

  function parkFence(a,b){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.6)return;
    parkFences.push([a,b]);
    for(const y of [.22,.88,1.28])beam(robinson,'wrought iron park fence rail',
      [a[0],y,a[1]],[b[0],y,b[1]],y===.22?.16:.058,y===.22?.28:.058,y===.22?'stone':'fence');
    const poles=Math.ceil(len/.42);
    for(let i=0;i<=poles;i++){
      const t=i/poles,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
      box(robinson,'fence upright with pointed finial',u,.84,v,.035,1.25,.035,'metal');
      if(i%8===0)box(robinson,'fence anchor',u,.77,v,.105,1.49,.105,'fence');
    }
  }
  for(let i=0;i<parkOutline.length;i++){
    const a=parkOutline[i],b=parkOutline[(i+1)%parkOutline.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const gate=parkEntryPoints.find(p=>distance(...p,a,b)<.11);
    if(!gate){parkFence(a,b);continue;}
    const du=(b[0]-a[0])/len,dv=(b[1]-a[1])/len;
    const s=[gate[0]-du*2.65,gate[1]-dv*2.65],t=[gate[0]+du*2.65,gate[1]+dv*2.65];
    parkFence(a,s);parkFence(t,b);
    for(const [u,v] of [s,t]){
      box(robinson,'dressed stone garden gate pier',u,1.41,v,.82,2.82,.82,'stone');
      box(robinson,'gate pier plinth',u,.26,v,1.04,.52,1.04,'parkBrick');
      box(robinson,'gate pier capital',u,2.68,v,1.06,.22,1.06,'ivory');
      cylinder(robinson,'ornamental gate lantern',u,2.97,v,.39,.42,'amber',.31);
      cylinder(robinson,'lantern crown',u,3.25,v,.58,.15,'metal',.18);
    }
    beam(robinson,'park gateway lintel',[s[0],3.37,s[1]],[t[0],3.37,t[1]],.17,.30,'metal');
    const face=i===0?'north':i===1?'east':i===2?'south':'west';
    sign(robinson,'ROBINSON PARK',gate[0]+(face==='east'?.16:face==='west'?-.16:0),3.38,
      gate[1]+(face==='south'?.16:face==='north'?-.16:0),4.68,.48,face,'#e7d3a6');
  }

  function bench(g,u,v,lookU,lookV,y=.008){
    const angle=Math.atan2(u-lookU,lookV-v),dx=Math.sin(angle),dz=Math.cos(angle);
    const part=(s,h,t,w,height,d,key)=>{
      const m=box(g,'park bench '+key,u+s*dz-t*dx,y+h,v+s*dx+t*dz,w,height,d,key);
      m.rotation.y=angle;
    };
    contactShade(g,'shade beneath the park bench',u,v,y,2.27,1.10,angle);
    for(const arm of [-1,1]){
      part(arm*.804,.21,-.037,.084,.42,.562,'fence');
      part(arm*.865,.67,-.047,.104,.07,.516,'metal');
    }
    for(let i=0;i<5;i++)part(0,.442,.241-i*.108,1.92,.075,.091,'timber');
    for(let i=0;i<4;i++)part(0,.556+i*.112,-.255,1.92,.086,.074,'timber');
  }
  const mainBenches=[
    [346.9,562.1,...fountain],[363.6,573.8,...fountain],
    [365.1,582.8,stage.u,stage.v],[378.2,585.7,stage.u,stage.v],
    [335.2,607.2,pond.u,pond.v],[345.6,606.2,pond.u,pond.v],
    [376.8,542.9,greenhouse.u,greenhouse.v],[357.9,521.5,greenhouse.u,greenhouse.v],
    [376.1,608.0,stage.u,stage.v],[332.8,550.8,...fountain]
  ];
  const parkSeats=mainBenches.filter(([u,v])=>!parkPaths.some(p=>
    p.points.slice(1).some((b,i)=>distance(u,v,p.points[i],b)<p.width/2+1.22)));
  for(const [u,v,lookU,lookV] of parkSeats){
    bench(robinson,u,v,lookU,lookV);
    parkFurniture.push([u,v,.83]);
    box(robinson,'bench recess stone pad',u,.014,v,2.43,.028,1.66,'parkBrick');
  }

  const [fu,fv]=fountain;
  parkRing('octagonal fountain plaza inlaid stone',fu,fv,6.62,10.42,.055,'parkBrick');
  parkRing('fountain coping ring',fu,fv,6.4,6.81,.37,'ivory');
  parkTrim(ellipse(fu,fv,10.48,10.48,48),parkQuads,.18,.060,.024);
  add(robinson,B.MeshBuilder.CreateCylinder('sculpted fountain outer base',{
    height:.352,diameter:13.44,tessellation:48
  },scene),fu,.174,fv,'stone');
  surface(robinson,'animated central fountain surface',ellipse(fu,fv,6.47,6.47),.357,'parkWater');
  cylinder(robinson,'stepped fountain pediment',fu,.56,fv,2.56,.44,'parkBrick',2.24);
  cylinder(robinson,'molded fountain column',fu,1.39,fv,.92,1.42,'limestone',.64);
  cylinder(robinson,'lower scalloped bowl',fu,2.26,fv,3.74,.40,'bronzeStatue',3.94);
  cylinder(robinson,'upper tier stem',fu,2.70,fv,.68,.61,'ivory',.54);
  cylinder(robinson,'cast bronze crown bowl',fu,3.11,fv,1.77,.33,'bronzeStatue',2.23);
  cylinder(robinson,'fountain crown finial',fu,3.56,fv,.32,.63,'bronzeStatue',.085);
  const fountainDrops=[];
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6,dx=Math.cos(a),dz=Math.sin(a),start=[fu+5.66*dx,.45,fv+5.66*dz];
    cylinder(robinson,'fountain nozzle',start[0],.40,start[2],.17,.16,'bronzeStatue',.11);
    const points=Array.from({length:13},(_,i)=>{
      const t=i/12;
      return new B.Vector3(toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz)[0],
        .454+Math.sin(t*Math.PI)*1.16,toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz)[1]);
    });
    const jet=B.MeshBuilder.CreateTube('curved fountain jet',{path:points,radius:.025,tessellation:5},scene);
    add(robinson,jet,-86,0,657.4,'streamWater');
    for(let i=0;i<2;i++){
      const drop=add(robinson,B.MeshBuilder.CreateSphere('traveling fountain droplets',{diameter:.075,segments:3},scene),
        ...start,'streamWater',false);
      fountainDrops.push({drop,start,dx,dz,phase:n*.21+i*.49});
    }
  }

  const pondBank=ellipse(pond.u,pond.v,pond.rx+1.02,pond.rz+1.02,54);
  surface(robinson,'reflection pond stone shoreline',pondBank,.047,'parkBrick');
  surface(robinson,'reflection pond water',ellipse(pond.u,pond.v,pond.rx,pond.rz,54),.060,'parkWater');
  parkTrim(pondBank,parkQuads.concat([parkPavedDestinations[4]]),.19,.089,.141);
  // Keep the original RNG sequence for unrelated city geometry.
  for(let i=0;i<30;i++){const a=i*2.4;if(Math.abs(pond.rz*Math.sin(a)*(1-.32/pond.rz))>=2.4)random();}
  for(let i=0;i<19;i++){const a=2.399*i,r=.38+(i%4)*.13;if(Math.abs(Math.sin(a)*pond.rz*r)>=2&&i%3===0)for(let j=0;j<5;j++)random();}
  // Natural clusters, no angular rock bases or rigid square reed blocks.
  for(let i=0;i<12;i++){
    const a=i*2.399, u=pond.u+(pond.rx-.48)*Math.cos(a),v=pond.v+(pond.rz-.5)*Math.sin(a);
    if(Math.abs(v-pond.v)<2.35)continue;
    for(let k=0;k<4;k++){
      const x=u+Math.sin(i+k*1.7)*.20,z=v+Math.cos(i+k*1.7)*.20,h=.28+(k%3)*.10;
      beam(robinson,'slender curved aquatic stem',[x,.069,z],[x+.08,h,z+.07],.025,.025,'gardenVine');
      organicLeaf(robinson,'tapered aquatic leaf',x+.045,h*.61,z,.34,.085,a+k,'lilyGreen',-1.02);
    }
  }
  for(let i=0;i<40;i++){
    const a=i*2.399963,r=.25+.69*((i*17%41)/40);
    const u=pond.u+Math.cos(a)*pond.rx*r,v=pond.v+Math.sin(a)*pond.rz*r;
    if(Math.abs(v-pond.v)<pondBridge.halfWidth+.55)continue;
    const radius=.29+(i%5)*.057;
    sculptedLily(robinson,u,v,.083,radius,a,['lilyGreen','lilyLight','lilyDeep'][i%3],i%4===0?1+(Math.floor(i/4)%2):0);
  }
  for(let i=0;i<12;i++)makeFish(robinson,pond.u,pond.v,3.4+(i%3)*1.75,4.4+(i%3)*1.65,.060,
    i*2.399,.74+(i%4)*.12,['koiOrange','koiWhite','koiRed','koiBlack'][i%4]);
  for(let i=0;i<6;i++)makeFish(robinson,fu,fv,2.55+(i%3)*1.05,2.55+(i%3)*1.05,.357,
    i*2.399,.60+(i%3)*.08,['koiOrange','koiWhite','koiRed'][i%3]);
  function parkBridgeHeight(u){
    const t=Math.max(0,Math.min(1,(u-pondBridge.west)/(pondBridge.east-pondBridge.west)));
    return .042+Math.sin(Math.PI*t)*1.12;
  }
  for(let i=0;i<30;i++){
    const a=pondBridge.west+i*(pondBridge.east-pondBridge.west)/30;
    const b=a+(pondBridge.east-pondBridge.west)/30,center=(a+b)/2,h=parkBridgeHeight(center);
    const step=box(robinson,'arched footbridge wearing course',center,h-.13,pond.v,(b-a)+.038,.26,
      pondBridge.halfWidth*2,'cobbles');
    step.rotation.z=-Math.atan2(parkBridgeHeight(b)-parkBridgeHeight(a),b-a);
    for(const side of [-1,1]){
      const z=pond.v+side*pondBridge.halfWidth;
      beam(robinson,'curved iron bridge handrail',[a,parkBridgeHeight(a)+.83,z],[b,parkBridgeHeight(b)+.83,z],.11,.092,'fence');
      beam(robinson,'bridge stone edge course',[a,parkBridgeHeight(a)+.075,z],[b,parkBridgeHeight(b)+.075,z],.21,.17,'stone');
      if(i%2===0)box(robinson,'bridge iron baluster',center,h+.43,z,.062,.82,.077,'metal');
    }
  }

  const {u:gu,v:gv,w:gw,d:gd}=greenhouse, gx=gw/2,gz=gd/2;
  box(robinson,'conservatory tiled foundation',gu,.035,gv,gw+.22,.086,gd+.22,'tile');
  for(const k of [-1,1]){
    box(robinson,'conservatory masonry dwarf wall',gu+k*gx,.43,gv,.38,.86,gd,'parkBrick');
    const pane=box(robinson,'conservatory sage glass side wall',gu+k*gx,2.48,gv,.039,3.26,gd,'conservatoryGlass');
    pane.material.needDepthPrePass=false;
    for(let t=-gz;t<=gz+.01;t+=2.5){
      const z=gv+t,u=gu+k*gx;
      box(robinson,'decorative cast-iron conservatory column',u,2.27,z,.165,4.56,.165,'metal');
      box(robinson,'conservatory column stone base',u,.22,z,.39,.44,.40,'stone');
      beam(robinson,'arched pitched conservatory roof rib',[u,4.22,z],[gu,6.78,z],.145,.145,'metal');
      if(t<gz)for(const level of [1.15,2.59,3.70]){
        beam(robinson,'window sash mullion',[u,level,z],[u,level,Math.min(gv+gz,z+2.5)],.072,.069,'fence');
      }
    }
    const roof=box(robinson,'glazed Gothic roof panel',gu+k*gx*.5,5.50,gv,Math.hypot(gx,2.56),.037,gd,'conservatoryGlass');
    roof.rotation.z=k*Math.atan2(2.56,gx);
    for(const t of [-gz+.03,gz-.03]){
      box(robinson,'conservatory fixed entry glazing',gu+k*(gx+1.82)/2,1.99,gv+t,gx-1.82,3.98,.040,'conservatoryGlass');
      box(robinson,'conservatory upright door surround',gu+k*1.79,1.64,gv+t,.20,3.29,.25,'metal');
      beam(robinson,'arched doorway crown',[gu+k*1.78,3.18,gv+t],[gu,4.10,gv+t],.20,.20,'metal');
    }
    for(let i=0;i<5;i++){
      const u=gu+k*4.65,v=gv-7.0+i*3.48;
      cylinder(robinson,'ceramic conservatory urn',u,.50,v,1.15,.88,'parkBrick',1.41);
      if(i===1||i===3){
        streetTree(robinson,u,v,.58,.87);
      }else{
        shrub(robinson,u,v,1.26,.91,i%2===0);
        for(let j=0;j<7;j++){
          const a=j*2.4,dx=Math.cos(a)*.46,dz=Math.sin(a)*.47;
          const y=1.35+(j%4)*.102;
          beam(robinson,'conservatory flower stalk',[u,.90,v],[u+dx,y,v+dz],.022,.026,'leafDark');
          modeledFlower(robinson,u+dx,y-.065,v+dz,.12,.12,j%3,j);
        }
      }
      parkFurniture.push([u,v,.64]);
    }
    box(robinson,'conservatory string course',gu+k*gx,4.18,gv,.23,.16,gd+.21,'metal');
  }
  box(robinson,'oxidized copper conservatory ridge',gu,6.81,gv,.145,.21,gd+.26,'copperRoof');
  sign(robinson,'BOTANICAL CONSERVATORY',gu,4.17,gv+gz+.15,5.44,.48,'south','#cbe7cb');
  sign(robinson,'BOTANICAL CONSERVATORY',gu,4.17,gv-gz-.15,5.44,.48,'north','#cbe7cb');

  const stageOuter=ellipse(stage.u,stage.v,stage.r,stage.r,8,Math.PI/8);
  surface(robinson,'performance plaza flagstones',parkStageOutline,.043,'parkBrick');
  surface(robinson,'bandstand timber floor',stageOuter,.402,'timber');
  const oct=B.MeshBuilder.CreateCylinder('octagonal bandshell raised platform',{
    diameter:stage.r*2,height:.388,tessellation:8
  },scene);
  add(robinson,oct,stage.u,.194,stage.v,'stone').rotation.y=Math.PI/8;
  for(let i=0;i<3;i++){
    box(robinson,'broad performance pavilion stair tread',stage.u,.061+i*.066,stage.v-4.38+i*.33,3.25,.122+i*.13,.38,'limestone');
  }
  for(let i=0;i<8;i++){
    const [u,v]=stageOuter[i];
    cylinder(robinson,'cast iron pavilion column',u,2.26,v,.20,3.72,'metal',.136);
    cylinder(robinson,'stone column shoe',u,.57,v,.41,.32,'ivory',.34);
    cylinder(robinson,'brass pavilion capital',u,4.01,v,.33,.27,'brass',.47);
    parkFurniture.push([u,v,.18]);
    const [a,b]=stageOuter[(i+1)%8];
    beam(robinson,'ornamental fascia below copper roof',[u,4.06,v],[a,4.06,b],.22,.32,'copperRoof');
  }
  const roof=add(robinson,B.MeshBuilder.CreateCylinder('standing seam octagonal copper pavilion roof',{
    diameterBottom:8.98,diameterTop:.29,height:2.35,tessellation:8
  },scene),stage.u,5.32,stage.v,'copperRoof');
  roof.rotation.y=Math.PI/8;
  cylinder(robinson,'pavilion bronze roof apex finial',stage.u,6.65,stage.v,.24,.67,'brass',.075);
  for(const [u,v] of ellipse(stage.u,stage.v,4.45,4.45,8,Math.PI/8)){
    beam(robinson,'hand-seamed copper roof rib',[u,4.17,v],[stage.u,6.50,stage.v],.081,.081,'oxidized');
  }
  cylinder(robinson,'suspended bandstand lamp',stage.u,3.85,stage.v,.54,.30,'amber',.36);

  const grove=[[330.25,550.95,1.22],[337.15,555.9,1.28],[343.9,547.6,.98],[350.7,554.8,1.11],
    [330.4,564.4,1.0],[333.2,575.1,1.13],[339.4,577.8,1.20],[347.1,578.0,.97],
    [332.2,608.6,1.18],[344.4,613.1,1.32],[351.2,608.9,.95],[363.4,610.9,1.26],
    [380.7,610.0,1.17],[381.2,593.1,.88],[381.2,578.0,.98],[380.3,562.2,1.04],[380.3,546.1,1.02],
    [379.0,527.35,1.05],[355.65,537.0,.93]];
  for(const [u,v,s] of grove){
    streetTree(robinson,u,v,s);
    parkFurniture.push([u,v,.22]);
  }
  for(const [u,v] of [[331.3,548],[335.6,549],[344,548],[358.2,547],[373.2,552],[380.8,548],
    [381.4,571.5],[380.1,583.0],[376.8,612.1],[363.9,613],[348.6,613.7],[333.3,605.1],[333.2,578.9]]){
    for(let j=0;j<5;j++){
      const x=u+(j-2)*.66,z=v+Math.sin(j*1.41)*.28;
      shrub(robinson,x,z,.72,.02,j===2);
      if(j%2===0)for(let k=0;k<3;k++)modeledFlower(robinson,x+(k-1)*.15,.25,z+.22,.40+k*.065,.13,(j+k)%5,u+k);
    }
  }
  for(const [u,v] of [[359.2,611.7],[351.6,596.6],[360.7,581.9],[368.7,572.2],[342.7,572.6],
    [332.5,567.9],[370.65,520.2],[371.5,546.3],[371.9,586.5],[378.6,603.7]])lamp(robinson,u,v);
  finish(robinson);

  function parkHeight(u,v){
    if(u>=pondBridge.west&&u<=pondBridge.east&&Math.abs(v-pond.v)<pondBridge.halfWidth)return parkBridgeHeight(u);
    const front=stage.v-4.59,back=stage.v-3.60;
    if(Math.abs(u-stage.u)<1.64&&v>front&&v<back)return .402*Math.min(1,(v-front)/(back-front));
    if(inside(u,v,stageOuter))return .402;
    if(Math.abs(u-gu)<gx&&Math.abs(v-gv)<gz)return .078;
    return null;
  }
  function parkWalkBlocked(u,v,radius,y=0,air=false){
    if(!parkContains(u,v)&&!(u>326&&u<385&&v>515&&v<616))return false;
    if((!air||y<1.53)&&parkFences.some(([a,b])=>distance(u,v,a,b)<radius+.095))return true;
    if(parkFurniture.some(([a,b,r])=>Math.hypot(u-a,v-b)<radius+r))return true;
    if(Math.hypot(u-fu,v-fv)<6.71+radius)return true;
    const onBridge=u>pondBridge.west&&u<pondBridge.east&&Math.abs(v-pond.v)<pondBridge.halfWidth-radius;
    if(!onBridge&&Math.hypot((u-pond.u)/(pond.rx+radius),(v-pond.v)/(pond.rz+radius))<1)return true;
    if(Math.abs(v-gv)<gz+radius&&Math.abs(Math.abs(u-gu)-gx)<radius+.20)return true;
    return Math.abs(u-gu)<gx+radius&&Math.abs(u-gu)>1.69-radius&&Math.abs(Math.abs(v-gv)-gz)<radius+.10;
  }
  function animatePark(u,v){
    const visible=Math.hypot(u-fu,v-fv)<285&&!underground;
    if(robinson.root.isEnabled(false)!==visible)robinson.root.setEnabled(visible);
    if(!visible||Math.hypot(u-fu,v-fv)>95)return;
    pondTexture.uOffset=(elapsed*.014)%1;
    pondTexture.vOffset=(elapsed*.008)%1;
    for(const fish of robinson.fish||[])poseFish(fish,elapsed);
    for(const {drop,start,dx,dz,phase} of fountainDrops){
      const t=(elapsed*.71+phase)%1;
      const [x,z]=toWorld(start[0]-2.53*t*dx,start[2]-2.53*t*dz);
      drop.position.set(x,.454+Math.sin(t*Math.PI)*1.16,z);
    }
  }

  const bridgeProps=group('Storage causeway lighting');
  for(const [u,v] of [[-18,653],[0,641],[19,655],[38,642],[57,659],[76,645],[96,660]]){
    lamp(bridgeProps,u,v,true);
  }
  sign(bridgeProps,'GOTHAM HARBOR',-4,3.2,653.75,4.25,.61,'west','#bee3dc','post');
  sign(bridgeProps,'THE GATES',67,3.2,644.9,4.05,.61,'east','#ffd081','post');
  finish(bridgeProps);

  const parkingGarage=group('Finger Avenue municipal parking garage');
  const ceilingMaterial=new B.StandardMaterial('Garage soffit with bounced light',scene);
  ceilingMaterial.diffuseColor.copyFrom(materials.concrete.diffuseColor);
  ceilingMaterial.diffuseTexture=materials.concrete.diffuseTexture;
  ceilingMaterial.bumpTexture=materials.concrete.bumpTexture;
  ceilingMaterial.emissiveColor.set(.102,.098,.102);
  materials.soffit=ceilingMaterial;
  const garageObstacles=[],garageFloors=[],garageRamps=[];
  const gl=garageSite.u,gr=gl+garageSite.width,gn=garageSite.v,gs=gn+garageSite.depth;
  const garageBase=.022,deck=garageSite.step,e1=garageBase+deck,e2=garageBase+2*deck;
  const entrance=[220.1,233.35];
  const rampEnds=[665.45,682.4],rampA=[241.6,249.25],rampB=[251.85,259.6];
  const garageArea=(u,v,r=0)=>u>gl-r&&u<gr+r&&v>gn-r&&v<gs+r;
  function barrier(name,a,b,c,d,bottom,top,mat){
    const finish=materials.harborBrick&&/reinforced parking perimeter|street-facing safety parapet/.test(name)?'harborBrick':mat;
    box(parkingGarage,name,(a+b)/2,(bottom+top)/2,(c+d)/2,b-a,top-bottom,d-c,finish);
    garageObstacles.push({u:a,v:c,w:b-a,d:d-c,bottom,top});
  }
  function parkingFloor(a,b,c,d,y,color){
    garageFloors.push({a,b,c,d,y});
    box(parkingGarage,'parking slab and soffit',(a+b)/2,y-.14,(c+d)/2,b-a,.28,d-c,color);
  }
  function floorAcross(c,d,y,openings){
    let edge=gl+.19;
    for(const [a,b] of openings){
      parkingFloor(edge,a,c,d,y,'soffit');
      edge=b;
    }
    parkingFloor(edge,gr-.19,c,d,y,'soffit');
  }
  for(const [floor,y] of [[1,garageBase],[2,e1],[3,e2]]){
    const gaps=floor===1?[rampA]:floor===2?[rampA,rampB]:[rampB];
    floorAcross(gn,rampEnds[0],y,[]);
    floorAcross(rampEnds[0],rampEnds[1],y,gaps);
    floorAcross(rampEnds[1],gs,y,[]);
    const color=['green','amber','cold'][floor-1];
    for(const [a,b,c,d] of [[gl,gl+.30,gn,gs],[gr-.30,gr,gn,gs],[gl,gr,gs-.30,gs]]){
      barrier('reinforced parking perimeter',a,b,c,d,y-.26,y+.98,'concrete');
      box(parkingGarage,'steel parapet coping',(a+b)/2,y+1.04,(c+d)/2,b-a+.06,.09,d-c+.06,'metal');
    }
    if(floor===1){
      barrier('entrance return wall',gl,entrance[0],gn,gn+.27,y,y+2.80,'stone');
      barrier('entrance return wall',entrance[1],gr,gn,gn+.27,y,y+2.80,'stone');
    }else barrier('street-facing safety parapet',gl,gr,gn,gn+.27,y-.17,y+1.02,'concrete');
    for(const u of [gl+.45,235.9,gr-.45]){
      for(const v of [gn+.39,gs-.55]){
        barrier('board-formed structural column',u-.36,u+.36,v-.38,v+.38,y-.08,y+(floor===3?1.12:3.25),'concrete');
        box(parkingGarage,'column impact jacket',u,y+.46,v,.78,.9,.81,color);
      }
    }
    for(const side of [-1,1]){
      const u=side<0?gl+.145:gr-.145;
      for(let v=gn+2;v<gs-1;v+=2.45){
        // Upper stories remain visibly open through the steel sunshade.
        if(floor<3)box(parkingGarage,'open side fin at parking bay',u,y+2.06,v,.36,2.08,.125,'metal');
      }
    }
    for(let v=667.1;v<682.8;v+=2.65){
      const u=gl+3.22;
      box(parkingGarage,'painted parking stall divider',u,y+.009,v,5.7,.012,.095,'paint');
      box(parkingGarage,'reflective rubber wheel stop',gl+1.28,y+.097,v+.78,.18,.19,1.36,'metal');
      box(parkingGarage,'yellow wheel stop cap',gl+1.28,y+.203,v+.78,.15,.022,1.19,'yellowPaint');
    }
    if(floor<3){
      for(const u of [226.0,239.1]){
        for(const v of [661.5,671.8,685.6]){
          box(parkingGarage,'caged ceiling luminaire',u,y+3.018,v,1.67,.098,.264,'metal');
          box(parkingGarage,'warm parking light diffuser',u,y+2.95,v,1.44,.062,.153,'white');
          const wash=box(parkingGarage,'soft light spill on garage floor',u,y+.018,v,3.6,.004,4.3,'lightPatch');
          wash.rotation.y=.1;
        }
      }
    }
    for(const v of [664.1,670.9,678.0,684.5]){
      const head=v+1.17;
      box(parkingGarage,'floor directional lane stripe',233.1,y+.014,v,.13,.012,1.88,'paint');
      for(const side of [-1,1])beam(parkingGarage,'painted driving arrow wing',
        [233.1+side*.38,y+.021,head-.45],[233.1,y+.021,head],.107,.011,'paint');
    }
    for(let k=0;k<8;k++){
      box(parkingGarage,'walkway paint at parking entrance',235.4+k*.30,y+.017,gn+1.77,.142,.012,.91,color);
    }
    for(const v of [659.6,687.8]){
      box(parkingGarage,'traffic flow stripe',238.2,y+.009,v,.15,.014,2.21,color);
    }
    sign(parkingGarage,'LEVEL '+floor,gl+5.0,y+2.41,gs-.46,4.15,.64,'north');
    sign(parkingGarage,floor===3?'ROOF PARKING':'PARKING  ·  LEVEL '+floor,246.0,y+(floor===3?.68:2.52),gn-.19,
      9.0,.64,'north','#cce9eb');
  }
  function garageRamp(bounds,from,to){
    const [a,b]=bounds,[c,d]=rampEnds;
    const height=v=>from+(to-from)*(v-c)/(d-c);
    garageRamps.push({a,b,c,d,height});
    const slab=box(parkingGarage,'ribbed inclined reinforced ramp',(a+b)/2,(from+to)/2-.13,(c+d)/2,
      b-a,.26,Math.hypot(to-from,d-c),'concrete');
    slab.rotation.x=-Math.atan2(to-from,d-c);
    for(const side of [a,b]){
      beam(parkingGarage,'ramp crash rail',[side,from+.63,c],[side,to+.63,d],.14,.16,'metal');
      for(let v=c+.48;v<d;v+=2.22){
        box(parkingGarage,'ramp perimeter post',side,height(v)+.37,v,.14,.73,.14,'metal');
      }
    }
    for(let v=c+1;v<d;v+=1.28){
      const groove=box(parkingGarage,'molded ramp traction channel',(a+b)/2,height(v)+.016,v,b-a-.45,.011,.10,'grit');
      groove.rotation.x=slab.rotation.x;
    }
    for(let v=c+1.2;v<d-1;v+=4.25){
      const k=from<to?1:-1,u=(a+b)/2;
      for(const face of [-1,1])beam(parkingGarage,'retroreflective incline direction chevron',
        [u+face*.67,height(v-k*.50)+.024,v-k*.50],[u,height(v+k*.26)+.024,v+k*.26],.097,.018,'paint');
    }
  }
  garageRamp(rampA,garageBase,e1);
  garageRamp(rampB,e2,e1);
  for(const [left,right,y] of [[...rampA,e1],[...rampB,e1],[...rampB,e2]]){
    for(const u of [left,right]){
      beam(parkingGarage,'ramp opening edge guard',[u,y+.68,rampEnds[0]],[u,y+.68,rampEnds[1]],.12,.13,'metal');
    }
  }
  for(const [u,v,y,color] of [[222.4,672.3,garageBase,'terracotta'],[222.4,680.2,e1,'blueSteel'],
    [222.4,674.9,e2,'ivory'],[222.4,677.4,e2,'zinc']]){
    const display=group('parked garage car',parkingGarage.root);
    streetVehicle(display,-86,657.4,'car',color);
    finish(display);
    const [x,z]=toWorld(u,v);
    display.root.position.set(x,y,z);
    display.root.rotation.y=Math.PI/2;
    garageObstacles.push({u:u-2.32,v:v-.99,w:4.64,d:1.98,bottom:y,top:y+1.65});
  }
  for(const side of [-1,1]){
    const u=garageSite.entry+side*4.82;
    cylinder(parkingGarage,'bollard at driveway',u,.52,gn-.63,.17,1.04,'yellowPaint');
  }
  box(parkingGarage,'roll-up gate beam and clearance indicator',garageSite.entry,2.92,gn-.08,12.98,.28,.5,'metal');
  sign(parkingGarage,'FINGER AVENUE  ·  MUNICIPAL PARKING',garageSite.entry+5.8,3.61,gn-.30,22.4,.82,'north','#fce1a8');
  sign(parkingGarage,'ENTRANCE  ·  2.7 M',garageSite.entry,2.885,gn-.368,7.7,.25,'north','#fce1a8');
  for(const u of [235.0,259.95]){
    box(parkingGarage,'vertical parking sign blade',u,4.27,gn-.61,1.31,2.2,.35,'metal');
    sign(parkingGarage,'P',u,4.29,gn-.823,1.08,1.78,'north','#86d3ec');
  }
  finish(parkingGarage);

  function garageHeight(u,v,y=0){
    if(!garageArea(u,v))return parkHeight(u,v)??pavementHeight(u,v);
    let best=Infinity,chosen=garageBase;
    for(const p of garageFloors){
      if(u<p.a-.005||u>p.b+.005||v<p.c-.005||v>p.d+.005)continue;
      const d=Math.abs(y-p.y);
      if(d<best){best=d;chosen=p.y;}
    }
    for(const p of garageRamps){
      if(u<p.a||u>p.b||v<p.c||v>p.d)continue;
      const top=p.height(v),d=Math.abs(y-top);
      if(d<=best){best=d;chosen=top;}
    }
    return chosen;
  }
  function garageWall(u,v,r,y){
    if(!garageArea(u,v,r))return false;
    if(u<gl+.19+r||u>gr-.19-r||v>gs-.19-r)return true;
    if(v<gn+r&&!(u>entrance[0]+r&&u<entrance[1]-r&&y<.3))return true;
    return garageObstacles.some(b=>y+.42<b.top&&y+.24>=b.bottom&&
      u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r);
  }
  function parkingStatus(u,v,y,threshold){
    const height=garageHeight(u,v,y);
    return Math.abs(y-height)<=threshold?height:null;
  }

  const alleyCourts=[];
  function planAlleyCourts(){
    for(const [index,b] of buildings.entries()){
      if(b.u<102||b.u>904||b.v<286||b.v>912||b.kind==='asylum')continue;
      const f=b.plan,kind=index%4;
      const candidates=[
        [f.pos(0,-f.depth/2-4.4),f.d],
        [f.pos(-f.span/2-4.45,-f.depth*.19),f.side],
        [f.pos(f.span/2+4.45,-f.depth*.16),f.side]
      ];
      for(const [[u,v],axis] of candidates){
        const w=axis[0]?6.25:7.8,d=axis[0]?7.8:6.25;
        const rect={u:u-w/2,v:v-d/2,w,d};
        const corners=[[rect.u,rect.v],[rect.u+w,rect.v],[rect.u,rect.v+d],[rect.u+w,rect.v+d]];
        if(corners.some(([x,z])=>!land(x,z,1.55)||streetEdge(x,z)<3.34||parkContains(x,z)||garageArea(x,z,3)))continue;
        if(buildings.some(other=>overlap(rect,other,other===b?.16:1.35)))continue;
        if(parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},2.2)))continue;
        if(alleyCourts.some(c=>Math.hypot(c.u-u,c.v-v)<14.5||overlap(rect,c.rect,2)))continue;
        if(parked.some(p=>overlap(rect,parkingBounds(p),1.3)))continue;
        const doorClear=buildings.every(other=>Math.hypot(other.plan.door[0]-u,other.plan.door[1]-v)>6.2);
        if(!doorClear)continue;
        const item={u,v,w,d,rect,kind,blockers:[]};
        const hard=(x,z,w,d)=>item.blockers.push({u:x-w/2,v:z-d/2,w,d});
        if(kind===0){hard(u-.92,v+.83,1.15,1.25);hard(u+1.25,v+.83,1.15,1.25);}
        if(kind===1){hard(u+1.25,v+.42,1.72,2.44);hard(u-1.48,v+1.65,1.57,1.11);}
        if(kind===2){hard(u-1.63,v,1.26,3.19);hard(u+1.63,v,1.26,3.19);}
        if(kind===3){hard(u-.84,v,1.35,1.35);hard(u+1.40,v+1.24,1.30,.88);}
        alleyCourts.push(item);break;
      }
    }
  }
  // Expand existing garden sites only where their surrounding city geometry allows it.
  function gardenDimensions(c){
    const bw=Math.min(3.25,(c.w-2.4)/2),bd=Math.min(c.d-1.8,8.5),offset=.94+bw/2;
    return {bw,bd,offset};
  }
  function expandGardenCourts(){
    for(const c of alleyCourts.filter(c=>c.kind===2)){
      for(const [w,d] of [[Math.max(c.w,12),Math.max(c.d,13)],[Math.max(c.w,9.4),Math.max(c.d,10.8)],
        [Math.max(c.w,7.8),Math.max(c.d,9.5)],[c.w,c.d]]){
        const rect={u:c.u-w/2,v:c.v-d/2,w,d};
        const samples=[];
        for(let x=0;x<=4;x++)for(let z=0;z<=4;z++)samples.push([rect.u+w*x/4,rect.v+d*z/4]);
        if(samples.some(([x,z])=>!land(x,z,1.55)||streetEdge(x,z)<3.34||parkContains(x,z)||garageArea(x,z,3)))continue;
        if(buildings.some(b=>overlap(rect,b,.36))||parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},2.2))
          ||alleyCourts.some(o=>o!==c&&overlap(rect,o.rect,1.6))||parked.some(p=>overlap(rect,parkingBounds(p),1.3)))continue;
        c.w=w;c.d=d;c.rect=rect;break;
      }
      const {bw,bd,offset}=gardenDimensions(c);
      c.blockers=[-1,1].map(side=>({u:c.u+side*offset-bw/2,v:c.v-bd/2,w:bw,d:bd}));
      for(const side of [-1,1])c.blockers.push({u:c.u+side*offset-.13,v:c.v-c.d/2+.47,w:.26,d:.26});
    }
  }
  function gardenVine(g,u,v,height,seed){
    const stem=[];
    for(let i=0;i<=9;i++){
      const t=i/9,a=t*Math.PI*3.7+seed;
      stem.push([u+Math.sin(a)*.15,.50+t*height,v+Math.cos(a)*.13]);
    }
    for(let i=1;i<stem.length;i++){
      beam(g,'twisting climbing vine',stem[i-1],stem[i],.052,.052,'gardenVine');
      const [x,y,z]=stem[i],a=i*2.4+seed;
      for(const k of [-1,1])organicLeaf(g,'pointed sculpted climbing leaf',x+k*.14,y,z,.42+(i%3)*.08,.20,a+k*.8,
        i%3?'gardenLeaf':'gardenYoung',-.32);
      if(i%3===1){
        modeledTomato(g,x+.15,y-.10,z,.078,i%2?'tomatoRed':'tomatoGreen',seed+i);
      }
    }
  }
  function gardenPlot(g,x,v,bw,bd,side){
    // Hollow stacked cedar planks with real caps, recessed soil, corner joints and planted rows.
    box(g,'recessed fertile garden soil',x,.37,v,bw-.15,.18,bd-.15,'gardenSoil');
    for(const k of [-1,1]){
      for(let row=0;row<2;row++){
        box(g,'raised garden cedar long board',x+k*(bw/2-.075),.14+row*.24,v,.15,.235,bd,'timber');
        box(g,'raised garden cedar end board',x,.14+row*.24,v+k*(bd/2-.075),bw-.18,.235,.15,'timber');
      }
      box(g,'rounded cedar planter cap',x+k*(bw/2-.075),.49,v,.22,.08,bd+.03,'brownstone');
      box(g,'planter end cap',x,.49,v+k*(bd/2-.075),bw-.20,.08,.22,'brownstone');
      for(const end of [-1,1])box(g,'cedar corner joinery',x+k*(bw/2-.12),.28,v+end*(bd/2-.12),.21,.56,.21,'timber');
    }
    // A tall timber-and-iron trellis sits wholly within the bed footprint.
    const tx=x+side*(bw/2-.28),span=bd-.58;
    for(const end of [-1,1]){
      box(g,'tall garden trellis upright',tx,1.63,v+end*span/2,.15,3.26,.15,'timber');
      box(g,'trellis post cap',tx,3.29,v+end*span/2,.25,.12,.25,'brass');
    }
    for(let j=0;j<4;j++)box(g,'trellis horizontal lattice',tx,.86+j*.67,v,.075,.075,span,'timber');
    const count=Math.max(3,Math.floor(span/.83));
    for(let i=0;i<count;i++){
      const z=v-span*.42+i*span*.84/(count-1);
      box(g,'trellis slender vertical lattice',tx,1.98,z,.055,2.55,.055,'fence');
      gardenVine(g,tx-side*.08,z,2.57,i*1.73+side);
    }
    for(let i=0;i<Math.floor(bd/.64);i++){
      const z=v-bd/2+.39+i*.64;
      const cx=x-side*bw*.20;
      if(side===-1){
        const q=plantBatch();
        for(let ring=0;ring<3;ring++)for(let j=0;j<6;j++){
          const a=j*Math.PI/3+ring*.48+i*.41,rr=.085+ring*.045;
          plantLeaf(q,Math.cos(a)*rr,.05+(2-ring)*.045,Math.sin(a)*rr,a,.12+ring*.075,.16+ring*.025,0,0);
        }
        add(g,coloredPlantMesh('layered cabbage rosette',q,g.root),cx,.46,z,'floraMixed');
      }else{
        const h=.42+(i%3)*.11;
        beam(g,'tomato plant stalk',[cx,.46,z],[cx,.46+h,z],.035,.035,'gardenVine');
        for(let j=0;j<5;j++){
          const a=j*2.399+i;
          organicLeaf(g,'tomato foliage',cx+Math.sin(a)*.12,.53+j*h/6,z+Math.cos(a)*.12,.34,.15,a,'gardenLeaf',-.25);
        }
        for(let j=0;j<3;j++){
          const a=j*2.1+i;
          modeledTomato(g,cx+Math.sin(a)*.13,.62+j*.07,z+Math.cos(a)*.13,.089,j===2?'tomatoGold':'tomatoRed',a);
        }
      }
    }
  }
  function decorateGarden(g,c){
    const {u,v,w,d}=c,{bw,bd,offset}=gardenDimensions(c);
    box(g,'garden continuous gravel forecourt',u,.009,v,w,.042,d,'parkBrick');
    box(g,'garden central accessible stone walkway',u,.039,v,1.75,.041,d,'cobbles');
    for(const side of [-1,1]){
      const x=u+side*offset;
      gardenPlot(g,x,v,bw,bd,side);
      const edge=u+side*(w/2-.12);
      box(g,'garden low perimeter curb',edge,.091,v,.15,.15,d,'stone');
      for(const end of [-1,1]){
        const z=v+end*(d/2-.39);
        box(g,'garden entry border planter',x,.16,z,Math.min(bw,.95),.31,.47,'brick');
        for(let j=0;j<3;j++){
          const fx=x+(j-1)*.26;
          modeledFlower(g,fx,.31,z,.31+j*.045,.12,(j+2)%5,j);
        }
      }
    }
    // Entrance arch: tall curved overhead canopy, with unobstructed walking clearance.
    const entrance=v-d/2+.60,span=offset*2;
    for(const side of [-1,1]){
      const x=u+side*offset;
      box(g,'garden pergola heavy timber upright',x,1.59,entrance,.19,3.18,.19,'timber');
      gardenVine(g,x,entrance,2.51,side*2.2);
    }
    for(let i=0;i<12;i++){
      const t=i/12,t2=(i+1)/12,x=u-span/2+t*span,z=u-span/2+t2*span;
      const y=3.10+Math.sin(t*Math.PI)*.65,y2=3.10+Math.sin(t2*Math.PI)*.65;
      beam(g,'arched garden entrance pergola',[x,y,entrance],[z,y2,entrance],.19,.21,'timber');
      organicLeaf(g,'overhead climbing vine canopy',x,y+.05,entrance,.49,.26,i*2.4,i%2?'gardenLeaf':'gardenYoung',.22);
    }
    // Water barrel and tools are tucked into the planting footprint, not the walkway.
    const bx=u+offset,bz=v+bd/2-.40;
    cylinder(g,'rainwater collection barrel',bx,.87,bz,.43,.75,'oxidized',.45);
    cylinder(g,'rain barrel rim',bx,1.24,bz,.49,.08,'metal');
    cylinder(g,'rain barrel closed lid',bx,1.29,bz,.45,.055,'timber');
    beam(g,'garden hose spigot',[bx,.82,bz],[bx-.31,.82,bz],.06,.06,'brass');
  }
  // Old Gotham's larger shared courts are surveyed separately from tiny service yards.
  // The existing city layout and building footprints remain unchanged.
  const residentialCourts=[];
  const surveyedCourts=[
    [156,537,34.4,34.4],[462,831,28.4,34.4],[366,678,22.4,22.4],
    [366,534,22.4,28.4],[462,756,28.4,22.4],[192,670.5,16.4,19.4],
    [222,835.5,22.4,19.4],[270,528,16.4,16.4]
  ];
  const courtReserved=[[111,631],[110,684],[143,676],[174,686],[225,695],[300,695],
    [238.4,645],[255.5,655],[242,687],[273,662],[342,607],[372,600],
    [117,645.3],[414,712],[150,511.2],[303,632.7],[417,720],[118,670]];
  function courtFree(x,z,r=.85,streetBuffer=3.05){
    const rect={u:x-r,v:z-r,w:r*2,d:r*2};
    return land(x,z,r)&&streetEdge(x,z)>=streetBuffer&&!garageArea(x,z,3+r)
      &&!parkContains(x,z)&&!parks.some(([u,v,w,d])=>overlap(rect,{u,v,w,d},.7))
      &&!buildings.some(b=>overlap(rect,b,.20))
      &&!parked.some(p=>overlap(rect,parkingBounds(p),.55))
      &&!alleyCourts.some(c=>overlap(rect,c.rect,.4))
      &&!courtReserved.some(([u,v])=>Math.abs(x-u)<r+3&&Math.abs(z-v)<r+3);
  }
  function courtConnectionClear(a,b,width,streetBuffer=2.0){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.max(1,Math.ceil(length/.55));
    for(let i=0;i<=steps;i++){
      const t=i/steps,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
      if(!courtFree(x,z,width*.50,streetBuffer))return false;
    }
    return true;
  }
  function courtLayout(c){
    const {u,v,w,d}=c,hw=w/2,hd=d/2,p=Math.min(4.6,Math.min(hw,hd)*.46),
      loop=1.72,halfWalk=.94,gap=.20;
    const blocks=[],paths=[],beds=[],benches=[],trees=[],lamps=[];
    const path=(x,z,a,b)=>{if(a>.10&&b>.10)paths.push({u:x-a/2,v:z-b/2,w:a,d:b});};
    const hard=(x,z,a,b)=>blocks.push({u:x-a/2,v:z-b/2,w:a,d:b});
    path(u,v,2*p,2*p);
    // Four cross-axis walks meet the central plaza and a continuous rectangular promenade.
    path(u,v-(hd+p)/2,halfWalk*2,hd-p);path(u,v+(hd+p)/2,halfWalk*2,hd-p);
    path(u-(hw+p)/2,v,hw-p,halfWalk*2);path(u+(hw+p)/2,v,hw-p,halfWalk*2);
    for(const sign of [-1,1]){
      path(u,v+sign*(hd-loop/2),w,loop);
      path(u+sign*(hw-loop/2),v,loop,d-2*loop);
    }
    const r=Math.min(2.15,p*.49);
    hard(u,v,r*2,r*2);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      // Keep the central square unobstructed: L-shaped planting surrounds it, not the reverse.
      const near=p+gap,farX=hw-loop-gap,farZ=hd-loop-gap;
      const inner=halfWalk+gap;
      if(farX>inner+1.25&&farZ>near+1.25){
        const bw=farX-inner,bd=farZ-near,x=u+sx*(inner+bw/2),z=v+sz*(near+bd/2);
        beds.push({x,z,w:bw,d:bd});hard(x,z,bw,bd);
      }
      if(farX>near+1.25&&Math.min(near,farZ)>inner+1.25){
        const bw=farX-near,bd=Math.min(near,farZ)-inner,x=u+sx*(near+bw/2),z=v+sz*(inner+bd/2);
        beds.push({x,z,w:bw,d:bd});hard(x,z,bw,bd);
      }
      const bx=u+sx*(p-.64),bz=v+sz*(p-.67);
      benches.push([bx,bz,u,v]);hard(bx,bz,1.65,1.65);
      const tx=u+sx*(hw-loop-.9),tz=v+sz*(hd-loop-.9);
      // Trees stand within the outer beds, not in entrances or on the central path.
      const treeBed=beds.find(b=>Math.abs(tx-b.x)<b.w*.5-.22&&Math.abs(tz-b.z)<b.d*.5-.22);
      if(treeBed)trees.push([tx,tz,Math.min(1.95,1.23+Math.min(w,d)*.019)]);
      else {
        const fallback=beds.filter(b=>(b.x-u)*sx>0&&(b.z-v)*sz>0).sort((a,b)=>b.w*b.d-a.w*a.d)[0];
        if(fallback)trees.push([fallback.x,fallback.z,Math.min(1.68,1.05+Math.min(w,d)*.019)]);
      }
      const lx=u+sx*(hw-loop-.24),lz=v+sz*(hd-loop-.24);
      lamps.push([lx,lz]);hard(lx,lz,.32,.32);
    }
    // In tight courts the central square leaves four green pockets. Fill each deliberately.
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x0=halfWalk+.22,x1=Math.min(p-.15,hw-loop-.22);
      const z0=halfWalk+.22,z1=Math.min(p-.15,hd-loop-.22);
      if(x1<=x0||z1<=z0)continue;
      // These pockets lie within the central plaza, so keep them open for seating.
    }
    c.blockers=blocks;c.paths=paths;c.beds=beds;c.benches=benches;c.trees=trees;c.lamps=lamps;c.fountainRadius=r;
  }
  function planResidentialCourts(){
    for(const [u,v,w,d] of surveyedCourts){
      const rect={u:u-w/2,v:v-d/2,w,d};
      if(buildings.some(b=>overlap(rect,b,1.0))||alleyCourts.some(c=>overlap(rect,c.rect,.50))
        ||residentialCourts.some(c=>overlap(rect,c.rect,4)))continue;
      let safe=true;
      for(let i=0;i<=Math.ceil(w/1.4)&&safe;i++)for(let j=0;j<=Math.ceil(d/1.4)&&safe;j++){
        const x=rect.u+w*i/Math.ceil(w/1.4),z=rect.v+d*j/Math.ceil(d/1.4);
        if(!courtFree(x,z,.08,3.03))safe=false;
      }
      if(!safe)continue;
      const c={u,v,w,d,rect,kind:4,blockers:[],links:[]};courtLayout(c);
      // Axial pedestrian links seek real city sidewalks; never extend onto the asphalt.
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const half=dx?w/2:d/2,a=[u+dx*half,v+dz*half];
        for(let t=.45;t<=38;t+=.45){
          const b=[a[0]+dx*t,a[1]+dz*t];
          if(!courtConnectionClear(a,b,1.72,1.75))break;
          if(streetEdge(...b)<=2.68){c.links.push([a,b]);break;}
        }
      }
      // Connect unobstructed nearby front-door approaches to the perimeter promenade.
      for(const b of buildings){
        const [du,dv]=b.plan.d,door=b.plan.door,a=[door[0]+du*1.45,door[1]+dv*1.45];
        if(Math.hypot(a[0]-u,a[1]-v)>Math.hypot(w,d)*.5+23)continue;
        const q=[Math.max(rect.u,Math.min(rect.u+w,a[0])),Math.max(rect.v,Math.min(rect.v+d,a[1]))];
        const len=Math.hypot(q[0]-a[0],q[1]-a[1]);
        if(len<.25||len>22||(q[0]-a[0])*du+(q[1]-a[1])*dv<-.1)continue;
        if(q[0]>rect.u+.01&&q[0]<rect.u+w-.01&&q[1]>rect.v+.01&&q[1]<rect.v+d-.01)continue;
        if(courtConnectionClear(a,q,1.55,2.8))c.links.push([q,a]);
        if(c.links.length>=8)break;
      }
      residentialCourts.push(c);
    }
  }
  function drawCourtPaths(g,c){
    // A union of convex strips eliminates overlapping tiles at every path junction.
    const shapes=c.paths.map(p=>[[p.u,p.v],[p.u+p.w,p.v],[p.u+p.w,p.v+p.d],[p.u,p.v+p.d]]);
    for(const [a,b] of c.links){
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<.05)continue;
      const ox=-dz/len*.80,oz=dx/len*.80;
      shapes.push([[a[0]+ox,a[1]+oz],[a[0]-ox,a[1]-oz],[b[0]-ox,b[1]-oz],[b[0]+ox,b[1]+oz]]);
    }
    const positions=[],indices=[],normals=[],uvs=[],occupied=[];
    for(const shape of shapes){
      const poly=ccw(shape),bb=bounds(poly);let pieces=[poly];
      for(const prior of occupied){
        if(!overlaps(bb,prior.bb))continue;
        pieces=pieces.flatMap(p=>overlaps(bounds(p),prior.bb)?subtractConvex(p,prior.poly):[p]);
        if(!pieces.length)break;
      }
      for(const p of pieces){
        if(!goodPoly(p))continue;
        const q=ccw(p),base=positions.length/3;
        for(const [u,v] of q){const [x,z]=toWorld(u,v);positions.push(x,.052,z);normals.push(0,1,0);uvs.push(u/2.7,v/2.7);}
        for(let i=1;i<q.length-1;i++)indices.push(base,base+i+1,base+i);
      }
      occupied.push({poly,bb});
    }
    if(indices.length){
      const m=new B.Mesh('continuous Old Gotham courtyard walking paths',scene),data=new B.VertexData();
      Object.assign(data,{positions,indices,normals,uvs});data.applyToMesh(m);
      add(g,m,-86,0,657.4,'cobbles');
    }
  }
  function residentialFountain(g,c){
    const {u,v,fountainRadius:r}=c;
    const round=(name,y,h,diameter,key,top=diameter)=>add(g,B.MeshBuilder.CreateCylinder(name,
      {height:h,diameterBottom:diameter,diameterTop:top,tessellation:28},scene),u,y,v,key);
    round('Gotham courtyard fountain stepped stone base',.10,.20,r*2.18,'stone');
    round('carved circular fountain basin',.27,.35,r*2,'parkBrick');
    round('blue-green fountain water',.453,.028,r*1.78,'parkWater');
    // A true hollow circular coping ring, with alternating shaped rim blocks.
    const outer=ellipse(u,v,r,r,28),inner=ellipse(u,v,r*.87,r*.87,28);
    for(let i=0;i<28;i++){
      const j=(i+1)%28;
      surface(g,'dressed fountain coping',[outer[i],outer[j],inner[j],inner[i]],.565,i%7===0?'ivory':'limestone');
      beam(g,'outer fountain moulding',[outer[i][0],.47,outer[i][1]],[outer[j][0],.47,outer[j][1]],.14,.16,'stone');
    }
    round('fountain pedestal plinth',.55,.22,r*.55,'ivory');
    round('tapered cast bronze fountain column',.94,.65,r*.29,'bronzeStatue',r*.19);
    round('sculpted upper fountain bowl',1.35,.21,r*.85,'bronzeStatue',r*.96);
    round('scalloped upper bowl rim',1.46,.08,r*.98,'brass');
    round('fountain crown finial',1.67,.37,r*.17,'bronzeStatue',r*.05);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3,pts=Array.from({length:10},(_,j)=>{
        const t=j/9,rr=r*(.19+.49*t),[x,z]=toWorld(u+Math.cos(a)*rr,v+Math.sin(a)*rr);
        return new B.Vector3(x,1.44+Math.sin(t*Math.PI)*.16-t*.95,z);
      });
      add(g,B.MeshBuilder.CreateTube('graceful courtyard fountain stream',{path:pts,radius:.024,tessellation:5},scene),-86,0,657.4,'streamWater');
    }
    for(let k=0;k<3;k++)makeFish(g,u,v,r*(.51+k*.09),r*(.51+k*.09),.47,k*2.399,.48,['koiOrange','koiWhite','koiRed'][k]);
  }
  function residentialBed(g,b,index){
    const {x,z,w,d}=b;
    // Real raised soil beds with masonry side walls, caps, flower borders and layered greenery.
    box(g,'large recessed garden soil bed',x,.105,z,w-.23,.20,d-.23,'gardenSoil');
    for(const k of [-1,1]){
      box(g,'garden limestone retaining wall',x+k*(w/2-.09),.17,z,.18,.34,d,'parkBrick');
      box(g,'garden limestone retaining wall',x,.17,z+k*(d/2-.09),w-.36,.34,.18,'parkBrick');
      box(g,'dressed stone garden cap',x+k*(w/2-.09),.35,z,.24,.085,d+.04,'limestone');
      box(g,'dressed stone garden cap',x,.35,z+k*(d/2-.09),w-.40,.085,.24,'limestone');
    }
    // Plant around the edge and leave the tree's center root zone open.
    const rows=Math.max(2,Math.min(8,Math.floor(d/.86))),cols=Math.max(2,Math.min(8,Math.floor(w/.86)));
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      if(i!==0&&i!==cols-1&&j!==0&&j!==rows-1)continue;
      const u=x-w/2+.44+i*(w-.88)/(cols-1),v=z-d/2+.44+j*(d-.88)/(rows-1);
      const n=i*11+j+index*3;
      if(n%3===0){
        for(let k=0;k<3;k++)modeledFlower(g,u+(k-1)*.17,.22,v+Math.sin(k*2.1)*.10,.31+k*.08,.125+(k%2)*.025,(n+k)%5,n+k);
      }else shrub(g,u,v,.52+(n%3)*.10,.22,n%7===0);
    }
    if(w>3.4&&d>3.4)for(const side of [-1,1]){
      const u=x+side*(w*.20);
      for(let j=0;j<3;j++)shrub(g,u,z+(j-1)*d*.21,.73,.22,index%3===0);
    }
  }
  function decorateResidentialCourt(g,c){
    drawCourtPaths(g,c);residentialFountain(g,c);
    for(const [i,b] of c.beds.entries())residentialBed(g,b,i);
    for(const [u,v,scale] of c.trees)streetTree(g,u,v,scale,.22);
    for(const [u,v,x,z] of c.benches)bench(g,u,v,x,z,.055);
    for(const [u,v] of c.lamps)lamp(g,u,v);
    // Bronze litter baskets and entrance nameplates, aligned to the main approach.
    for(const side of [-1,1]){
      const x=c.u+side*(c.w/2-2.1),z=c.v-c.d/2+1.12;
      cylinder(g,'ornamental courtyard litter basket',x,.39,z,.38,.69,'metal',.44);
      cylinder(g,'litter basket rim',x,.76,z,.49,.075,'brass');
    }
  }

  function decorateAlley(g,c){
    const {u,v,w,d,kind}=c;
    if(kind===2){decorateGarden(g,c);return;}
    box(g,'alley court setted apron',u,.013,v,w,.045,d,'cobbles');
    for(const sign of [-1,1]){
      box(g,'court edging stone',u+sign*w/2,.059,v,.14,.10,d,'stone');
      planter(g,u+sign*(w/2-.51),v-d*.38,false,.70);
    }
    if(kind===0){
      for(const x of [u-.92,u+1.25]){
        cylinder(g,'café bistro pedestal',x,.385,v+.83,.115,.77,'metal',.105);
        cylinder(g,'café round hardwood table',x,.81,v+.83,1.07,.15,'timber');
        for(const side of [-1,1]){
          box(g,'café chair seat',x,.43,v+.83+side*.75,.40,.118,.41,'oxidized');
          box(g,'café chair backrest',x,.68,v+.83+side*.92,.42,.52,.073,'fence');
          for(const tip of [-1,1])box(g,'café chair legs',x+tip*.15,.21,v+.83+side*.73,.045,.42,.30,'metal');
        }
      }
      for(const x of [u-w*.40,u+w*.40]){
        cylinder(g,'patio string-light upright',x,1.51,v+d*.35,.12,3.02,'fence');
        cylinder(g,'patio upright foot',x,.128,v+d*.35,.30,.255,'stone');
      }
      for(let n=0;n<9;n++){
        const x=u-w*.40+n*w*.10,y=3-Math.sin(n*Math.PI/8)*.37;
        cylinder(g,'warm alley patio bulb',x,y,v+d*.35,.126,.16,'amber',.087);
        if(n>0)beam(g,'sagging bistro cable',[x-w*.10,3-Math.sin((n-1)*Math.PI/8)*.37,v+d*.35],
          [x,y,v+d*.35],.031,.031,'metal');
      }
    }else if(kind===1){
      for(let row=0;row<3;row++)for(let k=0;k<2;k++){
        const x=u+.84+k*.74,z=v-.41+row*.80;
        box(g,'delivery cage steel frame',x,.37,z,.69,.74,.74,'tin');
        box(g,'stack of wrapped cartons',x,.687,z,.57,.41,.60,k?'brownstone':'cream');
        box(g,'shipping band',x,.908,z,.061,.034,.60,'metal');
      }
      box(g,'alley skip body',u-1.48,.54,v+1.65,1.57,1.04,1.11,'oxidized');
      box(g,'alley skip hinged cap',u-1.48,1.086,v+1.65,1.65,.16,1.18,'metal');
    }else{
      cylinder(g,'checker-table granite foot',u-.84,.36,v,.28,.72,'stone');
      box(g,'checker-table stone slab',u-.84,.776,v,1.23,.14,1.23,'stone');
      for(let x=0;x<8;x++)for(let z=0;z<8;z++){
        box(g,'inlaid court checker square',u-1.325+x*.138,.849,v-.485+z*.138,
          .135,.011,.135,(x+z)%2?'dark':'ivory');
      }
      bench(g,u+1.28,v+1.23,u-.84,v);
      cylinder(g,'courtyard reading lamp',u+w*.36,1.33,v-d*.34,.118,2.66,'fence',.077);
      cylinder(g,'courtyard lamp globe',u+w*.36,2.77,v-d*.34,.216,.239,'amber');
    }
  }

  planAlleyCourts();
  expandGardenCourts();
  planResidentialCourts();

  // Stream a dense, non-colliding living groundcover around the player.
  // Each 24m cell is ONE colored mesh. Only nearby cells bend in the wind.
  const vegetationCells=new Map(),vegetationPool=new Map(),vegetationSize=24;let vegAt=-Infinity,vegU=Infinity,vegV=Infinity;
  function vegetationRand(a,b,k){
    let n=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(k|0,1597334677);
    n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
  }
  function inPlantRect(x,z,p,pad=0){return x>=p.u-pad&&x<=p.u+p.w+pad&&z>=p.v-pad&&z<=p.v+p.d+pad;}
  function vegetationGround(x,z){
    if(waterfrontPathAt(x,z))return false;
    if([gardenGround,signalGround,laughingPier].some(p=>inPlantRect(x,z,p,.38)))return false;
    if(harborDeckAt(x,z)||ridgeAt(x,z)?.dist<7.15||onRidgeTerrace(x,z)||
      (x>748&&x<760.5&&z>444.7&&z<475.3)||
      cutThroughs.some(path=>distance(x,z,path.a,path.b)<path.w*.5+.32))return false;
    if(inside(x,z,manor))return false;
    if(!land(x,z,.32)||onBridge(x,z)||streetEdge(x,z)<3.15||garageArea(x,z,.65))return false;
    if(buildings.some(b=>inPlantRect(x,z,b,.55)))return false;
    if(alleyCourts.some(c=>inPlantRect(x,z,c.rect,.42)))return false;
    if(cityViewpoints.some(p=>Math.abs(x-p.u)<p.width/2+.25&&Math.abs(z-p.v)<p.depth/2+.25))return false;
    if(residentialCourts.some(c=>inPlantRect(x,z,c.rect,.30)||c.links.some(([a,b])=>distance(x,z,a,b)<1.1)))return false;
    if(parkContains(x,z)){
      if(parkPavedDestinations.some(p=>inside(x,z,p.poly)||p.poly.some((a,i)=>distance(x,z,a,p.poly[(i+1)%p.poly.length])<.32)))return false;
      if(parkPaths.some(p=>p.points.slice(1).some((b,i)=>distance(x,z,p.points[i],b)<p.width/2+.38)))return false;
      if(parkFurniture.some(([u,v,r])=>Math.hypot(x-u,z-v)<r+.36))return false;
    }
    for(const p of parks){
      if(p===originalPark||p===botanicalParcel)continue;
      const [u,v,w,d]=p;
      if(inPlantRect(x,z,{u,v,w,d},.1)&&
         (Math.abs(x-(u+w*.52))<1.5||Math.abs(z-(v+d*.55))<1.5||Math.hypot(x-u-w*.53,z-v-d*.55)<6.1))return false;
    }
    if(forecourts.some(f=>Math.abs(x-f.at[0])<f.size[0]/2+.3&&Math.abs(z-f.at[1])<f.size[1]/2+.3))return false;
    if(courtReserved.some(([u,v])=>Math.hypot(x-u,z-v)<3.4))return false;
    if(parked.some(p=>inPlantRect(x,z,parkingBounds(p),.55)))return false;
    if(freightLots.some(([u,v])=>x>u-2&&x<u+8&&z>v-3&&z<v+13))return false;
    for(const b of buildings){
      const [u,v]=b.plan.door,dx=x-u,dz=z-v,along=dx*b.plan.d[0]+dz*b.plan.d[1],across=dx*b.plan.side[0]+dz*b.plan.side[1];
      if(along>-.4&&along<23&&Math.abs(across)<Math.max(1.6,Math.min(3,b.plan.span*.17)))return false;
    }
    return true;
  }
  function shadedGround(x,z){
    if(buildings.some(b=>{const dx=Math.max(b.u-x,0,x-b.u-b.w),dz=Math.max(b.v-z,0,z-b.v-b.d);return Math.hypot(dx,dz)<3.5;}))return true;
    if(grove.some(([u,v,s])=>Math.hypot(x-u,z-v)<s*2.0))return true;
    return parks.some(p=>p!==originalPark&&p!==botanicalParcel&&inPlantRect(x,z,{u:p[0],v:p[1],w:p[2],d:p[3]},0)&&
      Array.from({length:10},(_,i)=>[p[0]+6+(i%5)*(p[2]-12)/4,p[1]+7+Math.floor(i/5)*(p[3]-14)]).some(([u,v])=>Math.hypot(x-u,z-v)<2.2));
  }
  function grassBlade(q,x,z,h,w,a,color,phase){
    const dx=Math.cos(a),dz=Math.sin(a),ox=-dz*w/2,oz=dx*w/2;
    const root=[x,.005,z],middle=[x+dx*h*.12,h*.48,z+dz*h*.12],tip=[x+dx*h*.48,h,z+dz*h*.48];
    plantFace(q,[[root[0]+ox,root[1],root[2]+oz],[root[0]-ox,root[1],root[2]-oz],
      [middle[0]-ox*.66,middle[1],middle[2]-oz*.66],[middle[0]+ox*.66,middle[1],middle[2]+oz*.66]],color,[0,0,h*.24,h*.24],phase);
    plantFace(q,[[middle[0]+ox*.66,middle[1],middle[2]+oz*.66],[middle[0]-ox*.66,middle[1],middle[2]-oz*.66],tip],color.map(c=>c*1.08),[h*.24,h*.24,h],phase);
  }
  function mushroomGeometry(q,x,y,z,h,r,variant){
    const n=10,cap=variant?plantColor.capLight:plantColor.cap;
    const rings=[[y, r*.17,plantColor.stemTan],[y+h*.68,r*.13,plantColor.stemTan],[y+h*.70,r*.83,plantColor.fungus],
      [y+h*.78,r,cap],[y+h*.96,r*.66,cap],[y+h*1.08,r*.045,cap]];
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,[y1,r1]=rings[j],[y2,r2,col]=rings[j+1];
      plantFace(q,[[x+r1*Math.cos(a),y1,z+r1*Math.sin(a)],[x+r1*Math.cos(b),y1,z+r1*Math.sin(b)],
        [x+r2*Math.cos(b),y2,z+r2*Math.sin(b)],[x+r2*Math.cos(a),y2,z+r2*Math.sin(a)]],col);
    }
  }
  function* createVegetationCell(a,b){
    const q=plantBatch(),originU=a*vegetationSize,originV=b*vegetationSize;
    const [wx,wz]=toWorld(originU,originV);
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      if(j%4===0)yield;
      const seed=i*16+j,rr=k=>vegetationRand(a,b,seed*43+k);
      const u=originU+(i+.19+rr(1)*.62)*1.5,v=originV+(j+.19+rr(2)*.62)*1.5;
      if(!vegetationGround(u,v))continue;
      const patch=.5+.5*Math.sin(u*.24+Math.cos(v*.31))*Math.cos(v*.21);
      const count=patch>.40?7:3;
      for(let k=0;k<count;k++){
        const angle=rr(3+k)*Math.PI*2,du=Math.cos(angle)*rr(14+k)*.54,dv=Math.sin(angle)*rr(23+k)*.54;
        if(!vegetationGround(u+du,v+dv))continue;
        const h=.13+rr(31+k)*(.29+patch*.17);
        grassBlade(q,-(u+du-originU),v+dv-originV,h,.035+rr(11+k)*.032,angle,
          [plantColor.grass,plantColor.grassLight,plantColor.grassDark][k%3],u*.21+v*.13);
      }
      if(rr(42)<.14&&patch>.28){
        for(let k=0;k<2;k++)flowerGeometry(q,-(u-originU)+k*.17,.006,v-originV+k*.11,.28+rr(5+k)*.26,.075+rr(8+k)*.035,
          Math.floor(rr(10+k)*5),u*.31+v*.17+k,true);
      }
      if(rr(40)<.09&&shadedGround(u,v))for(let k=0;k<3;k++)mushroomGeometry(q,-(u-originU)+Math.cos(k*2.4)*.19,.008,
        v-originV+Math.sin(k*2.4)*.19,.14+rr(6+k)*.22,.10+rr(9+k)*.075,k%2);
    }
    const m=coloredPlantMesh('wind-swept grass, wildflowers and woodland fungi',q,root,true);
    if(m){m.position.set(wx,0,wz);m.alwaysSelectAsActiveMesh=false;}
    const wind=new Float32Array(q.wind),wave=new Float32Array(wind.length*2),cross=new Float32Array(wind.length);
    for(let j=0,k=0;j<wind.length;j+=2,k+=4){const w=wind[j],phase=wind[j+1];wave[k]=w*Math.sin(phase)*.24;wave[k+1]=w*Math.cos(phase)*.24;wave[k+2]=w*Math.sin(phase*.7)*.10;wave[k+3]=w*Math.cos(phase*.7)*.10;cross[j]=w*Math.sin(phase)*.18;cross[j+1]=w*Math.cos(phase)*.18;}
    return {m,p:new Float32Array(q.p),work:new Float32Array(q.p),wave,cross,u:originU+12,v:originV+12,last:0};
  }
  function clearVegetation(){cancelPlants();for(const c of [...vegetationCells.values(),...vegetationPool.values()])c.m?.dispose();vegetationCells.clear();vegetationPool.clear();vegAt=-Infinity;vegU=vegV=Infinity;}
  function updateVegetation(u,v,t){
    if(t-vegAt>.18||Math.hypot(u-vegU,v-vegV)>3){vegAt=t;vegU=u;vegV=v;
    const a=Math.floor(u/vegetationSize),b=Math.floor(v/vegetationSize),wanted=[];
    for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++){
      const d=Math.hypot(i*24+12-u,j*24+12-v);
      const key=i+':'+j;if(d<49+(vegetationCells.has(key)?6:0))wanted.push({i,j,d:d-(vegetationCells.has(key)?4:0),key});
    }
    wanted.sort((a,b)=>a.d-b.d);
    const selected=wanted.slice(0,12),keep=new Set(selected.map(c=>c.key));
    for(const [key,c] of vegetationCells)if(!keep.has(key)){c.m?.setEnabled(false);vegetationCells.delete(key);vegetationPool.set(key,c);}
    if(vegetationPool.size>4){const [key,c]=vegetationPool.entries().next().value;c.m?.dispose();vegetationPool.delete(key);}
    const next=selected.find(c=>!vegetationCells.has(c.key));
    if(plantJob&&!keep.has(plantJob.key))cancelPlants();
    if(next&&!plantJob){const cell=vegetationPool.get(next.key);if(cell){vegetationPool.delete(next.key);cell.m?.setEnabled(true);vegetationCells.set(next.key,cell);}else plantJob={key:next.key,iter:createVegetationCell(next.i,next.j)};}
    }
    let windUpdates=0;
    for(const c of [...vegetationCells.values()].sort((a,b)=>a.last-b.last)){
      if(!c.m)continue;
      const d=Math.hypot(c.u-u,c.v-v),interval=d<25?.13:.32;
      if(t-c.last<interval)continue;if(windUpdates++>=1)break;c.last=t;
      const a=Math.cos(t*2),b=Math.sin(t*2),cos35=Math.cos(t*3.5),e=Math.sin(t*3.5),f=Math.cos(t*1.7),h=Math.sin(t*1.7);
      for(let i=0,j=0,k=0;i<c.p.length;i+=3,j+=2,k+=4){c.work[i]=c.p[i]+c.wave[k]*a+c.wave[k+1]*b+c.wave[k+2]*cos35+c.wave[k+3]*e;c.work[i+2]=c.p[i+2]+c.cross[j+1]*f-c.cross[j]*h;}
      c.m.updateVerticesData(B.VertexBuffer.PositionKind,c.work,false,false);
    }
  }

  const actorShadows=group('Gotham moving contact shadows');
  const playerShadow=contactShade(actorShadows,'Chloe contact shadow',-86,657.4,0,.94,.81);
  const dogShadow=contactShade(actorShadows,'Bruce contact shadow',-86,657.4,0,.76,.98);
  function positionActorShadow(shadow,x,y,z,enabled){
    const [u,v]=toCity(x,z);
    const floor=cityFloor(u,v,y);
    const lift=Math.max(0,y-floor);
    shadow.setEnabled(enabled&&land(u,v)&&lift<4&&y>=floor-.25);
    shadow.position.set(x,floor+.012,z);
    shadow.visibility=.84*Math.max(0,1-lift*.24);
    shadow.scaling.set(1+lift*.22,1,1+lift*.22);
  }
  const harborMotion=group('Harbor signal boat');
  const boatBase=[884,870];
  const hull=rock(harborMotion,'low harbor tug hull',boatBase[0],-1.88,boatBase[1],9.9,1.1,4.1,'slate');
  hull.rotation.y=0;
  box(harborMotion,'tug cabin',boatBase[0],-.91,boatBase[1],3.81,1.13,2.36,'tin');
  box(harborMotion,'tug warm windows',boatBase[0],-.57,boatBase[1]+1.2,2.86,.35,.12,'amber');
  box(harborMotion,'tug beacon',boatBase[0]+1.1,-.29,boatBase[1],.29,.29,.29,'red');
  finish(harborMotion);
  const cityMotion=group('Gotham harbor and avenue traffic');
  const sunset=new B.DynamicTexture('Cloud deck at Gotham Harbor',{width:1024,height:256},scene,true);
  const horizon=sunset.getContext(),gradientSky=horizon.createLinearGradient(0,0,0,256);
  for(const [a,color] of [[0,'#192138'],[.31,'#354760'],[.43,'#737692'],[.49,'#ca877c'],[.555,'#efae83'],[.65,'#716272'],[1,'#252c45']])gradientSky.addColorStop(a,color);
  horizon.fillStyle=gradientSky;horizon.fillRect(0,0,1024,256);
  for(let n=0;n<110;n++){
    const x=random()*1024,y=56+random()*62,w=10+random()*133,h=1.1+random()*4.7;
    const cloud=horizon.createRadialGradient(x,y,.5,x,y,w);
    cloud.addColorStop(0,y>105?'rgba(101,66,91,.31)':'rgba(49,51,74,.44)');
    cloud.addColorStop(1,'rgba(82,62,78,0)');
    horizon.save();horizon.translate(0,y);horizon.scale(1,h/w);horizon.translate(0,-y);
    horizon.fillStyle=cloud;horizon.fillRect(x-w,y-w,w*2,w*2);horizon.restore();
  }
  sunset.update();
  const sunsetMaterial=new B.StandardMaterial('Gotham twilight horizon',scene);
  sunsetMaterial.emissiveTexture=sunset;sunsetMaterial.emissiveColor.set(1,1,1);
  sunsetMaterial.disableLighting=true;sunsetMaterial.disableDepthWrite=true;sunsetMaterial.fogEnabled=false;
  const skydome=B.MeshBuilder.CreateSphere('Gotham twilight sky',{diameter:1520,segments:18,sideOrientation:B.Mesh.BACKSIDE},scene);
  skydome.material=sunsetMaterial;skydome.parent=cityMotion.root;skydome.isPickable=false;
  skydome.infiniteDistance=true;skydome.position.x=-origin;
  skydome.renderingGroupId=0;

  const trafficPaths=[
    [[155,501],[389,503],[496,501],[680,501],[864,502],[868,596],[867,723],[687,724],[504,727],[393,727],[137,725],[130,626],[126,508],[155,501]],
    [[733,730],[687,731],[503,734],[395,733],[143,734],[154,815],[246,879],[398,875],[491,873],[698,876],[814,843],[851,800],[869,731],[733,730]],
    [[507,344],[503,437],[503,498],[504,601],[504,658],[507,728],[608,731],[614,659],[613,607],[613,512],[681,508],[678,387],[633,344],[577,324],[507,344]]
  ].map(path=>{
    const lengths=path.slice(1).map((p,i)=>Math.hypot(p[0]-path[i][0],p[1]-path[i][1]));
    return {path,lengths,total:lengths.reduce((a,b)=>a+b,0)};
  });
  const traffic=[];
  for(let i=0;i<28;i++){
    const g=group('Ambient city vehicle',cityMotion.root);
    streetVehicle(g,-86,657.4,i%5===0?'van':'car',['terracotta','ivory','oxidized','blueSteel','concrete'][i%5]);
    finish(g);g.root.setEnabled(false);
    const route=trafficPaths[i%trafficPaths.length];
    traffic.push({g,route,progress:((Math.floor(i/trafficPaths.length)/Math.ceil(28/trafficPaths.length))+(i%3)*.025)%1*route.total,speed:10+(i%4)*1.8});
  }
  function progressOn(route,p){
    let length=p%route.total,i=0;
    while(i<route.lengths.length-1&&length>route.lengths[i])length-=route.lengths[i++];
    const a=route.path[i],b=route.path[i+1],t=length/route.lengths[i];
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(a[0]-b[0],b[1]-a[1])];
  }
  let trafficClock=0,lastSignal=-1,lastSignalTileCount=-1;
  function updateCityMotion(dt,u,v,indoors){
    const show=u>20;
    if(skydome.isEnabled(false)!==show)skydome.setEnabled(show);
    trafficClock+=dt;const checkTraffic=trafficClock>=.12;if(checkTraffic)trafficClock=0;
    const view=scene.activeCamera?.getForwardRay?.().direction,viewX=view?.x??0,viewZ=view?.z??0,renderRange=150;
    for(const car of traffic){
      const {g,route}=car;
      if(checkTraffic||car.blocked===undefined){const [a,b]=progressOn(route,car.progress),[c,d]=progressOn(route,car.progress+11);car.blocked=traffic.some(other=>other!==car&&other.route===route&&(other.progress-car.progress+route.total)%route.total<8.5);car.playerBlocked=distance(u,v,[a,b],[c,d])<=4.7;}
      car.dwell=Math.max(0,(car.dwell??0)-dt);
      const halted=car.blocked||car.playerBlocked||car.dwell>0;
      car.velocity=halted?0:Math.min(car.speed,(car.velocity??car.speed)+dt*4);
      const before=car.progress;
      car.progress=(before+dt*car.velocity)%route.total;
      if(car.progress<before)car.dwell=2+car.speed*.18;
      if(!checkTraffic&&car.visible===false)continue;
      const [x,z,yaw]=progressOn(route,car.progress);
      const range=Math.hypot(u-x,v-z),front=(u-x)*viewX+(z-v)*viewZ;
      const visible=show&&!indoors&&range<renderRange&&(range<42||front>-.22*range);car.visible=visible;
      if(g.root.isEnabled(false)!==visible)g.root.setEnabled(visible);
      if(!visible)continue;
      const point=toWorld(x,z);g.root.position.set(point[0],.025,point[1]);g.root.rotation.y=yaw;
    }
    const direction=Math.floor(elapsed/10)%2,phase=elapsed%10;
    const signalKey=direction*3+(phase<8.2?2:phase<9.4?1:0);
    if(signalKey===lastSignal&&lastSignalTileCount===streetTiles.size&&!checkTraffic)return;
    lastSignal=signalKey;lastSignalTileCount=streetTiles.size;
    for(const g of streetTiles.values())for(const {mesh,across,index} of g.signalsOnStreet){
      const active=Number(across)===direction?(phase<8.2?2:phase<9.4?1:0):0;
      const material=materials[index===active?['red','amber','mint'][index]:'rubber'];if(mesh.material!==material)mesh.material=material;
    }
  }

  // A soft projection on the cloud deck. Its silhouette is drawn for this map.
  const signalTexture=new B.DynamicTexture('Gotham cloud signal',{width:256,height:256},scene,true);
  const sc=signalTexture.getContext();
  const haze=sc.createRadialGradient(128,127,15,128,127,121);
  haze.addColorStop(0,'rgba(220,233,235,.64)');
  haze.addColorStop(.62,'rgba(216,232,237,.48)');
  haze.addColorStop(.82,'rgba(196,221,232,.26)');
  haze.addColorStop(1,'rgba(185,213,225,0)');
  sc.fillStyle=haze;sc.fillRect(0,0,256,256);
  sc.globalCompositeOperation='destination-out';sc.fillStyle='rgba(0,0,0,.93)';
  const silhouette=[[43,98],[69,105],[91,120],[106,113],[113,102],[117,87],[124,98],
    [132,98],[140,87],[142,102],[150,113],[165,120],[188,105],[213,98],
    [203,127],[178,145],[158,145],[143,154],[128,173],[112,154],
    [97,145],[78,145],[54,127]];
  sc.beginPath();sc.moveTo(...silhouette[0]);
  for(const point of silhouette.slice(1))sc.lineTo(...point);
  sc.closePath();sc.fill();sc.globalCompositeOperation='source-over';
  signalTexture.hasAlpha=true;signalTexture.update();
  const signalMat=new B.StandardMaterial('Pale cloud projection',scene);
  signalMat.diffuseTexture=signalTexture;signalMat.emissiveTexture=signalTexture;
  signalMat.emissiveColor.set(.90,.91,.89);signalMat.useAlphaFromDiffuseTexture=true;
  signalMat.disableLighting=true;signalMat.disableDepthWrite=true;signalMat.backFaceCulling=false;
  const signalGroup=group('Gotham skyline cloud signal');
  const projection=add(signalGroup,B.MeshBuilder.CreatePlane('Bat signal',{width:52,height:52,sideOrientation:B.Mesh.DOUBLESIDE},scene),747,77,594,'cold',false);
  projection.material=signalMat;projection.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
  signalGroup.root.setEnabled(false);

  let elapsed=0, activeRegion='The Gates';
  // Entirely new Wayne estate island reconstructed from uploaded maquette.
  const manorGateway=group('Gotham entrance to Wayne Manor');
  for(const k of [-1,1]){
    const u=508+k*12.5;
    box(manorGateway,'manor approach granite gate pier',u,2.26,275.5,.99,4.51,1.03,'stone');
    box(manorGateway,'manor approach dressed cap',u,4.57,275.5,1.41,.26,1.44,'limestone');
    cylinder(manorGateway,'gate pier amber lantern',u,4.94,275.5,.52,.50,'windowWarm',.38);
    cylinder(manorGateway,'etched iron gate lantern cap',u,5.29,275.5,.68,.23,'metal',.18);
    lamp(manorGateway,u,279.5,true);
  }
  for(let n=0;n<21;n++){
    const arch=k=>[495.5+25*k,4.6+Math.sin(k*Math.PI)*2.75,275.5];
    beam(manorGateway,'arched manor city gateway',arch(n/21),arch((n+1)/21),.22,.32,'metal');
  }
  beam(manorGateway,'wayfinding suspension beam',[503,6.76,275.5],[513,6.76,275.5],.21,.20,'metal');
  sign(manorGateway,'WAYNE MANOR',508,6.75,275.65,8.1,.75,'south','#f5d9a4');
  for(const v of [229.8,242.5,255.5,269.0]){
    const u=508+(v<239?(239-v)*.1176:0);
    for(const side of [-1,1]){
      const edge=u+side*7.27;
      cylinder(manorGateway,'bridge lantern iron base',edge,.185,v,.31,.32,'stone');
      cylinder(manorGateway,'bridge lantern post',edge,1.42,v,.125,2.79,'metal',.079);
      cylinder(manorGateway,'bridge lantern amber glass',edge,2.93,v,.39,.34,'windowWarm',.28);
      cylinder(manorGateway,'bridge lantern bronze hood',edge,3.16,v,.49,.16,'brass',.08);
      if(v<264)for(let j=0;j<3;j++){
        const glow=add(manorGateway,B.MeshBuilder.CreateGround('broken bridge light reflection',{
          width:.91-j*.17,height:3.8+j*.63
        },scene),edge+side*(2.5+j*.78),-2.568+j*.002,v+j*.59,'entryWarm');
        glow.rotation.y=side*.28;
      }
    }
  }
  finish(manorGateway);

  const estateGroup=group('Wayne Manor mountain and coastal drive');
  const estateY=24, estateU=514, estateV=107, roadHalf=5.1;
  const em={estateStone:'#66616e',estateTrim:'#928795',estateRoof:'#2b3d60',estateGold:'#d0a14e',estateDark:'#25242e',estateGlass:'#edb45c',estateDoor:'#514035',estateRock:'#575466',estateRock2:'#656174',estateSand:'#a99f8d',estateWet:'#827d77',estatePaving:'#77727e',estateWater:'#438b9b'};
  for(const [key,hex] of Object.entries(em)){const m=new B.StandardMaterial('Wayne estate '+key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.09,.08,.10);m.backFaceCulling=false;if(key==='estateGlass')m.emissiveColor.set(.82,.43,.09);if(key==='estateGold')m.specularColor.set(.35,.27,.13);if(key==='estateWater')m.specularColor.set(.4,.55,.6);materials[key]=m;}
  materials.estatePaving.diffuseTexture=materials.cobbles.diffuseTexture;
  materials.estateStone.diffuseTexture=materials.stone.diffuseTexture;
  landmarkMasonry('estateStone','slateWall',3.31,'#777c8c');
  materials.estateRoof.diffuseTexture=materials.roof.diffuseTexture;
  const ecl=(n,a,b)=>Math.max(a,Math.min(b,n)),esmooth=t=>{t=ecl(t,0,1);return t*t*(3-2*t);};
  // Radius-controlled turns keep the two lanes and shoulders separated through both hairpins.
  const estatePath=[[510,213]];
  function roadLine(u,v){
    const [a,b]=estatePath.at(-1),n=Math.ceil(Math.hypot(u-a,v-b)/1.25);
    for(let i=1;i<=n;i++)estatePath.push([a+(u-a)*i/n,b+(v-b)*i/n]);
  }
  function roadArc(u,v,radius,start,end){
    for(let i=1;i<=32;i++){
      const a=start+(end-start)*i/32;
      estatePath.push([u+radius*Math.cos(a),v+radius*Math.sin(a)]);
    }
  }
  roadLine(510,205);
  roadArc(522,205,12,Math.PI,3*Math.PI/2);
  roadLine(558,193);
  roadArc(558,181,12,Math.PI/2,-Math.PI/2);
  roadLine(469,169);
  roadArc(469,159,10,Math.PI/2,3*Math.PI/2);
  roadLine(502,149);
  roadArc(502,141,8,Math.PI/2,0);
  const ed=[0];
  for(let j=1;j<estatePath.length;j++)ed.push(ed[j-1]+Math.hypot(estatePath[j][0]-estatePath[j-1][0],estatePath[j][1]-estatePath[j-1][1]));
  const el=ed.at(-1);
  const eh=ed.map(d=>bridgeTop+(estateY-bridgeTop)*esmooth((d-25)/(el-39)));
  const estateRoadBuckets=new Map(),estateRoadCell=12;
  for(let j=1;j<estatePath.length;j++){
    const [a,b]=[estatePath[j-1],estatePath[j]];
    for(let x=Math.floor((Math.min(a[0],b[0])-22)/estateRoadCell);x<=Math.floor((Math.max(a[0],b[0])+22)/estateRoadCell);x++)
    for(let z=Math.floor((Math.min(a[1],b[1])-22)/estateRoadCell);z<=Math.floor((Math.max(a[1],b[1])+22)/estateRoadCell);z++){
      const key=x+':'+z;if(!estateRoadBuckets.has(key))estateRoadBuckets.set(key,[]);estateRoadBuckets.get(key).push(j);
    }
  }
  function estateRoadAt(u,v){let best={d:Infinity,y:0};for(const j of estateRoadBuckets.get(Math.floor(u/estateRoadCell)+':'+Math.floor(v/estateRoadCell))||[]){const a=estatePath[j-1],b=estatePath[j],dx=b[0]-a[0],dz=b[1]-a[1],t=ecl(((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(u-a[0]-t*dx,v-a[1]-t*dz);if(d<best.d)best={d,y:eh[j-1]+(eh[j]-eh[j-1])*t};}return best;}
  const estateBounds=islandBounds.get(manor);
  function manorShore(u,v,r=0){const du=u-514,dv=v-107;if(Math.abs(du)>157||Math.abs(dv)>129)return false;const a=Math.atan2(dv,du);return Math.hypot(du/147,dv/118)+r/118<=manorCoastScale(a)*1.012;}
  const estateIsHere=(u,v)=>manorShore(u,v);
  const estatePlaza=(u,v)=>u>=451&&u<=577&&v>=42&&v<=141;
  // Reuse the six original cliff face profiles and Arkham's layered reconstruction.
  // Translate Arkham's actual stepped bed sequence to Manor's 24m height.
  // Preserve the relative shelf thicknesses and steep exposed faces, while
  // terminating the last bed at the dry beach rather than under the sea.
  const estateBeds=arkhamBeds.map(([q,y])=>[q,24*(y+1.27)/13.27]);
  // The archived sculpt depth fields are the primary cliff relief. Keep each
  // original's three sections distinct, and crossfade just the connecting seams.
  const estateSlices=448,estateSourceUsage=new Set();
  function estateSculptProfile(angle,bed,y){
    const phase=((angle/(Math.PI*2)+1)%1)*18+bed*.39+.21*Math.sin(angle*3+bed*.31);
    const k=Math.floor(phase),t=phase-k;
    const section=(slot,s)=>{
      slot=((slot%18)+18)%18;
      const model=(slot*5+Math.floor(bed/3)+Math.floor(slot/6))%6;
      const piece=(slot+Math.floor(slot/3)+bed)%3;
      estateSourceUsage.add(model+':'+piece);
      return sampleCliffFace(model,piece,slot%2?s:1-s,y);
    };
    const p=section(k,t);
    if(t<.13){const w=.5+.5*esmooth(t/.13);return section(k-1,1)*(1-w)+p*w;}
    if(t>.87){const w=.5*esmooth((t-.87)/.13);return p*(1-w)+section(k+1,0)*w;}
    return p;
  }
  // Fine relief is sampled from the original six GLB depth profiles at two
  // different scales. Preserve the main strata, but let their exposed surfaces
  // inherit the irregular recesses and raised lips of the actual source pieces.
  function manorCliffRelief(angle,level,height){
    const b=Math.floor(level),t=esmooth(level-b);
    const a=estateSculptProfile(angle,b+3,height),z=estateSculptProfile(angle,b+4,height);
    return a+(z-a)*t;
  }
  const estateRings=Array.from({length:estateSlices},(_,i)=>{
    const a=i*Math.PI*2/estateSlices,dx=Math.cos(a),dz=Math.sin(a);
    const inner=Math.min((64.7+1.15*Math.cos(a*7))/Math.max(Math.abs(dx),1e-6),
      ((dz<0?66.6:35.8)+.9*Math.sin(a*5))/Math.max(Math.abs(dz),1e-6));
    const shore=manorCoastScale(a)/Math.hypot(dx/147,dz/118);
    // Asymmetrical toes, scaled from the relief of the original sculpt sections.
    const toeShape=manorCliffRelief(a+.19,12,.18);
    const outer=Math.max(inner+14,Math.min(shore-20,inner+46+9*Math.sin(a*3+.9)+5*Math.cos(a*5)+3.8*toeShape));
    const width=outer-inner;
    const triangular=x=>4*Math.abs(x-Math.floor(x+.5))-1;
    const longFault=.090*Math.sin(5*a-.5)+.039*Math.cos(13*a+1.2);
    const joint=a/(Math.PI*2)*39+.34*Math.sin(a*6+.9);
    const seam=joint-Math.floor(joint);
    const cleft=Math.pow(Math.max(0,1-Math.min(seam,1-seam)/.26),2);
    const shoreRibs=triangular(joint)*1.25+triangular(joint*.512+.34)*1.31;
    const pointyCove=Math.cos(a*3+.9);
    const beds=estateBeds.map(([q,y],j)=>{
      const crest=Math.sin(Math.PI*q),rock=estateSculptProfile(a+.19,j+3,y/24);
      // Differential erosion across the original rock faces: offsets vary
      // with both height and angle, not independent repeated primitive rocks.
      const upper=manorCliffRelief(a+.19,j+.34,ecl(y/24+.09,0,1));
      const lower=manorCliffRelief(a+.19,j+.34,ecl(y/24-.09,0,1));
      const lip=upper-lower;
      const split=triangular(joint+j*.173+.15*Math.cos(a*7-j*.19));
      const terrace=longFault+.052*Math.cos(a*8+j*.61)+.034*split;
      const buttress=Math.cos(a*6-j*.15)+.37*Math.sin(a*11+j*.22);
      const toe=Math.exp(-((q-.77)**2)/.019)*shoreRibs;
      const radius=inner+width*(q+crest*terrace)+crest*(rock*10.2+split*1.15-(1.4+.65*Math.cos(j*.65))*cleft+toe*1.75+lip*3.4+buttress*2.25);
      const height=y+crest*(1.55*pointyCove+1.35*Math.sin(a*4-j*.21)+.57*split-.51*cleft+1.85*rock+lip*1.1);
      return [radius,height];
    });
    for(let j=1;j<beds.length-1;j++)beds[j][0]=Math.max(beds[j-1][0]+.48,Math.min(outer-(beds.length-1-j)*.48,beds[j][0]));
    return {inner,outer,shore,beds};
  });
  function estateNatural(u,v){
    const dx=u-514,dz=v-107,r=Math.hypot(dx,dz),phase=((Math.atan2(dz,dx)/(Math.PI*2)+1)%1)*estateSlices;
    const i=Math.floor(phase),t=phase-i,a=estateRings[i],b=estateRings[(i+1)%estateSlices];
    const mix=(j,k)=>a.beds[j][k]*(1-t)+b.beds[j][k]*t;
    const summit=mix(0,0),foot=mix(estateBeds.length-1,0);
    if(r<=summit)return estateY;
    const angle=Math.atan2(dz,dx),fraction=ecl((r-summit)/(foot-summit),0,1);
    // Actual relief on the exposed face, not a noise overlay on flat rock:
    // short offset seams and sloping crests fade to zero at summit and foot.
    const envelope=esmooth(fraction/.12)*esmooth((1-fraction)/.15);
    const strike=u*.68+v*.31;
    const bedding=.17*Math.sin(strike+fraction*42)+.085*Math.sin(strike*1.23-fraction*61);
    const ribs=.28*Math.sin(u*.53+v*.29+fraction*4)+.19*Math.sin(u*.93-v*.47)+.09*Math.cos(u*1.4+v*.85)+bedding;
    const level=fraction*(estateBeds.length-1);
    const faults=manorCliffRelief(angle+.19,level,1-fraction);
    const grain=manorCliffRelief(angle+.19+.015*Math.sin(level*1.3),level+.42,ecl(1-fraction+.055,0,1))-faults;
    for(let j=1;j<estateBeds.length;j++){
      const outer=mix(j,0);
      if(r<=outer){const inner=mix(j-1,0),f=ecl((r-inner)/(outer-inner),0,1);
        return Math.max(0,mix(j-1,1)*(1-f)+mix(j,1)*f+envelope*(ribs+.90*faults+.52*grain));}
    }
    return 0;
  }
  // Front-facing right side of manor (world +X, decreasing city U).
  const caveV=108,caveMouth=437,caveEnd=474,caveHalf=7.8,caveFloor=.045,cavePoolOffset=15.4;
  const hqEnd=577,hqHalf=25,hqDeck=4.15,hqFixtures=[];
  const lakeAt=(u,v,r=0)=>Math.hypot((u-565)/(10.7+r),(v-91.5)/(6.9+r))<1;
  const lakeBridge=(u,v,r=0)=>u>553-r&&u<577+r&&Math.abs(v-91.5)<1.55-r;
  const liftAt=(u,v,r=0)=>Math.abs(u-535)<3.6-r&&Math.abs(v-127.7)<2.15-r;
  let serviceLiftHeight=0;
  const hqWidth=u=>u<=474?caveHalf:u<486?caveHalf+(hqHalf-caveHalf)*(u-474)/12:hqHalf;
  const caveLow=(u,v,y=0)=>y<15&&u>=caveMouth-5&&u<=hqEnd+2&&Math.abs(v-caveV)<hqWidth(u)+1.75;
  const cavePass=(u,v,r=0)=>u>=435.6&&u<=hqEnd-r-.55&&Math.abs(v-caveV)<hqWidth(u)-r;
  const hqStair=(u,v,r=0)=>u>=488-r&&u<=500+r&&Math.abs(Math.abs(v-caveV)-20)<1.8+r;
  const hqUpper=(u,v,r=0)=>u>=500-r&&u<=545+r&&Math.abs(v-caveV)>=15-r&&Math.abs(v-caveV)<=23.6+r;
  function hqFloor(u,v,y=0){
    if(liftAt(u,v)&&serviceLiftHeight>.05)return caveFloor+serviceLiftHeight;
    if(hqStair(u,v))return caveFloor+hqDeck*Math.max(0,Math.min(1,(u-488)/12));
    if(y>2.6&&hqUpper(u,v))return caveFloor+hqDeck;
    return caveFloor;
  }
  function hqFree(u,v,r,car,y,air=false){
    if(!cavePass(u,v,r))return false;
    const high=y>2.6;
    if(high&&!air&&!hqStair(u,v)&&!hqUpper(u,v))return false;
    if(u>551&&lakeAt(u,v,r)&&!lakeBridge(u,v,r))return false;
    if(car&&hqStair(u,v,r+.1))return false;
    const floor=hqFloor(u,v,y);
    if(!car&&!air&&Math.abs(floor-y)>1.55&&u>474)return false;
    return !spatialCandidates(hqFixtures,u,v,r).some(b=>(air?y:floor)>=b.bottom-.20&&(air?y:floor)<b.top&&u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r);
  }
  const cavePool=(u,v,r=0)=>[caveV-cavePoolOffset,caveV+cavePoolOffset].some(z=>Math.hypot((u-429)/(7.0+r),(v-z)/(5.7+r))<1);
  function manorCoastAt(a,r=1){
    const k=manorCoastScale(a)*r;
    return [estateU+147*k*Math.cos(a),estateV+118*k*Math.sin(a)];
  }
  function beachHeight(u,v){
    const du=u-estateU,dv=v-estateV,a=Math.atan2(dv,du),r=Math.hypot(du/147,dv/118)/manorCoastScale(a);
    // A shallow crown leaves the whole coastal lane available to the Batmobile.
    const quietApproach=1-(1-esmooth((Math.abs(u-510)-9)/9))*esmooth((v-187)/13);
    return .073*quietApproach*esmooth((1-r)/.05)*esmooth((r-.57)/.25)
      *(.58+.26*Math.sin(a*5+r*17)+.16*Math.cos(a*13-r*21));
  }
  function cascadeChannel(u){
    const f=ecl((u-caveMouth)/14,0,1);
    return {y:11.7+11.8*f+esmooth((u-451)/3)*.2, center:caveV+2.4*f+.45*Math.sin(f*5), half:1.65+4.45*(1-f)**2};
  }
  function estateGround(u,v,nat=estateNatural(u,v)){
    const sand=beachHeight(u,v);
    if(v>=213&&Math.abs(u-510)<9&&onBridge(u,v))return sand;
    const angleToCoast=Math.atan2(v-estateV,u-estateU),coastR=Math.hypot((u-estateU)/147,(v-estateV)/118)/manorCoastScale(angleToCoast);
    // Grade the rendered beach itself: no rock-profile spikes under the sand.
    nat=sand+(nat-sand)*(1-esmooth((coastR-.78)/.08));
    if(u<435.8&&u>389){
      const lateral=Math.abs(v-caveV);
      const pool=1-esmooth((Math.hypot((u-429)/7,(lateral-cavePoolOffset)/5.7)-.82)/.42);
      const apron=1-esmooth((lateral-(caveHalf+1.6))/12);
      const approach=esmooth((u-389)/16);
      nat*=1-approach*Math.max(apron,pool);
    }
    if(u>=435.8&&u<=454&&Math.abs(v-caveV)<20){
      const stream=cascadeChannel(u),lateral=Math.abs(v-stream.center);
      const channelWeight=(1-esmooth((lateral-stream.half-.5)/8))*esmooth((454-u)/2.6);
      const bank=esmooth((lateral-stream.half+.12)/2.9)*(2.0+.57*Math.sin(u*.6+v*.43));
      nat=nat*(1-channelWeight)+(stream.y+bank)*channelWeight;
    }
    nat=Math.max(sand,nat);
    const segments=estateRoadBuckets.get(Math.floor(u/estateRoadCell)+':'+Math.floor(v/estateRoadCell))||[];
    let d=Infinity,y=0;
    for(const j of segments){
      const a=estatePath[j-1],b=estatePath[j],dx=b[0]-a[0],dz=b[1]-a[1],t=ecl(((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz),0,1);
      const gap=Math.hypot(u-a[0]-t*dx,v-a[1]-t*dz);
      if(gap<d){d=gap;y=eh[j-1]+(eh[j]-eh[j-1])*t;}
    }
    if(estatePlaza(u,v)&&d>roadHalf+3.5)return estateY-.30;
    if(d>=roadHalf+15)return Math.max(0,nat);
    const cut=Math.max(-.014,y-.62);
    if(d<=roadHalf+1.45)return Math.max(sand,cut);
    const angle=Math.atan2(v-107,u-514),height=ecl((Math.max(nat,cut))/24,0,1);
    const face=manorCliffRelief(angle+.19,(1-height)*14,height);
    const elevated=cut>nat;
    // Wide talus toes below the elevated switchbacks; narrower cliff cuts
    // where the road is carved into rock. Both fade to the untouched terrain.
    const reach=elevated?11.6+1.8*Math.sin(u*.18+v*.12):8.1+1.7*Math.cos(u*.23-v*.17);
    const f=ecl((d-roadHalf-1.45)/reach,0,1),t=esmooth(f);
    const ledge=4*Math.abs((f*2.5+.15*Math.sin(u*.24+v*.22))-Math.floor(f*2.5+.15*Math.sin(u*.24+v*.22)+.5))-1;
    const cutDetail=manorCliffRelief(angle+.19+f*.06,(1-height)*14+f*1.3,ecl(height-f*.14,0,1));
    const relief=Math.sin(Math.PI*f)*(.42*ledge+1.35*face+.70*(cutDetail-face)+.18*Math.sin(u*.7+v*.42));
    return Math.max(sand,cut*(1-t)+nat*t+relief);
  }
  function caveLayer(u,v,y){
    // The actual tunnel starts at the portal, not on the beach. Use its
    // vaulted ceiling instead of noisy surface elevation to select the layer.
    return cavePass(u,v)&&y<7.75+5.6*esmooth((u-474)/12);
  }
  function manorRoofAt(u,v){let best=-Infinity;for(const q of estateRoofShapes){const x=Math.abs(u-q.u),z=Math.abs(v-q.v);if(x>q.w/2||z>q.d/2)continue;const rings=[[0,q.w/2,q.d/2],[.16,q.w*.47,q.d*.47],[.86,q.w*.29,.55],[1,q.w*.27,.24]];let f=1;for(let k=1;k<rings.length;k++){const a=rings[k-1],b=rings[k];if(x>b[1]||z>b[2]){const tx=(a[1]-x)/Math.max(.001,a[1]-b[1]),tz=(a[2]-z)/Math.max(.001,a[2]-b[2]);f=a[0]+(b[0]-a[0])*Math.max(0,Math.min(1,tx,tz));break;}}best=Math.max(best,q.y+q.h*f+.08);}return best;}
  function estateFloor(u,v,y=0){
    if(y>estateY+7){const roof=manorRoofAt(u,v);if(y>=roof-.60&&Number.isFinite(roof))return roof;}
    if(caveLayer(u,v,y))return hqFloor(u,v,y);
    if(v>=213&&onBridge(u,v))return bridgeTop;
    const road=estateRoadAt(u,v);if(road.d<=roadHalf+.52)return road.y;
    if(estatePlaza(u,v))return estateY;
    return Math.max(0,estateGround(u,v));
  }
  const estateRoofShapes=[],estateWalls=[],estateFixtures=[],estateDoorway={u:514,v:102.57,w:5.5},estateRooms=[
    {u:485,v:50.5,w:58,d:49},{u:462.5,v:54.5,w:25,d:43},{u:540.5,v:54.5,w:25,d:43},{u:506,v:98.9,w:16,d:3.75}
  ];
  let estateDoorOpen=false;
  const estateInside=(u,v)=>estateRooms.some(b=>u>b.u+.20&&u<b.u+b.w-.20&&v>b.v+.20&&v<b.v+b.d+.20);
  const estateHits=(u,v,r,b)=>u>b.u-r&&u<b.u+b.w+r&&v>b.v-r&&v<b.v+b.d+r;
  function estateFree(u,v,r=0,car=false,y=0,air=false){
    if(!land(u,v,r)||solidBlocked(u,v,r,y,car?1.05:1.35))return false;
    if(v>=213&&onBridge(u,v,r))return true;
    if(!car&&y>estateY+7){const roof=manorRoofAt(u,v);if(Number.isFinite(roof)&&y>=roof-.47)return true;if(air&&Number.isFinite(roof)&&y<roof-.47)return false;}
    if(caveLayer(u,v,y))return cavePass(u,v,r)&&hqFree(u,v,r,car,y,air);
    if(y<15&&cavePool(u,v,r))return false;
    const terrain=estatePlaza(u,v)&&y>=estateY-1?estateY:estateGround(u,v);
    if(y<terrain-2.1&&(caveLow(u,v,y)||(u>=474&&u<=579&&v>=80&&v<=136)))return false;
    const road=estateRoadAt(u,v);
    if(road.d<=roadHalf-r+.05)return true;
    if(estatePlaza(u,v)&&u>=452+r&&u<=576-r&&v>=43+r&&v<=140-r){
      if(spatialCandidates(estateWalls,u,v,r).some(b=>estateHits(u,v,r,b))||((!air||y<estateY+1.55)&&spatialCandidates(estateFixtures,u,v,r).some(b=>estateHits(u,v,r,b))))return false;
      if(!estateDoorOpen&&Math.abs(u-514)<2.8+r&&Math.abs(v-102.57)<.22+r)return false;
      if(car&&(estateInside(u,v)||Math.abs(u-514)<3.5+r&&v>98.8-r&&v<103.1+r))return false;
      if(Math.hypot(u-514,v-122)<5.7+r)return false;
      return true;
    }
    if(car)return Math.abs(terrain-y)<1.35; // graded sand, low rocks and road shoulders; steep cliff faces still stop the car
    // Actual terrain slope rather than a blanket mountain collision wall.
    if(estatePlaza(u,v)&&spatialCandidates(estateWalls,u,v,r).some(b=>estateHits(u,v,r,b)))return false;
    if(terrain>y+(air?.48:.75))return false;
    return air||Math.abs(terrain-y)<1.25;
  }
  function estateMesh(name,points,indices,key,flat=false,target=estateGroup){
    const p=[],ix=[],uv=[],n=[],scale=key==='asphalt'?5:3;
    if(flat){for(let j=0;j<indices.length;j+=3){const base=p.length/3;for(let k=0;k<3;k++){const q=points[indices[j+k]],[x,z]=toWorld(q[0],q[2]);p.push(x,q[1],z);uv.push(q[0]/scale,q[2]/scale);}ix.push(base,base+1,base+2);}}
    else{for(const q of points){const [x,z]=toWorld(q[0],q[2]);p.push(x,q[1],z);uv.push(q[0]/scale,q[2]/scale);}ix.push(...indices);}
    B.VertexData.ComputeNormals(p,ix,n);const m=new B.Mesh(name,scene),data=new B.VertexData();Object.assign(data,{positions:p,indices:ix,normals:n,uvs:uv});data.applyToMesh(m);return add(target,m,-86,0,657.4,key);
  }
  const eb=(name,u,y,v,w,h,d,key)=>box(estateGroup,name,u,y,v,w,h,d,key),ec=(name,u,y,v,d,h,key,top=d)=>cylinder(estateGroup,name,u,y,v,d,h,key,top),eBeam=(name,a,b,w,h,key)=>beam(estateGroup,name,a,b,w,h,key);
  function estateRing(name,inner,outer,key){const p=[],ix=[];for(let j=0;j<inner.length;j++)p.push(inner[j],outer[j]);for(let j=0;j<inner.length;j++){const k=(j+1)%inner.length;ix.push(j*2,k*2,j*2+1,j*2+1,k*2,k*2+1);}return estateMesh(name,p,ix,key);}
  // One graded beach, from compact dry sand through the dark intertidal
  // strip to the seabed. The mesh extends past the playable shoreline.
  const sandMap=new B.DynamicTexture('Manor sand and shale grains',{width:256,height:256},scene,true);
  const sandContext=sandMap.getContext(),sandPixels=sandContext.createImageData(256,256);
  for(let z=0;z<256;z++)for(let x=0;x<256;x++){
    const hash=Math.imul(x+413,374761393)^Math.imul(z+81,668265263);
    const fleck=((hash^(hash>>>11))&31)-15;
    const shade=190+fleck*.85+10*Math.sin(x*Math.PI/32+Math.sin(z*Math.PI/64)*1.8)+7*Math.sin((x+z)*Math.PI/64);
    sandPixels.data.set([shade,shade*.953,shade*.879,255],(z*256+x)*4);
  }
  sandContext.putImageData(sandPixels,0,0);sandMap.update(false);sandMap.anisotropicFilteringLevel=4;
  materials.estateSand.diffuseTexture=sandMap;
  materials.estateSand.diffuseColor.set(.82,.78,.72);
  materials.estateSand.specularColor.set(.035,.031,.029);
  const beachPositions=[],beachUvs=[],beachColors=[],beachIndices=[],beachNormals=[];
  const shoreStations=[.05,.46,.63,.75,.84,.905,.949,.978,1,1.024,1.059,1.10,1.143];
  for(let i=0;i<=432;i++){
    const a=(i%432)*Math.PI/216;
    for(let j=0;j<shoreStations.length;j++){
      const r=shoreStations[j],[u,v]=manorCoastAt(a,r),[x,z]=toWorld(u,v);
      const y=r<=1?beachHeight(u,v)-.019:-.019-(r-1)*(23+5*Math.sin(a*3)+2.4*Math.cos(a*11));
      const tide=(1-esmooth((r-.91-.012*Math.sin(a*9))/ .121));
      const dry=ecl(.8+.13*tide+.045*Math.sin(a*19+r*32),.59,1);
      beachPositions.push(x,y,z);beachUvs.push(u/4,v/4);
      beachColors.push(dry*(.82+.18*tide),dry*(.88+.12*tide),dry*(.96+.04*tide),1);
      if(i&&j){const d=i*shoreStations.length+j,b=d-1,c=d-shoreStations.length,a=c-1;beachIndices.push(a,b,c,b,d,c);}
    }
  }
  B.VertexData.ComputeNormals(beachPositions,beachIndices,beachNormals);
  const beachMesh=new B.Mesh('Wayne Manor continuous tidal shoreline',scene),beachData=new B.VertexData();
  Object.assign(beachData,{positions:beachPositions,indices:beachIndices,uvs:beachUvs,colors:beachColors,normals:beachNormals});
  beachData.applyToMesh(beachMesh);add(estateGroup,beachMesh,-86,0,657.4,'estateSand',false);
  // Opaque exterior terrain. Use the original Arkham textures directly rather
  // than cloning a dynamic-texture material (which can be unready on mobile).
  const arkhamStone=scene.getMaterialByName('Arkham exposed slate beds');
  const estateCliffMaterial=new B.StandardMaterial('Wayne Manor solid weathered cliff stone',scene);
  estateCliffMaterial.diffuseColor.set(.59,.61,.65);
  estateCliffMaterial.emissiveColor.set(.025,.023,.024);
  estateCliffMaterial.specularColor.set(.018,.021,.029);
  estateCliffMaterial.alpha=1;estateCliffMaterial.backFaceCulling=false;
  estateCliffMaterial.twoSidedLighting=true;
  // Use the exact Arkham stone color and normal maps on the opaque manor material.
  estateCliffMaterial.diffuseTexture=arkhamStone.diffuseTexture;
  estateCliffMaterial.bumpTexture=arkhamStone.bumpTexture;
  for(const key of ['estateRock','estateRock2']){
    materials[key].diffuseTexture=arkhamStone.diffuseTexture;materials[key].bumpTexture=arkhamStone.bumpTexture;
    materials[key].specularColor.set(.018,.021,.029);
  }
  // Use Arkham's bed-aligned geometry, not a Cartesian grid that rounds off
  // cliff ledges. Each sector is a continuous mesh with hard geological
  // changes in normal at bed boundaries. Keep the proven opaque material.
  materials.manorCollar=estateCliffMaterial;
  const estateTerrainRoot=node('Wayne Manor exterior solid terrain',estateGroup.root);
  const manorRenderSlices=448,manorCapRows=36,manorBedSteps=4,manorApronRows=29;
  const manorTerrainRings=Array.from({length:manorRenderSlices+1},(_,i)=>{
    const phase=i/manorRenderSlices*estateSlices,j=Math.floor(phase)%estateSlices,t=phase-Math.floor(phase);
    const a=estateRings[j],b=estateRings[(j+1)%estateSlices],angle=(i%manorRenderSlices)*Math.PI*2/manorRenderSlices;
    const mix=(a,b)=>a+(b-a)*t;
    return {angle,dx:Math.cos(angle),dz:Math.sin(angle),inner:mix(a.inner,b.inner),outer:mix(a.outer,b.outer),shore:mix(a.shore,b.shore),
      beds:a.beds.map((p,k)=>[mix(p[0],b.beds[k][0]),mix(p[1],b.beds[k][1])])};
  });
  function manorTerrainPoint(r,kind,row,first=0){
    let radius,bed,rawY;
    if(kind==='cap'){radius=r.inner*row/manorCapRows;bed=0;rawY=24;}
    else if(kind==='apron'){radius=r.outer+(r.shore-1.4-r.outer)*row/manorApronRows;bed=estateBeds.length-1;rawY=0;}
    else{bed=first+row/manorBedSteps;const j=Math.floor(bed),t=bed-j,a=r.beds[j],b=r.beds[Math.min(j+1,r.beds.length-1)];radius=a[0]+(b[0]-a[0])*t;rawY=a[1]+(b[1]-a[1])*t;}
    const u=514+r.dx*radius,v=107+r.dz*radius,y=estateGround(u,v)-.038,[x,z]=toWorld(u,v);
    return {u,v,x,z,y,bed,rawY,radius};
  }
  function manorTerrainBand(kind,first,last,sector,begin,end){
    const rows=kind==='cap'?manorCapRows+1:kind==='apron'?manorApronRows+1:(last-first)*manorBedSteps+1;
    const positions=[],indices=[],uvs=[],colors=[],normals=[],points=[];
    const toneBands=[.94,.84,.97,.86,.93,.81,.92,.86];
    for(let i=begin;i<=end;i++){
      const r=manorTerrainRings[i];
      let textureDistance=0;
      for(let n=0;n<rows;n++){
        const p=manorTerrainPoint(r,kind,n,first);points.push(p);positions.push(p.x,p.y,p.z);
        if(n){
          const prev=points.at(-2);
          textureDistance+=Math.hypot(p.radius-prev.radius,p.y-prev.y);
        }
        const planar=kind==='cap';
        uvs.push(planar?p.u/4.1:i*.25,planar?p.v/4.1:(textureDistance+first*5.1+.85*Math.sin(r.angle*7))/3.9);
        const wet=.80+.20*esmooth(p.y/3.8),source=manorCliffRelief(r.angle+.19,p.bed,ecl(p.rawY/24,0,1));
        const layer=kind==='bed'?toneBands[Math.floor(first/2)%toneBands.length]:.91;
        const strata=.038*Math.sin(p.y*2.8+r.angle*13)+.04*Math.cos(p.y*.96+r.angle*8+p.radius*.29);
        const mineralCrack=Math.abs(Math.sin((p.u*.48+p.v*.52)*.85+p.y*.39));
        const stain=.072*Math.sin(r.angle*19+p.bed*.4)+.063*Math.sin(r.angle*41-p.bed*.52);
        const tone=ecl(layer*(.96+stain+strata+.42*source-.10*(1-mineralCrack)**4)*wet,.47,1.08);
        const mineral=.065*Math.sin(r.angle*5-p.bed*.37)+.024*Math.cos(r.angle*23);
        colors.push(tone*(1+mineral),tone*(.98+mineral*.27),tone*(.96-mineral),1);
        if(i>begin&&n){
          const d=points.length-1,a=d-rows-1,b=d-1,c=d-rows;
          const p4=[points[a],points[b],points[c],points[d]];
          if(kind==='apron'&&p4.every(q=>q.y<beachHeight(q.u,q.v)-.032)&&n>2)continue;
          // The cave roof is sealed above the existing entrance arch, but
          // the face itself must not cover the drivable opening.
          const minU=Math.min(...p4.map(q=>q.u)),maxU=Math.max(...p4.map(q=>q.u));
          if(minU<435.8&&maxU>=435.8&&Math.min(...p4.map(q=>q.v))<caveV+caveHalf+2.2&&Math.max(...p4.map(q=>q.v))>caveV-caveHalf-2.2)continue;
          if((i+n)%2)indices.push(a,b,c,b,d,c);else indices.push(a,b,d,a,d,c);
        }
      }
    }
    if(!indices.length)return;
    B.VertexData.ComputeNormals(positions,indices,normals);
    let up=0;for(let i=1;i<normals.length;i+=3)up+=normals[i];
    if(up<0){for(let j=0;j<indices.length;j+=3)[indices[j+1],indices[j+2]]=[indices[j+2],indices[j+1]];normals.length=0;B.VertexData.ComputeNormals(positions,indices,normals);}
    // Smooth across sector boundaries using adjacent geometric samples.
    // Preserve the intentional hard crease between rock strata themselves.
    for(const i of [begin,end])for(let n=0;n<rows;n++){
      const r0=manorTerrainRings[(i+manorRenderSlices-1)%manorRenderSlices],r1=manorTerrainRings[(i+1)%manorRenderSlices];
      const a=manorTerrainPoint(r0,kind,n,first),b=manorTerrainPoint(r1,kind,n,first);
      const c=manorTerrainPoint(manorTerrainRings[i],kind,Math.max(0,n-1),first),d=manorTerrainPoint(manorTerrainRings[i],kind,Math.min(rows-1,n+1),first);
      const tx=b.x-a.x,ty=b.y-a.y,tz=b.z-a.z,rx=d.x-c.x,ry=d.y-c.y,rz=d.z-c.z;
      let x=ty*rz-tz*ry,y=tz*rx-tx*rz,z=tx*ry-ty*rx;
      if(y<0){x=-x;y=-y;z=-z;}const l=Math.hypot(x,y,z)||1,k=((i-begin)*rows+n)*3;
      normals[k]=x/l;normals[k+1]=y/l;normals[k+2]=z/l;
    }
    const m=new B.Mesh('Wayne Manor solid cliff terrain '+kind+' '+first+':'+sector,scene),data=new B.VertexData();
    // On the steep beds, blend triangle normals with the shared normals:
    // geological faces remain distinct without a low-poly grid appearance.
    if(kind==='bed'&&Math.floor(first/2)%2===1){
      const pp=[],nn=[],uv=[],cc=[],ix=[];
      for(let j=0;j<indices.length;j+=3){
        const ids=indices.slice(j,j+3),a=ids[0]*3,b=ids[1]*3,c=ids[2]*3;
        const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2],
          vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
        let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
        if(x*normals[a]+y*normals[a+1]+z*normals[a+2]<0){x=-x;y=-y;z=-z;}
        const mid=points[ids[1]],nearby=estateRoadBuckets.get(Math.floor(mid.u/estateRoadCell)+':'+Math.floor(mid.v/estateRoadCell))||[];
        let distance=Infinity;for(const j of nearby){const a=estatePath[j-1],b=estatePath[j],dx=b[0]-a[0],dz=b[1]-a[1],t=ecl(((mid.u-a[0])*dx+(mid.v-a[1])*dz)/(dx*dx+dz*dz),0,1);distance=Math.min(distance,Math.hypot(mid.u-a[0]-t*dx,mid.v-a[1]-t*dz));}
        const natural=esmooth((distance-roadHalf-1.5)/5);
        const faceting=(.22+.40*esmooth((.78-Math.abs(y))/.60))*natural;
        for(const k of ids){const p=k*3,nx=x*faceting+normals[p]*(1-faceting),ny=y*faceting+normals[p+1]*(1-faceting),nz=z*faceting+normals[p+2]*(1-faceting),len=Math.hypot(nx,ny,nz)||1;
          ix.push(pp.length/3);pp.push(...positions.slice(p,p+3));nn.push(nx/len,ny/len,nz/len);uv.push(...uvs.slice(k*2,k*2+2));cc.push(...colors.slice(k*4,k*4+4));}
      }
      Object.assign(data,{positions:pp,indices:ix,normals:nn,uvs:uv,colors:cc});
    }else Object.assign(data,{positions,indices,normals,uvs,colors});
    data.applyToMesh(m);m.parent=estateTerrainRoot;m.material=estateCliffMaterial;m.isPickable=false;
    m.isVisible=true;m.visibility=1;m.hasVertexAlpha=false;m.setEnabled(true);m.refreshBoundingInfo();
  }
  const manorSectorSize=112;
  for(let i=0;i<manorRenderSlices;i+=manorSectorSize){
    const end=Math.min(manorRenderSlices,i+manorSectorSize),sector=i/manorSectorSize;
    manorTerrainBand('cap',0,0,sector,i,end);
    for(let j=0;j<estateBeds.length-1;j+=2)manorTerrainBand('bed',j,Math.min(j+2,estateBeds.length-1),sector,i,end);
    manorTerrainBand('apron',0,0,sector,i,end);
  }
  estateTerrainRoot.setEnabled(true);
  function estateBorder(j,off,dy=0){
    const p=estatePath[j];
    if(j===0||j===estatePath.length-1)return [p[0]+off,eh[j]+dy,p[1]];
    const a=estatePath[j-1],b=estatePath[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    return [p[0]-dz/l*off,eh[j]+dy,p[1]+dx/l*off];
  }
  function estateStrip(name,left,right,dy,key,start=0,end=estatePath.length-1){
    const p=[],ix=[];
    for(let j=start;j<=end;j++){
      const width=1+Math.max(0,1-ed[j]/11)*((7.5-1.62)/roadHalf-1);
      p.push(estateBorder(j,left*width,dy),estateBorder(j,right*width,dy));
    }
    for(let j=0;j<end-start;j++){const a=j*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}
    estateMesh(name,p,ix,key);
  }
  estateStrip('Wayne Manor two-lane asphalt',-roadHalf,roadHalf,0,'asphalt');
  for(let j=1;j<estatePath.length-4;j++){
    if(ed[j]%9>ed[j]-ed[j-1])continue;
    let k=j+1;
    while(k<estatePath.length-2&&ed[k]-ed[j]<2.65)k++;
    estateStrip('painted lane divider',-.065,.065,.011,'yellowPaint',j,k);
  }
  function estateLantern(u,y,v,scale=1){eb('stone lantern pedestal',u,y+.54*scale,v,.84*scale,1.08*scale,.84*scale,'estateStone');eb('gold pedestal cap',u,y+1.1*scale,v,.98*scale,.16*scale,.98*scale,'estateGold');eb('amber lantern glazing',u,y+1.46*scale,v,.47*scale,.63*scale,.47*scale,'estateGlass');for(const dx of [-1,1])for(const dz of [-1,1])eb('brass lamp frame',u+dx*.24*scale,y+1.46*scale,v+dz*.24*scale,.055*scale,.67*scale,.055*scale,'estateGold');ec('lantern pointed cap',u,y+1.9*scale,v,.8*scale,.3*scale,'estateGold',.12*scale);}
  for(const side of [-1,1]){
    estateStrip('white estate road edge',side*(roadHalf-.30),side*(roadHalf-.18),.015,'paint');
    estateStrip('stone shoulder beyond asphalt',side*roadHalf,side*(roadHalf+.52),-.02,'estatePaving');
    const p=[],ix=[];for(let j=0;j<estatePath.length;j++){const a=estateBorder(j,side*roadHalf,.05);p.push(a,[a[0],Math.min(a[1]-.25,estateGround(a[0],a[2])-.38),a[2]]);}for(let j=0;j<estatePath.length-1;j++){const a=j*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}estateMesh('solid retaining walls below driveway',p,ix,'estateStone');
    let lamp=31;for(let j=0;j<estatePath.length-1;j++){const a=estateBorder(j,side*(roadHalf+.12),.43),b=estateBorder(j+1,side*(roadHalf+.12),.43);if(ed[j]>29&&ed[j]<el-6)eBeam('continuous curved stone parapet',a,b,.28,.66,'estateTrim');if(ed[j]>=lamp&&ed[j]<el-10){const [u,y,v]=estateBorder(j,side*(roadHalf+.48));estateLantern(u,y,v,.72);lamp+=12;}}
    const u=510+side*6.45;eb('open estate gate pillar',u,2.15,209,1.7,4.3,1.7,'estateStone');eb('gate pillar cap',u,4.30,209,2,.24,2,'estateTrim');estateLantern(u,4.43,209,.78);eb('gate wing stone wall',u+side*4,.75,209,6.1,1.5,.7,'estateStone');
  }
  const EY=estateY;
  eb('broad summit courtyard terrace',514,EY-.36,91.5,126,.72,99,'estatePaving');
  ec('circular courtyard inset',514,EY+.025,122,34,.05,'estatePaving');
  for(let j=0;j<64;j++){const a=j*Math.PI/32,b=(j+1)*Math.PI/32;eBeam('gold circular courtyard inlay',[514+Math.cos(a)*14.5,EY+.057,122+Math.sin(a)*14.5],[514+Math.cos(b)*14.5,EY+.057,122+Math.sin(b)*14.5],.085,.022,'estateGold');}
  ec('fountain stone base',514,EY+.23,122,10.9,.46,'estateTrim');
  const outer=Array.from({length:48},(_,j)=>{const a=j*Math.PI/24;return [514+5.4*Math.cos(a),EY+.75,122+5.4*Math.sin(a)];});
  estateRing('gold fountain rim',outer.map(([u,y,v])=>[514+(u-514)*.88,y,122+(v-122)*.88]),outer,'estateGold');
  estateRing('fountain stone basin wall',outer.map(([u,y,v])=>[u,EY+.23,v]),outer,'estateStone');
  // The fountain basin is circular, with animated water independent of the stone model.
  materials.estateWater.diffuseTexture=pondTexture.clone();materials.estateWater.emissiveColor.set(.055,.12,.15);
  materials.estateWater.specularPower=64;
  const estateFlowGroup=group('Wayne Manor live fountain',estateGroup.root);
  const waterDisc=(name,y,d)=>add(estateFlowGroup,B.MeshBuilder.CreateCylinder(name,{height:.032,diameter:d,tessellation:48},scene),514,EY+y,122,'estateWater');
  waterDisc('round reflective lower pool',.58,9.52);
  waterDisc('lower fountain bowl water',2.408,3.72);
  waterDisc('upper fountain bowl water',3.643,2.15);
  finish(estateFlowGroup);
  ec('fountain carved column',514,EY+1.4,122,1.6,1.65,'estateTrim',.84);ec('lower fountain bowl',514,EY+2.17,122,2.8,.46,'estateGold',4.05);ec('upper fountain column',514,EY+2.95,122,.73,1.25,'estateTrim',.38);ec('upper bowl',514,EY+3.48,122,1.65,.30,'estateGold',2.45);ec('finial',514,EY+3.94,122,.30,.65,'estateGold',.08);
  // Continuous flowing jets, falling droplets and expanding ripples. One dynamic
  // spray mesh instead of dozens of separate draw calls; updates only near the manor.
  const sprayMat=new B.StandardMaterial('Wayne Manor sparkling water',scene);
  sprayMat.diffuseColor.set(.43,.76,.85);sprayMat.emissiveColor.set(.17,.34,.40);sprayMat.specularColor.set(.6,.75,.8);sprayMat.alpha=.78;sprayMat.backFaceCulling=false;
  materials.estateSpray=sprayMat;
  const spraySpecs=[];
  for(let i=0;i<12;i++)for(let j=0;j<7;j++)spraySpecs.push({angle:i*Math.PI/6,phase:j/7,kind:0});
  for(let i=0;i<12;i++)for(let j=0;j<5;j++)spraySpecs.push({angle:i*Math.PI/6+.13,phase:j/5,kind:1});
  for(let i=0;i<8;i++)for(let j=0;j<4;j++)spraySpecs.push({angle:i*Math.PI/4,phase:j/4,kind:2});
  const sprayPos=new Float32Array(spraySpecs.length*18),sprayIx=[],sprayNormals=new Float32Array(sprayPos.length);
  const dropShape=[[0,1,0],[.7,0,0],[0,0,.7],[-.7,0,0],[0,0,-.7],[0,-1,0]];
  for(let i=0;i<spraySpecs.length;i++){
    const k=i*6;for(const [a,b,c] of [[0,1,2],[0,2,3],[0,3,4],[0,4,1],[5,2,1],[5,3,2],[5,4,3],[5,1,4]])sprayIx.push(k+a,k+b,k+c);
    for(let j=0;j<6;j++)sprayNormals.set(dropShape[j],i*18+j*3);
  }
  const spray=new B.Mesh('animated cascading fountain spray',scene),sprayData=new B.VertexData();
  Object.assign(sprayData,{positions:sprayPos,indices:sprayIx,normals:sprayNormals});sprayData.applyToMesh(spray,true);spray.parent=estateFlowGroup.root;spray.material=sprayMat;spray.isPickable=false;spray.alwaysSelectAsActiveMesh=true;
  const estateRipples=[];
  for(let i=0;i<4;i++){
    const m=new B.StandardMaterial('fountain ripple '+i,scene);m.diffuseColor.set(.50,.80,.86);m.emissiveColor.set(.13,.28,.34);m.alpha=.35;m.disableLighting=true;
    const ring=B.MeshBuilder.CreateTorus('expanding fountain water ripple',{diameter:2,thickness:.025,tessellation:48},scene),[x,z]=toWorld(514,122);
    ring.parent=estateFlowGroup.root;ring.position.set(x,EY+.609+i*.001,z);ring.material=m;ring.isPickable=false;estateRipples.push({ring,m});
  }
  function animateEstateFountain(u,v,t){
    const distance=Math.hypot(u-514,v-122),show=distance<170;
    if(estateFlowGroup.root.isEnabled(false)!==show)estateFlowGroup.root.setEnabled(show);
    if(!show)return;
    const tex=materials.estateWater.diffuseTexture;tex.uOffset=(t*.018)%1;tex.vOffset=(t*.012)%1;
    if(distance>100)return;
    for(let i=0;i<spraySpecs.length;i++){
      const o=spraySpecs[i],f=(t*(o.kind===0?.86:o.kind===1?.72:1.12)+o.phase)%1;
      let r,y;
      if(o.kind===0){r=1.80+2.45*f;y=2.43+(1-f)*.18+Math.sin(Math.PI*f)*1.0-1.83*f*f;}
      else if(o.kind===1){r=1.06+.82*f;y=3.66-1.23*f*f;}
      else {r=.10+.93*f;y=3.83+Math.sin(Math.PI*f)*.85-.18*f;}
      const [x,z]=toWorld(514+Math.cos(o.angle)*r,122+Math.sin(o.angle)*r),size=o.kind===0?.08:.052;
      for(let j=0;j<6;j++){const p=dropShape[j],offset=i*18+j*3;sprayPos[offset]=x+p[0]*size;sprayPos[offset+1]=EY+y+p[1]*size*1.9;sprayPos[offset+2]=z+p[2]*size;}
    }
    spray.updateVerticesData(B.VertexBuffer.PositionKind,sprayPos,false,false);
    for(let i=0;i<estateRipples.length;i++){const {ring,m}=estateRipples[i],f=(t*.39+i/estateRipples.length)%1,r=1.1+3.55*f;ring.scaling.set(r,1,r);m.alpha=.40*(1-f);}
  }
  animateEstateFountain(514,122,0);
  // Rebuilt solid architectural geometry, with windows and ornament on all elevations.
  function estateArch(name,u,v,y,w,h,face,key,depth=.02){const r=w/2,shoulder=h*.52,poly=[[-r,0],[r,0],[r,shoulder]];for(let j=1;j<=12;j++){const t=j/12,x=r*(1-2*t),yy=shoulder+(h-shoulder)*(1-Math.pow(Math.abs(1-2*t),1.5));poly.push([x,yy]);}const n=poly.length,p=[],ix=[],point=(a,b,d)=>face==='south'?[u+a,y+b,v+d]:face==='north'?[u-a,y+b,v-d]:face==='east'?[u+d,y+b,v-a]:[u-d,y+b,v+a];for(const d of [0,depth])for(const [a,b] of poly)p.push(point(a,b,d));for(let j=1;j<n-1;j++)ix.push(0,j+1,j,n,n+j,n+j+1);for(let j=0;j<n;j++){const k=(j+1)%n;ix.push(j,k,n+j,k,n+k,n+j);}estateMesh(name,p,ix,key);}
  // Survey the UNION of the mansion volumes, not the individual wing boundaries.
  const facadeVolumes=[
    {u:514,v:75,w:58,d:49,h:19.2},{u:475,v:76,w:25,d:43,h:18.6},{u:553,v:76,w:25,d:43,h:18.6},
    {u:514,v:100.3,w:16,d:3.4,h:23}
  ];
  const facadeTurrets=[481,547].flatMap(u=>[56,98].map(v=>({u,v,r:5.5,h:20.8})));
  const facadeInside=(u,v,y,owner)=>facadeVolumes.some(b=>b!==owner&&y<b.h+.05&&Math.abs(u-b.u)<b.w/2+.29&&Math.abs(v-b.v)<b.d/2+.29)||
    facadeTurrets.some(b=>b!==owner&&y<b.h+.05&&Math.hypot(u-b.u,v-b.v)<b.r+.13);
  const windowAudit={accepted:0,rejected:0};
  function exteriorWindow(u,v,y,w,h,face,owner){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0],t=[d[1],-d[0]];
    // Reject an entire frame if it is in, or partly hidden by, another wing or turret.
    for(const offset of [-w/2-.43,-w/4,0,w/4,w/2+.43])for(const height of [y-EY+.1,y-EY+h*.52,y-EY+h-.08]){
      if(facadeInside(u+d[0]*.66+t[0]*offset,v+d[1]*.66+t[1]*offset,height,owner))return false;
    }return true;
  }
  // One non-overlapping front surface per window. Frame, gold glazing, and mullions
  // are a single mipmapped artwork, not black polygons fighting the glass depth buffer.
  function windowContour(){const p=[[-1,0],[1,0],[1,.52]];for(let j=1;j<=20;j++){const t=j/20,x=1-2*t;p.push([x,.52+.48*(1-Math.pow(Math.abs(x),1.5))]);}return p;}
  const manorContour=windowContour();
  function manorWindowMaterial(key,grand=false){
    const tex=new B.DynamicTexture(key+' unified window face',{width:256,height:512},scene,true),c=tex.getContext();
    const trace=(sx,sy,base)=>{c.beginPath();for(let j=0;j<manorContour.length;j++){const [x,y]=manorContour[j],a=128+x*124*sx,b=508-(y*500*sy+base);j?c.lineTo(a,b):c.moveTo(a,b);}c.closePath();};
    c.fillStyle='#92818b';c.fillRect(0,0,256,512);
    trace(.98,.99,0);c.fillStyle='#c2a8a0';c.fill();
    trace(.88,.95,11);c.fillStyle='#685861';c.fill();
    trace(.80,.91,20);c.fillStyle='#53424a';c.fill();
    c.save();trace(.73,.88,26);c.clip();
    const amber=c.createLinearGradient(0,0,256,512);amber.addColorStop(0,'#b6783e');amber.addColorStop(.43,'#ffce7b');amber.addColorStop(1,'#e7a44e');
    c.fillStyle=amber;c.fillRect(0,0,256,512);
    c.fillStyle='rgba(255,240,186,.30)';c.fillRect(71,0,32,512);
    c.fillStyle='#55413a';
    for(const x of grand?[64,128,192]:[128])c.fillRect(x-(grand?2:3),0,grand?4:6,512);
    for(const y of grand?[190,310,414]:[244,368])c.fillRect(0,y-3,256,6);
    if(grand){
      // Inlaid bat crest: deliberately part of the same face, never a hovering black mesh.
      const shape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]];
      c.beginPath();shape.forEach(([x,y],j)=>{const a=128+x*83,b=175-y*65;j?c.lineTo(a,b):c.moveTo(a,b);});c.closePath();c.fillStyle='#27252e';c.fill();
    }
    c.restore();tex.update();tex.wrapU=B.Texture.CLAMP_ADDRESSMODE;tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;tex.anisotropicFilteringLevel=4;
    const m=new B.StandardMaterial(key,scene);m.diffuseTexture=tex;m.emissiveTexture=tex;m.emissiveColor.set(.48,.42,.34);m.specularColor.set(.07,.07,.07);m.backFaceCulling=false;materials[key]=m;
  }
  manorWindowMaterial('estateUnifiedWindow');manorWindowMaterial('estateUnifiedGrandWindow',true);
  function unifiedWindow(u,v,y,w,h,face,grand=false){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0],t=[d[1],-d[0]],front=grand?.86:.88,back=grand?.02:.05;
    const point=(a,b,z)=>[u+t[0]*a+d[0]*z,y+b,v+t[1]*a+d[1]*z],p=manorContour.map(([a,b])=>point(a*w/2,b*h,front));
    const verts=[],uv=[],normals=[],ix=[],normal=[-d[0],0,d[1]];
    // Convex arch face: every triangle shares a single plane and disjoint interior.
    for(let j=0;j<p.length;j++){const q=p[j],[x,z]=toWorld(q[0],q[2]);verts.push(x,q[1],z);normals.push(...normal);uv.push(.5+manorContour[j][0]*124/256,(4+manorContour[j][1]*500)/512);}
    for(let j=1;j<p.length-1;j++)ix.push(0,j,j+1);
    const mesh=new B.Mesh('one-piece Gothic window glazing and tracery',scene),data=new B.VertexData();Object.assign(data,{positions:verts,normals,indices:ix,uvs:uv});data.applyToMesh(mesh);
    add(estateGroup,mesh,-86,0,657.4,grand?'estateUnifiedGrandWindow':'estateUnifiedWindow');
    // Solid stone reveal sides only: no second front polygon hidden behind the glass.
    const sides=[],si=[];
    for(const z of [back,front])for(const [a,b] of manorContour)sides.push(point(a*w/2,b*h,z));
    for(let j=0;j<p.length;j++){const k=(j+1)%p.length,n=p.length;si.push(j,k,n+j,k,n+k,n+j);}
    estateMesh('solid sculpted window reveal sides',sides,si,'estateTrim',true);
  }
  function estateWindow(u,v,y,w,h,face,owner=null){
    const d=face==='south'?[0,1]:face==='north'?[0,-1]:face==='east'?[1,0]:[-1,0];
    if(owner&&!exteriorWindow(u,v,y,w,h,face,owner)){windowAudit.rejected++;return;}
    windowAudit.accepted++;
    unifiedWindow(u,v,y-.19,w+.70,h+.48,face);
    // Sill is physically below the face, not intersecting the glass or trim.
    eb('projecting carved stone window sill',u+d[0]*.40,y-.36,v+d[1]*.40,d[1]?w+.83:.99,.24,d[1]?.99:w+.83,'estateTrim');
  }
  function hipRoof(name,u,v,y,w,d,h){estateRoofShapes.push({u,v,y,w,d,h});const p=[],ix=[],rings=[[y,w/2,d/2],[y+h*.16,w*.47,d*.47],[y+h*.86,w*.29,.55],[y+h,w*.27,.24]];for(const [a,b,c] of rings)p.push([u-b,a,v-c],[u+b,a,v-c],[u+b,a,v+c],[u-b,a,v+c]);for(let k=0;k<3;k++)for(let j=0;j<4;j++){const a=k*4+j,b=k*4+(j+1)%4;ix.push(a,b,a+4,b,b+4,a+4);}ix.push(12,13,14,12,14,15);estateMesh(name,p,ix,'estateRoof',true);eb('gold roof cornice',u,y+.04,v,w+.24,.24,d+.24,'estateGold');eBeam('gold roof ridge',[u-w*.27,y+h+.16,v],[u+w*.27,y+h+.16,v],.21,.21,'estateGold');for(const side of [-1,1])ec('gilded roof finial',u+side*w*.27,y+h+.76,v,.46,1.5,'estateGold',.05);}
  function estateWall(name,u,v,w,d,height=8.1,bottom=0,key='estateStone',block=true){
    eb(name,u,EY+bottom+height/2,v,w,height,d,key);
    if(block&&bottom<2.2)estateWalls.push({u:u-w/2,v:v-d/2,w,d});
  }
  function estateWallLine(name,a,b,fixed,axis,gaps=[],height=8.1,outward=0){
    let cursor=a;
    const add=(lo,hi,h=height,bottom=0)=>{
      if(hi-lo<.05||h<=0)return;
      const mid=(lo+hi)/2,len=hi-lo,horizontal=axis==='u';
      if(horizontal)estateWall(name,mid,fixed,len,.55,h,bottom,'estateStone',bottom===0);
      else estateWall(name,fixed,mid,.55,len,h,bottom,'estateStone',bottom===0);
      if(!outward||!wallKit.slateWall)return;
      const rows=Math.max(1,Math.round(h/3.8)),storey=h/rows;
      const count=Math.max(1,Math.round(len/(storey*1.19))),width=len/count;
      const face=fixed+outward*.30,angle=horizontal?(outward>0?0:Math.PI):Math.atan2(-outward,0);
      for(let row=0;row<rows;row++)for(let i=0;i<count;i++){
        const pos=lo+(i+.5)*width;
        wallPart(estateGroup,'slateWall','estateStone',horizontal?pos:face,EY+bottom+(row+.5)*storey,horizontal?face:pos,width,storey,.39,angle);
      }
    };
    for(const [lo,hi] of gaps){add(cursor,lo);cursor=hi;}
    add(cursor,b);
    for(const [lo,hi] of gaps)add(lo,hi,height-5.9,5.9);
  }
  function estateBlock(u,v,w,d,h,rh){
    const x0=u-w/2,x1=u+w/2,z0=v-d/2,z1=v+d/2,central=u===514;
    // Upper stories remain a full exterior envelope; the ground floor is truly hollow.
    eb('upper storey manor masonry',u,EY+8.1+(h-8.1)/2,v,w,h-8.1,d,'estateStone');
    estateWallLine('north exterior masonry wall',x0,x1,z0,'u',[],8.1,-1);
    estateWallLine('south exterior masonry wall',x0,x1,z1,'u',central?[[510.9,517.1]]:[],8.1,1);
    estateWallLine('west masonry wall',z0,z1,x0,'v',central||u===553?[[71,79]]:[],8.1,u===475?-1:0);
    estateWallLine('east masonry wall',z0,z1,x1,'v',central||u===475?[[71,79]]:[],8.1,u===553?1:0);
    // No solid cornice crosses the playable interior. Exterior horizontal bands only.
    for(const y of [EY+.65,EY+6.1,EY+12.1,EY+h-.24]){
      for(const side of [-1,1]){
        if(central&&side===1&&y<EY+2){
          for(const x of [-1,1])eb('split stone exterior belt course',u+x*(w/4+1.55),y,z1,(w-6.2)/2,.37,.58,'estateTrim');
        }else eb('exterior horizontal stone belt course',u,y,v+side*d/2,w+.12,.37,.58,'estateTrim');
        if(!central&&((side===-1&&u===475)||(side===1&&u===553)))eb('side exterior stone belt course',u+side*w/2,y,v,.58,.37,d+.12,'estateTrim');
      }
    }
    if(wallKit.slateCorner){
      const exposed=central?[]:u===475?[-1]:[1];
      for(const side of exposed)for(const end of [-1,1]){
        quoinStack(estateGroup,'slateCorner','estateStone',u,v,w+.08,d+.08,EY+8.1,h-8.1,1.52,[side,end]);
        quoinStack(estateGroup,'slateCorner','estateStone',u,v,w+.61,d+.61,EY,8.1,1.52,[side,end]);
      }
    }
    hipRoof('steep slate roof',u,v,EY+h,w+.9,d+.9,rh);
    const owner=facadeVolumes.find(b=>b.u===u&&b.v===v);
    const nx=Math.max(2,Math.floor(w/6.5)),nz=Math.max(2,Math.floor(d/7.2));
    for(const face of ['north','south'])for(let j=0;j<nx;j++)for(let floor=0;floor<3;floor++){const x=u-w/2+(j+.5)*w/nx;if(face==='south'&&Math.abs(x-514)<8&&v+d/2>98)continue;estateWindow(x,v+(face==='south'?1:-1)*(d/2+.015),EY+1.1+floor*6,2.55,4.15,face,owner);}
    for(const face of ['east','west'])for(let j=0;j<nz;j++)for(let floor=0;floor<3;floor++)estateWindow(u+(face==='east'?1:-1)*(w/2+.015),v-d/2+(j+.5)*d/nz,EY+1.1+floor*6,2.55,4.15,face,owner);
    for(const side of [-1,1]){eb('stone chimney',u+side*w*.31,EY+h+rh*.6,v-3,2,7,2.3,'estateStone');eb('chimney lip',u+side*w*.31,EY+h+rh*.6+3.5,v-3,2.4,.4,2.7,'estateTrim');}
  }
  function buildManorTurretStone(){
    const source=wallKit.slateWall;
    if(!source)return null;
    const vertices=new Float32Array(Uint8Array.from(atob(source.p),c=>c.charCodeAt(0)).buffer);
    const faces=new Uint16Array(Uint8Array.from(atob(source.ix),c=>c.charCodeAt(0)).buffer);
    const positions=[],indices=[],normals=[],uvs=[];
    const segments=9,rows=6,height=20.8,baseRadius=5.07;
    for(let row=0;row<rows;row++)for(let section=0;section<segments;section++){
      const start=positions.length/3;
      for(let i=0;i<vertices.length;i+=3){
        const t=vertices[i]+.5;
        const angle=(section+t+row*.5)*Math.PI*2/segments;
        const radius=baseRadius+vertices[i+2]*.53;
        positions.push(radius*Math.cos(angle),(row+vertices[i+1]+.5)*height/rows,radius*Math.sin(angle));
        uvs.push(t,vertices[i+1]+.5);
      }
      for(const face of faces)indices.push(start+face);
    }
    B.VertexData.ComputeNormals(positions,indices,normals);
    // The donor front points toward +Z. The angle mapping keeps that winding outward.
    const data=new B.VertexData();Object.assign(data,{positions,indices,normals,uvs});
    const mesh=new B.Mesh('Wayne Manor continuous curved slate shell',scene);
    data.applyToMesh(mesh);mesh.material=materials.estateStone;
    mesh.isVisible=false;mesh.isPickable=false;
    return mesh;
  }
  const manorTurretStone=buildManorTurretStone();
  function manorTurret(u,v){
    if(!manorTurretStone){ec('octagonal turret masonry',u,EY+10.4,v,11,20.8,'estateStone');return;}
    const backing=B.MeshBuilder.CreateCylinder('Turret inner masonry and mortar bed',{diameter:9.99,height:20.8,tessellation:48},scene);
    add(estateGroup,backing,u,EY+10.4,v,'estateStone');
    const skin=manorTurretStone.createInstance('Curved sculpted slate turret');
    const [x,z]=toWorld(u,v);skin.position.set(x,EY,z);skin.parent=estateGroup.root;skin.isVisible=true;skin.isPickable=false;
  }
  estateBlock(514,75,58,49,19.2,13.6);estateBlock(475,76,25,43,18.6,10);estateBlock(553,76,25,43,18.6,10);
  for(const u of [481,547])for(const v of [56,98]){manorTurret(u,v);estateWalls.push({u:u-5.0,v:v-5.0,w:10,d:10});for(let floor=0;floor<3;floor++){ec('turret story band',u,EY+floor*6.1+.65,v,11.6,.42,'estateTrim');for(const [face,du,dv] of [['north',0,-1],['south',0,1],['east',1,0],['west',-1,0]])estateWindow(u+du*5.20,v+dv*5.20,EY+1.1+floor*6.1,2.45,4.2,face,facadeTurrets.find(t=>t.u===u&&t.v===v));}ec('turret gold eave',u,EY+20.65,v,12.1,.56,'estateGold');ec('turret slate pavilion',u,EY+25.4,v,12.3,9.6,'estateRoof',.34);ec('turret gold finial',u,EY+30.7,v,.64,1.9,'estateGold',.04);}
  eb('central projecting upper tower bay',514,EY+8.1+(23-8.1)/2,100.3,16,23-8.1,3.4,'estateStone');
  estateWallLine('projecting vestibule side wall',98.85,102.0,506,'v');
  estateWallLine('projecting vestibule side wall',98.85,102.0,522,'v');
  estateWallLine('front vestibule masonry with open door aperture',506,522,102.0,'u',[[511.0,517.0]],8.1,1);
  // More faithful pointed central gable, gold-edged masonry and steep roof silhouette.
  const gp=[[504,EY+22.8,102.1],[524,EY+22.8,102.1],[514,EY+34.0,102.1],[504,EY+22.8,99.0],[524,EY+22.8,99.0],[514,EY+34.0,99.0]];
  estateMesh('central Gothic gable solid sculpture',gp,[0,1,2,3,5,4,0,3,4,0,4,1,0,2,5,0,5,3,1,4,5,1,5,2],'estateRoof',true);
  for(const side of [-1,1])eBeam('gilded central gable rake',[514+side*10,EY+22.8,102.27],[514,EY+34,102.27],.35,.35,'estateGold');
  ec('central gilded spire',514,EY+35.05,102.0,.76,2.1,'estateGold',.045);
  unifiedWindow(514,102.12,EY+8,12.2,14.5,'south',true);
  function estateBat(u,v,y,w,key){const shape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]],p=[[u,y,v],...shape.map(([a,b])=>[u+a*w*.5,y+b*w*.5,v])],ix=[];for(let j=1;j<p.length;j++)ix.push(0,j,j===p.length-1?1:j+1);estateMesh('sculpted bat crest',p,ix,key);}
  // Real open arch, rather than a filled decorative polygon in front of the door.
  for(const side of [-1,1]){
    eb('carved door jamb',514+side*3.12,EY+2.53,102.34,.53,5.06,.75,'estateTrim');
    eb('gilded inner doorway molding',514+side*2.84,EY+2.5,102.77,.10,5,.14,'estateGold');
  }
  for(let j=0;j<20;j++){
    const a=j*Math.PI/20,b=(j+1)*Math.PI/20,r=3.12;
    eBeam('carved doorway voussoir',[514+r*Math.cos(a),EY+4.95+2.35*Math.sin(a),102.41],[514+r*Math.cos(b),EY+4.95+2.35*Math.sin(b),102.41],.54,.59,'estateTrim');
    eBeam('gold doorway arch inner trim',[514+2.84*Math.cos(a),EY+4.95+2.10*Math.sin(a),102.77],[514+2.84*Math.cos(b),EY+4.95+2.10*Math.sin(b),102.77],.105,.105,'estateGold');
  }
  // Door leaves are independently hinged meshes. No permanent invisible wall behind them.
  const estateDoorGroup=group('Manor hinged front doors',estateGroup.root),estateDoorLeaves=[];
  for(const side of [-1,1]){
    const hinge=node('manor door hinge',estateDoorGroup.root),[x,z]=toWorld(514+side*2.78,102.57);
    hinge.position.set(x,EY,z);
    const leaf=(name,x,y,z,w,h,d,key)=>{const m=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);m.parent=hinge;m.position.set(x,y,z);m.material=materials[key];return m;};
    leaf('solid carved walnut door',side*1.39,2.78,0,2.76,5.56,.19,'estateDoor');
    for(const y of [1.34,3.68]){leaf('recessed dark timber panel',side*1.39,y,.115,2.14,1.80,.07,'estateDark');leaf('raised walnut panel',side*1.39,y,.165,1.91,1.57,.08,'estateDoor');}
    leaf('brass door pull',side*2.45,2.75,.21,.13,.63,.16,'estateGold');
    estateDoorLeaves.push({hinge,side});
  }
  function estateOpenDoor(){estateDoorOpen=true;for(const {hinge,side} of estateDoorLeaves)hinge.rotation.y=side*Math.PI*.48;}

  for(const side of [-1,1]){ec('portico stone column',514+side*6.8,EY+4.4,106,1.45,8.8,'estateTrim',1.12);estateWalls.push({u:514+side*6.8-.75,v:105.25,w:1.5,d:1.5});eb('gold column capital',514+side*6.8,EY+8.75,106,1.9,.56,1.9,'estateGold');estateLantern(514+side*9.3,EY,104.5,.9);}
  eb('portico cornice',514,EY+9.15,104.5,17.1,.7,7.1,'estateTrim');hipRoof('portico pediment',514,104.5,EY+9.55,17.5,7.4,3.8);
  function estateRail(a,b){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2.2);eBeam('stone terrace top rail',[a[0],EY+1.03,a[1]],[b[0],EY+1.03,b[1]],.3,.28,'estateTrim');for(let j=0;j<=n;j++){const t=j/n,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;if(j%4===0)estateLantern(u,EY,v,.72);else ec('stone baluster',u,EY+.5,v,.33,.95,'estateTrim',.27);}}
  estateRail([451,42],[451,141]);estateRail([577,42],[577,141]);estateRail([451,141],[501,141]);estateRail([519,141],[577,141]);estateRail([451,42],[577,42]);
  for(const u of [469,559]){eb('dark hanging manor banner',u,EY-2.1,141.15,5.2,4.2,.14,'estateDark');estateBat(u,141.26,EY-1.85,3.6,'estateGold');}
  // Faint, worn-in tire grooves follow the beach contours and break at the
  // causeway and cave approach. Vertex tint softens both edges of each groove.
  const trackMaterial=new B.StandardMaterial('compacted sand in tire grooves',scene);
  trackMaterial.diffuseColor.set(.37,.32,.27);trackMaterial.disableDepthWrite=true;
  trackMaterial.useVertexColor=true;trackMaterial.backFaceCulling=false;
  materials.estateTracks=trackMaterial;
  const trackP=[],trackI=[],trackColors=[];
  for(const offset of [-1.08,1.08]){
    for(let j=0;j<=240;j++){
      const a=j*Math.PI/120,r=.882+.016*Math.sin(a*3+.62)+.013*Math.cos(a*5);
      const alpha=.24*esmooth((Math.abs(Math.cos(a))-.07)/.12+Math.max(0,-Math.sin(a))*4)
        *esmooth((Math.abs(Math.sin(a))-.10)/.22+Math.max(0,Math.cos(a))*3)
        *(.46+.52*esmooth(.48+.51*Math.cos(a*17+.4)));
      for(let k=-1;k<=1;k++){
        const [u,v]=manorCoastAt(a,r+(offset+k*.20)/128),[x,z]=toWorld(u,v);
        trackP.push(x,beachHeight(u,v)+.002,z);
        trackColors.push(1,1,1,k===0?alpha:0);
      }
      if(j){const d=trackP.length/3-1;for(let k=-1;k<=0;k++){const b=d+k,c=b-3;trackI.push(c-1,b-1,c,b-1,b,c);}}
    }
  }
  const trackMesh=new B.Mesh('worn coastal trail grooves',scene),trackData=new B.VertexData(),trackNormals=[];
  B.VertexData.ComputeNormals(trackP,trackI,trackNormals);
  Object.assign(trackData,{positions:trackP,indices:trackI,normals:trackNormals,colors:trackColors});
  trackData.applyToMesh(trackMesh);trackMesh.hasVertexAlpha=true;add(estateGroup,trackMesh,-86,0,657.4,'estateTracks',false);
  // Distinct raised roof dormers on the front and rear wings; physical frames and pitched caps.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    for(const side of [-1,1])for(const x of (w>40?[-18,18]:[-6,6])){
      const z=v+side*d*.34,y=EY+h+rh*.28;
      eb('projecting dormer masonry',u+x,y+1.4,z,3.8,3.2,4.0,'estateStone');
      hipRoof('pitched dormer cap',u+x,z,y+2.9,4.1,4.5,2.4);
      estateWindow(u+x,z+side*2.03,y+.1,2.0,2.6,side>0?'south':'north');
    }
  }
  // Recessed arch decoration along the high summit retaining facade.
  for(const u of [456,465,474,483,492,535,544,553,562,571]){
    estateArch('summit retaining masonry arch',u,141.08,EY-5.0,5.0,4.5,'south','estateTrim',.20);
    estateArch('inset retaining arch stone shadow',u,141.31,EY-4.8,4.45,4.05,'south','estateRock',.04);
  }
  // Architectural depth: raised pilasters, capitals, stone courses and ornate roof cresting.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    for(const face of [-1,1])for(let n=0;n<=Math.floor(w/6.5);n++){
      const x=u-w/2+n*w/Math.floor(w/6.5),z=v+face*(d/2+.22);
      if(face===1&&u===514&&Math.abs(x-514)<8)continue;
      eb('raised Gothic facade pilaster',x,EY+h*.50,z,.46,h-.65,.48,'estateTrim');
      eb('carved pilaster capital',x,EY+h-.57,z,.93,.62,.75,'estateTrim');
      eb('pilaster plinth',x,EY+.38,z,.90,.76,.70,'estateStone');
    }
    for(const face of [-1,1])for(let n=0;n<Math.floor(w/1.8);n++){
      const x=u-w/2+.9+n*1.8,z=v+face*d/2;
      eb('gilded eave dentil',x,EY+h-.33,z,.24,.31,.36,'estateGold');
    }
    for(let n=0;n<=Math.floor(w*.54/1.75);n++){
      const x=u-w*.27+n*1.75;
      ec('ornate gold roof crest spike',x,EY+h+rh+.48,v,.30,.70,'estateGold',.025);
    }
  }
  for(const u of [481,547])for(const v of [56,98])for(let n=0;n<8;n++){
    const a=n*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
    eb('turret vertical stone rib',u+dx*5.1,EY+10.15,v+dz*5.1,.30,19.2,.30,'estateTrim');
  }
  // 1. Central cathedral-like front: layered pointed stone moldings, gold tracery,
  // and carved narrow pinnacles. The center glass and crest stay unobstructed.
  for(const side of [-1,1]){
    const u=514+side*8.4;
    eb('tall carved entrance tower buttress',u,EY+15.9,102.3,.95,15.4,1.1,'estateTrim');
    ec('Gothic buttress pointed finial',u,EY+24.1,102.3,1.05,2.5,'estateGold',.04);
  }
  // 2. Sculpted roof slate courses follow the actual hipped roof geometry.
  for(const [u,w,d,v,h,rh] of [[514,58,49,75,19.2,13.6],[475,25,43,76,18.6,10],[553,25,43,76,18.6,10]]){
    const rw=w+.9,rd=d+.9,rs=[[0,rw/2,rd/2],[.16,rw*.47,rd*.47],[.86,rw*.29,.55],[1,rw*.27,.24]];
    for(let k=1;k<Math.ceil(rh/.80);k++){
      const t=k*.80/rh,idx=rs.findIndex(a=>a[0]>=t);if(idx<1)continue;
      const a=rs[idx-1],b=rs[idx],f=(t-a[0])/(b[0]-a[0]),x=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f,y=EY+h+t*rh+.04;
      for(const side of [-1,1]){
        eBeam('raised overlapping slate roof course',[u-x,y,v+side*(z+.05)],[u+x,y,v+side*(z+.05)],.075,.10,'estateRoof');
        eBeam('raised hipped roof side slate course',[u+side*(x+.05),y,v-z],[u+side*(x+.05),y,v+z],.075,.10,'estateRoof');
      }
    }
  }
  // 3. Rounded bay towers receive continuous carved rings and a tiered roof rib system.
  for(const u of [481,547])for(const v of [56,98]){
    for(const y of [EY+.35,EY+5.75,EY+11.85,EY+18.0,EY+20.05]){
      ec('projecting turret carved stone belt',u,y,v,11.45,.23,'estateTrim');
      ec('turret shadow-line molding',u,y-.17,v,11.18,.09,'estateDark');
    }
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
      eBeam('gold-edged turret roof standing seam',[u+dx*6.06,EY+20.65,v+dz*6.06],[u+dx*.20,EY+30.18,v+dz*.20],.14,.14,'estateGold');
    }
  }
  // 4. Portico becomes a proper carved triangular pediment with stepped cornices.
  const front=108.37,base=EY+9.70;
  const ped=[[505.3,base,front],[522.7,base,front],[514,base+3.55,front],[505.3,base,front-.55],[522.7,base,front-.55],[514,base+3.55,front-.55]];
  estateMesh('solid front classical entrance pediment',ped,[0,1,2,3,5,4,0,3,4,0,4,1,0,2,5,0,5,3,1,4,5,1,5,2],'estateTrim',true);
  for(const side of [-1,1]){
    eBeam('pediment gilded sloping cornice',[514+side*8.9,base-.05,front+.16],[514,base+3.7,front+.16],.24,.31,'estateGold');
    ec('carved portico column plinth',514+side*6.8,EY+.26,106,2.0,.52,'estateTrim',1.74);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
      eBeam('portico fluted column relief',[514+side*6.8+dx*.69,EY+.56,106+dz*.69],[514+side*6.8+dx*.56,EY+8.35,106+dz*.56],.085,.085,'estateStone');
    }
  }
  estateBat(514,front+.22,base+1.35,3.15,'estateGold');
  // 5. Courtyard grand circular stone paving, framed planters and carved terrace piers.
  for(let j=0;j<72;j++){
    const a=j*Math.PI/36,b=(j+1)*Math.PI/36;
    eBeam('courtyard outer brass circular inlay',[514+Math.cos(a)*16.45,EY+.070,122+Math.sin(a)*16.45],[514+Math.cos(b)*16.45,EY+.070,122+Math.sin(b)*16.45],.14,.025,'estateGold');
    if(j%3===0){
      const r1=11.6,r2=14.35;
      eBeam('courtyard radial stone joint',[514+Math.cos(a)*r1,EY+.066,122+Math.sin(a)*r1],[514+Math.cos(a)*r2,EY+.066,122+Math.sin(a)*r2],.075,.018,'estateDark');
    }
  }
  for(const u of [455,573])for(const v of [46,137]){
    eb('monumental carved terrace corner pier',u,EY+.78,v,1.65,1.56,1.65,'estateStone');
    eb('projecting corner pier cap',u,EY+1.61,v,2.0,.21,2.0,'estateTrim');
    estateLantern(u,EY+1.72,v,.85);estateFixtures.push({u:u-.94,v:v-.94,w:1.88,d:1.88});
  }
  // 1. Ornate carved stone quoins on exposed outer mansion corners.
  for(const [u,v,du,dv] of [[462.5,54.5,-1,-1],[462.5,97.5,-1,1],[565.5,54.5,1,-1],[565.5,97.5,1,1],[485,50.5,-1,-1],[543,50.5,1,-1]]){
    for(let n=0;n<15;n++){
      const y=EY+.65+n*1.16,wide=n%2===0?1.14:.72;
      eb('alternating carved corner quoin',u+du*.18,y,v+dv*.18,wide,.84,.67,'estateTrim');
      eb('return face corner quoin',u+du*.20,y,v+dv*.17,.67,.84,wide,'estateTrim');
    }
  }
  // 2. Four projecting upper-storey balconies with real stone supports and railings.
  for(const [u,v,side] of [[469,97.5,1],[559,97.5,1],[469,54.5,-1],[559,54.5,-1]]){
    const y=EY+6.68,z=v+side*1.28;
    eb('sculpted balcony stone platform',u,y,z,5.25,.40,2.72,'estateTrim');
    eb('balcony layered cornice',u,y-.28,z,5.0,.20,2.47,'estateStone');
    for(const dx of [-1.65,1.65])eBeam('carved balcony corbel',[u+dx,y-.30,v+side*2.05],[u+dx,y-1.36,v+side*.30],.47,.54,'estateTrim');
    for(let j=0;j<8;j++)ec('balcony turned stone baluster',u-2.36+j*.67,y+.72,v+side*2.68,.22,.99,'estateTrim',.17);
    eBeam('balcony brass top railing',[u-2.55,y+1.23,v+side*2.68],[u+2.55,y+1.23,v+side*2.68],.20,.22,'estateGold');
    for(const dx of [-2.45,2.45]){for(let j=0;j<3;j++)ec('balcony return baluster',u+dx,y+.72,v+side*(.65+j*.73),.21,.99,'estateTrim',.17);eBeam('balcony side top rail',[u+dx,y+1.23,v+side*.44],[u+dx,y+1.23,v+side*2.68],.20,.22,'estateGold');}
  }
  // 3. Chimney stacks receive twin clay pots, stepped caps and recessed bands.
  for(const [u,w,v,h,rh] of [[514,58,75,19.2,13.6],[475,25,76,18.6,10],[553,25,76,18.6,10]])for(const side of [-1,1]){
    const x=u+side*w*.31,z=v-3,y=EY+h+rh*.6+3.72;
    eb('chimney upper carved crown',x,y+.10,z,2.16,.22,2.46,'estateStone');
    for(const dx of [-.52,.52]){
      ec('tall terracotta chimney pot',x+dx,y+.56,z,.73,.86,'terracotta',.61);
      ec('chimney pot thick rim',x+dx,y+1.03,z,.84,.15,'terracotta');
      ec('dark recessed chimney flue',x+dx,y+1.111,z,.52,.023,'estateDark');
    }
  }
  // 4. Formal courtyard planted beds with sculpted shrubs, flower groupings and benches.
  for(const u of [489,539])for(const v of [115,130]){
    const y=EY,rx=3.1,rz=1.65;
    const out=Array.from({length:32},(_,j)=>{const a=j*Math.PI/16;return [u+rx*Math.cos(a),y+.58,v+rz*Math.sin(a)];});
    const inn=out.map(([a,b,c])=>[u+(a-u)*.87,b,v+(c-v)*.78]);
    estateRing('formal carved oval planter coping',inn,out,'estateTrim');
    estateRing('solid raised stone planter wall',out.map(([a,b,c])=>[a,y+.02,c]),out,'estateStone');
    surface(estateGroup,'formal planter soil',inn.map(([a,b,c])=>[a,c]),y+.51,'loam');
    for(let j=0;j<5;j++){const x=u+(j-2)*.96;shrub(estateGroup,x,v,.68,y+.52);for(const side of [-1,1]){const flower=add(estateGroup,B.MeshBuilder.CreateSphere('small manor garden blossom',{diameter:.20,segments:5},scene),x,y+.78,v+side*.82,j%2?'flowerRose':'flowerCream');flower.scaling.y=.60;}}
    estateFixtures.push({u:u-rx,v:v-rz,w:rx*2,d:rz*2});
    const bv=v+(v<122?-3:3);
    eb('courtyard carved stone bench seat',u,y+.59,bv,3.1,.22,.83,'estateTrim');
    for(const dx of [-1.13,1.13])eb('courtyard bench carved foot',u+dx,y+.27,bv,.34,.53,.66,'estateStone');
    estateFixtures.push({u:u-1.55,v:bv-.42,w:3.1,d:.84});
  }
  // 5. Decorative estate lanterns and gold crest medallions on the entrance wings.
  for(const side of [-1,1]){
    const u=514+side*10.2,z=99.87;
    eb('wall lantern carved mounting plaque',u,EY+4.60,z,.74,1.50,.30,'estateTrim');
    eBeam('wall lantern projecting brass bracket',[u,EY+4.12,z],[u,EY+4.63,z+.83],.14,.14,'estateGold');
    eb('warm glass hanging entrance lantern',u,EY+4.08,z+.83,.53,.82,.53,'estateGlass');
    for(const dx of [-1,1])for(const dz of [-1,1])eb('wall lantern bronze frame',u+dx*.29,EY+4.08,z+.83+dz*.29,.07,.90,.07,'estateGold');
    ec('wall lantern pointed cap',u,EY+4.63,z+.83,.84,.31,'estateGold',.13);
    ec('wall lantern drop finial',u,EY+3.57,z+.83,.22,.34,'estateGold',.06);
  }
  console.info('Wayne Manor exterior window audit',windowAudit);
  // Front landing and short, walkable decorative threshold; no tall stair blocker.
  eb('wide manor porch landing',514,EY+.035,105.5,15.5,.07,6.5,'estateTrim');
  // Actual playable ground-floor rooms. Separate wall collision matches the physical layout.
  const floorMat='estatePaving';
  eb('grand hall polished floor',514,EY+.025,75,57.3,.05,48.4,floorMat);
  for(const u of [475,553])eb('wing polished floor',u,EY+.025,76,24.3,.05,42.2,floorMat);
  eb('vestibule polished floor',514,EY+.026,100.5,15.4,.052,4.1,floorMat);
  for(const u of [475,553])eb('wing paneled ceiling',u,EY+7.92,76,24.1,.18,42.1,'estateTrim');
  eb('great hall coffered ceiling',514,EY+7.94,75,57.2,.16,48.3,'estateTrim');
  const interiorGroup=group('Wayne Manor furnished ground floor',estateGroup.root);
  function ib(name,u,y,v,w,h,d,key,collision=false){const m=box(interiorGroup,name,u,EY+y,v,w,h,d,key);if(collision)estateFixtures.push({u:u-w/2,v:v-d/2,w,d});return m;}
  function ic(name,u,y,v,d,h,key,top=d){return cylinder(interiorGroup,name,u,EY+y,v,d,h,key,top);}
  // Symmetrical entry hall runner, decorative paneling, chandeliers and columns.
  ib('long crimson entrance runner',514,.065,86,6.8,.035,23.5,'rug');
  for(const side of [-1,1]){
    ib('runner gold border',514+side*3.25,.085,86,.12,.022,23.3,'estateGold');
    for(const z of [62,84,94]){
      ic('marble foyer pillar',514+side*10,3.72,z,1.20,7.44,'estateTrim',1.05);
      ic('gold pillar capital',514+side*10,7.28,z,1.61,.37,'estateGold');
      estateFixtures.push({u:514+side*10-.68,v:z-.68,w:1.36,d:1.36});
    }
  }
  for(const z of [65,86]){
    ic('chandelier central stem',514,6.62,z,.12,1.5,'estateGold');
    ic('chandelier brass bowl',514,5.96,z,1.25,.20,'estateGold',1.65);
    for(let j=0;j<8;j++){const a=j*Math.PI/4,u=514+Math.cos(a)*1.15,v=z+Math.sin(a)*1.15;ic('chandelier warm candle',u,6.10,v,.20,.32,'estateGlass');}
  }
  // Furnished west library and east lounge, connected by open internal doorways.
  for(const side of [-1,1]){
    const u=514+side*39;
    for(const z of [59,65,87,93]){
      ib(side<0?'library timber bookshelf':'lounge timber display cabinet',u+side*10,2.05,z,1.2,4.10,4.0,'timber',true);
      for(const y of [.76,1.60,2.44,3.28])ib('wood shelf ledge',u+side*9.32,y,z,.16,.10,3.85,'estateTrim');
      if(side<0)for(let j=0;j<7;j++)for(let k=0;k<4;k++)ib('individual library book',u+side*9.18,.98+k*.84,z-1.53+j*.46,.27,.36+(j%3)*.10,.28,['rug','estateRoof','estateGold','estateDark'][j%4]);
    }
    ib('wing area rug',u,.06,76,10,.03,13,'rug');
    ib(side<0?'library reading table':'lounge coffee table',u, .83,76,3.2,.20,2.0,'timber',true);
    for(const dx of [-1,1])for(const dz of [-1,1])ib('carved table leg',u+dx*1.25,.38,76+dz*.72,.15,.76,.15,'estateDoor');
    for(const z of [71,81]){
      ib('velvet settee seat',u,.54,z,3.3,.64,1.16,'velvet',true);
      ib('velvet settee back',u,1.05,z+(z<76?-.45:.45),3.3,.95,.28,'velvet');
      for(const x of [-1,1])ib('settee carved arm',u+x*1.55,.90,z,.23,.70,1.18,'estateDoor');
    }
  }
  // Large rear fireplace and a sculpted decorative mantel in the great hall.
  ib('fireplace stone surround',514,2.0,51.05,6.8,4.0,1.0,'estateTrim',true);
  ib('recessed dark fireplace opening',514,1.35,51.61,4.7,2.5,.10,'estateDark');
  ib('ornate fireplace mantel',514,3.86,51.75,7.2,.44,1.45,'estateGold');
  finish(interiorGroup);
  interiorGroup.root.setEnabled(false);
  // Batcave entrance: reconstructed from the uploaded faceted rock / angular
  // reinforced arch maquette. Its original solid tunnel is intentionally not imported.
  const caveGroup=group('Batcave actual carved drive-through entrance',estateGroup.root);
  for(const [key,hex] of Object.entries({caveFrame:'#4c4b59',caveEdge:'#777583',caveInner:'#31313c',caveRock:'#434353',caveCyan:'#49b9df',caveWarm:'#e5af62',cavePoolBed:'#254b59',caveDrain:'#333a44'})){
    const m=new B.StandardMaterial(key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.12,.12,.15);m.backFaceCulling=false;
    if(key==='caveCyan')m.emissiveColor.set(.14,.56,.74);
    if(key==='caveWarm')m.emissiveColor.set(.60,.35,.12);
    materials[key]=m;
  }
  const cb=(name,u,y,v,w,h,d,key)=>box(caveGroup,name,u,y,v,w,h,d,key);
  const cbeam=(name,a,b,w,h,key)=>beam(caveGroup,name,a,b,w,h,key);
  // Real 15.6m clear-width tunnel, standing sides and an angular vaulted roof.
  const section=[[-6.45,0],[-6.45,3.05],[-4.95,5.78],[-2.75,7.13],[0,7.55],[2.75,7.13],[4.95,5.78],[6.45,3.05],[6.45,0]].map(([z,y])=>[z*caveHalf/6.45,y]);
  for(const key of ['caveFrame','caveInner','caveRock']){
    materials[key].diffuseTexture=arkhamStone.diffuseTexture;
    materials[key].bumpTexture=arkhamStone.bumpTexture;
    materials[key].specularColor.set(.032,.037,.048);
  }
  function caveShell(name,stations,profiles,key){
    const p=[],ix=[],n=profiles[0].length;
    for(let j=0;j<stations.length;j++)for(const [z,y] of profiles[j])p.push([stations[j],y,caveV+z]);
    for(let j=0;j<stations.length-1;j++)for(let k=0;k<n-1;k++){
      const a=j*n+k,b=a+1,c=a+n,d=c+1;
      if((j+k)%2)ix.push(a,b,d,a,d,c);else ix.push(a,b,c,b,d,c);
    }
    return estateMesh(name,p,ix,key,false,caveGroup);
  }
  const profileDetail=Array.from({length:33},(_,i)=>{
    const j=Math.min(7,Math.floor(i/4)),t=i/4-j,a=section[j],b=section[j+1];
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  });
  const stations=Array.from({length:31},(_,j)=>435.6+j*1.28);
  caveShell('layered bedrock lining in the Batcave approach',stations,stations.map((u,j)=>profileDetail.map(([z,y],k)=>{
    const face=sampleCliffFace(Math.floor(j/5)%6,Math.floor(k/11),j/5%1,k/32);
    const bedding=.06*Math.sin(k*1.7+j*.2)+.08*Math.sin(k*.82-j*.33);
    const relief=.32+face*.26+bedding+.16*Math.sin(j*.53+k*.46);
    return [z+Math.sign(z)*relief*(.62+.38*Math.abs(z)/caveHalf),y?y+relief:0];
  })),'caveRock');
  // Connect the mountain cut to the open portal with a thick, stratified
  // rock collar. Only the sides and the lintel have faces.
  const collarP=[],collarI=[];
  for(let j=0;j<=9;j++){
    const t=j/9;
    for(let k=0;k<profileDetail.length;k++){
      const [z,y]=profileDetail[k],v=caveV+z*(1.04+.77*t);
      const face=sampleCliffFace((Math.floor(k/6)+1)%6,j%3,k/32,t);
      const u=435.86+.53*t+.22*face*t;
      const shoulder=estateGround(436.2,v);
      const edgeY=y===0?beachHeight(u,v):Math.max(y+.48,shoulder+.12);
      const height=y*(1-t)+edgeY*t+.44*Math.sin(t*7.5)*face;
      collarP.push([u,height,v]);
      if(j&&k){const d=collarP.length-1,b=d-1,c=d-profileDetail.length,a=c-1;collarI.push(a,c,b,b,c,d);}
    }
  }
  const portalCollar=estateMesh('bedrock collar around waterfall portal',collarP,collarI,'manorCollar');
  const collarUvs=[];
  for(const [u,y,v] of collarP)collarUvs.push(v/3.9,(y+u*.21)/4.6);
  portalCollar.setVerticesData(B.VertexBuffer.UVKind,collarUvs);
  // The original temporary wall is removed; the tunnel now opens directly into HQ.
  // Portal ribs use an open polygon ring, never a filled arch face.
  function portalRib(u,thickness,outer,key){
    const p=[],ix=[],n=section.length;
    for(const x of [u-thickness/2,u+thickness/2])for(const scale of [1,outer])for(const [z,y] of section)p.push([x,y*scale,caveV+z*scale]);
    for(let k=0;k<n-1;k++){
      const a=k,b=k+1,c=k+n,d=k+n+1,e=k+2*n,f=e+1,g=k+3*n,h=g+1;
      ix.push(a,c,b,b,c,d,e,f,g,f,h,g,a,b,e,b,f,e,c,g,d,d,g,h);
    }
    estateMesh('sculpted open reinforced portal ring',p,ix,key,true);
  }
  portalRib(436.4,1.12,1.12,'caveFrame');
  portalRib(435.81,.14,1.035,'caveEdge');
  for(const u of [443,450,457,464,471]){
    portalRib(u,.58,1.12,'caveFrame');
    cb('recessed ceiling light housing',u,7.16,caveV,1.0,.24,2.5,'caveInner');
    cb('warm ceiling light',u,7.015,caveV,.74,.06,2.15,'caveWarm');
    for(const side of [-1,1]){
      cb('low tunnel light recessed housing',u,.62,caveV+side*(caveHalf-.15),.68,.8,.18,'caveFrame');
      cb('cyan tunnel guide light',u,.62,caveV+side*(caveHalf-.265),.45,.56,.055,'caveCyan');
    }
  }
  // Sculpted exterior pilasters and crest, based on the front of the supplied maquette.
  for(const side of [-1,1]){
    const z=caveV+side*(caveHalf+.61);
    cb('reinforced portal plinth',436.05,.48,z,1.8,.96,1.45,'caveFrame');
    cb('tapered portal pier',436.18,2.16,z,1.22,3.3,1.04,'caveFrame');
    cb('portal pier projecting capital',436.05,3.91,z,1.56,.34,1.35,'caveEdge');
    cb('recessed pier lamp',435.40,2.48,z,.12,1.28,.57,'caveWarm');
    cbeam('angled portal shoulder trim',[436.1,4.05,z],[436.1,6.80,caveV+side*4.0],.28,.30,'caveEdge');
  }
  const crestP=[[435.8,8.22,caveV],...([[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]].map(([x,y])=>[435.8,8.22+y*1.12,caveV+x*2.02]))],crestI=[];
  for(let j=1;j<crestP.length;j++)crestI.push(0,j,j===crestP.length-1?1:j+1);
  estateMesh('raised bat crest concealed behind falls',crestP,crestI,'estateGold');
  // Beach approach is a level road with enough clearance to turn around.
  cb('concealed internal tunnel floor',455.1,caveFloor-.045,caveV,37.8,.09,2*caveHalf,'asphalt');
  // Broken surface puddles lead out from the drain, on the existing beach.
  const entryWet=new B.StandardMaterial('washed sand at cave entrance',scene);
  entryWet.diffuseTexture=sandMap;entryWet.diffuseColor.set(.36,.31,.25);
  entryWet.backFaceCulling=false;entryWet.specularColor.set(.23,.24,.24);entryWet.disableDepthWrite=true;
  materials.caveEntryWet=entryWet;
  const dampP=[],dampI=[],dampC=[],dampUv=[],dampN=[];
  for(let j=0;j<=22;j++){
    const t=j/22,u=418+t*17.7,crown=(4+3.1*t)*esmooth(t*5);
    for(let k=-4;k<=4;k++){
      const q=k/4,v=caveV+q*crown+(1-t)*.85*Math.sin(t*4),[x,z]=toWorld(u,v);
      dampP.push(x,beachHeight(u,v)+.003,z);dampUv.push(u/2.7,v/2.7);
      dampC.push(1,1,1,esmooth((1-Math.abs(q))*3)*esmooth(t*4)*(.26+.21*Math.sin(t*12+q*3)**2));
      if(j&&k>-4){const d=dampP.length/3-1;dampI.push(d-10,d-9,d-1,d-9,d,d-1);}
    }
  }
  B.VertexData.ComputeNormals(dampP,dampI,dampN);
  const dampM=new B.Mesh('damp sand in front of the Batcave',scene),dampD=new B.VertexData();
  Object.assign(dampD,{positions:dampP,indices:dampI,normals:dampN,uvs:dampUv,colors:dampC});
  dampD.applyToMesh(dampM);dampM.hasVertexAlpha=true;add(estateGroup,dampM,-86,0,657.4,'caveEntryWet',false);
  for(const side of [-1,1]){
    for(const [y,w] of [[.16,.27],[2.55,.12]]){
      cbeam('recessed tunnel conduit',[441,y,caveV+side*(caveHalf-.05)],[473,y,caveV+side*(caveHalf-.05)],w,w,'caveInner');
    }
    for(let u=445;u<471;u+=7)cb('recessed tunnel cable bracket',u,2.55,caveV+side*(caveHalf-.13),.20,.33,.24,'caveFrame');
  }

  for(const side of [-1,1]){
    cb('internal tunnel painted edge',455.8,caveFloor+.009,caveV+side*(caveHalf-.55),35.9,.018,.11,'yellowPaint');
  }
  // One gradient of water from the mountain spring to the grated drain.
  const flowGroup=group('Batcave connected spring waterfall and runoff',estateGroup.root);
  const waterTex=new B.DynamicTexture('aerated waterfall streaks',{width:256,height:256},scene,true);
  const fallContext=waterTex.getContext(),fallPixels=fallContext.createImageData(256,256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const ax=x*Math.PI/128,ay=y*Math.PI/128;
    const strands=.5+.30*Math.sin(ax*19+.76*Math.sin(ay*2+ax*4))+.19*Math.sin(ax*47+ay*3+Math.cos(ax*11));
    const flutter=.57+.26*Math.sin(ay*4+ax*6)+.15*Math.sin(ay*9+ax*15);
    const foam=ecl(strands*flutter,0,1);
    fallPixels.data.set([158+92*foam,186+60*foam,194+58*foam,100+146*foam],(y*256+x)*4);
  }
  fallContext.putImageData(fallPixels,0,0);waterTex.update(false);waterTex.hasAlpha=true;
  const waterMat=new B.StandardMaterial('aerated moving waterfall sheets',scene);
  waterMat.diffuseTexture=waterTex;waterMat.useAlphaFromDiffuseTexture=true;
  waterMat.diffuseColor.set(.76,.86,.87);waterMat.emissiveColor.set(.36,.38,.37);
  waterMat.specularColor.set(.23,.32,.32);waterMat.alpha=.92;waterMat.backFaceCulling=false;
  waterMat.disableDepthWrite=true;
  materials.caveFalls=waterMat;
  const poolMat=materials.estateWater.clone('cave plunge pool water');
  poolMat.diffuseTexture=pondTexture.clone();poolMat.diffuseColor.set(.20,.41,.44);
  poolMat.emissiveColor.set(.031,.085,.097);materials.cavePoolWater=poolMat;
  function waterSurface(name,points,ix,uv,key,colors){
    const p=[],normals=[];
    for(const [u,y,v] of points){const [x,z]=toWorld(u,v);p.push(x,y,z);}
    B.VertexData.ComputeNormals(p,ix,normals);
    const mesh=new B.Mesh(name,scene),data=new B.VertexData();
    Object.assign(data,{positions:p,indices:ix,normals,uvs:uv,colors});
    data.applyToMesh(mesh);mesh.hasVertexAlpha=Boolean(colors);
    return add(flowGroup,mesh,-86,0,657.4,key,false);
  }
  const lipU=435.8;
  const apronWater=q=>lipU-.13+.05*Math.sin(q*18)+.035*Math.cos(q*31);
  // Round the bedrock lip where the shallow chute turns into free-falling water.
  // The back row sinks under the terrain and the front row meets the portal collar.
  const lipP=[],lipI=[];
  for(let j=0;j<=36;j++){
    const q=j/36,stream=cascadeChannel(lipU),v=stream.center+(q*2-1)*(stream.half+.30);
    const u=apronWater(q),y=estateGround(lipU+.025,v),back=estateGround(lipU+.72,v);
    lipP.push([u+.05,y-.33,v],[u+.14,y+.025,v],[lipU+.72,back-.02,v]);
    if(j){const d=j*3;for(let k=0;k<2;k++){const a=d-3+k,b=d+k;lipI.push(a,b,a+1,b,b+1,a+1);}}
  }
  const stoneLip=estateMesh('weathered spring ledge above the cave',lipP,lipI,'manorCollar');
  stoneLip.setVerticesData(B.VertexBuffer.UVKind,lipP.flatMap(([u,y,v])=>[v/3.9,(y+u*.42)/4.6]));
  const springP=[],springI=[],springUv=[],springColor=[];
  const flowCols=32,flowRows=46;
  for(let j=0;j<=flowRows;j++)for(let k=0;k<=flowCols;k++){
    const t=j/flowRows,q=k/flowCols,e=2*q-1;
    let u,y,v,opacity;
    if(t<=.43){
      const f=t/.43;
      u=449.7+(apronWater(q)-449.7)*f;
      const stream=cascadeChannel(u);
      v=stream.center+e*stream.half*(.95+.04*Math.sin(q*19+t*10));
      y=estateGround(Math.max(lipU+.025,u),v)+.11;
      opacity=.70*esmooth(f*7);
    }else{
      const f=(t-.43)/.57,stream=cascadeChannel(apronWater(q));
      v=stream.center+e*(stream.half*(.96+.04*Math.sin(q*19+4.3))+.45*f)+.18*f*Math.sin(q*17+f*7);
      u=apronWater(q)-.44*f-1.02*f*f+.095*f*Math.sin(q*43+f*7);
      const crest=estateGround(Math.max(lipU+.025,apronWater(q)),v)+.11;
      y=crest*(1-f*f*.53-f*.47)+.13*f;
      const split=.69+.16*Math.sin(q*23+f*1.06)+.15*Math.sin(q*58+f*2.4);
      opacity=(.79+esmooth(f*1.15)*.32)*split;
    }
    const edge=esmooth((1-Math.abs(e))*14);
    springP.push([u,y,v]);springUv.push(q*2.35,1-t*4.7);
    springColor.push(1,1,1,ecl(opacity*edge,0,1));
    if(j&&k){const d=j*(flowCols+1)+k,b=d-1,c=d-flowCols-1,a=c-1;springI.push(a,b,c,b,d,c);}
  }
  const falls=waterSurface('spring-fed cascade and airy falling ribbons',springP,springI,springUv,'caveFalls',springColor);
  falls.alphaIndex=4;
  // Recessed drain stays level with the tunnel entrance.
  cb('flush waterfall catch drain across entrance',434.48,.055,caveV,1.39,.063,2*caveHalf+.62,'caveDrain');
  for(let j=0;j<31;j++)cb('flush drainage grate slot',434.48,.09,caveV-caveHalf+j*(2*caveHalf/30),1.23,.013,.105,'estateDark');
  for(const side of [-1,1]){
    const z=caveV+side*cavePoolOffset,outline=Array.from({length:48},(_,j)=>{
      const a=j*Math.PI/24,r=1+.04*Math.sin(a*5)+.038*Math.cos(a*9);
      return [429+6.8*r*Math.cos(a),z+5.35*r*Math.sin(a)];
    });
    surface(caveGroup,'dark bed of waterfall plunge basin',outline,.106,'cavePoolBed');
    const rimP=[],rimI=[];
    for(let j=0;j<=outline.length;j++){
      const a=(j%outline.length)*Math.PI/24,[u,v]=outline[j%outline.length];
      const [x,w]=[429+(u-429)*1.16,z+(v-z)*1.16],shore=beachHeight(x,w);
      rimP.push([u,.112,v],[429+(u-429)*1.035,.25+.091*Math.sin(a*5),z+(v-z)*1.035],[x,shore-.008,w]);
      if(j){const d=j*3;for(let k=0;k<2;k++){const a=d-3+k,b=d+k;rimI.push(a,b,a+1,b,b+1,a+1);}}
    }
    estateMesh('eroded rock shelf surrounding plunge basin',rimP,rimI,'estateRock');
    const pp=[[429,.155,z],...outline.map(([u,v])=>[u,.155,v])],ix=[],uv=pp.flatMap(([u,y,v])=>[(u-422)/4,(v-z+5.7)/4]);
    for(let j=1;j<pp.length;j++)ix.push(0,j,j===pp.length-1?1:j+1);
    waterSurface('dark flowing water in plunge basin',pp,ix,uv,'cavePoolWater');
    const q=[[434.3,.126,caveV+side*(caveHalf+.15)],[433.6,.163,caveV+side*(cavePoolOffset-3.1)],[430.9,.158,z],[432.2,.149,caveV+side*(cavePoolOffset-4.75)]];
    waterSurface('surface runoff into plunge basin',q,[0,1,2,0,2,3],[0,0,1,0,1,1,0,1],'cavePoolWater');
  }
  // A single fine spray mesh replaces visible bouncing foam balls.
  const foamTex=new B.DynamicTexture('diffuse waterfall spray',{width:64,height:64},scene,true);
  const foamContext=foamTex.getContext(),halo=foamContext.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,'rgba(218,233,228,.84)');halo.addColorStop(.34,'rgba(215,231,229,.37)');
  halo.addColorStop(1,'rgba(188,207,207,0)');foamContext.fillStyle=halo;foamContext.fillRect(0,0,64,64);
  foamTex.update();foamTex.hasAlpha=true;
  const foamMat=new B.StandardMaterial('waterfall airborne spray',scene);
  foamMat.diffuseTexture=foamTex;foamMat.useAlphaFromDiffuseTexture=true;
  foamMat.emissiveColor.set(.88,.91,.90);foamMat.disableLighting=true;
  foamMat.disableDepthWrite=true;foamMat.backFaceCulling=false;
  const sprayCount=36,foamP=new Float32Array(sprayCount*12),foamIx=[],foamUv=[];
  for(let i=0;i<sprayCount;i++){
    const j=i*4;foamIx.push(j,j+1,j+2,j+1,j+3,j+2);foamUv.push(0,0,1,0,0,1,1,1);
  }
  const foamMesh=new B.Mesh('waterfall ground mist and splash',scene),foamData=new B.VertexData();
  Object.assign(foamData,{positions:foamP,indices:foamIx,uvs:foamUv});
  foamData.applyToMesh(foamMesh,true);
  foamMesh.parent=flowGroup.root;foamMesh.material=foamMat;foamMesh.alphaIndex=5;
  foamMesh.isPickable=false;foamMesh.alwaysSelectAsActiveMesh=true;
  function animateCaveFalls(u,v,t){
    const distance=Math.hypot(u-caveMouth,v-caveV),show=distance<210;
    if(flowGroup.root.isEnabled()!==show)flowGroup.root.setEnabled(show);
    if(!show)return;
    waterTex.vOffset=(t*.64)%1;poolMat.diffuseTexture.uOffset=(t*.048)%1;poolMat.diffuseTexture.vOffset=(t*.023)%1;
    const mist=distance<95;
    if(foamMesh.isEnabled(false)!==mist)foamMesh.setEnabled(mist);
    if(!mist)return;
    for(let j=0;j<sprayCount;j++){
      const f=(t*(.49+j%4*.11)+j*.618)%1,side=j%2===0?-1:1;
      const spread=(j+.5)/sprayCount*(2*caveHalf-.3)-(caveHalf-.15);
      const [x,z]=toWorld(434.65-f*(.8+j%3*.50),caveV+spread+side*.6*f);
      const y=.11+Math.sin(f*Math.PI)*(.34+j%5*.105),w=.24+1.12*f,h=.16+f*.46;
      const offset=j*12;foamP[offset]=x;foamP[offset+1]=y-h;foamP[offset+2]=z-w;foamP[offset+3]=x;foamP[offset+4]=y-h;foamP[offset+5]=z+w;foamP[offset+6]=x;foamP[offset+7]=y+h;foamP[offset+8]=z-w;foamP[offset+9]=x;foamP[offset+10]=y+h;foamP[offset+11]=z+w;
    }
    foamMesh.updateVerticesData(B.VertexBuffer.PositionKind,foamP,false,false);
  }
  // Batcave HQ: two distinct, hand-built side modules based on the two supplied
  // Hunyuan sculpts, with a shared open central motor court and a walkable mezzanine.
  const hq=group('Batcave headquarters underground',estateGroup.root);
  const hm={hqRock:'#383945',hqRockLight:'#53515e',hqSteel:'#424752',hqPanel:'#292e38',hqFloor:'#454b55',hqTrim:'#777f88',hqGold:'#c69639',hqBlue:'#4bc4f2',hqAmber:'#ffc16e',hqBlack:'#20232a',hqRubber:'#181a20',hqGlass:'#386575',hqRed:'#8b343e'};
  for(const [key,hex] of Object.entries(hm)){
    const m=new B.StandardMaterial(key,scene);m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor.set(.12,.13,.16);m.backFaceCulling=false;
    if(key==='hqBlue')m.emissiveColor.set(.12,.54,.82);
    if(key==='hqAmber')m.emissiveColor.set(.70,.38,.13);
    if(key==='hqGold')m.specularColor.set(.34,.25,.12);
    materials[key]=m;
  }
  const hb=(name,u,y,v,w,h,d,key)=>box(hq,name,u,y,v,w,h,d,key);
  const hc=(name,u,y,v,d,h,key,top=d)=>cylinder(hq,name,u,y,v,d,h,key,top);
  const hbeam=(name,a,b,w,h,key)=>beam(hq,name,a,b,w,h,key);
  function fixture(name,u,y,v,w,h,d,key){
    hqFixtures.push({u:u-w/2,v:v-d/2,w,d,bottom:y-h/2,top:y+h/2});
    return hb(name,u,y,v,w,h,d,key);
  }
  // Enclosed shell, widening continuously from the entry tunnel. Avoid ceiling
  // facets below the main floor or through the 24m-high manor courtyard.
  const hstations=[474,478,482,486,491,497,503,509,515,521,527,533,539,545,551,557,563,569,577];
  const shellP=[],shellI=[],shellAlt=[],segments=16;
  for(let j=0;j<hstations.length;j++){
    const u=hstations[j],w=hqWidth(u)+.23,height=7.55+5.7*Math.max(0,Math.min(1,(u-474)/12));
    for(let k=0;k<=segments;k++){
      const a=k*Math.PI/segments,z=Math.cos(a)*w;
      // Vertical lower walls, faceted vaulted crown, roughened only above reach.
      const y=k===0||k===segments?-.03:3.4+(height-3.4)*Math.sin(a);
      shellP.push([u,y+(k===0||k===segments?0:.28*Math.sin(j*2+k*1.4)),caveV+z]);
    }
  }
  for(let j=0;j<hstations.length-1;j++)for(let k=0;k<segments;k++){
    const a=j*(segments+1)+k,b=a+1,c=a+segments+1,d=c+1;
    ((j+k)%5===0?shellAlt:shellI).push(a,b,c,b,d,c);
  }
  estateMesh('carved continuous vaulted headquarters rock shell',shellP,shellI,'hqRock',true,hq);
  estateMesh('natural alternate cavern rock facets',shellP,shellAlt,'hqRockLight',true,hq);
  hb('solid rock rear chamber boundary',577.1,6.7,caveV,.65,13.4,50.5,'hqRock');
  for(const [a,b] of [[83,98],[103,113],[118,133]])fixture('solid command bulkhead with side passages',551,6.4,(a+b)/2,.65,12.8,b-a,'hqRock');
  // The tunnel road ends flush with the new main floor. A flared junction leads
  // onto a large motor court, with polished mechanical floor and marked lanes.
  const floorP=[[474,caveFloor,caveV-caveHalf],[474,caveFloor,caveV+caveHalf],[486,caveFloor,caveV+hqHalf],[486,caveFloor,caveV-hqHalf]];
  estateMesh('seamless flared tunnel floor extension',floorP,[0,1,2,0,2,3],'hqFloor',false,hq);
  hb('main solid workshop floor',518.5,caveFloor-.16,caveV,65,.32,50,'hqFloor');
  for(const side of [-1,1]){
    hb('inlaid gold main drive lane edge',513,caveFloor+.013,caveV+side*10.5,68,.018,.13,'hqGold');
    hb('steel equipment bay threshold',518,caveFloor+.022,caveV+side*14.55,64,.025,.35,'hqTrim');
    for(let j=0;j<9;j++)hb('recessed cyan floor guide lamp',488+j*6.75,caveFloor+.027,caveV+side*13.95,.95,.035,.15,'hqBlue');
  }
  for(let u=488;u<548;u+=6)if(Math.abs(u-531)>8.1)hb('central lane painted dash',u,caveFloor+.036,caveV,2.2,.018,.11,'hqGold');
  // Clear parking and turning area, flush inset service pad rather than a blocking pedestal.
  hc('flush circular Batmobile turntable pad',531,caveFloor+.045,caveV,14.3,.048,'hqPanel');
  for(let j=0;j<56;j++){
    const a=j*Math.PI/28,b=(j+1)*Math.PI/28;
    hbeam('turntable golden circular marking',[531+7.0*Math.cos(a),caveFloor+.090,caveV+7*Math.sin(a)],[531+7*Math.cos(b),caveFloor+.090,caveV+7*Math.sin(b)],.10,.025,'hqGold');
  }
  // Reinforced arches run across the cavern, leaving 12m central clearance.
  for(const u of [486,500,514,528,542]){
    for(const side of [-1,1]){
      const v=caveV+side*22.8;
      fixture('massive steel cavern rib footing',u,.64,v,1.65,1.28,1.7,'hqPanel');
      hbeam('tall sculpted steel arch column',[u,1.2,v],[u,8.1,v],.86,1.12,'hqSteel');
      hbeam('angled cavern arch shoulder',[u,8.1,v],[u,11.0,caveV+side*16.5],.85,1.12,'hqSteel');
      hbeam('upper industrial roof span',[u,11.0,caveV+side*16.5],[u,12.15,caveV],.85,1.10,'hqSteel');
      hb('blue embedded structural light',u,8.03,caveV+side*21.98,.30,1.55,.11,'hqBlue');
      hb('warm overhead work light',u,10.48,caveV+side*15.0,1.55,.13,2.5,'hqAmber');
    }
    hb('central ceiling luminous strip',u,11.64,caveV,1.7,.14,5.2,'hqBlue');
  }
  // Separate side catwalks and matching stair geometry, modeled with solid steps.
  for(const side of [-1,1]){
    const z=caveV+side*19.3,stairZ=caveV+side*20;
    hb('upper walkable mezzanine deck',522.5,caveFloor+hqDeck-.18,z,45,.36,8.6,'hqSteel');
    hb('catwalk amber underside light strip',522.5,caveFloor+hqDeck-.43,caveV+side*15.28,44.4,.09,.15,'hqAmber');
    const count=24,stepW=12/count;
    for(let j=0;j<count;j++){
      const u=488+(j+.5)*stepW,height=hqDeck*(j+1)/count;
      hb('solid illuminated stair tread',u,caveFloor+height/2,stairZ,stepW+.012,height,3.56,'hqSteel');
      hb('stair golden riser light',u-stepW/2-.006,caveFloor+height-.11,stairZ,.024,.07,2.62,'hqAmber');
    }
    for(const rail of [-1,1]){
      const v=stairZ+rail*1.78;
      for(let j=0;j<=6;j++){
        const u=488+j*2,y=caveFloor+hqDeck*j/6;
        hb('stair gold railing upright',u,y+.54,v,.10,1.08,.10,'hqGold');
      }
      hbeam('sloping stair handrail',[488,caveFloor+1.08,v],[500,caveFloor+hqDeck+1.08,v],.13,.13,'hqGold');
      hbeam('sloping stair lower rail',[488,caveFloor+.51,v],[500,caveFloor+hqDeck+.51,v],.09,.09,'hqGold');
    }
    const edge=caveV+side*15;
    for(let u=500;u<=545;u+=2.5)hb('mezzanine safety rail upright',u,caveFloor+hqDeck+.55,edge,.12,1.10,.12,'hqGold');
    for(const y of [.52,1.10])hbeam('continuous gold mezzanine guardrail',[500,caveFloor+hqDeck+y,edge],[545,caveFloor+hqDeck+y,edge],.12,.12,'hqGold');
    hbeam('mezzanine rear end safety rail',[545,caveFloor+hqDeck+1.10,caveV+side*15],[545,caveFloor+hqDeck+1.10,caveV+side*23.6],.12,.12,'hqGold');
    // Lower deck work lighting and industrial support columns.
    for(const u of [504,516,528,540]){
      fixture('catwalk recessed support',u,1.93,caveV+side*23.5,.55,3.86,.58,'hqSteel');
      hb('warm underside equipment light',u,3.80,caveV+side*19.5,2.45,.12,1.5,'hqAmber');
    }
    for(const u of [508,519,535,541]){
      fixture('upper storage equipment crate',u,caveFloor+hqDeck+.62,caveV+side*22.4,2.0,1.24,1.65,'hqPanel');
      hb('crate embossed edge',u,caveFloor+hqDeck+1.26,caveV+side*22.4,2.12,.12,1.73,'hqTrim');
      hb('crate yellow latch',u,caveFloor+hqDeck+.69,caveV+side*21.54,.34,.18,.07,'hqGold');
    }
  }
  // Detailed screen panels are opaque textured faces with distinct depth.
  function screen(name,u,y,v,w,h,side,style){
    const key='hqScreen'+style;
    if(!materials[key]){
      const tex=new B.DynamicTexture(key,{width:512,height:256},scene,true),c=tex.getContext();
      c.fillStyle='#102636';c.fillRect(0,0,512,256);c.strokeStyle='#235b74';c.lineWidth=1;
      for(let i=0;i<512;i+=32){c.beginPath();c.moveTo(i,0);c.lineTo(i,256);c.stroke();}
      for(let i=0;i<256;i+=32){c.beginPath();c.moveTo(0,i);c.lineTo(512,i);c.stroke();}
      c.fillStyle='#6ee2ff';c.font='bold 20px sans-serif';c.fillText(style==='command'?'GOTHAM · OPERATIONS':style==='vehicle'?'VEHICLE DIAGNOSTICS':'SYSTEM STATUS',20,29);
      c.strokeStyle='#63ddff';c.lineWidth=3;
      if(style==='vehicle'){c.beginPath();[[55,153],[90,119],[160,110],[220,78],[325,83],[379,124],[444,139],[450,165],[55,165],[55,153]].forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.stroke();for(const x of [133,370]){c.beginPath();c.arc(x,166,29,0,Math.PI*2);c.stroke();}}
      else if(style==='command'){for(let j=0;j<10;j++){c.beginPath();c.moveTo(46+j*43,55);c.lineTo(46+j*43,211);c.stroke();}for(let j=0;j<5;j++){c.beginPath();c.moveTo(36,62+j*33);c.lineTo(476,62+j*33);c.stroke();}for(const [x,y] of [[94,128],[224,95],[355,194],[401,128]]){c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.stroke();}}
      else for(let j=0;j<12;j++){c.fillStyle=j%3?'#49b7dd':'#e2b45f';c.fillRect(29+j*38,205-(45+(j*37)%132),22,45+(j*37)%132);}
      tex.update();const m=new B.StandardMaterial(key,scene);m.diffuseTexture=tex;m.emissiveTexture=tex;m.emissiveColor.set(.60,.80,1);m.specularColor.set(0,0,0);m.backFaceCulling=true;materials[key]=m;
    }
    hb(name+' thick metal bezel',u,y,v+side*.12,w+.30,h+.30,.23,'hqBlack');
    const mesh=B.MeshBuilder.CreatePlane(name+' single display',{width:w,height:h,sideOrientation:B.Mesh.FRONTSIDE},scene);
    add(hq,mesh,u,y,v-side*.21,key,false);if(side<0)mesh.rotation.y=Math.PI;
  }
  function workbench(u,v,side,style){
    fixture('heavy workshop bench cabinet',u,.60,v,5.8,1.20,1.62,'hqPanel');
    hb('machined workbench countertop',u,1.25,v,6.10,.17,1.90,'hqTrim');
    for(const dx of [-2.0,2.0])for(let j=0;j<3;j++){
      hb('recessed tool drawer front',u+dx,.32+j*.31,v-side*.83,1.45,.23,.09,'hqSteel');
      hb('cyan drawer inset handle',u+dx,.32+j*.31,v-side*.89,.69,.045,.05,'hqBlue');
    }
    screen('workstation main monitor',u,2.30,v+side*.56,2.75,1.45,side,style);
    screen('secondary diagnostics monitor',u-2.10,2.08,v+side*.56,1.18,.90,side,'status');
    screen('secondary system monitor',u+2.10,2.08,v+side*.56,1.18,.90,side,'status');
    hb('keyboard console',u,1.38,v-side*.39,1.26,.08,.49,'hqBlack');
    fixture('workshop stool base',u,.24,v-side*2.15,.75,.48,.75,'hqPanel');
    hc('round workshop stool cushion',u,.68,v-side*2.15,.76,.22,'hqRed');
    hb('upper steel storage cabinet',u,3.48,v+side*.48,5.95,.55,.75,'hqPanel');
    for(const dx of [-1.9,0,1.9])hb('gold upper cabinet pull',u+dx,3.46,v-side*.005,.68,.07,.07,'hqGold');
  }
  function locker(u,v,side,name){
    fixture(name,u,1.66,v,2.55,3.32,1.15,'hqPanel');
    hb('locker raised perimeter top',u,3.27,v,2.68,.17,1.25,'hqTrim');
    for(const dx of [-.61,.61]){
      hb('separate locker door',u+dx,1.62,v-side*.60,1.14,2.85,.085,'hqSteel');
      hb('locker brass handle',u+dx*.22,1.70,v-side*.67,.09,.58,.07,'hqGold');
      for(let j=0;j<3;j++)hb('locker vent indentation',u+dx,2.68+j*.12,v-side*.65,.63,.049,.025,'hqBlack');
    }
  }
  // Left module: armory display and equipment fabrication, matching sculpt 23.
  workbench(507,caveV-21.1,-1,'status');workbench(521,caveV-21.1,-1,'command');
  locker(532,caveV-23.1,-1,'armored gear storage locker');
  locker(536,caveV-23.1,-1,'equipment storage locker');
  // Standalone display alcoves with readable armor silhouettes (decorative only).
  for(const u of [541,545]){
    fixture('armor display cabinet',u,1.90,caveV-23.0,3.0,3.80,1.65,'hqPanel');
    hb('gold lit display back',u,1.90,caveV-22.14,2.60,3.30,.06,'hqAmber');
    hb('black armor torso display',u,2.22,caveV-21.99,.90,1.20,.23,'hqBlack');
    hb('armor shoulder silhouette',u,2.65,caveV-21.99,1.42,.39,.26,'hqBlack');
    hc('display cowl helmet',u,3.02,caveV-21.94,.53,.48,'hqBlack');
    for(const dx of [-.32,.32])hb('armor leg display',u+dx,1.25,caveV-21.98,.40,.90,.23,'hqBlack');
    for(const dx of [-1.42,1.42])hb('display bronze edge',u+dx,1.90,caveV-22.04,.09,3.54,.10,'hqGold');
  }
  // Right module: motor repair bay, diagnostics stations, equipment cabinets.
  workbench(509,caveV+21.1,1,'vehicle');workbench(522,caveV+21.1,1,'status');
  locker(545,caveV+23.1,1,'vehicle spare parts locker');
  const liftU=535,liftV=caveV+19.7;
  hb('flush vehicle maintenance lift foundation',liftU,-.08,liftV,7.4,.24,4.8,'hqPanel');
  const servicePlatform=group('animated hydraulic service lift',hq.root);
  box(servicePlatform,'moving service lift steel platform',liftU,caveFloor-.055,liftV,7.0,.11,4.4,'hqSteel');
  for(const side of [-1,1]){
    fixture('vehicle lift hydraulic column',liftU,.92,liftV+side*2.05,.47,1.84,.48,'hqGold');
    box(servicePlatform,'moving lift cyan guide strip',liftU,caveFloor+.018,liftV+side*2.04,5.8,.055,.12,'hqBlue');
  }
  // Rear mission wall is an actual large illuminated operations display.
  // Rotate its display plane to face the tunnel; keep the floor accessible.
  const rear=group('Batcave rear command display',hq.root);
  const commandTex=new B.DynamicTexture('Batcave command map',{width:1024,height:512},scene,true),cx=commandTex.getContext();
  cx.fillStyle='#102c40';cx.fillRect(0,0,1024,512);cx.strokeStyle='#28647f';cx.lineWidth=2;
  for(let x=0;x<1024;x+=48){cx.beginPath();cx.moveTo(x,0);cx.lineTo(x,512);cx.stroke();}
  for(let y=0;y<512;y+=48){cx.beginPath();cx.moveTo(0,y);cx.lineTo(1024,y);cx.stroke();}
  cx.fillStyle='#63ddff';cx.font='bold 36px sans-serif';cx.fillText('GOTHAM CITY · BATCOMPUTER',36,52);
  cx.strokeStyle='#61d5f1';cx.lineWidth=4;
  for(let j=0;j<8;j++){cx.beginPath();cx.moveTo(160+j*90,100);cx.lineTo(150+j*90,435);cx.stroke();}
  for(let j=0;j<5;j++){cx.beginPath();cx.moveTo(112,120+j*76);cx.lineTo(910,120+j*76);cx.stroke();}
  for(const [x,y] of [[250,190],[495,345],[723,190],[823,350]]){cx.beginPath();cx.arc(x,y,18,0,Math.PI*2);cx.stroke();}
  commandTex.update();const cm=new B.StandardMaterial('Batcomputer luminous map',scene);cm.diffuseTexture=commandTex;cm.emissiveTexture=commandTex;cm.emissiveColor.set(.65,.85,1);cm.backFaceCulling=false;materials.hqCommand=cm;
  hb('rear monumental command screen surround',550.25,6.2,caveV,.55,6.5,21.4,'hqPanel');
  const command=B.MeshBuilder.CreatePlane('large Batcomputer operations screen',{width:20,height:5.75,sideOrientation:B.Mesh.FRONTSIDE},scene);
  cm.zOffset=-1;add(hq,command,549.82,6.2,caveV,'hqCommand');command.rotation.y=Math.PI/2;
  for(const side of [-1,1]){
    fixture('rear operations server cabinet',548.3,1.78,caveV+side*12.5,2.0,3.56,2.6,'hqPanel');
    for(let j=0;j<9;j++)hb('server luminous status strip',547.27,.50+j*.30,caveV+side*12.5,.08,.075,1.7,'hqBlue');
  }
  // Crest on the rear wall and matching physical bronze wall emblems.
  const batShape=[[-1,.11],[-.82,.45],[-.48,.52],[-.36,.28],[-.16,.22],[-.14,.65],[-.06,.50],[.06,.50],[.14,.65],[.16,.22],[.36,.28],[.48,.52],[.82,.45],[1,.11],[.62,.13],[.44,-.12],[.29,.04],[.12,-.12],[0,-.45],[-.12,-.12],[-.29,.04],[-.44,-.12],[-.62,.13]];
  function hqCrest(u,v,y,w,axis){
    const p=[[u,y,v],...batShape.map(([a,b])=>axis==='rear'?[u,y+b*w/2,v+a*w/2]:[u+a*w/2,y+b*w/2,v])],ix=[];
    for(let j=1;j<p.length;j++)ix.push(0,j,j===p.length-1?1:j+1);
    estateMesh('sculpted golden bat headquarters emblem',p,ix,'hqGold',false,hq);
  }
  hqCrest(549.66,caveV,10.64,6.6,'rear');
  for(const side of [-1,1])hqCrest(515,caveV+side*24.4,7.9,5.8,'side');
  // Second sculpt pass: integrated cavern geology, industrial architecture and equipment.
  // Natural rock spurs follow the shell and remain outside the occupied walking lanes.
  for(const side of [-1,1]){
    for(let j=0;j<12;j++){
      const u=488+j*5.2,v=caveV+side*24.05;
      const p=[[u-2.8,7.4,v],[u+2.5,7.2,v],[u+1.6,10.7,v-side*2.2],[u-.3,11.65,v-side*4.6],[u-2.1,9.0,v-side*2.7],[u+.15,8.9,v-side*3.25]];
      estateMesh('angular sculpted cave rock overhang',p,[0,1,5,1,2,5,2,3,5,3,4,5,4,0,5,0,4,3,0,3,2,0,2,1],j%3?'hqRock':'hqRockLight',true,hq);
      // Broad ceiling stalactites, modeled as irregular tapered faceted columns.
      const center= [u+Math.sin(j*2)*.9,10.3+Math.sin(j)*.65,caveV+side*(11.0+Math.cos(j*1.9)*2.4)];
      const pts=[],ix=[],n=7;
      for(let k=0;k<n;k++){const a=k*Math.PI*2/n,r=1.1+.27*Math.sin(k*3+j);pts.push([center[0]+r*Math.cos(a),center[1]+1.1,center[2]+r*Math.sin(a)]);}
      pts.push([center[0]+.25,center[1]-1.5-(j%3)*.36,center[2]-.2]);
      for(let k=0;k<n;k++)ix.push(k,(k+1)%n,n);
      estateMesh('sculpted suspended mineral formation',pts,ix,'hqRockLight',true,hq);
    }
    // Conduits and ventilation run along the industrial catwalk structure.
    for(const z of [caveV+side*16.0,caveV+side*17.15]){
      hbeam('long overhead industrial conduit',[488,9.55,z],[548,9.55,z],.23,.23,'hqTrim');
      for(let u=490;u<549;u+=5.8)hb('conduit hanger collar',u,9.55,z,.20,.37,.37,'hqGold');
    }
    for(const u of [506,520,534,545]){
      hb('ventilation housing',u,8.15,caveV+side*21.1,3.4,1.10,.74,'hqPanel');
      for(let j=0;j<8;j++)hb('recessed vent grille slat',u-1.45+j*.41,8.15,caveV+side*20.70,.13,.80,.09,'hqTrim');
      hb('equipment identification strip',u,8.77,caveV+side*20.68,2.3,.12,.065,'hqAmber');
    }
    // Structural braces, rivets and luminous inlaid trim give the ribs depth.
    for(const u of [486,500,514,528,542]){
      const z=caveV+side*22.8;
      hbeam('steel structural knee brace',[u,5.4,z],[u,7.45,z-side*2.1],.36,.47,'hqSteel');
      for(const dz of [-.52,.52])for(const y of [1.0,2.4,5.1,7.3])hb('heavy arch bolt head',u-.49,y,z+dz,.13,.16,.16,'hqGold');
      hb('vertical recessed cyan rib strip',u-.46,6.45,z-side*.46,.055,1.85,.14,'hqBlue');
    }
    // Mezzanine industrial floor seam pattern and safety edge, not raised obstacles.
    for(let u=501;u<545;u+=2.0)hb('catwalk non-slip transverse seam',u,caveFloor+hqDeck+.006,caveV+side*19.2,.05,.013,8.1,'hqBlack');
    hb('continuous gold catwalk safety edge',522.5,caveFloor+hqDeck+.014,caveV+side*15.15,44.5,.02,.14,'hqGold');
  }
  // Flush octagonal motor-court turntable, wider double ring and panel joints.
  for(let j=0;j<64;j++){
    const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
    hbeam('outer luminous turntable trim',[531+7.16*Math.cos(a),caveFloor+.115,caveV+7.16*Math.sin(a)],[531+7.16*Math.cos(b),caveFloor+.115,caveV+7.16*Math.sin(b)],.075,.018,j%8<2?'hqBlue':'hqTrim');
    if(j%8===0)hbeam('turntable radial panel seam',[531+4.9*Math.cos(a),caveFloor+.098,caveV+4.9*Math.sin(a)],[531+6.8*Math.cos(a),caveFloor+.098,caveV+6.8*Math.sin(a)],.06,.014,'hqTrim');
  }
  // Command station desk: solid console at back, outside the central turnaround.
  fixture('curved command console central housing',546.2,.75,caveV,1.45,1.50,8.9,'hqPanel');
  hb('command console angled metal top',546.0,1.57,caveV,1.9,.19,9.3,'hqTrim');
  for(const z of [caveV-3.0,caveV,caveV+3.0]){
    hb('command console status display',545.20,1.69,z,.10,.27,1.65,'hqBlue');
    for(let j=0;j<4;j++)hb('command console physical button',545.76,1.68,z-.58+j*.38,.16,.07,.16,j%3?'hqGold':'hqAmber');
  }
  // Distinct workshop decoration: racks, loose tools, cable reels and storage bins.
  for(const side of [-1,1]){
    const v=caveV+side*21.1;
    for(const u of side<0?[507,521]:[509,522]){
      for(let j=0;j<5;j++){
        const x=u-2.5+j*1.18;
        hb('small workshop tool handle',x,1.41,v-side*.26,.09,.09,.40,j%2?'hqRed':'hqGold');
        hb('steel workshop tool head',x,1.41,v-side*.51,.25,.075,.13,'hqTrim');
      }
      hb('workshop pegboard tool panel',u,2.60,v+side*1.15,5.75,1.50,.075,'hqPanel');
      for(const dx of [-2.58,2.58])for(let j=0;j<4;j++)hb('pegboard hanging tool',u+dx,1.98+j*.29,v+side*1.06,.09,.21,.06,'hqGold');
    }
    for(const u of [502,538]){
      fixture('industrial storage bin',u,.43,caveV+side*23.1,1.36,.86,1.05,'hqSteel');
      hb('storage bin lid',u,.90,caveV+side*23.1,1.47,.13,1.13,'hqTrim');
    }
  }
  // Pools of genuine illumination, enabled only while the interior is occupied.
  const hqLights=[];
  for(const [u,v,y,key] of [[488,108,8.2,'blue'],[514,90,6.8,'amber'],[514,126,6.8,'amber'],[538,108,9.4,'blue']]){
    const [x,z]=toWorld(u,v),light=new B.PointLight('Batcave local '+key+' illumination',new B.Vector3(x,y,z),scene);
    light.parent=hq.root;light.diffuse=key==='blue'?new B.Color3(.34,.72,1):new B.Color3(1,.67,.35);
    light.intensity=key==='blue'?.58:.46;light.range=22;light.setEnabled(false);hqLights.push(light);
  }
  // === Wayne estate expansion: sculpted geology, coastal life and rear cave annex ===
  const exteriorDetail=group('Wayne estate grounds landscaping',estateGroup.root);
  const exteriorMotion=group('Wayne coast moving water and wildlife',estateGroup.root);
  const annex=group('Batcave lake, trophy gallery and containment',hq.root);
  const animatedBats=[],shoreCrabs=[],estateDrips=[];
  const extra={estateMoss:'#536649',estateGrass:'#647751',estateRose:'#a64253',estateRosePale:'#e8b4ad',estatePathStone:'#88828c',estateShell:'#e1c9ac',estateDrift:'#746252',estateWave:'#9cc7cc',estateCrab:'#a95d45',hqFungus:'#4ab3a5',hqCellGlass:'#30576a',hqSuit:'#252934',hqMist:'#8aafc4'};
  for(const [key,hex] of Object.entries(extra)){
    const mat=new B.StandardMaterial(key,scene);mat.diffuseColor=B.Color3.FromHexString(hex);mat.specularColor.set(.10,.11,.12);mat.backFaceCulling=false;
    if(key==='hqFungus')mat.emissiveColor.set(.10,.42,.36);
    if(key==='estateWave'){mat.emissiveColor.set(.15,.23,.25);mat.alpha=.46;}
    if(key==='hqMist'){mat.emissiveColor.set(.07,.12,.16);mat.alpha=.12;mat.disableDepthWrite=true;}
    materials[key]=mat;
  }
  // Mountain geology is integrated into the connected cliff beds above; no isolated polyhedron rocks.
  // 2. Low shoreline vegetation, shells, driftwood, animated breakers and tide pools.

  for(let j=0;j<96;j++){
    const a=j*Math.PI*2/96,[u,v]=manorCoastAt(a,.825);
    if(estateGround(u,v)>.23||estateRoadAt(u,v).d<10||Math.hypot(u-437,v-108)<35)continue;
    if(j%4===0)shrub(exteriorDetail,u,v,.66,.02);
    else for(let k=0;k<4;k++){
      const theta=k*1.57+j;beam(exteriorDetail,'coastal dune grass blade',[u,.02,v],[u+.19*Math.cos(theta),.38+(k%2)*.16,v+.19*Math.sin(theta)],.047,.05,'estateGrass');
    }
    const [x,z]=manorCoastAt(a,.965);
    if(j%3===0)rock(exteriorDetail,'small weathered seashell',x,.07,z,.23,.12,.18,'estateShell');
    if(j%11===0)beam(exteriorDetail,'weathered beach driftwood',[x-.75,.13,z-.35],[x+.75,.17,z+.35],.23,.27,'estateDrift');
  }
  // Breaker streaks curve along the shoreline on one shared water-band mesh.
  const surfTex=new B.DynamicTexture('broken coast breaker lines',{width:256,height:128},scene,true);
  const surfContext=surfTex.getContext(),surfPixels=surfContext.createImageData(256,128);
  for(let j=0;j<128;j++)for(let i=0;i<256;i++){
    const a=i*Math.PI/128,t=j*Math.PI/64;
    const crest=.5+.5*Math.cos(t+.42*Math.sin(3*a)+.2*Math.sin(a*13)+.1*Math.cos(a*29));
    const breakup=esmooth((.55+.21*Math.sin(a*7)+.22*Math.sin(a*17)+.12*Math.sin(a*31)-.26)/.63);
    surfPixels.data.set([179,201,201,Math.round(160*crest**18*breakup)],(j*256+i)*4);
  }
  surfContext.putImageData(surfPixels,0,0);surfTex.update(false);surfTex.hasAlpha=true;
  const surfMat=materials.estateWave;
  surfMat.diffuseTexture=surfTex;surfMat.useAlphaFromDiffuseTexture=true;
  surfMat.disableDepthWrite=true;surfMat.disableLighting=true;surfMat.alpha=.78;
  const surfP=[],surfI=[],surfUv=[],surfColors=[],surfNormals=[];
  for(let i=0;i<=288;i++){
    const a=i*Math.PI/144,gradient=23+5*Math.sin(a*3)+2.4*Math.cos(a*11);
    for(let j=0;j<=8;j++){
      const f=j/8,r=1+2.59/gradient+f*.061,[u,v]=manorCoastAt(a,r),[x,z]=toWorld(u,v);
      surfP.push(x,-2.558+f*.006,z);surfUv.push(i/32,f*1.7);
      surfColors.push(1,1,1,esmooth((1-f)*4)*esmooth(f*8));
      if(i&&j){const d=i*9+j;surfI.push(d-10,d-1,d-9,d-1,d,d-9);}
    }
  }
  B.VertexData.ComputeNormals(surfP,surfI,surfNormals);
  const surfMesh=new B.Mesh('breaking surf around manor shore',scene),surfData=new B.VertexData();
  Object.assign(surfData,{positions:surfP,indices:surfI,uvs:surfUv,colors:surfColors,normals:surfNormals});
  surfData.applyToMesh(surfMesh);surfMesh.hasVertexAlpha=true;add(exteriorMotion,surfMesh,-86,0,657.4,'estateWave',false);
  const tidePools=[];
  for(const a of [.45,2.1,3.7,5.6]){
    const [u,v]=manorCoastAt(a,.956);
    if(estateRoadAt(u,v).d<10||Math.hypot(u-437,v-108)<30)continue;
    const pool=Array.from({length:24},(_,j)=>{const t=j*Math.PI/12;return [u+2.0*Math.cos(t),v+1.3*Math.sin(t)];});
    const poolSurface=beachHeight(u,v)+.026;
    surface(exteriorDetail,'shallow water in tide pool',pool,poolSurface,'cavePoolWater');
    const rim=pool.map(([x,z],j)=>[x,poolSurface+.018+.012*Math.cos(j*.76),z]);
    const bank=pool.map(([x,z])=>{
      const bu=u+(x-u)*1.2,bv=v+(z-v)*1.2;
      return [bu,beachHeight(bu,bv)-.013,bv];
    });
    estateRing('tidal pools eroded shale lip',rim,bank,'estateRock');
    for(let j=0;j<2;j++)tidePools.push(makeFish(exteriorMotion,u,v,1.1,.65,poolSurface+.004,j*Math.PI,.36,'estateGold'));
    const crab=group('small scuttling shore crab',exteriorMotion.root);
    const body=B.MeshBuilder.CreateSphere('crab shell',{diameter:.28,segments:6},scene);body.parent=crab.root;body.scaling.set(1,.55,.85);body.material=materials.estateCrab;
    for(const side of [-1,1])for(let k=0;k<3;k++){
      const leg=B.MeshBuilder.CreateBox('crab articulated leg',{width:.19,height:.04,depth:.045},scene);leg.parent=crab.root;leg.position.set(side*.16,.01,(k-1)*.075);leg.rotation.z=side*.3;leg.material=materials.estateCrab;
    }
    shoreCrabs.push({crab,u,v,a});
  }
  // 3. Formal estate gardens on the open summit corners, with hedges and roses.
  // Keep the fountain, driveway, mansion entry and elevator landing clear.
  for(const [u,v] of [[460,119],[460,132],[568,127],[566,44],[462,45]]){
    if(estateWalls.some(b=>estateHits(u,v,3,b))||estateFixtures.some(b=>estateHits(u,v,3,b)))continue;
    const y=estateY;
    box(exteriorDetail,'formal garden raised stone bed',u,y+.23,v,7.2,.46,3.6,'estateTrim');
    box(exteriorDetail,'formal garden soil inset',u,y+.47,v,6.8,.04,3.18,'mulch');
    for(let j=0;j<7;j++){
      const x=u-2.85+j*.95;shrub(exteriorDetail,x,v,.82,y+.48);
      for(const side of [-1,1]){
        const z=v+side*.95,stemY=y+.49;
        beam(exteriorDetail,'rose stem',[x,stemY,z],[x+.05,stemY+.42,z],.047,.045,'estateMoss');
        for(let k=0;k<5;k++){const a=k*Math.PI*2/5;const petal=add(exteriorDetail,B.MeshBuilder.CreateSphere('layered rose petal',{diameter:.15,segments:5},scene),x+.05+.075*Math.cos(a),stemY+.45,z+.075*Math.sin(a),j%3?'estateRose':'estateRosePale');petal.scaling.set(.84,.54,1);}
      }
    }
    estateFixtures.push({u:u-3.6,v:v-1.8,w:7.2,d:3.6});
  }
  for(const [u,v] of [[457,108],[571,116],[457,49],[571,49]]){
    if(estateWalls.some(b=>estateHits(u,v,1.3,b))||estateFixtures.some(b=>estateHits(u,v,1.3,b)))continue;
    streetTree(exteriorDetail,u,v,1.65,estateY);
    estateFixtures.push({u:u-.38,v:v-.38,w:.76,d:.76});
  }
  // 4. Concealed courtyard lift entrance and matching underground landing.
  // A controlled lift transition uses the matching endpoints; the shaft is hidden.
  // Wall-integrated lift portals. The lower door faces increasing U (away from tunnel).
  // Upper doorway is inside the grand hall, in the rear wall beside the fireplace.
  const lowerLift={u:552.15,v:108,y:caveFloor,axis:'u',face:1,arrivalU:554.05,arrivalV:108};
  const upperLift={u:530,v:52.0,y:estateY,axis:'v',face:1,arrivalU:530,arrivalV:54.05};
  const liftGates=[];
  function elevatorEntrance(g,q,manor=false){
    const {u,v,y,axis,face}=q;
    const point=(a,b)=>axis==='u'?[u+face*b,v+a]:[u+a,v+face*b];
    const part=(name,a,b,height,w,h,d,key,batch=true)=>{
      const [x,z]=point(a,b);return box(g,name,x,y+height,z,axis==='u'?d:w,h,axis==='u'?w:d,key,batch);
    };
    // Total depth 1.5m instead of the old freestanding 5.1m enclosure.
    const casing=manor?'estateDoor':'hqPanel',trim=manor?'estateGold':'hqTrim',dark=manor?'estateDark':'hqBlack';
    part('wall-mounted elevator back housing',0,-.48,1.76,3.90,3.52,.30,casing);
    part('flush elevator sill',0,.02,.055,3.95,.11,1.54,trim);
    for(const side of [-1,1]){
      part('slender beveled elevator side casing',side*1.72,.02,1.78,.44,3.56,1.36,casing);
      part('elevator sculpted narrow upright trim',side*1.51,.72,1.77,.13,3.48,.12,trim);
      part('inset vertical elevator light',side*1.71,.735,2.12,.08,1.95,.10,manor?'estateGlass':'hqBlue');
    }
    part('deep elevator overhead housing',0,.03,3.39,3.92,.48,1.4,casing);
    part('metal elevator crown molding',0,.72,3.56,3.95,.14,.18,trim);
    part('recessed illuminated floor indicator',0,.80,3.36,.68,.20,.10,manor?'estateGlass':'hqBlue');
    part('dark inner door recess',0,.09,1.62,2.93,3.10,.12,dark);
    for(const side of [-1,1]){
      // Each moving leaf is a small transform with attached trim and inset panels.
      const gate=node('sliding elevator leaf assembly',g.root),[cu,cv]=point(side*.70,.40),[wx,wz]=toWorld(cu,cv);
      gate.position.set(wx,y,wz);
      function leaf(name,x,h,w,height,d,key,offset=0){
        const m=B.MeshBuilder.CreateBox(name,{width:axis==='u'?d:w,height,depth:axis==='u'?w:d},scene);
        m.parent=gate;m.position.set(axis==='u'?-face*offset:-x,h,axis==='u'?x:face*offset);
        m.material=materials[key];m.isPickable=false;return m;
      }
      leaf('solid sliding elevator door leaf',0,1.60,1.37,3.10,.18,manor?'timber':'hqSteel');
      leaf('sculpted door inset graphite panel',0,1.65,1.13,2.69,.085,manor?'estateDoor':'hqPanel',.125);
      for(const x of [-.48,.48])leaf('raised slender metallic door molding',x,1.65,.065,2.60,.10,trim,.17);
      leaf('door lower kickplate',0,.33,1.12,.27,.095,trim,.18);
      liftGates.push({gate,side,q,baseX:wx,baseZ:wz});
    }
    part('elevator call control plate',2.04,.70,1.21,.28,.48,.12,dark);
    part('illuminated elevator call button',2.04,.79,1.24,.13,.13,.065,manor?'estateGlass':'hqBlue');
    const [cx,cz]=point(0,0),w=axis==='u'?1.48:3.92,d=axis==='u'?3.92:1.48;
    const bounds={u:cx-w/2,v:cz-d/2,w,d};
    if(manor)estateFixtures.push(bounds);else hqFixtures.push({...bounds,bottom:0,top:3.65});
  }
  const mansionLiftGroup=group('Manor grand hall concealed lift',interiorGroup.root);
  elevatorEntrance(mansionLiftGroup,upperLift,true);finish(mansionLiftGroup);
  elevatorEntrance(annex,lowerLift,false);
  // 5. Natural underground lake, bridges and cascading water at the back of HQ.
  // Annex floor is deliberately omitted beneath the lake footprint.
  const ap=[],ai=[],nx=52,nz=100;
  for(let j=0;j<=nz;j++)for(let k=0;k<=nx;k++)ap.push([551+k*.5,caveFloor,83+j*.5]);
  for(let j=0;j<nz;j++)for(let k=0;k<nx;k++){
    const a=j*(nx+1)+k,b=a+1,c=a+nx+1,d=c+1;
    const mid=[551+(k+.5)*.5,83+(j+.5)*.5];
    if(lakeAt(...mid)||lakeBridge(...mid))continue;
    ai.push(a,c,b,b,c,d);
  }
  estateMesh('annex connected floor with carved lake opening',ap,ai,'hqFloor',false,annex);
  const lakeOutline=Array.from({length:64},(_,j)=>{const a=j*Math.PI/32;return [565+10.7*Math.cos(a),91.5+6.9*Math.sin(a)];});
  surface(annex,'underground lake dark basin',lakeOutline,-.29,'cavePoolBed');
  const lakeMat=poolMat.clone('underground moving lake water');lakeMat.diffuseTexture=pondTexture.clone();lakeMat.diffuseColor.set(.16,.35,.48);lakeMat.emissiveColor.set(.05,.13,.22);materials.hqLake=lakeMat;
  surface(annex,'subterranean blue reflective water',lakeOutline,-.18,'hqLake');
  for(let j=0;j<64;j++){
    const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
    if(Math.abs(Math.sin(a))<.26)continue;
    const u=565+10.8*Math.cos(a),v=91.5+7*Math.sin(a);
    if(j%3===0)rock(annex,'lake bank sculpted angular stone',u,.20,v,1.1,.65,1.1,'hqRockLight');
  }
  box(annex,'walkable underground lake bridge',565,caveFloor-.07,91.5,23,.14,3.10,'hqSteel');
  for(let u=554;u<576;u+=1.4)box(annex,'bridge distinct non-slip tread',u,caveFloor+.023,91.5,.07,.025,2.82,'hqTrim');
  for(const side of [-1,1]){
    for(let u=554;u<=576;u+=2)box(annex,'lake bridge railing stanchion',u,.61,91.5+side*1.48,.10,1.12,.10,'hqGold');
    beam(annex,'lake bridge gold safety rail',[553.7,1.14,91.5+side*1.48],[576.3,1.14,91.5+side*1.48],.12,.12,'hqGold');
    for(let u=555;u<576;u+=3)box(annex,'submerged blue bridge edge glow',u,.03,91.5+side*1.36,.7,.025,.10,'hqBlue');
  }
  const fallP=[],fallI=[],fallUV=[];
  for(let j=0;j<=14;j++)for(let k=0;k<=12;k++){const t=j/14,q=k/12;fallP.push([565+(q-.5)*5.2,7.8*(1-t)+.07*t,84.1+.75*t]);fallUV.push(q*1.5,1-t*2);}
  for(let j=0;j<14;j++)for(let k=0;k<12;k++){const a=j*13+k,b=a+1,c=a+13,d=c+1;fallI.push(a,b,c,b,d,c);}
  const lakeFalls=waterSurface('subterranean water running down rock into lake',fallP,fallI,fallUV,'caveFalls');lakeFalls.parent=annex.root;
  // 6. Functional motor turntable controls and lift animation. Move only a parked Batmobile.
  const rotor=group('rotating turntable directional markers',hq.root),[tx,tz]=toWorld(531,108);rotor.root.position.set(tx,0,tz);
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2,m=B.MeshBuilder.CreateBox('rotating platform radial illuminated marker',{width:.16,height:.035,depth:1.2},scene);
    m.parent=rotor.root;m.position.set(Math.cos(a)*6.4,caveFloor+.118,Math.sin(a)*6.4);m.rotation.y=-a+Math.PI/2;m.material=materials.hqBlue;
  }
  let turnRemaining=0,liftTarget=0;
  function startTurntable(){
    if(turnRemaining>.001)return 'Turntable already moving';
    if(!window.game2ParkedVehicle?.('check',531,108,5.0))return 'Park the Batmobile on the center platform first';
    turnRemaining=Math.PI;return 'Turntable rotating';
  }
  function startServiceLift(){
    if(!window.game2ParkedVehicle?.('check',535,127.7,2.2))return 'Park the Batmobile on the lift first';
    liftTarget=liftTarget>.1?0:1.65;return liftTarget?'Service lift raising':'Service lift lowering';
  }
  // 7. Cave ecosystem, flying bats, luminous fungi, dripping water and low mist.
  for(let j=0;j<18;j++){
    const bat=group('animated flying cave bat',hq.root),phase=j*2.399;
    const body=B.MeshBuilder.CreateSphere('bat body',{diameter:.22,segments:5},scene);body.parent=bat.root;body.scaling.set(.65,.7,1.25);body.material=materials.hqBlack;
    const wings=[];
    for(const side of [-1,1]){
      const hinge=node('bat wing hinge',bat.root),p=[0,0,0,side*.52,0,.04,side*.38,0,-.16,side*.24,0,-.10,side*.10,0,-.25],ix=[0,1,2,0,2,3,0,3,4];
      const wing=organicMesh('sculpted bat wing membrane',p,ix,'hqBlack',hinge);wings.push({hinge,side});
    }
    animatedBats.push({bat,wings,phase});
  }
  for(let j=0;j<24;j++){
    const u=553+(j%8)*2.6,v=84.3+Math.floor(j/8)*.45,y=.24+(j%3)*.12;
    cylinder(annex,'small luminous fungus stem',u,y*.5,v,.09,y,'hqRockLight',.055);
    const cap=add(annex,B.MeshBuilder.CreateSphere('glowing mushroom cap',{diameter:.24+(j%3)*.05,segments:6},scene),u,y,v,'hqFungus');cap.scaling.y=.45;
  }
  for(let j=0;j<9;j++){
    const drop=B.MeshBuilder.CreateSphere('cave ceiling drip',{diameter:.08,segments:4},scene);
    add(annex,drop,556+j*2.1,7.7,85.5+j%3*.8,'estateSpray',false);estateDrips.push(drop);
  }
  for(let j=0;j<6;j++){
    const mist=add(annex,B.MeshBuilder.CreateSphere('low subterranean lake mist',{diameter:1,segments:6},scene),557+j*3.2,.28,88.5+j%2*5,'hqMist');mist.scaling.set(3.8,.28,1.6);
  }
  // 8. Lighting: local pools of underground light and warm exterior garden lamps.
  for(const [u,v,y,key] of [[564,93,5.8,'blue'],[565,118,5.8,'amber'],[572,108,6.5,'blue']]){
    const [x,z]=toWorld(u,v),l=new B.PointLight('annex atmospheric '+key,new B.Vector3(x,y,z),scene);l.parent=hq.root;l.diffuse=key==='blue'?new B.Color3(.25,.63,1):new B.Color3(1,.67,.36);l.intensity=.55;l.range=22;l.setEnabled(false);hqLights.push(l);
  }
  const gardenLights=[];
  for(const [u,v] of [[460,119],[569,127],[552,135],[476,135]]){
    estateLantern(u,estateY,v,.8);
    const [x,z]=toWorld(u,v),l=new B.PointLight('estate warm garden lantern',new B.Vector3(x,estateY+1.4,z),scene);l.parent=estateGroup.root;l.diffuse.set(1,.69,.32);l.intensity=.38;l.range=13;l.setEnabled(false);gardenLights.push({l,u,v});
  }
  // 9. Natural mountain foot trails, with stone treads following the actual terrain.
  for(const side of [-1,1]){
    const trail=[];
    for(let j=0;j<=48;j++){
      const t=j/48,u=side<0?451-21*t:577+21*t,v=61+69*t+7*Math.sin(t*Math.PI*4),y=estateGround(u,v);
      if(y<.18||estateRoadAt(u,v).d<9||Math.hypot(u-437,v-108)<22){trail.push(null);continue;}
      trail.push([u,y+.075,v]);
      if(j%4===0){const z=v+1.65;rock(exteriorDetail,'low trail wayfinding stone',u,estateGround(u,z)+.24,z,.55,.48,.62,'estateRock2');}
    }
    for(let j=1;j<trail.length;j++)if(trail[j]&&trail[j-1])beam(exteriorDetail,'mountain walking trail stone tread',trail[j-1],trail[j],1.25,.11,'estatePathStone');
  }
  // Rear chamber reconstruction: a consistent steel-and-bronze extension of main HQ.
  const rearSigns=new Map();
  function rearSign(label,u,y,v,w,h,axis='z'){
    let key=rearSigns.get(label);
    if(!key){
      key='annexSign'+rearSigns.size;rearSigns.set(label,key);
      const tex=new B.DynamicTexture(key,{width:512,height:128},scene,true),c=tex.getContext();
      c.fillStyle='#18222c';c.fillRect(0,0,512,128);c.strokeStyle='#b79a59';c.lineWidth=5;c.strokeRect(5,5,502,118);
      c.font='bold 39px sans-serif';c.fillStyle='#cceaf3';c.textAlign='center';c.textBaseline='middle';c.fillText(label,256,64,477);tex.update();
      const mat=new B.StandardMaterial(key,scene);mat.diffuseTexture=tex;mat.emissiveTexture=tex;mat.emissiveColor.set(.48,.65,.73);mat.specularColor.set(0,0,0);mat.backFaceCulling=true;materials[key]=mat;
    }
    if(axis==='x')box(annex,'sign metal mounting case',u+.10,y,v,.16,h+.12,w+.12,'hqBlack');
    else box(annex,'sign metal mounting case',u,y,v+.10,w+.12,h+.12,.16,'hqBlack');
    const p=B.MeshBuilder.CreatePlane('readable '+label,{width:w,height:h,sideOrientation:B.Mesh.FRONTSIDE},scene);
    add(annex,p,axis==='x'?u-.085:u,y,axis==='z'?v-.085:v,key,false);if(axis==='x')p.rotation.y=Math.PI/2;
  }
  // Structural ribs echo the main motor court; strong arch silhouette, integrated lighting.
  for(const u of [554,564,574]){
    for(const side of [-1,1]){
      const v=108+side*23.9;
      beam(annex,'rear cavern steel rib column',[u,.2,v],[u,7.9,v],.88,1.1,'hqSteel');
      beam(annex,'rear cavern rib shoulder',[u,7.9,v],[u,10.75,108+side*16.5],.88,1.10,'hqSteel');
      beam(annex,'rear cavern rib roof span',[u,10.75,108+side*16.5],[u,12.05,108],.86,1.12,'hqSteel');
      box(annex,'rear rib embedded cyan light',u-.48,7.65,v-side*.45,.075,1.45,.16,'hqBlue');
      box(annex,'rear rib gold connector',u,6.9,v-side*.30,1.04,.27,.95,'hqGold');
    }
    box(annex,'rear chamber overhead strip luminaire',u,10.90,108,1.55,.19,5.2,'hqAmber');
  }
  for(const z of [90,125]){
    beam(annex,'rear vaulted utility conduit',[552,8.8,z],[576,8.8,z],.24,.24,'hqTrim');
    for(let u=554;u<=574;u+=5)box(annex,'rear conduit hanger',u,8.8,z,.28,.40,.40,'hqGold');
  }
  // Passage frames and signs. The 5m passages in the command bulkhead remain clear.
  for(const [z,label] of [[100.5,'UNDERGROUND LAKE'],[115.5,'ARMORY & HOLDING']]){
    for(const side of [-1,1]){
      box(annex,'rear passage heavy jamb',551.4,2.5,z+side*2.43,.70,5,.28,'hqSteel');
      box(annex,'rear passage recessed cyan accent',551.0,2.4,z+side*2.43,.075,3.2,.11,'hqBlue');
    }
    box(annex,'rear passage lintel',551.4,5.0,z,.73,.45,5.15,'hqSteel');
  }
  // Promenade and lake rail: clear walkway around the carved water, with matching gold trim.
  for(const z of [99.0,117.4]){
    box(annex,'flush rear corridor inlay',564,caveFloor+.032,z,23.1,.025,.15,'hqGold');
    for(let u=553;u<576;u+=3.0)box(annex,'recessed corridor light',u,caveFloor+.047,z+.28,.72,.045,.12,'hqBlue');
  }
  // Four suit bays. Open fronts, separate rear/side panels, physical stands, distinct number plates.
  for(let j=0;j<4;j++){
    const v=102+j*4.2,u=574.9;
    fixture('suit bay solid rear panel',u+.36,2.0,v,.40,3.8,3.48,'hqPanel');
    for(const side of [-1,1]){
      fixture('suit bay sculpted vertical side',u-.12,1.93,v+side*1.67,1.35,3.86,.25,'hqSteel');
      hb('suit bay inset cyan edge',u-.87,1.95,v+side*1.50,.10,3.28,.085,'hqBlue');
    }
    fixture('suit display raised pedestal',u-.37,.19,v,1.56,.38,2.62,'hqTrim');
    hb('suit stand upright',u-.18,1.67,v,.13,2.55,.13,'hqBlack');
    hb('suit stand shoulders',u-.18,2.74,v,.14,.15,1.24,'hqBlack');
    hb('suit bay canopy',u-.18,3.85,v,1.46,.23,3.55,'hqSteel');
    hb('suit bay warm ceiling light',u-.27,3.70,v,1.05,.08,2.6,'hqAmber');
  }
  // Four compact equipment bays in two balanced pairs, against solid walls.
  // Orient each open display toward the promenade; leave the center and cell aisle empty.
  const gearSlots=[{u:552.12,v:119.65,face:1},{u:552.12,v:123.12,face:1},{u:575.75,v:118.85,face:-1},{u:575.75,v:122.32,face:-1}];
  for(const {u,v,face} of gearSlots){
    const part=(name,a,b,y,w,h,d,key)=>box(annex,name,u+face*b,y,v+a,d,h,w,key);
    fixture('wall-integrated equipment cabinet',u,.69,v,1.28,1.38,2.60,'hqPanel');
    part('armory deep padded rear panel',0,-.49,2.02,2.6,1.34,.20,'hqBlack');
    part('armory sculpted upper hood',0,0,2.77,2.70,.24,1.31,'hqSteel');
    for(const side of [-1,1]){
      part('equipment cabinet end pillar',side*1.22,0,2.06,.18,1.22,1.25,'hqTrim');
      part('equipment slot inset side lighting',side*1.08,.60,2.10,.075,.92,.065,'hqBlue');
      part('adjustable gear hook',side*.67,-.26,1.95,.12,.22,.29,'hqTrim');
      part('equipment drawer recessed seam',side*.71,.65,.71,.045,1.04,.035,'hqTrim');
    }
    part('recessed equipment display tray',0,.04,1.47,2.27,.13,1.13,'hqSteel');
    part('warm concealed cabinet light',0,.21,2.60,2.10,.08,.16,'hqAmber');
    part('lower cabinet brass pull',0,.70,.76,.62,.10,.11,'hqGold');
  }
  const grapnelDisplay=makeGameGrapnel(B,scene,annex.root);
  {const [x,z]=toWorld(552.32,119.65);grapnelDisplay.position.set(x,1.67,z);grapnelDisplay.rotation.y=Math.PI*.06;grapnelDisplay.scaling.setAll(1.45);}
  let grapnelTaken=false;
  // Four unmistakable jail cells: masonry/steel walls, a full fixed barred frontage,
  // and a distinct framed barred door with actual hinge cylinders, handle and lock.
  // Doors are currently locked; invisible blocking volumes exactly follow the visible bars.
  for(let j=0;j<4;j++){
    const u=554.8+j*5.7,v=129.3,w=5.5,front=v-3.0,doorHalf=.86;
    fixture('containment cell rear solid wall',u,2.15,v+3.0,w,4.3,.48,'hqSteel');
    fixture('containment cell side solid wall',u-w/2,2.15,v,.32,4.3,6.25,'hqPanel');
    hqFixtures.push({u:u-w/2,v:front-.12,w,d:.24,bottom:0,top:4.30});
    // Two dark steel fixed grilles with separate inset heavy sliding jail gate.
    for(const side of [-1,1]){
      const center=u+side*(doorHalf+(w/2-doorHalf)/2),panelW=w/2-doorHalf;
      for(const y of [.23,3.88])hb('fixed grille heavy horizontal frame',center,y,front,panelW,.22,.30,'hqBlack');
      for(let k=0;k<5;k++){const x=u+side*(doorHalf+.18+k*(panelW-.36)/4);cylinder(annex,'fixed round prison bar',x,2.05,front,.13,3.55,'hqSteel');}
      hb('fixed grille middle brace',center,2.06,front,panelW,.14,.23,'hqSteel');
    }
    hb('recessed cell threshold',u,.08,front-.13,2.18,.15,.55,'hqTrim');
    for(const side of [-1,1])hb('heavy prison door jamb',u+side*.97,2.06,front-.12,.24,4.12,.42,'hqBlack');
    hb('sliding jail gate overhead track',u,4.05,front-.16,2.35,.27,.45,'hqBlack');
    const doorZ=front-.34;
    for(const side of [-1,1])hb('separate jail gate vertical frame',u+side*.77,2.05,doorZ,.18,3.72,.24,'hqSteel');
    for(const y of [.28,1.83,3.83])hb('separate jail gate cross member',u,y,doorZ,1.72,.19,.25,'hqSteel');
    for(let k=0;k<5;k++)cylinder(annex,'round steel jail door bars',u-.54+k*.27,2.05,doorZ,.14,3.37,'hqTrim');
    hb('rectangular locking plate',u+.64,1.79,doorZ-.18,.38,.52,.18,'hqBlack');
    hb('large visible mechanical bolt',u+.83,1.79,doorZ-.30,.50,.13,.12,'hqGold');
    for(const y of [1.59,2.15])hb('handle mount',u+.39,y,doorZ-.18,.15,.11,.21,'hqTrim');
    hb('vertical grab handle',u+.39,1.87,doorZ-.36,.12,.56,.12,'hqTrim');
    hb('red locked cell indicator',u+1.51,3.70,front-.20,.30,.21,.10,'hqRed');
    hb('cell wall bunk steel frame',u+1.52,.64,v+.8,1.10,.22,2.5,'hqTrim');
    hb('cell mattress',u+1.52,.82,v+.8,1.0,.14,2.25,'hqPanel');
    for(const d of [-.85,.85])hb('bunk steel leg',u+1.52,.28,v+.8+d,.13,.56,.13,'hqSteel');
    hb('cell overhead light',u,4.02,v+.7,1.25,.12,1.65,'hqAmber');
    rearSign('0'+(j+1),u,4.34,front-.25,.86,.48);
  }
  fixture('containment final side wall',574.7,2.15,129.3,.38,4.3,6.25,'hqPanel');
  // Replace the plain exterior-looking elevator surround with a visually integrated sign and steel framing.
  // Restrict dynamic illumination to nearby relevant lights; keep lights from constantly
  // re-enabling and recompiling every material at the waterfall threshold.
  // Rear annex visual overhaul: match the motor court's heavy graphite industrial geometry.
  for(const u of [555,563,571]){
    for(const z of [84.3,131.6]){
      box(annex,'deep rear chamber wall buttress',u,6.5,z,1.10,4.2,1.10,'hqPanel');
      box(annex,'recessed amber industrial wall lamp',u,6.9,z+(z<108?.64:-.64),.46,1.05,.16,'hqAmber');
    }
    beam(annex,'annex structural ceiling crossbeam',[u,9.95,87],[u,9.95,129],.46,.54,'hqSteel');
  }
  for(const z of [104.1,111.8]){
    box(annex,'rear promenade graphite walking lane',563.5,caveFloor+.017,z,23.8,.026,1.8,'hqPanel');
    for(const side of [-1,1])box(annex,'rear promenade narrow brass border',563.5,caveFloor+.049,z+side*.94,23.7,.025,.095,'hqGold');
  }
  // Suit bays have clearly identifiable empty mannequin stands, not random floating trim.
  for(let j=0;j<4;j++){
    const v=102+j*4.2,u=574.9;
    box(annex,'suit bay dark interior backboard',u+.10,2.0,v,.12,3.2,2.85,'hqBlack');
    box(annex,'suit mannequin hanger shoulder silhouette',u-.30,2.72,v,.28,.20,1.48,'hqTrim');
    cylinder(annex,'suit display mannequin head support',u-.30,3.01,v,.24,.48,'hqTrim');
  }
  finish(servicePlatform);finish(exteriorDetail);finish(annex);
  function animateEstateExpansion(u,v,y,t,dt,hideSurface=false){
    const outside=y>=15||u<437||!caveLow(u,v,y),near=Math.hypot(u-514,v-107)<210;
    const showExterior=near&&!hideSurface;if(exteriorDetail.root.isEnabled(false)!==showExterior)exteriorDetail.root.setEnabled(showExterior);
    if(exteriorMotion.root.isEnabled(false)!==showExterior)exteriorMotion.root.setEnabled(showExterior);
    if(near&&outside&&Math.abs(u-caveMouth)>12&&Math.floor(t*12)!==Math.floor((t-dt)*12)){
      surfTex.vOffset=(t*.26)%1;
      for(const fish of tidePools)if(fish?.f&&!fish.f.isDisposed())poseFish(fish,t);
      for(const {crab,u:cu,v:cv,a} of shoreCrabs){const [x,z]=toWorld(cu+2.6*Math.cos(a)+.3*Math.sin(t*.7+a),cv+1.9*Math.sin(a)+.25*Math.cos(t*.8+a));crab.root.position.set(x,.11,z);}
    }
    for(const {l,u:lu,v:lv} of gardenLights){const on=outside&&Math.hypot(u-lu,v-lv)<(l.isEnabled(false)?40:32);if(l.isEnabled(false)!==on)l.setEnabled(on);}
    const inHQ=!outside&&u>=449;
    if(inHQ){
      lakeMat.diffuseTexture.uOffset=(t*.027)%1;lakeMat.diffuseTexture.vOffset=(t*.014)%1;waterTex.vOffset=(t*.64)%1;
      for(const {bat,wings,phase} of animatedBats){const a=t*.55+phase,bu=526+22*Math.cos(a),bv=108+13*Math.sin(a*1.13),visible=Math.hypot(u-bu,v-bv)<45;if(bat.root.isEnabled(false)!==visible)bat.root.setEnabled(visible);if(!visible)continue;const [x,z]=toWorld(bu,bv);bat.root.position.set(x,8.2+1.0*Math.sin(a*2.1),z);bat.root.rotation.y=-a;for(const {hinge,side} of wings)hinge.rotation.z=side*Math.sin(t*12+phase)*.7;}
      for(let j=0;j<estateDrips.length;j++)estateDrips[j].position.y=.12+7.6*(1-((t*.64+j*.17)%1)**2);
      if(turnRemaining>0){const d=Math.min(turnRemaining,dt*.64);if(window.game2ParkedVehicle?.('rotate',531,108,d)){rotor.root.rotation.y+=d;turnRemaining-=d;}else turnRemaining=0;}
      if(Math.abs(liftTarget-serviceLiftHeight)>.001){const d=Math.sign(liftTarget-serviceLiftHeight)*Math.min(Math.abs(liftTarget-serviceLiftHeight),dt*.55);if(window.game2ParkedVehicle?.('lift',535,127.7,d)){serviceLiftHeight+=d;servicePlatform.root.position.y=serviceLiftHeight;}else liftTarget=serviceLiftHeight;}
    }
    for(const o of liftGates){const q=o.q,active=Math.abs(y-q.y)<2&&Math.hypot(u-q.arrivalU,v-q.arrivalV)<2.1,amount=active?1.27:0,k=Math.min(1,dt*4);const x=o.baseX+(q.axis==='v'?-o.side*amount:0),z=o.baseZ+(q.axis==='u'?o.side*amount:0);o.gate.position.x+=(x-o.gate.position.x)*k;o.gate.position.z+=(z-o.gate.position.z)*k;}
    if(lakeFalls.isEnabled(false)!==inHQ)lakeFalls.setEnabled(inHQ);
  }
  finish(hq);
  // Keep detailed interior groups out of the render list when outside the cave.
  hq.root.setEnabled(false);
  console.info('Batcave HQ: two distinct side modules, clear drive court, walkable mezzanines',hqFixtures.length,'fixture bounds');
  finish(caveGroup);animateCaveFalls(437,108,0);
  finish(estateGroup);
  // Static cave geometry now has explicit ownership; avoid disabling parent groups blindly.
  window.gameRenderZone=()=>activeRegion;
  window.gameCaveGeometry=()=>({tunnel:caveGroup.root.getChildMeshes().length,headquarters:hq.root.getChildMeshes().length,annex:annex.root.getChildMeshes().length,visible:hq.root.isEnabled(),walls:hq.root.getChildMeshes().filter(m=>m.material===materials.hqRock||m.material===materials.hqRockLight).reduce((n,m)=>n+m.getTotalVertices(),0)});
  const caveLightMask=0x10000000;let actorLightScan=-Infinity;
  function caveLightMesh(mesh){if(!(mesh.layerMask&caveLightMask)){mesh.layerMask|=caveLightMask;mesh._resyncLightSources?.();}}
  for(const group of [hq,caveGroup])for(const m of group.root.getChildMeshes())caveLightMesh(m);
  for(const light of hqLights)light.includeOnlyWithLayerMask=caveLightMask;
  const warmMaterials=new WeakSet();let warmQueue=[],warming=false,warmQueued=false;
  function prepareCaveShaders(){
    if(!warmQueued){warmQueued=true;const seen=new Set();for(const root of [caveGroup.root,hq.root])for(const mesh of root.getChildMeshes()){const mat=mesh.material;if(mat&&!seen.has(mat)&&!warmMaterials.has(mat)&&typeof mat.forceCompilationAsync==='function'){seen.add(mat);warmQueue.push({mesh,mat});}}}
    if(warming||!warmQueue.length||typeof window.requestIdleCallback!=='function')return;
    warming=true;window.requestIdleCallback(deadline=>{if(deadline.timeRemaining()<3){warming=false;return;}const q=warmQueue.shift();if(!q||q.mesh.isDisposed()||!hq.root.isEnabled()){warming=false;return;}warmMaterials.add(q.mat);try{Promise.resolve(q.mat.forceCompilationAsync(q.mesh)).catch(()=>{}).finally(()=>{warming=false;});}catch{warming=false;}});
  }

  // Freeze only direct, immutable static meshes, never animated gates, lifts, water, characters or vehicle roots.
  for(const group of [hq,caveGroup,annex])for(const m of group.root.getChildMeshes(true))if(!estateDrips.includes(m))m.freezeWorldMatrix?.();
  console.info('Wayne Manor: new road length',el.toFixed(1),'rise',estateY,'grade',((estateY-bridgeTop)/(el-39)*100).toFixed(1)+'% average climbing grade');
  function districtBarrier(g,name,u,v,w,d,bottom,height,key){
    districtObstacles.push({u:u-w/2,v:v-d/2,w,d,bottom,top:bottom+height});
    return box(g,name,u,bottom+height/2,v,w,height,d,key);
  }
  function terminalFacade(b,shell,upper){
    const {mid:[u,v]}=b.plan,x=b.u+b.w,stone=materials.stationBlocks?'stationBlocks':'limestone';
    // Repeated voussoirs, projecting masonry, and a clock built from concentric metal faces.
    for(const offset of [-12,0,12]){
      const center=v+offset;
      for(const k of [-1,1]){
        box(upper,'central station dressed arch pier',x+.65,4.75,center+k*4.25,1.42,9.5,1.1,stone);
        box(upper,'central station pier capital',x+.81,9.20,center+k*4.25,2.13,.47,1.49,'ivory');
      }
      const glassBottom=offset?2.1:5.1,glassX=x+.23;
      const profile=[[-3.94,glassBottom],[3.94,glassBottom]];
      for(let i=0;i<=18;i++){
        const a=Math.PI*i/18;
        profile.push([Math.cos(a)*3.94,9.47+Math.sin(a)*3.96]);
      }
      const p=[],indices=[],uvs=[];
      for(const [z,y] of profile){
        const [gx,gz]=toWorld(glassX,center+z);
        p.push(gx,y,gz);uvs.push((z+3.94)/7.88,(y-glassBottom)/(13.43-glassBottom));
      }
      for(let i=1;i<profile.length-1;i++)indices.push(0,i+1,i);
      const glass=organicMesh('Recessed arched station curtain wall',p,indices,'paneOffice',upper.root);
      glass.setVerticesData(B.VertexBuffer.UVKind,uvs);
      for(const k of [-1,0,1]){
        const z=k*2.20,top=9.47+Math.sqrt(3.94**2-z*z);
        box(upper,'station bronze window upright',x+.34,(glassBottom+top)/2,center+z,.15,top-glassBottom,.11,'brass');
      }
      for(const y of [5.8,8.6,11.4]){
        const width=y<9.47?7.89:Math.sqrt(3.94**2-(y-9.47)**2)*2;
        box(upper,'station arched window transom',x+.36,y,center,.16,.115,width,'brass');
      }
      for(let i=0;i<14;i++){
        const a=Math.PI*i/14,c=Math.PI*(i+1)/14;
        beam(upper,'carved station arch block',[x+.68,9.47+4.26*Math.sin(a),center+4.26*Math.cos(a)],
          [x+.68,9.47+4.26*Math.sin(c),center+4.26*Math.cos(c)],.78,.83,i===6||i===7?'ivory':stone);
      }
    }
    for(const y of [4.2,14.7,20.8])box(upper,'heavy station masonry cornice',x+.42,y,v,1.76,.53,b.d+.82,stone);
    box(upper,'station clock tower',x-2,25.7,v,7.6,11.8,11.1,stone);
    box(upper,'station clock tower setback',x-2,32.08,v,6.2,1.42,8.8,'oxidized');
    if(wallKit.slateCorner&&materials.stationBlocks)for(const side of [-1,1]){
      quoinStack(upper,'slateCorner','stationBlocks',x-2,v,7.61,11.11,20,11.4,1.4,[1,side]);
    }
    cylinder(upper,'central station cupola',x-2,35.06,v,5.7,5.05,'copperRoof',.38);
    const clockFace=(label,xx,r,th,key)=>{
      const clock=add(upper,B.MeshBuilder.CreateCylinder(label,{diameter:r*2,height:th,tessellation:48},scene),xx,26.7,v,key);
      clock.rotation.z=Math.PI/2;
    };
    clockFace('station clock cast bronze bezel',x+1.91,3.83,.42,'brass');
    clockFace('station clock opal dial',x+2.17,3.42,.15,'ivory');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,lo=i%3===0?2.64:2.87;
      beam(upper,'station clock dial marker',[x+2.27,26.7+lo*Math.cos(a),v+lo*Math.sin(a)],
        [x+2.27,26.7+3.12*Math.cos(a),v+3.12*Math.sin(a)],.11,.13,'metal');
    }
    beam(upper,'station minute hand',[x+2.34,26.7,v],[x+2.34,29.25,v-.23],.115,.16,'metal');
    beam(upper,'station hour hand',[x+2.39,26.7,v],[x+2.39,25.6,v+1.40],.16,.18,'metal');
    box(shell,'covered central taxi entrance',x+2.42,3.29,v,4.8,.30,7.4,'oxidized');
    for(const k of [-1,1]){
      box(shell,'canopy cast iron end upright',x+4.46,1.61,v+k*3.52,.15,3.22,.15,'metal');
      box(shell,'central station canopy light',x+2.58,3.13,v+k*2.46,3.09,.040,.13,'windowWarm');
    }
  }

  function buildRidgeEscarpment(g){
    const stone=new B.StandardMaterial('Burnside exposed shale and soil',scene);
    stone.diffuseTexture=estateCliffMaterial.diffuseTexture;
    stone.bumpTexture=estateCliffMaterial.bumpTexture;
    stone.diffuseColor.set(.61,.64,.58);
    stone.emissiveColor.set(.025,.026,.023);
    stone.specularColor.set(.02,.023,.02);
    stone.backFaceCulling=false;stone.twoSidedLighting=true;
    materials.burnsideRock=stone;

    const columns=226,rows=87,positions=[],points=[],indices=[],grassIndices=[],uvs=[],grassUV=[],colors=[];
    stone.forceDepthWrite=true;
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
      const u=260+232*i/columns,v=266+84*j/rows,[x,z]=toWorld(u,v);
      const height=ridgeGround(u,v);
      const deck=ridgeAt(u,v);
      const beneathDeck=deck&&deck.dist<(v>319?ridgeWalkHalf+.22:ridgeDeckHalf+.32)&&!underpassAt(u,v);
      points.push({height,land:inside(u,v,main)&&!beneathDeck&&!(v>315&&streetEdge(u,v)<2.65)});
      positions.push(x,height-.023,z);
      // Include height in the UVs to retain texture detail on the steep ledges.
      uvs.push(u/4.6+height*.17,(v+height*.78)/4.2);grassUV.push(u/8,v/8);
      const mottling=.5+.25*Math.cos(u*.39+v*.36)+.25*Math.sin(u*.17-v*.54);
      const blend=arkhamEase((height-.16-mottling*.31)/1.45);
      const band=.76+.16*mottling+.095*Math.sin(height*6.2+u*.11)+.04*Math.sin(u*1.7+v*.54);
      colors.push(band,band,band,blend);
      if(i&&j){
        const d=points.length-1,b=d-1,c=d-columns-1,a=c-1;
        const quad=[points[a],points[b],points[c],points[d]];
        if(quad.every(p=>p.land)&&quad.some(p=>p.height>.003)){
          const faces=(i+j)%2?[a,c,b,b,c,d]:[a,d,b,a,c,d];
          if(quad.some(p=>p.height>.17))indices.push(...faces);
          if(quad.some(p=>p.height<2.7))grassIndices.push(...faces);
        }
      }
    }
    const rock=organicMesh('Burnside continuous mountain, terraces and road shoulders',positions,indices,'burnsideRock',g.root);
    rock.setVerticesData(B.VertexBuffer.UVKind,uvs);
    rock.setVerticesData(B.VertexBuffer.ColorKind,colors);
    rock.hasVertexAlpha=true;
    const grass=organicMesh('Burnside hillside turf matching Gotham meadow',positions.map((y,i)=>i%3===1?y-.009:y),grassIndices,'sod',g.root);
    grass.setVerticesData(B.VertexBuffer.UVKind,grassUV);
    const normals=rock.getVerticesData(B.VertexBuffer.NormalKind);
    let up=0;
    for(let i=1;i<normals.length;i+=3)up+=normals[i];
    if(up<0){rock.flipFaces(true);grass.flipFaces(true);}
    const grassNormals=grass.getVerticesData(B.VertexBuffer.NormalKind);
    for(let i=0;i<grassNormals.length;i+=3){
      const f=arkhamEase(points[i/3].height/.75);
      grassNormals[i]*=f;grassNormals[i+1]=Math.abs(grassNormals[i+1])*f+1-f;grassNormals[i+2]*=f;
    }
    grass.setVerticesData(B.VertexBuffer.NormalKind,grassNormals);
  }

  function* buildRidge(g){
    buildRidgeEscarpment(g);
    function offset(i,d,y){
      const [u,v]=ridgeOffset(i,d),h=ridgePath[i][2];
      const atMouth=(i===0||i===ridgePath.length-1);
      return [u,h+(atMouth&&y===.115?.154:Math.min(y,h*.14)),v];
    }
    function strip(name,lo,hi,height,key){
      const p=[],ix=[],uv=[];
      for(let i=0;i<ridgePath.length;i++)for(const d of [lo,hi]){
        const [u,y,v]=offset(i,d,height),[x,z]=toWorld(u,v);
        p.push(x,y,z);const scale=key==='asphalt'?5:key==='walk'?3.6:4;uv.push(u/scale,v/scale);
      }
      for(let i=0;i<ridgePath.length-1;i++){
        const a=i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3);
      }
      const mesh=organicMesh(name,p,ix,key,g.root);
      mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
      if(mesh.getVerticesData(B.VertexBuffer.NormalKind)[1]<0)mesh.flipFaces(true);
      if(!g.by.has(key))g.by.set(key,[]);
      g.by.get(key).push(mesh);
    }
    strip('Burnside Ridge graded two-lane asphalt',-ridgeDeckHalf,ridgeDeckHalf,.042,'asphalt');
    const house=buildings.find(cutoutHouse);
    for(const side of [-1,1]){
      yield;
      const gaps=side===1?burnsideStairs:house?[{u:house.plan.door[0],width:2.85}]:[];
      const inGap=u=>gaps.some(s=>Math.abs(s.u-u)<s.width/2+.22);
      const [lo,hi]=[ridgeDeckHalf*side,ridgeWalkHalf*side].sort((a,b)=>a-b);
      strip('Burnside raised pedestrian sidewalk',lo,hi,.115,'walk');
      strip('Burnside continuous granite curb',side*5.2-.09,side*5.2+.09,.132,'stone');
      for(let i=0;i<ridgePath.length-1;i++){
        function railBetween(name,d,y,w,h,key){
          const a=offset(i,side*d,y),b=offset(i+1,side*d,y),parts=[0,1];
          if(Math.abs(b[0]-a[0])>.1)for(const {u,width} of gaps){
            for(const x of [u-width/2-.22,u+width/2+.22]){
              const t=(x-a[0])/(b[0]-a[0]);if(t>0&&t<1)parts.push(t);
            }
          }
          parts.sort((a,b)=>a-b);
          const at=t=>a.map((n,k)=>n+(b[k]-n)*t);
          for(let k=1;k<parts.length;k++){
            const [u]=at((parts[k-1]+parts[k])/2);
            if(inGap(u))continue;
            beam(g,name,at(parts[k-1]),at(parts[k]),w,h,key);
          }
        }
        if(i>0&&i<ridgePath.length-2)railBetween('ridge retaining-wall cope',7,.24,.27,.22,'limestone');
        const seg=ridgeSegments[i];
        for(let t=2;t<seg.length;t+=2.5){
          const u=seg.a[0]+seg.ux*t-seg.uz*side*6.93,v=seg.a[1]+seg.uz*t+seg.ux*side*6.93;
          const y=seg.a[2]+(seg.b[2]-seg.a[2])*t/seg.length;
          if(y<.85||inGap(u))continue;
          cylinder(g,'iron ridge railing picket',u,y+.69,v,.08,.94,'metal',.062);
        }
        if(i>0&&i<ridgePath.length-2)
          railBetween('iron ridge handrail',6.94,1.11,.08,.078,'metal');
      }
    }
    for(const seg of ridgeSegments){
      yield;
      const {a,b,length,ux,uz}=seg;
      for(let t=4;t<length-2;t+=7){
        const u=a[0]+ux*t,v=a[1]+uz*t,y=a[2]+(b[2]-a[2])*t/length;
        if(y<.7)continue;
        beam(g,'intermittent ridge lane paint',[u-ux*1.1,y-(b[2]-a[2])*1.1/length+.058,v-uz*1.1],
          [u+ux*1.1,y+(b[2]-a[2])*1.1/length+.058,v+uz*1.1],.091,.018,'yellowPaint');
      }

    }
    // Continuous side shell follows the exact deck profile, leaving the underpass open.
    for(const side of [-1,1]){
      yield;
      const p=[],ix=[],uv=[];
      for(let i=0;i<ridgePath.length-1;i++){
        const a=offset(i,side*6.99,.09),b=offset(i+1,side*6.99,.09),cuts=[0,1];
        for(const x of [367.2,382.8])if(Math.abs(b[0]-a[0])>.0001){const t=(x-a[0])/(b[0]-a[0]);if(t>0&&t<1)cuts.push(t);}
        cuts.sort((a,b)=>a-b);
        for(let j=1;j<cuts.length;j++){
          const at=t=>a.map((x,k)=>x+(b[k]-x)*t),q=at(cuts[j-1]),r=at(cuts[j]),m=at((cuts[j]+cuts[j-1])/2);
          if(underpassAt(m[0],m[2])||ridgeGround(m[0],m[2])>m[1]-.27)continue;
          const n=p.length/3;for(const [u,y,v] of [q,r,[r[0],-.04,r[2]],[q[0],-.04,q[2]]]){const [x,z]=toWorld(u,v);p.push(x,y,z);uv.push((u+v)/4,y/3);}
          ix.push(...(side>0?[n,n+1,n+2,n,n+2,n+3]:[n,n+2,n+1,n,n+3,n+2]));
        }
      }
      const wall=organicMesh('continuous ridge retaining face',p,ix,'stone',g.root);wall.setVerticesData(B.VertexBuffer.UVKind,uv);if(!g.by.has('stone'))g.by.set('stone',[]);g.by.get('stone').push(wall);
    }
    beam(g,'underpass south stone bridge lintel',[366,5.71,309.1],[384,5.71,309.1],.65,.78,'limestone');
    beam(g,'underpass north stone bridge lintel',[366,5.71,294.95],[384,5.71,294.95],.65,.78,'limestone');
    box(g,'recessed bridge soffit',375,5.43,302.1,18, .51,13.7,'stone');
    for(const u of [367,383])for(const v of [295.1,309.15])
      districtBarrier(g,'dressed stone underpass abutment',u,v,1.18,1.25,0,5.5,'stone');
    for(const u of [369.5,379.8]){
      yield;
      box(g,'amber underpass strip lamp',u,5.12,302.0,3.0,.06,.24,'windowWarm');
    }
    for(const [a,b,c,d,h] of ridgeTerraces){
      yield;
      box(g,'Burnside stone terrace foundation',(a+c)/2,h-.22,(b+d)/2,c-a,.22,d-b,'stone');
      box(g,'Burnside terrace cobbles',(a+c)/2,h-.041,(b+d)/2,c-a,.088,d-b,'cobbles');
      for(let u=a+1;u<c;u+=2.9){
        const edge=u-a<3||c-u<3;
        if(edge){
          box(g,'raised terrace planted wall pier',u,h+.36,b+.33,.53,.73,.53,'limestone');
          shrub(g,u,b+.89,.69,h);
        }
      }
    }
    for(const u of [326,359,394,423]){
      yield;
      cylinder(g,'ridge gas lamp column',u,7.65,308.31,.13,2.9,'metal',.08);
      cylinder(g,'ridge gas lamp glass',u,9.2,308.31,.30,.29,'windowWarm',.22);
    }
    sign(g,'BURNSIDE RIDGE',348,8.05,309.46,4.05,.50,'south','#f6deb4','post');
    sign(g,'RIDGE UNDERPASS',375,4.92,309.51,4.65,.37,'south','#ffe3b2');
  }

  const burnsideStairs=[340,414].map(u=>({axis:'v',u,v:309,width:3.1,length:16.9,y:6.315}));
  const stationStair={axis:'u',u:440,v:346.1,width:2.85,length:23,y:8.28};
  const stationDeck={u:402,v:342.62,w:38,d:5.07,y:8.28};
  const quayStation={u:580,v:868,w:37,d:5.12,y:8.28};
  const quayStair={axis:'u',u:617,v:870.5,width:2.8,length:24,y:8.28};
  const civicStairs=[...burnsideStairs,stationStair,quayStair];
  const stationsOnRail=[{name:'Burnside Heights',deck:stationDeck,landing:[424,345.7]},
    {name:'South Quay',deck:quayStation,landing:[602,870.65]}];
  function civicStairAt(u,v,r=0){
    for(const stair of civicStairs){
      const longitudinal=stair.axis==='u'?u-stair.u:v-stair.v;
      const across=stair.axis==='u'?v-stair.v:u-stair.u;
      if(longitudinal>=-r&&longitudinal<=stair.length+r&&Math.abs(across)<=stair.width/2-r)
        return {stair,level:stair.y*Math.max(0,Math.min(1,1-longitudinal/stair.length))};
    }
    return null;
  }
  function onStationDeck(u,v,r=0){
    return stationsOnRail.some(({deck:q})=>u>=q.u+r&&u<=q.u+q.w-r&&v>=q.v+r&&v<=q.v+q.d-r);
  }
  function layCivicStair(g,f){
    const {axis,u,v,length,width,y}=f,steps=Math.ceil(y/.165),stride=length/steps;
    const point=(along,across,h)=>axis==='u'?[u+along,h,v+across]:[u+across,h,v+along];
    for(let i=0;i<steps;i++){
      const top=y*(1-i/steps),[x,,z]=point((i+.5)*stride,0,0);
      box(g,'public stair stone tread',x,top-.112,z,axis==='u'?stride+.018:width,.225,axis==='u'?width:stride+.018,'limestone');
      const [a,,b]=point(i*stride,0,0);
      box(g,'contrasting stair nosing',a,top+.008,b,axis==='u'?.05:width,.024,axis==='u'?width:.05,'zinc');
    }
    for(const side of [-1,1]){
      const across=side*(width/2+.06);
      beam(g,'stone stair structural stringer',point(0,across,y-.30),point(length,across,-.30),.27,.54,'stone');
      beam(g,'public stair handrail',point(0,across,y+.94),point(length,across,.94),.079,.083,'metal');
      for(let d=.35;d<length;d+=2.55){
        const [x,h,z]=point(d,across,y*(1-d/length));
        cylinder(g,'public stair baluster',x,h+.46,z,.075,.95,'metal');
      }
    }
  }
  function* buildBurnsideGardens(g){
    for(const stair of burnsideStairs){
      yield;
      layCivicStair(g,stair);
      const {u}=stair;
      sign(g,'BURNSIDE STEPS',u+2.18,.85,326.4,2.10,.31,'south','#ffdfad','post');
      box(g,'public steps lower flagstone landing',u,.012,327.45,3.8,.045,3.0,'cobbles');
      for(const side of [-1,1]){
        const x=u+side*3.33;
        box(g,'flower garden low stone bed',x,.11,328.3,2.25,.22,3.8,'stone');
        box(g,'planted garden soil inset',x,.229,328.3,2.11,.037,3.62,'loam');
        for(let k=0;k<4;k++)shrub(g,x,327.05+k*.82,.58,.252,k===1);
        bench(g,u+side*5.64,327.70,u,328,.04);
      }
    }
    // Small private gardens and stepped masonry at the back of the existing rowhouses.
    for(const lot of ridgeHouseLots){
      yield;
      const x=lot.u+lot.w*.5,z=lot.v-1.3,y=lot.level;
      if(lot.w<10){
        box(g,'stepped rowhouse back garden bed',x,y+.10,z,lot.w-.7,.20,1.60,'stone');
        for(let i=0;i<5;i++)shrub(g,x-2.8+i*1.4,z,.49,y+.215,i===2);
        continue;
      }
      for(const side of [-1,1]){
        const u=x+side*4.25;
        box(g,'rowhouse rear raised herb bed',u,6.27,276.45,6.2,.14,2.05,'stone');
        box(g,'rowhouse herb bed earth',u,6.36,276.45,6,.055,1.88,'loam');
        for(let i=0;i<4;i++)shrub(g,u-2.15+i*1.45,276.42,.51,6.38,i===2);
      }
      box(g,'rowhouse rear garden path',x,6.225,276.65,1.4,.045,3.03,'cobbles');
    }
  }

  const railLoopControl=[[125,503],[145,397],[200,350],[304,334],[396,339],[500,339],[578,321],[635,341],[680,385],[747,371],[843,390],[840,467],[870,505],[871,597],[870,727],[851,802],[814,844],[701,879],[490,876],[397,878],[244,883],[150,816],[134,728],[132,621]],railLoopCurve=[];
  for(let i=0;i<railLoopControl.length;i++){const a=railLoopControl[(i+railLoopControl.length-1)%railLoopControl.length],b=railLoopControl[i],c=railLoopControl[(i+1)%railLoopControl.length],la=Math.hypot(a[0]-b[0],a[1]-b[1]),lb=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(10,la*.22,lb*.22),p=b.map((x,k)=>x+(a[k]-x)*r/la),q=b.map((x,k)=>x+(c[k]-x)*r/lb);
    for(let k=0;k<=12;k++){const t=k/12;railLoopCurve.push(p.map((x,j)=>(1-t)**2*x+2*t*(1-t)*b[j]+t*t*q[j]));}}
  const railLoopPoints=[];
  for(let i=0;i<railLoopCurve.length;i++){const a=railLoopCurve[i],b=railLoopCurve[(i+1)%railLoopCurve.length],n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/3));for(let j=0;j<n;j++)railLoopPoints.push(a.map((x,k)=>x+(b[k]-x)*j/n));}
  railLoopPoints.push(railLoopPoints[0]);const railLoopDistances=[0];for(let i=1;i<railLoopPoints.length;i++)railLoopDistances.push(railLoopDistances[i-1]+Math.hypot(railLoopPoints[i][0]-railLoopPoints[i-1][0],railLoopPoints[i][1]-railLoopPoints[i-1][1]));
  const railLoopLength=railLoopDistances[railLoopDistances.length-1],railDevelopments=[];
  const burnsideRailStop=railLoopDistances[railLoopPoints.findIndex(([u,v])=>u>435&&u<442&&Math.abs(v-339)<.17)]??0;
  function railPose(distance,lane=1){const d=((distance%railLoopLength)+railLoopLength)%railLoopLength;let lo=0,hi=railLoopDistances.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(railLoopDistances[m]<=d)lo=m;else hi=m;}const a=railLoopPoints[lo],b=railLoopPoints[hi],len=railLoopDistances[hi]-railLoopDistances[lo],t=(d-railLoopDistances[lo])/len,dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;return {u:a[0]+(b[0]-a[0])*t-dz*lane*1.78,v:a[1]+(b[1]-a[1])*t+dx*lane*1.78,y:7.55,yaw:Math.atan2(-dx,dz)};}
  function* buildBurnsideStation(g){
    const q=stationDeck,x=q.u+q.w/2,z=q.v+q.d/2;
    box(g,'Burnside platform riveted steel deck',x,q.y-.25,z,q.w,.5,q.d,'blueSteel');
    box(g,'Burnside platform stone walking surface',x,q.y-.025,z,q.w,.05,q.d,'walk');
    box(g,'platform tactile warning strip',x,q.y+.013,q.v+.31,q.w-.15,.025,.56,'yellowPaint');
    districtBarrier(g,'trackside platform safety railing',x,q.v+.14,q.w,.12,q.y,1.04,'metal');
    districtBarrier(g,'station rear safety railing',x,q.v+q.d-.10,q.w,.13,q.y,1.02,'metal');
    districtBarrier(g,'station west end safety railing',q.u+.08,z,.14,q.d,q.y,1.03,'metal');
    for(const u of [407,418,429,436]){
      yield;
      const rear=q.v+q.d-.42;
      districtBarrier(g,'riveted station canopy column',u,rear,.20,.21,q.y,3.05,'oxidized');
      beam(g,'station canopy diagonal brace',[u,q.y+1.7,rear],[u,q.y+2.9,rear-1.22],.12,.12,'oxidized');
      box(g,'station warm platform light',u,q.y+2.87,rear-1.5,2.6,.066,.12,'windowWarm');
      bench(g,u,rear-.55,u,rear-2,q.y);
    }
    box(g,'folded zinc station canopy',x,q.y+3.03,z+.28,q.w-3,.29,q.d-1.45,'zinc');
    box(g,'canopy painted outer fascia',x,q.y+3.05,q.v+.97,q.w-2.8,.52,.16,'oxidized');
    sign(g,'BURNSIDE HEIGHTS · EASTBOUND',421,q.y+3.08,q.v+.87,11.4,.50,'north','#ffe2b2');
    sign(g,'BURNSIDE HEIGHTS',421,q.y+1.83,q.v+q.d-.25,7.5,.47,'north','#ffe2b2');
    layCivicStair(g,stationStair);
    sign(g,'BURNSIDE STATION',461,2,348.0,4.7,.56,'south','#ffe2b2','post');
  }
  const railCars=[],railRoofs=[];
  function createBurnsideTrain(){
    for(let i=0;i<3;i++){
      const g=group('Burnside local train car '+(i+1));
      const u=-86,v=657.4;
      box(g,'subway undercarriage',u,.40,v,2.83,.64,10.55,'metal');
      for(const dz of [-3.7,3.7])box(g,'steel wheel truck',u,.19,v+dz,2.37,.36,1.11,'dark');
      box(g,'subway wood floor',u,.67,v,2.82,.15,11.53,'timber');
      railRoofs.push(box(g,'subway silver roof with passenger cutaway',u,3.19,v,2.86,.35,10.88,'zinc',false));
      for(const side of [-1,1]){
        box(g,'subway painted waist panels',u+side*1.40,1.19,v,.13,.94,10.82,'oxidized');
        box(g,'subway cream belt stripe',u+side*1.48,1.59,v,.046,.17,10.73,'cream');
        box(g,'subway painted letterboard',u+side*1.40,2.93,v,.13,.28,10.82,'oxidized');
        box(g,'continuous subway passenger glazing',u+side*1.40,2.24,v,.047,1.12,10.67,'conservatoryGlass');
        for(const dz of [-5.37,-3.58,-2.14,-.91,.91,2.14,3.58,5.37])
          box(g,'subway window mullion',u+side*1.41,2.24,v+dz,.13,1.29,.20,'oxidized');
        for(const dz of [-3.1,3.1]){
          box(g,'subway upholstered bench cushion',u+side*1.08,1.10,v+dz,.54,.19,3.40,'estateDark');
          box(g,'subway upholstered bench back',u+side*1.31,1.43,v+dz,.15,.68,3.40,'estateDark');
        }
        box(g,'warm interior lighting strip',u+side*.97,2.94,v,.11,.05,10.1,'windowWarm');
      }
      if(i===0||i===2)box(g,'subway end windscreen',u,2.25,v+(i===0?5.35:-5.35),2.76,1.30,.14,'conservatoryGlass');
      if(i===0)for(const side of [-1,1])box(g,'leading train headlight',u+side*.85,1.11,v+5.45,.26,.26,.07,'windowWarm');
      if(i===2)for(const side of [-1,1])box(g,'trailing red marker',u+side*.84,1.35,v-5.45,.20,.21,.07,'red');
      finish(g);g.root.setEnabled(false);railCars.push(g.root);
    }
  }
  const quayRailStop=railLoopDistances[railLoopPoints.findIndex(([u,v])=>u>580&&u<587&&v>875&&v<880)]??railLoopLength*.55;
  const firstLeg=quayRailStop-burnsideRailStop,railDwell=13;
  const legTime=length=>length/19+3;
  let trainDistance=burnsideRailStop,stoppedTrain=0,boardingTransit=null,railClock=0,trainRequested=-1;
  function animateBurnsideTrain(u,v,t){
    const first=legTime(firstLeg),second=legTime(railLoopLength-firstLeg);
    const phase=t%(2*railDwell+first+second);
    const after=phase>=railDwell+first;
    const start=after?quayRailStop:burnsideRailStop;
    const age=phase-(after?railDwell+first:0);
    const travel=after?second:first,length=after?railLoopLength-firstLeg:firstLeg;
    stoppedTrain=age<railDwell?(after?1:0):-1;
    if(stoppedTrain===trainRequested)trainRequested=-1;
    const d=Math.max(0,age-railDwell),rest=travel-d;
    trainDistance=start+(d<3?19*d*d/6:rest<3?length-19*rest*rest/6:19*(d-1.5));
    for(let i=0;i<railCars.length;i++){
      const car=railCars[i],q=railPose(trainDistance-i*11.55,1),[x,z]=toWorld(q.u,q.v);
      const show=boardingTransit?.kind==='train'||Math.hypot(u-q.u,v-q.v)<255;
      if(car.isEnabled(false)!==show)car.setEnabled(show);
      railRoofs[i].setEnabled(boardingTransit?.kind!=='train');
      if(show){car.position.set(x,q.y,z);car.rotation.y=q.yaw;}
    }
  }
  function ridePosition(dt=0,input=0,steering=0){
    if(!boardingTransit)return null;
    if(boardingTransit.kind==='bumper'){
      bumperYaw+=dt*steering*2.8;
      bumperX=ecl(bumperX+Math.sin(bumperYaw)*input*dt*6.4,552,578);
      bumperZ=ecl(bumperZ-Math.cos(bumperYaw)*input*dt*6.4,972,996);
      return [...toWorld(bumperX,bumperZ),.97];
    }
    if(boardingTransit.kind==='train'){
      boardingTransit.offset=ecl(boardingTransit.offset+dt*input*3.2,2.2,26.2);
      const q=railPose(trainDistance-boardingTransit.offset,1),[x,z]=toWorld(q.u,q.v);
      return [x,z,8.28];
    }
    const a=wheelAngle+boardingTransit.slot*Math.PI/6;
    const [x,z]=toWorld(quayWheel.u+quayWheel.radius*Math.cos(a),quayWheel.v);
    return [x,z,quayWheel.height+quayWheel.radius*Math.sin(a)-.62];
  }
  function transitAction(){
    if(boardingTransit.kind==='bumper')return {title:'Exit bumper car · '+bumperHits+' bumps',run(){
      boardingTransit=null;
      return {position:[...toWorld(565,968.8),.10],message:'Laughing Pier · '+bumperHits+' bump'+(bumperHits===1?'':'s')};
    }};
    if(boardingTransit.kind==='wheel'){
      if(!boardingTransit.docked)return null;
      return {title:'Step off the wheel',run(){
        boardingTransit=null;
        return {position:[...toWorld(quayWheel.u,quayWheel.bay),.10],message:'Laughing Pier'};
      }};
    }
    if(stoppedTrain<0)return null;
    const stop=stationsOnRail[stoppedTrain];
    return {title:'Get off at '+stop.name,run(){
      boardingTransit=null;
      return {position:[...toWorld(...stop.landing),8.28],message:stop.name+' Station'};
    }};
  }
  function* buildQuayStation(g){
    const q=quayStation,x=q.u+q.w/2,z=q.v+q.d/2;
    box(g,'South Quay platform deck',x,q.y-.16,z,q.w,.32,q.d,'stone');
    box(g,'South Quay canopy',x,11.34,z,q.w-3,.22,3.38,'oxidized');
    box(g,'South Quay tactile stripe',x,8.293,q.v+q.d-.34,q.w,.023,.36,'yellowPaint');
    for(const u of [583,592,603,614]){
      yield;
      districtBarrier(g,'South Quay canopy pier',u,q.v+.45,.22,.22,8.28,3.05,'metal');
      box(g,'South Quay platform lantern',u,11.13,z,2,.05,.13,'windowWarm');
      beam(g,'South Quay deck brace',[u,6.91,875.9],[u,8.0,869.3],.24,.29,'blueSteel');
    }
    for(const v of [q.v+.11,q.v+q.d-.1])districtBarrier(g,'South Quay safety rail',x,v,q.w,.13,q.y,1.05,'oxidized');
    districtBarrier(g,'South Quay platform end rail',580.1,z,.14,q.d,q.y,1.0,'oxidized');
    layCivicStair(g,quayStair);
    sign(g,'SOUTH QUAY · LAUGHING PIER',597,10.65,873.02,11.7,.48,'south','#fff0bc');
  }

  function* buildRailRibbon(g,path,prev=null,next=null){
    const count=path.length,frame=i=>{const a=i===0?(prev||path[0]):path[i-1],b=i===count-1?(next||path[i]):path[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return {p:path[i],dx:dx/l,dz:dz/l};};
    function profile(name,off,y,w,h,key){const p=[],ix=[],uv=[];for(let i=0;i<count;i++){const {p:a,dx,dz}=frame(i);for(const [o,dy] of [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]){const [x,z]=toWorld(a[0]-dz*(off+o),a[1]+dx*(off+o));p.push(x,y+dy,z);uv.push(i*.35,dy+.5);}}
      for(let i=0;i<count-1;i++)for(let j=0;j<4;j++){const a=i*4+j,b=i*4+(j+1)%4;ix.push(a,b,a+4,b,b+4,a+4);}const m=organicMesh(name,p,ix,key,g.root);m.setVerticesData(B.VertexBuffer.UVKind,uv);if(!g.by.has(key))g.by.set(key,[]);g.by.get(key).push(m);}
    for(const side of [-1,1]){profile('continuous elevated plate girder',side*3.12,6.87,.31,.86,'blueSteel');for(const rail of [-1,1])profile('curved continuous steel running rail',side*1.78+rail*.75,7.49,.115,.12,'tin');}
    let distance=0,tieAt=1,supportAt=8,braceAt=2;
    for(let i=1;i<count;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.001)continue;const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,at=(d,o=0)=>[a[0]+dx*(d-distance)-dz*o,a[1]+dz*(d-distance)+dx*o];
      while(tieAt<distance+len){const [u,v]=at(tieAt);const m=box(g,'rail timber sleeper',u,7.33,v,.29,.17,6.5,'timber');m.rotation.y=Math.atan2(dz,dx);tieAt+=3.1;}
      while(braceAt<distance+len){for(const side of [-1,1]){const [u,v]=at(braceAt,side*3.19),[x,z]=at(Math.min(distance+len,braceAt+2.6),side*3.19);if(Math.hypot(x-u,z-v)>.3)beam(g,'elevated steel lattice brace',[u,6.58,v],[x,7.25,z],.093,.13,'oxidized');}braceAt+=5.8;}
      while(supportAt<distance+len){const [u,v]=at(supportAt),blocked=buildings.some(b=>overlap(b,{u:u-.85,v:v-.85,w:1.7,d:1.7},.5))||parkContains(u,v)||ridgeStreetMerge(u,v)||civicStairAt(u,v)||ridgeAt(u,v)?.dist<ridgeWalkHalf+1||approaches.some(p=>Math.hypot(u-p.center[0],v-p.center[1])<9)||parked.some(p=>overlap(parkingBounds(p),{u:u-.8,v:v-.8,w:1.6,d:1.6},.3));
        if(!blocked&&land(u,v,1.2)){districtBarrier(g,'elevated steel support column',u,v,1.05,1.05,0,6.29,'blueSteel');box(g,'granite rail footing',u,.24,v,1.45,.48,1.45,'stone');const m=box(g,'transverse rail crosshead',u,6.4,v,.54,.69,6.62,'blueSteel');m.rotation.y=Math.atan2(dz,dx);for(const side of [-1,1])beam(g,'rail steel knee brace',[u-dz*side*.37,5.37,v+dx*side*.37],[u-dz*side*2.97,6.66,v+dx*side*2.97],.22,.24,'oxidized');}supportAt+=18;}
      distance+=len;
    }
  }
  function buildOuterRail(){
    const chunk=100;
    for(let i=0;i<railLoopPoints.length-1;i+=chunk){
      const end=Math.min(railLoopPoints.length-1,i+chunk),path=railLoopPoints.slice(i,end+1),mid=path[Math.floor(path.length/2)];
      const before=railLoopPoints[i===0?railLoopPoints.length-2:i-1],after=railLoopPoints[end===railLoopPoints.length-1?1:end+1];
      railDevelopments.push({name:'Gotham elevated perimeter rail section '+i,build:g=>buildRailRibbon(g,path,before,after),g:null,u:mid[0],v:mid[1],range:390});
    }
  }
  function* buildCentralPlaza(g){
    const [u,v]=[754.1,460];
    box(g,'Gotham Central inlaid civic plaza',u,.035,v,12.05,.073,30,'parkBrick');
    box(g,'central station transverse taxi apron',u,.072,v,12.1,.025,7.45,'cobbles');
    for(const z of [450.5,469.5]){
      yield;
      planter(g,755.2,z,true,1.14);
      bench(g,753.0,z,752,460,.08);
      lamp(g,758.1,z);
    }
    sign(g,'GOTHAM CENTRAL',756,3.04,473.62,5.6,.57,'south','#f4deb7','post');
  }

  function dockHull(g,u,v){
    const sections=[[0,.09],[2,2.35],[6,3.30],[19,3.05],[25,1.05],[26,.07]];
    const p=[],ix=[];
    for(const [t,w] of sections)for(const [s,height] of [[-1,.82],[-.75,-1.10],[.75,-1.1],[1,.82]]){
      const [x,z]=toWorld(u+s*w,v+t);
      p.push(x,height,z);
    }
    for(let i=1;i<sections.length;i++)for(let j=0;j<4;j++){
      const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=a+4,d=b+4;
      ix.push(a,c,b,b,c,d);
    }
    ix.push(0,1,2,0,2,3,20,22,21,20,23,22);
    const hull=organicMesh('Shaped workboat hull in service basin',p,ix,'dockHull',g.root);
    hull.isPickable=false;
    box(g,'dry dock workboat wheelhouse',u,2.16,v+14,4.48,2.49,6.42,'cream');
    box(g,'wheelhouse overhang',u,3.45,v+14,4.98,.22,6.76,'zinc');
    for(let k=-1;k<=1;k++)box(g,'wheelhouse front glazing',u+k*1.27,2.55,v+10.77,1.08,.85,.060,'paneOffice');
    for(const side of [-1,1]){
      box(g,'wheelhouse side glazing',u+side*2.26,2.54,v+14,.055,.88,4.14,'paneDark');
      for(const offset of [7,17,21])cylinder(g,'boat guardrail stanchion',u+side*2.70,1.28,v+offset,.07,1,'silver');
      beam(g,'boat guardrail top', [u+side*2.63,1.76,v+6.7],[u+side*2.58,1.76,v+21.3],.061,.06,'silver');
    }
    cylinder(g,'orange workboat exhaust stack',u,3.87,v+17.2,.72,1.49,'terracotta',.61);
    cylinder(g,'wheelhouse radio mast',u,4.77,v+13.1,.12,2.50,'metal',.062);
  }
  function buildFishMarket(g){
    const v=873,u=880;
    box(g,'east quay market brick pavers',u,.094,v,30,.048,5.2,'cobbles');
    for(const [i,name] of ['FRESH CATCH','EAST QUAY OYSTERS','HARBOR FISH CO.'].entries()){
      const x=871+i*8.9;
      districtBarrier(g,'fishmonger tiled display counter',x,v,4.4,.95,.12,.97,'cream');
      box(g,'stainless chilled display lip',x,1.15,v,4.52,.15,1.04,'silver');
      for(const side of [-1,1]){
        districtBarrier(g,'fish stall narrow iron canopy post',x+side*2.45,v+1.10,.14,.15,.10,2.9,'metal');
        box(g,'stacked fish crate',x+side*1.85,.47,v+1.18,.68,.68,.57,'timber');
      }
      box(g,'pitched canvas market shade',x,2.76,v+.38,5.16,.12,2.65,i%2?'terracotta':'oxidized').rotation.x=.17;
      sign(g,name,x,2.84,v-1.00,4.45,.38,'north','#fff1c8');
      for(let j=0;j<6;j++){
        const dx=x-1.74+j*.68;
        box(g,'sloped crushed ice display tray',dx,1.237,v,.56,.06,.73,'ivory');
        const fish=add(g,B.MeshBuilder.CreateSphere('fresh fish displayed on ice',{diameter:1,segments:7},scene),dx,1.30,v,j%2?'silver':'blueSteel');
        fish.scaling.set(.18,.083,.51);
        fish.rotation.y=.2*(j%3-1);
      }
      box(g,'warm market counter task light',x,2.55,v+.12,2.6,.046,.10,'windowWarm');
    }
    sign(g,'EAST QUAY FISH MARKET',881,3.45,872.0,8.2,.55,'north','#ffe2b2');
    for(const [x,z] of [[876,867],[886,867],[897,867]]){
      box(g,'stacked freight container upper shell',x,4.0,z,6.14,2.59,2.43,x===886?'oxidized':'blueSteel');
      for(let j=-6;j<=6;j++)box(g,'upper freight container pressing',x+j*.42,4.0,z+1.23,.081,2.42,.052,'tin');
      for(const side of [-1,1]){
        box(g,'freight container painted identification panel',x+side*1.85,4.18,z+1.278,.85,.28,.025,'cream');
        box(g,'loading pad yellow corner marker',x+side*3.4,.113,z+2.5,.44,.018,1.43,'yellowPaint');
      }
    }
    sign(g,'FREIGHT · LOADING ONLY',886,5.39,868.26,7.4,.48,'south','#ffe3b7');
  }
  function* buildPort(g){
    for(const [index,dock] of harborDecks.entries()){
      yield;
      const {u,v,w,d}=dock,x=u+w/2,z=v+d/2;
      box(g,'Gotham Port load-bearing concrete quay',x,-.24,z,w,.65,d,'concrete');
      box(g,'quay edge safety paint',x,.095,v+.18,w-.19,.023,.15,'yellowPaint');
      box(g,'quay edge dressed coping',x,.081,v+d-.13,w,.14,.29,'stone');
      for(let i=1;i<w-1;i+=6.8)for(const side of [1,d-1]){
        box(g,'marine pile support',u+i,-1.45,v+side,.65,2.81,.68,'blueSteel');
        box(g,'quay rubber fender',u+i,-.62,v+(side===1?.05:d-.05),.59,.91,.41,'rubber');
      }
      if(dock.drive)for(let i=5;i<w-4;i+=7.2)
        box(g,'pier center loading guide',u+i,.102,z,2.65,.018,.081,'yellowPaint');
      for(let i=3;i<w-2;i+=8){
        cylinder(g,'cast marine mooring bollard',u+i,.32,v+d-.64,.36,.51,'metal',.29);
        box(g,'painted dock safety cap',u+i,.58,v+d-.64,.45,.072,.39,'yellowPaint');
      }
      if(index===0||index===4){
        for(const side of [-1,1]){
          const edge=z+side*(d/2-.19);
          beam(g,'ferry walk iron safety railing',[u+.1,1.18,edge],[u+w-.1,1.18,edge],.088,.085,'oxidized');
          for(let i=1;i<w;i+=2.2)cylinder(g,'ferry pier vertical rail',u+i,.642,edge,.074,1.07,'metal');
        }
      }
    }
    materials.dockHull??=new B.StandardMaterial('Red oxide workboat hull',scene);
    materials.dockHull.diffuseColor=B.Color3.FromHexString('#773e37');
    materials.dockHull.specularColor.set(.18,.16,.15);
    materials.dockHull.backFaceCulling=false;
    dockHull(g,888,834);

    // Dry dock crane leaves the traffic aisle and ship berth unobstructed.
    for(const u of [879.5,902.0]){
      yield;
      districtBarrier(g,'steel cargo gantry leg',u,820.3,.92,1.11,.10,12.2,'oxidized');
      box(g,'gantry foundation',u,.32,820.3,1.58,.43,1.69,'stone');
      beam(g,'gantry diagonal stabilizer',[u,5.1,820.3],[u+(u<891?4.2:-4.2),11.9,820.3],.39,.41,'oxidized');
      for(const v of [818.9,821.7])box(g,'gantry wide foot',u,.30,v,1.31,.43,1.31,'metal');
    }
    box(g,'dockside crane upper gantry truss',891,12.4,820.3,27,1.35,1.80,'oxidized');
    for(let k=0;k<12;k++){
      yield;
      const x=879+k*2;
      for(const v of [819.31,821.29])
        beam(g,'riveted gantry truss lattice',[x,11.83+(k%2)*1.16,v],[x+2,12.99-(k%2)*1.16,v],.095,.145,'brass');
    }
    for(const x of [890.1,891.9])beam(g,'harbor crane access rail',[x,13.0,822],[x,13.0,852],.09,.09,'yellowPaint');
    box(g,'over-basin workboat hoist boom',891,12.36,836.2,1.25,.70,35,'oxidized');
    beam(g,'hoist boom tension stay',[891,14.8,820.2],[891,12.32,851.2],.13,.13,'metal');
    beam(g,'workboat hoist cable',[891,12.1,846.1],[891,6.1,846.1],.054,.059,'metal');
    box(g,'workboat hoist hook block',891,6.08,846.1,.65,.54,.36,'yellowPaint');

    buildFishMarket(g);
    dockHull(g,933,782);
    sign(g,'GOTHAM HARBOR FERRY',932,3.23,800,4.75,.37,'south','#ffe4b5');
    beam(g,'hinged passenger gangway',[924.85,.04,792],[931.2,.74,792],1.82,.14,'zinc');
    box(g,'ferry open passenger boarding deck',932.8,.75,790.82,5.15,.125,4.20,'timber');
    for(const z of [788.82,792.85]){
      yield;
      beam(g,'ferry boarding safety guard',[930.28,1.69,z],[935.33,1.69,z],.078,.081,'metal');
      for(const x of [930.33,932.2,935.27])cylinder(g,'ferry rail stanchion',x,1.22,z,.081,.91,'metal');
    }
    for(const side of [-1,1])beam(g,'gangway rail',[925,.95,792+side*.85],[930,1.62,792+side*.85],.07,.08,'oxidized');

    const terminalU=898,terminalV=791;
    for(const off of [-4.15,4.15]){
      yield;
      districtBarrier(g,'ferry shelter cast iron end pillar',terminalU+off,terminalV,.23,.27,.10,3.8,'oxidized');
      box(g,'ferry terminal wind screen',terminalU+off,1.82,terminalV+1.6,.082,2.43,2.61,'conservatoryGlass');
    }
    box(g,'ferry terminal standing seam canopy',terminalU,4.01,terminalV,9.75,.26,6.7,'oxidized');
    box(g,'ferry terminal ticket window backing',terminalU,1.45,terminalV-2.33,6.50,2.77,.28,'brick');
    box(g,'ferry ticket illuminated glazing',terminalU,1.85,terminalV-2.15,4.32,1.02,.07,'paneShop');
    box(g,'ferry ticket granite ledge',terminalU,1.24,terminalV-1.99,4.62,.12,.48,'stone');
    for(const k of [-1,1])bench(g,terminalU+k*2.45,terminalV+1.37,terminalU+k*2.45,terminalV,.10);
    sign(g,'GOTHAM FERRY · EAST QUAY',terminalU,4.36,terminalV+3.30,7.31,.59,'south','#d3e9df');
    sign(g,'PORT OF GOTHAM',883,3.20,816.93,5.72,.61,'north','#e7dec4','post');
    for(const [u,v] of [[876,867],[886,867],[897,867]]){
      yield;
      districtBarrier(g,'port freight steel container',u,v,6.14,2.43,.10,2.59,u===886?'terracotta':'blueSteel');
      for(let j=-6;j<=6;j++)box(g,'corrugated cargo container rib',u+j*.42,1.40,v+1.23,.081,2.42,.052,'tin');
    }
  }

  const cutThroughs=[
    {name:'Kane Passage',a:[324,685],b:[388,685],w:3.25,walk:true},
    {name:'Wayne Service Lane',a:[529,537],b:[605,537],w:6.2,walk:false},
    {name:'Foundry Service Cut',a:[681,754],b:[681,813],w:6.1,walk:false}
  ];
  function* buildCutThroughs(g){
    for(const {name,a,b,w,walk} of cutThroughs){
      yield;
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
      const side=(t,k)=>[a[0]+dx*t-dz*k,a[1]+dz*t+dx*k];
      const [u,v]=side(length/2,0);
      box(g,'continuous '+name+' paving',u,.019,v,dx?length:w,.041,dx?w:length,walk?'cobbles':'grit');
      for(const s of [-1,1]){
        const p=side(2,s*(w/2-.09)),q=side(length-2,s*(w/2-.09));
        beam(g,'cut-through beveled curb',[p[0],.078,p[1]],[q[0],.078,q[1]],.17,.154,'stone');
      }
      for(let t=8;t<length-5;t+=16){
        const [x,z]=side(t,w/2+.52);
        if(buildings.some(l=>overlap(l,{u:x-.85,v:z-.85,w:1.7,d:1.7},.2)))continue;
        box(g,'alley brick loading wall',x,1.15,z,dx?3.8:.43,2.3,dx?.43:3.8,'brickRed');
        box(g,'alley rolling service shutter',x+dz*.27,1.09,z-dx*.27,dx?2.6:.089,2.06,dx?.089:2.6,'metal');
        box(g,'alley loading door hood',x+dz*.32,2.20,z-dx*.32,dx?3.0:.34,.16,dx?.34:3.0,'limestone');
        box(g,'alley lamp cage',x+dz*.37,2.41,z-dx*.37,.21,.31,.21,'windowWarm');
      }
      const [x,z]=side(3,-w/2-.67);
      sign(g,name.toUpperCase(),x,2.55,z,Math.min(3.70,w+.17),.38,dx?'west':'north','#d9c9a5','post');
      if(walk){
        for(const offset of [-.90,0,.90]){
          const [x,z]=side(3,offset);
          districtBarrier(g,'Kane Passage stone pedestrian bollard',x,z,.22,.22,.029,.85,'stone');
        }
      }
    }
  }
  const attractionControls=[];
  const pierPower=[false,false,false],pierTargets=[false,false,false];
  const pierLamps=[],bumperCars=[],wheelCabins=[];
  const wheelChase=[];
  let wheelAngle=-Math.PI/2,wheelRotor,prizeDoor,prizeClaimed=false,waterLift,waterRaised=false;
  let bumperX=563,bumperZ=986,bumperYaw=0,bumperHits=0,bumperContact=0;
  const signalDials=[0,0,0];
  let signalScreen,signalHatch;
  const pierReady=()=>pierPower.every(Boolean);

  function attractionControl(u,v,title,run,r=2.25,y=0){
    attractionControls.push({u,v,title,run,r,y});
  }
  function attractionAction(u,v,y){
    const actions=attractionControls.filter(a=>Math.abs(y-a.y)<1.6&&Math.hypot(u-a.u,v-a.v)<a.r);
    actions.sort((a,b)=>Math.hypot(a.u-u,a.v-v)-Math.hypot(b.u-u,b.v-v));
    for(const a of actions){
      const title=typeof a.title==='function'?a.title():a.title;
      if(title)return {title,run:()=>{const result=a.run();return typeof result==='string'?{message:result}:result;}};
    }
    return null;
  }
  function paintPanel(name,w,h,draw){
    const tex=new B.DynamicTexture(name,{width:w,height:h},scene,true);
    const mat=new B.StandardMaterial(name,scene);
    tex.uScale=-1;tex.vScale=-1;tex.uOffset=1;tex.vOffset=1;
    mat.diffuseTexture=tex;mat.emissiveTexture=tex;mat.emissiveColor.set(.53,.47,.41);
    mat.specularColor.set(0,0,0);
    const ctx=tex.getContext();
    const paint=()=>{draw(ctx,w,h);tex.update();};
    paint();
    return {mat,paint};
  }
  function signalDrawing(c,w,h){
    c.fillStyle='#211e28';c.fillRect(0,0,w,h);
    const light=c.createRadialGradient(w*.5,h*.49,h*.12,w*.5,h*.49,h*.53);
    light.addColorStop(0,'#fff1c3');light.addColorStop(.68,'#e5bd6f');light.addColorStop(1,'#211e28');
    c.fillStyle=light;c.fillRect(0,0,w,h);
    const correct=signalDials[0]===1&&signalDials[1]===2&&signalDials[2]===1;
    c.fillStyle='#252331';
    for(let i=0;i<3;i++){
      c.save();
      c.translate(w*(i===0?.45:i===1?.5:.55),h*.48);
      c.rotate((signalDials[i]-[1,2,1][i])*.62);
      const wing=[[-100,10],[-67,-29],[-31,-16],[-10,-2],[0,40],[-42,21],[-65,27],[-81,20]];
      const body=[[-30,-4],[-21,-26],[-12,-13],[11,-13],[21,-26],[29,-4],[22,25],[0,44],[-22,25]];
      c.beginPath();(i===1?body:wing).forEach(([x,y],j)=>{
        const a=i===2?-x:x;
        if(j)c.lineTo(a,y);else c.moveTo(a,y);
      });c.closePath();c.fill();c.restore();
    }
    c.fillStyle='#23212c';c.fillRect(0,h-48,w,48);
    c.fillStyle=correct?'#bbf0c5':'#ffdf9a';c.font='bold 20px sans-serif';c.textAlign='center';
    c.fillText(correct?'SIGNAL ALIGNED · LOCKER OPEN':'MATCH THE WINGS AND EARS',w/2,h-17);
  }
  let signalProjector;
  const signalDeck=.76;
  function* buildSignalYard(g){
    box(g,'granite signal roof platform',663,.33,917,39,.86,23,'cobbles');
    for(let i=0;i<5;i++){
      yield;
      const y=(i+1)*signalDeck/5;
      box(g,'broad granite signal arrival step',663,y/2,901.3+i*1.05,11.2,y,1.05,'limestone');
      box(g,'signal stair nosing',663,y+.01,900.8+i*1.05,11.1,.028,.09,'brass');
    }
    for(const x of [644.2,681.8]){
      yield;
      districtBarrier(g,'deep masonry signal roof parapet',x,917,.7,22.6,signalDeck,.89,'brownstone');
      box(g,'signal parapet dressed coping',x,1.69,917,.91,.18,22.65,'limestone');
    }
    for(const x of [651.8,674.2]){
      yield;
      districtBarrier(g,'split entry parapet',x,906,.01+11.1,.63,signalDeck,.92,'brownstone');
      box(g,'split entry parapet coping',x,1.76,906,11.26,.19,.79,'limestone');
    }
    sign(g,'GOTHAM SIGNAL YARD',663,2.32,905.49,8.1,.49,'north','#ffe2a0','post');
    const screen=paintPanel('Bat-Signal brass diagnostic dial',512,256,signalDrawing);
    screen.mat.diffuseTexture.uScale=screen.mat.diffuseTexture.vScale=1;
    screen.mat.diffuseTexture.uOffset=screen.mat.diffuseTexture.vOffset=0;
    signalScreen=screen;
    box(g,'aged diagnostic pedestal',663,1.19,915.09,2.26,.86,.69,'oxidized');
    box(g,'framed diagnostic instrument housing',663,1.69,915.06,2.43,.64,.34,'brass').rotation.x=.14;
    const gauge=box(g,'illuminated wing and ears diagnostic dial',663,1.70,914.865,2.25,.51,.026,'metal',false);
    gauge.rotation.x=.14;gauge.material=screen.mat;
    for(const x of [651,675])bench(g,x,925.4,663,923,.76);
    for(const x of [647.7,678.3]){
      yield;
      for(const z of [913,921.9]){
        box(g,'reclaimed granite planter',x,.92,z,2.4,.32,4.7,'shale');
        for(let i=0;i<4;i++)glasshouseFern(g,x+.26*Math.sin(i*2.399),1.09,z+(i-1.5)*.98,.80,i+7);
      }
    }
    for(const [a,b] of [[644,652],[654,672],[674,682]]){
      yield;
      districtBarrier(g,'weathered rooftop parapet overlooking the harbor',(a+b)/2,928.05,b-a,.49,signalDeck,.72,'brownstone');
      box(g,'worn rooftop parapet cap',(a+b)/2,1.51,928.05,b-a,.17,.61,'limestone');
    }
    for(const x of [651.4,674.6]){
      yield;
      beam(g,'slender parapet opening rail',[x-.62,1.55,928.05],[x+.62,1.55,928.05],.077,.089,'oxidized');
      beam(g,'slender parapet opening rail',[x-.62,1.18,928.05],[x+.62,1.18,928.05],.077,.089,'oxidized');
    }
    latheProp(g,'cast signal rotating pedestal',663,signalDeck,911,[[.93,0],[.93,.13],[.72,.18],[.48,.42],[.48,1.23],[.80,1.47],[.85,1.56]],'oxidized');
    signalProjector=group('Moving Bat-Signal drum',g.root);
    const [sx,sz]=toWorld(663,911);
    for(const [key,profile] of [
      ['metal',[[.83,0],[1.00,.16],[1.14,.58],[1.18,1.42],[1.22,1.51],[1.23,1.80],[1.14,1.92],[1.02,1.83]]],
      ['brass',[[1.15,.57],[1.21,.64],[1.21,.76],[1.16,.82]]],
      ['windowWarm',[[0,1.81],[.86,1.81],[1.02,1.78]]]
    ]){
      const m=latheProp(signalProjector,'turned searchlight body, bezel and recessed lens',-86,0,657.4,profile,key);
      m.rotation.x=Math.PI/2;m.position.z=-1.1;
    }
    for(let i=0;i<12;i++){
      yield;
      const a=i*Math.PI/6;
      const x=-86+1.12*Math.cos(a),y=1.12*Math.sin(a);
      lightBulb(signalProjector,'searchlight bezel bolt',x,y,658.17,.16,'metal');
      beam(signalProjector,'cast drum cooling fin',[x,y,656.40],[x,y,657.01],.12,.13,'blueSteel');
    }
    for(const signX of [-1,1]){
      yield;
      beam(g,'heavy searchlight yoke',[663+signX*.58,2.02,911],[663+signX*1.38,3.14,911],.25,.26,'blueSteel');
      const m=cylinder(g,'searchlight trunnion',663+signX*1.34,3.28,911,.52,.32,'brass');
      m.rotation.z=Math.PI/2;
    }
    finish(signalProjector);
    signalProjector.root.position.set(sx,3.28,sz);
    signalProjector.root.rotation.set(-.39,-.28,0);
    const rayMat=new B.StandardMaterial('Harbor mist projection cone',scene);
    rayMat.emissiveColor.set(.65,.55,.36);rayMat.alpha=.076;rayMat.disableDepthWrite=true;rayMat.backFaceCulling=false;
    const vertices=[0,0,.75],faces=[];
    for(let i=0;i<32;i++){
      yield;
      const a=i*Math.PI/16;
      vertices.push(13.5*Math.cos(a),13.5*Math.sin(a),78);
      faces.push(0,i+1,(i+1)%32+1);
    }
    const ray=organicMesh('Skylight reaching out over South Quay',vertices,faces,'metal',signalProjector.root);
    ray.material=rayMat;ray.setEnabled(false);
    const projected=paintPanel('Bat outline on an artificial cloud veil',256,256,(c,w,h)=>{
      c.clearRect(0,0,w,h);
      const light=c.createRadialGradient(128,128,29,128,128,124);
      light.addColorStop(0,'rgba(250,230,174,.79)');light.addColorStop(.65,'rgba(238,223,165,.59)');light.addColorStop(1,'rgba(223,229,213,0)');
      c.fillStyle=light;c.fillRect(0,0,w,h);
      c.beginPath();
      const outline=[[2,104],[45,69],[73,84],[96,103],[109,105],[111,85],[122,97],[134,97],[145,85],[147,105],[160,103],[182,84],[211,69],[254,104],[215,118],[208,135],[180,129],[163,159],[140,148],[128,176],[116,148],[93,159],[76,129],[48,135],[41,118]];
      outline.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
      c.closePath();c.globalCompositeOperation='destination-out';c.fill();c.globalCompositeOperation='source-over';
    });
    projected.mat.diffuseTexture.hasAlpha=true;projected.mat.useAlphaFromDiffuseTexture=true;projected.mat.backFaceCulling=false;
    projected.mat.disableDepthWrite=true;projected.mat.emissiveColor.set(.72,.69,.54);
    const cloud=B.MeshBuilder.CreatePlane('Translucent illuminated bat on the cloud layer',{size:31},scene);
    cloud.parent=signalProjector.root;cloud.position.z=77.99;cloud.material=projected.mat;cloud.isPickable=false;
    cloud.setEnabled(false);
    for(const [i,label] of ['Left wing','Bat ears','Right wing'].entries()){
      yield;
      const x=657+i*6;
      latheProp(g,'bronze lever pedestal',x,signalDeck,914,[[.4,0],[.38,.12],[.20,.20],[.20,.88],[.39,.93]],'oxidized');
      box(g,'brass three-position lever',x,signalDeck+1.06,914,.39,.25,.23,'brass');
      sign(g,label.toUpperCase(),x,signalDeck+1.45,913.60,2.60,.31,'north','#ffe2a0');
      attractionControl(x,914,'Turn '+label.toLowerCase(),()=>{
        signalDials[i]=(signalDials[i]+1)%3;signalScreen.paint();
        const solved=signalDials[0]===1&&signalDials[1]===2&&signalDials[2]===1;
        signalHatch.rotation.y=solved?.96:0;ray.setEnabled(solved);cloud.setEnabled(solved);
        return solved?'Bat-Signal aligned. The evidence locker is open.':label+' · position '+(signalDials[i]+1);
      },2.25,signalDeck);
    }
    districtBarrier(g,'brick maintenance booth back wall',677.3,905.9,6.6,.36,signalDeck,3.1,'brownstone');
    for(const x of [674,680.6])districtBarrier(g,'maintenance booth side wall',x,908.04,.30,4.3,signalDeck,3.1,'brownstone');
    box(g,'maintenance booth overhanging copper roof',677.3,3.94,908.08,7.05,.28,4.85,'oxidized');
    box(g,'evidence locker cabinet',675.7,1.82,907.05,2.52,2.10,1.07,'oxidized');
    signalHatch=box(g,'hinged evidence panel',675.7,1.82,907.62,2.36,1.91,.11,'metal',false);
    sign(g,'SIGNAL MAINTENANCE',677.3,3.51,910.60,5.5,.31,'south','#ffe2a0');
    attractionControl(675,909,()=>signalDials[0]===1&&signalDials[1]===2&&signalDials[2]===1?'Read the evidence card':null,
      ()=>'Evidence card · The Laughing Pier was condemned with three circuits still connected.',2.25,signalDeck);
  }

  function* buildConservatory(g){
    box(g,'conservatory dark foundation',550,.014,921,47,.064,35,'stone');
    box(g,'glasshouse forest floor',550,.057,922,33.42,.025,25.9,'loam');
    surface(g,'worn entry fan of stone setts',[[545.5,905],[554.5,905],[553.4,913],[547.1,913]],.075,'parkBrick');
    const half=17,z0=909,z1=935;
    for(const side of [-1,1]){
      yield;
      districtBarrier(g,'conservatory stone side foundation',550+side*half,922,.57,z1-z0,0,.79,'limestone');
      box(g,'weathered botanical side glazing',550+side*half,3.05,922,.09,4.57,z1-z0,'conservatoryGlass');
      for(let v=z0;v<=z1;v+=3.25){
        box(g,'conservatory cast iron mullion',550+side*half,3,v,.16,5.5,.18,'oxidized');
        if(v%2<1.2)for(let k=0;k<5;k++){
          const x=550+side*(half-.34-.19*k),h=.78+k*.88,z=v+Math.sin(k*.86)*.32;
          for(let j=0;j<3;j++)sculptPetal(g,'overlapping climbing ivy blade',x,h,z,.54+.09*j,.16,j*2.38+k*.7,.20,k%2?'leafDark':'leafCool');
        }
      }
      const left=side<0?533:553;
      for(const v of [z0,z1])districtBarrier(g,'botanical stone end wall',left+6.95,v,13.9,.34,0,3.5,materials.harborBlocks?'harborBlocks':'limestone');
    }
    const roofP=[],roofI=[];
    for(let i=0;i<=24;i++){
      yield;
      const a=i*Math.PI/24,u=550+17*Math.cos(a),y=5.36+4.70*Math.sin(a);
      for(const v of [909,935]){
        const [x,z]=toWorld(u,v);
        roofP.push(x,y,z);
      }
      beam(g,'glasshouse longitudinal roof glazing bar',[u,y,909],[u,y,935],.065,.078,'oxidized');
      if(i>0){
        const n=i*2;roofI.push(n-2,n,n+1,n-2,n+1,n-1);
      }
    }
    const canopyGlass=materials.conservatoryGlass.clone('weathered cool night glass');
    canopyGlass.alpha=.23;canopyGlass.backFaceCulling=false;canopyGlass.twoSidedLighting=true;canopyGlass.specularColor.set(.18,.23,.22);
    const roof=organicMesh('Continuous vaulted conservatory glazing',roofP,roofI,'conservatoryGlass',g.root);
    roof.material=canopyGlass;
    for(const v of [909,935]){
      yield;
      const [x,z]=toWorld(550,v),p=[x,5.36,z],ix=[];
      for(let i=0;i<=24;i++){
        const a=i*Math.PI/24;
        p.push(x-17*Math.cos(a),5.36+4.70*Math.sin(a),z);
        if(i)ix.push(0,i,i+1);
      }
      organicMesh('glazed iron end fan above the forest',p,ix,'conservatoryGlass',g.root).material=canopyGlass;
    }
    for(let v=912.25;v<935;v+=3.25)waterfrontArc(g,'vaulted iron greenhouse roof rib',550,5.36,v,17,4.70,.16,.16,'oxidized');
    buildBotanicalRooms(g);
    sign(g,'GOTHAM BOTANICAL CONSERVATORY',550,4.97,908.76,15.0,.64,'north','#eeedb1');
    const pond=Array.from({length:38},(_,i)=>{
      const a=i*Math.PI/19,r=1+.087*Math.sin(3*a+.2)+.058*Math.cos(5*a);
      return [550+4.70*r*Math.cos(a),922.5+4.42*r*Math.sin(a)];
    });
    const stillWater=materials.parkWater.clone('dark forest pool with reflected greenhouse ribs');
    const poolMap=new B.DynamicTexture('Painted forest water and short reflected highlights',{width:256,height:256},scene,true);
    const water=poolMap.getContext(),color=water.createRadialGradient(119,126,11,128,128,161);
    color.addColorStop(0,'#293f41');color.addColorStop(.62,'#375859');color.addColorStop(1,'#64807a');
    water.fillStyle=color;water.fillRect(0,0,256,256);
    for(let i=0;i<83;i++){
      yield;
      const x=vegetationRand(i,46,8)*250,z=vegetationRand(i,34,8)*250,w=5+vegetationRand(i,93,8)*21;
      water.strokeStyle=i%6===0?'rgba(230,223,155,.25)':'rgba(152,207,190,.11)';
      water.beginPath();water.moveTo(x,z);water.quadraticCurveTo(x+w*.55,z-1.6,x+w,z);water.stroke();
    }
    poolMap.update();
    stillWater.diffuseTexture=poolMap;stillWater.emissiveTexture=poolMap;
    stillWater.emissiveColor.set(.25,.37,.35);stillWater.diffuseColor.set(.48,.60,.57);
    const pool=surface(g,'dark irregular conservatory tarn',pond,.086,'parkWater');
    const poolPositions=pool.getVerticesData(B.VertexBuffer.PositionKind),poolUV=[];
    const [poolX,poolZ]=toWorld(550,922.5);
    for(let i=0;i<poolPositions.length;i+=3)
      poolUV.push((poolX-poolPositions[i])/11+.5,(poolPositions[i+2]-poolZ)/10+.5);
    pool.setVerticesData(B.VertexBuffer.UVKind,poolUV);
    g.by.get('parkWater').pop();pool.material=stillWater;
    const [edgeP,edgeI]=[[],[]];
    for(const [i,[u,v]] of pond.entries()){
      yield;
      const a=i*Math.PI/19;
      for(const [dr,h] of [[-.08,.079],[.20,.23],[.69,.17],[.89,.068]]){
        const [x,z]=toWorld(u+dr*Math.cos(a),v+dr*Math.sin(a));
        edgeP.push(x,h+.07*Math.sin(i*2.9)*Math.sin(Math.min(1,dr+.23)*Math.PI),z);
      }
      const n=((i+1)%pond.length)*4;
      for(let j=0;j<3;j++)edgeI.push(i*4+j,n+j,i*4+j+1,n+j,n+j+1,i*4+j+1);
    }
    organicMesh('Continuous cut rock pond shore',edgeP,edgeI,'shale',g.root).material=twoSidedFinish('shale');
    waterLift=box(g,'floating irrigation walkway',550,-.12,923,2.56,.16,5.35,'timber',false);
    for(const v of [919.40,926.35])
      surface(g,'reclaimed pavers at the floating walk',[[548.58,v-.55],[551.44,v-.55],[551.37,v+.72],[548.69,v+.72]],.139,'parkBrick');
    for(let i=0;i<17;i++){
      yield;
      const a=i*2.399,r=2.0+(i%5)*.40,u=550+r*Math.cos(a),v=922.7+r*Math.sin(a);
      if(Math.abs(u-550)<1.65)continue;
      const leaf=Array.from({length:16},(_,j)=>{
        const angle=a+j*Math.PI/8,rad=j===0?.085:.232+(i%4)*.031;
        return [u+rad*Math.cos(angle),v+rad*Math.sin(angle)];
      });
      surface(g,'notched floating forest lily',leaf,.11+(i%3)*.003,i%3?'lilyDeep':'lilyGreen');
      if(i%3===0)for(let j=0;j<7;j++)sculptPetal(g,'small pond lily petals',u,.129,v,.16,.043,j*.897,.059,'flowerCream');
    }
    attractionControl(560,918,()=>waterRaised?'Drain the orchid pool':'Open orchid irrigation valve',()=>{
      waterRaised=!waterRaised;gardenFlow?.setEnabled(waterRaised);pottingDoor?.setEnabled(!waterRaised);return waterRaised?'Water is lifting the floating bridge.':'The orchid bridge is lowering.';
    });
    cylinder(g,'greenhouse irrigation valve stand',560,.53,918,.22,1.06,'oxidized');
    const valve=cylinder(g,'red irrigation handwheel',560,1.17,918,.64,.10,'red');valve.rotation.x=Math.PI/2;
    sign(g,'ORCHID IRRIGATION',560,1.82,918.32,3.72,.31,'south','#ffe5b5');
    attractionControl(550,926.6,()=>waterRaised?'Read the orchid plaque':null,
      ()=>'The Midnight Orchid only unfolds after the glasshouse goes dark.');
    box(g,'Midnight Orchid display plinth',550,.43,929,1.32,.86,1.21,'limestone');
    for(let i=0;i<8;i++)sculptPetal(g,'sculpted orchid display petal',550,1.50,929,.63,.21,i*Math.PI/4,.22,i%2?'flowerRose':'flowerCream');
    installWaterfrontScenery(g,'garden');
  }

  function glasshouseFern(g,u,y,v,scale,seed){
    for(let j=0;j<7;j++){
      const a=j*2.40+seed*.46,l=scale*(.64+(j%4)*.23),arc=scale*(.32+(j%3)*.19);
      const key=['leafDark','gardenLeaf','leafCool','leafSun'][(j+seed)%4];
      if(seed%3===0)sculptPetal(g,'pleated broad forest leaf',u,y,v,l,.29*l,a,arc,key);
      else{
        sculptPetal(g,'arching fern rachis',u,y,v,l,.037*l,a,arc,key);
        for(let k=1;k<=3;k++){
          const t=k/4,x=u+Math.cos(a)*l*t,z=v+Math.sin(a)*l*t,h=y+arc*Math.sin(t*2.2)+l*t*.13;
          for(const side of [-1,1])sculptPetal(g,'paired tapered fern leaflet',x,h,z,l*(.42-k*.059),l*.078,a+side*.92,.10*l,key);
        }
      }
    }
  }
  function glasshouseTree(g,u,v,h){
    const p=[],ix=[],sections=10;
    const trunk=(t)=>[u+.63*t*t-.22*Math.sin(t*4),.09+h*t,v+.39*Math.sin(t*2.4)];
    for(let i=0;i<=sections;i++){
      const t=i/sections,[x,y,z]=trunk(t);
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6,r=(.135+.30*(1-t)**1.75+.39*(1-t)**14)*(1+.18*Math.cos(a*5+t*1.6));
        const [wx,wz]=toWorld(x+Math.cos(a)*r,z+Math.sin(a)*r);
        p.push(wx,y,wz);
        if(i){const n=i*12+j,b=i*12+(j+1)%12;ix.push(n-12,b,n,b-12,b,n-12);}
      }
    }
    const trunkMesh=organicMesh('Fluted mesh trunk with broad buttress roots',p,ix,'bark',g.root);
    trunkMesh.setVerticesData(B.VertexBuffer.UVKind,p.flatMap((x,i)=>i%3===0?[(x+p[i+2])*.45,p[i+1]*.78]:[]));
    if(!g.by.has('bark'))g.by.set('bark',[]);
    g.by.get('bark').push(trunkMesh);
    districtObstacles.push({u:u-.43,v:v-.43,w:.86,d:.86,bottom:0,top:h});
    contactShade(g,'forest root and canopy contact shadow',u,v,.093,3.2,3.2);
    for(let j=0;j<7;j++){
      const a=j*2.399+u;
      sculptPetal(g,'tapered exposed surface root',u,.081,v,1.12+j%4*.19,.15,a,.21,'bark');
      const [x,y,z]=trunk(.54+j*.055);
      const br=1.35+(j%3)*.43,bx=x+Math.cos(a)*br,bz=z+Math.sin(a)*br,by=y+.81;
      const [sx,sz]=toWorld(x,z),[ex,ez]=toWorld(bx,bz);
      const paths=[new B.Vector3(sx,y,sz),new B.Vector3((sx+ex)*.5,y+.37,(sz+ez)*.5),new B.Vector3(ex,by,ez)];
      const b=B.MeshBuilder.CreateTube('Curved tapering canopy bough',{path:paths,tessellation:7,radiusFunction:i=>[.177,.095,.026][i]},scene);
      add(g,b,-86,0,657.4,'bark');
      for(let k=0;k<32;k++){
        const turn=k*2.399,rad=.25+(k%7)*.22,px=bx+Math.cos(turn)*rad,pz=bz+Math.sin(turn)*rad;
        sculptPetal(g,'individual pointed canopy blade',px,by+.10+(k%5)*.21,pz,1.06+(k%4)*.18,.24+(k%3)*.045,turn+j*.31,(k%3-.7)*.19,['leafDark','leafCool','gardenLeaf','leafSun'][k%4]);
      }
    }
  }
  let gardenFlow,pottingDoor;
  function buildBotanicalRooms(g){
    const walkways=[
      [[550,908.8],[550,916.2],[549.8,920]],
      [[550,912.8],[545.2,915.3],[543.0,920.3],[541.6,926.0],[543.6,930.4],[548.5,932.0],[550,935]],
      [[550,912.8],[555.4,914.75],[558.1,917.5],[559.2,922.1],[559.2,934.1],[553.4,935.0]],
      [[543.6,930.4],[550,928.5],[554.8,930.4]]
    ];
    const clear=(u,v,width)=>walkways.some(path=>path.slice(1).some((b,i)=>distance(u,v,path[i],b)<width));
    const treeSites=[[537.9,912.3,5.9],[540.2,918.5,6.2],[534.8,923.1,5.0],[538.4,928.1,6.25],[545.8,934.1,5.35],[553.9,909.9,5.7],[563.1,913.7,6.1],[563.8,921.5,6.45],[564.6,927.2,5.7],[563.5,933,6.2],[555.8,926.6,6.15]];
    for(const [u,v,h] of treeSites)glasshouseTree(g,u,v,h);
    for(const path of walkways){
      const vertices=[],indices=[];
      for(const [i,[u,v]] of path.entries()){
        const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
        for(const side of [-1,1]){
          const w=1.03+.12*Math.sin(i*3.7+v),[x,z]=toWorld(u-side*dz*w/d,v+side*dx*w/d);
          vertices.push(x,.105,z);
        }
        if(i)indices.push(i*2-2,i*2,i*2-1,i*2-1,i*2,i*2+1);
      }
      const mesh=organicMesh('Branching earth and flagstone forest trail',vertices,indices,'parkBrick',g.root);
      mesh.material=twoSidedFinish('parkBrick');
      mesh.setVerticesData(B.VertexBuffer.NormalKind,vertices.map((_,i)=>i%3===1?1:0));
      mesh.setVerticesData(B.VertexBuffer.UVKind,vertices.flatMap((q,i)=>i%3===0?[q*.19,vertices[i+2]*.19]:[]));
    }
    for(const [i,path] of walkways.entries())for(const [j,b] of path.slice(1).entries()){
      const a=path[j],length=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(length/.86);
      const nx=(b[1]-a[1])/length,nz=(a[0]-b[0])/length;
      for(let k=0;k<n;k++){
        const t=(k+.58)/n,px=a[0]+(b[0]-a[0])*t,pz=a[1]+(b[1]-a[1])*t;
        if(Math.hypot((px-550)*.94,pz-922.6)<4.62)continue;
        for(const side of [-1,1]){
          const u=px+side*.49*nx,v=pz+side*.49*nz;
          const slab=Array.from({length:7},(_,m)=>{
            const phase=m*Math.PI*2/7+.28*vegetationRand(i,k+j*11,4),r=.85+.22*vegetationRand(k+j*11,m+side,6);
            return [u+.48*r*Math.cos(phase),v+.42*r*Math.sin(phase)];
          });
          surface(g,'hand-shaped woodland trail flagstone',slab,.132+vegetationRand(k,j,23)*.018,(k+j+i)%4?'parkBrick':'shale');
        }
      }
    }
    for(const [x,z,angle] of [[534.0,915.5,0],[534.1,921.4,0],[534.1,930.2,0],[537.8,934.35,-Math.PI/2],[543.6,934.43,-Math.PI/2],[565.84,921.3,Math.PI],[565.80,930.6,Math.PI],[563.2,934.47,-Math.PI/2]]){
      for(let i=0;i<11;i++){
        const t=i/10,u=x+.32*Math.sin(i*1.5+z),v=z+.46*Math.sin(i*.75+x),y=.2+3.9*t;
        for(let j=0;j<5;j++)sculptPetal(g,'Creeping wall vine leaf layers',u,y,v,.39+(i%3)*.15,.16,angle+(j-2)*.61,.19,j%4?'leafCool':'gardenLeaf');
      }
    }
    for(const [u,v,h] of [[535.2,915.9,1.9],[538.6,920.6,1.6],[540.4,923.9,1.35],[535.7,928.4,2.0],[544.1,932.9,1.6],[555.4,911.7,1.6],[560.8,913.8,1.9],[565.1,919.3,2.2],[563.4,926,1.6],[556.2,924.3,1.8],[564.6,931.7,2.3]]){
      for(let j=0;j<11;j++){
        const a=j*2.4+u;
        sculptPetal(g,'Large spear-shaped understory leaf',u,.19,v,h*(.63+(j%4)*.17),h*.21,a,h*(.53+(j%4)*.21),j%4?'gardenLeaf':'leafSun');
      }
    }
    for(let i=0;i<184;i++){
      const u=533.7+vegetationRand(i,29,8)*32.6,v=909.6+vegetationRand(i,31,9)*24.7;
      if(clear(u,v,1.42)||Math.hypot((u-550)*.94,v-922.6)<5.69||
        (u>551.5&&u<557.8&&v>929.55)||Math.hypot(u-560,v-918)<1.85||Math.hypot(u-550,v-929)<1.37)continue;
      const scale=.58+vegetationRand(i,51,6)*.74;
      glasshouseFern(g,u,.09,v,scale,i);
      if(i%9===0){
        const f=.17+scale*.16;
        for(let j=0;j<6;j++)sculptPetal(g,'scarlet bromeliad bracts',u,.36+scale*.36,v,f,.056,j*1.047,f*.74,i%2?'flowerRose':'copperLeaf');
      }
    }
    for(const [i,[u,v]] of [[546.3,910.2],[554.9,915.35],[541.5,920.1],[538.6,926.4],[562.5,923.2],[546.2,930.7],[562.3,931.2]].entries()){
      box(g,'recessed path lantern foot',u,.13,v,.38,.20,.38,'stone');
      latheProp(g,'profiled bronze woodland lantern',u,.21,v,[[.18,0],[.12,.08],[.10,.37],[.18,.45],[.18,.51],[.09,.62]],'oxidized');
      latheProp(g,'hooded amber woodland lamp',u,.52,v,[[.136,0],[.136,.14]],'windowWarm');
      if(i%2===0){
        const [x,z]=toWorld(u,v),lamp=new B.PointLight('Soft woodland path light',new B.Vector3(x,.83,z),scene);
        lamp.parent=g.root;lamp.diffuse.set(.63,.86,.52);lamp.intensity=.34;lamp.range=5.1;
      }
    }
    for(const [i,[u,v,h,yaw]] of [
      [546.05,911.65,1.60,-.1],[553.76,912.23,1.55,.42],[539.5,917.1,1.52,1.1],
      [544.5,921.8,1.31,-1.6],[555.25,923.6,1.52,1.74],[540.1,925,1.70,.43],
      [545.7,929.7,1.37,2.64],[557.2,926.55,1.32,-.83],[562.4,930.1,1.81,.15],
      [537.18,932.1,1.40,2.2],[563.2,915.2,1.56,-1.0]
    ].entries())placeWaterfrontSculpt(g,i%3===0?41:43,u,.10,v,h,yaw);
    for(const [i,[u,v,h,yaw]] of [
      [533.43,914.7,4.55,-Math.PI/2],[533.43,922.2,4.42,-Math.PI/2],
      [533.47,930.2,4.54,-Math.PI/2],[538.0,934.59,3.3,Math.PI],
      [544.5,934.67,3.4,Math.PI],[566.58,914.2,4.49,Math.PI/2],
      [566.57,926.4,4.52,Math.PI/2],[565.2,934.61,3.5,Math.PI]
    ].entries())placeWaterfrontSculpt(g,i%2?39:40,u,.11,v,h,yaw);
    const rt=new B.TransformNode('Orchid grotto rock parent',scene);rt.parent=g.root;
    const p=[],ix=[];
    for(let j=0;j<=16;j++){
      const a=Math.PI*j/16;
      for(let k=0;k<6;k++){
        const q=k*Math.PI/3,r=.56+.16*Math.sin(j*2.31+k*3.39);
        const [x,z]=toWorld(539.7+(2.15+r*Math.cos(q))*Math.cos(a),933.2+r*Math.sin(q));
        p.push(x,.38+(2.55+r*Math.cos(q))*Math.sin(a),z);
      }
      if(j)for(let k=0;k<6;k++){
        const a=(j-1)*6+k,b=(j-1)*6+(k+1)%6;ix.push(a,b,a+6,b,b+6,a+6);
      }
    }
    organicMesh('Continuous weathered rock grotto arch',p,ix,'stone',rt);
    for(const x of [537.60,541.82])districtBarrier(g,'grotto foot collision',x,933.2,1.05,1.30,.03,.04,'stone');
    for(const x of [547.04,552.96])beam(g,'carved stone irrigation runnel edge',[x,.12,918.8],[x,.12,920.10],.15,.16,'limestone');
    gardenFlow=box(g,'moving botanical irrigation ribbon',552.6,.124,919.27,.37,.027,1.1,'streamWater',false);
    gardenFlow.setEnabled(false);
    for(let j=0;j<24;j++){
      const v=922.18+j*.506,h=1.34*ecl(Math.min(v-921.9,934.4-v)/2.5,0,1);
      box(g,'iron catwalk grated tread',559.2,h-.05,v,2.08,.10,.497,'oxidized');
      for(const side of [-1,1]){
        const x=559.2+side*1.06;
        if(j>0&&j<23&&j%3===0)cylinder(g,'catwalk baluster',x,h+.47,v,.08,.94,'brass');
        if(j<23)beam(g,'climbing botanical rail',[x,h+.91,v],[x,.91+1.34*ecl(Math.min(v+.506-921.9,934.4-v-.506)/2.5,0,1),v+.506],.10,.10,'oxidized');
      }
    }
    for(const x of [558.1,560.3])districtBarrier(g,'upper catwalk rail collision',x,928.18,.10,7.7,.80,1.57,'oxidized');
    districtBarrier(g,'potting room reclaimed brick rear wall',554.7,934.3,5.8,.31,.01,2.68,'brownstone');
    for(const x of [551.8,557.6]){
      box(g,'glazed potting room side panel',x,1.70,932.58,.074,2.0,3.42,'conservatoryGlass');
      for(const v of [931,934.1])districtBarrier(g,'potting room steel jamb',x,v,.14,.15,.01,2.77,'oxidized');
    }
    pottingDoor=box(g,'greenhouse valve-interlocked glass potting door',554.7,1.36,930.99,1.87,2.69,.16,'conservatoryGlass',false);
    for(const x of [552.55,556.85])districtBarrier(g,'potting room glazed entry frame',x,930.99,1.45,.12,.01,2.68,'conservatoryGlass');
    const pottingRoof=box(g,'potting room sloped glass cap',554.7,2.83,932.53,5.92,.095,3.75,'conservatoryGlass');
    pottingRoof.rotation.x=-.11;
    districtBarrier(g,'glasshouse potting counter',554.8,932.52,3.0,.64,.01,.91,'timber');
    for(let i=0;i<6;i++)latheProp(g,'hand-thrown nursery clay pot',553.57+i*.49,.96,932.53,[[.11,0],[.15,.19],[.17,.21],[.16,.25],[.12,.25]],'brownstone');
    sign(g,'POTTING ROOM',554.8,2.03,932.46,2.7,.32,'north','#f3e9b8','post');
    attractionControl(554.8,931.30,()=>waterRaised?'Inspect potting room tray':null,()=> 'Under the glass · A cutting of the Midnight Orchid.');
  }
  function buildWharfMaterials(){
    const tex=new B.DynamicTexture('Hand-laid tide-darkened boardwalk',{width:512,height:256},scene,true);
    const c=tex.getContext();
    for(let i=0;i<8;i++){
      const x=i*64,base=66+Math.floor(vegetationRand(i,78,3)*31);
      c.fillStyle='rgb('+base+','+(base-15)+','+(base-24)+')';
      c.fillRect(x,0,64,256);
      c.fillStyle='#242023';c.fillRect(x,0,2,256);
      c.fillStyle='rgba(211,174,129,.19)';c.fillRect(x+2,0,2,256);
      for(let k=0;k<77;k++){
        const q=vegetationRand(i,k,11),a=x+5+q*55,b=vegetationRand(i,k,13)*256;
        c.strokeStyle=k%3?'rgba(34,23,21,.16)':'rgba(195,159,118,.12)';
        c.beginPath();c.moveTo(a,b);c.bezierCurveTo(a+2,b+22,a-1,b+55,a+q,b+87);c.stroke();
      }
      const end=i%2?83:204;
      c.fillStyle='#281f21';c.fillRect(x,end,64,2);
      for(const z of [end-7,end+8]){
        c.fillStyle='#262328';c.fillRect(x+9,z,3,3);c.fillRect(x+52,z,3,3);
      }
      const knot=x+16+vegetationRand(i,2,2)*32,knotY=vegetationRand(i,9,1)*220+12;
      for(let j=1;j<=4;j++){
        c.strokeStyle='rgba(31,20,21,.17)';c.beginPath();c.ellipse(knot,knotY,1.5+j,3+j*2.8,.10,0,Math.PI*2);c.stroke();
      }
    }
    tex.update();
    tex.uScale=1.28;tex.vScale=.47;tex.anisotropicFilteringLevel=8;
    const m=materials.timber.clone('Milled pier boards with vertical grain and seams');
    m.diffuseTexture=tex;m.diffuseColor.set(.91,.86,.79);m.specularColor.set(.17,.13,.105);m.specularPower=25;
    materials.wharfPlanks=m;
  }
  const waterfrontSculpts=new Map(),sculptFallbacks=[];
  const sculptNames={
    35:'Carved prize booth',36:'Carved ticket booth',37:'Gothic iron railing',38:'Gothic iron post',
    39:'Narrow ivy vine',40:'Full ivy vine',41:'Cast-iron broadleaf',43:'Elephant ear broadleaf'
  };
  let waterfrontSculptLoad;
  function placeWaterfrontSculpt(g,id,u,y,v,height,yaw=0,width=null,depth=null){
    if(!waterfrontSculpts.has(g.root))waterfrontSculpts.set(g.root,new Map());
    const byId=waterfrontSculpts.get(g.root);
    if(!byId.has(id))byId.set(id,[]);
    byId.get(id).push({u,y,v,height,yaw,width,depth});
  }
  async function loadWaterfrontSculpts(){
    const response=await fetch('assets/waterfront-sculpts-v1.bin.gz');
    if(!response.ok||!response.body)throw new Error('Waterfront sculpt download failed');
    const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const src=new DataView(bytes),shapes=new Map();
    if(src.getUint32(0,false)!==0x47575031)throw new Error('Incorrect waterfront sculpt format');
    let offset=4;
    while(offset<src.byteLength){
      const id=src.getUint32(offset,true),count=src.getUint32(offset+4,true),size=src.getUint32(offset+8,true);
      const width=src.getFloat32(offset+12,true),depth=src.getFloat32(offset+16,true);
      offset+=24;
      if(!sculptNames[id]||shapes.has(id)||!count||count>=65536||!size||size%3||
         offset+9*count+2*size>src.byteLength||!Number.isFinite(width+depth)||width<=0||depth<=0)
        throw new Error('Invalid waterfront sculpt mesh');
      const positions=new Float32Array(count*3),colors=new Float32Array(count*4),indices=new Uint16Array(size),normals=[];
      for(let i=0;i<count;i++,offset+=9){
        positions[i*3]=src.getUint16(offset,true)/65535-.5;
        positions[i*3+1]=src.getUint16(offset+2,true)/65535;
        positions[i*3+2]=src.getUint16(offset+4,true)/65535-.5;
        colors.set([src.getUint8(offset+6)/255,src.getUint8(offset+7)/255,src.getUint8(offset+8)/255,1],i*4);
      }
      // The source mesh uses counterclockwise exterior faces.
      for(let i=0;i<size;i+=3,offset+=6){
        indices[i]=src.getUint16(offset,true);
        indices[i+1]=src.getUint16(offset+4,true);
        indices[i+2]=src.getUint16(offset+2,true);
        if(Math.max(indices[i],indices[i+1],indices[i+2])>=count)throw new Error('Invalid sculpt index');
      }
      B.VertexData.ComputeNormals(positions,indices,normals);
      shapes.set(id,{data:Object.assign(new B.VertexData(),{positions,normals,indices,colors}),width,depth});
    }
    if(shapes.size!==Object.keys(sculptNames).length)throw new Error('Incomplete waterfront sculpt pack');
    const material=new B.StandardMaterial('Hand-painted waterfront sculpts',scene);
    material.diffuseColor.set(.97,.97,.94);
    material.specularColor.set(.065,.067,.062);
    material.specularPower=28;
    for(const [parent,byId] of waterfrontSculpts)for(const [id,placements] of byId){
      const shape=shapes.get(id),mesh=new B.Mesh(sculptNames[id]+' · imported sculpt',scene);
      shape.data.applyToMesh(mesh);
      mesh.material=material;mesh.parent=parent;mesh.isPickable=false;
      const matrices=new Float32Array(placements.length*16);
      for(const [i,{u,y,v,height,yaw,width,depth}] of placements.entries()){
        const [x,z]=toWorld(u,v);
        B.Matrix.Compose(new B.Vector3(width??height*shape.width,height,depth??height*shape.depth),
          B.Quaternion.RotationAxis(B.Axis.Y,yaw),new B.Vector3(x,y,z)).copyToArray(matrices,i*16);
      }
      mesh.thinInstanceSetBuffer('matrix',matrices,16,true);
      mesh.thinInstanceRefreshBoundingInfo();
    }
    for(const fallback of sculptFallbacks)fallback.setEnabled(false);
  }
  function sculptRailingRun(g,a,b,y=.10){
    const [u,v]=a,[x,z]=b,du=x-u,dv=z-v;
    const length=Math.hypot(du,dv),count=Math.ceil(length/2.45),spacing=length/count,yaw=Math.atan2(-dv,-du);
    for(let j=0;j<=count;j++){
      placeWaterfrontSculpt(g,38,u+du*j/count,y,v+dv*j/count,1.29,yaw);
      if(j<count)placeWaterfrontSculpt(g,37,u+du*(j+.5)/count,y+.035,v+dv*(j+.5)/count,1.05,yaw,spacing-.22,.10);
    }
  }
  function buildMidwayMarket(g){
    // Clusters of stalls frame the midway without cutting off its through route.
    for(const [i,[x,z,label]] of [[581.7,975.6,'THE HARBOR GRILL'],[597.9,971.15,'RING TOSS'],[581.8,992.5,'SOUVENIRS'],[600.9,1006.7,'AFTER DARK']].entries()){
      const side=x<590?1:-1,face=side>0?'west':'east';
      const q=x+side*1.96;
      const use=group('Market placeholder pending sculpt',g.root);
      const height=4.42;
      placeWaterfrontSculpt(g,i%2?35:36,x+.23*side,.10,z,height,-side*Math.PI/2,4.55,i%2?2.74:2.20);
      districtObstacles.push({u:x-1.20,v:z-2.16,w:2.42,d:4.32,bottom:.10,top:4.36});
      box(use,'solid brick market back wall',x-side*1.28,1.41,z,.28,5.0,2.62,materials.harborBrick?'harborBrick':'brownstone');
      for(let j=0;j<17;j++){
        const v=z-2.4+j*.30;
        box(use,'market glazed beadboard panel',x+side*.75,.61,v,.114,.97,.27,i%2?'estateRoof':'oxidized');
      }
      box(use,'market serving counter with dark endgrain',x+side*.67,.55,z,.66,.90,4.9,'timber');
      lines([[q-side*1.10,z-2.44],[q-side*1.10,z+2.44]],'brass',use,.068,1.018,.09);
      for(const end of [-1,1]){
        const v=z+end*2.29;
        latheProp(use,'market canopy turned iron support',q,.11,v,[[.20,0],[.16,.18],[.09,.38],[.10,2.31],[.16,2.52],[.12,2.77]],'oxidized');
        beam(use,'market eave diagonal scroll', [q,2.25,v],[q-side*.61,2.75,v],.083,.08,'brass');
      }
      const p=[],ix=[];
      for(let k=0;k<=30;k++){
        const t=k/30,v=z-2.71+t*5.42;
        for(let j=0;j<=7;j++){
          const q=j/7,u=x+side*(-1.55+q*4.33),h=3.67-.57*q+.24*Math.sin(q*Math.PI)-Math.sin(t*Math.PI*13)**2*(.06+.19*q**5);
          const [wx,wz]=toWorld(u,v);
          p.push(wx,h,wz);
          if(k&&j){const a=k*8+j,b=a-8;ix.push(a,b,a-1,b,b-1,a-1);}
        }
      }
      organicMesh('Bound scalloped market canvas with sewn ribs',p,ix,i%2?'estateRoof':'canvas',use.root).material=twoSidedFinish(i%2?'estateRoof':'canvas');
      for(let j=0;j<=9;j++){
        const v=z-2.47+j*.545;
        beam(use,'awning stitched bright rib',[x-side*1.49,3.69,v],[x+side*2.76,3.035,v],.021,.021,'brass');
      }
      sign(use,label,q+side*.53,2.74,z,3.86,.34,face,'#ffe6a0','post');
      for(let j=0;j<7;j++){
        const v=z-2.25+j*.72;
        lightBulb(use,'market canopy festoon light',q+side*.20,2.76,v,.145,'windowWarm');
        if(j%2===0)latheProp(use,'stacked painted market display tin',x+side*.45,1.00,v,[[.09,0],[.10,.045],[.11,.35+(j%3)*.07],[.086,.39+(j%3)*.07],[0,.40+(j%3)*.07]],j%3?'terracotta':'oxidized');
      }
      finish(use);sculptFallbacks.push(use.root);
      sign(g,label,x+side*1.38,4.20,z,2.45,.27,side>0?'east':'west','#fae5b3');
      const ivyX=x-side*1.12,ivyYaw=-side*Math.PI/2;
      placeWaterfrontSculpt(g,i%2?40:39,ivyX,.11,z-(i%2?2.0:-2.04),2.57,ivyYaw);
      for(const dz of [-2.2,2.2]){
        const u=x+side*1.36;
        latheProp(g,'brass window sconce mount',u,2.67,z+dz,[[.12,0],[.16,.07],[.16,.15],[.07,.24]],'brass');
        lightBulb(g,'glowing sculpt booth sconce',u,2.92,z+dz,.22,'windowWarm');
      }
      box(g,'reflected warm market glow',q+side*.42,.126,z,3.72,.009,5.1,'lightPatch');
      contactShade(g,'deep awning and stall shadow',x,.115,z,3.4,5.4);
    }
  }
  function buildWheelWharf(g){
    for(const deck of [wheelApproach,wheelWharf]){
      const {u,v,w,d}=deck,x=u+w/2,z=v+d/2;
      box(g,'fat plank deck on dedicated wheel wharf',x,-.20,z,w,.60,d,'wharfPlanks');
      for(const side of [-1,1]){
        const edge=x+side*(w*.5-.39);
        const rail=deck===wheelApproach?group('Wheel approach temporary guardrail',g.root):g;
        if(rail!==g){
          sculptRailingRun(g,[edge,v+.21],[edge,v+d-.21]);
          sculptFallbacks.push(rail.root);
        }
        for(const h of [.43,1.12])beam(rail,'continuous maritime wharf guardrail',[edge,h,v+.12],[edge,h,v+d-.12],.11,.11,'oxidized');
        districtObstacles.push({u:edge-.05,v:v+.10,w:.10,d:d-.20,bottom:.10,top:1.17});
        for(let j=1.3;j<d;j+=2.7){
          cylinder(rail,'weathered railing pedestal',edge,.63,v+j,.12,1.06,'brass');
          if(Math.round(j/2.7)%3===0){
            box(g,'dressed blackened pile head',edge,-1.06,v+j,.82,2.80,.81,'timber');
            beam(g,'wharf diagonal pile frame',[edge,-.55,v+j],[edge-side*2,-2.24,v+j+1.8],.38,.33,'timber');
            latheProp(g,'profiled guide lamp brass stanchion',edge-side*.44,.10,v+j,[[.27,0],[.17,.26],[.11,2.39],[.19,2.59]],'oxidized');
            lightBulb(g,'wheel pier warm opal guide light',edge-side*.44,2.79,v+j,.26,'windowWarm');
          }
        }
        if(rail!==g)finish(rail);
      }
    }
    const {u,v,w,d}=wheelWharf;
    for(const [a,b,z] of [[u,606,v],[624,u+w,v],[u,u+w,v+d-.34]])
      districtBarrier(g,'end wheel wharf railing',(a+b)/2,z,b-a,.17,.10,1.12,'oxidized');
    for(const [x,z] of [[607.6,1046],[622.6,1052],[607.6,1058],[594.3,1072],[635.0,1070],[598.0,1090],[632.6,1091]])
      bench(g,x,z,x<615?x+2:x-2,z,.10);
    sign(g,'LAST LAUGH WHEEL  •  BOARD AHEAD',615,2.78,1041,9.2,.42,'north','#ffeabb','post');
    for(const side of [-1,1]){
      const x=615+side*9.0;
      box(g,'wheel approach vermilion band',x,.109,1051.5,.21,.024,22.6,'canvas');
      box(g,'wheel approach worn brass band',x-side*.42,.112,1051.5,.055,.018,22.6,'brass');
    }
  }
  function* buildLaughingPier(g){
    const {u,v,w,d}=laughingPier,x=u+w/2,z=v+d/2;
    buildWharfMaterials();
    box(g,'Laughing Pier continuous load-bearing boardwalk',x,-.19,z,w,.58,d,'wharfPlanks');
    for(let j=2;j<d;j+=8)for(const side of [-1,1]){
      yield;
      box(g,'waterfront pier timber pile',x+side*(w/2-1.4),-1.36,v+j,.73,3.2,.71,'timber');
      box(g,'pier rubbed iron pile cuff',x+side*(w/2-1.4),-.57,v+j,.78,.19,.78,'metal');
    }
    for(const side of [-1,1])districtBarrier(g,'boardwalk perimeter guardrail',x+side*(w/2-.48),z,.27,d-2,.10,.98,'oxidized');
    for(const [a,b] of [[u+.48,wheelApproach.u],[wheelApproach.u+wheelApproach.w,u+w-.48]])
      districtBarrier(g,'boardwalk end guardrail',(a+b)/2,v+d-.54,b-a,.24,.10,1.02,'oxidized');
    buildWheelWharf(g);
    box(g,'softly worn center boardwalk runner',590,.105,988,10.8,.016,81,'wharfPlanks');
    for(const x of [584.64,595.36])box(g,'midway inlaid flat brass border',x,.116,987,.054,.017,78,'brass');
    for(let j=0;j<24;j++){
      yield;
      const zz=951+j*3.4;
      const badge=box(g,'purple and green midway diamond',590,.121,zz,.68,.02,.68,j%2?'oxidized':'estateRoof');
      badge.rotation.y=Math.PI*.25;
    }
    carnivalFront(g);
    for(let i=0;i<12;i++){
      yield;
      const zz=953+i*7.1;
      for(const side of [-1,1]){
        const xx=590+side*7.8;
        cylinder(g,'midway festival light post',xx,2.21,zz,.14,4.18,'metal');
        pierLamps.push(box(g,'midway switched marquee bulb',xx,4.28,zz,.36,.35,.36,i%3?'windowWarm':'green',false));
      }
    }
    for(const [i,label,x,z] of [[0,'Midway',594,955],[1,'Rides',585,981],[2,'Funhouse',597,1001]]){
      yield;
      box(g,'Joker carnival electrical breaker cabinet',x,1.01,z,.76,1.81,.60,'oxidized');
      box(g,'painted carnival breaker red handle',x,1.23,z+.34,.27,.55,.14,'red');
      sign(g,label.toUpperCase(),x,2.13,z+.35,2.48,.35,'south','#fff1a8');
      attractionControl(x,z+1.13,()=>pierPower[i]?null:'Restore '+label.toLowerCase()+' power',()=>{
        pierPower[i]=true;
        return pierReady()?'All three circuits live. The wheel and midway prizes are ready.':label+' circuit restored · '+pierPower.filter(Boolean).length+'/3';
      });
    }
    for(const z of [958,974,991,1011]){
      yield;
      for(let i=0;i<12;i++){
        const point=k=>[582+k*16/12,4.95-Math.sin(k*Math.PI/12)*.90,z];
        beam(g,'scalloped midway festoon cable',point(i),point(i+1),.035,.033,'metal');
        const [u,y,v]=point(i);
        pierLamps.push(cylinder(g,'alternating carnival festoon bulb',u,y-.08,v,.18,.22,i%3===0?'green':i%3===1?'windowWarm':'red'));
      }
      for(const side of [-1,1]){
        const x=590+side*8;
        beam(g,'midway festoon tension upright',[x,.1,z],[x,4.95,z],.13,.13,'metal');
        bench(g,x+side*.9,z+1.25,590,z+1.25,.10);
      }
    }
    buildDockDistrict(g);
    buildMidwayMarket(g);
    buildMidwayStalls(g);
    buildBumperCourt(g);
    buildFunhouse(g);
    buildFunhouseFacade(g);
    buildPierWheel(g);
    for(const x of [604.6,625.3]){
      yield;
      bench(g,x,1027.6,615,1040,.10);
      bench(g,x,1032.7,615,1040,.10);
    }
    waterfrontArc(g,'rivet-built wheel approach gateway',615,2.9,1035.7,6.1,2.15,.19,.30,'brass');
    for(let i=0;i<=16;i++){
      yield;
      const a=i*Math.PI/16;
      lightBulb(g,'promenade wheel approach bulb',615+6.1*Math.cos(a),2.9+2.15*Math.sin(a),1035.52,.16,'windowWarm');
    }
    for(let i=0;i<3;i++){
      yield;
      const xx=610+i*6.1,zz=966;
      districtBarrier(g,'midway moving target stall countertop',xx,zz,4.65,1.14,.1,1.02,'estateRoof');
      box(g,'painted joker target stall rear',xx,2.05,zz+2.25,4.8,3.91,.23,'oxidized');
      box(g,'target gallery overhang',xx,4.15,zz+.91,5.13,.21,3.72,'estateRoof');
      const target=cylinder(g,'rotating joker-face pop target',xx,2.33,zz+1.11,.86,.11,'red');
      target.rotation.x=Math.PI/2;target.parent=g.root;
      pierTargetMeshes.push({target,x:xx});
      attractionControl(xx,zz-1.28,()=>pierTargets[i]?null:pierPower[0]?'Throw at the target':'Check target gallery',()=>{
        if(!pierPower[0])return 'The target gallery needs the midway breaker.';
        if(Math.abs(Math.sin(attractionClock*1.85+i))>.45)return 'Miss! Throw as the target swings through the center.';
        pierTargets[i]=true;target.setEnabled(false);
        return pierTargets.every(Boolean)?'All three targets down. The funhouse prize cabinet is unlocked.':'Target down · '+pierTargets.filter(Boolean).length+'/3';
      });
    }
    sign(g,'GRIN AND THROW',616,4.41,964.9,10.1,.5,'north','#ffdb9a');
    buildJokerAnnex(g);
  }
  let strengthSlider,strengthBell,bellTime=-10,bellAward=0;
  function buildMidwayStalls(g){
    for(const [x,label] of [[561,'POISON APPLES'],[572,'GRIN & TONIC']]){
      box(g,'shuttered Laughing Pier confectionery hut',x,1.71,957,8.3,3.22,5.9,'estateRoof');
      box(g,'green confectionery hut overhang',x,3.43,956,9.35,.29,6.75,'oxidized');
      box(g,'closed concession window',x,2.13,953.98,4.84,1.47,.071,'zinc');
      box(g,'concession service ledge',x,1.34,953.78,5.1,.22,.45,'limestone');
      sign(g,label,x,3.63,952.62,7.4,.43,'north','#ffe995');
    }
    const x=574,z=1008;
    districtBarrier(g,'test your grin steel spine',x,z,.67,.58,.11,5.9,'estateRoof');
    const bell=cylinder(g,'strength tester brass bell',x,6.21,z,.99,.44,'brass',.66);
    strengthBell=bell;
    strengthSlider=box(g,'test-your-grin timing marker',x,1.4,z-.32,.77,.22,.19,'windowWarm',false);
    box(g,'strength game padded strike plate',x,.29,z-1.24,1.2,.35,1.12,'red');
    sign(g,'TEST YOUR GRIN',x,4.92,z-.36,3.85,.46,'north','#fff2bc');
    attractionControl(x,z-2.01,'Hit the strength tester',()=>{
      if(!pierPower[0])return 'Restore the midway circuit to power the strength tester.';
      const score=Math.round((.5+.5*Math.sin(attractionClock*3.4))*100);
      bellAward=score;bellTime=attractionClock;
      return score>=91?'DING! '+score+'/100 · You rang the bell.':'Strength '+score+'/100 · Swing when the light reaches the top.';
    });
  }
  const pierTargetMeshes=[];
  let attractionClock=0;
  function buildBumperCourt(g){
    box(g,'bumper car dark rubber floor',565,.12,984,28,.038,26,'rubber');
    for(const x of [550.8,579.2])districtBarrier(g,'bumper court padded side rail',x,984,.42,26,.1,.78,'estateRoof');
    for(const z of [970.9,997.1])districtBarrier(g,'bumper court padded stop',565,z,28.4,.41,.10,.78,'oxidized');
    for(const x of [552.0,578.0])for(const z of [973,995]){
      beam(g,'bumper pavilion iron support',[x,.2,z],[x,5.1,z],.24,.24,'metal');
    }
    box(g,'bumper pavilion sheet roof',565,5.16,984,28.8,.19,26.4,'oxidized');
    sign(g,'HA HA! BUMPER CARS',565,4.76,970.39,10.2,.61,'north','#faffab');
    for(let i=0;i<5;i++){
      const car=group('Laughing Pier bumper car '+i,g.root);
      box(car,'thick rounded bumper base',-86,.35,657.4,1.75,.43,2.65,'rubber');
      box(car,'painted bumper car shell',-86,.65,657.4,1.40,.42,2.17,i%2?'estateRoof':'oxidized');
      box(car,'padded bumper seat',-86,.97,657.0,1.17,.45,.27,'estateDark');
      cylinder(car,'bumper car current collector',-86,2.64,656.7,.044,3.70,'metal');
      finish(car);bumperCars.push(car.root);
    }
    attractionControl(565,968.8,()=>pierPower[1]?'Drive a bumper car':'Check bumper cars',()=>{
      if(!pierPower[1])return 'Restore the rides circuit at the midway breaker.';
      bumperX=563;bumperZ=986;bumperYaw=0;bumperHits=0;
      boardingTransit={kind:'bumper'};
      return {position:ridePosition(),message:'Steer with the joystick. Bump the other cars.'};
    });
  }
  let theaterStarted=false,theaterAt=0,theaterJack,theaterShutter,stagePropClaimed=false,photoFlash,photoAt=-10;
  const theaterWings=[];
  function buildJokerTheater(g){
    districtBarrier(g,'stage apron with step cutout west',608.1,1002.6,9.12,5.06,.12,1.04,'estateDark');
    districtBarrier(g,'stage apron with step cutout east',619.93,1002.6,9.34,5.06,.12,1.04,'estateDark');
    for(let j=0;j<8;j++){
      const h=.10+(j+1)*1.06/8;
      box(g,'theater service ramp tread',614,h/2,999.96+j*.326,2.30,h,.324,'timber');
    }
    box(g,'theater backstage crossover wood deck',614,.63,1003.90,10,1.06,2.75,'timber');
    theaterShutter=box(g,'mechanical theater stage shutter',614,1.56,1000.20,2.28,2.75,.17,'red',false);
    box(g,'theater backstage dark acoustic wall',614,6.22,1005.90,31.1,4.29,.28,'estateDark');
    box(g,'theater backstage lower black cyclorama',619,2.97,1005.62,20.46,4.04,.10,'estateDark');
    for(const x of [612.1,615.9])beam(g,'theater scenic backdrop frame',[x,1.18,1005.49],[x,5.44,1005.49],.11,.13,'brass');
    for(const side of [-1,1]){
      const x=614+side*5.40;
      const p=[],ix=[];
      for(let i=0;i<=28;i++){
        const t=i/28,fu=x+side*t*3.02;
        for(let j=0;j<=7;j++){
          const h=j/7,dr=side*(.66*Math.sin(h*Math.PI*.93)*(1-t)**2);
          const [wx,wz]=toWorld(fu+dr,999.85+Math.cos(t*52+h*1.7)*(.21+.12*(1-h))-.12*Math.sin(h*Math.PI));
          p.push(wx,.48+4.62*h+.15*Math.cos(t*15)*(1-h)**4,wz);
          if(i&&j){const a=i*8+j,b=a-8;ix.push(a,a-1,b,b,a-1,b-1);}
        }
      }
      const cloth=organicMesh('Sculpted pleated heavy burgundy theater drape',p,ix,'canvas',g.root);
      cloth.material=twoSidedFinish('canvas');
      beam(g,'tarnished stage curtain tie',[x+side*.57,2.26,999.57],[x+side*2.4,2.41,999.57],.053,.06,'brass');
      const wing=group('Rotating scenery flat',g.root);
      const [wx,wz]=toWorld(x,1001.26);
      box(wing,'painted reversible scenery wing',-86,2.72,657.4,3.22,3.27,.18,'estateRoof');
      for(let j=0;j<4;j++){
        const a=-87.2+j*.77,m=box(wing,'scenery harlequin diamond',a,2.84,657.24,.43,.52,.14,j%2?'brass':'oxidized');
        m.rotation.z=Math.PI*.25;
      }
      finish(wing);wing.root.position.set(wx,0,wz);theaterWings.push(wing.root);
    }
    waterfrontArc(g,'cast theater proscenium',614,3.55,999.68,7.25,2.05,.29,.39,'brass');
    for(let i=0;i<19;i++){
      const a=i*Math.PI/18;
      lightBulb(g,'theater proscenium incandescent bulb',614+7.25*Math.cos(a),3.55+2.05*Math.sin(a),999.45,.15,'windowWarm');
    }
    const jack=group('Sculpted clockwork jack-in-the-box',g.root);
    const [jx,jz]=toWorld(614,1004.82);
    const profile=[[0,0],[.46,.06],[.71,.22],[.89,.57],[.98,.97],[.80,1.30],[.48,1.47],[0,1.51]];
    latheProp(jack,'sculpted jester bust',-86,2.08,657.4,profile,'cream',1.35,.74);
    for(const side of [-1,1]){
      const point=k=>[-86+side*(.24+k*.20),3.28+Math.sin(k*.46)*.69,657.4-.10-k*.035];
      for(let k=0;k<7;k++)beam(jack,'curled jester horn',point(k),point(k+1),.39-k*.037,.38-k*.034,side<0?'oxidized':'red');
      lightBulb(jack,'clockwork cap bell',...point(7),.28,'brass');
      const eye=lightBulb(jack,'jack rising amber eye',-86+side*.36,2.97,656.73,.31,'windowWarm');
      eye.scaling.y=.66;
    }
    const mouth=lightBulb(jack,'jack red enamel lower lip',-86,2.58,656.73,.62,'red');
    mouth.scaling.set(1.48,.42,.40);
    for(let j=0;j<6;j++)box(jack,'jack enamel teeth',-86+(j-2.5)*.12,2.66,656.58,.107,.10,.058,'white');
    for(let j=0;j<48;j++){
      const point=k=>[-86+.46*Math.cos(k*.55),.34+k*.037,657.4+.46*Math.sin(k*.55)];
      beam(jack,'continuous articulated brass spring',point(j),point(j+1),.088,.088,'brass');
    }
    finish(jack);jack.root.position.set(jx,-.65,jz);theaterJack=jack.root;
    districtBarrier(g,'clockwork base cabinet',614,1004.93,3.15,.65,1.16,.53,'estateRoof');
    for(const x of [611.95,616.05])latheProp(g,'backstage drive pulley',x,1.16,1004.9,[[.28,0],[.30,.11],[.24,.25],[.31,.33]],'brass');
    cylinder(g,'theater master lever post',614,.59,996.65,.29,1.05,'oxidized');
    beam(g,'theater master lever crank',[614,1.05,996.65],[614.36,1.49,996.65],.11,.12,'brass');
    lightBulb(g,'theater padded lever grip',614.36,1.49,996.65,.21,'red');
    sign(g,'PUNCHLINE',614,1.12,996.46,1.08,.19,'north','#ffe7b3','post');
    attractionControl(614,995.82,()=>theaterStarted?'Replay the stage trick':'Pull the theater lever',()=>{
      theaterStarted=true;theaterAt=attractionClock;
      return 'The scenery turns and the backstage passage opens.';
    });
    const caseLid=box(g,'hinged backstage prop drawer',611.62,1.72,1004.49,.97,.67,.15,'brass',false);
    box(g,'backstage stage-prop drawer cabinet',611.62,1.48,1004.68,1.05,.65,.39,'estateRoof');
    sign(g,'STAGE PROPS',611.62,2.20,1004.47,1.79,.27,'north','#ffe5a1');
    attractionControl(611.8,1003.87,()=>theaterStarted&&!stagePropClaimed?'Open the backstage prop drawer':null,()=>{
      stagePropClaimed=true;
      caseLid.rotation.x=-1.17;caseLid.position.y=1.44;
      return 'Prop found · A brass wind-up jester.';
    },1.10,1.16);
    attractionControl(615.64,1003.69,()=>theaterStarted?'Inspect the clockwork drive':null,
      ()=>'The jack runs on a counterweight under the stage. You can hear it winding down.',1.12,1.16);
  }
  function buildDockDistrict(g){
    for(const side of [-1,1]){
      const x=592+side*44;
      for(let z=947;z<1036;z+=8){
        beam(g,'diagonal intertidal pier bracing',[x,-.49,z],[x,-2.23,z+5],.24,.24,'timber');
        beam(g,'opposing intertidal pier bracing',[x,-2.23,z],[x,-.49,z+5],.18,.18,'timber');
        latheProp(g,'turned mooring bollard with flared cap',x,.09,z,[[.27,0],[.24,.10],[.12,.15],[.12,.49],[.21,.52],[.22,.61],[.15,.68],[0,.69]],'metal');
      }
    }
    for(const [x,z] of [[548.2,962],[635.5,975],[548.2,1005]]){
      for(const dx of [-.33,.33])beam(g,'steel tide ladder upright',[x+dx,-1.83,z],[x+dx,1.17,z],.09,.09,'brass');
      for(let j=0;j<9;j++)beam(g,'steel tide ladder rung',[x-.30,-1.76+j*.32,z],[x+.30,-1.76+j*.32,z],.079,.079,'brass');
    }
    const areas=[[590,967.5,22,8],[591,988,24,10],[600,1016.4,31,12]];
    for(const [x,z,w,d] of areas){
      box(g,'midway gathering court',x,.131,z,w,.026,d,'cobbles');
      for(const side of [-1,1])box(g,'flush brass court edge',x+side*(w/2-.12),.15,z,.10,.016,d,'brass');
    }
    for(const [x,z,tag] of [[583.1,954.8,'TICKETS & TOKENS'],[597.5,956.1,'CARNIVAL MAP'],[602.9,974.8,'LOST & FOUND'],[579,1006,'PHOTO BOOTH'],[629,1013,'WHEEL SOUVENIRS']]){
      if(tag==='TICKETS & TOKENS'||tag==='CARNIVAL MAP'){
        placeWaterfrontSculpt(g,tag==='CARNIVAL MAP'?35:36,x,.10,z+.38,4.13,Math.PI,4.31,2.20);
        districtObstacles.push({u:x-2.09,v:z-.69,w:4.18,d:2.16,bottom:.10,top:4.23});
        sign(g,tag,x,3.99,z-.78,2.52,.29,'north','#ffe6a5');
        for(const side of [-1,1])lightBulb(g,'entrance booth amber light',x+side*1.83,2.91,z-.85,.19,'windowWarm');
        box(g,'counter lamp light on entry deck',x,.121,z-1.42,4.0,.014,3.2,'lightPatch');
        continue;
      }
      districtBarrier(g,'boardwalk booth timber counter',x,z+.99,4.13,1.0,.1,1.16,'timber');
      box(g,'boardwalk kiosk dressed wall',x,1.65,z+1.63,4.24,3.10,.36,materials.harborBlocks?'harborBlocks':'estateRoof');
      for(const side of [-1,1]){
        beam(g,'carved kiosk brass support',[x+side*2.02,.12,z-.47],[x+side*2.02,3.44,z-.47],.16,.16,'brass');
        beam(g,'kiosk eave scroll brace',[x+side*2.02,2.68,z-.47],[x+side*2.02,3.35,z-1.09],.12,.12,'oxidized');
        const a=box(g,'bent tin kiosk canopy',x+side*1.12,3.59,z+.12,2.43,.16,3.70,side>0?'oxidized':'estateRoof');
        a.rotation.z=side*.21;
      }
      sign(g,tag,x,3.13,z-1.32,3.91,.35,'north','#ffe3a9','post');
      for(let j=0;j<7;j++)lightBulb(g,'kiosk under-eave carnival globe',x+(j-3)*.55,2.87,z-1.15,.14,'windowWarm');
    }
    for(const side of [-1,1]){
      const x=590+side*5.25;
      const awning=box(g,'striped canvas midway arcade edge',x,3.83,962,3.25,.18,6.35,'estateRoof');
      awning.rotation.z=-side*.07;
      for(let i=0;i<6;i++){
        box(g,'stitched arcade canvas stripe',x,3.94,959.5+i*.98,3.19,.056,.33,i%2?'oxidized':'red').rotation.z=-side*.07;
        lightBulb(g,'caged arcade sconce',x-side*1.45,3.67,959.55+i*.98,.16,'windowWarm');
      }
      for(const z of [959.0,965.1])cylinder(g,'cast arcade iron upright',x+side*.91,1.94,z,.14,3.68,'brass');
    }
    attractionControl(598.2,955.65,'Read the Laughing Pier directory',()=>
      'Midway games near the entrance. Bumper cars to the west. Funhouse ahead on the east. Last Laugh Wheel at the end.');
    const [fx,fz]=toWorld(579,1005.54);
    photoFlash=new B.PointLight('Momentary photo booth flash',new B.Vector3(fx,2.14,fz),scene);
    photoFlash.parent=g.root;photoFlash.diffuse.set(.86,.93,1);photoFlash.range=8;photoFlash.setEnabled(false);
    attractionControl(579,1004.7,'Try the photo booth',()=>{
      photoAt=attractionClock;
      return afterHours.lit?'A grinning silhouette appears in the picture.':'Your picture catches the Ferris wheel behind you.';
    });
    for(const [i,[x,z,yaw]] of [[585.3,968.2,.47],[596.9,989.2,-.65],[601,1025,.79],[626,1030,-.78]].entries()){
      latheProp(g,'cast metal boardwalk planter',x,.10,z,[[.57,0],[.64,.12],[.70,.61],[.74,.71],[.71,.77],[.62,.76]],'oxidized');
      cylinder(g,'boardwalk planter earth',x,.818,z,1.26,.045,'loam');
      districtObstacles.push({u:x-.60,v:z-.60,w:1.2,d:1.2,bottom:.1,top:.86});
      placeWaterfrontSculpt(g,i%2?41:43,x,.83,z,1.10,yaw);
    }
    for(const [x,z] of [[578.4,958],[600.8,967],[579.2,984],[575,1017],[633,1023],[598,1033]]){
      latheProp(g,'textured cast iron waste bin',x,.11,z,[[.42,0],[.49,.12],[.46,.64],[.51,.73],[.46,.79],[.30,.82]],'oxidized');
      bench(g,x+1.1,z+1.25,590,z+1.25,.10);
    }
    for(const [x,z,face] of [[595,972,'south'],[585,1009,'north'],[606,1010,'north']]){
      sign(g,'WHEEL · FUNHOUSE',x,2.44,z,3.24,.33,face,'#ffe6a1','post');
    }
    for(const x of [552,557,628,632.5]){
      const z=x<570?1018.5:1001.2;
      for(let i=0;i<3;i++){
        const crate=box(g,'routed-edge boardwalk freight crate',x+(i%2)*.91,.44+Math.floor(i/2)*.62,z+(i%2)*.21,.88,.68,.76,'timber');
        crate.rotation.y=i*.21;
        beam(g,'painted wood crate strap',[x+(i%2)*.91-.37,.20+Math.floor(i/2)*.62,z-.39+(i%2)*.21],
          [x+(i%2)*.91+.33,.70+Math.floor(i/2)*.62,z-.39+(i%2)*.21],.07,.08,'zinc');
      }
    }
    for(const [x,z] of [[561.8,1006],[566.3,1016.7],[632.3,1027.0]]){
      const y=.77;
      cylinder(g,'cast iron fishing-picnic table stem',x,.43,z,.35,.67,'oxidized');
      latheProp(g,'turned round boardwalk table',x,y,z,[[0,0],[.95,0],[1.05,.05],[1.04,.15],[0,.15]],'timber');
      for(let j=0;j<3;j++){
        const a=j*Math.PI*2/3;
        latheProp(g,'round boardwalk stool',x+1.40*Math.cos(a),.10,z+1.4*Math.sin(a),[[.26,0],[.16,.10],[.18,.37],[.36,.39],[.38,.46],[0,.46]],'oxidized');
      }
    }
  }
  function buildFunhouse(g){
    box(g,'worn dark funhouse timber floor',614,.12,994.5,31,.05,22.8,'timber');
    const aisle=[[612.37,983.3],[615.63,983.3],[615.85,989.5],[616.24,995.7],[615.08,999.66],[612.92,999.66],[611.77,995.7],[612.23,989.5]];
    surface(g,'threadbare red theater aisle',aisle,.154,'canvas');
    for(const side of [-1,1])for(const z of [990.4,993.6,997.2]){
      const x=614+side*12.23;
      latheProp(g,'art deco wall-light backplate spindle',x,1.20,z,[[.23,0],[.15,.12],[.14,.51],[.19,.55]],'brass');
      latheProp(g,'ribbed amber wall light',x,1.72,z,[[.23,0],[.26,.20],[.19,.32],[.11,.34],[0,.35]],'windowWarm');
    }
    for(const x of [598.7,629.3])districtBarrier(g,'funhouse painted outer wall',x,994.5,.30,22.8,.12,4.1,'estateRoof');
    districtBarrier(g,'funhouse rear wall west section',602.45,1005.8,7.3,.32,.12,4.1,'oxidized');
    districtBarrier(g,'funhouse rear wall east section',618.94,1005.8,20.42,.32,.12,4.1,'oxidized');
    for(const side of [-1,1]){
      const x=614+side*8.85;
      districtBarrier(g,'funhouse recessed street facade',x,982.98,11.25,.46,.12,4.66,'estateRoof');
      box(g,'funhouse tin mansard eave',614+side*7.72,6.57,994.1,16.2,.23,23,'estateRoof').rotation.z=side*.196;
      box(g,'funhouse dark plaster sidewall cap',614+side*15.1,5.15,994.4,.30,2.14,22.8,'estateRoof');
      for(const z of [984.7,986.2,987.7]){
        const u=614+side*(2.55+.16*(z-984));
        districtBarrier(g,'mirror alley structural frame',u,z,.22,1.50,.12,3.39,'blueSteel');
        const m=box(g,'handwarped mercury mirror',u-side*.14,1.92,z,.062,2.80,1.24,'tin',false);
        m.rotation.y=side*.12*Math.sin(z);
        for(const y of [.53,3.34])box(g,'mirror panel gilt frame',u,y,z,.28,.14,1.57,'brass');
      }
      beam(g,'underlit alley cove',[614+side*2.58,3.42,983.6],[614+side*3.27,3.42,988.5],.10,.10,'windowWarm');
      for(const z of [989.9,993.6,997.7]){
        districtBarrier(g,'carved velvet theater booth',614+side*10.6,z,2.5,1.32,.13,.91,'estateDark');
        box(g,'red velvet booth cushion',614+side*10.6,.62,z,2.46,.21,1.30,'red');
      }
    }
    buildJokerTheater(g);
    for(const x of [599.0,605,623,629]){
      box(g,'funhouse striped facade pilaster',x,2.47,982.84,.83,4.76,.58,'oxidized');
      for(let n=0;n<7;n++)box(g,'purple inset carnival pilaster stripe',x,.43+n*.62,982.53,.85,.26,.09,'estateRoof');
    }
    for(const x of [604,624]){
      box(g,'oversized playing card facade backing',x,4.98,982.75,3.35,3.48,.20,'cream').rotation.z=x<610?.22:-.2;
      sign(g,x<610?'JOKER':'WILD',x,5.12,982.60,2.72,.56,'north','#e7de80');
    }
    sign(g,'JOKER’S HOUSE OF LAUGHS',614,4.27,982.75,14.6,.67,'north','#eeff9b');
    prizeDoor=box(g,'midway prize cabinet illuminated shutter',624,1.08,1004.3,2.95,1.89,.13,'oxidized',false);
    attractionControl(624,1002.85,()=>pierReady()&&pierTargets.every(Boolean)?'Open Joker’s prize cabinet':'Check the prize cabinet',()=>{
      if(!pierReady()||!pierTargets.every(Boolean))return 'Restore all three circuits and knock down all three midway targets.';
      if(prizeClaimed)return 'You already won Joker’s Golden Grin.';
      prizeClaimed=true;prizeDoor.position.y=2.48;
      return 'Prize won · Joker’s Golden Grin';
    });
  }
  function buildPierWheel(g){
    const {u,v,radius:r,height:h,bay}=quayWheel;
    for(const side of [-1,1])for(const offset of [-3.1,3.1]){
      const foot=u+side*10.4,z=v+offset;
      districtBarrier(g,'cast stone wheel abutment',foot,z,2.06,1.92,.10,.76,'limestone');
      beam(g,'tapered wheel A-frame channel',[foot,.8,z],[u,h,z],.58,.66,'oxidized');
      beam(g,'cross braced wheel tower flange',[foot,.82,z],[u,h,z],.73,.14,'brass');
      beam(g,'lower tower cross-brace',[foot,.88,z],[u+side*4.0,h*.60,v-offset],.22,.27,'blueSteel');
    }
    beam(g,'wheel through axle',[u,h,v-3.6],[u,h,v+3.6],1.24,1.24,'metal');
    wheelRotor=group('Last Laugh Wheel · rotating crown',g.root);
    const center=657.4;
    for(let i=0;i<72;i++){
      const a=i*Math.PI/36,b=(i+1)*Math.PI/36;
      const point=(angle,rad,depth)=>[-86+rad*Math.cos(angle),rad*Math.sin(angle),center+depth];
      for(const face of [-1,1]){
        beam(wheelRotor,'riveted outer wheel hoop',point(a,r,face*1.27),point(b,r,face*1.27),.18,.21,'oxidized');
        beam(wheelRotor,'chasing brass marquee rim',point(a,r-.45,face*1.40),point(b,r-.45,face*1.40),.105,.12,i%6<3?'windowWarm':'green');
        if(i%3===0)beam(wheelRotor,'diamond truss in wheel rim',point(a,r,face*1.27),point(b+Math.PI/18,r-.45,-face*1.27),.09,.11,'brass');
        if(i%6===0){
          wheelChase.push(lightBulb(wheelRotor,'Last Laugh Wheel chase lamp',...point(a,r-.15,face*1.48),.28,'windowWarm',true));
          beam(wheelRotor,'wheel double spoke',[-86,0,center+face*.46],point(a,r-.16,face*1.27),.125,.15,i%12?'brass':'blueSteel');
          beam(wheelRotor,'wheel hub rosette',point(a,4.9,face*.72),point(a+Math.PI/6,4.9,face*.72),.21,.23,'windowWarm');
        }
      }
    }
    finish(wheelRotor);
    const [x,z]=toWorld(u,v);
    wheelRotor.root.position.set(x,h,z);
    for(const side of [-1,1]){
      const badge=cylinder(g,'scalloped amber wheel hub',u,h,v+side*3.73,3.45,.34,'windowWarm');
      badge.rotation.x=Math.PI/2;
      sign(g,'HA!',u,h,v+side*3.96,2.5,1.0,side<0?'north':'south','#ffe6a0','post');
    }
    for(let i=0;i<12;i++){
      const cab=group('Upright Last Laugh Wheel gondola '+i,g.root);
      const trim=i%2?'estateRoof':'oxidized';
      latheProp(cab,'rolled gondola tin shell',-86,-.71,center,[[0,0],[.67,0],[1.01,.11],[1.20,.25],[1.27,.57],[1.24,.67]],trim,1,.81);
      box(cab,'gondola interior floor',-86,-.57,center,1.9,.10,1.45,'timber');
      box(cab,'gondola curved rear bench',-86,-.32,center+.51,1.7,.21,.43,'red');
      for(const side of [-1,1]){
        beam(cab,'gondola curved canopy stay',[-86+side*.99,-.54,center+.57],[-86+side*.80,1.14,center+.53],.073,.073,'brass');
        beam(cab,'gondola entry canopy stay',[-86+side*.99,-.54,center-.57],[-86+side*.80,1.14,center-.53],.073,.073,'brass');
      }
      latheProp(cab,'domed gondola canvas hood',-86,1.03,center,[[1.25,0],[1.25,.09],[.99,.24],[.59,.35],[0,.42]],trim,1,.83);
      lightBulb(cab,'wheel cabin amber lamp',-86,.88,center,.22,'windowWarm');
      finish(cab);
      const a=wheelAngle+i*Math.PI/6,[cx,cz]=toWorld(u+r*Math.cos(a),v);
      cab.root.position.set(cx,h+r*Math.sin(a),cz);
      wheelCabins.push(cab.root);
    }
    box(g,'flush Ferris wheel timber loading platform',u,.095,v-2.8,12,.035,7.6,'limestone');
    for(const side of [-1,1]){
      const x=u+side*4.7;
      districtBarrier(g,'wheel station brick half wall',x,bay+.8,.34,4.8,.10,.88,'brownstone');
      cylinder(g,'wheel station cast iron post',x,1.96,bay,.31,3.7,'oxidized');
      lightBulb(g,'wheel station lantern',x,3.9,bay,.34,'windowWarm');
    }
    waterfrontArc(g,'brass wheel boarding arch',u,2.7,bay,4.7,1.72,.18,.27,'brass');
    sign(g,'THE LAST LAUGH WHEEL',u,3.07,bay-.19,8.6,.56,'north','#fff3ad');
    attractionControl(u,bay,()=>pierReady()?'Board the Last Laugh Wheel':'Check wheel controls',()=>{
      if(!pierReady())return 'Restore the three Laughing Pier circuits first.';
      let slot=0;
      for(let i=1;i<12;i++)if(Math.sin(wheelAngle+i*Math.PI/6)<Math.sin(wheelAngle+slot*Math.PI/6))slot=i;
      wheelAngle=-Math.PI/2-slot*Math.PI/6;
      boardingTransit={kind:'wheel',slot,travel:0,docked:false};
      return {position:ridePosition(),message:'One full loop. The wheel stops at the platform so you can step off.'};
    });
  }

  function updateAttractions(dt,u,v){
    attractionClock+=dt;
    updateJokerTakeover(dt,u,v);
    if(photoFlash){
      const age=attractionClock-photoAt,flash=age<.38&&Math.hypot(u-579,v-1005)<12;
      if(photoFlash.isEnabled(false)!==flash)photoFlash.setEnabled(flash);
      if(flash)photoFlash.intensity=3.7*Math.exp(-12*age);
    }
    for(const lamp of pierLamps){const on=!!(pierPower[0]||afterHours.lit);if(lamp.isEnabled(false)!==on)lamp.setEnabled(on);}
    if(signalProjector&&Math.hypot(u-663,v-914)<75)
      signalProjector.root.rotation.y+=((-.28+(signalDials[2]-signalDials[0])*.036)-signalProjector.root.rotation.y)*Math.min(1,dt*4);
    if(waterLift&&Math.hypot(u-550,v-923)<140)waterLift.position.y+=((waterRaised?.19:-.12)-waterLift.position.y)*Math.min(1,dt*2.3);
    if(!boardingTransit&&Math.hypot(u-590,v-990)>235)return;
    if(theaterStarted&&theaterJack){
      const progress=ecl((attractionClock-theaterAt)/2.5,0,1);
      const eased=progress*progress*(3-2*progress);
      theaterJack.position.y=-.65+1.8*eased+Math.sin(progress*Math.PI*4)*.35*progress*(1-progress);
      theaterShutter.position.y=1.56-3.15*eased;
      theaterShutter.setEnabled(progress<.99);
      for(const [i,wing] of theaterWings.entries())wing.rotation.y=(i===0?1:-1)*2.67*eased;
    }
    if(clockworkGrin)clockworkGrin.root.rotation.z=afterHours.lit?.15*Math.sin(attractionClock*2.8):.018*Math.sin(attractionClock*1.05);
    if(afterHours.lit){
      const chase=Math.floor(attractionClock*11);
      for(let i=0;i<midwayBeacons.length;i++)midwayBeacons[i].setEnabled((chase+i)%6!==0);
    }else for(const beacon of midwayBeacons)if(!beacon.isEnabled(false))beacon.setEnabled(true);
    if(boardingTransit?.kind==='wheel'){
      const ride=boardingTransit;
      const step=Math.min(dt*.30,2*Math.PI-ride.travel);
      wheelAngle+=step;ride.travel+=step;
      ride.docked=ride.travel>=2*Math.PI-1e-5;
    }else if(pierReady())wheelAngle=(wheelAngle+dt*.12)%(Math.PI*2);
    if(wheelRotor){
      const chase=Math.floor(attractionClock*7);
      for(const [i,lamp] of wheelChase.entries()){
        const key=afterHours.lit?(i%4<2?'green':'red'):'windowWarm';
        lamp.material=materials[key];
        lamp.setEnabled(!pierReady()||(Math.floor(i/2)-chase)%5!==0);
      }
      wheelRotor.root.rotation.z=-wheelAngle;
      for(let i=0;i<wheelCabins.length;i++){
        const a=wheelAngle+i*Math.PI/6,[x,z]=toWorld(quayWheel.u+quayWheel.radius*Math.cos(a),quayWheel.v);
        wheelCabins[i].position.set(x,quayWheel.height+quayWheel.radius*Math.sin(a),z);
      }
    }
    for(const [i,o] of pierTargetMeshes.entries()){
      const [x]=toWorld(o.x+Math.sin(attractionClock*1.85+i)*.66,0);
      o.target.position.x=x;
    }
    if(strengthSlider){
      const age=attractionClock-bellTime;
      strengthSlider.position.y=age<1.1?1+.048*bellAward:1+4.8*(.5+.5*Math.sin(attractionClock*3.4));
      strengthBell.rotation.z=age<1.1&&bellAward>=91?Math.sin(age*32)*(.30-age*.235):0;
    }
    bumperContact=Math.max(0,bumperContact-dt);
    for(let i=0;i<bumperCars.length;i++){
      const t=attractionClock*(.77+i*.084)+i*1.39;
      const x=i===0?bumperX:565+(5.5+i*.9)*Math.cos(t),z=i===0?bumperZ:984+(6+i*.61)*Math.sin(t*1.13);
      const [wx,wz]=toWorld(x,z);
      bumperCars[i].position.set(wx,.14,wz);
      bumperCars[i].rotation.y=i===0?bumperYaw:t+1.6;
      if(i&&boardingTransit?.kind==='bumper'&&bumperContact===0&&Math.hypot(x-bumperX,z-bumperZ)<1.78){
        bumperHits++;bumperContact=.65;
        bumperX=ecl(bumperX+(bumperX-x)*.54,552,578);
        bumperZ=ecl(bumperZ+(bumperZ-z)*.54,972,996);
      }
    }
  }

  const afterHours={presence:0,announcedAt:-1000,until:0,opened:false,claimed:false,notice:null,door:null,lit:false};
  const jokeSequence=[2,1,3];
  const jokerButtons=['Heart','Spade','Joker','Diamond'];
  let jokerProgress=0,jokerColors=null,pierOriginalMaterials=[];
  const gothamCrows=[];
  const crowPerches=[
    [586,951,7.86],[590,1028,1.38],[603,989,5.34],
    [546,912,9.73],[562,935,6.18],
    [421,345.8,11.53],[392,342.9,8.04],
    [874,796,.81],[899,792,4.18],
    [1055,492,12.8],[1104,572,12.8]
  ];
  function setPierTakeover(t){
    afterHours.opened=true;
    afterHours.announcedAt=t;
    afterHours.until=t+34;
    afterHours.notice='Joker on the loudspeaker · “Why did the clown cross the pier? To get to the punchline.”';
    afterHours.door.setEnabled(false);
  }
  function checkJokerSwitch(i){
    if(afterHours.claimed)return 'The punchline cabinet is already open.';
    if(i!==jokeSequence[jokerProgress]){
      jokerProgress=i===jokeSequence[0]?1:0;
      return 'Wrong punchline · look at the painted cards on the back wall.';
    }
    if(++jokerProgress<jokeSequence.length)return 'Good setup · '+jokerProgress+'/3 cards';
    afterHours.claimed=true;
    jokerPrizeLid.position.y=2.46;
    return 'Prize found · Joker’s Rigged Deck';
  }
  let jokerPrizeLid;
  function buildJokerAnnex(g){
    const x=607,z=1011;
    box(g,'after-hours bonus room stage',x,.13,z,15.8,.067,8.9,'cobbles');
    for(const u of [599.1,614.8])districtBarrier(g,'after-hours room side wall',u,z-.43,.26,9.77,.13,3.7,'estateRoof');
    districtBarrier(g,'after-hours room back wall',x,1015.38,15.8,.27,.13,3.7,'oxidized');
    box(g,'after-hours striped room roof',x,4.0,z,16.1,.24,9.1,'estateRoof');
    afterHours.door=box(g,'secret Joker backstage shutter',607,1.99,1005.81,3.14,3.68,.25,'estateRoof',false);
    sign(g,'JOKER’S AFTER HOURS',607,3.92,1005.59,6.78,.42,'north','#d4ffa0');
    sign(g,'THE JOKER STOLE A SPADE AND HID A DIAMOND',607,3.02,1015.18,13.4,.43,'north','#f4cca9');
    for(const [i,label] of jokerButtons.entries()){
      const u=602.2+i*3.11;
      districtBarrier(g,'oversized card switch base',u,1013.22,.85,.82,.12,1.02,'metal');
      box(g,'card suit illuminated push button',u,1.21,1013.22,.33,.17,.29,i%2?'windowWarm':'green');
      sign(g,label.toUpperCase(),u,1.66,1013.02,2.4,.33,'north','#deed9f');
      attractionControl(u,1012.23,()=>afterHours.opened?'Press '+label:null,()=>checkJokerSwitch(i),1.12);
    }
    box(g,'Joker deck prize cabinet',607,.75,1008.6,2.48,1.29,.53,'oxidized');
    jokerPrizeLid=box(g,'Joker deck prize cabinet shutter',607,.83,1008.91,2.31,1.24,.085,'estateRoof',false);
    attractionControl(594.4,958.1,()=>afterHours.opened?'Replay Joker takeover':null,()=>{
      setPierTakeover(attractionClock);
      return 'Joker’s back on the air · the funhouse annex is open.';
    });
    sign(g,'AFTER HOURS BROADCAST',594.4,2.14,957.5,3.8,.34,'south','#ffd3a8','post');
    jokerColors=['#d974ff','#a5fd57'].map((hex,i)=>{
      const mat=new B.StandardMaterial('Joker takeover bulb '+i,scene);
      mat.diffuseColor=B.Color3.FromHexString(hex);mat.emissiveColor=mat.diffuseColor.scale(.84);
      return mat;
    });
    pierOriginalMaterials=pierLamps.map(lamp=>lamp.material);
  }
  function updateJokerTakeover(dt,u,v){
    const onPier=isLaughingPier(harborDeckAt(u,v));
    if(onPier){
      afterHours.presence+=dt;
      if(afterHours.presence>=16&&attractionClock-afterHours.announcedAt>=135){
        afterHours.presence=0;setPierTakeover(attractionClock);
      }
    }else afterHours.presence=0;
    const live=attractionClock<afterHours.until;
    if(live===afterHours.lit)return;
    afterHours.lit=live;
    for(const [i,lamp] of midwayBeacons.entries())lamp.material=live?jokerColors[(i+1)%2]:materials.windowWarm;
    for(const [i,lamp] of pierLamps.entries())lamp.material=live?jokerColors[i%2]:pierOriginalMaterials[i];
  }
  function buildCrows(){
    for(const [i,at] of crowPerches.entries()){
      const g=group('Gotham crow '+(i+1));
      const body=add(g,B.MeshBuilder.CreateSphere('crow black feather body',{diameter:1,segments:6},scene),-86,.23,657.4,'dark');
      body.scaling.set(.28,.27,.46);
      const head=add(g,B.MeshBuilder.CreateSphere('crow rounded head',{diameter:.20,segments:6},scene),-86,.34,657.58,'metal');
      head.scaling.z=1.13;
      const beak=cylinder(g,'crow tapered bill',-86,.33,657.72,.101,.16,'dark',.024);
      beak.rotation.x=Math.PI/2;
      box(g,'crow fan tail',-86,.18,657.12,.202,.052,.267,'dark');
      for(const side of [-1,1]){
        box(g,'crow perched leg',-86+side*.074,.074,657.42,.025,.15,.034,'metal');
        box(g,'crow pale eye glint',-86+side*.092,.36,657.60,.018,.023,.027,'silver');
      }
      finish(g);
      const wings=[-1,1].map(side=>{
        const h=group('crow wing hinge',g.root);
        h.root.position.y=.27;
        const p=[0,0,.14, .22*side,.008,.15, .53*side,-.03,.01, .49*side,-.01,-.172,
          .33*side,0,-.23, .11*side,0,-.16];
        const wing=organicMesh('crow flight feathers',p,[0,1,2,0,2,3,0,3,4,0,4,5,0,2,1,0,3,2,0,4,3,0,5,4],'dark',h.root);
        wing.isPickable=false;return h.root;
      });
      g.root.setEnabled(false);
      gothamCrows.push({root:g.root,at,wings,flight:0,away:false,turn:i*2.399});
    }
  }
  function animateCrows(dt,u,v,t){
    for(const bird of gothamCrows){
      const [x,z,h]=bird.at,near=Math.hypot(u-x,v-z),show=near<104;
      if(bird.root.isEnabled(false)!==show)bird.root.setEnabled(show);
      if(!show){bird.flight=0;bird.away=false;continue;}
      if(near<6.8&&!bird.away){bird.flight=.001;bird.away=true;}
      if(near>12&&bird.flight===0)bird.away=false;
      const f=bird.flight;
      if(f){
        const p=f/6,curve=p*Math.PI*2+bird.turn;
        const radius=8*Math.sin(p*Math.PI)**.75;
        const [wx,wz]=toWorld(x+Math.cos(curve)*radius,z+Math.sin(curve)*radius);
        bird.root.position.set(wx,h+4.3*Math.sin(p*Math.PI),wz);
        bird.root.rotation.y=-curve;
        bird.wings.forEach((w,i)=>{w.rotation.z=(i===0?-1:1)*Math.sin(f*24)*.80;});
        bird.flight=f+dt>=6?0:f+dt;
      }else{
        const [wx,wz]=toWorld(x,z);
        bird.root.position.set(wx,h,wz);
        bird.root.rotation.y=bird.turn+.14*Math.sin(t*1.1+bird.turn);
        bird.wings.forEach((w,i)=>{w.rotation.z=(i===0?1:-1)*1.23;});
      }
    }
  }

  const midwayBeacons=[];
  let clockworkGrin;
  function waterfrontPathAt(u,v,width=3.3){
    return waterfrontWalk.some(([a,b])=>distance(u,v,a,b)<width);
  }
  function waterfrontArc(g,name,u,y,v,rx,ry,width,depth,material){
    for(let i=0;i<20;i++){
      const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
      beam(g,name,[u+rx*Math.cos(a),y+ry*Math.sin(a),v],[u+rx*Math.cos(b),y+ry*Math.sin(b),v],
        width,depth,material);
    }
  }
  function lightBulb(g,name,u,y,v,size,key,dynamic=false){
    return add(g,B.MeshBuilder.CreateSphere(name,{diameter:size,segments:6},scene),u,y,v,key,!dynamic);
  }
  function* buildSouthQuayPromenade(g){
    const p=[],ix=[];
    for(const [a,b] of waterfrontWalk){
      yield;
      const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n=Math.ceil(l/1.5);
      const at=(j,offset,y)=>[a[0]+dx*j/n-dz*offset/l,y,a[1]+dz*j/n+dx*offset/l];
      for(let j=0;j<n;j++){
        const uv=at(j+.5,0,0);
        if(streetEdge(uv[0],uv[2])<1.9)continue;
        const h=harborDeckAt(uv[0],uv[2])===laughingPier?.137:.032;
        const first=p.length/3;
        for(const [k,off] of [[j,-2.7],[j+1,-2.7],[j+1,2.7],[j,2.7]]){
          const [u,y,v]=at(k,off,h),[x,z]=toWorld(u,v);
          p.push(x,y,z);
        }
        ix.push(first,first+1,first+2,first,first+2,first+3);
      }
    }
    const trail=organicMesh('South Quay continuous pedestrian promenade',p,ix,'cobbles',g.root);
    trail.setVerticesData(B.VertexBuffer.UVKind,p.flatMap((x,i)=>i%3===0?[-x/3.8,p[i+2]/3.8]:[]));
    if(trail.getVerticesData(B.VertexBuffer.NormalKind)[1]<0)trail.flipFaces(true);
    for(const [u,v,caption,dir] of [[642,889,'SOUTH QUAY PROMENADE','south'],[596,898,'LAUGHING PIER ↓','north'],
      [555,898,'BOTANICAL CONSERVATORY','north'],[666,898,'GOTHAM SIGNAL YARD','north']]){
      sign(g,caption,u,2.68,v,5.1,.47,dir,'#f3d99a','post');
    }
    for(const [u,v] of [[644.5,893],[615,899.5],[593.3,908],[593.3,925],[585.8,936],[569,896.9]]){
      yield;
      if(streetEdge(u,v)<2||buildings.some(b=>overlap(b,{u:u-.7,v:v-.7,w:1.4,d:1.4},0)))continue;
      cylinder(g,'blackened promenade gaslight column',u,1.74,v,.15,3.42,'metal',.092);
      lightBulb(g,'amber promenade gaslight',u,3.53,v,.32,'windowWarm');
      cylinder(g,'iron lantern roof',u,3.76,v,.44,.19,'oxidized',.12);
      contactShade(g,'promenade lantern pool',u,v,.047,3.6,3.6,.11);
    }
    for(let j=0;j<8;j++){
      yield;
      const b=box(g,'South Quay pedestrian crossing bar',638.9+j*.63,.024,878.23,.32,.018,11.75,'cream');
      b.rotation.y=-.014;
    }
  }
  function marqueeCanvas(c,w,h){
    c.fillStyle='#160f27';c.fillRect(0,0,w,h);
    c.strokeStyle='#a46699';c.lineWidth=12;c.strokeRect(13,13,w-26,h-26);
    c.strokeStyle='#e2b976';c.lineWidth=3;c.strokeRect(24,24,w-48,h-48);
    c.textAlign='center';c.textBaseline='middle';
    c.font='bold 68px Georgia';c.fillStyle='#321742';c.fillText('THE LAUGHING PIER',w/2+3,81);
    c.fillStyle='#ffe2a9';c.fillText('THE LAUGHING PIER',w/2,76);
    c.font='bold 26px Georgia';c.fillStyle='#bbd58b';c.fillText('GOTHAM’S BOARDWALK OF BAD IDEAS',w/2,139);
  }
  function latheProp(g,name,u,y,v,profile,key,sx=1,sz=1){
    const m=B.MeshBuilder.CreateLathe(name,{shape:profile.map(([r,h])=>new B.Vector3(r,h,0)),tessellation:24,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    m.scaling.set(sx,1,sz);
    return add(g,m,u,y,v,key);
  }
  function sculptPetal(g,name,u,y,v,length,width,angle,rise,key){
    const [x,z]=toWorld(u,v),segments=length<.5?4:7;
    g.sculptedLeaves??=new Map();
    if(!g.sculptedLeaves.has(key))g.sculptedLeaves.set(key,{positions:[],indices:[],colors:[]});
    const {positions,indices,colors}=g.sculptedLeaves.get(key),offset=positions.length/3;
    const ca=Math.cos(angle),sa=Math.sin(angle);
    for(let j=0;j<=segments;j++){
      const t=j/segments,l=t*length,w=width*(.04+.96*Math.sin(Math.PI*t)**.73);
      for(const side of [-1,0,1]){
        const d=w*side,h=y+rise*Math.sin(t*2.2)+l*.13-Math.abs(side)*w*.38;
        positions.push(x-ca*l+sa*d,h,z+sa*l+ca*d);
        const tone=.64+.32*t+.13*(1-Math.abs(side))+.12*Math.sin(u*7.12+v*3.71+j*.35);
        colors.push(tone,tone+.027,tone-.029,1);
      }
      if(j)for(let k=0;k<2;k++){
        const a=offset+(j-1)*3+k,b=a+3;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  function carnivalFront(g){
    const logo=paintPanel('Illuminated hand-lettered Laughing Pier fascia',1024,192,marqueeCanvas);
    logo.mat.diffuseTexture.uScale=logo.mat.diffuseTexture.vScale=1;
    logo.mat.diffuseTexture.uOffset=logo.mat.diffuseTexture.vOffset=0;
    const x=590,v=948;
    for(const side of [-1,1]){
      const u=x+side*8.15;
      districtBarrier(g,'carved carnival tower stone plinth',u,v,2.67,2.22,.10,1.20,'limestone');
      cylinder(g,'tapered carnival entrance turret',u,4.36,v,2.2,6.83,'estateRoof',1.52);
      for(let j=0;j<10;j++)cylinder(g,'carnival turret brass course',u,1.19+j*.62,v,2.06-j*.047,.10,'brass');
      cylinder(g,'faceted jester-tower pepperpot roof',u,8.50,v,2.42,2.39,'oxidized',.11);
      lightBulb(g,'entrance tower opal globe',u,9.83,v,.52,'windowWarm');
      box(g,'tourist midway ticket lodge',u+side*3.05,1.47,v+1.25,3.76,2.75,3.39,'brownstone');
      box(g,'striped ticket lodge fascia',u+side*3.05,2.94,v-.51,3.97,.33,.23,'estateRoof');
      box(g,'lit ticket window recess',u+side*3.05,1.72,v-.49,2.52,1.02,.09,'paneShop');
      sign(g,side<0?'MIDWAY':'RIDES',u+side*3.05,2.94,v-.66,3.0,.29,'north','#ffe6bc');
    }
    waterfrontArc(g,'curved brass entrance ribs',x,5.72,v,8.08,3.20,.36,.54,'brass');
    box(g,'arched marquee backing',x,6.37,v,15.7,2.52,.64,'estateRoof');
    box(g,'illuminated Laughing Pier marquee face',x,6.38,v-.345,15.14,2.10,.064,'metal',false).material=logo.mat;
    for(let i=0;i<29;i++){
      const a=i*Math.PI/28;
      midwayBeacons.push(lightBulb(g,'Joker-controlled marquee chasing globe',x+7.9*Math.cos(a),5.68+3.24*Math.sin(a),v-.49,.18,'windowWarm',true));
    }
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const z=955+j*13.8,u=x+side*(j===4?4.75:5.5);
        if(side>0&&j===0)continue; // midway breaker keeps its approach space
        box(g,'midway curb brass inlaid stripe',u,.135,z,1.6,.02,5.4,'brass');
      }
    }
  }
  function buildFunhouseFacade(g){
    const x=614,v=982.74;
    for(const side of [-1,1]){
      const u=x+side*13.1;
      districtBarrier(g,'ribbed Joker funhouse corner turret base',u,v+.5,2.72,2.32,.12,4.49,'estateRoof');
      cylinder(g,'slender Joker funhouse corner finial',u,5.66,v+.5,2.82,2.64,'oxidized',.31);
      lightBulb(g,'corner turret amber beacon',u,7.13,v+.5,.40,'windowWarm');
      for(const h of [1.02,2.19,3.36,4.55])box(g,'brass funhouse turret moulding',u,h,v-.78,2.81,.09,.15,'brass');
      waterfrontArc(g,'recessed fanlight over funhouse side arcade',x+side*7.62,2.62,v+.14,3.25,1.63,.18,.28,'limestone');
      for(let j=0;j<5;j++)box(g,'funhouse vertical fanlight mullion',x+side*7.62+(j-2)*.97,3.07,v+.1,.07,.84,.07,'brass');
    }
    waterfrontArc(g,'Joker grin entrance iron skeleton',x,2.69,v-.28,5.02,2.57,.43,.63,'estateRoof');
    waterfrontArc(g,'Grin marquee illuminated lip',x,2.69,v-.59,5.39,2.78,.15,.22,'red');
    waterfrontArc(g,'deep black mouth vault',x,2.47,v+.10,3.56,2.17,.42,1.45,'estateDark');
    waterfrontArc(g,'deep purple inner cast lip',x,2.65,v-.99,3.88,2.07,.25,.35,'red');
    for(let j=1;j<11;j++){
      const a=j*Math.PI/12,tx=x+3.72*Math.cos(a),y=2.61+2.0*Math.sin(a);
      const tooth=latheProp(g,'cast ivory entrance tooth',tx,y-.49,v-1.00,[[.13,0],[.25,.14],[.27,.46],[.23,.61],[0,.64]],'cream',.85,.60);
      tooth.rotation.z=(a-Math.PI/2)*.52;
    }
    for(let j=0;j<17;j++){
      const a=j*Math.PI/16;
      midwayBeacons.push(lightBulb(g,'funhouse grin arch light',x+5.4*Math.cos(a),2.69+2.79*Math.sin(a),v-.74,.27,j%2?'windowWarm':'green',true));
    }
    for(const side of [-1,1]){
      const u=x+side*5.05;
      box(g,'cast stone funhouse arch foot',u,.46,v-.21,1.00,.72,1.07,'limestone');
      box(g,'purple funhouse entrance jamb',u,1.57,v-.21,.54,2.18,.57,'estateRoof');
    }
    clockworkGrin=group('Clockwork Joker marquee crown',g.root);
    const [gx,gz]=toWorld(x,981.95);
    clockworkGrin.root.position.set(gx,7.48,gz);
    const relief=(name,x,y,z,w,h,d,key)=>{
      const mesh=B.MeshBuilder.CreateSphere(name,{diameter:1,segments:14},scene);
      mesh.scaling.set(w,h,d);
      return add(clockworkGrin,mesh,-86+x,y,657.4+z,key,false);
    };
    relief('cast enamel face',0,0,0,6.4,3.95,1.45,'cream');
    relief('painted pointed chin',0,-1.08,-.22,3.65,2.0,1.42,'cream');
    relief('scarlet clown nose',0,-.08,-.88,.91,.77,.76,'red');
    for(const side of [-1,1]){
      relief('green swept jester hair',side*2.43,.97,-.14,1.46,2.18,1.13,'oxidized').rotation.z=side*.51;
      relief('deep eye mask',side*1.18,.53,-.63,1.6,.69,.48,'estateRoof').rotation.z=side*.18;
      relief('glint in the mask',side*1.12,.52,-.87,.58,.28,.18,'windowWarm');
      beam(clockworkGrin,'jester crown curled spine',[-86+side*.58,1.29,657.4],[-86+side*1.94,2.74,657.4],.63,.49,'oxidized');
      beam(clockworkGrin,'jester crown rolled tip',[-86+side*1.94,2.74,657.4],[-86+side*2.62,2.21,657.4],.45,.38,'estateRoof');
      lightBulb(clockworkGrin,'jester cap brass bell',-86+side*2.62,2.08,657.4,.49,'brass',true);
    }
    relief('scarlet grin surround',0,-.94,-.77,3.92,1.22,.53,'red');
    relief('shadow inside grin',0,-.94,-1.02,3.44,.83,.21,'estateDark');
    for(let i=0;i<9;i++){
      const u=(i-4)*.34;
      box(clockworkGrin,'individual grin tooth',-86+u,-.81+.095*u*u,656.27,.286,.31,.09,'cream',false);
    }
    finish(clockworkGrin);
  }
  function installWaterfrontScenery(g,mode){
    if(mode==='signal'){
      for(const u of [652.7,673.3]){
        districtBarrier(g,'reused harbor brick projection buttress',u,902.9,2.67,2.68,0,8.49,'brownstone');
        for(const y of [.63,2.68,5.22,8.64])box(g,'limestone buttress band',u,y,902.9,2.78,.23,2.79,'limestone');
        box(g,'warm brick arch uplight',u,.27,904.55,.63,.52,.55,'windowWarm');
        beam(g,'riveted diagonal projection gantry strut',[u,2.2,902.69],[663,8.33,902.69],.09,.14,'metal');
      }
      box(g,'old watch station corbeled roof',663,8.70,902.92,23.32,.35,2.89,'oxidized');
      for(const side of [-1,1]){
        const x=663+side*13.2;
        for(const z of [909,916,923]){
          box(g,'raised ivy planter edge around signal court',x,.26,z,2.4,.52,4.6,'stone');
          box(g,'ivy planter soil',x,.52,z,2.14,.06,4.24,'loam');
          for(let i=0;i<4;i++)shrub(g,x,z-1.35+i*.87,.72,.54,i===1);
        }
        bench(g,x-side*2.2,920,663,918,.05);
      }
      for(const z of [922,925,928]){
        const w=8+(z-922)*1.15;
        box(g,'signal court stepped granite funnel',663,.035,z,w,.10,1.72,'limestone');
        box(g,'signal court brass edge',663,.092,z-.80,w,.012,.043,'brass');
      }
      return;
    }
    for(const v of [909,935]){
      waterfrontArc(g,'conservatory sculpted end arch',550,5.36,v,16.93,4.70,.26,.28,'oxidized');
      waterfrontArc(g,'conservatory entry portal arch',550,2.95,v-.19,3.32,2.37,.25,.24,'limestone');
      for(const x of [546.7,553.3]){
        districtBarrier(g,'greenhouse entry cast stone pier',x,v-.15,.37,.57,.0,3.12,'limestone');
        cylinder(g,'entrance stone lantern pedestal',x,v===909?1.04:1.03,v-.88,.34,2.05,'stone',.22);
        lightBulb(g,'greenhouse bronze lantern opal glass',x,2.21,v-.88,.28,'windowWarm');
      }
    }
    for(const [i,[u,v,scale]] of [[537,904,1.5],[540,906,1.1],[543.2,904.2,1.35],[558.1,904.6,1.6],[561.7,905.8,1.2],[566,904.5,1.7]].entries())
      glasshouseFern(g,u,.085,v,scale,i+1);
  }

  const developments=[
    {name:'South Quay connected promenade',g:null,build:buildSouthQuayPromenade,u:597,v:911,range:285},
    {name:'South Quay elevated station',g:null,build:buildQuayStation,u:602,v:871,range:290},
    {name:'Gotham Bat-Signal yard',g:null,persistent:true,build:buildSignalYard,u:663,v:915,range:235},
    {name:'Gotham Botanical Conservatory',g:null,persistent:true,build:buildConservatory,u:550,v:921,range:240},
    {name:'The Laughing Pier amusement park',g:null,persistent:true,build:buildLaughingPier,u:590,v:989,range:330},
    {name:'Burnside Ridge road and terraces',g:null,build:buildRidge,u:375,v:302,range:395},
    {name:'Burnside gardens and public stairs',g:null,build:buildBurnsideGardens,u:376,v:306,range:220},
    {name:'Burnside Heights elevated station',g:null,build:buildBurnsideStation,u:427,v:346,range:270},
    {name:'Gotham Central ground level plaza',g:null,build:buildCentralPlaza,u:754,v:460,range:438},
    {name:'Gotham Port quays and ferry terminal',g:null,build:buildPort,u:885,v:825,range:355},
    {name:'Gotham service and pedestrian cut-throughs',g:null,build:buildCutThroughs,u:526,v:670,range:393},
    {name:'New Arkham high security rear courtyard',g:null,build:arkhamCourtyard,u:1107,v:534,range:300},
    {name:'Continuous Arkham summit security enclosure',g:null,build:arkhamPerimeter,u:1080,v:534,range:350},
    {name:'Arkham main arrival gate and forecourt',g:null,build:arkhamArrival,u:1006,v:534,range:320}
  ];
  function* developmentSteps(d){
    if(d.g)return d.g;
    const groupNow=group(d.name);groupNow.root.setEnabled(false);
    const collision=[];let completed=false,builder=null;
    try{
      builder=d.build(groupNow);
      if(builder?.next){for(;;){const before=districtObstacles.length;let result;try{result=builder.next();}finally{collision.push(...districtObstacles.splice(before));}if(result.done)break;yield;}}
      yield* finishSteps(groupNow);
      if(d.build===arkhamCourtyard||d.build===arkhamArrival||d.build===arkhamPerimeter){groupNow.root.position.y=arkhamY;for(const q of collision){q.bottom+=arkhamY;q.top+=arkhamY;}}
      if(!d.collisionSaved){for(const q of collision)districtObstacles.push(q);d.collisionSaved=true;}
      d.g=groupNow;groupNow.root.setEnabled(Math.hypot(d.u-districtU,d.v-districtV)<d.range);completed=true;return groupNow;
    }finally{if(!completed){builder?.return?.();release(groupNow);}}
  }

  function unloadDevelopment(d){if(!d.g||d.persistent)return;release(d.g);d.g=null;d.lastVisible=undefined;}
  const streamedDevelopmentStats={loaded:0,total:0,meshVertices:0,unloaded:0};
  window.gameWorldStreaming=()=>{let vertices=0,meshes=0;for(const d of [...developments,...railDevelopments])if(d.g){for(const m of d.g.root.getChildMeshes()){vertices+=m.getTotalVertices();meshes++;}}if(arkhamTerrainGroup)for(const m of arkhamTerrainGroup.root.getChildMeshes()){vertices+=m.getTotalVertices();meshes++;}return {...streamedDevelopmentStats,meshVertices:vertices,meshCount:meshes};};
  let districtScan=-100,districtU=Infinity,districtV=Infinity,districtAngle=Infinity;
  function streamDevelopments(u,v,t,force=false){
    const camera=scene.activeCamera,ray=camera?.getForwardRay?.(),f=ray?.direction,fx=f?-f.x:0,fz=f?f.z:0,angle=Math.atan2(fx,fz);
    const moved=Math.hypot(u-districtU,v-districtV),turned=Math.abs(Math.atan2(Math.sin(angle-districtAngle),Math.cos(angle-districtAngle)));
    if(!force&&t-districtScan<.14&&moved<4&&turned<.25)return;
    districtScan=t;districtU=u;districtV=v;districtAngle=angle;
    const candidates=[];let total=0,loaded=0;
    for(const list of [developments,railDevelopments])for(const d of list){
      total++;const du=d.u-u,dv=d.v-v,dist=Math.hypot(du,dv),dot=dist>.001?(du*fx+dv*fz)/dist:1;
      // Full 360-degree safety bubble around the player; beyond it stream in the view direction.
      const nearby=dist<145,forward=dot>-.45,show=dist<d.range;
      const alongU=streamLeadU-u,alongV=streamLeadV-v;
      const fraction=Math.max(0,Math.min(1,(du*alongU+dv*alongV)/Math.max(1,alongU**2+alongV**2)));
      const approachDistance=Math.hypot(du-alongU*fraction,dv-alongV*fraction);
      const approaching=approachDistance<Math.min(d.range,190)&&dist<d.range+95;
      const wanted=nearby||approaching||show&&forward||d.persistent&&Math.hypot(u-594,v-968)<355;
      if(wanted)d.lastVisible=t;
      if(d.g){
        const discard=!d.persistent&&(dist>d.range+100||!wanted&&dist>210&&t-(d.lastVisible??t)>10);
        if(discard&&claimHeavy()){measure('district disposal',()=>unloadDevelopment(d));streamedDevelopmentStats.unloaded++;continue;}
        if(d.g.root.isEnabled(false)!==show)d.g.root.setEnabled(show);loaded++;
      }else if(wanted)candidates.push({d,dist,priority:Math.min(dist,approachDistance+8)-(nearby?180:0)-(d.persistent?70:0)});
    }
    candidates.sort((a,b)=>a.priority-b.priority);
    if(!districtJob&&candidates.length){const d=candidates[0].d;districtJob={type:'district',d,iter:developmentSteps(d)};}
    const arkhamDist=Math.hypot(u-arkhamCenterU,v-arkhamCenterV);
    if(arkhamDist<460&&!arkhamTerrainGroup&&claimHeavy(arkhamDist<160)){arkhamTerrainGroup=group('Completely rebuilt Arkham island terrain and roadway');buildArkhamMountain(arkhamTerrainGroup);finish(arkhamTerrainGroup);}
    else if(arkhamTerrainGroup&&arkhamDist>570){release(arkhamTerrainGroup);arkhamTerrainGroup=null;streamedDevelopmentStats.unloaded++;}
    streamedDevelopmentStats.loaded=loaded+(arkhamTerrainGroup?1:0);streamedDevelopmentStats.total=total+1;
  }
  buildOuterRail();
  createBurnsideTrain();
  buildCrows();

  const underground=false; // former cave removed; new mountain reserved for cave carving.
  function interiorPoint(u,v,b) {
    return u>b.u+.25&&u<b.u+b.w-.25&&v>b.v+.25&&v<b.v+b.d-.25;
  }
  function layout(u,v,y=0) {
    if(estateIsHere(u,v))return caveLow(u,v,y)&&u>=437?(u>=551?'Batcave · Lake & Collection Wing':u>=474?'Batcave · Headquarters':'Batcave · Entrance Tunnel'):estateInside(u,v)?'Wayne Manor · Grand Hall':'Wayne Manor';
    if(u>701&&u<762&&v>442&&v<478)return 'Gotham Central Station';
    if(isLaughingPier(harborDeckAt(u,v)))return 'The Laughing Pier';
    if(u>=524&&u<=576&&v>=902&&v<=942)return 'Gotham Botanical Conservatory';
    if(u>=642&&u<=685&&v>=900&&v<=930)return 'Gotham Signal Yard';
    if(y>6.85&&onStationDeck(u,v))return v>800?'South Quay Station':'Burnside Heights Station';
    if(harborDeckAt(u,v))return 'Gotham Port';
    if(ridgeLevel(u,v,y)>2.5)return 'Burnside Ridge';
    if(u < 89)return u< -18?'The Gates':'Storage Causeway';
    if(Math.abs(u-508)<28&&v>=272&&v<309)return 'Wayne Manor Approach';
    if(inside(u,v,arkham))return 'Arkham Island';
    if(onBridge(u,v))return v<272?'Manor Bridge':'Arkham Bridge';
    if(v>748&&u>500)return 'Gotham Harbor';
    if(v<490&&u<501)return 'Burnside Heights';
    if(u<498)return 'Old Gotham';
    return 'Downtown Gotham';
  }
  function setActive(on){
    if(!on){cancelAllSites();clearProxyCache();boardingTransit=null;streamAt=-100;streamU=streamV=Infinity;detailActive=[];}
    if(!on){
      for(const list of [developments,railDevelopments])for(const d of list)unloadDevelopment(d);
      if(arkhamTerrainGroup){release(arkhamTerrainGroup);arkhamTerrainGroup=null;}districtScan=-100;districtU=districtV=Infinity;streamedDevelopmentStats.loaded=developments.filter(d=>!!d.g).length;
      for(const b of buildings){
        if(b.detail)unloadShell(b);
        if(b.proxy){release(b.proxy);b.proxy=null;}
      }
      for(const g of streetTiles.values())release(g);
      streetTiles.clear();cancelStreet();
      clearVegetation();
    }
    root.setEnabled(on);
  }
  function nearEntrance(u,v,b,radius){
    const p=b.plan;
    const transverse=(u-p.door[0])*p.side[0]+(v-p.door[1])*p.side[1];
    const out=(u-p.door[0])*p.d[0]+(v-p.door[1])*p.d[1];
    return Math.abs(transverse)<(cutoutHouse(b)?cutoutDoorWidth*.305:b.groundDoorHalf??doorWidth(b)/2)-radius&&Math.abs(out)<.63;
  }
  const collisionGrid=new WeakMap(),cellSize=48;
  function spatialCandidates(source,u,v,rx=0,rz=rx,bounds=x=>x){
    let entry=collisionGrid.get(source);
    if(!entry||entry.length!==source.length){const cells=new Map();for(const item of source){const b=bounds(item);if(!b||![b.u,b.v,b.w,b.d].every(Number.isFinite))continue;for(let x=Math.floor(b.u/cellSize);x<=Math.floor((b.u+b.w)/cellSize);x++)for(let z=Math.floor(b.v/cellSize);z<=Math.floor((b.v+b.d)/cellSize);z++){const k=x+':'+z;let bucket=cells.get(k);if(!bucket)cells.set(k,bucket=[]);bucket.push(item);}}entry={length:source.length,cells};collisionGrid.set(source,entry);}
    const x0=Math.floor((u-rx)/cellSize),x1=Math.floor((u+rx)/cellSize),z0=Math.floor((v-rz)/cellSize),z1=Math.floor((v+rz)/cellSize);
    if(x0===x1&&z0===z1)return entry.cells.get(x0+':'+z0)??[];
    const result=new Set();for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const b of entry.cells.get(x+':'+z)??[])result.add(b);return [...result];
  }
  function roofElevation(b){return (b.level||0)+b.h+.25;}
  function cityFloor(u,v,y=0){
    if(y>5){const roof=spatialCandidates(buildings,u,v).find(b=>u>=b.u+.12&&u<=b.u+b.w-.12&&v>=b.v+.12&&v<=b.v+b.d-.12&&y>=roofElevation(b)-.55);if(roof)return roofElevation(roof);}
    if(estateIsHere(u,v))return estateFloor(u,v,y);
    const house=spatialCandidates(buildings,u,v).find(b=>cutoutHouse(b)&&interiorPoint(u,v,b));
    if(house)return cutoutFloor(house,u,v,y);
    if(u>643.8&&u<682.2&&v>=905.78&&v<928.5)return signalDeck;
    if(Math.abs(u-663)<5.6&&v>900.78&&v<905.79)return signalDeck*ecl((v-900.78)/5.0,0,1);
    if(u>558.15&&u<560.25&&v>921.9&&v<934.4)
      return 1.34*ecl(Math.min(v-921.9,934.4-v)/2.5,0,1);
    if(theaterStarted&&Math.abs(u-614)<1.17&&v>999.78&&v<1002.55)return .10+1.06*ecl((v-999.78)/2.77,0,1);
    if(u>609&&u<619&&v>=1002.55&&v<=1005.25)return 1.16;

    if(Math.abs(u-550)<1.27&&v>920.33&&v<925.67&&waterLift?.position.y>.07)
      return waterLift.position.y+.08;
    const stair=civicStairAt(u,v);
    if(stair&&Math.abs(stair.level-y)<1.65)return stair.level;
    if(y>6.75&&onStationDeck(u,v))return stationDeck.y;
    if(inside(u,v,arkham))return arkhamHeight(u,v);
    const harbor=harborDeckAt(u,v);
    if(harbor===ferryBoarding[0])return .10+.71*arkhamClamp((u-924.85)/6.35);
    if(harbor===ferryBoarding[1])return .81;
    return ridgeLevel(u,v,y)??(harbor?.10:garageHeight(u,v,y));
  }
  function raisedEdge(u,v,y){
    const stair=civicStairAt(u,v);
    if(stair)return Math.abs(stair.level-y)>1.38;
    if(y>6.85&&((u>398&&u<467&&v>339.7&&v<351)||(u>575&&u<644&&v>865&&v<876)))
      return !onStationDeck(u,v);
    if(y<1.1)return false;
    if(u>265&&u<488&&v>274&&v<347){
      const ridge=ridgeLevel(u,v,y);
      if((ridge===null&&y>1.8)||(ridge!==null&&Math.abs(ridge-y)>1.65))return true;
    }
    return false;
  }
  function playerCanWalk(x,z,radius=.29,y=0,air=false){
    const [u,v]=toCity(x,z);
    if(estateIsHere(u,v))return estateFree(u,v,radius,false,y,air);
    if(solidBlocked(u,v,radius,y))return false;
    if(!waterRaised&&Math.abs(u-554.7)<.98+radius&&Math.abs(v-930.99)<.10+radius)return false;
    if((!theaterStarted||attractionClock-theaterAt<1.15)&&Math.abs(u-614)<1.12+radius&&Math.abs(v-1000.2)<.22+radius)return false;
    if(!afterHours.opened&&Math.abs(u-607)<1.7+radius&&Math.abs(v-1005.81)<.23+radius)return false;
    if(Math.abs(u-550)>1.27&&Math.hypot((u-550)*.91,v-922.5)<3.96)return false;
    if(Math.abs(u-550)<1.23&&v>920.6&&v<925.4&&(!waterLift||waterLift.position.y<.07))return false;
    const nearbyLots=spatialCandidates(buildings,u,v,radius);
    const insideTestHouse=nearbyLots.some(b=>cutoutHouse(b)&&interiorPoint(u,v,b));
    if(!land(u,v,radius)||(!air||y<2.4)&&parkWalkBlocked(u,v,radius,y,air)||(!air&&!insideTestHouse&&raisedEdge(u,v,y)))return false;
    if(!air&&inside(u,v,arkham)&&(arkhamGrade(u,v)>.58||Math.abs(arkhamHeight(u,v)-y)>1.1||(u<1007&&Math.abs(v-arkhamLane(u))>7.50)))return false;
    if(spatialCandidates(districtObstacles,u,v,radius).some(b=>y>=b.bottom-.15&&y<b.top&&overlap(b,{u,v,w:0,d:0},radius)))return false;
    for(const court of [...alleyCourts,...residentialCourts]){
      if(u<court.rect.u-radius||u>court.rect.u+court.w+radius||v<court.rect.v-radius||v>court.rect.v+court.d+radius)continue;
      if(court.blockers.some(b=>overlap({u,v,w:0,d:0},b,radius)))return false;
    }
    if(garageArea(u,v,radius)){
      const level=parkingStatus(u,v,y,.73);
      if(level===null||garageWall(u,v,radius,level))return false;
    }else if(y>1&&garageArea(u,v,1.6))return false;
    if(spatialCandidates(parked,u,v,radius,radius,parkingBounds).some(spot=>overlap({u,v,w:0,d:0},parkingBounds(spot),radius)))return false;
    for(const b of nearbyLots){
      if(u<b.u-radius||u>b.u+b.w+radius||v<b.v-radius||v>b.v+b.d+radius)continue;
      if(y>=roofElevation(b)-.42)continue;
      if(b.open&&nearEntrance(u,v,b,radius)&&y<(b.level||0)+2.0)continue;
      if(air&&b.detail?.cutoutLeaves?.some(l=>l.type==='homeWindow'&&b.cutoutOpen.has(l.key)&&Math.abs((u-l.u)*Math.sin(l.angle)+(v-l.v)*Math.cos(l.angle))<.70&&Math.abs((u-l.u)*Math.cos(l.angle)-(v-l.v)*Math.sin(l.angle))<l.width*.331-radius&&y>=(b.level||0)+l.floor*cutoutFloorHeight+l.y-l.height*.355-.12&&y<(b.level||0)+l.floor*cutoutFloorHeight+l.y+l.height*.374-.85))continue;
      if(b.kind==='asylum'&&b.rearOpen&&Math.abs(u-b.u-b.w)<.79&&Math.abs(v-534)<1.84-radius)continue;
      const wellInside=u>b.u+.20+radius&&u<b.u+b.w-.20-radius&&v>b.v+.20+radius&&v<b.v+b.d-.20-radius;
      if(!wellInside||air&&y>(b.level||0)+3.9&&!cutoutHouse(b))return false;
      if(b.room?.fixtures.some(item=>Math.abs(u-item.u)<item.w+radius&&Math.abs(v-item.v)<item.d+radius))return false;
    }
    return true;
  }
  function carCanDrive(x,z,yaw,hw,hd,y=0){
    const [u,v]=toCity(x,z), sc=Math.sin(yaw),cc=Math.cos(yaw);
    const garage=garageArea(u,v,3.2), estate=estateIsHere(u,v),centerY=estate?estateFloor(u,v,y):y;
    // Manor has its own layered floor and physical fixtures; city predicates
    // must not place unrelated obstacles inside the tunnel or beach.
    if(estate){
      if(Math.abs(centerY-y)>.8)return false;
      for(const side of [-1,0,1])for(const end of [-1,0,1]){
        const a=u-side*cc*hw-end*sc*hd,b=v-side*sc*hw+end*cc*hd;
        if(!land(a,b))return false;
        if(estateIsHere(a,b)){if(Math.abs(estateFloor(a,b,y)-centerY)>1.50||!estateFree(a,b,0,true,centerY))return false;}
        else if(!onBridge(a,b)||solidBlocked(a,b,.07,centerY,1.05))return false;
      }
      return true;
    }
    for(const side of [-1,0,1])for(const end of [-1,0,1]){
      const a=u-side*cc*hw-end*sc*hd,b=v-side*sc*hw+end*cc*hd;
      if(civicStairAt(a,b)||!land(a,b)||(!estateIsHere(a,b)&&parkWalkBlocked(a,b,.07,y,false))||raisedEdge(a,b,y)||harborDeckAt(a,b)?.drive===false||solidBlocked(a,b,.07,y,1.05))return false;
       if(inside(a,b,arkham)&&(arkhamGrade(a,b)>.42||Math.abs(arkhamHeight(a,b)-y)>1.55||
          (a<1007&&Math.abs(b-arkhamLane(a))>7.40)))return false;
      const rise=ridgeLevel(a,b,y);
      if(rise!==null&&Math.abs(rise-y)>1.4)return false;
      if(estateIsHere(a,b)&&!estateFree(a,b,0,true,y))return false;
      if(estate&&estateIsHere(a,b)&&Math.abs(estateFloor(a,b,y)-centerY)>1.50)return false;
      if(garage){
        const level=parkingStatus(a,b,y,.69);
        if(level===null||garageWall(a,b,.03,level))return false;
      }
    }
    const c=Math.abs(cc),s=Math.abs(sc),xReach=hw*c+hd*s,zReach=hw*s+hd*c;
    const hits=b=>{
      const dx=b.u+b.w/2-u,dz=b.v+b.d/2-v,w=b.w/2,d=b.d/2;
      return Math.abs(dx)<w+xReach&&Math.abs(dz)<d+zReach&&
        Math.abs(dx*cc+dz*sc)<hw+w*c+d*s&&Math.abs(-dx*sc+dz*cc)<hd+w*s+d*c;
    };
    if(garage&&garageObstacles.some(b=>y+.42<b.top&&y+.24>=b.bottom&&hits(b)))return false;
    if(spatialCandidates(districtObstacles,u,v,xReach,zReach).some(b=>y+1.05>=b.bottom&&y<b.top&&hits(b)))return false;
    return !spatialCandidates(buildings,u,v,xReach,zReach).some(hits)&&!spatialCandidates(parked,u,v,xReach,zReach,parkingBounds).some(p=>hits(parkingBounds(p)))&&
      !alleyCourts.some(c=>hits(c.rect)&&c.blockers.some(hits))&&!residentialCourts.some(c=>hits(c.rect)&&c.blockers.some(hits));
  }
  function grappleAnchor(x,z,y,fx,fy,fz){
    const [u,v]=toCity(x,z),du=-fx,dv=fz,flat=Math.hypot(du,dv)||1,range=76;let best=null,score=Infinity;
    function consider(a,b,h,kind,roof=null){
      const dx=a-u,dz=b-v,dy=h-y-1.25,d=Math.hypot(dx,dz),len=Math.hypot(d,dy);
      if(len<3.1||len>range||dy<1.0||d<1.6)return;
      const dot=(dx*du+dz*dv)/(d*flat);if(dot<.52)return;
      const pitch=Math.atan2(dy,d),aim=Math.max(.24,Math.atan2(fy,flat)),cost=len*.40+(1-dot)*115+Math.abs(pitch-aim)*16-Math.min(12,dy*.44);
      if(cost>=score)return;
      // Require the line to clear other buildings and real terrain, not an invisible sky point.
      for(let t=.13;t<.92;t+=.13){const p=u+dx*t,q=v+dz*t,h0=y+1.25+dy*t;if(estateIsHere(p,q)&&!caveLayer(p,q,h0)&&estateFloor(p,q,h0)>h0+.20)return;for(const other of spatialCandidates(buildings,p,q)){if(other!==roof&&p>other.u&&p<other.u+other.w&&q>other.v&&q<other.v+other.d&&h0<roofElevation(other))return;}}
      const [wx,wz]=toWorld(a,b);best={x:wx,y:h,z:wz,kind};score=cost;
    }
    for(const b of spatialCandidates(buildings,u,v,range)){const h=roofElevation(b)+.18,au=ecl(u,b.u+.6,b.u+b.w-.6),av=ecl(v,b.v+.6,b.v+b.d-.6);consider(au,av,h,'roof',b);consider(b.u+b.w*.5,b.v+b.d*.5,h,'roof',b);}
    for(const b of spatialLocal(anchorCells,u,v,range))if(!b.root.isDisposed()&&b.root.isEnabled())consider(b.u,b.v,b.y+b.root.getAbsolutePosition().y,'tree');
    if(estateIsHere(u,v)&&!caveLayer(u,v,y)){for(const q of estateRoofShapes){consider(q.u,q.v,q.y+q.h+.12,'manor roof');const a=ecl(u,q.u-q.w*.42,q.u+q.w*.42),b=ecl(v,q.v-q.d*.42,q.v+q.d*.42);consider(a,b,manorRoofAt(a,b)+.13,'manor roof');}for(let d=10;d<=54;d+=11){const a=u+du/flat*d,b=v+dv/flat*d;if(estateIsHere(a,b)){const h=estateGround(a,b);if(h>y+3)consider(a,b,h+.1,'cliff');}}}
    if(estateIsHere(u,v)&&caveLayer(u,v,y)&&u>479){for(const d of [9,17,25]){const a=u+du/flat*d,b=v+dv/flat*d;if(cavePass(a,b,2))consider(a,b,8.0,'cave ceiling');}}
    return best;
  }
  function nearby(x,z,y=0){const [u,v]=toCity(x,z);
    if(boardingTransit)return transitAction();
    if(y>7.7&&onStationDeck(u,v)){
      const stop=v>800?1:0,station=stationsOnRail[stop];
      if(Math.hypot(u-station.landing[0],v-station.landing[1])<7){
        if(stoppedTrain===stop)return {title:'Board elevated train',run(){
          boardingTransit={kind:'train',offset:12};
          return {position:ridePosition(),message:'Use forward and back to move along the train'};
        }};
        if(trainRequested!==stop)return {title:'Call train to '+station.name,run(){
          const first=legTime(firstLeg),cycle=2*railDwell+first+legTime(railLoopLength-firstLeg);
          trainRequested=stop;railClock=(stop===0?cycle:railDwell+first)-9;
          return {message:'Train approaching · stand by the platform sign'};
        }};
      }
    }
    const attraction=attractionAction(u,v,y);
    if(attraction)return attraction;
    if(estateIsHere(u,v)){
    if(!grapnelTaken&&y<2&&Math.hypot(u-553.15,v-119.65)<2.9)return {title:'Pick up Grappling gun',kind:'gear',run(){if(!window.gameGrappleAcquire?.())return {message:'Put down what you are carrying first'};grapnelTaken=true;grapnelDisplay.setEnabled(false);return {message:'Grappling gun equipped · Tap RT to swing, tap again to release, hold RT to reel in'};}};
    const from=y>15?upperLift:lowerLift,to=y>15?lowerLift:upperLift;
    if(Math.hypot(u-from.arrivalU,v-from.arrivalV)<2.0&&(y<15||estateDoorOpen&&estateInside(u,v))){return {title:y>15?'Take lift to Batcave':'Take lift to manor',kind:'lift',run(){const [x,z]=toWorld(to.arrivalU,to.arrivalV);if(to===upperLift&&!estateDoorOpen){estateOpenDoor();interiorGroup.root.setEnabled(true);}return {position:[x,z,to.y],elevator:true,message:y>15?'Batcave · Collection Wing':'Wayne Manor · Grand Hall'};}};}
    if(y<15&&Math.hypot(u-531,v-117)<3)return {title:'Rotate Batmobile turntable',kind:'station',run(){return {message:startTurntable()};}};
    if(y<15&&Math.hypot(u-535,v-123.4)<2.4)return {title:liftTarget>.1?'Lower vehicle lift':'Raise vehicle lift',kind:'station',run(){return {message:startServiceLift()};}};
    if(y>15&&!estateDoorOpen&&Math.abs(u-514)<4.0&&Math.abs(v-102.57)<3.9)return {title:'Open Wayne Manor doors',kind:'door',run(){estateOpenDoor();interiorGroup.root.setEnabled(true);return {message:'Wayne Manor · Grand Hall'};}};
    return null;
  }
    for(const b of spatialCandidates(buildings,u,v,6)){
      if(cutoutHouse(b)||usesSculptFacade(b)&&b.detail?.full){const action=cutoutAction(b,u,v,y);if(action)return action;}
      else if(usesSculptFacade(b)){const action=modularGroundAction(b,u,v,y);if(action)return action;}
      if(b.kind==='asylum'&&!b.rearOpen&&Math.hypot(u-b.u-b.w,v-534)<2.8){
        return {title:'Open courtyard gate',kind:'door',run(){
          if(b.detail&&!b.detail.full)unloadShell(b);
          loadShell(b);
          b.rearOpen=true;b.detail.rearDoor.setEnabled(false);
          return {message:'Arkham · Secure Courtyard'};
        }};
      }
      if(!usesSculptFacade(b)&&Math.hypot(u-b.plan.door[0],v-b.plan.door[1])<3.2 && !b.open){
        return {title:'Open door',kind:'door',run(){
          if(b.detail&&!b.detail.full)unloadShell(b);
          loadShell(b);
          loadInterior(b);
          b.open=true;b.detail.door.setEnabled(false);return {message:b.name};
        }};
      }
    }
    return null;
  }
  function camera(x,z,dx,dz,radius,y=0){
    if(underground)return Math.min(5,radius);
    const [u,v]=toCity(x,z);
    if(caveLayer(u,v,y)&&u>=435.6){const sideClear=(hqWidth(u)-Math.abs(v-caveV)-.45)/Math.max(.16,Math.abs(dz));return Math.max(.82,Math.min(radius,sideClear,u<480?7.0:10));}
    if(estateIsHere(u,v)&&estateInside(u,v))return Math.min(radius,6.2);
    if(garageArea(u,v)){
      const limits=[dx>0?(u-gl)/dx:dx<0?(gr-u)/-dx:Infinity,
        dz>0?(gs-v)/dz:dz<0?(v-gn)/-dz:Infinity];
      return Math.max(.82,Math.min(radius,y<e2-.30?3.7:7,...limits)-.23);
    }
    const b=spatialCandidates(buildings,u,v).find(k=>y<roofElevation(k)-.45&&interiorPoint(u,v,k));
    if(b){
      const limits=[dx>0?(u-b.u)/dx:dx<0?(b.u+b.w-u)/-dx:Infinity,
        dz>0?(b.v+b.d-v)/dz:dz<0?(v-b.v)/-dz:Infinity];
      return Math.max(.82,Math.min(radius,...limits)-.27);
    }
    // Clip the camera against nearby street walls when orbiting in a narrow alley.
    let clearance=radius;
    for(const lot of spatialCandidates(buildings,u,v,radius)){
      if(y>=roofElevation(lot)-.30)continue;
      if(u<lot.u-radius||u>lot.u+lot.w+radius||v<lot.v-radius||v>lot.v+lot.d+radius)continue;
      let enter=0,exit=clearance;
      for(const [p,d,min,max] of [[u,-dx,lot.u,lot.u+lot.w],[v,dz,lot.v,lot.v+lot.d]]){
        if(Math.abs(d)<.00001){
          if(p<min||p>max){exit=-1;break;}
        }else{
          const a=(min-p)/d,c=(max-p)/d;
          enter=Math.max(enter,Math.min(a,c));
          exit=Math.min(exit,Math.max(a,c));
        }
      }
      if(enter<=exit)clearance=Math.max(.82,enter-.32);
    }
    return clearance;
  }
  function loadShell(b,full=true){
    if(b.detail)return;cancelSite('detail',b);cancelSite('proxy',b);
    b.detail=detailed(b,full);
    if(b.proxy)cacheProxy(b);
  }
  function unloadShell(b){
    cancelSite('detail',b);unloadInterior(b);
    release(b.detail.shell);
    b.detail=null;
  }
  let streamLeadU=0,streamLeadV=0,lastPlayerU=NaN,lastPlayerV=NaN,velocityU=0,velocityV=0;
  let streamAt=-100,streamU=Infinity,streamV=Infinity,streamRoom=null,streamPending=true,streamHeading=Infinity,detailActive=[],sceneryAt=-100,sceneryU=Infinity,sceneryV=Infinity,lastFountainAt=-100,lastFallsAt=-100;
  function step(dt,x,z,cutaway,driving=false,y=0){
    const [u,v]=toCity(x,z);
    worldFrame++;elapsed+=dt;
    if(Number.isFinite(lastPlayerU)&&dt>0&&Math.hypot(u-lastPlayerU,v-lastPlayerV)<30){const weight=Math.min(1,dt*6);velocityU+=(B.Scalar.Clamp((u-lastPlayerU)/dt,-35,35)-velocityU)*weight;velocityV+=(B.Scalar.Clamp((v-lastPlayerV)/dt,-35,35)-velocityV)*weight;}else velocityU=velocityV=0;lastPlayerU=u;lastPlayerV=v;streamLeadU=u+velocityU*(driving?3.6:2.2);streamLeadV=v+velocityV*(driving?3.6:2.2);
    const inEstate=estateIsHere(u,v),inCave=inEstate&&caveLow(u,v,y)&&u>=437;
    // Beyond the entrance tunnel the solid cave roof and rock walls occlude the outdoor world.
    // Retain the entrance vista if looking directly down the tunnel near its axis.
    const dir=scene.activeCamera?.getForwardRay?.().direction;
    // Do not deactivate whole outdoor groups based on an unvalidated room-level test.
    // Only the smaller, independently-owned ambient props can be culled after profiling.
    const hideSurface=inCave&&u>=493; // only independently-owned ambient effects; never hide structural cave or terrain meshes
    railClock+=dt;
    if(!inCave||boardingTransit?.kind==='train')measure('rail',()=>animateBurnsideTrain(u,v,railClock));
    harborMotion.root.position.x=Math.sin(elapsed*.084)*24;
    harborMotion.root.position.z=Math.sin(elapsed*.14)*3.7;
    const inGarage=garageArea(u,v);
    const manorInterior=!inCave&&estateDoorOpen&&Math.hypot(u-514,v-85)<80;if(interiorGroup.root.isEnabled(false)!==manorInterior)interiorGroup.root.setEnabled(manorInterior);
    measure('attractions',()=>updateAttractions(dt,u,v));
    if(!inCave)measure('district streaming',()=>streamDevelopments(u,v,elapsed));
    if(!waterfrontSculptLoad&&Math.hypot(u-594,v-968)<287&&developments.filter(d=>d.persistent).every(d=>!!d.g)){
      waterfrontSculptLoad=loadWaterfrontSculpts().catch(error=>console.warn('Waterfront sculpt fallback retained:',error));
    }
    animateCrows(dt,u,v,elapsed);
    activeRegion=boardingTransit?.kind==='train'?'Gotham Elevated · On board':underground?'Batcave':inGarage?
      'Finger Avenue Garage · Level '+(1+Math.max(0,Math.round(y/deck))):parkContains(u,v)?'Robinson Park':layout(u,v,y);
    if(elapsed-sceneryAt>.20||Math.hypot(u-sceneryU,v-sceneryV)>6){sceneryAt=elapsed;sceneryU=u;sceneryV=v;
      const garageVisible=!underground&&Math.hypot(u-(gl+gr)/2,v-(gn+gs)/2)<325;if(parkingGarage.root.isEnabled(false)!==garageVisible)parkingGarage.root.setEnabled(garageVisible);
      const estateVisible=Math.hypot(u-estateU,v-estateV)<600;if(estateGroup.root.isEnabled(false)!==estateVisible)estateGroup.root.setEnabled(estateVisible);
    }
    animatePark(u,v);
    if(hideSurface){if(estateFlowGroup.root.isEnabled(false))estateFlowGroup.root.setEnabled(false);}else if(elapsed-lastFountainAt>=1/30){lastFountainAt=elapsed;measure('manor fountain',()=>animateEstateFountain(u,v,elapsed));}
    if(hideSurface){/* the distant entrance waterfall remains visible; skip its foam upload underground */}else if(elapsed-lastFallsAt>=1/24){lastFallsAt=elapsed;measure('waterfall',()=>animateCaveFalls(u,v,elapsed));}
    const hqVisible=y<15&&u<579&&(u>=425&&Math.abs(v-caveV)<32||u>=406&&Math.abs(v-caveV)<9.3);
    if(hq.root.isEnabled()!==hqVisible)measure('cave activation',()=>hq.root.setEnabled(hqVisible));
    if(hqVisible&&elapsed-actorLightScan>.35){actorLightScan=elapsed;for(const root of window.gameCaveLightingRoots?.()||[])for(const mesh of root?.getChildMeshes?.()||[])caveLightMesh(mesh);}
    if(hqVisible&&u<475)prepareCaveShaders();
    measure('lighting',()=>{for(const light of hqLights){const [lx,lz]=toCity(light.position.x,light.position.z);const d=Math.hypot(u-lx,v-lz);const on=hqVisible&&d<(light.isEnabled(false)?49:42);if(light.isEnabled(false)!==on)light.setEnabled(on);light.intensity=on?.48*Math.max(.18,1-d/48):0;}});
    measure('estate animation',()=>animateEstateExpansion(u,v,y,elapsed,dt,hideSurface));
    if(!underground)for(const tile of streetTiles.values())for(const fish of tile.fish||[])
      if(Math.hypot(u-fish.cu,v-fish.cv)<65)poseFish(fish,elapsed);
    const showShadows=!underground&&u>20;if(actorShadows.root.isEnabled(false)!==showShadows)actorShadows.root.setEnabled(showShadows);
    if(underground){cancelStreet();cancelPlants();return activeRegion;}
    positionActorShadow(playerShadow,x,y,z,!driving);
    const dog=typeof window!=='undefined'?window.game2Bruce:null;
    if(dog?.root)positionActorShadow(dogShadow,dog.root.position.x-origin,dog.root.position.y,dog.root.position.z,
      !driving&&dog.ready&&dog.root.isEnabled());
    else dogShadow.setEnabled(false);
    const current=driving?null:spatialCandidates(buildings,u,v).find(b=>y<roofElevation(b)-.65&&(b.open||cutoutHouse(b)||!usesSculptFacade(b))&&interiorPoint(u,v,b));
    if(inEstate&&!(v>194&&Math.abs(u-510)<34)){ // The estate is self-contained. Unload the distant street simulation once.
      if(siteJobs.size)cancelAllSites();if(proxyCache.size)clearProxyCache();
      if(detailActive.length||streetTiles.size||vegetationCells.size||vegetationPool.size||streetJob||plantJob){for(const b of buildings){if(b.detail)unloadShell(b);if(b.proxy){release(b.proxy);b.proxy=null;}}for(const tile of streetTiles.values())release(tile);streetTiles.clear();cancelStreet();clearVegetation();detailActive=[];streamAt=-100;streamU=streamV=Infinity;}
      for(const car of traffic)if(car.g.root.isEnabled(false))car.g.root.setEnabled(false);
      return activeRegion;
    }
    if(!current&&!inside(u,v,arkham))updateVegetation(u,v,elapsed);
    updateCityMotion(dt,u,v,!!current);
    signalGroup.root.setEnabled(!current&&Math.hypot(u-747,v-594)<305);
    projection.position.x=toWorld(747,594)[0]+Math.sin(elapsed*.31)*9;
    projection.position.y=77+Math.sin(elapsed*.18)*4;
    projection.visibility=.76+Math.sin(elapsed*.47)*.2;
    const heading=dir?Math.atan2(dir.x,dir.z):0,turn=Math.abs(Math.atan2(Math.sin(heading-streamHeading),Math.cos(heading-streamHeading)));
    const streamDue=elapsed-streamAt>(streamPending?(driving?.12:.16):.8)||Math.hypot(u-streamU,v-streamV)>5||turn>.30||streamRoom!==current;
    if(streamDue){streamAt=elapsed;streamU=u;streamV=v;streamRoom=current;streamHeading=heading;streamPending=false;for(const job of siteJobs.values())job.wanted=false;
    const view=scene.activeCamera?.getForwardRay?.().direction,viewU=view?-view.x:0,viewV=view?view.z:0;
    const targets=buildings.map(b=>[b,Math.hypot(
      Math.max(0,b.u-u,u-b.u-b.w),Math.max(0,b.v-v,v-b.v-b.d)),Math.hypot(Math.max(0,b.u-streamLeadU,streamLeadU-b.u-b.w),Math.max(0,b.v-streamLeadV,streamLeadV-b.v-b.d))])
      .sort((a,b)=>Math.min(a[1],a[2]+18)-Math.min(b[1],b[2]+18));
    const low=(window.gamePerformanceTier?.()??1)>=2;
    let shellBudget=1,proxyBudget=2,interiorBudget=1;const buildDeadline=performance.now()+(low?2.4:4);const canBuild=()=>performance.now()<buildDeadline;
    for(let rank=0;rank<targets.length;rank++){
      const [b,d,leadD]=targets[rank];const predicted=Math.min(d,leadD+18);
      const local=b===current;
      const distanceToDoor=Math.hypot(u-b.plan.door[0],v-b.plan.door[1]);
      const fullRange=current?36:low?66:driving?108:116;
      const mediumRange=current?92:low?118:driving?175:185;
      const fullSlots=low?(b.detail?.full?7:5):(b.detail?.full?15:12);
      const shellSlots=low?(b.detail?18:15):(b.detail?35:32);
      const urgent=d<34;
      const modular=usesSculptFacade(b);
      const desired=cutoutHouse(b)?local||d<78:modular
        ?local||b.open&&distanceToDoor<34||rank<5&&predicted<(b.detail?.full?58:49)
        :local||urgent||b.open&&distanceToDoor<18||rank<fullSlots&&predicted<fullRange+(b.detail?.full?27:0);
      const exterior=local||d<64||rank<shellSlots&&predicted<mediumRange+(b.detail?30:0);
      if(b.detail&&!exterior){if(b.proxy||reuseProxy(b)){unloadShell(b);}else if(proxyBudget>0&&requestSite('proxy',b,false,true)){proxyBudget--;streamPending=true;}}
      if(b.detail&&exterior&&!local&&(b.style||modular)&&!b.room&&b.detail.full!==desired&&shellBudget>0&&elapsed-(b.detailChangedAt??-Infinity)>3){if(requestSite('detail',b,desired))shellBudget--;}
      else if(!b.detail&&exterior){if(local){measure('immediate building access',()=>loadShell(b,desired));b.detailChangedAt=elapsed;}else if(shellBudget>0&&requestSite('detail',b,desired))shellBudget--;}
      const proxyRadius=low?(b.h>58?390:305):(b.h>58?760:600);
      const du=b.u+b.w*.5-u,dv=b.v+b.d*.5-v,len=Math.hypot(du,dv),lookDot=len>.001?(du*viewU+dv*viewV)/len:1;
      const potentiallyVisible=d<180||leadD<110||lookDot>-.45||!view;
      if(potentiallyVisible)b.proxySeen=elapsed;
      const showProxy=!b.detail&&predicted<proxyRadius&&(potentiallyVisible||!!b.proxy&&elapsed-(b.proxySeen??elapsed)<7);
      if(showProxy&&!b.proxy&&proxyBudget>0){if(reuseProxy(b)||requestSite('proxy',b))proxyBudget--;}
      else if(b.proxy&&!showProxy){cacheProxy(b);}
      if(exterior&&!b.detail||showProxy&&!b.proxy||b.detail&&b.detail.full!==desired&&!local&&!b.room&&(b.style||modular))streamPending=true;
      if(!b.detail)continue;
      const interiorRange=b.room?19:14;
      if(!cutoutHouse(b)&&(local||(!current&&!driving&&distanceToDoor<interiorRange))){if(!b.room){if(local)measure('immediate interior access',()=>loadInterior(b));else if(interiorBudget>0&&requestSite('interior',b))interiorBudget--;streamPending=true;}}
      else unloadInterior(b);
      const upper=cutoutHouse(b)||!local||!cutaway;
      if(b.detail.upper.root.isEnabled(false)!==upper)b.detail.upper.root.setEnabled(upper);
      if(b.room){const visible=local||b.open;if(b.room.group.root.isEnabled(false)!==visible)b.room.group.root.setEnabled(visible);}
    }
    const a=Math.floor(u/115),c=Math.floor(v/115);
    const tiles=[];
    for(let x=a-1;x<=a+1;x++)for(let z=c-1;z<=c+1;z++){
      const dx=Math.max(0,x*115-u,u-(x+1)*115),dz=Math.max(0,z*115-v,v-(z+1)*115);
      const key=x+':'+z;
      tiles.push({x,z,key,distance:Math.hypot(dx,dz)-(streetTiles.has(key)?9:0)});
    }
    tiles.sort((a,b)=>{const lead=q=>Math.hypot(Math.max(0,q.x*115-streamLeadU,streamLeadU-(q.x+1)*115),Math.max(0,q.z*115-streamLeadV,streamLeadV-(q.z+1)*115));return Math.min(a.distance,lead(a)+8)-Math.min(b.distance,lead(b)+8);});
    const wanted=tiles.filter((tile,index)=>tile.distance<(low?22:48)||index<(current?3:low?4:7));
    const keep=new Set(wanted.map(tile=>tile.key));
    for(const [key,g] of streetTiles){
      if(!keep.has(key)){release(g);streetTiles.delete(key);}
    }
    if(streetJob&&(!keep.has(streetJob.key)||u<=-35))cancelStreet();
    if(u>-35&&!streetJob){const next=wanted.find(tile=>!streetTiles.has(tile.key));if(next)streetJob={key:next.key,iter:buildStreetSteps(next.key,next.x,next.z)};}
    if(u>-35&&wanted.some(tile=>!streetTiles.has(tile.key)))streamPending=true;
    for(const [type,job] of siteJobs)if(!job.wanted&&Math.hypot(job.b.plan.mid[0]-streamLeadU,job.b.plan.mid[1]-streamLeadV)>190)cancelSite(type);
    detailActive=buildings.filter(b=>b.detail);
    }
    if(current)cancelPlants();advanceBuildJobs();
    for(const b of detailActive){if(!b.detail)continue;for(const leaf of b.detail.cutoutLeaves||[]){const angle=b.cutoutOpen.has(leaf.key)?-1.27:0;leaf.hinge.rotation.y=B.Scalar.Lerp(leaf.hinge.rotation.y,angle,Math.min(1,dt*9));}for(let k=0;k<b.detail.marquee.length;k++){const visible=((Math.floor(elapsed*7)+k)%7)<5?1:.32;if(b.detail.marquee[k].visibility!==visible)b.detail.marquee[k].visibility=visible;}}
    return activeRegion;
  }
  // On-demand developer test of the loaded world's actual route and colliders.
  // No scene mutation, no extra work in the render loop.
  if(typeof window!=='undefined')window.gameManorTraversalReview=()=>{
    const report=[];
    function route(name,points,car){
      let y=cityFloor(...points[0],0);
      for(let i=1;i<points.length;i++){
        const [u,v]=points[i],[a,b]=points[i-1],[x,z]=toWorld(u,v),yaw=Math.atan2(a-u,v-b);
        if(!(car?carCanDrive(x,z,yaw,1.0146,2.225,y):playerCanWalk(x,z,.29,y))){
          report.push({name,pass:false,position:[u,v,y],step:i});return;
        }
        y=cityFloor(u,v,y);
      }
      report.push({name,pass:true,steps:points.length-1});
    }
    for(const v of [101.5,104,108,112,114.5]){
      const points=Array.from({length:800},(_,i)=>[380+i*.15,v]);
      route('walk in '+v,points,false);route('drive in '+v,points,true);
      route('drive out '+v,points.slice().reverse(),true);
    }
    const shore=Array.from({length:500},(_,i)=>manorCoastAt(Math.PI-i*Math.PI/998,.91));
    route('beach walk',shore,false);route('beach drive',shore,true);
    const gate=Array.from({length:194},(_,i)=>[510,195+i*.15]);
    route('gate toward bridge',gate,true);route('gate from bridge',gate.slice().reverse(),true);
    return report;
  };
  return {
    masonryFinishes:{stone:materials.harborBlocks,brick:materials.harborBrick,cornerBrick:materials.harborBrickTrim},
    setActive, playerCanWalk, carCanDrive, grappleAnchor, floorHeight:(x,z,y=0)=>cityFloor(...toCity(x,z),y),
    inGarage:(x,z)=>garageArea(...toCity(x,z)),
    nearby, step, camera, ridePosition,
    consumePierNotice(){const notice=afterHours.notice;afterHours.notice=null;return notice;}, isBridge:(x,z)=>onBridge(...toCity(x,z)),
    inWorld:(x,z)=>land(...toCity(x,z)),
    railLoopLength, railPose,
    get underground(){return underground;},
    get renderZone(){return activeRegion;},
  };
}
