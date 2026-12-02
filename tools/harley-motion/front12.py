import numpy as np
import triangle
from matplotlib.path import Path
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

from mesh import dense_normals, fair, norm, smoothstep, weld
import dorsal_repair as topology


def anterior_field(p):
    x,y,z=p.T
    width=.85*np.interp(y,[.435,.475,.510,.548,.583,.615,.651,.683],[.087,.147,.147,.130,.101,.084,.086,.082])
    center=np.interp(y,[.435,.48,.53,.57,.6,.65],[.066,.060,.032,.010,-.013,-.013])
    return np.maximum.reduce([abs(x+.027)-width ,.504-y,y-.659,center-z])


def linear_atlas(model, uv):
    tex=model.texture()
    i,j=np.rint(uv*[tex.shape[1]-1,tex.shape[0]-1]).astype(int).T
    c=tex[j,i]
    return np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)


def pair_weights(region, ids, total):
    w=np.zeros((len(ids),total))
    for i in range(4):np.add.at(w,(np.arange(len(ids)),region['JOINTS_0'][ids,i]),region['WEIGHTS_0'][ids,i])
    return w


def surface(model, region, exact, ids):
    shear=.2
    wire=exact[:,:2].astype(float)
    wire[:,1]+=shear*exact[:,2]
    lo=wire.min(0);hi=wire.max(0)
    xx,yy=np.meshgrid(np.arange(lo[0],hi[0],.0062),np.arange(lo[1],hi[1],.0062))
    grid=np.column_stack([xx.ravel(),yy.ravel()])
    rim=cKDTree(wire)
    grid=grid[Path(np.vstack([wire,wire[:1]])).contains_points(grid)&(rim.query(grid)[0]>.0022)]
    edge=np.column_stack([np.arange(len(wire)),np.roll(np.arange(len(wire)),-1)])
    tri=triangle.triangulate({'vertices':np.vstack([wire,grid]),'segments':edge},'pYQ')
    assert len(tri['vertices'])==len(wire)+len(grid)
    faces=tri['triangles']
    e=np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]),axis=1)
    ue,counts=np.unique(e,axis=0,return_counts=True)
    assert {tuple(t) for t in ue[counts==1]}=={tuple(sorted(t)) for t in edge}
    distance,near=rim.query(grid,k=13)
    blend=1/np.maximum(distance,.0003)**2.5
    blend/=blend.sum(1)[:,None]
    # Use a smooth anterior throat and clavicle profile rather than fitting
    # the remnants of the former hair strands into the replacement surface.
    x,gy=grid.T
    tone=np.array([
        [.470,.150,.179],[.485,.137,.166],[.500,.124,.153],
        [.520,.103,.139],[.540,.080,.118],[.560,.060,.100],
        [.580,.044,.088],[.603,.026,.078],[.624,.020,.081],
        [.643,.033,.085],[.661,.062,.090],
    ])
    curve=PchipInterpolator(tone[:,0],tone[:,1:],axis=0)
    y=gy-shear*.055
    def depth(v):
        peak,width=curve(np.clip(v,tone[0,0],tone[-1,0])).T
        x_amount=(x+.010)/width
        collar=.0045*np.exp(-((abs(x+.010)-.089)/.040)**2)*np.exp(-((v-.521)/.029)**2)
        throat=.003*np.exp(-((x+.010)/.031)**2)*np.exp(-((v-.60)/.041)**2)
        return peak-.055*np.minimum(1.25,x_amount*x_amount)+collar+throat
    fit=depth(y)
    y=gy-shear*fit
    fit=depth(y)
    roof=region['NORMAL'][ids][near]
    slope=-roof[:,:,:2]/np.maximum(.33,roof[:,:,2,None])
    gradient=np.clip(np.sum(slope*(grid[:,None,:]-wire[near]),axis=2),-.016,.016)
    edge_z=np.sum((exact[near,2]+gradient)*blend,axis=1)
    ratio=smoothstep(distance[:,0]/.029)
    z=edge_z*(1-ratio)+fit*ratio
    points=np.vstack([exact,np.column_stack([x,gy-shear*z,z])]).astype('<f4')
    skin=model.doc['skins'][0]['joints']
    names=[model.doc['nodes'][i]['name'] for i in skin]
    original=pair_weights(region,ids,len(skin))
    weights=np.zeros((len(x),len(skin)))
    head=.37*smoothstep((y-.571)/.101)
    neck=smoothstep((y-.496)/.097)
    weights[:,names.index('Head')]=head
    weights[:,names.index('Neck')]=(1-head)*neck
    weights[:,names.index('Spine')]=(1-head)*(1-neck)
    near_weights=np.sum(original[near]*blend[:,:,None],axis=1)
    weight=np.vstack([original,near_weights*(1-ratio[:,None])+weights*ratio[:,None]])
    ji=np.argsort(-weight,axis=1)[:,:4]
    ws=np.take_along_axis(weight,ji,axis=1)
    ws/=ws.sum(1)[:,None]
    ji[:len(ids)]=region['JOINTS_0'][ids]
    ws[:len(ids)]=region['WEIGHTS_0'][ids]
    edge_color=linear_atlas(model,region['TEXCOORD_0'][ids])
    beige=np.median(edge_color[(exact[:,1]<.54)&(exact[:,2]>.045)],axis=0)
    near_color=np.sum(edge_color[near]*blend[:,:,None],axis=1)
    c=beige*(.98+.035*np.cos(x*13)+.019*smoothstep((y-.53)/.10))[:,None]
    mix=smoothstep(distance[:,0]/.031)
    return {'POSITION':points,'JOINTS_0':ji.astype('u1'),'WEIGHTS_0':ws.astype('<f4'),
            'COLOR_0':np.vstack([edge_color,near_color*(1-mix[:,None])+c*mix[:,None]]).astype('<f4'),
            'triangles':faces}


def sculpt_neck(model, region, protected):
    # Share the same exact edge-cut implementation as the posterior repair.
    topology.field=anterior_field
    start,_=topology.clip(region)
    loops=topology.rings(region,start)
    main=next(ids for sealed,ids in loops if sealed)
    patch=surface(model,region,region['POSITION'][main],main)
    # Remaining small cut loops are behind the exterior skin. Seal their
    # boundaries inside the neck so they cannot render as exterior tabs.
    used=set(main)
    discarded=[]
    for sealed,indices in loops:
        if not sealed or len(indices)<3 or any(i in used for i in indices):continue
        if len(indices)>60:discarded.extend(indices)
        k=len(region['POSITION'])
        for name,arr in list(region.items()):
            if name=='triangles':continue
            v=arr[indices[0]] if name in ('JOINTS_0','WEIGHTS_0') else arr[indices].mean(0)
            if name=='POSITION':v[2]-=.020
            region[name]=np.vstack([arr,v])
        region['triangles']=np.vstack([region['triangles'],np.column_stack([indices,np.roll(indices,-1),np.full(len(indices),k)])])
    body=region['POSITION']
    if discarded:
        fringe=cKDTree(body[discarded]).query(body)[0]
        outer=cKDTree(body[main]).query(body)[0]
        dorsal=cKDTree(protected).query(body)[0]
        tuck=(1-smoothstep(fringe/.039))*smoothstep(outer/.013)*smoothstep(dorsal/.013)
        tuck*=smoothstep((body[:,1]-.561)/.034)*smoothstep((.682-body[:,1])/.020)
        body[:,0]+=.031*tuck
        body[:,2]-=.014*tuck
    _,welded,_,_,_=weld(body,region['triangles'])
    for i in main:
        for key in ['JOINTS_0','WEIGHTS_0']:
            region[key][welded==welded[i]]=region[key][i]
    combined=np.vstack([body,patch['POSITION']])
    faces=np.vstack([region['triangles'],patch['triangles']+len(body)])
    distance=cKDTree(body[main]).query(combined)[0]
    keep,lookup,_,edges,_=weld(combined,faces)
    old_seam=cKDTree(protected).query(combined[keep])[0]
    influence=(1-smoothstep(distance[keep]/.049))*window_y(combined[keep])*smoothstep(old_seam/.028)
    merged=fair(combined[keep].copy(),edges,influence*.93,22)[lookup]
    norms=dense_normals(merged,faces)
    near_dorsal=cKDTree(protected).query(body)[0]
    mix=(1-smoothstep(distance[:len(body)]/.056))*smoothstep(near_dorsal/.029)
    region['NORMAL']=norm(region['NORMAL']*(1-mix[:,None])+norms[:len(body)]*mix[:,None])
    region['POSITION']=merged[:len(body)]
    patch['POSITION']=merged[len(body):]
    patch['NORMAL']=norms[len(body):]
    print('Anterior neck seam:',len(main),'matching points')
    return patch


def window_y(p):
    return smoothstep((p[:,1]-.415)/.064)*smoothstep((.719-p[:,1])/.070)
