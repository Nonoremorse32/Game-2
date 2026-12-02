from collections import defaultdict

import numpy as np
from scipy.interpolate import PchipInterpolator

from mesh import dense_normals, fair, norm, smoothstep, weld


def field(p):
    x,y,z=p.T
    width=np.interp(y,[.390,.424,.452,.515,.557,.586,.620,.657,.690,.711],[.096,.156,.174,.168,.133,.103,.082,.084,.105,.092])
    width*=1+.20*np.exp(-((y-.655)/.082)**2)
    depth=np.interp(y,[.390,.470,.520,.570,.607,.645,.684,.711],[-.075,-.058,-.041,-.038,-.031,-.044,-.066,-.095])
    return np.maximum.reduce([abs(x+.010)-width,.425-y,y-.710,z-depth])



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


def posterior_surface(region, model, donor):
    import triangle
    from scipy.spatial import cKDTree

    start,_=clip(region)
    closed=rings(region,start)
    primary=next(ids for sealed,ids in closed if sealed)
    exact=region['POSITION'][primary]
    shear=.12
    planar=exact[:,:2].astype(float)
    planar[:,1]+=shear*exact[:,2]
    lo=planar.min(0)
    hi=planar.max(0)
    bounds=np.column_stack([np.arange(len(planar)),np.roll(np.arange(len(planar)),-1)])

    # Seed the interior approximately every eight millimeters. Constrained
    # edges retain every point in the original body perimeter.
    xx,yy=np.meshgrid(np.arange(lo[0],hi[0],.008),np.arange(lo[1],hi[1],.008))
    samples=np.column_stack([xx.ravel(),yy.ravel()])
    from matplotlib.path import Path
    valid=Path(np.vstack([planar,planar[:1]])).contains_points(samples)
    closest=cKDTree(planar)
    samples=samples[valid & (closest.query(samples)[0]>.0035)]
    cut=triangle.triangulate({'vertices':np.vstack([planar,samples]),'segments':bounds},'pYQ')
    assert len(cut['vertices'])==len(planar)+len(samples), 'A boundary crossing would leave an open edge'
    indices=cut['triangles'][:,::-1].copy()
    ends=np.concatenate([indices[:,[0,1]],indices[:,[1,2]],indices[:,[2,0]]])
    e,n=np.unique(np.sort(ends,axis=1),return_counts=True,axis=0)
    expected={tuple(sorted(v)) for v in bounds}
    inferred={tuple(v) for v in e[n==1]}
    assert inferred==expected,'Geometry needs a closed seam'

    # Sample the smoother back from .10, leaving its front collar out.
    # A feathered depth offset brings the donor surface to the old perimeter.
    from scipy.ndimage import gaussian_filter
    from scipy.interpolate import RegularGridInterpolator
    window_lo=planar.min(0)-.015
    window_hi=planar.max(0)+.02
    gx=np.arange(window_lo[0],window_hi[0],.004)
    gy=np.arange(window_lo[1],window_hi[1]+.02,.004)
    depth=np.full((len(gy),len(gx)),np.inf)
    for primitive in [0,4]:
        source=donor.primitive(donor.primitives[primitive])
        p=source['POSITION']
        faces=source['triangles']
        for face in faces[(p[faces,2]<-.029).all(axis=1)&(p[faces,1]>.38).all(axis=1)&(p[faces,1]<.76).all(axis=1)]:
            tri=p[face]
            t=tri[:,:2]
            v0=t[1]-t[0];v1=t[2]-t[0]
            det=v0[0]*v1[1]-v0[1]*v1[0]
            if abs(det)<1e-8:continue
            i=np.flatnonzero((gx>=t[:,0].min())&(gx<=t[:,0].max()))
            j=np.flatnonzero((gy>=t[:,1].min())&(gy<=t[:,1].max()))
            if not len(i) or not len(j):continue
            X,Y=np.meshgrid(i,j)
            a=gx[X]-t[0,0];b=gy[Y]-t[0,1]
            u=(a*v1[1]-b*v1[0])/det
            v=(v0[0]*b-v0[1]*a)/det
            include=(u>=-1e-5)&(v>=-1e-5)&(u+v<=1.00001)
            X,Y,u,v=X[include],Y[include],u[include],v[include]
            z=tri[0,2]+(tri[1,2]-tri[0,2])*u+(tri[2,2]-tri[0,2])*v
            np.minimum.at(depth,(Y,X),z)
    from scipy.ndimage import distance_transform_edt
    missing=~np.isfinite(depth)
    _,nearest=distance_transform_edt(missing,return_indices=True)
    depth[missing]=depth[nearest[0][missing],nearest[1][missing]]
    depth=gaussian_filter(depth,1.45)
    z_fit=RegularGridInterpolator((gy,gx),depth,bounds_error=False,fill_value=None)
    d,t=closest.query(samples,k=16)
    w=1/np.maximum(d,.0002)**2.8
    w/=w.sum(1)[:,None]
    x,param_y=samples.T
    y=param_y+shear*.096
    donor_depth=z_fit(np.c_[y,x])
    y=param_y-shear*donor_depth
    donor_depth=z_fit(np.c_[y,x])
    offset=exact[:,2]-z_fit(exact[:,[1,0]])
    # A low-order correction avoids carrying the old jagged contour across
    # the entire back. The exact cut-ring positions still seal the perimeter.
    local=np.sum(np.clip(offset[t],-.020,.020)*w,axis=1)
    z=donor_depth+local*(1-smoothstep(d[:,0]/.061))
    y=param_y-shear*z
    bone_ids=model.doc['skins'][0]['joints']
    names=[model.doc['nodes'][j]['name'] for j in bone_ids]
    bones=len(names)
    weights=np.zeros((len(primary),bones))
    for k in range(4):
        np.add.at(weights,(np.arange(len(primary)),region['JOINTS_0'][primary,k]),region['WEIGHTS_0'][primary,k])
    texture=model.texture()
    ij=np.rint(region['TEXCOORD_0'][primary]*(np.array(texture.shape[:2][::-1])-1)).astype(int)
    pixels=texture[ij[:,1],ij[:,0]]
    original_color=np.where(pixels>.04045,((pixels+.055)/1.055)**2.4,pixels/12.92)
    reconstructed=np.column_stack([x,y,z])
    positions=np.vstack([exact,reconstructed]).astype('<f4')

    angle=np.arctan2(x+.010,-(z+.020))
    hairline=.668+.063*np.clip(abs(angle)/1.52,0,1)**1.72+.004*np.cos(angle*3)
    hair=smoothstep((y-hairline+.0024*np.sin(angle*57-y*22))/.016)
    skin_source=original_color[(exact[:,1]<.555)&(exact[:,1]>.43)]
    skin=np.median(skin_source,axis=0)
    skintone=skin*(1+(.04*np.cos(angle*3)+.03*smoothstep((y-.43)/.18))[:,None])
    pigment=np.array([.430,.310,.167])
    highlights=.047*np.cos(angle*57+2*np.sin(y*18)+y*38)+.019*np.sin(angle*119+y*57)
    hair_tone=pigment+highlights[:,None]*np.array([1,.82,.63])
    coat=skintone*(1-hair[:,None])+hair_tone*hair[:,None]
    inherited=np.sum(original_color[t]*w[:,:,None],axis=1)
    change=smoothstep(d[:,0]/.025)
    colors=np.vstack([original_color,inherited*(1-change[:,None])+coat*change[:,None]])

    neck=smoothstep((y-.480)/.127)
    head=smoothstep((y-.582)/.123)
    internal=np.zeros((len(x),bones))
    internal[:,names.index('Head')]=head
    internal[:,names.index('Neck')]=(1-head)*neck
    internal[:,names.index('Spine')]=(1-head)*(1-neck)
    inherited=np.sum(weights[t]*w[:,:,None],axis=1)
    mix=smoothstep(d[:,0]/.039)
    skinning=np.vstack([weights,inherited*(1-mix[:,None])+internal*mix[:,None]])
    ji=np.argsort(-skinning,axis=1)[:,:4]
    ws=np.take_along_axis(skinning,ji,axis=1)
    ws/=ws.sum(1)[:,None]
    ji[:len(primary)]=region['JOINTS_0'][primary]
    ws[:len(primary)]=region['WEIGHTS_0'][primary]

    # The clipped source hair contains small internal loops. Close those
    # loops beneath the replacement, reusing adjacent color and skin weights.
    main_ids=set(primary)
    for sealed,ids in closed:
        if not sealed or len(ids)<3 or any(i in main_ids for i in ids):continue
        k=len(region['POSITION'])
        for key,arr in list(region.items()):
            if key=='triangles':continue
            value=arr[ids[0]] if key in ('JOINTS_0','WEIGHTS_0') else arr[ids].mean(0)
            region[key]=np.vstack([arr,value])
        region['triangles']=np.vstack([region['triangles'],np.column_stack([ids,np.roll(ids,-1),np.full(len(ids),k)])])
    body=region['POSITION']
    _,welded,_,_,_=weld(body,region['triangles'])
    for index in primary:
        duplicates=welded==welded[index]
        for key in ('JOINTS_0','WEIGHTS_0'):
            region[key][duplicates]=region[key][index]

    merged=np.vstack([body,positions])
    faces=np.vstack([region['triangles'],indices+len(body)])
    distance=cKDTree(exact).query(merged)[0]
    keep,lookup,_,edges,_=weld(merged,faces)
    influence=(1-smoothstep(distance[keep]/.061))*smoothstep((.018-merged[keep,2])/.050)
    merged=fair(merged[keep].copy(),edges,influence*.96,20)[lookup]
    geometry=dense_normals(merged,faces)
    blend=(1-smoothstep(distance[:len(body)]/.060))*smoothstep((.021-body[:,2])/.064)
    region['POSITION']=merged[:len(body)]
    region['NORMAL']=norm(region['NORMAL']*(1-blend[:,None])+geometry[:len(body)]*blend[:,None])
    print(f'Closed posterior patch with {len(primary)} matched boundary vertices')
    return {'POSITION':merged[len(body):],'NORMAL':geometry[len(body):],'COLOR_0':colors.astype('<f4'),
            'JOINTS_0':ji.astype('u1'),'WEIGHTS_0':ws.astype('<f4'),'triangles':indices}
