import argparse

import numpy as np

from mesh import Model, dense_normals, fair, norm, smoothstep, weld
from motion12 import rebuild_walk
from color_and_geometry import window
from front12 import sculpt_neck


def joint_chain(model, hair, side, direction):
    nodes=model.doc['nodes']
    indices={data['name']:i for i,data in enumerate(nodes)}
    parent={child:i for i,data in enumerate(nodes) for child in data.get('children',[])}
    def global_position(i):
        out=np.zeros(3)
        while True:
            out+=nodes[i].get('translation',[0,0,0])
            if i not in parent:return out
            i=parent[i]
    skin=model.doc['skins'][0]
    root_node=indices['Hair.'+side]
    root_joint=skin['joints'].index(root_node)
    root_pos=global_position(root_node)
    bind=model.read(skin['inverseBindMatrices'])
    keep=(hair['JOINTS_0']==root_joint).any(1)&(hair['POSITION'][:,0]*direction>.060)
    p=hair['POSITION'][keep]
    vertices=np.flatnonzero(keep)
    prior=np.sum(hair['WEIGHTS_0'][keep]*(hair['JOINTS_0'][keep]==root_joint),axis=1)
    pivots=[np.median(p[np.abs(p[:,1]-h)<.018],axis=0) for h in (.749,.626)]
    names=[]
    for b,location in zip(('HairMid','HairTip'),pivots):
        i=len(nodes)
        nodes[root_node].setdefault('children',[]).append(i)
        nodes.append({'name':b+'.'+side,'translation':(location-root_pos).tolist()})
        root_node=i
        root_pos=location
        names.append(len(skin['joints']))
        skin['joints'].append(i)
        matrix=np.eye(4,dtype='<f4')
        matrix[3,:3]=-location
        bind=np.vstack([bind,matrix.ravel()])
    skin['inverseBindMatrices']=model.append(bind,'MAT4',5126)
    midway=smoothstep((.804-p[:,1])/.155)
    tips=smoothstep((.692-p[:,1])/.135)
    root_part=prior*(1-midway)
    mid_part=prior*midway*(1-tips)
    tip_part=prior*midway*tips
    hair['JOINTS_0'][vertices]=[skin['joints'].index(indices['Head']),root_joint,*names]
    hair['WEIGHTS_0'][vertices]=np.column_stack([1-prior,root_part,mid_part,tip_part])
    print(side,'tail rig',len(vertices),'vertices')


def polish_chest(skin, patch, protected):
    # Fair only the clavicles, deltoids, and upper chest plane. Breast volume
    # and the armpit opening stay clear of the fairing mask.
    p=skin['POSITION']
    keep,lookup,_,edges,_=weld(p,skin['triangles'])
    src=p[keep].copy()
    x,y,z=src.T
    front=smoothstep((z+.032)/.105)
    upper=window(y,.431,.559,.051)*front
    shoulder=window(y,.357,.551,.075)*window(abs(x+.008),.117,.258,.055)
    from scipy.spatial import cKDTree
    patch_distance=cKDTree(patch['POSITION']).query(src)[0]
    old_seam=smoothstep(cKDTree(protected).query(src)[0]/.030)
    focus=np.maximum(upper*.85,shoulder*.72)*smoothstep(patch_distance/.031)*old_seam
    src[:,2]-=.0041*upper*smoothstep(patch_distance/.031)*old_seam*smoothstep((z-.069)/.070)*window(abs(x+.008),.045,.166,.067)
    p[:]=fair(src,edges,focus,18)[lookup]
    replacement=dense_normals(p,skin['triangles'])
    mix=focus[lookup]*.83
    skin['NORMAL']=norm(skin['NORMAL']*(1-mix[:,None])+replacement*mix[:,None])


def build(model):
    skin=model.primitive(model.primitives[0])
    hair=model.primitive(model.primitives[3])
    for side,direction in [('R',-1),('L',1)]:
        joint_chain(model,hair,side,direction)
    protected=model.primitive(model.primitives[4])['POSITION']
    patch=sculpt_neck(model,skin,protected)
    polish_chest(skin,patch,protected)
    # Preserve the tested seams when the remaining shoulder geometry is faired.
    if patch is not None:
        patch_index=len(model.primitives)
        model.primitives.append({'attributes':{},'material':1})
    rebuild_walk(model,skin['POSITION'])
    out=[(0,skin),(3,hair)]
    if patch is not None:out.append((patch_index,patch))
    return out


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('base');parser.add_argument('output')
    args=parser.parse_args()
    asset=Model(args.base)
    asset.save(args.output,build(asset))
