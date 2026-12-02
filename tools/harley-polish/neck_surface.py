from collections import defaultdict

import numpy as np
from scipy.interpolate import PchipInterpolator

from mesh import dense_normals, fair, norm, smoothstep, weld


def field(p):
    x,y,z=p.T
    back=smoothstep((.012-z)/.101)
    outer=smoothstep((abs(x+.008)-.129)/.092)
    shoulder=.536-.088*back+.016*outer
    head=.626+.058*back
    return np.maximum(shoulder-y,y-head)


def clip(region):
    p=region['POSITION']
    signs=field(p)
    cut={}
    extra=defaultdict(list)
    surface=[]
    def intersection(a,b):
        key=tuple(sorted((int(a),int(b))))
        if key in cut:return cut[key]
        frac=signs[a]/(signs[a]-signs[b])
        index=len(p)+len(cut)
        cut[key]=index
        for name,values in region.items():
            if name in ('triangles','JOINTS_0','WEIGHTS_0'):continue
            extra[name].append(values[a]*(1-frac)+values[b]*frac)
        distribution=defaultdict(float)
        for k,portion in [(a,1-frac),(b,frac)]:
            for joint,weight in zip(region['JOINTS_0'][k],region['WEIGHTS_0'][k]):
                distribution[joint]+=weight*portion
        top=sorted(distribution.items(),key=lambda a:-a[1])[:4]
        top += [(0,0)]*(4-len(top))
        weight=sum(value for _,value in top)
        extra['JOINTS_0'].append([j for j,_ in top])
        extra['WEIGHTS_0'].append([a/weight for _,a in top])
        return index
    for face in region['triangles']:
        keep=signs[face]>=0
        if keep.all():
            surface.append(face)
            continue
        if not keep.any():continue
        polygon=[]
        for a,b in zip(face,np.roll(face,-1)):
            if signs[a]>=0:polygon.append(a)
            if (signs[a]>=0)!=(signs[b]>=0):polygon.append(intersection(a,b))
        surface.extend([polygon[0],polygon[k],polygon[k+1]] for k in range(1,len(polygon)-1))
    for name,values in extra.items():
        region[name]=np.vstack([region[name],np.array(values,dtype=region[name].dtype)])
    region['triangles']=np.array(surface)
    return len(p),len(cut)


def rings(region, limit):
    pos=region['POSITION']
    keep,idx,_,edges,counts=weld(pos,region['triangles'])
    selected=edges[(counts==1)&(np.min(keep[edges],axis=1)>=limit)]
    links=defaultdict(set)
    for a,b in selected:
        if a!=b:
            links[a].add(b);links[b].add(a)
    left={tuple(sorted((a,b))) for a,nexts in links.items() for b in nexts}
    groups=[]
    while left:
        a,b=left.pop()
        walk=[a,b]
        while walk[-1]!=walk[0]:
            options=[n for n in links[b] if tuple(sorted((b,n))) in left]
            if not options:break
            c=options[0]
            left.remove(tuple(sorted((b,c))))
            walk.append(c)
            b=c
        groups.append((walk[0]==walk[-1],keep[walk[:-1] if walk[0]==walk[-1] else walk]))
    return sorted(groups,key=lambda g:-len(g[1]))


def periodic(angles, values, at):
    order=np.argsort(angles)
    flat=values.reshape((len(angles),-1))
    sampled=np.column_stack([np.interp(at,angles[order],column[order],period=2*np.pi) for column in flat.T])
    return sampled.reshape((len(at),*values.shape[1:]))


def ring_parameter(pos):
    center=np.median(pos[:,[0,2]],axis=0)
    x,z=(pos[:,[0,2]]-center).T
    raw=np.mod(np.arctan2(x,z),2*np.pi)
    first=np.argmin(raw)
    order=np.roll(np.arange(len(raw)),-first)
    turns=np.angle(np.exp(1j*(raw[order]-raw[first])))
    angles=np.unwrap(turns)
    if angles[-1]<0:
        order=np.r_[order[0],order[:0:-1]]
        angles=np.unwrap(np.angle(np.exp(1j*(raw[order]-raw[first]))))
    angles=np.maximum.accumulate(angles)+np.arange(len(raw))*1e-6
    angles*=min(1,(2*np.pi-.0001-raw[first])/max(angles[-1],.01))
    return order,angles+raw[first]


def zipper(a,b,pa,pb):
    faces=[]
    i=j=-1
    for _,layer in sorted([*( (t,0) for t in pa),*( (t,1) for t in pb)]):
        if layer==0:
            faces.append((a[i],b[j],a[(i+1)%len(a)]))
            i+=1
        else:
            faces.append((a[i],b[j],b[(j+1)%len(b)]))
            j+=1
    return np.array(faces)


def material_sample(model, uv):
    tex=model.texture()
    ix,iy=(uv*np.array([tex.shape[1]-1,tex.shape[0]-1])).astype(int).T
    rgb=tex[iy,ix]
    return np.where(rgb>.04045,((rgb+.055)/1.055)**2.4,rgb/12.92)


def dense_weight(region, indices, bones):
    weights=np.zeros((len(indices),bones))
    for k in range(4):
        np.add.at(weights,(np.arange(len(indices)),region['JOINTS_0'][indices,k]),region['WEIGHTS_0'][indices,k])
    return weights


def rebuild_neck(region, model):
    start,count=clip(region)
    found=rings(region,start)
    pos=region['POSITION']
    lower=next(ids for closed,ids in found if closed and pos[ids,1].mean()<.57)
    upper=next(ids for closed,ids in found if closed and pos[ids,1].mean()>.60)
    assert len(lower)>120 and len(upper)>120
    order,a=ring_parameter(pos[lower])
    lower=lower[order]
    order,b=ring_parameter(pos[upper])
    upper=upper[order]
    bones=len(model.doc['skins'][0]['joints'])
    names=[model.doc['nodes'][i]['name'] for i in model.doc['skins'][0]['joints']]
    interp_pos=[pos[lower],pos[upper]]
    interp_weight=[dense_weight(region,ids,bones) for ids in [lower,upper]]
    interp_color=[material_sample(model,region['TEXCOORD_0'][ids]) for ids in [lower,upper]]

    xyz=list(interp_pos)
    w=list(interp_weight)
    color=list(interp_color)
    size=100
    polar=np.linspace(0,2*np.pi,size,endpoint=False)
    box=[(.444,.213,-.018,.131,.103),(.476,.212,-.020,.130,.107),
         (.508,.190,-.017,.109,.099),(.537,.150,-.016,.101,.083),
         (.556,.112,-.020,.090,.071),(.574,.094,-.021,.079,.067),
         (.607,.081,-.019,.069,.066),(.632,.084,-.016,.065,.080),
         (.662,.094,-.018,.065,.087),(.688,.103,-.024,.056,.096)]
    box=np.asarray(box)
    template=PchipInterpolator(box[:,0],box[:,1:],axis=0)
    low,high=[periodic(angles,data,polar) for angles,data in zip((a,b),interp_pos)]
    down,up=[periodic(angles,data,polar) for angles,data in zip((a,b),interp_weight)]
    bottom_tone,top_tone=[periodic(angles,data,polar) for angles,data in zip((a,b),interp_color)]
    bottom_normal,top_normal=[norm(periodic(angles,region['NORMAL'][ids],polar)) for angles,ids in zip((a,b),(lower,upper))]
    span=high-low
    def tangent(normal,length):
        correction=-np.sum(span*normal,axis=1)[:,None]*normal
        magnitude=np.linalg.norm(correction,axis=1)
        correction*=np.minimum(1.,length/np.maximum(magnitude,1e-10))[:,None]
        return span+correction
    bottom_tan=tangent(bottom_normal,.073)
    top_tan=tangent(top_normal,.051)
    skin=.58*np.median(interp_color[0],axis=0)+.42*np.array([.51,.307,.225])
    v=np.cos(polar)
    start_mid=len(lower)+len(upper)
    cross_sections=[(np.arange(len(lower)),a)]
    for index,t in enumerate(np.linspace(0,1,26)[1:-1]):
        h0=(2*t**3-3*t**2+1)
        h1=(-2*t**3+3*t**2)
        line=h0*low+h1*high+(t**3-2*t**2+t)*bottom_tan+(t**3-t**2)*top_tan
        y=line[:,1]
        width,center,forward,back=template(np.clip(y,box[0,0],box[-1,0])).T
        anatomy=np.column_stack([-.011+np.sin(polar)*width,y,center+v*np.where(v>0,forward,back)])
        # Surface levels and lighting roll continuously into the real chest and
        # head. The rear column gets a small depression over the upper spine.
        anatomy[:,2]+=(v<0)*.005*np.exp(-((anatomy[:,0]+.009)/.030)**2)*smoothstep((.551-y)/.095)
        center_mix=.79*np.sin(np.pi*t)**2
        position=line*(1-center_mix)+anatomy*center_mix
        xyz.append(position)
        skin_color=skin*(1+.05*v[:,None])
        boundary_tone=bottom_tone*(1-t)+top_tone*t
        tone_blend=.81*np.sin(np.pi*t)**1.60
        color.append(boundary_tone*(1-tone_blend)+skin_color*tone_blend)
        skin_weight=np.zeros_like(down)
        neck=smoothstep((y-.474)/.151)
        head=.40*smoothstep((y-.588)/.100)
        skin_weight[:,names.index('Head')]=head
        skin_weight[:,names.index('Neck')]=(1-head)*neck
        skin_weight[:,names.index('Spine')]=(1-head)*(1-neck)
        w.append((down*(1-t)+up*t)*(1-center_mix)+skin_weight*center_mix)
        cross_sections.append((np.arange(start_mid+size*index,start_mid+size*(index+1)),polar))
    cross_sections.append((np.arange(len(lower),len(lower)+len(upper)),b))
    positions=np.vstack(xyz).astype('<f4')
    faces=np.vstack([zipper(lo,hi,p,q) for (lo,p),(hi,q) in zip(cross_sections,cross_sections[1:])])
    v=positions[faces]
    normal=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
    radial=v.mean(1)[:,[0,2]]-[-.009,-.019]
    if np.sum(normal[:,[0,2]]*radial)<0:
        faces=faces[:,::-1]
    def seam_edges(ids):
        return {tuple(sorted((i,j))) for i,j in zip(ids,np.roll(ids,-1))}
    count_edges=np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]),axis=1)
    edge_fill,count_fill=np.unique(count_edges,axis=0,return_counts=True)
    assert {tuple(p) for p in edge_fill[count_fill==1]}==seam_edges(cross_sections[0][0])|seam_edges(cross_sections[-1][0])

    # Cover small interior surface loops. Discard disconnected remnants lying
    # inside the rebuilt neck so there is no old tube crossing the new skin.
    join=set(lower)|set(upper)
    for closed,ids in found:
        if not closed or any(i in join for i in ids):continue
        if len(ids)<3:continue
        ids=np.array(ids)
        center=pos[ids].mean(0)
        # Each interior ring is small. A recessed cap retains a sealed asset.
        index=len(region['POSITION'])
        data={k:value[ids].mean(0) for k,value in region.items() if k not in ('triangles','JOINTS_0','WEIGHTS_0')}
        for k in ['JOINTS_0','WEIGHTS_0']:
            data[k]=region[k][ids[0]]
        for k,v in data.items():
            region[k]=np.vstack([region[k],v])
        adds=np.column_stack([ids,np.roll(ids,-1),np.full(len(ids),index)])
        region['triangles']=np.vstack([region['triangles'],adds])

    weights=np.vstack(w)
    ji=np.argsort(-weights,axis=1)[:,:4]
    weights=np.take_along_axis(weights,ji,axis=1)
    weights/=weights.sum(1)[:,None]
    for indices,ids in zip([cross_sections[0][0],cross_sections[-1][0]],[lower,upper]):
        ji[indices]=region['JOINTS_0'][ids]
        weights[indices]=region['WEIGHTS_0'][ids]

    pos=region['POSITION']
    _,index,_,_,_=weld(pos,region['triangles'])
    for seam_indices in (lower,upper):
        for seam in seam_indices:
            coincident=index==index[seam]
            region['JOINTS_0'][coincident]=region['JOINTS_0'][seam]
            region['WEIGHTS_0'][coincident]=region['WEIGHTS_0'][seam]
    combined=np.vstack([pos,positions])
    combined_faces=np.vstack([region['triangles'],faces+len(pos)])
    from scipy.spatial import cKDTree
    seam_points=pos[np.r_[lower,upper]]
    near=cKDTree(seam_points).query(combined)[0]
    keep,mapping,_,edges,_=weld(combined,combined_faces)
    v=combined[keep].copy()
    x,y,z=v.T
    influence=(1-smoothstep(near[keep]/.049))*smoothstep((y-.393)/.062)
    influence*=1-.93*smoothstep((z-.035)/.044)*smoothstep((y-.602)/.12)
    v=fair(v,edges,influence*.93,15)
    combined=v[mapping]
    positions=combined[len(pos):]
    region['POSITION']=combined[:len(pos)]
    normals=dense_normals(combined,combined_faces)
    blend=1-smoothstep(near[:len(pos)]/.063)
    original=region['NORMAL']
    region['NORMAL']=norm(original*(1-blend[:,None])+normals[:len(pos)]*blend[:,None])
    print('Continuous collar joined to',len(lower),'shoulder points and',len(upper),'head points',flush=True)
    return {'POSITION':positions,'NORMAL':normals[len(pos):], 'COLOR_0':np.vstack(color).astype('<f4'),
            'JOINTS_0':ji.astype('u1'),'WEIGHTS_0':weights.astype('<f4'),'triangles':faces}
