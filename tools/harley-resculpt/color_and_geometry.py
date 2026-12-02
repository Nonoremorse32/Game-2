from io import BytesIO

import numpy as np
from PIL import Image, ImageFilter
from scipy.spatial.transform import Rotation

from mesh import norm, smoothstep

def window(y, bottom, top, feather):
    return smoothstep((y-bottom)/feather)*smoothstep((top-y)/feather)


def foot_direction(pos, sign):
    foot=pos[(pos[:,0]*sign>.042)&(pos[:,1]<-.893)]
    heel=foot[foot[:,2]<np.quantile(foot[:,2],.14),:][:,[0,2]].mean(0)
    toe=foot[foot[:,2]>np.quantile(foot[:,2],.86),:][:,[0,2]].mean(0)
    return np.arctan2(*(toe-heel))


def rotation_between(a,b):
    a,b=norm(np.asarray(a)),norm(np.asarray(b))
    return Rotation.from_quat(np.r_[np.cross(a,b),1+np.dot(a,b)])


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
    for ids in tri[np.any((yy[tri]>.318)&(zz[tri]<.086),axis=1)]:
        co=p[ids]
        center=co.mean(0)
        if center[1]<.312 or center[2]>.112:continue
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
        side_clavicle=window(y,.488,.662,.050)*window(abs(x+.01),.056,.176,.053)*smoothstep((.104-z)/.068)
        side_clavicle*=np.where(x<-.014,.83,.44)
        amount=np.maximum(feather*region,side_clavicle)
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
