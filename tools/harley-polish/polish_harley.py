import argparse
from collections import defaultdict
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial.transform import Rotation

from mesh import Model, dense_normals, fair, norm, smoothstep, weld
from neck_surface import rebuild_neck


def profile(y, anchors):
    x, value = np.asarray(anchors).T
    return np.interp(y, x, value)


def window(y, bottom, top, feather):
    return smoothstep((y-bottom)/feather)*smoothstep((top-y)/feather)


HALF_WIDTH = [(-1.02,.150),(-.86,.147),(-.69,.146),(-.55,.143),(-.39,.141),(-.28,.138),(-.16,.136),(-.07,.129),(.12,.122)]
CENTER_Z = [(-1.02,.037),(-.95,.040),(-.87,-.028),(-.80,-.026),(-.68,-.017),(-.55,.002),(-.48,.019),(-.40,.048),(-.28,.047),(-.16,.035),(-.06,.016),(.12,-.006)]
SOURCE = {
    -1: [(-1.02,-.077,.026),(-.95,-.079,.026),(-.87,-.096,-.040),(-.80,-.108,-.048),(-.68,-.120,-.043),(-.55,-.130,-.042),(-.48,-.127,-.031),(-.40,-.115,.003),(-.28,-.129,.010),(-.16,-.143,.020),(-.06,-.128,.022),(.12,-.112,-.006)],
     1: [(-1.02,.128,.074),(-.95,.130,.074),(-.87,.164,-.005),(-.80,.165,.007),(-.68,.156,.034),(-.55,.150,.053),(-.48,.143,.074),(-.40,.124,.119),(-.28,.119,.094),(-.16,.107,.060),(-.06,.101,.012),(.12,.089,-.006)],
}


def leg_shape(points, sign):
    x,y,z=points.T
    source=np.array(SOURCE[sign])
    def curve(anchors,value):
        table=np.asarray(anchors)
        return PchipInterpolator(table[:,0],table[:,value],extrapolate=False)(np.clip(y,table[0,0],table[-1,0]))
    sx=curve(source,1)
    sz=curve(source,2)
    tx=-.011+sign*curve(HALF_WIDTH,1)
    tz=curve(CENTER_Z,1)
    # Blend the correction through the hip rather than moving the whole pelvis.
    influence=smoothstep((.105-y)/.259)
    influence*=1-(1-smoothstep(abs(x+.011)/.056))*smoothstep((y+.224)/.15)
    taper=1-sign*.041*window(y,-.503,-.044,.151)*smoothstep(abs(x+.011)/.062)
    return np.column_stack([x+(tx-sx)*influence+(x-sx)*(taper-1),y,
                            z+(tz-sz)*influence+(z-sz)*(taper-1)])


def foot_direction(pos, sign):
    foot=pos[(pos[:,0]*sign>.042)&(pos[:,1]<-.893)]
    heel=foot[foot[:,2]<np.quantile(foot[:,2],.14),:][:,[0,2]].mean(0)
    toe=foot[foot[:,2]>np.quantile(foot[:,2],.86),:][:,[0,2]].mean(0)
    return np.arctan2(*(toe-heel))


def align_legs(skin, model):
    p=skin['POSITION']
    x,y,z=p.T.copy()
    leg_bias=np.where(x<-.011,-1,1)
    for sign,side in [(-1,'R'),(1,'L')]:
        lookup=(leg_bias==sign)&(y<.105)
        p[lookup]=leg_shape(p[lookup],sign)
        yaw=foot_direction(p,sign)
        pivot=np.array([sign*.148-.011,-.872,-.035])
        turn=(sign*.049-yaw)*.90
        offset=p[lookup]-pivot
        blend=smoothstep((-.763-p[lookup,1])/.139)
        turn_rot=Rotation.from_euler('y',turn)
        p[lookup]+=((turn_rot.apply(offset)-offset)*blend[:,None]).astype(p.dtype)
        print(f'{side} foot corrected by {np.rad2deg(turn):.1f} degrees',flush=True)

    # Rebasing the three leg joints and their inverse binds keeps the change
    # coherent under skinning as well as in the standing pose.
    nodes=model.doc['nodes']
    all_joint_ids=model.doc['skins'][0]['joints']
    inverse=model.read(model.doc['skins'][0]['inverseBindMatrices'])
    index={n['name']:i for i,n in enumerate(nodes) if 'name' in n}
    pelvis=np.array(nodes[index['Pelvis']]['translation'])
    for side,sign in [('R',-1),('L',1)]:
        parent=pelvis
        centers=[[-.011+sign*.127,.070,-.009],
                 [-.011+sign*.140,-.372,.045],
                 [-.011+sign*.146,-.868,-.034]]
        for bone,absolute in zip(['Thigh','Shin','Foot'],centers):
            j=index[bone+'.'+side]
            absolute=np.array(absolute)
            nodes[j]['translation']=(absolute-parent).tolist()
            matrix=inverse[all_joint_ids.index(j)].reshape(4,4)
            assert np.allclose(matrix[:3,:3],np.eye(3),atol=.001)
            matrix[3,:3]=-absolute
            parent=absolute
    model.doc['skins'][0]['inverseBindMatrices']=model.append(inverse.astype('<f4'),'MAT4',5126)
    return p


def blend_back(skin, reference, model):
    p=skin['POSITION']
    keep, idx, _, edges, _=weld(p,skin['triangles'])
    v=p[keep].copy()
    x,y,z=v.T.copy()
    central=1-smoothstep((abs(x+.005)-.125)/.098)
    posterior=smoothstep((-.024-z)/.052)
    blend=window(y,.285,.694,.105)*central*posterior
    mid=profile(y,[(.28,-.041),(.34,-.066),(.38,-.090),(.43,-.113),(.46,-.121),
                  (.49,-.113),(.53,-.095),(.56,-.084),(.59,-.083),(.62,-.092),(.652,-.110),(.69,-.129)])
    breadth=profile(y,[(.30,.155),(.42,.201),(.49,.198),(.53,.164),(.58,.096),(.64,.093),(.70,.106)])
    edge=np.clip(abs(x+.009)/breadth,0,1)
    # An upper-back cross-section has a gentle spine valley and falls toward
    # the shoulders. Compress old folds significantly past that envelope.
    target=mid+.028*edge**2+.005*np.exp(-((x+.008)/.019)**2)*window(y,.32,.56,.055)
    v[:,2]+=blend*.91*(target-z)
    # The source has a second sheet of former hair folded through the nape.
    # Map its original coordinates and recess that sheet within the skin.
    old=reference.primitive(reference.primitives[0])
    used=np.unique(old['triangles'])
    assert np.array_equal(skin['TEXCOORD_0'][:len(used)],old['TEXCOORD_0'][used])
    old_pos=np.vstack([old['POSITION'][used],p[len(used):]])[keep]
    ox,oy,oz=old_pos.T
    natural_depth=profile(oy,[(.42,-.131),(.47,-.139),(.51,-.138),(.545,-.136),(.58,-.129),(.616,-.123)])
    folded=smoothstep((natural_depth-oz)/.026)*window(oy,.45,.651,.062)
    folded*=1-smoothstep((abs(ox+.009)-.144)/.092)
    v[:,2]+=.054*folded
    clean=window(y,.405,.673,.066)*posterior*central
    names=[model.doc['nodes'][i]['name'] for i in model.doc['skins'][0]['joints']]
    for k in np.flatnonzero(clean[idx]>.05):
        value=clean[idx[k]]
        neck=.84*smoothstep((y[idx[k]]-.491)/.144)
        influences=defaultdict(float)
        for joint,weight in zip(skin['JOINTS_0'][k],skin['WEIGHTS_0'][k]):
            influences[joint]+=weight*(1-value)
        influences[names.index('Spine')]+=value*(1-neck)
        influences[names.index('Neck')]+=value*neck
        weights=sorted(influences.items(),key=lambda item:-item[1])[:4]
        weights+= [(0,0)]*(4-len(weights))
        total=sum(weight for _,weight in weights)
        skin['JOINTS_0'][k]=[joint for joint,_ in weights]
        skin['WEIGHTS_0'][k]=[weight/total for _,weight in weights]
    # Keep the roll into the shoulders and elongate the transition into the neck.
    rock=window(y,.408,.611,.063)*posterior*central
    v[:,0]+=rock*.003*np.sin((x+.011)*25)
    v=fair(v,edges,np.maximum.reduce([blend,.32*rock,folded*.53])*.91,19)
    p[:]=v[idx]
    return blend[idx]


def shade_back(model, skin):
    image=model.texture()
    height,width=image.shape[:2]
    p=skin['POSITION']
    uv=skin['TEXCOORD_0']
    tri=skin['triangles']
    xx,yy,zz=p.T
    neutral=(yy>.31)&(yy<.413)&(zz<-.060)&(abs(xx)<.089)
    ij=np.round(uv[neutral]*[width-1,height-1]).astype(int)
    skin_tone=np.median(image[ij[:,1],ij[:,0]],axis=0)
    low=np.asarray(Image.fromarray(np.uint8(image*255)).filter(ImageFilter.GaussianBlur(5)))/255.
    detail=image-low
    render=image.copy()
    opacity=np.zeros((height,width))
    # Paint the posterior head and neck by interpolating model coordinates
    # inside each atlas triangle. The hairline is independent of UV islands.
    for ids in tri[np.any((yy[tri]>.318)&(zz[tri]<.011),axis=1)]:
        co=p[ids]
        center=co.mean(0)
        if center[1]<.312 or center[2]>.022:continue
        t=uv[ids]*[width-1,height-1]
        lo=np.maximum(0,np.floor(t.min(0)).astype(int))
        hi=np.minimum([width-1,height-1],np.ceil(t.max(0)).astype(int))
        if np.any(hi-lo>135):continue
        d=(t[1]-t[0]);e=(t[2]-t[0])
        det=d[0]*e[1]-d[1]*e[0]
        if abs(det)<1e-7:continue
        gx,gy=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        fx,fy=gx-t[0,0],gy-t[0,1]
        a=(fx*e[1]-fy*e[0])/det
        b=(d[0]*fy-d[1]*fx)/det
        inside=(np.minimum.reduce([a,b,1-a-b])>-.13)
        gx,gy,a,b=gx[inside],gy[inside],a[inside],b[inside]
        x,y,z=(co[0]+a[:,None]*(co[1]-co[0])+b[:,None]*(co[2]-co[0])).T
        depth=smoothstep((.030-z)/.076)
        feather=depth*smoothstep((y-.328)/.137)
        region=1-smoothstep((abs(x+.009)-.145)/.075)*(1-smoothstep((y-.49)/.075))
        amount=feather*region
        angle=np.arctan2(x+.010,-(z+.020))
        side=np.clip(abs(angle)/1.53,0,1)
        # A low central nape curves up behind each ear, with a soft fine edge.
        hairline=.668 + .063*side**1.72 + .004*np.cos(angle*3)
        wisps=.0023*np.sin(53*angle+y*40)+.0017*np.sin(107*angle-y*27)
        hair=smoothstep((y-hairline+wisps)/.016)
        root=np.array([.675,.568,.417])
        grooves=.025*np.cos(angle*61+1.35*np.sin(y*17)+y*39)+.013*np.sin(angle*131+y*56)
        light=.024*np.cos(angle*4)+.028*smoothstep((y-.712)/.18)
        hair_rgb=root+((grooves+light)[:,None]*[1,.86,.60])
        variation=.018*np.sin(angle*2)+.017*smoothstep((y-.36)/.22)
        skin_rgb=skin_tone+variation[:,None]*[1,.82,.74]
        addition=detail[gy,gx]*(.18+.12*hair[:,None])
        color=skin_rgb*(1-hair[:,None])+hair_rgb*hair[:,None]+addition
        eligible=amount>opacity[gy,gx]
        gx,gy,amount,color=gx[eligible],gy[eligible],amount[eligible],color[eligible]
        opacity[gy,gx]=amount
        render[gy,gx]=image[gy,gx]*(1-amount[:,None])+color*amount[:,None]
    # Fill the atlas gutters next to the edited islands to avoid dye-colored
    # fringes when the texture is minified on a phone.
    from scipy.ndimage import distance_transform_edt
    edited=opacity>.12
    distance, nearest=distance_transform_edt(~edited,return_indices=True)
    gutter=(distance<=2)&(~edited)
    render[gutter]=render[nearest[0][gutter],nearest[1][gutter]]
    encoded=BytesIO()
    Image.fromarray(np.uint8(np.clip(render,0,1)*255)).save(encoded,'JPEG',quality=95,subsampling=0,optimize=True)
    payload=encoded.getvalue()
    model.buffer.extend(b'\0'*(-len(model.buffer)%4))
    model.doc['images'][0]['bufferView']=len(model.doc['bufferViews'])
    model.doc['bufferViews'].append({'buffer':0,'byteOffset':len(model.buffer),'byteLength':len(payload)})
    model.buffer.extend(payload)


def sculpt_tails(model):
    joints=model.doc['skins'][0]['joints']
    joint_name={model.doc['nodes'][j]['name']:i for i,j in enumerate(joints)}
    p,f,col,ji,w=[],[],[],[],[]

    def add(pos,color,head,tail,tail_weight):
        p.append(pos)
        col.append(np.clip(color,0,1))
        ji.append([head,tail,0,0])
        w.append([1-tail_weight,tail_weight,0,0])

    for side,sign in [('R',-1),('L',1)]:
        root=joint_name['Head']
        joint=joint_name['Hair.'+side]
        blue=sign>0
        dy=.010 if blue else -.004
        track=np.array([[.084,.871,-.083],[.115,.881,-.105],[.153,.851,-.135],[.172,.758,-.153],
                        [.164,.676,-.183],[.167 if blue else .177,.586,-.215],
                        [.182 if blue else .212,.509+(.016 if blue else 0),-.232]])
        track[:,0]=track[:,0]*sign-.009
        track[:,1]+=dy
        curve=CubicSpline(np.linspace(0,1,len(track)),track,axis=0)
        natural=np.array([.59,.435,.269])
        pigment=np.array([.018,.205,.345]) if blue else np.array([.397,.023,.071])

        def section(t):
            location=curve(t)
            tangent=norm(curve(t,1))
            horizontal=norm(np.cross(tangent,[0,0,1]))
            binormal=np.cross(tangent,horizontal)
            size=profile(t,[(0,.014),(.085,.023),(.19,.041),(.33,.043),(.57,.041),(.73,.029),(.87,.016),(1,.001)])
            return location,tangent,horizontal,binormal,size

        def strand(angle,size,first,last,style,core=False):
            rings=50 if core else 29
            around=32 if core else 9
            start=len(p)
            for i,t in enumerate(np.linspace(first,last,rings)):
                location,axis,u,v,radius=section(t)
                ft=i/(rings-1)
                direction=angle+.52*t+.22*np.sin(t*3.8+style)*t
                if not core:
                    location+=(u*np.cos(direction)+v*.77*np.sin(direction))*radius*(.77+.23*smoothstep((t-.15)/.53))
                    location+=u*radius*.14*np.sin(10.0*t+style)*smoothstep((t-.40)/.38)
                    location+=smoothstep((t-.63)/.26)*(.013*np.sin(style*2.1)*u+.008*np.cos(style*3)*v)
                    taper=smoothstep((ft+.009)/.14)*smoothstep((1.011-ft)/.24)
                else:
                    taper=1.
                for j in range(around):
                    a=j*2*np.pi/around
                    waviness=1+.10*np.sin(5*a-4*t+style)+.040*np.cos(11*a+6.4*t)
                    d=max(.00012,radius*size*taper)*waviness
                    q=location+(u*np.cos(a)+v*.80*np.sin(a))*d
                    dye=smoothstep((t-.465+.046*np.sin(a*4+style))/.37)
                    wave=.89+.13*np.cos(a*(12 if core else 4)+1.2*np.sin(t*12+style))+.058*np.cos(a*7+t*17)
                    color=(natural*(1-dye)+pigment*dye)*wave
                    add(q,color,root,joint,.98*smoothstep((t-.047)/.77))
            for i in range(rings-1):
                for j in range(around):
                    a=start+i*around+j
                    b=start+i*around+(j+1)%around
                    f.extend([(a,b,a+around),(b,b+around,a+around)])
            end=start+(rings-1)*around
            for j in range(1,around-1):
                f.extend([(start,start+j+1,start+j),(end,end+j,end+j+1)])

        strand(0,1,0,1,0,True)
        for i in range(17):
            start=.105+.17*(.5+.5*np.cos(i*2.9))
            finish=.83+.165*(.5+.5*np.sin(i*3.75))
            strand(i*2*np.pi/17,.18+.091*np.sin(i*2.4)**2,start,finish,i*.72)
        for i in range(4):
            strand(i*1.79+.14,.036,.18+i*.10,.89+i*.025,1.9*i)
        loc,axis,u,v,radius=section(.105)
        start=len(p)
        for i in range(7):
            ring=i*2*np.pi/7
            for j in range(24):
                angle=j*2*np.pi/24
                thickness=radius*1.013+.00215*np.cos(ring)
                q=loc+(u*np.cos(angle)+v*.82*np.sin(angle))*thickness+.0038*np.sin(ring)*axis
                add(q,pigment*.67,root,joint,tail_weight(.105))
        for i in range(7):
            for j in range(24):
                a=start+i*24+j;b=start+i*24+(j+1)%24
                c=start+((i+1)%7)*24+j;d=start+((i+1)%7)*24+(j+1)%24
                f.extend([(a,b,c),(b,d,c)])
    p=np.asarray(p,'<f4')
    f=np.asarray(f)
    return {'POSITION':p,'NORMAL':dense_normals(p,f),'COLOR_0':np.asarray(col,'<f4'),
            'JOINTS_0':np.asarray(ji,'u1'),'WEIGHTS_0':np.asarray(w,'<f4'),'triangles':f}


def tail_weight(t):
    return .98*smoothstep((t-.047)/.77)


def rotation_between(a,b):
    a,b=norm(np.asarray(a)),norm(np.asarray(b))
    return Rotation.from_quat(np.r_[np.cross(a,b),1+np.dot(a,b)])


def retarget_walk(model, pos):
    walk=next(a for a in model.doc['animations'] if a['name']=='Walk')
    nodes=model.doc['nodes']
    bind={n['name']:np.array(n['translation']) for n in nodes if 'translation' in n}
    channels={}
    for channel in walk['channels']:
        target=channel['target']
        channels[nodes[target['node']]['name'],target['path']]=walk['samplers'][channel['sampler']]
    count=49
    times=np.linspace(0,1.12,count,dtype='<f4')
    samples=defaultdict(list)
    floor={-1:[],1:[]}
    for cycle in np.linspace(0,1,count):
        pulse=2*np.pi*cycle
        pelvis=bind['Pelvis']+[-.014*np.cos(pulse),-.048+.029*(1-np.cos(2*pulse))/2,0]
        pelvis_r=Rotation.from_euler('xyz',[-.012,.034*np.cos(pulse),.022*np.cos(pulse)])
        samples['Pelvis','translation'].append(pelvis)
        def add(name,orientation):
            samples[name,'rotation'].append(orientation.as_quat())
        add('Pelvis',pelvis_r)
        add('Spine',Rotation.from_euler('xyz',[.025,-.064*np.cos(pulse),-.011*np.cos(pulse)]))
        add('Head',Rotation.from_euler('xyz',[-.012,.029*np.cos(pulse),-.008*np.cos(pulse)]))
        for side,sign,offset in [('R',-1,0),('L',1,.5)]:
            phase=(cycle+offset)%1
            thigh,shin,foot=[n+'.'+side for n in ('Thigh','Shin','Foot')]
            link1,link2=bind[shin],bind[foot]
            hip=pelvis+pelvis_r.apply(bind[thigh])
            rest_ankle=bind['Pelvis']+bind[thigh]+link1+link2
            contact=.61
            half=.307
            if phase<contact:
                frac=phase/contact
                z=half*(1-2*frac)
                pitch=-.165*(1-smoothstep(frac/.23))+.225*smoothstep((frac-.78)/.22)
                lift=0
            else:
                frac=(phase-contact)/(1-contact)
                z=-half*np.cos(np.pi*frac)
                lift=.073*np.sin(np.pi*frac)**1.30
                pitch=.225*(1-smoothstep(frac/.59))-.165*smoothstep((frac-.64)/.36)
            foot_r=Rotation.from_euler('xyz',[pitch,sign*.012,0])
            shoe=(pos[:,0]*sign>0)&(pos[:,1]<-.901)
            sole=pos[shoe]-rest_ankle
            sole_level=np.min(foot_r.apply(sole)[:,1])
            target=np.array([-.011+sign*(.151+.006*np.sin(np.pi*phase)**2),-.993-sole_level+lift,z+.014])
            direction=norm(target-hip)
            l1,l2=np.linalg.norm(link1),np.linalg.norm(link2)
            distance=np.clip(np.linalg.norm(target-hip),abs(l1-l2)+.0001,l1+l2-.0003)
            d=(distance**2+l1*l1-l2*l2)/(2*distance)
            height=np.sqrt(max(0,l1*l1-d*d))
            bend=np.array([sign*.16,0,1])
            pole=norm(bend-np.dot(bend,direction)*direction)
            knee=hip+direction*d+pole*height
            ankle=hip+direction*distance
            thigh_world=rotation_between(link1,knee-hip)
            shin_world=rotation_between(link2,ankle-knee)
            add(thigh,pelvis_r.inv()*thigh_world)
            add(shin,thigh_world.inv()*shin_world)
            add(foot,shin_world.inv()*foot_r)
            arm=np.cos(2*np.pi*phase-.26)
            add('UpperArm.'+side,Rotation.from_euler('xyz',[.209*arm+sign*.008,sign*.023,sign*.019]))
            add('Forearm.'+side,Rotation.from_euler('xyz',[-.115-.067*max(0,-arm),0,0]))
            if lift==0:floor[sign].append(ankle[1]+sole_level)
    time=model.append(times,'SCALAR',5126,True)
    for key,channel in channels.items():
        values=np.asarray(samples[key],dtype='<f4')
        channel['input']=time
        channel['output']=model.append(values,'VEC4' if key[1]=='rotation' else 'VEC3',5126)
    print('Planted foot sole ranges:',[(round(min(a),4),round(max(a),4)) for a in floor.values()],flush=True)


def polish(model,reference):
    skin=model.primitive(model.primitives[0])
    original=skin['POSITION'].copy()
    back=blend_back(skin,reference,model)
    align_legs(skin,model)
    p=skin['POSITION']
    f=skin['triangles']
    modified=np.linalg.norm(p-original,axis=1)
    blend=np.maximum(smoothstep(modified/.016),back*.72)
    new=dense_normals(p,f)
    skin['NORMAL']=norm((1-blend[:,None])*skin['NORMAL']+blend[:,None]*new)
    shade_back(model,skin)
    retarget_walk(model,p)
    collar=rebuild_neck(skin,model)
    model.primitives.append({'attributes':{},'material':1})
    return [(0,skin),(3,sculpt_tails(model)),(4,collar)]


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('current')
    parser.add_argument('output')
    parser.add_argument('reference')
    args=parser.parse_args()
    model=Model(args.current)
    model.save(args.output,polish(model,Model(args.reference)))
