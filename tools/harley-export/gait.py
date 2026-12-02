from sculpt import *

def rotation_between(a,b):
    a,b=normalize(np.asarray(a)),normalize(np.asarray(b))
    return Rotation.from_quat(np.r_[np.cross(a,b),1+np.dot(a,b)])

def walk_replacement():
    walk=next(a for a in g['animations'] if a['name']=='Walk')
    channels={}
    for channel in walk['channels']:
        target=channel['target']
        sample=walk['samplers'][channel['sampler']]
        channels[g['nodes'][target['node']]['name'],target['path']]=sample
    nodes={n.get('name'):n for n in g['nodes']}
    bind={name:np.array(n['translation']) for name,n in nodes.items() if 'translation'in n}
    count=49
    duration=1.12
    times=np.linspace(0,duration,count,dtype='<f4')
    samples=defaultdict(list)
    support=[]
    for cycle in np.linspace(0,1,count):
        pulse=2*np.pi*cycle
        pelvis=bind['Pelvis']+[-.017*np.cos(pulse),-.048+.030*(1-np.cos(2*pulse))/2,0]
        pelvis_r=Rotation.from_euler('xyz',[-.014,.036*np.cos(pulse),.023*np.cos(pulse)])
        samples['Pelvis','translation'].append(pelvis)
        def add(name,rot):samples[name,'rotation'].append(rot.as_quat())
        add('Pelvis',pelvis_r)
        add('Spine',Rotation.from_euler('xyz',[.030,-.068*np.cos(pulse),-.011*np.cos(pulse)]))
        add('Head',Rotation.from_euler('xyz',[-.012,.030*np.cos(pulse),-.009*np.cos(pulse)]))
        floor=[]
        for side,sign,offset in [('R',-1,0),('L',1,.5)]:
            phase=(cycle+offset)%1
            thigh,shin,foot=[n+'.'+side for n in ('Thigh','Shin','Foot')]
            link1,link2=bind[shin],bind[foot]
            hip=pelvis+pelvis_r.apply(bind[thigh])
            rest_ankle=bind['Pelvis']+bind[thigh]+link1+link2
            tibia_y=-.882+(.003 if side=='L' else 0)
            contact=.61
            half=.307
            if phase<contact:
                fraction=phase/contact
                z=half*(1-2*fraction)
                touchdown=-.185*(1-ease(fraction/.23))
                push=.26*ease((fraction-.78)/.22)
                pitch=touchdown+push
                lift=0
            else:
                fraction=(phase-contact)/(1-contact)
                z=half*(2*(.5-.5*np.cos(np.pi*fraction))-1)
                lift=.079*np.sin(np.pi*fraction)**1.30
                pitch=.26*(1-ease(fraction/.59))-.185*ease((fraction-.64)/.36)
            foot_r=Rotation.from_euler('xyz',[pitch,sign*.025,0])
            shoe=(base_pos[:,0]*sign>0)&(base_pos[:,1]<-.901)
            sole=base_pos[shoe]-rest_ankle
            rest_floor=np.min(sole[:,1])
            ankle_height=-.992-np.min(foot_r.apply(sole)[:,1])
            target=np.array([sign*.135-.012,ankle_height+lift,z+.015])
            direction=normalize(target-hip)
            l1,l2=np.linalg.norm(link1),np.linalg.norm(link2)
            distance=np.clip(np.linalg.norm(target-hip),abs(l1-l2)+.0001,l1+l2-.0003)
            d=(distance**2+l1*l1-l2*l2)/(2*distance)
            height=np.sqrt(max(0,l1*l1-d*d))
            pole=normalize(np.array([sign*.035,0,1])-np.dot([sign*.035,0,1],direction)*direction)
            knee=hip+direction*d+pole*height
            ankle=hip+direction*distance
            thigh_world=rotation_between(link1,knee-hip)
            shin_world=rotation_between(link2,ankle-knee)
            add(thigh,pelvis_r.inv()*thigh_world)
            add(shin,thigh_world.inv()*shin_world)
            add(foot,shin_world.inv()*foot_r)
            arm_beat=np.cos(2*np.pi*phase-.26)
            add('UpperArm.'+side,Rotation.from_euler('xyz',[.21*arm_beat+sign*.008,sign*.023,sign*.019]))
            add('Forearm.'+side,Rotation.from_euler('xyz',[-.115-.067*max(0,-arm_beat),0,0]))
            floor.append([round(float(lift),4),round(float(ankle[1]+np.min(foot_r.apply(sole)[:,1])),4)])
        support.append(floor)
    time=add_array(times,'SCALAR',5126,True)
    for key,sample in channels.items():
        array=np.asarray(samples[key],dtype='<f4')
        sample['input']=time
        sample['output']=add_array(array,'VEC4' if key[1]=='rotation' else 'VEC3',5126)
    print('walk floor range while planted',[(round(min(floor[side][1] for floor in support if floor[side][0]==0),4),round(max(floor[side][1] for floor in support if floor[side][0]==0),4)) for side in (0,1)],flush=True)

if __name__=='__main__':
    walk_replacement()
    save('assets/character.glb')
