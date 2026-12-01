import sys, struct, json, io
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix, diags
from numba import njit
import vtk
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy

@njit
def atlas(p,f,uv,h,w):
    xyz=np.zeros((h,w,3),np.float32); used=np.zeros((h,w),np.uint8)
    for a,b,c in f:
        x0,y0=uv[a]*w-.5;x1,y1=uv[b]*w-.5;x2,y2=uv[c]*w-.5;det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(det)<1e-8:continue
        for y in range(max(0,int(np.floor(min(y0,y1,y2)))),min(h,int(np.ceil(max(y0,y1,y2)))+1)):
            for x in range(max(0,int(np.floor(min(x0,x1,x2)))),min(w,int(np.ceil(max(x0,x1,x2)))+1)):
                A=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/det;B=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/det;C=1-A-B
                if min(A,B,C)<-1e-5:continue
                xyz[y,x]=A*p[a]+B*p[b]+C*p[c];used[y,x]=1
    return xyz,used.astype(np.bool_)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def run(src,dest):
    raw=open(src,'rb').read(); jl=struct.unpack_from('<I',raw,12)[0]; g=json.loads(raw[20:20+jl]); buf=bytearray(raw[28+jl:]); prim=g['meshes'][0]['primitives'][0]
    def get(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];n={'VEC3':3,'VEC4':4,'VEC2':2,'SCALAR':1}[a['type']];return np.frombuffer(buf,dtype={5126:'<f4',5123:'<u2',5121:'u1'}[a['componentType']],count=a['count']*n,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    p,n,uv,j,w=[get(prim['attributes'][k]) for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')];f=get(prim['indices']).reshape(-1,3); rest=p.copy(); orig_n=n.copy()
    q,inv,cnt=np.unique(np.round(rest/1e-5).astype(np.int64),axis=0,return_inverse=True,return_counts=True); points=np.zeros((len(q),3));np.add.at(points,inv,rest);points/=cnt[:,None]
    faces=inv[f]; poly=vtk.vtkPolyData(); vp=vtk.vtkPoints();vp.SetData(numpy_to_vtk(points,deep=True));poly.SetPoints(vp); cells=vtk.vtkCellArray();cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0,3*len(faces)+1,3,dtype=np.int64),deep=True),numpy_to_vtkIdTypeArray(faces.astype(np.int64).ravel(),deep=True));poly.SetPolys(cells)
    filt=vtk.vtkWindowedSincPolyDataFilter();filt.SetInputData(poly);filt.SetNumberOfIterations(30);filt.SetPassBand(.09);filt.NormalizeCoordinatesOn();filt.BoundarySmoothingOff();filt.FeatureEdgeSmoothingOff();filt.NonManifoldSmoothingOff();filt.Update(); proposed=vtk_to_numpy(filt.GetOutput().GetPoints().GetData()).copy()
    factor=1-.80*smooth(.46,.65,points[:,1]); delta=(proposed-points)*factor[:,None];lim=np.where(points[:,1]>.60,.002,.006);delta*=np.minimum(1,lim/np.maximum(1e-10,np.linalg.norm(delta,axis=1)))[:,None]; p[:]=(points+delta)[inv]
    tri=p[f];cross=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);N=np.zeros_like(points)
    for k in range(3):np.add.at(N,faces[:,k],cross)
    N/=np.maximum(1e-12,np.linalg.norm(N,axis=1))[:,None];N=N[inv];sign=np.where(np.einsum('ij,ij->i',N,orig_n)<0,-1,1);N*=sign[:,None];strength=.8*(1-.70*smooth(.49,.65,p[:,1]));n[:]=orig_n*(1-strength[:,None])+N*strength[:,None];n[:]/=np.maximum(1e-8,np.linalg.norm(n,axis=1))[:,None]
    weights=np.zeros((len(p),len(g['skins'][0]['joints'])));np.add.at(weights,(np.arange(len(p))[:,None],j),w); W=np.zeros((len(q),weights.shape[1]));np.add.at(W,inv,weights);W/=cnt[:,None]
    ed=np.vstack([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]);ed=np.unique(np.sort(ed,axis=1),axis=0);ed=ed[ed[:,0]!=ed[:,1]];a,b=ed.T;M=coo_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(len(q),len(q))).tocsr();M=diags(1/np.maximum(1,np.asarray(M.sum(1)).ravel()))@M
    zone=smooth(.10,.15,abs(points[:,0]))*smooth(.25,.33,points[:,1])*(1-smooth(.45,.52,points[:,1]));blend=zone[:,None]*.6
    for _ in range(8):W=W*(1-blend)+(M@W)*blend
    sel=np.argsort(-W,axis=1)[:,:4]; ww=np.take_along_axis(W,sel,axis=1);ww/=np.maximum(1e-10,ww.sum(1,keepdims=True));j[:]=sel[inv];w[:]=ww[inv]
    im=g['images'][0]; bv=g['bufferViews'][im['bufferView']];tex=np.asarray(Image.open(io.BytesIO(buf[bv['byteOffset']:bv['byteOffset']+bv['byteLength']])).convert('RGB'));h,wi=tex.shape[:2];xyz,used=atlas(rest,f,uv,h,wi);X,Y,Z=xyz.transpose(2,0,1);R,G,B=tex.astype(float).transpose(2,0,1)
    body=np.maximum(1-smooth(.43,.53,Y),(1-smooth(.55,.65,Y))*smooth(-.045,.045,Z)*(1-smooth(.21,.29,abs(X))))*used
    bad=np.maximum.reduce([smooth(-12,9,G-R),smooth(-22,-2,B-G),smooth(46,75,R-G)*smooth(35,65,R-B),smooth(27,50,G-B)*(1-smooth(10,35,R-G))]);lum=np.clip((.299*R+.587*G+.114*B-160)*.09,-7,7);target=np.stack([211+lum,164+lum,144+lum],axis=-1)
    strength=body*(.36+.64*bad);fixed=np.round(tex*(1-strength[...,None])+target*strength[...,None]).astype(np.uint8)
    dist,near=distance_transform_edt(~used,return_indices=True);pad=(~used)&(dist<=5);fixed[pad]=fixed[near[0][pad],near[1][pad]]
    g['accessors'][prim['attributes']['POSITION']]['min']=p.min(0).tolist();g['accessors'][prim['attributes']['POSITION']]['max']=p.max(0).tolist()
    print('max displacement',float(np.linalg.norm(p-rest,axis=1).max()),'painted texels',int((strength>.7).sum()),'mesh',p.shape,f.shape,flush=True)
    out=io.BytesIO();Image.fromarray(fixed).save(out,format='PNG');encoded=out.getvalue(); bb=bytes(buf);offset=(len(bb)+3)&~3;bb=bb.ljust(offset,b'\0')+encoded;bb=bb.ljust((len(bb)+3)&~3,b'\0');im['bufferView']=len(g['bufferViews']);im['mimeType']='image/png';g['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(encoded)});g['buffers'][0]['byteLength']=len(bb);js=json.dumps(g,separators=(',',':')).encode();js=js.ljust((len(js)+3)&~3,b' ');res=struct.pack('<4sII',b'glTF',2,28+len(js)+len(bb))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bb),0x004e4942)+bb;open(dest,'wb').write(res)
    return p.copy(),f.copy(),uv.copy(),fixed,n.copy()
if __name__=='__main__':run(sys.argv[1],sys.argv[2])
