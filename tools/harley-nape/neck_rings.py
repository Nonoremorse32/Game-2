import numpy as np


def periodic(angles, values, at):
    order=np.argsort(angles)
    flat=values.reshape((len(angles),-1))
    sampled=np.column_stack([np.interp(at,angles[order],column[order],period=2*np.pi) for column in flat.T])
    return sampled.reshape((len(at),*values.shape[1:]))


def ring_parameter(pos):
    center=np.median(pos[:,[0,2]],axis=0)
    x,z=(pos[:,[0,2]]-center).T
    raw=np.mod(np.arctan2(x,z),2*np.pi)
    first=np.argmin(raw)
    order=np.roll(np.arange(len(raw)),-first)
    turns=np.angle(np.exp(1j*(raw[order]-raw[first])))
    angles=np.unwrap(turns)
    if angles[-1]<0:
        order=np.r_[order[0],order[:0:-1]]
        angles=np.unwrap(np.angle(np.exp(1j*(raw[order]-raw[first]))))
    angles=np.maximum.accumulate(angles)+np.arange(len(raw))*1e-6
    angles*=min(1,(2*np.pi-.0001-raw[first])/max(angles[-1],.01))
    return order,angles+raw[first]


def zipper(a,b,pa,pb):
    faces=[]
    i=j=-1
    for _,layer in sorted([*( (t,0) for t in pa),*( (t,1) for t in pb)]):
        if layer==0:
            faces.append((a[i],b[j],a[(i+1)%len(a)]))
            i+=1
        else:
            faces.append((a[i],b[j],b[(j+1)%len(b)]))
            j+=1
    return np.array(faces)
