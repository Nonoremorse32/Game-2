"""Paint four expression frames in the existing Chloe UV coordinates."""
from pathlib import Path

import numpy as np
from PIL import Image

N = 512
py, px = np.mgrid[0:N,0:N]
X = px / (N*.96)*1.2-.60
Y = .85 - py / (N*.96)*1.30
A = abs(X)
valid = (px<N*.96)&(py<N*.96)
atlas=Image.new('RGB',(N*2,N*2))

def clamp(t):
    return np.clip(t,0,1)

def smooth(t):
    t=clamp(t)
    return t*t*(3-2*t)

def mask(d,w=.06):
    return 1-smooth((d-1+w)/(2*w))

def cloud(x,y,rx,ry):
    return np.exp(-((x/rx)**2+(y/ry)**2))

for frame in range(4):
    pixels=np.full((N,N,3),255.,dtype=np.float32)
    def paint(opacity,color):
        a=(clamp(opacity)*valid)[...,None]
        pixels[:]+= (np.asarray(color,dtype=np.float32)-pixels)*a
    paint(.41*cloud(A-.257,Y-.106,.103,.065)+.16*cloud(X,Y-.027,.055,.042),(249,173,181))
    paint(.12*cloud(A-.213,Y-.365,.128,.068),(191,153,177))
    paint(.13*cloud(X,Y+.137,.102,.036),(241,170,181))
    rng=np.random.default_rng(142)
    for side in (-1,1):
        for _ in range(14):
            x=side*rng.uniform(.124,.300);y=rng.uniform(.079,.138)
            paint(rng.uniform(.11,.27)*cloud(X-x,Y-y,.004,.004),(129,92,111))
    ex=A-.226
    ey=Y-.262-.072*ex
    edge=np.hypot(ex/.131,ey/.091)
    if frame==1:
        closure=.002+.028*(1-(ex/.132)**2)
        paint(.13*cloud(ex,ey-.014,.125,.047),(183,136,162))
        paint(.70*cloud(ey-closure,0,.0075,1)*mask(abs(ex)/.134),(79,55,75))
    else:
        sclera=mask(edge,.025)
        paint(sclera,(251,245,246))
        paint(.19*sclera*smooth((ey+.02)/.105),(175,140,175))
        look={0:-.006,2:-.025,3:.020}[frame]
        ix=ex+look*np.where(X>=0,1,-1)
        iy=ey-.004
        dist=np.hypot(ix/.074,iy/.078)
        ring=mask(dist,.042)*sclera
        ray=np.sin(np.arctan2(iy,ix)*26+dist*14)
        depth=smooth((dist-.76)/.24)
        warm=smooth((iy+.059)/.112)
        paint(ring,np.stack((109-39*depth-20*warm+8*ray,157-56*depth-33*warm+10*ray,172-44*depth-16*warm+6*ray),axis=-1))
        paint(mask(dist/.48,.080)*sclera,(31,25,49))
        paint(.94*cloud(ix+.022,iy-.024,.012,.013)*sclera,(255,252,255))
        paint(.68*cloud(ix-.023,iy+.028,.006,.006)*sclera,(239,221,246))
        paint(.73*cloud(edge-1,0,.025,1)*smooth((ey+.007)/.048),(69,45,69))
        paint(.17*cloud(edge-1,0,.043,1)*smooth((-ey+.002)/.059),(159,98,127))
    bx=(A-.220)/.128
    brow=.415+.035*(1-bx*bx)+.010*bx
    brow_width=.012*np.maximum(0,1-bx*bx)**.56
    paint(.82*mask(abs(Y-brow)/np.maximum(brow_width,.0001),.22)*mask(abs(bx)),(77,51,65))
    mx=A/.168
    bow=-.076+.051*mx*mx+.003*np.exp(-(X/.027)**2)
    width=.016*np.maximum(0,1-mx*mx)**.61
    lip=mask(abs(Y-bow)/np.maximum(width,.0001),.26)*mask(mx)
    paint(.84*lip,(190,87,119))
    paint(.44*lip*cloud(X,Y-bow+.006,.092,.009),(242,163,179))
    paint(.42*cloud(Y-bow,0,.0029,1)*np.maximum(0,1-mx*mx)**.53,(114,49,77))
    paint(.16*cloud(A-.170,Y+.028,.021,.017),(174,86,123))
    image=Image.fromarray(np.round(pixels).astype('uint8'),'RGB')
    atlas.paste(image,((frame%2)*N,(frame//2)*N))

atlas.save(Path(__file__).resolve().parents[1]/'assets/chloe-expression-atlas.png',optimize=True)
