import bpy, json, struct, math, pathlib
from mathutils import Vector
from array import array
src=pathlib.Path('chloe-base.glb').read_bytes()
length,kind=struct.unpack_from('<II',src,12)
assert kind==0x4e4f534a
j=json.loads(src[20:20+length]); size,kind=struct.unpack_from('<II',src,20+length)
assert kind==0x004e4942
bin=bytearray(src[28+length:28+length+size])
fit=j['extras'].pop('blenderFit')
def sample(points,n):
    p=[Vector(v) for v in points]; lengths=[0.]
    for k in range(len(p)): lengths.append(lengths[-1]+(p[(k+1)%len(p)]-p[k]).length)
    assert lengths[-1]>.01
    out=[];k=0
    for i in range(n):
        d=lengths[-1]*i/n
        while k<len(p)-1 and lengths[k+1]<d:k+=1
        t=(d-lengths[k])/max(1e-9,lengths[k+1]-lengths[k])
        out.append(p[k].lerp(p[(k+1)%len(p)],t))
    return out
def center(a):return sum(a,Vector((0,0,0)))/len(a)
N=96
a=sample(fit['rim'],N); b=sample(fit['jaw'],N)
ca,cb=center(a),center(b)
assert .015<cb.y-ca.y<.12, (ca,cb)
# Align circumferential correspondence without moving either existing mesh.
b=min(([b[(k+direction*i)%N] for i in range(N)] for direction in (-1,1) for k in range(N)),key=lambda q:sum(((a[i]-ca)-(q[i]-cb)).length_squared for i in range(N)))
verts=[];faces=[]; R=10
for r in range(R+1):
    t=r/R
    for i in range(N):
        v=a[i].lerp(b[i],t)
        c=ca.lerp(cb,t)
        # Subtle waist on the neck; exact endpoints retain their original contours.
        f=1-.09*math.sin(math.pi*t)**2
        v.x=c.x+(v.x-c.x)*f;v.z=c.z+(v.z-c.z)*f
        verts.append(v)
for r in range(R):
    for i in range(N):
        u=r*N+i;v=r*N+(i+1)%N;w=(r+1)*N+i;x=(r+1)*N+(i+1)%N
        faces.extend([(u,v,w),(v,x,w)])
# Determine outward orientation in the actual coordinate system.
p,q,r=[verts[i] for i in faces[0]]
radial=p-ca;radial.y=0
if (q-p).cross(r-p).dot(radial)<0: faces=[tuple(reversed(f)) for f in faces]
bpy.ops.wm.read_factory_settings(use_empty=True)
mesh=bpy.data.meshes.new('Blender sculpted neck')
mesh.from_pydata([tuple(v) for v in verts],[],faces);mesh.update()
obj=bpy.data.objects.new('Chloe neck',mesh);bpy.context.collection.objects.link(obj)
for p in mesh.polygons:p.use_smooth=True
assert len(mesh.vertices)==(R+1)*N and len(mesh.polygons)==R*N*2
# Preserve the original game skeleton and body/head data. Transfer Blender's
# finished vertex positions, smooth normals and triangulated surface into GLB.
def add(data,code,ctype,width,typ,bounds=False):
    while len(bin)%4:bin.append(0)
    offset=len(bin);raw=array(code,data).tobytes();bin.extend(raw)
    view=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(raw)})
    acc={'bufferView':view,'componentType':ctype,'count':len(data)//width,'type':typ}
    if bounds:
        acc['min']=[min(data[k::width]) for k in range(width)];acc['max']=[max(data[k::width]) for k in range(width)]
    i=len(j['accessors']);j['accessors'].append(acc);return i
pos=[x for v in mesh.vertices for x in v.co]; normals=[x for v in mesh.vertices for x in v.normal]
ind=[i for p in mesh.polygons for i in p.vertices]
sk=j['skins'][0];names=[j['nodes'][i]['name'] for i in sk['joints']];neck=names.index('Neck');head=names.index('Head')
joints=[];weights=[]
for i in range(len(mesh.vertices)):
    t=(i//N)/R;t=t*t*(3-2*t)
    joints.extend([neck,head,0,0]);weights.extend([1-t,t,0,0])
def linear(x):x=x/255;return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
colors=[linear(241),linear(231),linear(235),1]*len(mesh.vertices)
prims=j['meshes'][0]['primitives']; assert len(prims)==2
prims.append({'material':prims[1]['material'],'indices':add(ind,'I',5125,1,'SCALAR'),'attributes':{'POSITION':add(pos,'f',5126,3,'VEC3',True),'NORMAL':add(normals,'f',5126,3,'VEC3'),'COLOR_0':add(colors,'f',5126,4,'VEC4'),'TEXCOORD_0':add([.995,.995]*len(mesh.vertices),'f',5126,2,'VEC2'),'JOINTS_0':add(joints,'H',5123,4,'VEC4'),'WEIGHTS_0':add(weights,'f',5126,4,'VEC4')}})
# Use distinct material name so the runtime can identify the original head separately.
mat=dict(j['materials'][prims[1]['material']]);mat['name']='Chloe Blender neck';prims[-1]['material']=len(j['materials']);j['materials'].append(mat)
j['extras']['blenderNeck']={'vertices':len(mesh.vertices),'faces':len(mesh.polygons),'bodyUnchanged':True}
j['buffers'][0]['byteLength']=len(bin)
raw=json.dumps(j,separators=(',',':')).encode();raw+=b' '*((-len(raw))%4)
bin+=b'\0'*((-len(bin))%4)
out=struct.pack('<III',0x46546c67,2,28+len(raw)+len(bin))+struct.pack('<II',len(raw),0x4e4f534a)+raw+struct.pack('<II',len(bin),0x004e4942)+bin
path=pathlib.Path('blender-output');path.mkdir(exist_ok=True);(path/'chloe-blender.glb').write_bytes(out)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str((path/'chloe-blender.glb').resolve()))
bpy.ops.wm.save_as_mainfile(filepath=str((path/'chloe.blend').resolve()))
print('Blender neck complete',j['extras']['blenderNeck'])
