import json, struct
from pathlib import Path
import numpy as np
d = Path('assets/character.glb').read_bytes()
length = struct.unpack_from('<I',d,12)[0]
g = json.loads(d[20:20+length])
raw = bytearray(d[28+length:])
types={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
sizes={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def view(idx):
    a=g['accessors'][idx];v=g['bufferViews'][a['bufferView']]
    dt=np.dtype(types[a['componentType']]); size=sizes[a['type']]
    return np.ndarray((a['count'],size),dtype=dt,buffer=raw,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dt.itemsize*size),dt.itemsize))
p=g['meshes'][0]['primitives'][0];attrs=p['attributes']
if __name__=='__main__':
 print('mat',g['materials'])
 for k,v in attrs.items():print(k,g['accessors'][v])
 print('indices',g['accessors'][p['indices']])
 for anim in g['animations']:
  print(anim['name'],[(g['nodes'][c['target']['node']]['name'],c['target']['path'],view(anim['samplers'][c['sampler']]['input']).shape[0]) for c in anim['channels']][:24])
 for i,node in enumerate(g['nodes'][:23]):print(i,node)
