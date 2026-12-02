import numpy as np

from mesh import dense_normals, fair, norm, ordered_perimeter, smoothstep, stitch, weld
import dorsal_repair as topology


def joint_positions(model):
    nodes = model.doc['nodes']
    parent = {c:i for i,n in enumerate(nodes) for c in n.get('children',[])}
    def position(i):
        p = np.array(nodes[i].get('translation',[0,0,0]),dtype=float)
        return p+position(parent[i]) if i in parent else p
    joints = model.doc['skins'][0]['joints']
    return {nodes[i]['name']:(j,position(i)) for j,i in enumerate(joints)}


def smooth_union(a,b,blend):
    overlap = np.maximum(blend-abs(a-b),0)/blend
    return np.minimum(a,b)-overlap**2*blend*.25


def finger_distance(p,points,radii):
    length = np.linalg.norm(np.diff(points,axis=0),axis=1)
    cumulative = np.r_[0,np.cumsum(length)]
    distance = np.full(len(p),np.inf)
    reach = np.zeros(len(p))
    for start,delta,span,l,r,next_r in zip(points,np.diff(points,axis=0),cumulative,length,radii,radii[1:]):
        t=np.clip((p-start)@delta/l**2,0,1)
        d=np.linalg.norm(p-start-t[:,None]*delta,axis=1)-(r+t*(next_r-r))
        near=d<distance
        reach[near]=span+l*t[near]
        distance=np.minimum(distance,d)
    return distance,reach,cumulative


def implicit_surface(field,x,y,z):
    shape=(len(x),len(y),len(z))
    grid=np.stack(np.meshgrid(x,y,z,indexing='ij'),axis=-1).reshape(-1,3)
    values=field(grid)
    matrix=np.arange(len(grid)).reshape(shape)
    cubes=np.stack([matrix[a:len(x)-1+a,b:len(y)-1+b,c:len(z)-1+c]
        for a,b,c in ((0,0,0),(1,0,0),(1,1,0),(0,1,0),(0,0,1),(1,0,1),(1,1,1),(0,1,1))],axis=-1)
    cubes=cubes.reshape(-1,8)
    inside=values[cubes]<0
    cubes=cubes[inside.any(1)&~inside.all(1)]
    tetrahedra=((0,1,2,6),(0,2,3,6),(0,3,7,6),(0,7,4,6),(0,4,5,6),(0,5,1,6))
    vertices=[]
    faces=[]
    cache={}
    def crossing(a,b):
        edge=(min(a,b),max(a,b))
        if edge not in cache:
            t=values[a]/(values[a]-values[b])
            cache[edge]=len(vertices)
            vertices.append(grid[a]+t*(grid[b]-grid[a]))
        return cache[edge]
    for tet in tetrahedra:
        for ids in cubes[:,tet]:
            inside=values[ids]<0
            a,b=ids[inside],ids[~inside]
            if len(a)==1:
                faces.append([crossing(a[0],j) for j in b])
            elif len(b)==1:
                faces.append([crossing(b[0],j) for j in a])
            elif len(a)==2:
                ab,ac,bd,be=(crossing(i,j) for i,j in ((a[0],b[0]),(a[0],b[1]),(a[1],b[0]),(a[1],b[1])))
                faces.extend([(ab,bd,be),(ab,be,ac)])
    vertices=np.array(vertices)
    faces=np.array(faces)
    tri=vertices[faces]
    normal=norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]))
    mid=tri.mean(1)
    flipped=field(mid+normal*.0006)<field(mid-normal*.0006)
    faces[flipped]=faces[flipped,::-1]
    return vertices,faces


def rebuild(model, old, side):
    joints=joint_positions(model)
    sign=-1 if side=='R' else 1
    hand=joints['Hand.'+side][0]
    center=np.array([-.340,-.031,.001]) if side=='R' else np.array([.310,-.031,-.045])
    specifications=[
        ('Index',[.0096,.0085,.0075,.0066,.0047],.017),
        ('Middle',[.0097,.0086,.0076,.0067,.0050],.018),
        ('Ring',[.0094,.0083,.0074,.0065,.0047],.016),
        ('Little',[.0082,.0075,.0067,.0059,.0045],.013),
        ('Thumb',[.0130,.0113,.0097,.0083,.0059],.011),
    ]
    fingers=[]
    for name,radius,length in specifications:
        ids,nodes=zip(*(joints[f'{name}{i}.{side}'] for i in (1,2,3)))
        nodes=np.array(nodes)
        end=nodes[-1]+norm(nodes[-1]-nodes[-2])*length
        root=nodes[0]+norm(nodes[0]-nodes[1])*(.018 if name=='Thumb' else .010)
        if name=='Thumb': root[2]-=.008
        fingers.append((ids,np.vstack([root,nodes,end]),np.array(radius)))

    def palm(p):
        q=p-center
        q[:,0]-=(p[:,1]+.031)*(-sign*.20)
        radii=np.array([.022,.051,.039])
        scaled=q/radii
        return (np.linalg.norm(scaled,axis=1)-1)*.024

    def field(p):
        hand_field=palm(p)
        for _,spine,radius in fingers:
            distance,_,_=finger_distance(p,spine,radius)
            hand_field=smooth_union(hand_field,distance,.007)
        return hand_field

    # Keep the existing cuff and join the new surface to its exact cut ring.
    topology.field=lambda p:p[:,1]-.0092
    cutoff,_=topology.clip(old)
    _,upper_source=next((closed,ids) for closed,ids in topology.rings(old,cutoff) if closed)
    old_faces=old['triangles']
    kept,rel=np.unique(old_faces,return_inverse=True)
    remap=np.full(len(old['POSITION']),-1)
    remap[kept]=np.arange(len(kept))
    upper=remap[upper_source]
    old['triangles']=rel.reshape(-1,3)
    for name,values in tuple(old.items()):
        if name!='triangles': old[name]=values[kept]
    stem=old['POSITION'][upper]

    xyz,faces=implicit_surface(field,np.arange(center[0]-.068,center[0]+.068,.0042),
                                  np.linspace(-.155,.0034,40),np.arange(center[2]-.056,center[2]+.079,.0042))
    unique,groups,_,edges,counts=weld(xyz,faces)
    lower,low_angles=ordered_perimeter(edges[counts==1],xyz[unique])
    lower=unique[lower]
    offsets=len(old['POSITION'])
    wrist_center=stem[:,[0,2]].mean(0)
    cap_center=xyz[lower][:,[0,2]].mean(0)
    xz=stem[:,[0,2]]-wrist_center
    angles=np.mod(np.arctan2(xz[:,1],xz[:,0]),2*np.pi)
    radial=xyz[:,[0,2]]-cap_center
    radius=np.linalg.norm(radial,axis=1)
    polar=np.mod(np.arctan2(radial[:,1],radial[:,0]),2*np.pi)
    around=np.argsort(angles)
    target_radius=np.interp(polar,angles[around],np.linalg.norm(xz,axis=1)[around],period=2*np.pi)
    source_radius=np.interp(polar,low_angles,radius[lower],period=2*np.pi)
    follow=smoothstep((xyz[:,1]+.033)/.0364)
    ratio=np.clip(target_radius/np.maximum(source_radius,.004),.67,1.45)
    xyz[:,[0,2]]+=(wrist_center-cap_center)*follow[:,None]
    xyz[:,[0,2]]+=radial*((ratio-1)*follow)[:,None]
    bridge=stitch(upper,lower+offsets,angles,low_angles)
    combined=np.vstack([old['POSITION'],xyz])
    tri=combined[bridge]
    radial=tri.mean(1)[:,[0,2]]-stem[:,[0,2]].mean(0)
    if np.sum(radial*np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])[:,[0,2]])<0:
        bridge=bridge[:,::-1]
    combined_faces=np.vstack([old['triangles'],faces+offsets,bridge])
    unique,groups,_,links,_=weld(combined,combined_faces)
    area=smoothstep((.030-combined[unique,1])/.034)
    combined=fair(combined[unique].copy(),links,area*.90,9)[groups]
    unique,groups,_,links,_=weld(combined,combined_faces)
    wrist=smoothstep((combined[unique,1]+.022)/.029)*smoothstep((.054-combined[unique,1])/.028)
    combined=fair(combined[unique].copy(),links,wrist*.84,24)[groups]
    joints_out=np.zeros((len(xyz),len(joints)))
    fields=[finger_distance(xyz,spine,radius) for _,spine,radius in fingers]
    distances=np.column_stack([f[0] for f in fields])
    influence=np.exp(-(distances-distances.min(1)[:,None])/.0032)
    influence/=influence.sum(1,keepdims=True)
    tint=np.zeros(len(xyz))
    nails=np.zeros(len(xyz))
    for i,((ids,spine,radii),(_,along,bins)) in enumerate(zip(fingers,fields)):
        reach=smoothstep((along-(bins[1]-.010))/.021)
        w=influence[:,i]*reach
        middle=smoothstep((along-(bins[2]-.007))/.015)
        end=smoothstep((along-(bins[3]-.006))/.013)
        joints_out[:,ids[0]]=w*(1-middle)
        joints_out[:,ids[1]]=w*middle*(1-end)
        joints_out[:,ids[2]]=w*middle*end
        tint+=w*.011
        across=(xyz[:,0]-spine[-1,0])*sign
        nails+=w*smoothstep((along-(bins[-1]-.010))/.009)*smoothstep((across-.001)/.006)
    joints_out[:,hand]=1-joints_out.sum(1)
    bones=np.argsort(-joints_out,axis=1)[:,:4]
    weights=np.take_along_axis(joints_out,bones,axis=1)
    weights/=weights.sum(1)[:,None]
    # Skin tone stays continuous at the cuff, with subtle knuckle and nail cues.
    skin=np.median(old['COLOR_0'][upper],axis=0)
    coloring=np.tile(skin,(len(xyz),1))
    coloring[:,:3]+=tint[:,None]*[1.1,-.06,-.30]+nails[:,None]*[.060,.046,.042]
    normals=dense_normals(combined,combined_faces)
    seam=smoothstep((.060-old['POSITION'][:,1])/.039)
    normals[:offsets]=norm(old['NORMAL']*(1-seam[:,None])+normals[:offsets]*seam[:,None])
    result={'POSITION':combined,'NORMAL':normals,
            'JOINTS_0':np.vstack([old['JOINTS_0'],bones]),
            'WEIGHTS_0':np.vstack([old['WEIGHTS_0'],weights]),
            'COLOR_0':np.vstack([old['COLOR_0'],coloring])}
    unique,groups,_,_,_=weld(combined,combined_faces)
    faces_clean=groups[combined_faces]
    distinct=np.all(faces_clean!=np.roll(faces_clean,1,axis=1),axis=1)
    faces_clean=faces_clean[distinct]
    _,valid=np.unique(np.sort(faces_clean,axis=1),axis=0,return_index=True)
    result={name:values[unique] for name,values in result.items()}
    result['triangles']=faces_clean[np.sort(valid)]
    return result
