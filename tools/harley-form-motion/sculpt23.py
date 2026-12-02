import argparse

import numpy as np
from scipy.spatial import cKDTree

from mesh import Model, dense_normals, fair, norm, smoothstep, weld


def band(value, low, high, fade):
    return smoothstep((value-low)/fade)*smoothstep((high-value)/fade)


def sculpt(model):
    parts=[(i,model.primitive(model.primitives[i])) for i in (0,4,5,6,7)]
    lengths=[len(p['POSITION']) for _,p in parts]
    offsets=np.r_[0,np.cumsum(lengths)]
    positions=np.concatenate([p['POSITION'] for _,p in parts])
    faces=np.vstack([p['triangles']+offset for (_,p),offset in zip(parts,offsets)])
    unique,groups,_,edges,counts=weld(positions,faces)
    vertices=positions[unique].copy()
    x,y,z=vertices.T.copy()

    # A small rounded chin and a clearer turn from the mandible into the neck.
    chin=np.exp(-((x+.027)/.031)**2-((y-.678)/.024)**2)
    chin*=smoothstep((z-.024)/.054)*band(y,.644,.717,.023)
    vertices[:,2]+=.020*chin
    vertices[:,1]-=.008*chin
    shadow=band(y,.624,.678,.026)*smoothstep((z-.014)/.044)*np.exp(-((x+.019)/.056)**2)
    vertices[:,2]-=.0055*shadow
    # Recess the oversized panel below the temples. Keep the cheeks, actual
    # hair tie positions and blonde silhouette outside this envelope.
    side=band(y,.662,.786,.039)*band(z,-.101,.034,.042)
    seam_ids=np.unique(edges[counts==1])
    head_edges=vertices[seam_ids[vertices[seam_ids,1]>.618]]
    protect=smoothstep(cKDTree(head_edges).query(vertices)[0]/.019) if len(head_edges) else 1
    side*=smoothstep((abs(x+.013)-.045)/.045)*protect
    vertices[:,0]-=.13*(x+.013)*side
    nape=band(y,.636,.753,.043)*(1-smoothstep((z+.072)/.046))*protect
    vertices[:,2]+=.010*nape

    across=abs(x+.012)
    chest=np.exp(-((across-.095)/.065)**2-((y-.385)/.068)**2)
    chest*=band(y,.250,.506,.049)*smoothstep((z-.048)/.090)
    vertices[:,2]+=.013*chest
    vertices[:,0]+=.004*np.sign(x+.012)*chest
    posterior=1-smoothstep((z+.081)/.060)
    lobe=np.exp(-((across-.101)/.077)**2-((y+.035)/.085)**2)*posterior
    lobe*=band(y,-.195,.116,.052)
    vertices[:,2]-=.016*lobe
    center=-.019+.055*y
    fold=np.exp(-((x-center)/.017)**2)*band(y,-.129,.075,.048)*posterior
    vertices[:,2]+=.0094*fold

    prominence=np.maximum.reduce([chin,shadow,side,nape,chest,lobe])
    vertices=fair(vertices,edges,prominence*.51,16)
    positions=vertices[groups]
    normals=dense_normals(positions,faces)
    strength=np.clip(np.maximum(prominence,fold)*1.18,0,1)[groups,None]
    for i,(_,part) in enumerate(parts):
        chunk=slice(offsets[i],offsets[i+1])
        part['POSITION']=positions[chunk]
        part['NORMAL']=norm(part['NORMAL']*(1-strength[chunk])+normals[chunk]*strength[chunk])
    return parts


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args=parser.parse_args()
    model=Model(args.source)
    model.save(args.output,sculpt(model))
