# Correct cross-region skin influences on clearly identified pigtail vertices.
# Preserve topology, texture, bind matrices and all existing animations.
import json,struct,math
from pathlib import Path
p=Path('assets/character.glb')
raw=p.read_bytes()
n=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+n])
buf=bytearray(raw[28+n:])
pr=g['meshes'][0]['primitives'][0]
names=[g['nodes'][i]['name'] for i in g['skins'][0]['joints']]
head=names.index('Head')
hairids=[names.index('Hair.R'),names.index('Hair.L')]
allowed={head,*hairids}
def view(key):
 a=g['accessors'][pr['attributes'][key]];v=g['bufferViews'][a['bufferView']]
 k={'VEC3':3,'VEC4':4}[a['type']]
 fmt={5121:'B',5123:'H',5126:'f'}[a['componentType']]
 assert not a.get('normalized') and not a.get('sparse')
 s=struct.Struct('<'+fmt*k)
 off=v.get('byteOffset',0)+a.get('byteOffset',0)
 stride=v.get('byteStride',s.size)
 return a['count'],s,off,stride
N,ps,po,pst=view('POSITION')
_,js,jo,jst=view('JOINTS_0')
_,ws,wo,wst=view('WEIGHTS_0')
assert ws.format=='<ffff'
changed=0
for i in range(N):
 x,y,z=ps.unpack_from(buf,po+i*pst)
 j=js.unpack_from(buf,jo+i*jst);w=ws.unpack_from(buf,wo+i*wst)
 hw=sum(v for k,v in zip(j,w) if k in hairids)
 # Only high confidence hair vertices, not shoulder or face geometry.
 if y<.48 or hw<.45:continue
 weights={}
 for k,v in zip(j,w):
  if k in allowed and v>0:weights[k]=weights.get(k,0)+v
 total=sum(weights.values())
 if total<=0 or total>=.99999:continue
 pairs=sorted(weights.items(),key=lambda kv:-kv[1])
 pairs += [(head,0)]*(4-len(pairs))
 js.pack_into(buf,jo+i*jst,*(k for k,v in pairs))
 ws.pack_into(buf,wo+i*wst,*(v/total for k,v in pairs))
 changed+=1
assert changed>0,'No high-confidence contaminated hair vertices found; no edit made'
p.write_bytes(raw[:28+n]+buf)
print('Reweighted hair vertices:',changed)
