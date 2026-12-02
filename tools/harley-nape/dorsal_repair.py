from collections import defaultdict

import numpy as np
from scipy.interpolate import PchipInterpolator

from mesh import dense_normals, fair, norm, smoothstep, weld


def field(p):
    x,y,z=p.T
    width=np.interp(y,[.390,.424,.452,.515,.557,.586,.620,.657,.690,.711],[.096,.156,.174,.168,.133,.103,.082,.084,.105,.092])
    width*=1+.20*np.exp(-((y-.655)/.082)**2)
    depth=np.interp(y,[.390,.470,.520,.570,.607,.645,.684,.711],[-.075,-.058,-.041,-.038,-.031,-.044,-.066,-.095])
    return np.maximum.reduce([abs(x+.010)-width,.425-y,y-.710,z-depth])



def clip(region):
    p=region['POSITION']
    signs=field(p)
    cut={}
    extra=defaultdict(list)
    surface=[]
    def intersection(a,b):
        key=tuple(sorted((int(a),int(b))))
        if key in cut:return cut[key]
        frac=signs[a]/(signs[a]-signs[b])
        index=len(p)+len(cut)
        cut[key]=index
        for name,values in region.items():
            if name in ('triangles','JOINTS_0','WEIGHTS_0'):continue
            extra[name].append(values[a]*(1-frac)+values[b]*frac)
        distribution=defaultdict(float)
        for k,portion in [(a,1-frac),(b,frac)]:
            for joint,weight in zip(region['JOINTS_0'][k],region['WEIGHTS_0'][k]):
                distribution[joint]+=weight*portion
        top=sorted(distribution.items(),key=lambda a:-a[1])[:4]
        top += [(0,0)]*(4-len(top))
        weight=sum(value for _,value in top)
        extra['JOINTS_0'].append([j for j,_ in top])
        extra['WEIGHTS_0'].append([a/weight for _,a in top])
        return index
    for face in region['triangles']:
        keep=signs[face]>=0
        if keep.all():
            surface.append(face)
            continue
        if not keep.any():continue
        polygon=[]
        for a,b in zip(face,np.roll(face,-1)):
            if signs[a]>=0:polygon.append(a)
            if (signs[a]>=0)!=(signs[b]>=0):polygon.append(intersection(a,b))
        surface.extend([polygon[0],polygon[k],polygon[k+1]] for k in range(1,len(polygon)-1))
    for name,values in extra.items():
        region[name]=np.vstack([region[name],np.array(values,dtype=region[name].dtype)])
    region['triangles']=np.array(surface)
    return len(p),len(cut)


def rings(region, limit):
    pos=region['POSITION']
    keep,idx,_,edges,counts=weld(pos,region['triangles'])
    selected=edges[(counts==1)&(np.min(keep[edges],axis=1)>=limit)]
    links=defaultdict(set)
    for a,b in selected:
        if a!=b:
            links[a].add(b);links[b].add(a)
    left={tuple(sorted((a,b))) for a,nexts in links.items() for b in nexts}
    groups=[]
    while left:
        a,b=left.pop()
        walk=[a,b]
        while walk[-1]!=walk[0]:
            options=[n for n in links[b] if tuple(sorted((b,n))) in left]
            if not options:break
            c=options[0]
            left.remove(tuple(sorted((b,c))))
            walk.append(c)
            b=c
        groups.append((walk[0]==walk[-1],keep[walk[:-1] if walk[0]==walk[-1] else walk]))
    return sorted(groups,key=lambda g:-len(g[1]))


