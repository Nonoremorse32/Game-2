import argparse
from copy import deepcopy
from io import BytesIO

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from mesh import Model, dense_normals, fair, norm, smoothstep, weld
from hands22 import rebuild


def band(x, low, high, fade):
    return smoothstep((x-low)/fade)*smoothstep((high-x)/fade)


def shape(parts):
    lengths = np.array([len(p['POSITION']) for _, p in parts])
    offsets = np.r_[0, np.cumsum(lengths)]
    p = np.concatenate([p['POSITION'] for _, p in parts])
    f = np.vstack([p['triangles']+offset for (_,p),offset in zip(parts,offsets)])
    unique, groups, _, edges, _ = weld(p, f)
    v = p[unique].copy()
    x,y,z = v.T.copy()
    face_x = x+.026
    neck_x = x+.009
    face = band(y,.658,.876,.036)*smoothstep((z-.033)/.063)*(1-smoothstep((abs(face_x)-.071)/.042))
    neck = band(y,.566,.764,.044)*(1-smoothstep((abs(neck_x)-.076)/.050))
    base = band(y,.520,.617,.044)*(1-smoothstep((abs(neck_x)-.087)/.070))
    temple = band(y,.722,.855,.042)*smoothstep((z+.022)/.055)*smoothstep((abs(face_x)-.066)/.043)
    cheek = band(y,.694,.772,.031)*smoothstep((z-.022)/.067)*smoothstep((abs(face_x)-.037)/.042)
    v[:,0] -= .081*face_x*temple + .052*face_x*cheek

    # Give the underside of the jaw room to turn into the throat. Shorten the
    # straight line from the back of the skull with a fuller, rounder occiput.
    below_jaw = band(y,.611,.683,.032)*smoothstep((z-.006)/.048)*np.exp(-(face_x/.068)**2)
    v[:,2] -= .0066*below_jaw
    nape = band(y,.606,.752,.046)*(1-smoothstep((z+.066)/.044))
    v[:,2] += .008*nape*np.exp(-((y-.657)/.043)**2)
    v[:,2] -= .006*nape*np.exp(-((y-.733)/.028)**2)
    v[:,0] -= neck_x*.062*neck*band(y,.582,.690,.034)
    v[:,1] -= .006*base*(1-smoothstep((z+.034)/.10))
    orbital = np.exp(-((abs(face_x)-.045)/.030)**4-((y-.787)/.016)**4)*face
    # Slightly recess the sockets and preserve the existing nose silhouette.
    v[:,2] -= .0044*orbital
    # Round and tuck the upper neck behind the jaw so the face has a distinct
    # lower edge in profile and the base of the skull is not carried by a wedge.
    upper = band(y,.632,.774,.046)*band(z,-.107,.045,.044)
    upper *= smoothstep((abs(neck_x)-.029)/.051)
    v[:,0] -= neck_x * .22 * upper
    v[:,2] += .011*band(y,.635,.750,.044)*(1-smoothstep((z+.061)/.051))
    v[:,2] -= .005*band(y,.647,.716,.029)*smoothstep((z-.012)/.050)
    jaw_drop=band(y,.650,.725,.033)*smoothstep((z-.021)/.052)*np.exp(-(face_x/.072)**2)
    v[:,1] -= .0065*jaw_drop

    nose = smoothstep((z-.045)/.062)
    bridge = np.exp(-(face_x/.016)**2-((y-.775)/.035)**2)
    tip = np.exp(-(face_x/.018)**2-((y-.745)/.015)**2)
    nostrils = np.exp(-((abs(face_x)-.014)/.008)**2-((y-.734)/.0046)**2)
    v[:,2] += nose*(.011*bridge+.012*tip-.004*nostrils)
    upper_cheek = np.exp(-((abs(face_x)-.050)/.031)**2-((y-.751)/.019)**2)
    chin = np.exp(-(face_x/.033)**2-((y-.678)/.012)**2)
    lips = np.exp(-(face_x/.024)**4-((y-.711)/.009)**2)
    lip_fold = np.exp(-(face_x/.029)**4-((y-.713)/.0024)**2)
    v[:,2] += nose*(.0075*upper_cheek+.0050*chin+.0057*lips-.0021*lip_fold)

    joints = np.concatenate([part['JOINTS_0'] for _,part in parts])[unique]
    weights = np.concatenate([part['WEIGHTS_0'] for _,part in parts])[unique]
    upper_arm = np.sum(weights*np.isin(joints,[7,13]),axis=1)
    # Pull the torso wall inward and trim the inner upper arm toward its
    # own center. Weighting keeps the hollow open when the arm swings.
    across=np.abs(x+.012)
    axilla=band(y,.267,.487,.064)*band(across,.135,.246,.045)*band(z,-.130,.049,.046)
    skin_wall = (1-smoothstep((upper_arm-.12)/.53))*axilla
    inner_arm = smoothstep((upper_arm-.36)/.45)*axilla*(1-smoothstep((across-.194)/.051))
    v[:,0] += np.sign(x+.012)*(.026*inner_arm-.021*skin_wall)
    v[:,1] += .009*axilla*np.exp(-((across-.176)/.027)**2)
    v[:,2] -= .008*axilla*smoothstep((z+.057)/.083)
    strength = np.maximum.reduce([face*.75,neck*.85,base*.55,temple*.73,upper*.94,axilla*.90])
    v = fair(v, edges, strength, 26)
    # Relax the pinched fold where the old side lock joined the jaw.
    join = band(y,.694,.790,.027)*band(z,-.034,.058,.029)
    join *= smoothstep((abs(face_x)-.057)/.037)
    v = fair(v, edges, join*.92, 52)
    strength = np.maximum(strength,join)

    p = v[groups]
    n = dense_normals(p, f)
    mix = strength[groups,None]
    for i, (_, part) in enumerate(parts):
        s=slice(offsets[i],offsets[i+1])
        part['POSITION'] = p[s]
        part['NORMAL'] = norm(part['NORMAL']*(1-mix[s])+n[s]*mix[s])


def paint_surface(xyz, original, blink=False):
    x,y,z = xyz.T
    side = np.where(x<-.026,-1,1)
    a = abs(x+.026)
    face = band(y,.660,.866,.032)*smoothstep((z-.024)/.043)*(1-smoothstep((a-.082)/.025))
    # Remove the contour and makeup from the source photo. Add back small
    # tonal changes while keeping the skin grain of the texture atlas.
    skin = np.tile([.855,.656,.570], (len(x),1))
    skin += (.011*np.cos((x+.026)*27)+.026*(y-.76))[:,None]
    skin += np.exp(-(a/.012)**2-((y-.751)/.031)**2)[:,None]*[.024,.021,.018]
    skin -= np.exp(-((a-.018)/.008)**2-((y-.748)/.022)**2)[:,None]*[.027,.022,.018]
    cheek = np.exp(-((a-.061)/.034)**2-((y-.751)/.026)**2)
    skin += cheek[:,None]*[.027,-.016,-.010]
    skin += np.clip(original - np.array([.85,.65,.57]),-.019,.019)*.18
    nose = np.exp(-((a-.011)/.009)**2-((y-.734)/.0048)**2)
    skin -= nose[:,None]*[.083,.075,.065]

    def layer(color, weight):
        skin[:] = skin*(1-weight[:,None])+np.broadcast_to(color,skin.shape)*weight[:,None]

    # Eyes follow the face's proportions. A little of the original makeup
    # palette reads at game distance as soft shadow rather than a jagged rim.
    u = (a-.045)/.026
    v = y-.788-.0020*side-.0026*u
    lid = np.maximum(0,1-u*u)**.78
    upper, lower = .0069*lid, -.0055*lid
    valid = 1-smoothstep((abs(u)-.98)/.16)
    tint=np.where(side[:,None]>0,[.30,.37,.51],[.53,.24,.29])
    shadow=np.exp(-((v-.0066)/.0071)**2-((u-.27)/.91)**4)*.25
    layer(tint,shadow)
    white = smoothstep((v-lower+.0008)/.0014)*smoothstep((upper-v+.0008)/.0014)*valid
    sclera = np.tile([.842,.828,.806],(len(x),1)) + np.clip(v,-.007,.007)[:,None]*[-4,-5,-6]
    if blink: white*=0
    layer(sclera,white*.97)
    r = np.hypot((a-.045)-side*.0008,v-.0003)
    layer([.145,.283,.353],white*(1-smoothstep((r-.0075)/.0010)))
    layer([.245,.470,.551],white*(1-smoothstep((r-.0059)/.0012))*.85)
    layer([.082,.102,.145],white*(1-smoothstep((r-.0034)/.0008)))
    light=np.exp(-(((a-.045)-side*.0023)/.0017)**2-((v-.0022)/.0015)**2)
    layer([.99,.97,.94],white*light)
    layer([.46,.62,.67],white*np.exp(-(((a-.045)+side*.0030)/.0015)**2-((v+.0035)/.0009)**2)*.51)
    line = lower*.65 if blink else upper+.0007
    liner = np.exp(-((v-line)/.00165)**2)*valid
    layer([.189,.121,.132],liner*.90)
    if not blink:
        layer([.42,.266,.265],np.exp(-((v-lower)/.0011)**2)*valid*.42)
    brow_u = (a-.045)/.026
    brow_y = .808 + side*.0018+.0034*np.exp(-((brow_u-.36)/.60)**2) + .0012*brow_u
    brow_w = .0026*(1-smoothstep((brow_u-.27)/.95))+.0010
    brow = np.exp(-((y-brow_y)/brow_w)**2)*(1-smoothstep((abs(brow_u)-.83)/.32))
    brow *= .92+.08*np.cos(x*1990+(y-brow_y)*780)
    layer([.30,.198,.157],brow*.83)

    # Rose lipstick and a narrow, gently upturned center seam.
    mouth_x = (x+.026)/.025
    smile = .712+.0044*mouth_x**2 + .0009*mouth_x
    lip_y = y-smile
    region = np.maximum(0,1-mouth_x*mouth_x)
    cupid = .0046*region*(.74+.26*np.sin(8*abs(mouth_x)))
    mouth = smoothstep((cupid-lip_y+.0008)/.0014)*smoothstep((lip_y+.0060*region+.0007)/.0013)
    mouth *= 1-smoothstep((abs(mouth_x)-.90)/.18)
    layer([.606,.289,.294],mouth*.86)
    layer([.359,.142,.167],np.exp(-((lip_y-.00055)/.0012)**2)*mouth*.85)
    layer([.72,.392,.371],np.exp(-((lip_y+.0030)/.0017)**2-(mouth_x/.50)**2)*mouth*.37)

    # Erase leftover image fringes below the side of the blonde cap. The
    # upper edge follows the temple; the frontal bangs remain above it.
    side_skin = band(y,.675,.793,.027)*band(z,-.063,.090,.040)*smoothstep((a-.060)/.028)
    side_skin *= 1-smoothstep((y-(.753+.72*(.035-z)))/.025)
    jaw = band(y,.663,.752,.025)*smoothstep((z-.003)/.041)
    jaw *= 1-smoothstep((a-.087)/.029)
    blend = np.maximum.reduce([face,side_skin*.94,jaw*.96])
    painted = original*(1-blend[:,None])+skin*blend[:,None]
    return painted


def texture(model, part):
    source = model.texture()
    xyz = part['POSITION']
    # Project the face into a dedicated atlas. The scan overlaps old UV
    # islands at the eye corners and temples, so repainting those original
    # islands also changes unrelated parts of the scalp.
    source_uv = part['TEXCOORD_0'].copy()
    x,y,z=xyz.T
    coordinates=np.column_stack([np.arctan2(x+.026,z+.076),y])
    coordinates -= coordinates.min(0)
    coordinates /= np.maximum(1e-6,coordinates.max(0))
    coordinates=coordinates*.965+.0175
    atlas_uv=coordinates.copy()
    atlas_uv[:,1]*=.5
    part['TEXCOORD_0']=atlas_uv.astype('<f4')
    w,h=896,896
    uv=coordinates*[w-1,h-1]
    original_scale=np.array([source.shape[1]-1,source.shape[0]-1])
    out=np.zeros((h,w,3))
    closed=np.zeros_like(out)
    closest=np.full((h,w),-1.,dtype=float)
    for face in part['triangles']:
        tri = uv[face]
        start=np.maximum(0,np.floor(tri.min(0)).astype(int))
        stop=np.minimum([w-1,h-1],np.ceil(tri.max(0)).astype(int))
        yy,xx=np.mgrid[start[1]:stop[1]+1,start[0]:stop[0]+1]
        a,b=tri[1:]-tri[0]
        det=a[0]*b[1]-a[1]*b[0]
        if abs(det)<1e-8: continue
        u=((xx-tri[0,0])*b[1]-(yy-tri[0,1])*b[0])/det
        v=(a[0]*(yy-tri[0,1])-a[1]*(xx-tri[0,0]))/det
        inside=(u>=0)&(v>=0)&(u+v<=1)
        if not np.any(inside): continue
        xx,yy=xx[inside],yy[inside]
        bary=np.column_stack([1-u[inside]-v[inside],u[inside],v[inside]])
        coords=bary@xyz[face]
        radius=np.hypot(coords[:,0]+.026,coords[:,2]+.076)
        visible=radius>closest[yy,xx]
        if not np.any(visible):continue
        xx,yy=xx[visible],yy[visible]
        closest[yy,xx]=radius[visible]
        texel=np.rint((bary[visible]@source_uv[face])*original_scale).astype(int)
        original=source[texel[:,1],texel[:,0]]
        out[yy,xx]=paint_surface(coords[visible],original)
        closed[yy,xx]=paint_surface(coords[visible],original,blink=True)
    touched=closest>=0
    nearest=distance_transform_edt(~touched,return_distances=False,return_indices=True)
    out[~touched]=out[nearest[0][~touched],nearest[1][~touched]]
    closed[~touched]=closed[nearest[0][~touched],nearest[1][~touched]]
    atlas=np.vstack([out,closed])
    stream=BytesIO()
    Image.fromarray(np.uint8(np.clip(atlas,0,1)*255+.5)).save(stream,format='JPEG',quality=94,subsampling=0)
    pixels=stream.getvalue()
    model.buffer.extend(b'\x00'*(-len(model.buffer)%4))
    index=len(model.doc['bufferViews'])
    model.doc['bufferViews'].append({'buffer':0,'byteOffset':len(model.buffer),'byteLength':len(pixels)})
    model.buffer.extend(pixels)
    model.doc['images'].append({'bufferView':index,'mimeType':'image/jpeg'})
    material=deepcopy(model.doc['materials'][0])
    material['name']='Harley eye animation'
    material['pbrMetallicRoughness']['baseColorTexture']['index']=len(model.doc['textures'])
    material_index=len(model.doc['materials'])
    model.doc['textures'].append({'source':len(model.doc['images'])-1})
    model.doc['materials'].append(material)
    return material_index


def split_face(part):
    positions=part['POSITION'][part['triangles']]
    x,y,z=positions.mean(1).T
    paint=(y>.659)&(y<.866)&(z>-.068)&(abs(x+.026)<.148)

    def select(faces):
        indices,lookup=np.unique(faces,return_inverse=True)
        return {**{k:v[indices] for k,v in part.items() if k!='triangles'},'triangles':lookup.reshape(-1,3)}

    return select(part['triangles'][~paint]), select(part['triangles'][paint])



if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args=parser.parse_args()
    model=Model(args.source)
    parts=[(i,model.primitive(model.primitives[i])) for i in (0,4,5,6)]
    shape(parts)
    body,face=split_face(parts[0][1])
    material=texture(model,face)
    parts[0]=(0,body)
    model.primitives.append({'attributes':{},'material':material})
    hands=[(i,rebuild(model,model.primitive(model.primitives[i]),side))
           for i,side in [(1,'R'),(2,'L')]]
    model.save(args.output,[*parts,*hands,(len(model.primitives)-1,face)])
