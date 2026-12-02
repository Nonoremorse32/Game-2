import argparse
from collections import defaultdict

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation

from mesh import Model, dense_normals, fair, norm, smoothstep, weld
from dorsal_repair import posterior_surface
from color_and_geometry import foot_direction, rotation_between, shade_back, window


def fix_legs(mesh, model, reference):
    pos=mesh['POSITION']
    baseline=reference.primitive(reference.primitives[0])
    used=np.unique(baseline['triangles'])
    assert np.array_equal(mesh['TEXCOORD_0'][:len(used)],baseline['TEXCOORD_0'][used])
    old=baseline['POSITION'][used]
    original=pos[:len(used)].copy()
    x,y,z=old.T
    # Restore the original taper in the upper leg and keep the calf and foot
    # detail. This removes the widened inner-thigh treatment from .10.
    band=window(y,-.47,-.076,.075)*.98
    pos[:len(used)]=original*(1-band[:,None])+old*band[:,None]
    y=pos[:len(used),1]
    x=pos[:len(used),0]
    medial=np.exp(-((abs(x+.012)-.029)/.041)**2)*window(y,-.365,-.108,.083)
    pos[:len(used),0]-=.0047*np.sign(x+.012)*medial
    reach=window(y,-.43,-.089,.100)
    pos[:len(used),0]-=np.where(x>-.012,.008,-.003)*reach*smoothstep((abs(x+.012)-.120)/.090)
    names={n['name']:i for i,n in enumerate(model.doc['nodes'])}
    joints=model.doc['skins'][0]['joints']
    matrices=model.read(model.doc['skins'][0]['inverseBindMatrices'])
    pelvis=np.array(model.doc['nodes'][names['Pelvis']]['translation'])
    for sign,side in [(-1,'R'),(1,'L')]:
        focus=(pos[:,0]*sign>.012)&(pos[:,1]<-.083)
        y=pos[focus,1]
        # Correct the original forward-set left knee by about four centimeters,
        # smoothly fading into the hip and ankle. Leave the neutral width close
        # to the original port through the entire thigh.
        levels=np.array([-1.02,-.87,-.72,-.54,-.39,-.22,-.08])
        if sign>0:
            depth=[-.012,-.016,-.023,-.034,-.045,-.022,0]
            lateral=[-.012,-.012,-.010,-.006,.001,.002,0]
        else:
            depth=[.004,.007,.012,.016,.018,.009,0]
            lateral=[-.010,-.010,-.008,-.005,-.001,0,0]
        move_x=PchipInterpolator(levels,lateral)
        move_z=PchipInterpolator(levels,depth)
        pos[focus,0]+=move_x(y)*smoothstep((abs(pos[focus,0])-.012)/.050)
        pos[focus,2]+=move_z(y)*smoothstep((abs(pos[focus,0])-.012)/.050)
        parent=pelvis.copy()
        new_parent=parent.copy()
        old_ankle=None
        for bone in ['Thigh','Shin','Foot']:
            j=names[bone+'.'+side]
            absolute=parent+np.array(model.doc['nodes'][j]['translation'])
            changed=absolute.copy()
            if bone!='Thigh':
                changed[0]+=move_x(absolute[1])
                changed[2]+=move_z(absolute[1])
            model.doc['nodes'][j]['translation']=(changed-new_parent).tolist()
            inv=matrices[joints.index(j)].reshape(4,4)
            assert np.allclose(inv[:3,:3],np.eye(3),atol=.001)
            inv[3,:3]=-changed
            parent=absolute
            new_parent=changed
            if bone=='Foot':old_ankle=changed
        angle=foot_direction(pos,sign)
        # Reduce the source toe flare without forcing both feet parallel.
        target=sign*.055
        delta=np.clip(.49*(target-angle),-.17,.17)
        shift=Rotation.from_euler('y',delta).apply(pos[focus]-old_ankle)+old_ankle-pos[focus]
        pos[focus]+=shift*smoothstep((-.783-y)/.118)[:,None]
        print(side,'knee depth change',round(float(move_z(-.39)),3),'foot yaw correction',round(np.rad2deg(delta),1))
    model.doc['skins'][0]['inverseBindMatrices']=model.append(matrices.astype('<f4'),'MAT4',5126)
    keep,lookup,_,edges,_=weld(pos,mesh['triangles'])
    lower=window(pos[keep,1],-.83,-.078,.100)*.63
    pos[:]=fair(pos[keep].copy(),edges,lower,9)[lookup]


def rebuild_walk(model, pos):
    walk=next(a for a in model.doc['animations'] if a['name']=='Walk')
    nodes=model.doc['nodes']
    bind={n['name']:np.array(n['translation']) for n in nodes if 'translation'in n}
    links={}
    for c in walk['channels']:
        node=c['target']['node']
        links[nodes[node]['name'],c['target']['path']]=walk['samplers'][c['sampler']]
    times=np.linspace(0,1.12,49,dtype='<f4')
    samples=defaultdict(list)
    soles={}
    for side,direction in [('R',-1),('L',1)]:
        foot=bind['Pelvis']+bind['Thigh.'+side]+bind['Shin.'+side]+bind['Foot.'+side]
        soles[side]=pos[(pos[:,0]*direction>0)&(pos[:,1]<-.902)]-foot
    high=[]
    for cycle in np.linspace(0.,1.,49):
        phase=cycle*np.pi*2
        root=bind['Pelvis']+[-.012*np.cos(phase),-.047+.025*(1-np.cos(2*phase))/2,0]
        orient=Rotation.from_euler('xyz',[-.012,.032*np.cos(phase),.018*np.cos(phase)])
        samples['Pelvis','translation'].append(root)
        def add(key,rotation):
            samples[key,'rotation'].append(rotation.as_quat())
        add('Pelvis',orient)
        add('Spine',Rotation.from_euler('xyz',[.025,-.060*np.cos(phase),-.010*np.cos(phase)]))
        add('Head',Rotation.from_euler('xyz',[-.012,.025*np.cos(phase),-.008*np.cos(phase)]))
        for side,direction,off in [('R',-1,0),('L',1,.5)]:
            beat=(cycle+off)%1
            thigh,shin,foot=[joint+'.'+side for joint in ('Thigh','Shin','Foot')]
            first,second=bind[shin],bind[foot]
            hip=root+orient.apply(bind[thigh])
            contact=.61
            stride=.297
            if beat<contact:
                t=beat/contact
                phiz=stride*(1-2*t)
                pitch=-.147*(1-smoothstep(t/.21))+.216*smoothstep((t-.75)/.25)
                lift=0.
            else:
                t=(beat-contact)/(1-contact)
                phiz=-stride*np.cos(np.pi*t)
                pitch=.216*(1-smoothstep(t/.54))-.147*smoothstep((t-.60)/.4)
                lift=.071*np.sin(np.pi*t)**1.30
            foot_world=Rotation.from_euler('xyz',[pitch,direction*.012,0])
            floor=foot_world.apply(soles[side])[:,1].min()
            target=np.array([-.011+direction*(.132+.003*np.sin(np.pi*beat)**2),-.993-floor+lift,phiz+.012])
            axis=norm(target-hip)
            l1=np.linalg.norm(first);l2=np.linalg.norm(second)
            distance=np.clip(np.linalg.norm(target-hip),abs(l1-l2)+.0002,l1+l2-.0003)
            axial=(distance**2+l1*l1-l2*l2)/(2*distance)
            side_axis=np.array([direction*.073,0,1.])
            bend=norm(side_axis-np.dot(side_axis,axis)*axis)
            knee=hip+axis*axial+bend*np.sqrt(max(0,l1*l1-axial*axial))
            ankle=hip+axis*distance
            if lift==0:high.append(ankle[1]+floor)
            thigh_world=rotation_between(first,knee-hip)
            calf_world=rotation_between(second,ankle-knee)
            add(thigh,orient.inv()*thigh_world)
            add(shin,thigh_world.inv()*calf_world)
            add(foot,calf_world.inv()*foot_world)
            swing=np.cos(2*np.pi*beat-.26)
            add('UpperArm.'+side,Rotation.from_euler('xyz',[.209*swing+direction*.008,direction*.023,direction*.019]))
            add('Forearm.'+side,Rotation.from_euler('xyz',[-.115-.067*max(0,-swing),0,0]))
    time=model.append(times,'SCALAR',5126,True)
    for key,access in links.items():
        access['input']=time
        access['output']=model.append(np.asarray(samples[key],dtype='<f4'),'VEC4' if key[1]=='rotation' else 'VEC3',5126)
    print('Planted sole variation:',round(float(max(high)-min(high)),4))


def refine(reference, model, source):
    skin=model.primitive(model.primitives[0])
    start=skin['POSITION'].copy()
    fix_legs(skin,model,reference)
    keep,idx,_,edges,_=weld(skin['POSITION'],skin['triangles'])
    mesh=skin['POSITION'][keep].copy()
    x,y,z=mesh.T.copy()
    # Remove thin ridges at the sides of the lower neck with a narrow mask.
    # Keep the jaw, center throat and chest out of this pass.
    collar=window(y,.493,.681,.047)*window(abs(x+.010),.054,.191,.043)*window(z,-.030,.105,.035)
    width=np.interp(y,[.495,.527,.552,.577,.605,.636,.670],[.181,.146,.115,.092,.081,.083,.102])
    center=-.016
    depth=np.interp(y,[.495,.526,.550,.578,.607,.652,.681],[.125,.108,.088,.075,.070,.073,.088])
    factor=np.sqrt(((x+.010)/width)**2+((z-center)/depth)**2)
    scrap=smoothstep((factor-1.01)/.31)
    amount=collar*np.where(x<-.012,.92,.50)
    shift=amount*(1-(1-.22*scrap)/np.maximum(factor,1))
    mesh[:,0]-=shift*(x+.010)
    mesh[:,2]-=shift*(z-center)
    skin['POSITION'][:]=fair(mesh,edges,collar*.91,22)[idx]
    blend=smoothstep(np.linalg.norm(skin['POSITION']-start,axis=1)/.024)
    normals=dense_normals(skin['POSITION'],skin['triangles'])
    skin['NORMAL']=norm(skin['NORMAL']*(1-blend[:,None])+normals*blend[:,None])
    rebuild_walk(model,skin['POSITION'])
    shade_back(model,skin)
    back=posterior_surface(skin,model,source)
    model.primitives.append({'attributes':{},'material':1})
    return [(0,skin),(3,source.primitive(source.primitives[3])),(4,back)]


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('base')
    parser.add_argument('pigtails')
    parser.add_argument('reference')
    parser.add_argument('output')
    args=parser.parse_args()
    base=Model(args.base)
    base.save(args.output,refine(Model(args.reference),base,Model(args.pigtails)))
