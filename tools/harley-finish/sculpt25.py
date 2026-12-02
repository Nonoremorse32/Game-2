"""Continue .24 using a welded, bounded edit; preserve texture, fingers, face and hair."""
import argparse, json, math
import numpy as np
from mesh import Model, dense_normals, fair, norm, smoothstep, weld

def band(v,a,b,f):
    return smoothstep((v-a)/f)*smoothstep((b-v)/f)

def quat_x(a):
    return [math.sin(a/2),0.,0.,math.cos(a/2)]

def global_positions(doc):
    parents={child:i for i,n in enumerate(doc['nodes']) for child in n.get('children',[])}
    result={}
    def get(i):
        if i not in result:
            n=doc['nodes'][i]
            if 'matrix' in n or n.get('rotation',[0,0,0,1])!=[0,0,0,1] or n.get('scale',[1,1,1])!=[1,1,1]:
                raise ValueError('Unexpected non-translation bind transform; do not guess')
            result[i]=np.array(n.get('translation',[0,0,0]),dtype=float)+(get(parents[i]) if i in parents else 0)
        return result[i]
    for i in range(len(doc['nodes'])):get(i)
    return result

def write_accessor(model,index,arr):
    a=model.doc['accessors'][index]
    v=model.doc['bufferViews'][a['bufferView']]
    width=arr.shape[1]
    assert a['componentType']==5126 and a['count']==len(arr)
    dest=np.ndarray(arr.shape,dtype='<f4',buffer=model.buffer,
        offset=v.get('byteOffset',0)+a.get('byteOffset',0),
        strides=(v.get('byteStride',4*width),4))
    dest[:]=arr
    if 'min' in a:a['min']=arr.min(0).tolist()
    if 'max' in a:a['max']=arr.max(0).tolist()

def fix_walk(model,old):
    doc=model.doc; nodes={n['name']:i for i,n in enumerate(doc['nodes']) if 'name' in n}
    clip=next(a for a in doc['animations'] if a['name']=='Walk')
    tracks={(doc['nodes'][c['target']['node']]['name'],c['target']['path']):clip['samplers'][c['sampler']] for c in clip['channels']}
    phase=np.linspace(0,1,len(model.read(tracks['Pelvis','translation']['input'])))
    root=old[nodes['Pelvis']]
    # Near-neutral pelvis, small natural rise during mid-stance.
    bob=-.012*np.cos(4*np.pi*phase)
    trans=np.tile(root,(len(phase),1));trans[:,0]+=.004*np.sin(2*np.pi*phase);trans[:,1]+=bob
    write_accessor(model,tracks['Pelvis','translation']['output'],trans)
    summary={}
    for side,offset in [('R',0.),('L',.5)]:
        thigh,shin,foot=[old[nodes[k+'.'+side]] for k in ['Thigh','Shin','Foot']]
        v1=shin-thigh;v2=foot-shin
        l1=np.linalg.norm(v1[1:]);l2=np.linalg.norm(v2[1:])
        angle1=math.atan2(v1[2],-v1[1]);angle2=math.atan2(v2[2],-v2[1])
        p=(phase+offset)%1;stance=p<.60
        u=np.clip((p-.60)/.40,0,1)
        # Foot is planted through stance, with a soft heel/toe lift in swing.
        half=.225
        z=np.where(stance,half-2*half*p/.60,-half+2*half*(u*u*(3-2*u)))+v1[2]+v2[2]
        lift=np.where(stance,0,.105*np.sin(np.pi*u)**1.5)
        down=-(v1[1]+v2[1])+bob-lift
        thighq=[];shinq=[];footq=[];maxerr=0
        for j in range(len(p)):
            distance=min(math.hypot(down[j],z[j]),l1+l2-.004)
            theta=math.atan2(z[j],down[j])
            knee=theta+math.acos(np.clip((l1*l1+distance*distance-l2*l2)/(2*l1*distance),-1,1))
            kdown=l1*math.cos(knee);kz=l1*math.sin(knee)
            finaldown=distance*math.cos(theta);finalz=distance*math.sin(theta)
            lower=math.atan2(finalz-kz,finaldown-kdown)
            a=angle1-knee;b=angle2-lower-a
            # Avoid backward knee and keep shoe nearly level during stance.
            toe=(.09*math.sin(2*math.pi*u[j]) if not stance[j] else 0.)
            thighq.append(quat_x(a));shinq.append(quat_x(b));footq.append(quat_x(-a-b+toe))
            maxerr=max(maxerr,math.hypot(finaldown-down[j],finalz-z[j]))
        for k,q in [('Thigh',thighq),('Shin',shinq),('Foot',footq)]:
            write_accessor(model,tracks[k+'.'+side,'rotation']['output'],np.array(q))
        summary[side]={'maximum_ankle_target_error_m':round(maxerr,4)}
    # Reduce harsh arm swing and keep both shoulders and elbows relaxed.
    for side,offset in [('R',0.),('L',.5)]:
        swing=np.cos(2*np.pi*(phase+offset))
        for name,angles in [('UpperArm',.22*swing),('Forearm',-.20-.09*swing)]:
            write_accessor(model,tracks[name+'.'+side,'rotation']['output'],np.array([quat_x(float(a)) for a in angles]))
    return summary

def sculpt(model):
    doc=model.doc;old=global_positions(doc)
    joints=doc['skins'][0]['joints'];ids={doc['nodes'][n]['name']:i for i,n in enumerate(joints)}
    # Shorten upper and lower arm segments, not fingers or hand shape.
    for side in ('R','L'):
        for name,factor in [('Forearm',.93),('Hand',.94)]:
            node=doc['nodes'][joints[ids[name+'.'+side]]]
            node['translation']=(np.array(node['translation'])*factor).tolist()
    new=global_positions(doc)
    shift=np.array([new[j]-old[j] for j in joints])
    # Correct inverse bind matrices to exactly match shortened skeleton.
    ibidx=doc['skins'][0]['inverseBindMatrices']
    ib=model.read(ibidx).astype(float)
    for i,j in enumerate(joints):
        m=ib[i].reshape(4,4,order='F')
        t=np.eye(4);t[:3,3]=-shift[i]
        ib[i]=(t@m).reshape(16,order='F')
    write_accessor(model,ibidx,ib)
    parts=[(i,model.primitive(p)) for i,p in enumerate(model.primitives) if i!=3]
    offsets=np.r_[0,np.cumsum([len(q['POSITION']) for _,q in parts])]
    orig=np.concatenate([q['POSITION'] for _,q in parts])
    faces=np.vstack([q['triangles']+a for (_,q),a in zip(parts,offsets)])
    unique,groups,_,edges,_=weld(orig,faces)
    points=orig[unique].astype(float); x,y,z=points.T.copy();a=np.abs(x+.012)
    ji=np.concatenate([q['JOINTS_0'] for _,q in parts])[unique]
    w=np.concatenate([q['WEIGHTS_0'] for _,q in parts])[unique]
    # Smooth the shortening field across shoulder/elbow seams, without scaling hand vertices.
    displacement=np.sum(shift[ji]*w[:,:,None],axis=1)
    for side in ('R','L'):
        upper=ids['UpperArm.'+side];fore=ids['Forearm.'+side]
        u=old[joints[upper]];e=old[joints[fore]];v=e-u
        t=np.clip((points-u)@v/(v@v),0,1)
        uw=np.sum(w*(ji==upper),axis=1)
        displacement+=uw[:,None]*t[:,None]*shift[fore]
    points+=displacement
    # Bounded surface fairing: inner thighs, posterior hip/upper leg transition,
    # underarm folds, elbows and shoulder silhouette. Do not touch face or hands.
    inner=band(y,-.55,-.08,.075)*(1-smoothstep((a-.045)/.085))
    hip=band(y,-.23,.13,.055)*band(a,.055,.23,.05)*(1-smoothstep((z+.035)/.075))
    pit=band(y,.28,.53,.065)*band(a,.13,.245,.042)*band(z,-.13,.09,.05)
    arm=np.sum(w*np.isin(ji,[ids[k+'.'+side] for side in ('L','R') for k in ('UpperArm','Forearm')]),axis=1)
    elbow=band(y,.17,.34,.045)*smoothstep((a-.16)/.055)*arm
    shoulder=band(y,.40,.56,.045)*band(a,.14,.27,.05)*arm
    wrist=band(y,.075,.19,.035)*smoothstep((a-.22)/.055)*arm
    area=np.maximum.reduce([inner*.88,hip*.7,pit*.88,elbow*.68,shoulder*.48,wrist*.48])
    before=points.copy()
    points=fair(points,edges,area,20)
    # Limit displacement from fairing to a few millimeters per vertex.
    delta=points-before;mag=np.linalg.norm(delta,axis=1)
    points=before+delta*np.minimum(1,.010/np.maximum(mag,1e-12))[:,None]
    positions=points[groups];normals=dense_normals(positions,faces)
    mix=np.clip(area[groups,None]*1.2,0,1)
    for i,(_,part) in enumerate(parts):
        sl=slice(offsets[i],offsets[i+1])
        part['POSITION']=positions[sl].astype(np.float32)
        part['NORMAL']=norm(part['NORMAL']*(1-mix[sl])+normals[sl]*mix[sl]).astype(np.float32)
        assert np.isfinite(part['POSITION']).all() and np.isfinite(part['NORMAL']).all()
    gait=fix_walk(model,old)
    print(json.dumps({'edited_welded_vertices':int((area>.01).sum()),'maximum_surface_fairing_m':float(np.max(np.linalg.norm(points-before,axis=1))), 'upper_arm_length_factor':.93,'forearm_length_factor':.94,'walk':gait},indent=2))
    return parts

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('output');a=p.parse_args()
    model=Model(a.source);model.save(a.output,sculpt(model))
