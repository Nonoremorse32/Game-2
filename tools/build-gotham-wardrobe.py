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
('Harbor Rain Shell','39584f','d0a44f','rain','stripe'),
('Wayne Gala Waistcoat','563743','c5a272','vest','pocket'),
('Robinson Park Crewneck','77634f','dfcda4','long','rib'),
]
PANTS=[
('Burnside Coal Denim','343d4d','af8658','straight','denim'),
('Foundry Double-Knee Jeans','565c43','c4aa75','cargo','pocket'),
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
BIKINIS=[
('Laughing Pier Boardwalk Halter','813c6f','eab99d','boardwalk','dot'),
('Clocktower Moonrise Bandeau','314c76','a8c9dc','moonrise','stripe'),
('Robinson Park Clover Crossback','50775f','e2d184','clover','pocket'),
('Monarch Cherry Ruffle','8b3c52','f6b6a6','cherry','dot'),
('Harbor Sunburst Sport Bikini','b36b45','f4d27f','sunburst','stripe'),
]
PALETTES=[('shirt',SHIRTS),('pants',PANTS),('dress',DRESSES),('shoes',SHOES),('costume',COSTUMES),('swimwear',BIKINIS)]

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
    def fabric(name,x,y,z,w,d,h,m=cloth,angle=0):
        obj=panel(name,(0,0,0),w,d,h,m,index*.47,loose)
        obj.location=(x,y,z)
        obj.rotation_euler.z=angle
        return obj

    def stitch(name,points,width=.004):
        ribbon(name,points,detail,width)

    if kind=='pants':
        # Waistband, angled hip pockets, and two offset cuff ends from a lengthwise fold.
        offset=.038 if loose else 0
        fabric('Long folded legs',-.034,-.045,.013,.174,.397,.039,cloth,-offset*6)
        fabric('Visible second leg',.022,-.016,.020,.156,.379,.043,cloth,offset*7+.052)
        fabric('Waist and seat yoke',-.006,.100,.036,.235,.179,.049,cloth,-offset*4)
        fabric('Offset turned cuff',.021,-.198,.031,.142,.066,.017,lining,offset*7+.052)
        stitch('Waistband',[(-.112,.150,.054),(-.054,.162,.063),(.062,.162,.063),(.111,.149,.053)],.006)
        for x in (-.080,.058):
            stitch('Belt loop',[(x,.116,.075),(x+.009,.151,.065)],.005)
        stitch('Curved pocket mouth',[(-.096,.132,.061),(-.071,.097,.080),(-.027,.075,.081)])
        stitch('Double-stitched leg seam',[(.058,.042,.066),(.060,-.084,.059),(.068,-.179,.043)])
        box('Waist button',(.012,.146,.071),(.021,.018,.012),detail,.006)
        if profile=='cargo':
            fabric('Cargo patch pocket',-.032,-.060,.059,.104,.104,.020)
            stitch('Cargo flap',[(-.081,-.022,.074),(-.031,-.015,.084),(.018,-.022,.073)])
    elif kind=='costume':
        # A wardrobe bundle displays the suit and a signature accessory on top.
        fabric('Box-folded costume',0,0,.010,.35,.338,.062,cloth,.10 if loose else 0)
        fabric('Contrasting costume lining',.032,-.010,.029,.294,.307,.049,lining,-.17 if loose else 0)
        fabric('Folded shoulder or cape',-.012,.048,.054,.278,.208,.055,cloth,.14)
        stitch('Costume waist closure',[(-.149,-.064,.046),(-.082,-.071,.088),(.080,-.070,.097),(.146,-.066,.052)],.010)
        if profile=='patrol':
            for sign in (-1,1):
                stitch('Scalloped patrol cape',[(0,.017,.111),(sign*.054,.039,.109),(sign*.106,.022,.092),(sign*.128,.077,.084)],.006)
            box('Brass patrol buckle',(0,-.068,.100),(.079,.045,.028),detail,.012)
        elif profile=='harlequin':
            for x,y in ((-.066,.051),(.025,.053),(.088,.049)):
                stitch('Raised embroidered diamond',[(x-.029,y,.086),(x,y+.030,.097),(x+.027,y,.088),(x,y-.032,.106),(x-.029,y,.086)],.008)
        elif profile=='diver':
            for x in (-.078,.072):
                stitch('Braided harness strap',[(x,-.104,.072),(x,-.004,.105),(x,.107,.085)],.010)
                art.ring('Brass harness ring',(x,.026,.111),.028,.006,detail,False,major=20)
        elif profile=='cat':
            for x in (-.049,.049):
                art.ring('Raised masquerade eye loop',(x,.034,.110),.042,.009,detail,False,(1,.66,1),major=22)
            stitch('Mask bridge',[(-.016,.031,.110),(0,.039,.116),(.016,.031,.110)],.007)
        else:
            for sign in (-1,1):
                stitch('Split magician lapel',[(0,-.037,.106),(sign*.042,.032,.117),(sign*.107,.107,.082)],.010)
            box('Satin bow tie',(0,.053,.116),(.084,.029,.018),detail,.007)
    elif kind=='swimwear':
        # Two easily identifiable pieces, with loose ties only in the tossed pose.
        shift=.028 if loose else 0
        if profile=='moonrise':
            fabric('Folded bandeau top',-.057,.068,.021,.216,.099,.045,cloth,-.19+shift)
            stitch('Bandeau center knot',[(-.092,.055,.067),(-.055,.079,.072),(-.030,.062,.069)],.009)
        else:
            for side in (-1,1):
                x=-.054+side*.056
                fabric('Structured swim top panel',x,.074,.026,.106,.127,.042,cloth,side*(.26+shift))
                stitch('Bound top edge',[(x-.045,.050,.052),(x,.039,.066),(x+.045,.049,.052)],.0045)
                far=.198 if loose else .159
                stitch('Swim top strap',[(x,.106,.069),(x+side*.026,.147,.056),(x+side*.059,far,.032)],.006 if profile=='sunburst' else .0045)
            stitch('Joined swim top band',[(-.151,.039,.049),(-.057,.028,.061),(.048,.039,.049)],.007)
        fabric('Folded swim bottoms',.067,-.073,.023,.184,.155,.037,cloth,.30 if loose else 0)
        stitch('Swim waist binding',[(-.015,-.040,.047),(.067,-.031,.065),(.154,-.039,.048)],.006)
        if profile=='cherry':
            stitch('Scalloped swim ruffle',[(x,-.001+.009*math.cos(i*math.pi*.65),.050) for i,x in enumerate([-.151+i*.021 for i in range(10)])],.006)
        if profile=='clover':
            stitch('Crossback strap',[(-.132,.095,.057),(-.050,.128,.063),(.045,.152,.045)],.004)
    else:
        dress=kind=='dress'
        w=.331 if not dress else .304
        d=.285 if not dress else .363
        fabric('Turned fabric base',0,0,.013,w,d,.037,lining,-.13 if loose else 0)
        fabric('Folded face',0,-.014,.026,w*.97,d*.93,.051,cloth,.19 if loose else 0)
        if dress:
            fabric('Turned skirt pleat',.045,-.071,.043,.252,.202,.035,cloth,-.12 if loose else 0)
            stitch('Sewn dress waist',[(-.124,-.024,.052),(-.041,-.031,.085),(.059,-.031,.096),(.130,-.030,.058)],.007)
        else:
            for side in (-1,1):
                fabric('Folded sleeve',side*(.102 if loose else .075),-.006,.039,.146,.192,.032,cloth,side*(.65 if loose else .32))
        if profile=='jacket':
            for x in [-.10,-.07,-.04,.04,.07,.10]:
                stitch('Folded bomber waistband rib',[(x,-.129,.049),(x,-.107,.057)],.004)
        collar=.087 if dress else .082
        if profile in ('hood','rain'):
            fabric('Folded hood',0,.071,.060,.214,.172,.072,cloth,.16 if loose else 0)
            stitch('Bound hood opening',[(-.092,.091,.098),(-.056,.035,.121),(0,.020,.126),(.063,.038,.117),(.091,.091,.097)],.007)
        elif profile in ('jacket','short','vest'):
            for side in (-1,1):
                stitch('Turned collar point',[(side*.114,collar,.065),(side*.065,.027,.095),(side*.018,.057,.085)],.008)
        else:
            stitch('Bound neckline',[(-.101,collar,.063),(-.054,.043,.084),(0,.030,.093),(.056,.043,.084),(.101,collar,.063)],.006)
        if pattern in ('zip','pocket'):
            stitch('Center closure',[(0,-.115,.055),(0,-.033,.082),(0,.027,.090)],.005)
            box('Closure pull',(0,-.010,.092),(.015,.026,.012),detail,.005)
        if pattern in ('pocket','badge'):
            stitch('Inset pocket or patch',[(.036,-.025,.078),(.073,-.029,.080),(.085,-.061,.073),(.047,-.062,.073),(.036,-.025,.078)],.0045)
        if pattern in ('pin','rib','stripe'):
            for y in (-.089,-.065):
                stitch('Woven stripe',[(-.136,y,.050),(-.054,y,.078),(.055,y,.078),(.135,y,.050)],.0038)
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
    mixed.append(pool[40:45])
    labels=['Burnside','Clocktower','Foundry','Harbor','Midnight gala','Gotham swimwear']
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
