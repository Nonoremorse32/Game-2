import argparse

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

from mesh import Model, dense_normals, fair, norm, smoothstep, weld
import dorsal_repair as topology
from neck_rings import periodic, ring_parameter, zipper


def window(y,low,high,fade):
    return smoothstep((y-low)/fade)*smoothstep((high-y)/fade)


def left_hip(mesh, model):
    p=mesh['POSITION']
    f=mesh['triangles']
    keep,idx,_,edges,_=weld(p,f)
    v=p[keep].copy()
    x,y,z=v.T.copy()
    joints=[model.doc['nodes'][i]['name'] for i in model.doc['skins'][0]['joints']]
    original=mesh['WEIGHTS_0'][keep]
    skin_ids=mesh['JOINTS_0'][keep]
    # Use the right hip and thigh as the shape reference, excluding the arm
    # and retaining the original narrow inner-thigh transition.
    arm=np.array([i for i,n in enumerate(joints) if n.startswith(('UpperArm','Forearm','Hand'))])
    clean=np.sum(original*np.isin(skin_ids,arm),axis=1)<.2
    ref=clean&(x<-.058)&(y>-.33)&(y<.182)
    donor=v[ref].copy()
    donor[:,0]=-.024-donor[:,0]
    donor[:,2]+=.009
    amount=window(y,-.281,.162,.093)*smoothstep((x-.038)/.071)*clean
    target=np.flatnonzero(amount>.003)
    dist,nearest=cKDTree(donor*np.array([1,1.30,1])).query(v[target]*[1,1.30,1],k=14)
    cloud=donor[nearest]
    blend=np.exp(-np.square(dist/.039))
    blend/=np.maximum(blend.sum(1)[:,None],1e-9)
    center=np.sum(cloud*blend[:,:,None],axis=1)
    offsets=cloud-center[:,None,:]
    covariance=np.einsum('nki,nkj,nk->nij',offsets,offsets,blend)
    _,u=np.linalg.eigh(covariance)
    n=u[:,:,0]
    drop=np.sum((center-v[target])*n,axis=1)
    v[target]+=(n*np.clip(drop,-.047,.047)[:,None])*(amount[target]*.85)[:,None]
    v=fair(v,edges,amount*.83,18)
    p[:]=v[idx]
    geometry=dense_normals(p,f)
    mix=amount[idx]
    mesh['NORMAL']=norm(mesh['NORMAL']*(1-mix[:,None])+geometry*mix[:,None])

    # Fair the blend between the pelvis, thigh and hip jiggle weights over any
    # surviving hard edge while preserving the organized thigh/leg chain.
    weights=np.zeros((len(v),len(joints)))
    for j in range(4):np.add.at(weights,(np.arange(len(v)),skin_ids[:,j]),original[:,j])
    both=np.vstack([edges,edges[:,::-1]])
    graph=coo_matrix((np.ones(len(both)),(both[:,0],both[:,1])),shape=(len(v),len(v))).tocsr()
    degree=np.maximum(1,np.asarray(graph.sum(1)))
    weight_mix=(amount*window(y,-.192,.129,.081)*.41)[:,None]
    for _ in range(5):weights+=(graph@weights/degree-weights)*weight_mix
    ids=np.argsort(-weights,axis=1)[:,:4]
    values=np.take_along_axis(weights,ids,axis=1)
    values/=np.maximum(values.sum(1)[:,None],1e-9)
    mask=amount[idx]>.008
    mesh['JOINTS_0'][mask]=ids[idx[mask]]
    mesh['WEIGHTS_0'][mask]=values[idx[mask]]
    print('Left hip transition:',len(target),'sculpted vertices, peak adjustment',round(float(np.max(np.abs(np.clip(drop,-.047,.047)*amount[target]*.85))),3))


def transverse(p):
    x,y,z=p.T
    rear=smoothstep((.028-z)/.120)
    side=smoothstep((abs(x+.011)-.048)/.074)
    lower=.558-.021*rear+.001*side
    upper=.644+.071*rear+.034*side*(1-rear)+.028*smoothstep((abs(x+.009)-.070)/.033)*(1-smoothstep((z-.064)/.064))
    return np.maximum(lower-y,y-upper)


def combine(parts):
    shared=[]
    offset=0
    for index,part in parts:
        q={k:v.copy() for k,v in part.items()}
        n=len(q['POSITION'])
        q.setdefault('TEXCOORD_0',np.zeros((n,2),'<f4'))
        q.setdefault('COLOR_0',np.zeros((n,3),'<f4'))
        q['material_group']=np.full((n,1),index,'<f4')
        q['triangles']=q['triangles']+offset
        shared.append(q)
        offset+=n
    return {k:np.concatenate([p[k] for p in shared]) for k in shared[0]}


def split(merged, original):
    result=[]
    for index,source in original:
        f=merged['triangles']
        face_groups=np.rint(merged['material_group'][f,0]).astype(int)
        keep=np.all(face_groups==index,axis=1)
        f=f[keep]
        used,inv=np.unique(f,return_inverse=True)
        value={k:merged[k][used] for k in source if k!='triangles'}
        value['triangles']=inv.reshape(-1,3)
        result.append((index,value))
    assert sum(len(p['triangles']) for _,p in result)==len(merged['triangles'])
    return result


def cut_data(model, parts):
    merged=combine(parts)
    stage=merged['POSITION']
    # All material seams share identical geometric positions before cutting.
    keep,idx,_,_,_=weld(stage,merged['triangles'])
    merged['POSITION']=stage[keep][idx]
    topology.field=transverse
    start,count=topology.clip(merged)
    rings=topology.rings(merged,start)
    for closed,ids in rings:
        q=merged['POSITION'][ids]
        print('boundary',closed,len(ids),q.min(0),q.max(0))
    return merged,rings


def sample_color(model, data, ids):
    tex=model.texture()
    uv=data['TEXCOORD_0'][ids]
    i,j=np.rint(uv*[tex.shape[1]-1,tex.shape[0]-1]).astype(int).T
    c=tex[j,i]
    c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)
    return np.where(data['material_group'][ids]==0,c,data['COLOR_0'][ids])


def weights(data, indices, count):
    out=np.zeros((len(indices),count))
    for i in range(4):
        np.add.at(out,(np.arange(len(indices)),data['JOINTS_0'][indices,i]),data['WEIGHTS_0'][indices,i])
    return out


def reconnect_neck(model, original):
    body,loops=cut_data(model,original)
    p=body['POSITION']
    lower=next(ids for closed,ids in loops if closed and p[ids,1].mean()<.59)
    upper=next(ids for closed,ids in loops if closed and p[ids,1].mean()>.62)
    order,a=ring_parameter(p[lower]);lower=lower[order]
    order,b=ring_parameter(p[upper]);upper=upper[order]
    head_lookup=model.doc['skins'][0]['joints']
    names=[model.doc['nodes'][i]['name'] for i in head_lookup]
    size=144
    theta=np.arange(size)*2*np.pi/size
    pair=[lower,upper]
    phase=[a,b]
    bary=lambda prop:[periodic(k,prop[i],theta) for k,i in zip(phase,pair)]
    low,high=bary(p)
    normal_low,normal_high=[norm(v) for v in bary(body['NORMAL'])]
    source_weights=[weights(body,i,len(names)) for i in pair]
    wt0,wt1=[periodic(k,sub,theta) for k,sub in zip(phase,source_weights)]
    source_colors=[sample_color(model,body,i) for i in pair]
    c0,c1=[periodic(k,sub,theta) for k,sub in zip(phase,source_colors)]
    span=high-low

    def tangent(normal, maximum):
        correction=-np.sum(span*normal,axis=1)[:,None]*normal
        correction*=np.minimum(1,maximum/np.maximum(np.linalg.norm(correction,axis=1),1e-10))[:,None]
        return span+correction

    t0=tangent(normal_low,.050)
    t1=tangent(normal_high,.039)
    profile=np.array([
        [.536,.142,-.019,.086,.085],
        [.554,.116,-.020,.079,.077],
        [.580,.091,-.019,.071,.074],
        [.606,.081,-.021,.066,.075],
        [.629,.078,-.019,.065,.082],
        [.651,.086,-.017,.067,.089],
        [.674,.093,-.020,.071,.092],
        [.697,.102,-.028,.077,.095],
        [.716,.110,-.031,.079,.104],
    ])
    shape=PchipInterpolator(profile[:,0],profile[:,1:],axis=0)
    c=np.cos(theta)
    # The new neck uses a skin-only surface. At the upper rear seam, blonde
    # ends at the head and the skin color starts immediately below.
    skin_tone=np.array([.515,.300,.211])
    skin_tone=.47*skin_tone+.53*np.median(source_colors[0],axis=0)
    rear0=(1-smoothstep((p[upper,2]+.033)/.045))[:,None]
    upper_tone=source_colors[1]*(1-rear0)+skin_tone*rear0
    c1=periodic(b,upper_tone,theta)
    pts=[p[lower],p[upper]]
    cdata=[source_colors[0],upper_tone]
    skin_weights=[*source_weights]
    rings_draw=[(np.arange(len(lower)),a)]
    base=len(lower)+len(upper)
    for j,t in enumerate(np.linspace(0,1,36)[1:-1]):
        line=low*(2*t**3-3*t**2+1)+high*(-2*t**3+3*t**2)+t0*(t**3-2*t**2+t)+t1*(t**3-t**2)
        depth=line[:,1]
        width,z0,front,back=shape(np.clip(depth,profile[0,0],profile[-1,0])).T
        target=np.column_stack([-.009+width*np.sin(theta),depth,z0+c*np.where(c>0,front,back)])
        # Keep a subtle tuck at the front of the throat and a broad, curved
        # attachment at the back below the skull.
        target[:,2]+=.0045*np.exp(-((depth-.609)/.030)**2)*np.exp(-((target[:,0]+.011)/.022)**2)*smoothstep(c)
        blend=.96*np.sin(np.pi*t)**1.35
        xyz=line*(1-blend)+target*blend
        pts.append(xyz)
        skin_c=skin_tone*(1+(.026*np.cos(theta*2)+.020*c)[:,None])
        color_blend=.87*np.sin(np.pi*t)**1.15
        cdata.append((c0*(1-t)+c1*t)*(1-color_blend)+skin_c*color_blend)
        rig=np.zeros_like(wt0)
        neck=smoothstep((depth-.543)/.094)
        head=.72*smoothstep((depth-.610)/.110)
        rig[:,names.index('Head')]=head
        rig[:,names.index('Neck')]=(1-head)*neck
        rig[:,names.index('Spine')]=(1-head)*(1-neck)
        skin_weights.append((wt0*(1-t)+wt1*t)*(1-blend)+rig*blend)
        rings_draw.append((np.arange(base+j*size,base+(j+1)*size),theta))
    rings_draw.append((np.arange(len(lower),len(lower)+len(upper)),b))
    surface=np.vstack(pts).astype('<f4')
    f=np.vstack([zipper(i,j,u,v) for (i,u),(j,v) in zip(rings_draw,rings_draw[1:])])
    tri=surface[f]
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    radial=tri.mean(1)[:,[0,2]]-[-.010,-.020]
    if np.sum(n[:,[0,2]]*radial)<0:f=f[:,::-1]
    e,freq=np.unique(np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1),return_counts=True,axis=0)
    expected=set()
    for ring in (rings_draw[0][0],rings_draw[-1][0]):
        expected.update(tuple(sorted(pair)) for pair in zip(ring,np.roll(ring,-1)))
    assert {tuple(pair) for pair in e[freq==1]}==expected

    # The source scalp has several little interior islands near the cut. Seal
    # them on the retained head, behind the new outer skin.
    border=set(lower)|set(upper)
    for closed,ids in loops:
        if not closed or len(ids)<3 or any(i in border for i in ids):continue
        groups=body['material_group'][ids,0]
        if not np.all(groups==groups[0]):continue
        o=len(body['POSITION'])
        for key,value in list(body.items()):
            if key=='triangles':continue
            fill=value[ids[0]].copy() if key in ('JOINTS_0','WEIGHTS_0','material_group') else value[ids].mean(0)
            if key=='POSITION':
                fill[0]=fill[0]*.92-.001
                fill[2]+=.009
            body[key]=np.vstack([value,fill])
        body['triangles']=np.vstack([body['triangles'],np.c_[ids,np.roll(ids,-1),np.full(len(ids),o)]])

    w=np.vstack(skin_weights)
    ji=np.argsort(-w,axis=1)[:,:4]
    ws=np.take_along_axis(w,ji,axis=1)
    ws/=ws.sum(1)[:,None]
    for idx,ids in zip((rings_draw[0][0],rings_draw[-1][0]),pair):
        ji[idx]=body['JOINTS_0'][ids]
        ws[idx]=body['WEIGHTS_0'][ids]
    _,lookup,_,_,_=weld(body['POSITION'],body['triangles'])
    for index in np.r_[lower,upper]:
        coincident=lookup==lookup[index]
        body['JOINTS_0'][coincident]=body['JOINTS_0'][index]
        body['WEIGHTS_0'][coincident]=body['WEIGHTS_0'][index]
    base=len(body['POSITION'])
    mixed=np.vstack([body['POSITION'],surface])
    faces=np.vstack([body['triangles'],f+base])
    tree=cKDTree(body['POSITION'][np.r_[lower,upper]])
    distance=tree.query(mixed)[0]
    keep,lookup,_,edges,_=weld(mixed,faces)
    q=mixed[keep]
    factor=(1-smoothstep(distance[keep]/.048))*window(q[:,1],.491,.757,.058)
    factor*=1-.95*smoothstep((q[:,2]-.030)/.060)*smoothstep((q[:,1]-.647)/.078)
    mixed=fair(q.copy(),edges,factor*.91,21)[lookup]
    x,y,z=mixed.T
    side_limit=np.interp(y,[.570,.594,.625,.656,.680,.703,.731,.754],
                           [.106,.088,.077,.077,.084,.094,.112,.138])
    excess=np.maximum(abs(x+.009)-side_limit,0)
    side_factor=window(y,.573,.757,.031)*(1-smoothstep((z-.018)/.048))
    mixed[:,0]-=np.sign(x+.009)*excess*side_factor*.91
    n=dense_normals(mixed,faces)
    blend=np.maximum(1-smoothstep(distance[:base]/.057),side_factor[:base]*smoothstep(excess[:base]/.012))[:,None]
    body['NORMAL']=norm(body['NORMAL']*(1-blend)+n[:base]*blend)
    body['POSITION']=mixed[:base]
    patch={'POSITION':mixed[base:],'NORMAL':n[base:],'COLOR_0':np.vstack(cdata).astype('<f4'),
           'JOINTS_0':ji.astype('u1'),'WEIGHTS_0':ws.astype('<f4'),'triangles':f}
    print(f'Replaced the entire neck between {len(lower)} collar vertices and {len(upper)} head vertices')
    return body,patch


def run(model):
    parts=[(i,model.primitive(model.primitives[i])) for i in (0,4,5)]
    left_hip(parts[0][1],model)
    body,neck=reconnect_neck(model,parts)
    new_index=len(model.primitives)
    model.primitives.append({'attributes':{},'material':1})
    return [*split(body,parts),(new_index,neck)]


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args=parser.parse_args()
    m=Model(args.source)
    m.save(args.output,run(m))
