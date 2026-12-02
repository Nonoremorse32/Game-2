import json, struct, math
from pathlib import Path
p=Path('assets/character.glb')
b=p.read_bytes()
n,typ=struct.unpack_from('<II',b,12)
g=json.loads(b[20:20+n])
print('Model bytes',len(b))
print('Nodes:',json.dumps([{'i':i,'name':x.get('name'),'children':x.get('children',[]),'translation':x.get('translation'),'mesh':x.get('mesh'),'skin':x.get('skin')} for i,x in enumerate(g.get('nodes',[]))],indent=2))
print('Mesh primitives:',json.dumps([{'name':m.get('name'),'primitives':[{'attributes':a.get('attributes'),'material':a.get('material'),'indices':a.get('indices')} for a in m['primitives']]} for m in g['meshes']],indent=2))
print('Materials:',json.dumps([m.get('name') for m in g.get('materials',[])]))
data=b[28+n:]
def acc(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
 fmt={5120:'b',5121:'B',5122:'h',5123:'H',5125:'I',5126:'f'}[a['componentType']]
 s=struct.Struct('<'+fmt*k);off=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',s.size)
 return [s.unpack_from(data,off+j*stride) for j in range(a['count'])]
for mi,m in enumerate(g['meshes']):
 for pi,pr in enumerate(m['primitives']):
  at=pr['attributes']
  if not all(k in at for k in ['POSITION','JOINTS_0','WEIGHTS_0']):continue
  pos=acc(at['POSITION']);js=acc(at['JOINTS_0']);ws=acc(at['WEIGHTS_0'])
  joints=g['skins'][0]['joints'];stats={}
  for p,j,w in zip(pos,js,ws):
   for k,wt in zip(j,w):
    name=g['nodes'][joints[k]].get('name','')
    if wt<=0 or not any(x in name.lower() for x in ['hair','head','shoulder','arm']):continue
    a=stats.setdefault(name,{'count':0,'min':[math.inf]*3,'max':[-math.inf]*3})
    a['count']+=1
    for t in range(3):a['min'][t]=min(a['min'][t],p[t]);a['max'][t]=max(a['max'][t],p[t])
  print('Skin region statistics',mi,pi,json.dumps(stats,indent=2))
