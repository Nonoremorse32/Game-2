"""Sculpt and skin the tailored wardrobe against the exact Chloe fitting model."""
import base64
import gzip
import json
import math
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[sys.argv.index('--') + 1])
TAU = math.tau
N = 56
raw = SOURCE.read_bytes()
header = struct.unpack_from('<I', raw, 12)[0]
rig = json.loads(raw[20:20 + header])
data = memoryview(raw)[28 + header:]
skin = rig['skins'][0]
joints = [rig['nodes'][i]['name'] for i in skin['joints']]
body = rig['meshes'][0]['primitives'][0]

def accessor(index):
    a = rig['accessors'][index]
    view = rig['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    code = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}[a['componentType']]
    start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    return list(struct.iter_unpack('<' + code*n, data[start:start + struct.calcsize(code)*n*a['count']]))

P = [Vector(p) for p in accessor(body['attributes']['POSITION'])]
J = accessor(body['attributes']['JOINTS_0'])
W = accessor(body['attributes']['WEIGHTS_0'])
I = [i[0] for i in accessor(body['indices'])]
top_parts = ('Pelvis','Spine','Hip','Thigh','Spine','Chest','Neck')
sides = ('L','R')
def dominant(i):
    return joints[J[i][max(range(4), key=lambda j: W[i][j])]]
labels = [dominant(i) for i in range(len(P))]

def surface(predicate):
    faces = [I[i:i+3] for i in range(0,len(I),3)
             if all(predicate(labels[j]) for j in I[i:i+3])]
    return BVHTree.FromPolygons(P,faces,all_triangles=True)

torso_skin = surface(lambda name: name.startswith(top_parts))
trees = {}
def nearby(kind):
    if kind not in trees:
        def include(name):
            if kind == 'torso':
                return name.startswith(top_parts)
            if kind in ('L','R'):
                return name.endswith('.'+kind) and name.startswith(('Hip','Thigh','Shin','Foot'))
            if kind.startswith('sleeve'):
                return name.endswith('.'+kind[-1]) and name.startswith(('UpperArm','Forearm','Hand'))
            return True
        matching = [i for i,name in enumerate(labels) if include(name)]
        index = KDTree(len(matching))
        for i in matching:
            index.insert(P[i],i)
        index.balance()
        trees[kind] = index
    return trees[kind]

def bone(name):
    return joints.index(name)

def weights(p,kind):
    if kind in ('skirt','dress') and p[1]<=-.045:
        influence=max(0,min(1,(-p[1]-.045)/.23))
        if kind=='skirt':
            influence=1
        fade=max(0,min(1,(.08-p[1])/.45))*.32
        side='Thigh.L' if p[0]>0 else 'Thigh.R'
        shaped={bone('Pelvis'):1-fade,bone(side):fade}
        fitted=weights(p,'torso')
        result={joint:fitted.get(joint,0)*(1-influence)+shaped.get(joint,0)*influence for joint in fitted.keys() | shaped.keys()}
        ranked=sorted(result.items(),key=lambda pair:-pair[1])[:4]
        total=sum(v for _,v in ranked)
        return {k:v/total for k,v in ranked}
    if kind=='dress':
        kind='torso'
    if kind.startswith('trouser'):
        blend=max(0,min(1,(.020-p[1])/.20))
        if abs(p[0]+.007)<.026 and p[1]>-.118:
            blend=0
        fit=weights(p,'torso')
        leg=weights(p,kind[-1])
        mixed={i:fit.get(i,0)*(1-blend)+leg.get(i,0)*blend for i in fit.keys()|leg.keys()}
        selected=sorted(mixed.items(),key=lambda pair:-pair[1])[:4]
        total=sum(w for _,w in selected)
        return {i:w/total for i,w in selected}
    if kind.startswith('boot'):
        side=kind[-1]
        blend=max(0,min(1,(p[1]+.800)/.185))
        return {bone('Foot.'+side):1-blend,bone('Shin.'+side):blend}
    result = {}
    for _,i,d in nearby(kind).find_n(Vector(p),4):
        f = 1/(.00015+d*d)
        for joint,w in zip(J[i],W[i]):
            result[joint] = result.get(joint,0) + w*f
    if kind.startswith('sleeve') and p[1]>.41:
        blend=min(.65,(p[1]-.41)*5.5)
        total=sum(result.values())
        result={i:w*(1-blend) for i,w in result.items()}
        for i,w in weights(p,'torso').items():
            result[i]=result.get(i,0)+w*total*blend
    selected = sorted(result.items(),key=lambda pair:-pair[1])[:4]
    total = sum(w for _,w in selected)
    return {i:w/total for i,w in selected}

def material(name,hexcode):
    mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    def lin(n):
        c=int(hexcode[n:n+2],16)/255
        return ((c+.055)/1.055)**2.4 if c>.04045 else c/12.92
    mat.diffuse_color=(*[lin(i) for i in (0,2,4)],1)
    return mat

def world(p):
    return (p[0],-p[2],p[1])

def mesh(name,points,faces,mat,kind,layer='outer',panel=None):
    model=bpy.data.meshes.new(name)
    model.from_pydata([world(p) for p in points],[],faces)
    model.update()
    obj=bpy.data.objects.new(name,model)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if panel:
        obj.data.materials.append(panel)
    for face in model.polygons:
        face.use_smooth=True
        if panel and sum(points[i][0] for i in face.vertices)/len(face.vertices)<0:
            face.material_index=1
    obj['fit']=kind
    obj['layer']=layer
    return obj

def grid(name,rows,mat,kind='torso',layer='outer',closed=True,panel=None):
    n=len(rows[0])
    faces=[]
    for j in range(len(rows)-1):
        for i in range(n if closed else n-1):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    return mesh(name,[p for row in rows for p in row],faces,mat,kind,layer,panel)

def pipe(name,points,r,mat,kind='torso',layer='outer',closed=False):
    rows=[]
    for i,p in enumerate(points):
        point=Vector(p)
        prev=points[(i-1)%len(points)] if closed or i else p
        nxt=points[(i+1)%len(points)] if closed or i+1<len(points) else p
        axis=(Vector(nxt)-Vector(prev)).normalized()
        side=axis.cross(Vector((0,0,1)))
        if side.length<.1:
            side=axis.cross(Vector((1,0,0)))
        side.normalize()
        normal=axis.cross(side).normalized()
        rows.append([point+r*(side*math.cos(TAU*k/6)+normal*math.sin(TAU*k/6)) for k in range(6)])
    if closed:
        rows.append(rows[0])
    return grid(name,rows,mat,kind,layer)

def body_point(theta,y,ease):
    axis=Vector((math.sin(theta),0,math.cos(theta)))
    center=Vector((-.007,y,-.029))
    hit=torso_skin.ray_cast(center+axis*.43,-axis,.44)[0]
    if hit is None:
        hit=center+axis*.10
    return hit+axis*ease

def body_ring(y,ease):
    return [body_point(TAU*i/N,y,ease) for i in range(N)]

def torso(name,levels,ease,mat,panel=None):
    return grid(name,[body_ring(y,ease) for y in levels],mat,panel=panel)

def trim_ring(name,y,ease,mat,r=.004):
    pipe(name,body_ring(y,ease),r,mat,closed=True)

def surface_panel(name,coords,ease,mat,layer='outer'):
    points=[body_point(a,y,ease) for a,y in coords]
    return grid(name,[points[:len(points)//2],points[len(points)//2:]],mat,layer=layer,closed=False)

def projected_strap(start,end,shoulder_x):
    def on_side(x,y,sign):
        hit=torso_skin.ray_cast(Vector((x,y,.44*sign)),Vector((0,0,-sign)),.81)[0]
        return hit+Vector((0,0,.013*sign)) if hit else Vector((x,y,-.030+.12*sign))
    top_y=.533
    f=on_side(shoulder_x,top_y,1)
    r=on_side(shoulder_x,top_y,-1)
    front=[on_side(start.x+(shoulder_x-start.x)*t,start.y+(top_y-start.y)*t,1) for t in [i/10 for i in range(1,11)]]
    bridge=[]
    for i in range(1,10):
        t=i/10
        z=f.z+(r.z-f.z)*t
        hit=torso_skin.ray_cast(Vector((shoulder_x,.77,z)),Vector((0,-1,0)),.30)[0]
        bridge.append(Vector((shoulder_x,max(top_y,hit.y+.012 if hit else top_y),z)))
    back=[on_side(shoulder_x+(end.x-shoulder_x)*t,top_y+(end.y-top_y)*t,-1) for t in [i/10 for i in range(10)]]
    return [start,*front,*bridge,*back,end]

def shoulder_gusset(side,mat):
    sign=1 if side=='L' else -1
    used={}
    points=[]
    faces=[]
    normals=accessor(body['attributes']['NORMAL'])
    for i in range(0,len(I),3):
        tri=I[i:i+3]
        x,y,z=sum((P[a] for a in tri),Vector())/3
        if not (.097<sign*x<.227 and .396<y<.535):
            continue
        if any(labels[a].startswith(('Head','Hair')) for a in tri):
            continue
        face=[]
        for a in tri:
            if a not in used:
                used[a]=len(points)
                points.append(P[a]+Vector(normals[a]).normalized()*.021)
            face.append(used[a])
        faces.append(face)
    mesh('Inset shoulder gusset '+side,points,faces,mat,'skin')

def sleeves(cut,mat,rib,panel=None):
    for side in sides:
        sign=1 if side=='L' else -1
        shift=0
        profile=[
            (.527,.107,-.059,.054,.071),(.505,.132,-.050,.072,.076),
            (.477,.153,-.050,.078,.108),(.442,.182,-.048,.071,.115),
            (.363,.195,-.073,.056,.083),(.263,.212,-.096,.048,.058),
            (.183,.229,-.087,.048,.054),(.110,.245,-.075,.042,.044),(.064,.264,-.070,.037,.037),
        ] if side=='L' else [
            (.527,.101,-.047,.053,.069),(.505,.133,-.045,.070,.079),
            (.477,.148,-.059,.071,.098),(.442,.179,-.061,.069,.108),
            (.363,.198,-.062,.067,.074),(.263,.222,-.074,.048,.056),
            (.183,.234,-.055,.047,.049),(.110,.256,-.044,.038,.039),(.064,.278,-.036,.036,.037),
        ]
        def sleeve_row(row,volume=0):
            y,x,z,rx,rz=row
            return [(sign*(x+shift)+(rx+volume)*math.sin(TAU*i/32),
                     y+.018*math.sin(TAU*i/32)*sign,
                     z+(rz+volume)*math.cos(TAU*i/32)) for i in range(32)]
        rows=[sleeve_row(row,.013 if cut=='harlequin' and i<5 and side=='L' else .002) for i,row in enumerate(profile)]
        cloth=panel if panel and side=='R' else mat
        fit='sleeve'+side
        grid('Set-in sleeve '+side,rows,cloth,fit)
        shoulder_gusset(side,cloth)
        low,high=profile[-1],profile[-2]
        for t in (0,.28,.58):
            cuff=[a+(b-a)*t for a,b in zip(low,high)]
            pipe('Rib cuff',sleeve_row(cuff,.003),.0032,rib,fit,closed=True)
        pipe('Raised sleeve seam',[row[8 if sign>0 else 24] for row in rows],.0027,rib,fit)

def bomber():
    cloth=material('Burnside midnight nylon','3b5b68')
    navy=material('Rib knit','222d38')
    bronze=material('Tarnished zipper','b9925c')
    shoulder=material('Oil-stained yoke','263b47')
    levels=[.108,.130,.165,.202,.249,.295,.343,.385,.43,.472,.50,.515,.529]
    torso('Curved bomber panels',levels,.035,cloth)
    torso('Distinct shoulder yoke',[.461,.494,.517,.532],.041,shoulder)
    sleeves('bomber',cloth,navy)
    for y in (.108,.121,.134,.147):
        trim_ring('Knitted waist rib',y,.040,navy)
    for y in (.524,.538,.550):
        trim_ring('Turned collar',y,.019,navy)
    pipe('Brass zipper teeth',[body_point(0,y,.039) for y in levels],.0045,bronze)
    pipe('Zipper pull',[body_point(.02,.356,.049),body_point(.022,.333,.056),body_point(-.03,.324,.052)],.005,bronze)
    for sign in (-1,1):
        pipe('Welt pocket',[body_point(sign*(.43+i*.062),.229-i*.007,.043) for i in range(9)],.0051,navy)
    patch=[(.37,.396),(.49,.390),(.62,.381),(.37,.345),(.49,.331),(.62,.341)]
    surface_panel('Embroidered Burnside airfield tab',patch,.041,bronze)
    pipe('Airfield wings',[body_point(a,.367-.052*abs(a-.49),.047) for a in (.39,.44,.49,.54,.60)],.0033,navy)

def pants(cloth,stitch,harlequin=False,opposite=None):
    # A full hip yoke overlaps both leg tops at the inner join. Lower
    # sections are sculpted around each leg instead of tracing skin.
    trim_ring('Stitched waist band',.118,.034,stitch,.0045)
    for side in sides:
        sign=1 if side=='L' else -1
        shift=0
        profile=[(-.060,.115,-.013,.124,.144),(-.12,.120,-.016,.121,.137),
                 (-.18,.123,-.010,.112,.123),(-.25,.123,-.001,.103,.118),
                 (-.34,.119,-.019,.093,.105),(-.42,.116,-.038,.092,.096),
                 (-.46,.112,-.048,.094,.092),(-.53,.112,-.050,.086,.099),
                 (-.63,.110,-.054,.084,.093),(-.73,.103,-.053,.078,.085),
                 (-.81,.097,-.047,.075,.078)]
        if side=='L':
            profile=[(-.065,.110,-.004,.107,.112),(-.12,.114,.009,.123,.140),
                     (-.18,.112,.020,.118,.139),(-.25,.118,.043,.110,.126),
                     (-.34,.126,.048,.101,.114),(-.42,.134,.027,.099,.117),
                     (-.46,.138,.015,.096,.117),(-.53,.139,.000,.092,.101),
                     (-.63,.147,-.017,.089,.095),(-.73,.150,-.023,.082,.085),
                     (-.81,.149,-.024,.079,.079)]
        else:
            profile=[(y,x,z,rx+.012,rz+.012) if i>1 else (y,x,z,rx,rz) for i,(y,x,z,rx,rz) in enumerate(profile)]
        if harlequin:
            profile=[(y,x,z,rx*.94,rz*.97) if i>3 else (y,x,z,rx,rz) for i,(y,x,z,rx,rz) in enumerate(profile)]
        def section(row,n=40):
            y,x,z,rx,rz=row
            return [(sign*(x+shift)+rx*math.sin(TAU*i/n),y+.007*math.cos(TAU*i/n*3),z+rz*math.cos(TAU*i/n)) for i in range(n)]
        leg_rows=[section(row) for row in profile]
        rows=[]
        for y,rx,front,back in [(.135,.170,.137,-.179),(.111,.190,.139,-.187),
                                 (.069,.213,.137,-.197),(.025,.233,.133,-.201),(-.017,.242,.129,-.191),
                                 (-.058,.246,.129,-.184),(-.099,.244,.135,-.175)]:
            t=max(0,min(1,(-y-.034)/.112))
            row=[]
            for i in range(40):
                angle=math.tau*i/40
                radial=sign*math.sin(angle)
                px=-.007+sign*max(0,radial)*rx
                pz=(front+back)*.5+(front-back)*.5*math.cos(angle)
                tx,_,tz=leg_rows[1][i]
                row.append((px+(tx-px)*t,y,pz+(tz-pz)*t))
            rows.append(row)
        rows.extend(leg_rows[1:])
        tone=opposite if opposite and sign<0 else cloth
        grid('Continuous waist to shaped leg '+side,rows,tone,'trouser'+side)
        outer=10 if sign>0 else 30
        pipe('Outer leg topstitch',[Vector(row[outer])+Vector((sign*.002,0,0)) for row in rows],.0028,stitch,'trouser'+side)
        end=profile[-1]
        for lift in (0,.022,.036):
            pipe('Turned ankle cuff',section((end[0]+lift,*end[1:]),28),.0043,stitch,side,closed=True)
        if not harlequin:
            knee=[]
            for y,x,z,rx,rz in profile[4:7]:
                knee.append([(sign*(x+shift)+(rx+.006)*math.sin(a),y,(rz+.006)*math.cos(a)+z) for a in [-.95,-.67,-.34,0,.34,.67,.95]])
            patch=material('Double-knee washed indigo','465a77')
            grid('Sewn double-knee patch '+side,knee,patch,side,closed=False)
            pipe('Knee patch seam',knee[0]+[row[-1] for row in knee[1:]]+list(reversed(knee[-1][:-1]))+[knee[1][0],knee[0][0]],.0026,stitch,side)
            pocket=[]
            for y,rx,bz,width in [(.069,.219,-.203,.29),(.026,.239,-.207,.255),(-.026,.254,-.199,.204)]:
                pocket.append([(-.007+math.sin(math.pi-sign*(.59+width*q))*rx,y,
                                -.029+abs(bz+.029)*math.cos(math.pi-sign*(.59+width*q))) for q in [-1,-.5,0,.5,1]])
            grid('Sewn back denim pocket',pocket,patch,'trouser'+side,closed=False)
            pipe('Back pocket topstitch',pocket[0]+[r[-1] for r in pocket[1:]]+list(reversed(pocket[-1][:-1]))+[pocket[1][0],pocket[0][0]],.0026,stitch,'trouser'+side)
    for sign in (-1,1):
        pipe('Front pocket opening',[body_point(sign*(.70+i*.055),.090-i*.009,.035) for i in range(9)],.0037,stitch)
        pipe('Waist loop',[body_point(sign*.88,y,.039) for y in (.105,.124,.145)],.0046,stitch)

def harlequin():
    red=material('Oxblood velvet','782e4e')
    black=material('Midnight plum velvet','282538')
    bone_color=material('Warm satin piping','d1ae79')
    torso('Split-color stage jacket',[.088,.124,.166,.225,.280,.354,.418,.478,.511,.542],.028,red,black)
    sleeves('harlequin',red,bone_color,black)
    pants(black,bone_color,True,red)
    yoke=[]
    for row in range(5):
        p=row/4
        yoke.append([body_point(TAU*i/N,.524-p*.047+.009*p*math.cos(TAU*i/N*11),.020+.065*p) for i in range(N)])
    grid('Pleated theatrical collar',yoke,bone_color)
    for a in (-.63,.59):
        coords=[(a-.107,.339),(a,.396),(a+.107,.339),(a,.280)]
        points=[body_point(t,y,.039) for t,y in coords]
        mesh('Raised satin diamond',points,[(0,1,2,3)],bone_color,'torso')
    for sign in (-1,1):
        rows=[]
        for n in range(9):
            t=n/8
            rows.append([(-sign*(.02+.151*u)* (1+.12*t),.127-t*(.300+.100*math.sin(math.pi*u)),-.162-.040*math.sin(t*math.pi/2)-.037*math.sin(u*math.pi)) for u in [i/10 for i in range(11)]])
        grid('Pointed split velvet coat tail',rows,red if sign>0 else black,'skirt',closed=False)
        pipe('Satin tail edge',[row[0] for row in rows]+rows[-1][1:]+[row[-1] for row in rows[-2::-1]],.0033,bone_color,'skirt')

DRESSES={
 'gown':('294b67','c6a56b',-.71,.074,'halter'),
 'swing':('833b57','e3aa8d',-.46,.119,'wide'),
 'pinafore':('41537e','d3b083',-.36,.066,'square'),
 'velvet':('623a68','cc9da9',-.56,.082,'off-shoulder'),
 'sheath':('3b625e','b7d8ce',-.53,.026,'cross'),
}
def dress_strap(start,end,shoulder,width):
    rows=[]
    count=32
    for i in range(count+1):
        t=i/count
        a=t*math.pi
        bulge=math.sin(a)
        direction=Vector((0,bulge,math.cos(a)))
        mid=start.lerp(end,t)
        x=mid.x+(shoulder-mid.x)*bulge
        row=[]
        for j in range(5):
            dx=(j/4-.5)*width
            base=Vector((x+dx,mid.y, -.036))
            hit=torso_skin.ray_cast(base+direction*.32,-direction,.34)[0]
            edge=start.lerp(end,t)+Vector((dx,0,0))
            attach=min(1,i/5,(count-i)/5)
            if hit is None:
                hit=torso_skin.find_nearest(base+direction*.10)[0]
            if hit is None:
                hit=edge
            surface=hit+direction*(.008+.002*math.sin(j/4*math.pi))
            row.append(edge.lerp(surface,attach))
        rows.append(row)
    return rows

def dress(shape):
    c,a,end,flare,neck=DRESSES[shape]
    cloth=material(shape+' tailored fabric',c)
    edge=material(shape+' binding',a)
    angles=[TAU*i/N for i in range(N)]
    def top(theta):
        front=max(0,math.cos(theta))
        if neck=='square':
            return .416+.02*front
        if neck=='off-shoulder':
            return .401+.019*front
        return .407+.068*(front**2)
    upper=[]
    for j in range(13):
        t=j/12
        upper.append([body_point(theta,top(theta)*(1-t)+.102*t,.025+.008*t) for theta in angles])
    waist=upper[-1]
    hips=[body_ring(y,.044) for y in (.072,.040,.009)]
    for y,rx,rz in [(-.025,.225,.153),(-.060,.232,.158),(-.091,.231,.153),(-.122,.227,.151)]:
        hips.append([Vector((-.008+rx*math.sin(a),y,-.025+rz*math.cos(a))) for a in angles])
    anchor=hips[-1]
    bottom=[]
    for j in range(1,15):
        t=j/14
        for_width=max(0,(t-.15)/.85)
        row=[]
        for theta,p in zip(angles,anchor):
            folds=(.003+.012*t)*math.cos(theta*(8 if shape=='swing' else 6))
            y=p.y+(end-p.y)*t+.009*math.cos(theta*6)*t*t
            x=p.x+math.sin(theta)*(flare*for_width+folds)
            depth_room=.083*math.sin(.51*math.pi*t)**.81
            z=p.z+math.cos(theta)*(flare*.69*for_width+folds+depth_room)
            row.append(Vector((x,y,z)))
        bottom.append(row)
    grid('Continuous bodice waist and skirt',upper+hips+bottom,cloth,'dress')
    pipe('Bound neckline',upper[0],.0047,edge,closed=True)
    pipe('Raised waist seam',waist,.0048,edge,closed=True)
    pipe('Smooth turned skirt hem',bottom[-1],.0041,cloth,'skirt',closed=True)
    if neck=='off-shoulder':
        for sign in (-1,1):
            upper_line=[body_point(sign*(.95+i*.17),.439+.013*math.sin(i*.45),.026) for i in range(10)]
            lower=[Vector(p)+Vector((sign*.013,-.038,0)) for p in upper_line]
            grid('Bound velvet shoulder drape',[upper_line,lower],cloth,closed=False)
            pipe('Finished off-shoulder edge',lower,.004,edge)
    else:
        for sign in (-1,1):
            fangle=sign*(.50 if neck=='halter' else .76)
            bangle=sign*(2.72 if neck=='cross' else 2.30)
            start=body_point(fangle,top(fangle)-.012,.025)
            endp=body_point(bangle,top(bangle)-.012,.026)
            x=sign*(.059 if neck=='halter' else .106)
            width=.037 if neck in ('wide','square') else .024
            strap=dress_strap(start,endp,x,width)
            grid('Soft fitted fabric shoulder strap',strap,cloth,'skin',closed=False)
            for k in (0,4):
                pipe('Fine sewn strap binding',[row[k] for row in strap],.00135,edge,'skin')

BIKINIS={
 'boardwalk':('813c6f','eab99d','halter'),
 'moonrise':('314c76','a8c9dc','bandeau'),
 'clover':('50775f','e2d184','cross'),
 'cherry':('8b3c52','f6b6a6','ruffle'),
 'sunburst':('b36b45','f4d27f','sport'),
}
def swim(shape):
    c,a,cut=BIKINIS[shape]
    cloth=material(shape+' swim fabric',c)
    trim=material(shape+' contrast binding',a)
    angles=[TAU*i/N for i in range(N)]
    def top(a):
        front=max(0,math.cos(a))
        return .298+.119*front**.65+(.012*math.sin(abs(a)*5)*front if cut in ('halter','cross') else 0)
    def lower(a):
        return .246-.018*max(0,math.cos(a))
    rows=[[body_point(a,lower(a)+(top(a)-lower(a))*j/12,.017) for a in angles] for j in range(13)]
    grid('Shaped swim top',rows,cloth,'torso','upper')
    for r in (rows[0],rows[-1]):
        pipe('Continuous contrast binding',r,.0042,trim,'torso','upper',True)
    if cut!='bandeau':
        for sign in (-1,1):
            start=body_point(sign*(.67 if cut!='sport' else .87),top(sign*.67)-.007,.019)
            back_angle=(sign if cut!='cross' else -sign)*2.31
            end=body_point(back_angle,top(back_angle)-.007,.020)
            x=sign*(.067 if cut=='halter' else .108)
            path=projected_strap(start,end,x)
            pipe('Swim shoulder binding',path,.0085 if cut=='sport' else .0055,trim,'torso','upper')
    if cut=='ruffle':
        band=[]
        for row in range(5):
            t=row/4
            band.append([body_point(theta,lower(theta)-.026*t+.009*math.cos(theta*14)*t,.019+.037*t) for theta in angles])
        grid('Scalloped swim ruffle',band,trim,'torso','upper')
    if cut=='bandeau':
        pipe('Moonrise knot',[body_point(t,.332+(t*t)*.09,.027) for t in [-.21,-.14,0,.14,.21]],.009,trim,'torso','upper')
    # Clip the original fitting mesh to closing leg openings. The shell
    # uses its reference normals and triangulation only as a fit surface.
    source=accessor(body['attributes']['NORMAL'])
    central=sorted(p[1] for p,n,label in zip(P,source,labels) if abs(p[0]+.007)<.024 and -.29<p[1]<-.075 and n[1]<-.25 and label.startswith(('Hip','Thigh','Pelvis')))
    junction=max(-.217,min(-.149,central[len(central)//4]-.008)) if central else -.177
    # Set the edge independently against both thighs in the asymmetrical bind pose.
    # As the cloth leaves the center gusset, match the two openings by leg length.
    def opening(p):
        right=p[0]<-.007
        offset=abs(p[0]+.007)
        width=.156 if right else .169
        center=min(1,offset/width)
        rise=center*center*(3-2*center)
        rear=max(0,min(1,(-p[2]-.028)/.115))
        cut_lift=(.062 if right else .035)*math.sin(math.pi*rise)**.82
        return junction+(.058-junction)*rise-.022*rear*rise*(1-rise)+cut_lift,rise
    def limits(p):
        hem,_=opening(p)
        center=min(1,abs(p[0]+.007)/.170)
        side=center*center*(3-2*center)
        waist={'bandeau':.161,'sport':.145,'cross':.113,'ruffle':.104,'halter':.092}[cut]+.040*side
        return min(waist-p[1],p[1]-hem,.254-abs(p[0]+.007))
    values=[limits(p) for p in P]
    pos=[]
    faces=[]
    lookup={}
    def sample(a,b):
        key=(min(a,b),max(a,b))
        if key not in lookup:
            t=0 if a==b else values[a]/(values[a]-values[b])
            p=P[a].lerp(P[b],t)+Vector(source[a]).lerp(Vector(source[b]),t).normalized()*.014
            lookup[key]=len(pos)
            pos.append(p)
        return lookup[key]
    for i in range(0,len(I),3):
        poly=I[i:i+3]
        if any(not labels[a].startswith(('Pelvis','Hip','Thigh','Spine')) for a in poly):
            continue
        trimmed=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            if values[a]>=0:
                trimmed.append(sample(a,a))
            if (values[a]>=0)!=(values[b]>=0):
                trimmed.append(sample(a,b))
        for j in range(2,len(trimmed)):
            faces.append((trimmed[0],trimmed[j-1],trimmed[j]))
    bottom=mesh('Continuous lined swim bottoms',pos,faces,cloth,'skin','lower')
    bm=bmesh.new()
    bm.from_mesh(bottom.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0011)
    unseen=set(bm.verts)
    components=[]
    while unseen:
        group=set()
        queue=[unseen.pop()]
        while queue:
            vertex=queue.pop()
            group.add(vertex)
            for edge in vertex.link_edges:
                other=edge.other_vert(vertex)
                if other in unseen:
                    unseen.remove(other)
                    queue.append(other)
        components.append(group)
    main=max(components,key=len)
    bmesh.ops.delete(bm,geom=[vertex for group in components if group is not main for vertex in group],context='VERTS')
    interior=[v for v in bm.verts if v.is_manifold]
    for _ in range(3):
        bmesh.ops.smooth_vert(bm,verts=interior,factor=.22,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(bottom.data)
    bm.free()
    bottom.data.update()
    for face in bottom.data.polygons:
        face.use_smooth=True
    trim_ring_swim=[body_point(theta,{'bandeau':.161,'sport':.145,'cross':.113,'ruffle':.104,'halter':.092}[cut]+.040*abs(math.sin(theta)),.029) for theta in angles]
    pipe('Swim waist stitching',trim_ring_swim,.0048,trim,'torso','lower',True)

def deck_boots():
    rubber=material('Deck boot deep slate rubber','25353d')
    leather=material('Weathered harbor oilskin','426467')
    stitch=material('Brushed welt edge','bd9d6d')
    for side in sides:
        sign=1 if side=='L' else -1
        cx=.124 if sign>0 else -.091
        cz=-.023 if sign>0 else -.046
        kind='boot'+side
        rows=[]
        for y,rx,front,back in [(-.915,.081,.195,-.099),(-.891,.084,.193,-.100),(-.865,.084,.183,-.100),
                                (-.837,.077,.143,-.102),(-.797,.075,.087,-.101),(-.741,.079,.074,-.101),
                                (-.687,.085,.079,-.101),(-.666,.087,.082,-.103),(-.666,.080,.073,-.096)]:
            mid=(front+back)*.5
            depth=(front-back)*.5
            rows.append([(cx+rx*math.sin(i*TAU/36),y,cz+mid+depth*math.cos(i*TAU/36)) for i in range(36)])
        grid('Heavy lug outsole',rows[:3],rubber,kind)
        grid('Sculpted toe and boot upper',rows[2:],leather,kind)
        for at in (1,7):
            pipe('Bound rubber or leather edge',rows[at],.004,stitch,kind,closed=True)
        for i in range(0,36,3):
            x,y,z=rows[0][i]
            mesh('Traction lug',[(x-.009,y-.006,z-.010),(x+.009,y-.006,z-.010),(x+.009,y+.008,z+.006),(x-.009,y+.008,z+.006)],[(0,1,2,3)],rubber,kind)
        pipe('Rear pull tab',[(cx,-.685,cz-.100),(cx,-.655,cz-.105),(cx+.020,-.653,cz-.104),(cx+.021,-.683,cz-.100)],.006,leather,kind)

def export_fit():
    """Export Blender's actual triangulated geometry and normalized skin weights."""
    bpy.context.view_layer.update()
    batches={}
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH':
            continue
        layer=obj['layer']
        out=batches.setdefault(layer,{k:[] for k in ('p','n','c','i','j','w')})
        obj.data.calc_loop_triangles()
        slots={}
        positions=[Vector((v.co.x,v.co.z,-v.co.y)) for v in obj.data.vertices]
        for tri in obj.data.loop_triangles:
            for i in tri.vertices:
                key=(i,tri.material_index)
                if key not in slots:
                    slots[key]=len(out['p'])//3
                    v=obj.data.vertices[i]
                    p=positions[i]
                    n=(v.normal.x,v.normal.z,-v.normal.y)
                    kind=obj['fit']
                    sk=weights(p,kind)
                    entries=list(sk.items())+[(0,0)]*(4-len(sk))
                    out['p'].extend(round(c,5) for c in p)
                    out['n'].extend(round(c,4) for c in n)
                    out['c'].extend(round(c,4) for c in obj.data.materials[tri.material_index].diffuse_color[:3])
                    out['j'].extend(i for i,_ in entries)
                    out['w'].extend(round(w,4) for _,w in entries)
                out['i'].append(slots[key])
    return batches

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

fits={}
jobs=[('clothing-shirt-1',bomber),
      ('clothing-pants-2',lambda: pants(material('Washed foundry denim','344763'),material('Tobacco topstitch','b38b60'))),
      ('clothing-costume-2',harlequin),('clothing-shoes-9',deck_boots)]
jobs.extend((shape,lambda shape=shape:dress(shape)) for shape in DRESSES)
jobs.extend((shape,lambda shape=shape:swim(shape)) for shape in BIKINIS)
requested=set(sys.argv[sys.argv.index('--')+2:])
for id,build in jobs:
    group='signature' if id.startswith('clothing-') else 'dresses' if id in DRESSES else 'swim'
    if requested and group not in requested:
        continue
    reset()
    build()
    fits[id]=export_fit()
    print(id,sum(len(m['p'])//3 for m in fits[id].values()),flush=True)
def packing(batch):
    packed={}
    for key,values in batch.items():
        code,scale={'p':('h',10000),'n':('h',10000),'c':('B',255),'i':('H',1),'j':('B',1),'w':('H',65535)}[key]
        raw=struct.pack('<'+code*len(values),*(round(v*scale) for v in values))
        packed[key]=base64.b64encode(raw).decode()
    return packed

for group, ids in [('signature',[key for key in fits if key.startswith('clothing-')]),('dresses',DRESSES),('swim',BIKINIS)]:
    if requested and group not in requested:
        continue
    recipes={key:{layer:packing(batch) for layer,batch in fits[key].items()} for key in ids}
    payload=json.dumps({'joints':joints,'fits':recipes},separators=(',',':'))
    (ROOT/f'assets/wardrobe/fit-{group}.json.gz').write_bytes(gzip.compress(payload.encode(),compresslevel=9,mtime=0))
