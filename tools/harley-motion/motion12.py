from collections import defaultdict

import numpy as np
from scipy.spatial.transform import Rotation

from mesh import norm, smoothstep
from color_and_geometry import rotation_between

def rebuild_walk(model, pos):
    for speed in ('Walk','Run'):
        bake(model,pos,speed)

def bake(model,pos,speed):
    running=speed=='Run'
    walk=next(a for a in model.doc['animations'] if a['name']==speed)
    nodes=model.doc['nodes']
    bind={n['name']:np.array(n['translation']) for n in nodes if 'translation'in n}
    links={}
    for c in walk['channels']:
        node=c['target']['node']
        links[nodes[node]['name'],c['target']['path']]=walk['samplers'][c['sampler']]
    times=np.linspace(0,.78 if running else 1.12,49,dtype='<f4')
    samples=defaultdict(list)
    soles={}
    for side,direction in [('R',-1),('L',1)]:
        foot=bind['Pelvis']+bind['Thigh.'+side]+bind['Shin.'+side]+bind['Foot.'+side]
        soles[side]=pos[(pos[:,0]*direction>0)&(pos[:,1]<-.902)]-foot
    high=[]
    for cycle in np.linspace(0.,1.,49):
        phase=cycle*np.pi*2
        root=bind['Pelvis']+[-.012*np.cos(phase),(-.050 if running else -.052)+(.040 if running else .028)*(1-np.cos(2*phase))/2,0]
        orient=Rotation.from_euler('xyz',[-.012,.032*np.cos(phase),.018*np.cos(phase)])
        samples['Pelvis','translation'].append(root)
        def add(key,rotation):
            samples[key,'rotation'].append(rotation.as_quat())
        add('Pelvis',orient)
        add('Spine',Rotation.from_euler('xyz',[.11 if running else .030,-(.085 if running else .064)*np.cos(phase),-.015*np.cos(phase)]))
        add('Head',Rotation.from_euler('xyz',[-.012,.025*np.cos(phase),-.008*np.cos(phase)]))
        for side,direction,off in [('R',-1,0),('L',1,.5)]:
            beat=(cycle+off)%1
            thigh,shin,foot=[joint+'.'+side for joint in ('Thigh','Shin','Foot')]
            first,second=bind[shin],bind[foot]
            hip=root+orient.apply(bind[thigh])
            contact=.45 if running else .61
            stride=.371 if running else .297
            if beat<contact:
                t=beat/contact
                phiz=stride*(1-2*t)
                pitch=-.147*(1-smoothstep(t/.21))+.216*smoothstep((t-.75)/.25)
                lift=0.
            else:
                t=(beat-contact)/(1-contact)
                phiz=-stride*np.cos(np.pi*t)
                pitch=.216*(1-smoothstep(t/.54))-.147*smoothstep((t-.60)/.4)
                lift=(.202 if running else .119)*np.sin(np.pi*t)**1.38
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
            add('UpperArm.'+side,Rotation.from_euler('xyz',[(.35 if running else .249)*swing+direction*.008,direction*.033,direction*.025]))
            add('Forearm.'+side,Rotation.from_euler('xyz',[-(.58 if running else .125)-(.35 if running else .255)*(.5-.5*np.cos(2*np.pi*beat-.70)),0,0]))
    time=model.append(times,'SCALAR',5126,True)
    for key,access in links.items():
        access['input']=time
        access['output']=model.append(np.asarray(samples[key],dtype='<f4'),'VEC4' if key[1]=='rotation' else 'VEC3',5126)
    print('Planted sole variation:',round(float(max(high)-min(high)),4))

