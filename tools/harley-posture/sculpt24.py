import argparse

import numpy as np

from mesh import Model, dense_normals, fair, norm, smoothstep, weld


def band(v, a, b, fade):
    return smoothstep((v-a)/fade)*smoothstep((b-v)/fade)


def repair_weights(parts, unique, groups, offsets, p):
    x,y,z=p.T
    across=np.abs(x+.012)
    # Recover attachment to the torso along the outer chest. Taper the
    # correction across the front axillary fold to keep the deltoid mobile.
    mask=band(y,.256,.527,.036)*smoothstep((z-.020)/.047)
    mask*=1-smoothstep((across-(.145+.060*smoothstep((z-.045)/.062)))/.039)
    core=(y>.285)&(y<.482)&(z>.065)&(across<.158)
    mask=np.maximum(mask,core)
    ids=np.concatenate([p['JOINTS_0'] for _,p in parts])[unique]
    old=np.concatenate([p['WEIGHTS_0'] for _,p in parts])[unique]
    dense=np.zeros((len(p),int(ids.max())+1))
    for i in range(4):
        np.add.at(dense,(np.arange(len(p)),ids[:,i]),old[:,i])
    arms=[7,8,9,13,14,15]
    leaked=dense[:,arms].sum(1)*mask
    dense[:,arms]*=1-mask[:,None]
    chest=18+(x>-.012).astype(int)
    soft_share=.56*smoothstep((z-.058)/.062)*band(y,.265,.490,.080)
    dense[np.arange(len(p)),chest]+=leaked*soft_share
    dense[:,1]+=leaked*(1-soft_share)
    ids=np.argsort(-dense,axis=1,kind='stable')[:,:4]
    new=np.take_along_axis(dense,ids,axis=1)
    new/=new.sum(1,keepdims=True)
    for i,(_,part) in enumerate(parts):
        lookup=groups[offsets[i]:offsets[i+1]]
        edit=leaked[lookup]>.00001
        part['JOINTS_0'][edit]=ids[lookup[edit]]
        part['WEIGHTS_0'][edit]=new[lookup[edit]]
    assert np.max(new[core]*np.isin(ids[core],arms))<.00001
    print(f'Reweighted {np.count_nonzero(leaked>.00001)} welded chest and underarm vertices')


def sculpt(model):
    parts=[(i,model.primitive(model.primitives[i])) for i in (0,4,5,6,7)]
    offsets=np.r_[0,np.cumsum([len(q['POSITION']) for _,q in parts])]
    positions=np.concatenate([q['POSITION'] for _,q in parts])
    faces=np.vstack([q['triangles']+a for (_,q),a in zip(parts,offsets)])
    unique,groups,_,edges,_=weld(positions,faces)
    points=positions[unique].copy()
    repair_weights(parts,unique,groups,offsets,points)
    x,y,z=points.T.copy()
    a=np.abs(x+.012)
    cheek_x=np.abs(x+.025)
    front=smoothstep((z-.032)/.055)
    # Keep cheekbone fullness high and soften the lower cheek so the jaw can read.
    cheekbone=np.exp(-((cheek_x-.055)/.025)**2-((y-.758)/.024)**2)*front
    lower_cheek=np.exp(-((cheek_x-.061)/.023)**2-((y-.714)/.024)**2)*front
    points[:,2]+=.0095*cheekbone-.0058*lower_cheek
    points[:,0]-=.105*(x+.025)*lower_cheek
    chin=np.exp(-((x+.024)/.027)**2-((y-.679)/.019)**2)*front
    jaw=band(y,.639,.702,.029)*front*np.exp(-((cheek_x-.037)/.027)**2)
    points[:,2]+=.010*chin-.0035*jaw
    points[:,1]-=.0053*chin
    points[:,0]-=.056*(x+.024)*jaw

    # Soften the lumbar hollow through the center, then fade toward the flanks
    # and pelvis to keep the back's natural curve without the exaggerated arch.
    lumbar=band(y,.091,.443,.099)*np.exp(-((y-.242)/.115)**2)
    lumbar*= (1-smoothstep((z+.020)/.066))*(1-smoothstep((a-.057)/.108))
    points[:,2]-=.037*lumbar
    lower_rib=band(y,.266,.423,.068)*smoothstep((z-.004)/.065)
    lower_rib*=1-smoothstep((a-.079)/.072)
    points[:,2]-=.006*lower_rib

    posterior=1-smoothstep((z+.068)/.058)
    glute=np.exp(-((a-.103)/.076)**2-((y+.013)/.081)**2)*posterior*band(y,-.169,.132,.057)
    points[:,2]-=.0108*glute
    # Maintain a softly flowing outer curve instead of increasing overall hip width.
    lower_glute=np.exp(-((a-.108)/.071)**2-((y+.072)/.062)**2)*posterior
    points[:,2]-=.0048*lower_glute

    j=np.concatenate([q['JOINTS_0'] for _,q in parts])[unique]
    w=np.concatenate([q['WEIGHTS_0'] for _,q in parts])[unique]
    arm=np.sum(w*np.isin(j,[7,8,13,14]),axis=1)
    pit=band(y,.278,.505,.070)*band(a,.128,.243,.042)*band(z,-.125,.078,.053)
    # Taper the inner arm away from the torso, define the shallow cavity, and
    # keep the seam flexible across the chest and upper arm.
    inner=1-smoothstep((a-.174)/.042)
    points[:,0]+=np.sign(x+.012)*pit*(.016*arm*inner-.012*(1-arm))
    hollow=np.exp(-((a-.157)/.044)**2-((y-.389)/.063)**2)*band(z,-.127,.082,.054)
    points[:,1]+=.010*pit*inner+.041*hollow
    points[:,2]-=.010*pit*smoothstep((z+.065)/.095)

    # Three light polish details: brow ridge, kneecap transition, Achilles line.
    brow=np.exp(-((cheek_x-.044)/.032)**2-((y-.810)/.011)**2)*front
    points[:,2]+=.0040*brow
    kneecap=band(y,-.489,-.286,.074)*smoothstep((z-.008)/.071)
    points[:,2]+=.0035*kneecap
    achilles=band(y,-.946,-.745,.066)*(1-smoothstep((z+.014)/.076))
    points[:,2]+=.0034*achilles
    area=np.maximum.reduce([cheekbone*.8,lower_cheek,chin,jaw*.75,lumbar,glute,lower_glute,
                            pit,hollow,lower_rib*.6,brow*.7,kneecap*.64,achilles*.56])
    points=fair(points,edges,area*.69,18)
    positions=points[groups]
    n=dense_normals(positions,faces)
    mix=np.clip(area[groups,None]*1.12,0,1)
    for i,(_,part) in enumerate(parts):
        s=slice(offsets[i],offsets[i+1])
        part['POSITION']=positions[s]
        part['NORMAL']=norm(part['NORMAL']*(1-mix[s])+n[s]*mix[s])
    return parts


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args=parser.parse_args()
    model=Model(args.source)
    model.save(args.output,sculpt(model))
