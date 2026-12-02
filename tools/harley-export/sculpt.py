from model_data import *
from scipy.sparse import coo_matrix
from scipy.spatial.transform import Rotation as Rotation
from PIL import Image, ImageDraw, ImageFilter
from io import BytesIO
from collections import defaultdict
from scipy.sparse.csgraph import connected_components
import os
base_pos=view(attrs['POSITION']).copy()
base_uv=view(attrs['TEXCOORD_0']).copy()
base_j=view(attrs['JOINTS_0']).copy()
base_w=view(attrs['WEIGHTS_0']).copy()
base_faces=view(p['indices']).reshape(-1,3).copy()
names=[g['nodes'][i]['name'] for i in g['skins'][0]['joints']]
jid=names.index
def ease(value):
    t=np.clip(value,0,1)
    return t*t*(3-2*t)
def gate(v,lo,hi,edge):
    return ease((v-lo)/edge)*ease((hi-v)/edge)
def gauss(x,width): return np.exp(-np.square(x/width))
def interp(x,*pairs): return np.interp(x,*np.array(pairs).T)
def normalize(v):return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

# Weld coincident UV seams for local sculpting. Keep the source UV islands and rig.
_, keep, remap=np.unique(np.round(base_pos,5),axis=0,return_inverse=True,return_index=True)
v=base_pos[keep].copy()
tri=remap[base_faces]
edges=np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]])
edges=np.unique(np.sort(edges,axis=1),axis=0)
i,j=np.concatenate([edges,edges[:,::-1]]).T
adj=coo_matrix((np.ones(len(i)),(i,j)),shape=(len(v),len(v))).tocsr()
degree=np.maximum(np.asarray(adj.sum(axis=1)),1)
x,y,z=v.T.copy()
smooth_amount=.68*(1-ease((y-.42)/.12))*ease((y+.95)/.16)
# Preserve the palms, face, and the edges of the soles.
smooth_amount*=1-.93*gate(y,-.16,.10,.07)*ease((abs(x)-.225)/.075)
for _ in range(4):
    for step in (.48,-.39):
        v+=step*smooth_amount[:,None]*(adj@v/degree-v)
x,y,z=v.T
# Local shape refinements, leaving the existing tattoos and color islands in place.
gap=gate(y,-.41,-.055,.14)*np.exp(-np.square((abs(x+.013)-.022)/.063))
v[:,0]+=np.sign(x+.013)*.013*gap
front=ease((z-.024)/.075)
rear=ease((-z-.065)/.075)
v[:,2]-=.013*gauss(x-.006,.016)*gauss(y-.19,.023)*front
v[:,2]+=.003*gauss(x-.006,.020)*gauss(y-.165,.014)*front
v[:,2]-=.007*gauss(x+.012,.019)*gauss(y+.063,.043)*front
v[:,2]+=.009*gauss(x+.013,.021)*gauss(y+.035,.105)*rear
arm_edge=interp(y,(.13,.218),(.23,.172),(.32,.159),(.39,.151),(.41,.152))
axial=abs(x-.004)
web=gate(y,.15,.405,.087)*gauss(axial-arm_edge,.041)*ease((.031-z)/.105)
v[:,0]+=np.sign(x-.004)*.022*web*np.tanh((axial-arm_edge)/.011)
# Fit the fused hair fragments into the continuous scalp, neck and shoulder
# surfaces. UV seams are still welded here, so they move together.
x,y,z=v.T.copy()
width=interp(y,(.448,.25),(.490,.242),(.526,.221),(.544,.177),(.575,.115),
             (.606,.089),(.638,.095),(.68,.107),(.73,.119),(.80,.125),
             (.86,.119),(.90,.091),(.938,.033),(.958,.017))
depth=interp(y,(.448,.141),(.490,.132),(.530,.125),(.551,.109),(.577,.086),
             (.610,.079),(.649,.087),(.70,.103),(.75,.118),(.82,.122),
             (.87,.106),(.91,.086),(.946,.034),(.958,.020))
center=interp(y,(.45,.0),(.52,-.004),(.56,-.011),(.62,-.013),(.69,-.013),(.76,-.020),(.83,-.020),(.94,-.021))
radius=np.sqrt(((x+.01)/width)**2+((z-center)/depth)**2)
true_face=gate(y,.618,.940,.078)*ease((z-.005)/.072)
active=ease((y-.453)/.026)*(1-true_face)
contract=1-active*(1-(1+.04*np.tanh((radius-1)*2))/np.maximum(1,radius))*(radius>1)
v[:,0]=(x+.01)*contract-.01
v[:,2]=center+(z-center)*contract
rear_scrap=gate(y,.464,.616,.046)*ease((-z-.118)/.034)*ease((.217-abs(x))/.054)
v[:,2]+=.037*rear_scrap
front_scrap=gate(y,.492,.637,.054)*ease((abs(x+.01)-.094)/.067)*ease((z+.029)/.063)
v[:,0]=(v[:,0]+.01)*(1-.22*front_scrap)-.01
v[:,2]-=.025*front_scrap
v[:,1]-=.038*ease((y-.882)/.072)*ease((abs(x+.007)-.070)/.12)
to_smooth=np.maximum(rear_scrap,active*(.22+.76*ease((radius-.92)/.44))*ease((y-.47)/.10))
for _ in range(6):
    for step in (.53,-.32):
        v+=step*to_smooth[:,None]*(adj@v/degree-v)
conformed=np.maximum(np.maximum(rear_scrap,front_scrap),active*ease((radius-.91)/.31))
pos=v[remap].copy()

crown=gate(pos[:,1],.873,1.03,.045)*ease((abs(pos[:,0]+.009)-.061)/.058)*ease((.065-pos[:,2])/.10)
pos[:,1]-=.037*crown
points=pos.tolist(); uvs=base_uv.tolist()
joint=base_j.tolist(); weight=base_w.tolist()

# Estimate the interior side of each arm individually, using that arm's moving
# cross sections. Restore shoulder-to-elbow influence on the upper arm and
# prohibit cross-arm weights on the trunk.
def assign(index,pairs):
    pairs=sorted(((n,max(0,w)) for n,w in pairs if w>1e-7),key=lambda a:-a[1])[:4]
    total=sum(w for _,w in pairs)
    pairs += [(0,0)]*(4-len(pairs))
    joint[index]=[n for n,_ in pairs]
    weight[index]=[w/total for _,w in pairs]

for k,(a,b,c) in enumerate(pos):
    if b<.12 or b>.58: continue
    side='R' if a<.003 else 'L'
    lateral=abs(a-.003)
    on_right=side=='R'
    edge=interp(b,(.12,.215),(.22,.175),(.33,.166 if on_right else .154),(.40,.155 if on_right else .149),(.53,.144))
    arm_mix=float(ease((lateral-edge+.014)/.031))
    blend=float(gate(b,.12,.573,.095))
    if blend<1e-4: continue
    old=defaultdict(float)
    for n,w in zip(joint[k],weight[k]):old[n]+=w*(1-blend)
    elbow=(1-ease((b-.175)/.13))*.80
    old[jid('Spine')]+=blend*(1-arm_mix)
    old[jid('UpperArm.'+side)]+=blend*arm_mix*(1-elbow)
    old[jid('Forearm.'+side)]+=blend*arm_mix*elbow
    assign(k,old.items())

# Capture matching perimeter color from the original texture.
image=g['images'][0]; lookup=g['bufferViews'][image['bufferView']]
offset=lookup.get('byteOffset',0)
tex=np.array(Image.open(BytesIO(raw[offset:offset+lookup['byteLength']])).convert('RGB'))/255
def lin(v):return np.where(v>.04045,((v+.055)/1.055)**2.4,v/12.92)
def sample(uv):
    i,j=(np.asarray(uv)%1*[tex.shape[1]-1,tex.shape[0]-1]).astype(int)
    return lin(tex[j,i])

faces=base_faces

# Correct all remaining scalp weights. Front strands and the forehead belong
# to the head. The repaired neck transitions smoothly to the upper back.
def scalp_weights(y):
    head=float(ease((y-.548)/.128))
    neck=float(ease((y-.49)/.071))
    return [(jid('Head'),head),(jid('Neck'),(1-head)*neck),(jid('Spine'),(1-head)*(1-neck))]
for k,(x,y,z) in enumerate(points):
    if y>.597 or (y>.494 and z<-.058 and (abs(x)<.118 or y>.557)):
        assign(k,scalp_weights(y))

def add_array(value,kind,component,boxtest=False):
    global raw
    value=np.ascontiguousarray(value)
    raw.extend(b'\x00'*((-len(raw))%4)); start=len(raw)
    raw.extend(value.tobytes())
    bv=len(g['bufferViews'])
    g['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':value.nbytes})
    acc={'bufferView':bv,'componentType':component,'count':len(value),'type':kind}
    if boxtest:
        shaped=value.reshape(len(value),-1)
        acc.update(min=shaped.min(axis=0).tolist(),max=shaped.max(axis=0).tolist())
    g['accessors'].append(acc)
    return len(g['accessors'])-1
def normals(pos,faces,weld=True):
    if weld:
        _,k,idx=np.unique(np.round(pos,5),axis=0,return_index=True,return_inverse=True)
        v=pos[k];t=idx[faces]
    else:
        idx=np.arange(len(pos));v=pos;t=faces
    n=np.zeros(v.shape)
    c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    for q in range(3):np.add.at(n,t[:,q],c)
    return normalize(n)[idx]
def make_primitive(pos,face,joint,weight,layer,material,computed_normals):
    pos=np.array(pos,dtype='<f4')
    face=np.array(face,dtype=np.int64)
    used,inv=np.unique(face,return_inverse=True)
    pos=pos[used]; face=inv.reshape(-1,3)
    attrs=dict(POSITION=add_array(pos,'VEC3',5126,True))
    # Casting normals here preserves float32 even if the normal reducer used float64.
    attrs['NORMAL']=add_array(computed_normals[used].astype('<f4'),'VEC3',5126)
    attrs['JOINTS_0']=add_array(np.asarray(joint,dtype='u1')[used],'VEC4',5121)
    attrs['WEIGHTS_0']=add_array(np.asarray(weight,dtype='<f4')[used],'VEC4',5126)
    key,data=layer
    attrs[key]=add_array(np.asarray(data,dtype='<f4')[used], 'VEC2' if key=='TEXCOORD_0' else 'VEC3',5126)
    return dict(attributes=attrs,indices=add_array(face.ravel().astype('<u2'),'SCALAR',5123),material=material)

from scipy.interpolate import CubicSpline

cap_points=[];cap_faces=[];cap_color=[];cap_w=[];cap_joint=[]
def append_colored(pos,col,weights):
    idx=len(cap_points)
    cap_points.append(pos)
    cap_color.append(col)
    existing_pairs=[(k,v) for k,v in weights if v>1e-7]
    total=sum(v for _,v in existing_pairs)
    existing_pairs += [(0,0)]*(4-len(existing_pairs))
    cap_joint.append([k for k,_ in existing_pairs])
    cap_w.append([w/total for _,w in existing_pairs])
    return idx

# Blend out the old dye and burnt-in shadows where the former hair was
# compressed; the face and unmodified body keep their original atlas pixels.
image_mask=Image.new('L',(tex.shape[1],tex.shape[0]))
hair_mask=Image.new('L',(tex.shape[1],tex.shape[0]))
paint=ImageDraw.Draw(image_mask)
hair_paint=ImageDraw.Draw(hair_mask)
for tri in base_faces:
    u=base_uv[tri]
    if np.ptp(u,axis=0).max()>.18:continue
    x,y,z=base_pos[tri].mean(0)
    amount=conformed[remap[tri]].mean()
    protected=ease((z-.024)/.070)
    dye=gate(y,.465,.972,.079)*ease((abs(x+.005)-.051)/.070)*(1-protected)
    rear=ease((.033-z)/.081)*gate(y,.470,.950,.042)
    if max(dye,amount,rear)<.019:continue
    xy=[tuple(i) for i in (u*[tex.shape[1]-1,tex.shape[0]-1])]
    scalp=ease((y-.653+.014*ease((-z-.018)/.118))/.055)
    skin_strength=gate(y,.459,.725,.055)*(1-scalp)*max(amount,dye,rear*.99)
    scalp_strength=scalp*max(amount,dye*.92,rear*.93)
    if skin_strength>.015:paint.polygon(xy,fill=int(254*skin_strength))
    if scalp_strength>.015:hair_paint.polygon(xy,fill=int(246*scalp_strength))
mask=np.asarray(image_mask.filter(ImageFilter.GaussianBlur(2.65)))[...,None]/255
hmask=np.asarray(hair_mask.filter(ImageFilter.GaussianBlur(2.15)))[...,None]/255
skin_tint=np.array([.747,.566,.479])
warm_blonde=np.array([.756,.672,.526])
# Retain fine variation so the resurfaced atlas does not read as a solid fill.
small=tex-np.asarray(Image.fromarray(np.uint8(tex*255)).filter(ImageFilter.GaussianBlur(4.5)))/255
recolored=(tex*(1-mask)+mask*(skin_tint+small*.30))
recolored=np.uint8(np.clip((recolored*(1-hmask)+hmask*(warm_blonde+small*.24))*255,0,255))
encoded=BytesIO()
Image.fromarray(recolored).save(encoded,format='JPEG',quality=94,subsampling=0,optimize=True)
image_bytes=encoded.getvalue()
raw.extend(b'\x00'*((-len(raw))%4))
image['bufferView']=len(g['bufferViews'])
image['mimeType']='image/jpeg'
g['bufferViews'].append({'buffer':0,'byteOffset':len(raw),'byteLength':len(image_bytes)})
raw.extend(image_bytes)
g['materials'][0]['pbrMetallicRoughness']['roughnessFactor']=.81

# The two pigtails are independent pieces with their own roots, curved tapered
# locks, and a head-to-tail weight gradient. Layers of locks continue the
# direction of the larger plume and preserve the color split seen from behind.
def pony(side,sign):
    offset=(.008 if side=='L' else -.009)
    root_x=sign*.109-.009
    ctrl=np.array([[root_x,.871+offset,-.090],
                   [sign*.184-.009,.901+offset,-.103],
                   [sign*.212-.009,.861+offset,-.123],
                   [sign*.219-.009,.771+offset,-.139],
                   [sign*.216-.009,.692+offset,-.160],
                   [sign*.228-.009,.632+offset,-.197],
                   [sign*(.246 if side=='L' else .271)-.009,.599+offset,-.228]])
    t=np.linspace(0,1,len(ctrl))
    curve=CubicSpline(t,ctrl,axis=0)
    pigment=np.array([.018,.25,.42]) if side=='L' else np.array([.52,.028,.067])
    blonde=np.array([.67,.514,.307])
    r0=.022 if side=='L' else .021
    def section(t):
        point=curve(t)
        if t<.15:point[0]-=sign*.020*(1-ease(t/.15))
        tangent=normalize(curve(t,1))
        u=normalize(np.cross(tangent,[0,0,1]))
        v=np.cross(tangent,u)
        radius=interp(t,(0,r0),(.16,.052),(.32,.056),(.55,.054),(.75,.041),(.90,.022),(1,.001))
        return point,u,v,radius
    tau=np.pi*2
    def lock(angle,scale,start,end,seed,core=False):
        rings=38 if core else 27
        slices=26 if core else 9
        first=len(cap_points)
        for i,t in enumerate(np.linspace(start,end,rings)):
            point,u,v,radius=section(t)
            w=i/(rings-1)
            spin=angle+(.72+.16*np.sin(7*seed))*t
            if not core:
                spread=.69+.31*ease(t/.16)
                point=point+(np.cos(spin)*u+.82*np.sin(spin)*v)*radius*spread
                point+=(np.sin(t*28+seed)*v+np.cos(t*13+seed)*u)*radius*.20*ease((t-.32)/.38)
                scale_factor=scale*(.53+.47*np.sin(np.pi*w)**.52)*ease((1.017-w)/.15)*ease((w+.015)/.13)
            else:
                scale_factor=1
            for k in range(slices):
                a=tau*k/slices
                rr=max(.00015,radius*scale_factor)*(1+.09*np.sin(a*7-t*3+seed)+.048*np.cos(a*13+t*6))
                position=point+rr*(np.cos(a)*u+.82*np.sin(a)*v)
                dyed=ease((t-.38+.045*np.sin(a*3+seed))/.37)
                stripe=.89+.13*np.cos(a*(12 if core else 4)+.75*np.sin(t*12+seed))+.055*np.cos(a*7)
                col=((1-dyed)*blonde+dyed*pigment)*stripe
                if core and t<.06:col*=.70+.30*ease(t/.06)
                swing=.99*ease((t-.015)/.75)
                append_colored(position,col,[(jid('Head'),1-swing),(jid('Hair.'+side),swing)])
        for a in range(rings-1):
            for k in range(slices):
                j=first+a*slices+k
                l=first+a*slices+(k+1)%slices
                cap_faces.extend([(j,l,j+slices),(l,l+slices,j+slices)])
        cap_faces.extend((first,first+i+1,first+i) for i in range(1,slices-1))
        last=first+(rings-1)*slices
        cap_faces.extend((last,last+i,last+i+1) for i in range(1,slices-1))
    lock(0,1,0,1,0,True)
    for i in range(16):
        lock(i*tau/16,.22+.075*np.sin(i*5),.11+.09*(.5+.5*np.sin(i*4)),.80+.195*(.5+.5*np.sin(i*8)),i)
    # Narrow tie at the top, separate from the dyed ends.
    point,u,v,radius=section(.061)
    tangent=np.cross(u,v)
    start=len(cap_points)
    for i in range(7):
        for j in range(24):
            a=tau*j/24;b=tau*i/7
            rad=.030+.0036*np.cos(b)
            append_colored(point+(np.cos(a)*u+.83*np.sin(a)*v)*rad+tangent*.004*np.sin(b),
                           pigment*.65,[(jid('Head'),1.)])
    for i in range(7):
        for j in range(24):
            a=start+i*24+j;b=start+i*24+(j+1)%24
            c=start+((i+1)%7)*24+j;d=start+((i+1)%7)*24+(j+1)%24
            cap_faces.extend([(a,b,c),(b,d,c)])
pony('R',-1)
pony('L',1)
mat=len(g['materials'])
g['materials'].append({'name':'Scalp and ponytails','doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.75}})
# Calculate across the seam before splitting the two material primitives.
combined=len(points)
all_norm=normals(np.array(points+cap_points,dtype='<f4'),np.vstack([faces,np.array(cap_faces)+combined]))
g['meshes'][0]['primitives'][0]=make_primitive(points,faces,joint,weight,('TEXCOORD_0',uvs),0,all_norm[:combined])
g['meshes'][0]['primitives'].append(make_primitive(cap_points,cap_faces,cap_joint,cap_w,('COLOR_0',cap_color),mat,all_norm[combined:]))
def compact():
    global raw
    # Drop replaced geometry, texture, and animation data from the old GLB.
    accessors={}
    views={}
    packed=bytearray()
    def use_view(index):
        if index not in views:
            old=g['bufferViews'][index]
            packed.extend(b'\x00'*((-len(packed))%4))
            offset=len(packed)
            start=old.get('byteOffset',0)
            packed.extend(raw[start:start+old['byteLength']])
            views[index]={**old,'byteOffset':offset}
        return list(views).index(index)
    def use_accessor(index):
        if index not in accessors:
            old=g['accessors'][index]
            accessors[index]={**old,'bufferView':use_view(old['bufferView'])}
        return list(accessors).index(index)
    for mesh in g['meshes']:
        for primitive in mesh['primitives']:
            primitive['attributes']={k:use_accessor(v) for k,v in primitive['attributes'].items()}
            primitive['indices']=use_accessor(primitive['indices'])
    for animation in g['animations']:
        for sampler in animation['samplers']:
            sampler['input']=use_accessor(sampler['input'])
            sampler['output']=use_accessor(sampler['output'])
    for skin in g['skins']:
        skin['inverseBindMatrices']=use_accessor(skin['inverseBindMatrices'])
    for image in g['images']:
        image['bufferView']=use_view(image['bufferView'])
    g['accessors']=list(accessors.values())
    g['bufferViews']=list(views.values())
    raw=packed

def save(path):
    compact()
    g['buffers'][0]['byteLength']=len(raw)
    manifest=json.dumps(g,separators=(',',':')).encode()
    manifest+=b' '*((-len(manifest))%4)
    raw.extend(b'\x00'*((-len(raw))%4))
    full=struct.pack('<4sII',b'glTF',2,28+len(manifest)+len(raw))+struct.pack('<I4s',len(manifest),b'JSON')+manifest+struct.pack('<I4s',len(raw),b'BIN\x00')+raw
    Path(path).write_bytes(full)
if __name__=='__main__':
    save('../qa/sculpt.glb')
