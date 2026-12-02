from model_data import *
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.spatial.transform import Rotation as Rotation
from PIL import Image, ImageDraw, ImageFilter
from io import BytesIO
from collections import defaultdict
from scipy.sparse.csgraph import connected_components
import os
base_pos=view(attrs['POSITION']).copy()
base_norm=view(attrs['NORMAL']).copy()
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

# Clip the fused rear hair and both old ponytail lobes. An interpolated cut
# retains the real face, front pieces and shoulder surface on either side.
def field(p):
    x,y,z=p.T
    activity=ease((y-.450)/.027)
    rear_plane=interp(y,(.450,-.170),(.478,-.125),(.52,-.123),(.55,-.107),(.60,-.071),(.645,-.077),(.70,-.096),(.75,-.116),(.80,-.138),(.87,-.135),(.92,-.13))
    rear_plane+=.021*np.square(np.clip(abs(x)/.22,0,1))*(1-ease((y-.53)/.06))
    sides=interp(y,(.48,.34),(.525,.238),(.565,.171),(.60,.103),(.64,.110),(.70,.108),(.75,.116),(.84,.115),(.90,.10),(.97,.108))
    # Leaving the face-side locks intact requires a little extra room toward the front.
    neck_narrow=.039*gate(y,.534,.678,.043)*ease((.052-z)/.068)
    sides-=neck_narrow*np.where(x<0,1,.69)
    shoulder_clearance=interp(y,(.52,.080),(.60,.023),(.69,.006),(.78,.000))
    side_field=sides-abs(x+.009)+.040*ease((z-shoulder_clearance+.025)/.11)
    return np.minimum(z-rear_plane,side_field)+(1-activity)*.055

# Capture matching perimeter color from the original texture.
image=g['images'][0]; lookup=g['bufferViews'][image['bufferView']]
offset=lookup.get('byteOffset',0)
tex=np.array(Image.open(BytesIO(raw[offset:offset+lookup['byteLength']])).convert('RGB'))/255
def lin(v):return np.where(v>.04045,((v+.055)/1.055)**2.4,v/12.92)
def sample(uv):
    i,j=(np.asarray(uv)%1*[tex.shape[1]-1,tex.shape[0]-1]).astype(int)
    return lin(tex[j,i])

f=field(pos)
colors=np.array([sample(k) for k in base_uv])
color_mark=np.maximum(colors[:,2]-colors[:,0],colors[:,0]-2.7*colors[:,1])
marked=.073*ease((color_mark-.065)/.21)*gate(pos[:,1],.515,.83,.043)*ease((abs(pos[:,0]+.01)-.071)/.06)
f-=marked[keep][remap]
faces=[]
cut_points={}
def cut(a,b):
    key=tuple(sorted((a,b)))
    if key in cut_points:return cut_points[key]
    t=f[a]/(f[a]-f[b])
    idx=len(points)
    points.append(((1-t)*pos[a]+t*pos[b]).tolist())
    uvs.append(((1-t)*base_uv[a]+t*base_uv[b]).tolist())
    joint.append([]);weight.append([])
    mixed=defaultdict(float)
    for wgt,source in [(1-t,a),(t,b)]:
        for n,w in zip(joint[source],weight[source]):mixed[n]+=w*wgt
    assign(idx,mixed.items())
    cut_points[key]=idx
    return idx

cut_edges=[]
for face in base_faces:
    poly=[]; edge=[]
    for a,b in zip(face,np.roll(face,-1)):
        if f[a]>=0:poly.append(a)
        if (f[a]>=0)!=(f[b]>=0):
            idx=cut(a,b);poly.append(idx);edge.append(idx)
    if len(edge)==2:
        indices=[poly.index(k) for k in edge]
        if (indices[0]+1)%len(poly)!=indices[1]:edge.reverse()
        cut_edges.append(tuple(edge))
    for k in range(1,len(poly)-1):faces.append((poly[0],poly[k],poly[k+1]))

# Drop detached debris left from the generative mesh within the clipped volume.
_,welded=np.unique(np.round(points,5),axis=0,return_inverse=True)
farray=np.asarray(faces)
es=np.concatenate([farray[:,[0,1]],farray[:,[1,2]],farray[:,[2,0]]])
a,b=welded[es].T
graph=coo_matrix((np.ones(len(a)),(a,b)),shape=(welded.max()+1,welded.max()+1))
_,labels=connected_components(graph,directed=False)
island=labels[welded[farray[:,0]]]
population=np.bincount(island)
valid=np.flatnonzero(population>=225)
faces=farray[np.isin(island,valid)].tolist()
in_body=set(np.asarray(faces).ravel().tolist())
cut_edges=[(a,b) for a,b in cut_edges if a in in_body and b in in_body]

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

# Find the cut boundary geometrically so texture islands do not break the loop.
distinct={}
coords=[]
boundary=defaultdict(set)
ref={}
for a,b in cut_edges:
    ids=[]
    for k in (a,b):
        key=tuple(np.round(points[k],5))
        if key not in distinct:
            distinct[key]=len(coords);coords.append(np.array(points[k]));ref[distinct[key]]=k
        ids.append(distinct[key])
    i,j=ids
    if i!=j:boundary[i].add(j);boundary[j].add(i)
loops=[]
unused={tuple(sorted((i,j))) for i,neighbours in boundary.items() for j in neighbours}
while unused:
    start,cur=unused.pop();loop=[start,cur]
    while cur!=start:
        nexts=[j for j in boundary[cur] if tuple(sorted((cur,j))) in unused]
        if not nexts:break
        nex=nexts[0]
        unused.remove(tuple(sorted((cur,nex))));loop.append(nex);cur=nex
    if len(loop)>4 and loop[-1]==start:loops.append(loop[:-1])
print('cut lengths',sorted(map(len,loops),reverse=True),'points',len(distinct),flush=True)

from scipy.spatial import Delaunay
from scipy.interpolate import CubicSpline
from matplotlib.path import Path as Polygon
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

def closure_color(x,y,z):
    skin=np.array([.52,.288,.198])
    blonde=np.array([.62,.477,.270])
    scalp=ease((y-.58)/.10)
    streak=.91+.08*np.sin(230*x+29*(y-.58)**2)+.035*np.sin(519*x+90*y)
    return (1-scalp)*skin+scalp*blonde*streak

def patch(loop):
    q=np.array([coords[k] for k in loop])
    mid=q.mean(0)
    _,s,vt=np.linalg.svd(q-mid,full_matrices=False)
    if len(loop)>180:
        axes=np.array([[1,0,0],[0,1,0]]); reverse=True
    else:
        axes=vt[:2];reverse=np.cross(*axes)[2] > 0
    uv=(q-mid)@axes.T
    poly=Polygon(np.vstack([uv,uv[:1]]))
    lo=uv.min(0);hi=uv.max(0)
    step=.009 if len(loop)>180 else .004
    uu,vv=np.meshgrid(np.arange(lo[0]+step/2,hi[0],step),np.arange(lo[1]+step/2,hi[1],step))
    grid=np.column_stack([uu.ravel(),vv.ravel()])
    perimeter=cKDTree(uv)
    grid=grid[poly.contains_points(grid)&(perimeter.query(grid)[0]>.004)]
    flat=np.vstack([uv,grid])
    tri=Delaunay(flat).simplices
    tri=tri[poly.contains_points(flat[tri].mean(axis=1))]
    if reverse:tri=tri[:,::-1]
    i0=len(cap_points)
    per_col=np.array([sample(uvs[ref[k]]) for k in loop])
    for i,point in enumerate(q):
        qc=closure_color(*point)
        c=per_col[i]
        # Paint contamination from the removed pigtails should not ring the new neck.
        keep=1.0 if max(c)-min(c) < .42 else .80
        append_colored(point,keep*c+(1-keep)*qc,scalp_weights(point[1]))
    for coord in grid:
        dist,index=perimeter.query(coord,k=min(12,len(uv)))
        inv=1/np.maximum(.001,dist)**2; inv/=inv.sum()
        surface=mid+coord@axes
        if len(loop)>180:
            x,y,_=surface
            reference_z=np.dot(inv,q[index,2])
            back_z=interp(y,(.46,-.123),(.52,-.125),(.55,-.110),(.60,-.076),(.655,-.097),(.71,-.132),(.78,-.158),(.84,-.168),(.90,-.125),(.95,-.07))
            width=interp(y,(.50,.22),(.57,.14),(.61,.073),(.67,.097),(.73,.116),(.80,.122),(.89,.119),(.95,.08))
            shaped=back_z+min(.074,(x+.009)**2/width**2*.050)
            t=ease(dist[0]/.048)
            surface[2]=(1-t)*reference_z+t*shaped
        else:
            surface+=np.dot(inv,(q[index]-mid)@vt[2])*vt[2]
        csum=np.mean(per_col[index],axis=0)
        keep=.61*(1-ease(dist[0]/.022))
        append_colored(surface,keep*csum+(1-keep)*closure_color(*surface),scalp_weights(surface[1]))
    cap_faces.extend((tri+i0).tolist())

for loop in loops:
    if len(loop)>5:
        try:patch(loop)
        except (ValueError,RuntimeError) as exc: print('skipped cap',len(loop),exc)

# Remove the residual dye from the retained skin surface with a feathered
# localized mask. Keep the rest of the original texture atlas unchanged.
image_mask=Image.new('L',(tex.shape[1],tex.shape[0]))
paint=ImageDraw.Draw(image_mask)
pa=np.asarray(points)
ua=np.asarray(uvs)
face_array=np.asarray(faces)
centroid=pa[face_array].mean(axis=1)
cx,cy,cz=centroid.T
candidate=gate(cy,.49,.702,.042)*ease((abs(cx+.005)-.047)/.050)*ease((.071-cz)/.050)
for k in np.flatnonzero(candidate>.02):
    uv=ua[face_array[k]]
    color=sample(uv.mean(axis=0))
    dye=max(color[2]-color[0],color[0]-2.0*color[1], .045)
    opacity=candidate[k]*ease((dye-.015)/.118)
    if opacity>.022:
        xy=uv*[tex.shape[1]-1,tex.shape[0]-1]
        if np.ptp(xy,axis=0).max()<45:paint.polygon([tuple(i) for i in xy],fill=int(255*opacity))
mask=np.asarray(image_mask.filter(ImageFilter.GaussianBlur(1.35)))[...,None]/255
skin_tint=np.array([.783,.601,.514])
recolored=np.uint8(np.clip((tex*(1-mask)+mask*skin_tint)*255,0,255))
encoded=BytesIO()
Image.fromarray(recolored).save(encoded,format='JPEG',quality=94,subsampling=0,optimize=True)
image_bytes=encoded.getvalue()
raw.extend(b'\x00'*((-len(raw))%4))
image['bufferView']=len(g['bufferViews'])
image['mimeType']='image/jpeg'
g['bufferViews'].append({'buffer':0,'byteOffset':len(raw),'byteLength':len(image_bytes)})
raw.extend(image_bytes)
g['materials'][0]['pbrMetallicRoughness']['roughnessFactor']=.81

def surface(rings, material):
    segments=72
    heights=np.array([r[0] for r in rings])
    profile=CubicSpline(heights,np.array(rings)[:,1:],axis=0,bc_type='natural')
    first=len(cap_points)
    rows=50
    for y in np.linspace(heights[0],heights[-1],rows):
        rx,center,depth,cx=profile(y)
        for j in range(segments):
            angle=2*np.pi*j/segments
            x=cx+max(.0009,rx)*np.sin(angle)
            z=center+max(.0009,depth)*np.cos(angle)
            color=material(x,y,z,angle)
            append_colored([x,y,z],color,scalp_weights(y))
    for i in range(rows-1):
        for j in range(segments):
            a=first+i*segments+j;b=first+i*segments+(j+1)%segments
            cap_faces.extend([(a,b,a+segments),(b,b+segments,a+segments)])
    # Close the two tiny terminal rings.
    cap_faces.extend((first,first+j+1,first+j) for j in range(1,segments-1))
    last=first+(rows-1)*segments
    cap_faces.extend((last,last+j,last+j+1) for j in range(1,segments-1))

def neck_color(x,y,z,angle):
    reference=np.array([.535,.292,.198])
    return reference*(1+.065*np.cos(angle-.35)+.020*np.sin(angle*4+y*16))

surface([
    (.520,.091,-.016,.059,-.009),(.547,.103,-.021,.067,-.012),
    (.573,.088,-.023,.074,-.013),(.606,.081,-.021,.079,-.014),
    (.641,.084,-.022,.074,-.014),(.661,.089,-.030,.067,-.014),
    (.686,.074,-.025,.060,-.013),(.699,.047,-.021,.042,-.012)
],neck_color)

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
                   [sign*.220-.009,.625+offset,-.197],
                   [sign*(.244 if side=='L' else .264)-.009,.593+offset,-.228]])
    t=np.linspace(0,1,len(ctrl))
    curve=CubicSpline(t,ctrl,axis=0)
    pigment=np.array([.018,.25,.42]) if side=='L' else np.array([.52,.028,.067])
    blonde=np.array([.67,.514,.307])
    r0=.022 if side=='L' else .021
    def section(t):
        point=curve(t)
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
            rad=.027+.0036*np.cos(b)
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
