"""Build the folded and loose versions of the Gotham wardrobe."""
import gzip
import importlib.util
import json
import math
import tempfile
from pathlib import Path

import bpy

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('wardrobe_art',Path(__file__).with_name('sculpt-loot-showcase.py'))
art=importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
DIR=ROOT/'assets/wardrobe'
DIR.mkdir(parents=True,exist_ok=True)

# Each entry has a distinct cut and surface treatment.
SHIRTS=[
('Burnside Flight Jacket','344758','bc9256','jacket','zip'),
('Clocktower Ribbed Turtleneck','493943','92717d','long','rib'),
('Gotham Transit Work Shirt','3e5651','d1ac69','short','pocket'),
('Bristol Rugby Polo','68414a','d0ba93','short','stripe'),
('Monarch Satin Blouse','566182','c6b3c1','blouse','pin'),
('East End Screen-Print Tee','353743','d99a67','short','badge'),
('Foundry Washed Hoodie','455661','a6b3a8','hood','zip'),
('Harbor Rain Shell','39584f','d0a44f','jacket','stripe'),
('Wayne Gala Waistcoat','563743','c5a272','vest','pocket'),
('Robinson Park Crewneck','77634f','dfcda4','long','rib'),
]
PANTS=[
('Burnside Coal Denim','343d4d','af8658','straight','denim'),
('Foundry Double-Knee Cargo','565c43','c4aa75','cargo','pocket'),
('Gotham Midnight Trousers','2c3241','7d8e9d','slim','pin'),
('Bristol Pleated Slacks','63544e','c7a27d','straight','pin'),
('East End Tapered Joggers','44404a','9e7b83','slim','stripe'),
('Harbor Storm Overpants','344b55','d5a94b','wide','zip'),
('Monarch Velvet Flares','593e57','b07d9a','flare','plain'),
('Clocktower Pinstripe Pants','48435c','b8a7b0','straight','pin'),
('Robinson Park Corduroys','684e40','c39b7e','wide','rib'),
('Night Market Waxed Jeans','373941','aebbc0','slim','denim'),
]
DRESSES=[
('Wayne Gala Halter Gown','2e4a61','c6a66c','gown','pin'),
('Monarch Swing Dress','78434f','daa17c','swing','stripe'),
('Burnside Button Pinafore','4b526a','d4b183','pinafore','pocket'),
('Clocktower Velvet Dress','563856','b593ad','velvet','rib'),
('Bristol Rain-Satin Sheath','42635e','b7d5cc','sheath','zip'),
]
SHOES=[
('Bristol Brogue Oxfords','663f37','c6a17c','oxford','pin'),
('Burnside Canvas High-Tops','594b65','d7b58a','high','stripe'),
('East End Chelsea Boots','38343e','9e7f69','chelsea','rib'),
('Robinson Park Trail Boots','515943','d4a862','trail','pin'),
('Monarch Platform Loafers','6e4148','c9a275','platform','badge'),
('Gotham Transit Trainers','46536d','c7cfca','trainer','stripe'),
('Foundry Engineer Boots','443840','aa8961','engineer','zip'),
('Wayne Ballroom Pumps','6d405c','d0adc0','pump','plain'),
('Harbor Deck Boots','3e595b','d6a95e','deck','stripe'),
('Clocktower Two-Tone Derbies','4a4053','c8ad8d','derby','pin'),
]
COSTUMES=[
('Midnight Rooftop Patrol','333b55','c7a34b','patrol','badge'),
('Monarch Harlequin Stage Suit','743847','d4b075','harlequin','diamond'),
('Gotham Harbor Salvage Suit','455e60','b58161','diver','zip'),
('Black Cat Masquerade','40384e','af99b9','cat','rib'),
('Clocktower Stage Magician','504561','bd9478','magician','pin'),
]
PALETTES=[('shirt',SHIRTS),('pants',PANTS),('dress',DRESSES),('shoes',SHOES),('costume',COSTUMES)]

def empty(p,name):
    o=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(o);o.parent=p
    return o

def box(n,p,d,m,r=.02):
    return art.block(n,p,d,m,r)

def ribbon(name,pts,mat,r=.006):
    return art.path(name,pts,r,mat)

def panel(name,center,w,d,h,shade,phase,crumpled):
    cx,cy,cz=center
    nx,ny=14,11
    points=[]
    for iy in range(ny):
        v=(iy/(ny-1)-.5)*2
        for ix in range(nx):
            u=(ix/(nx-1)-.5)*2
            bulge=math.sin(math.pi*(u+1)*.5)*math.sin(math.pi*(v+1)*.5)
            x=cx+(u*.5+(.081*math.sin(v*4+phase) if crumpled else .021*math.sin(v*3)))*w
            y=cy+(v*.5+.024*math.sin(u*4+phase))*d
            z=cz+h*bulge+(.024 if crumpled else .007)*math.sin(u*7+v*4+phase)*bulge
            points.append((x,y,z))
    faces=[]
    for iy in range(ny-1):
        for ix in range(nx-1):
            j=iy*nx+ix;faces.append((j,j+1,j+nx+1,j+nx))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(points,[],faces);mesh.update()
    item=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(item)
    item.data.materials.append(shade)
    for face in mesh.polygons:face.use_smooth=True
    thick=item.modifiers.new('Turned fabric edge','SOLIDIFY');thick.thickness=.011
    art.active(item);bpy.ops.object.modifier_apply(modifier=thick.name)
    return item

def shoe(side,profile,cloth,trim,sole,loose):
    x=side*.097;y=side*.037 if loose else 0
    toe=.151 if profile in ('oxford','pump','derby') else .169
    boot=profile in ('chelsea','trail','engineer','deck','high')
    rise=.139 if boot else .054
    box('Rounded welt and tread',(x,y,.023),(.112,toe*1.8,.036 if profile!='platform' else .064),sole,.015)
    art.ell('Cushioned suede toe',(x,y-.051,.063),(.058,.112,.042),cloth,segments=18)
    art.ell('Stitched upper',(x,y+.042,.084),(.054,.091,.060+rise*.35),cloth,segments=18)
    if boot:
        box('Shaped boot shaft',(x,y+.076,.087+rise*.49),(.094,.123,rise),cloth,.027)
        art.ring('Bound boot opening',(x,y+.077,.084+rise),.047,.006,trim,False,(1,1.2,1),major=20)
    if profile=='pump':
        box('Stacked heel',(x,y+.110,.037),(.052,.053,.065),trim,.012)
    for i in range(4):
        z=.095+i*.009;y2=y-.034+i*.019
        ribbon('Crossed lace',[(x-.045,y2,z),(x,y2+.008,z+.011),(x+.044,y2+.015,z)],trim,.0046)
    for s in (-1,1):
        ribbon('Reinforced quarter stitch',[(x+s*.044,y-.081,.063),(x+s*.056,y-.015,.073),(x+s*.048,y+.083,.076)],trim,.004)

def piece(parent,kind,profile,cloth,detail,lining,pattern,index,loose):
    before=set(bpy.context.scene.objects)
    if kind=='shoes':
        for side in (-1,1):
            old=set(bpy.context.scene.objects)
            shoe(side,profile,cloth,detail,lining,loose)
            if loose:
                mount=empty(parent,'tipped-shoe')
                mount.rotation_euler.z=side*(.39+index%3*.13)
                mount.rotation_euler.x=.085*side
                for o in set(bpy.context.scene.objects)-old-{mount}:
                    o.parent=mount
            else:
                for o in set(bpy.context.scene.objects)-old:
                    o.parent=parent
        return
    w={'shirt':.35,'pants':.29,'dress':.39,'costume':.415}[kind]
    d={'shirt':.29,'pants':.34,'dress':.348,'costume':.37}[kind]
    h=.037 if kind=='shirt' else .049
    if loose:
        panel('Dense fabric fold',(0,0,.012),w*1.16,d*1.08,h*1.52,cloth,index*.43,True)
        panel('Twisted overlapping cloth',(.032,.032,.031),w*.79,d*.81,h*1.80,cloth,index*.71+1,True)
        panel('Visible loose lining',(-.075,-.052,.028),w*.57,d*.57,h*.81,lining,index*.62+2,True)
        ribbon('Bent hem and exposed stitch',[(-w*.46,-d*.35,.043),(-w*.23,-d*.44,.050),(w*.08,-d*.38,.072),(w*.34,-d*.25,.045)],detail,.0055)
    else:
        panel('Turned lower edge',(0,.006,.012),w,d,h*.43,lining,1,False)
        panel('Fitted folded face',(0,-.005,.027),w*.98,d*.97,h*.92,cloth,index*.52,False)
        panel('Sleeve or folded cuff',(-w*.257,.007,.04),w*.39,d*.89,h*.49,cloth,2,False)
        panel('Sleeve or folded cuff',(w*.257,.007,.04),w*.39,d*.89,h*.49,cloth,3,False)
        if kind in ('shirt','dress','costume'):
            ribbon('Turned neck binding',[(-w*.275,.10,.054),(-w*.16,.058,.065),(0,.021,.069),(w*.16,.058,.065),(w*.275,.10,.054)],detail,.008)
        else:
            ribbon('Folded waistband',[(-w*.42,.068,.054),(0,.075,.074),(w*.42,.071,.054)],detail,.008)
        if pattern in ('zip','pin','rib','denim'):
            ribbon('Tailored center seam',[(0,-d*.379,.049),(0,-.018,.066),(0,.063,.057)],detail,.0055)
        elif pattern in ('badge','diamond'):
            ribbon('Folded embroidered mark',[(-.035,-.044,.056),(0,-.013,.063),(.035,-.044,.060),(0,-.069,.057),(-.035,-.044,.056)],detail,.0048)
        elif pattern in ('stripe','pocket'):
            for x in (-w*.21,w*.21):
                ribbon('Angled pocket trim',[(x-.038,-.075,.058),(x,-.052,.067),(x+.035,-.031,.060)],detail,.005)
    for o in set(bpy.context.scene.objects)-before:
        if o.type=='MESH':o.parent=parent

def run():
    pool=[]
    for kind,items in PALETTES:
        for i,(name,color,accent,shape,pattern) in enumerate(items):
            pool.append(dict(id=f'clothing-{kind}-{i+1}',name=name,kind='clothing',slot=kind,shape=shape,pattern=pattern,color='#'+color,accent='#'+accent))
    sets=[]
    mixed=[]
    # Space each category across the selectable racks.
    for i in range(5):
        mixed.append(pool[i*2:i*2+2]+pool[10+i*2:12+i*2]+pool[20+i:21+i]+pool[25+i*2:27+i*2]+pool[35+i:36+i])
    labels=['Burnside','Clocktower','Foundry','Harbor','Midnight gala']
    for number,items in enumerate(mixed,1):
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        for i,item in enumerate(items):
            obj=empty(None,'prop-'+item['id'])
            cloth=art.material(item['name']+' cloth',item['color'][1:],.84)
            trim=art.material(item['name']+' trim',item['accent'][1:],.62,.15)
            lining=art.material(item['name']+' dark underside','30323c',.93)
            folded=empty(obj,'folded')
            loose=empty(obj,'messy')
            piece(folded,item['slot'],item['shape'],cloth,trim,lining,item['pattern'],i,False)
            piece(loose,item['slot'],item['shape'],cloth,trim,lining,item['pattern'],i,True)
            grip=empty(obj,'grip');grip.location=(0,.012,.040)
            item['messy']=(i+number)%3==1
        path=f'assets/wardrobe/rack-{number}.glb.gz'
        with tempfile.TemporaryDirectory() as d:
            glb=Path(d)/'wardrobe.glb'
            bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_texcoords=False,export_apply=True)
            (ROOT/path).write_bytes(gzip.compress(glb.read_bytes(),compresslevel=9,mtime=0))
        sets.append(dict(title=labels[number-1],path=path,items=items))
    (ROOT/'wardrobe-catalog.js').write_text('const GOTHAM_WARDROBE = '+json.dumps(sets,indent=2)+';\n')
if __name__=='__main__':run()
