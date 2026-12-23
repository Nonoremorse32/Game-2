"""Author and export the five nine-item gallery sets with Blender."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[1]
reference = Path(__file__).with_name('sculpt-loot-showcase.py')
spec = importlib.util.spec_from_file_location('sculpting', reference)
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
out = root / 'assets' / 'interactive-loot'
out.mkdir(parents=True, exist_ok=True)

# Five gallery sets, each with three jewelry designs, three plush toys and three figures.
JEWELRY = [
    ('Wayne Gala Collar', 'necklace', 'c88c51', '163b61', 'pear'),
    ('Burnside Pearl Drops', 'earrings', 'ccd9e4', 'f0dabe', 'orb'),
    ('Foundry Link Bracelet', 'bracelet', 'a1644f', '4b685e', 'link'),
    ('Clocktower Locket', 'necklace', 'caa863', '3a5656', 'locket'),
    ('Park Row Onyx Hoops', 'earrings', '9cabb8', '252944', 'hoop'),
    ('East End Jade Bangle', 'bracelet', 'b68d54', '436e61', 'bud'),
    ('Harbor Compass Chain', 'necklace', 'a9c9cb', '597c86', 'compass'),
    ('Botanical Garnet Studs', 'earrings', 'cc9352', 'ba365e', 'petal'),
    ('Bristol Moonstone Cuff', 'bracelet', 'cad1d9', '588caa', 'ice'),
    ('Opera House Ribbon Collar', 'necklace', 'b18b65', '9e3853', 'ribbon'),
    ('Bat-Signal Pendant', 'necklace', 'cda451', '313c50', 'bat'),
    ('Batgirl Wing Drops', 'earrings', 'ded5f4', '7455a1', 'wing'),
    ('Robin Insignia Bracelet', 'bracelet', 'ddba54', 'b74741', 'robin'),
    ('Catwoman Claw Studs', 'earrings', 'b2aecd', '223e42', 'claw'),
    ('Joker Playing Card Bracelet', 'bracelet', 'c8ae75', '748356', 'card'),
]
PLUSH = [
    ('Burnside Night Owl','owl','655779','ebcc9c','a7a3cc'),
    ('Gotham Alley Raccoon','raccoon','636778','cdc8ba','3a4055'),
    ('Harbor Red Octopus','octopus','a74552','f2ac8f','8a405b'),
    ('Bristol Patchwork Bear','bear','98673e','eac491','8b5766'),
    ('Foundry Cinder Dragon','dragon','4f796a','dfad68','ad593e'),
    ('Robinson Park Toad','frog','667751','dec997','8c524a'),
    ('East End Velvet Ferret','ferret','855654','dec49d','483c58'),
    ('Clocktower Raven','raven','303b52','7e95a2','bb9167'),
    ('Sullivan Harbor Lobster','lobster','b04c45','f5b080','6e485b'),
    ('Gotham Transit Pigeon','pigeon','718593','e7c9a6','607c75'),
    ('Batman Cape Bear','bat','374462','e6ca90','222a42'),
    ('Robin Robin Plush','robin','786b58','bf5f42','d9ae4c'),
    ('Batgirl Lavender Bunny','hare','836aa5','e5c5dd','38335d'),
    ('Catwoman Whisker Kitten','cat','515168','bfabc4','384d65'),
    ('Joker Carnival Hyena','hyena','879067','dfc57e','875373'),
]
FIGURES = [
    ('Gotham Rooftop Lookout','scout','495777','99766c','d6a764'),
    ('Burnside Roller Champ','skater','a34c65','39466b','62b39c'),
    ('Harbor Pressure Diver','diver','b06447','34665f','85c6cc'),
    ('Gotham Signal Technician','tech','536379','cba758','d4c8b0'),
    ('Foundry Furnace Bot','robot','6c756a','af624a','f9b85c'),
    ('Arkham Orderly Figurine','orderly','658477','ded2b4','343c52'),
    ('Midnight Stage Magician','magician','31334b','993f59','baadca'),
    ('Gotham Flood Rescue Figure','rescue','c18c43','3f687e','d7d5bc'),
    ('East End Courier Fox','fox','a74c43','526579','da9460'),
    ('Clocktower Clockwork Guard','guard','755975','b79667','98aa95'),
    ('Batman Grapnel Figure','batman','4c5d75','272f46','d4a554'),
    ('Robin Staff Figure','robin','ab4b40','526c55','d9b94d'),
    ('Batgirl Rooftop Figure','batgirl','695684','372b4b','d6af66'),
    ('Catwoman Night Heist Figure','catwoman','3d3d53','211f38','b7a4be'),
    ('Joker Carnival Figure','joker','765384','6d8050','d4a569'),
]

def material(name, rgb, roughness=.66, metal=0):
    return art.material(name,rgb,roughness,metal)

def sphere(name, loc, size, mat, angle=0):
    return art.ell(name,loc,size,mat,angle,segments=16)

def box(name, loc, size, mat, r=.018):
    return art.block(name,loc,size,mat,r)

def rod(name, a, b, radius, mat):
    return art.path(name,[a,b],radius,mat,smooth=False)

def patch(name, outline, y, mat):
    return art.shape(name,outline,y,.029,mat,.009)

def mark(kind, center, extent, mat):
    x,y,z=center
    bat=[(-1,.3),(-.48,.12),(-.23,.29),(-.18,.54),(0,.36),(.18,.54),(.23,.29),(.48,.12),(1,.3),(.72,-.24),(.35,-.15),(0,-.47),(-.35,-.15),(-.72,-.24)]
    if kind in ('bat','wing'):
        vertices=[(x+a*extent,z+b*extent) for a,b in bat]
    elif kind=='card':
        vertices=[(x+a*extent,z+b*extent) for a,b in [(-.52,-.75),(.48,-.83),(.58,.73),(-.37,.82)]]
    elif kind=='claw':
        vertices=[(x+a*extent,z+b*extent) for a,b in [(-.61,.58),(.04,.69),(.58,.46),(.38,-.42),(-.13,-.74),(.03,-.25),(.13,.21),(-.71,.28)]]
    elif kind in ('pear','ice'):
        vertices=[(x+extent*math.cos(a)*(.6+.20*math.sin(a)),z+extent*math.sin(a)) for a in [i*math.tau/8 for i in range(8)]]
    else:
        vertices=[(x+extent*.78*math.cos(i*math.tau/12),z+extent*.78*math.sin(i*math.tau/12)) for i in range(12)]
    patch(kind+' metal setting',vertices,y,mat)

def attach(parent, pos, name=''):
    node=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(node)
    node.parent=parent
    node.location=pos
    return node

def parts(node, absolute_origin, fn):
    old=set(bpy.context.scene.objects)
    fn()
    bpy.context.view_layer.update()
    for obj in set(bpy.context.scene.objects)-old:
        if obj.type!='MESH':
            continue
        obj.parent=node
        obj.location-=Vector(absolute_origin)

def badge(key,x,y,z,size,palette):
    if key=='robin':
        art.drum('Robin medallion',(x,y,z),size,.025,art.ink,16,True)
        art.path('Inlaid Robin R',[(x-size*.42,y-.02,z-size*.56),(x-size*.42,y-.02,z+size*.54),
                 (x+size*.24,y-.02,z+size*.54),(x+size*.36,y-.02,z+size*.10),
                 (x-size*.4,y-.02,z+.025),(x+size*.42,y-.02,z-size*.50)],.009,palette,smooth=False)
    elif key=='card':
        mark('card',(x,y,z),size,palette)
        mark('card',(x,y-.028,z),size*.53,art.mauve)
    else:
        mark(key,(x,y,z),size,palette)

def linked_chain(name, curve, count, radius, wire, alloy):
    """Set neighboring links in perpendicular planes on the chain tangent."""
    for i in range(count):
        angle=math.tau*i/count
        center=Vector(curve(angle))
        tangent=(Vector(curve(angle+.01))-Vector(curve(angle-.01))).normalized()
        across=Vector((0,0,1))
        across=(across-tangent*tangent.dot(across)).normalized()
        if i%2==0:
            across=tangent.cross(across)
        loop=art.ring(name,center,radius,wire,alloy,False,(1.22,.73,1),major=12)
        loop.rotation_euler=Matrix((tangent,across,tangent.cross(across))).transposed().to_euler()

def jewelry(parent, entry):
    name,kind,metal,stone,motif=entry
    alloy=material(name+' polished metal',metal,.23,.78)
    accent=material(name+' enamel or stone',stone,.31,.08)
    light=material(name+' bright facets','dfebdc',.25,.08)
    theta=[n*math.tau/10 for n in range(10)]
    if kind=='necklace':
        def form():
            def drape(angle):
                return (.73*math.sin(angle),-.525*math.cos(angle),.875-.38*math.cos(angle))
            linked_chain('Interlocked necklace link',drape,48,.077,.014,alloy)
            art.ring('Pendant jump ring',(0,-.555,.46),.069,.022,alloy,True,major=16)
            rod('Pendant bail',(0,-.556,.464),(0,-.555,.343),.028,alloy)
            if motif=='ribbon':
                art.path('Velvet collar ribbon',[(.72*math.sin(i*math.tau/16),-.53*math.cos(i*math.tau/16),
                    .88-.37*math.cos(i*math.tau/16)) for i in range(16)],.052,accent,loop=True)
            if motif=='locket':
                art.drum('Deep locket body',(0,-.559,.232),.143,.042,alloy,32,True)
                art.drum('Velvet photograph lining',(0,-.586,.232),.113,.010,accent,24,True)
                mark('star',(0,-.598,.237),.078,light)
            else:
                badge(motif,0,-.56,.24,.225,alloy)
            if motif not in ('bat','ribbon','locket'):
                art.gem('Inset faceted centerpiece',(0,-.585,.24),.104,.119,theta,accent,light)
            elif motif=='bat':
                mark('bat',(0,-.585,.24),.172,accent)
            if motif=='compass':
                for s in (-1,1):
                    rod('Compass needle',(0,-.635,.245),(s*.050,-.635,.245+s*.085),.015,alloy)
        parts(parent,(0,0,0),form)
        if motif=='locket':
            pivot=(-.139,-.592,.232)
            lid=attach(parent,pivot,'feature.locket')
            def cover():
                art.drum('Engraved locket lid',(0,-.599,.232),.140,.022,alloy,32,True)
                art.ring('Cloisonne border',(0,-.614,.232),.112,.009,accent,True,major=28)
                art.gem('Raised glass cabochon',(0,-.620,.232),.070,.050,theta,accent,light)
                rod('Hinge barrel',(-.139,-.590,.196),(-.139,-.590,.271),.016,alloy)
            parts(lid,pivot,cover)
    elif kind=='earrings':
        for side in (-1,1):
            anchor=attach(parent,(side*.265,0,0),'ear.'+('L' if side>0 else 'R'))
            def earring():
                if motif=='hoop':
                    art.ring('Hammered open hoop',(0,0,.21),.217,.033,alloy,True,(.82,1,1),major=24)
                else:
                    art.ring('Earring finding',(0,0,.49),.085,.021,alloy,True,major=16)
                    rod('Joined pendant mount',(0,-.022,.302),(0,-.040,.230),.029,alloy)
                    rod('Earring stem',(0,0,.43),(0,0,.30),.023,alloy)
                if motif=='orb':
                    sphere('Pearl drop',(0,-.018,.19),(.102,.080,.112),accent)
                    art.drum('Pearl cap',(0,-.008,.283),.054,.04,alloy,12)
                elif motif!='hoop':
                    badge(motif,0,-.041,.235,.177,alloy)
                    if motif=='petal':
                        for t in range(5):
                            a=t*math.tau/5
                            sphere('Garnet petal',(.084*math.sin(a),-.084,.22+.084*math.cos(a)),(.052,.028,.065),accent,a)
                    else:
                        mark(motif,(0,-.063,.235),.127,accent)
                else:
                    sphere('Soldered onyx setting',(0,-.036,.100),(.074,.057,.076),alloy)
                    art.gem('Onyx mounting',(0,-.066,.125),.067,.079,theta,accent,light)
            parts(anchor,(0,0,0),earring)
    else:
        def bracelet():
            if motif=='link':
                linked_chain('Interlocked bracelet link',lambda a:(.35*math.sin(a),.29*math.cos(a),.12),
                    16,.105,.030,alloy)
            else:
                for z in (.075,.175):
                    art.ring('Forged wrist band',(0,0,z),.315,.027,alloy,False,(1,.87,1),major=28)
                art.ring('Recessed enamel inlay',(0,0,.125),.315,.043,accent,False,(1,.87,1),major=28)
                for i in range(11):
                    a=i*math.tau/11
                    o=sphere('Cast bead',(.319*math.sin(a),.28*math.cos(a),.125),(.025,.027,.034),alloy)
                    o.rotation_euler.z=-a
            box('Soldered bracelet mount',(0,-.268,.133),(.192,.090,.155),alloy,.024)
            bezel=(0,-.301,.133)
            badge(motif,*bezel,.149,alloy)
            if motif not in ('robin','card'):
                art.gem('Inset bracelet stone',(0,-.32,.133),.105,.091,theta,accent,light)
        parts(parent,(0,0,0),bracelet)
        clasp=attach(parent,(0,.270,.123),'feature.clasp')
        def latch():
            box('Cast fold-over clasp',(0,.294,.128),(.131,.081,.085),alloy,.016)
            rod('Inset hinge pin',(-.062,.315,.129),(.062,.315,.129),.011,light)
        parts(clasp,(0,.270,.123),latch)

def toy(parent, entry, plush):
    name,key,primary,secondary,tertiary=entry
    primary=material(name+' main',primary,.92 if plush else .46)
    secondary=material(name+' contrasting trim',secondary,.9 if plush else .58)
    detail=material(name+' accents',tertiary,.9 if plush else .47)
    body_height=.66 if plush else .704
    is_bird=key in ('owl','raven','pigeon','robin') and plush
    ears=key in ('bear','raccoon','ferret','fox','bat','hare','cat','hyena','dragon','batman','batgirl','catwoman')
    cape=key in ('bat','batman','batgirl','robin','magician') or (plush and key=='dragon')
    z_head=(.994 if key=='bear' else 1.02) if plush else 1.105
    shape_key='wide' if key in ('octopus','frog','diver','lobster') else 'tall' if key in ('ferret','tech','guard','magician') else 'round'
    width={'wide':.294,'tall':.171,'round':.222}[shape_key]
    h=.27 if plush else .252

    # The grip sits inside the shoulder seam, where the fingers actually close.
    attach(parent,(-width*.61,-.045,.735 if plush else .793),'grip')
    def body():
        if plush:
            sph=[sphere('Stuffed trunk',(0,.005,body_height),(width,.172,h),None),
                 sphere('Connected lower body',(0,.004,.47),(width*.90,.154,.139),None)]
            art.sculpt('Continuous stuffed trunk',sph,primary,.022,1500)
            sphere('Sewn belly panel',(0,-.144,body_height-.025),(width*.56,.052,h*.68),secondary)
            if key=='bear':
                sphere('Faded patch over worn nap',(-.101,-.171,.602),(.057,.025,.079),detail,-.32)
                for k in range(4):
                    rod('Cross stitch repair',(-.130,-.196,.562+k*.025),(-.078,-.195,.578+k*.023),.005,art.thread)
            if key in ('owl','raven','pigeon','robin'):
                for z in (.57,.627,.685):
                    art.path('Feather embroidery',[(-.085,-.163,z),(-.044,-.185,z-.019),(0,-.198,z-.023),(.044,-.185,z-.019),(.085,-.163,z)],.004,detail)
            else:
                art.path('Curved center stuffing seam',[(0,-.163,.776),(0,-.196,.706),(0,-.194,.620),(0,-.174,.552)],.0039,detail)
            patch_coords=[]
            for i in range(17):
                a=i*math.tau/16
                x=width*.49*math.cos(a)
                dz=h*.59*math.sin(a)
                # Follow the visible ellipsoid patch instead of a flat loop in front of it.
                depth=.052*math.sqrt(max(0,1-(x/(width*.56))**2-(dz/(h*.68))**2))
                patch_coords.append((x,-.144-depth-.001,body_height-.025+dz))
            art.stitches('Seated embroidery',patch_coords,.004,.043,detail)
            art.beam('Continuous neck seam',(0,.006,.809),(0,-.011,.887),.111,.122,primary)
        elif key in ('diver','robot','guard','rescue'):
            box('Beveled armored torso',(0,0,body_height),(width*2,.28,.41),primary,.062)
            box('Inset chest panel',(0,-.15,body_height+.02),(width*1.31,.036,.24),secondary,.017)
            for x in (-.074,0,.074):
                sphere('Raised control stud',(x,-.174,body_height+.025),(.020,.014,.021),detail)
        else:
            sph=[sphere('Jacket upper',(0,0,body_height),(width,.135,.232),None),
                 sphere('Costume waist',(0,0,.542),(width*.79,.122,.141),None)]
            art.sculpt('Sculpted costume torso',sph,primary,.019,1550)
            box('Separate utility belt',(0,-.012,.552),(width*1.57,.252,.055),secondary,.024)
            box('Belt buckle',(0,-.150,.552),(.089,.033,.050),detail,.010)
        if key in ('bat','batman','batgirl','robin'):
            badge('robin' if key=='robin' else 'bat',0,-.183,body_height+.073,.104,detail)
        if key in ('scout','tech','fox','rescue','orderly'):
            rod('Shoulder strap',(-.14,-.12,.82),(.115,-.15,.55),.028,detail)
            box('Satchel pocket',(.16,-.042,.52),(.127,.155,.15),secondary,.029)
        if key in ('diver','tech','rescue'):
            box('Tank harness against back',(0,.124,.66),(.225,.111,.225),art.ink,.024)
            for side in (-1,1):
                art.beam('Rounded back canister',(side*.087,.155,.55),(side*.087,.155,.82),.057,.057,secondary)
        if not plush:
            neckmat=art.bone if key in ('joker','robin','magician','orderly','fox') else secondary
            art.drum('Visible articulated neck',(0,-.008,.90),.079,.183,neckmat,18)
            art.ring('Shaped costume collar',(0,-.008,.860),.094,.021,secondary,False,major=20)
        if cape and plush:
            poly=[(-.10,.84),(-.23,.68),(-.39,.36),(-.26,.41),(-.15,.33),(0,.38),(.19,.31),(.29,.40),(.39,.36),(.19,.68),(.10,.84)]
            patch('Scalloped cape',poly,.151,secondary)
            art.beam('Attached cape yoke',(-.12,.120,.837),(.12,.120,.837),.046,.047,secondary)
            for side in (-1,1):
                art.path('Cape fold',[(side*.07,.166,.80),(side*.13,.167,.61),(side*.22,.166,.39)],.016,detail)
        if key in ('raccoon','ferret','fox','cat','hyena','dragon'):
            art.path('Curled sewn tail',[(0,.105,.48),(.2,.223,.443),(.31,.31,.55),(.34,.29,.67)],.079,primary)
            sphere('Colored tail tip',(.335,.289,.663),(.082,.071,.091),secondary,.6)
    parts(parent,(0,0,0),body)
    if cape and not plush:
        hinge=(0,.126,.827)
        cape_node=attach(parent,hinge,'joint.cape')
        def cape_art():
            patch('Hinged scalloped cape',[(-.11,.85),(-.25,.65),(-.37,.32),(-.22,.37),(0,.29),(.23,.37),(.37,.32),(.22,.65),(.11,.85)],.153,secondary)
            rod('Cape hinge pin',(-.13,.129,.826),(.13,.129,.826),.039,detail)
            for sign in (-1,1):
                art.path('Molded cape creases',[(sign*.071,.170,.800),(sign*.133,.171,.570),(sign*.229,.170,.366)],.013,primary)
        parts(cape_node,hinge,cape_art)
    if not plush:
        stand=attach(parent,(0,0,0),'feature.stand')
        def stand_art():
            art.drum('Display base',(0,0,.021),.253,.044,art.ink,28)
            art.ring('Stamped base edge',(0,0,.027),.245,.009,detail,False,major=24)
        parts(stand,(0,0,0),stand_art)

    head_origin=(0,-.018,.858 if plush else .906)
    head=attach(parent,head_origin,'joint.head')
    def face():
        big=.243 if plush else .177
        if key in ('diver','robot','guard','rescue'):
            if key=='diver':
                sphere('Round copper diving helmet',(0,0,z_head),(.207,.176,.204),primary)
                art.drum('Porthole flange',(0,-.164,z_head),.128,.052,secondary,24,True)
                art.drum('Aqua porthole lens',(0,-.194,z_head),.093,.028,detail,24,True)
                art.ring('Reinforced black gasket',(0,-.213,z_head),.108,.009,art.ink,True,major=24)
                art.path('Painted porthole glint',[(-.063,-.215,z_head+.020),(-.041,-.220,z_head+.058),(-.015,-.221,z_head+.065)],.007,art.thread)
            else:
                box('Profiled protective helmet',(0,0,z_head),(.35,.299,.301),primary,.064)
                box('Inset eye visor',(0,-.156,z_head+.022),(.28,.04,.092),art.ink,.016)
                for x in (-.075,.075):
                    box('Enameled visor insert',(x,-.18,z_head+.021),(.091,.023,.034),detail,.008)
            return
        headmat=primary if plush or key in ('catwoman','fox','batman','batgirl') else art.bone
        skull=[sphere('Sculpted head',(0,-.007,z_head),(big,.168 if plush else .145,big*.92),None)]
        if ears:
            length=.28 if key=='hare' else .09 if key in ('bear','raccoon','hyena') else .152
            for side in (-1,1):
                skull.append(art.beam('Sculpted ear',(side*big*.61,0,z_head+big*.57),
                    (side*big*.92,.017,z_head+big*.76+length),.075 if plush else .040,.063 if plush else .036,None))
        art.sculpt('Single head and ear shell',skull,headmat,.019 if plush else .016,1450)
        if key in ('magician','orderly','scout','skater','joker'):
            if key=='magician':
                art.drum('Silk hat brim',(0,.006,z_head+.12),.228,.045,primary,24)
                art.drum('Silk hat crown',(0,.006,z_head+.218),.159,.174,primary,24)
                art.ring('Hat ribbon',(0,.006,z_head+.160),.154,.020,secondary,False,major=24)
            elif key=='joker':
                sphere('Swept green hair',(0,.032,z_head+.105),(.178,.140,.115),secondary,-.35)
                for x in (-.086,0,.080):
                    art.beam('Sculpted green forelock',(x,.018,z_head+.17),(x-.032,-.110,z_head+.092),.027,.036,secondary)
            else:
                sphere('Distinct uniform cap',(0,.024,z_head+.098),(.174,.147,.101),secondary)
                box('Cap visor',(0,-.13,z_head+.057),(.239,.162,.032),detail,.014)
        if key in ('batman','batgirl','catwoman','robin') and not plush:
            box('Sculpted eye mask',(0,-.131,z_head+.015),(.288,.057,.073),secondary,.026)
            if key!='catwoman':
                sphere('Visible lower face',(0,-.123,z_head-.067),(.11,.05,.061),art.bone)
        if is_bird:
            sphere('Bird beak',(0,-.162,z_head-.052),(.069,.091,.058),detail,.12)
        elif plush:
            sphere('Padded muzzle',(0,-.158,z_head-.075),(big*.57,.054,.070),secondary)
            sphere('Stitched nose',(0,-.210,z_head-.051),(.036,.021,.024),art.ink)
        if key=='fox':
            sphere('Painted fox muzzle',(0,-.144,z_head-.064),(.083,.058,.046),art.bone)
            sphere('Muzzle tip',(0,-.197,z_head-.054),(.027,.021,.021),art.ink)
        for x in (-big*.46,big*.46):
            patched=key in ('raccoon','hyena','owl')
            eye_depth=-.197 if patched else -.171
            if patched:
                sphere('Contrast eye patch',(x,-.149,z_head+.038),(.070,.043,.070),secondary)
            sphere('Glossy fitted eye',(x,eye_depth,z_head+.026),(.028,.019,.030),art.ink)
            sphere('Eye catchlight',(x-.007,eye_depth-.017,z_head+.038),(.008,.005,.008),art.thread)
        if key=='joker':
            art.path('Painted red grin',[(-.081,-.153,z_head-.052),(0,-.167,z_head-.093),(.085,-.153,z_head-.047)],.012,art.brick)
        elif not is_bird:
            art.path('Seamed mouth',[(-.045,-.197,z_head-.105),(0,-.207,z_head-.118),(.047,-.197,z_head-.105)],.006,art.ink)
    parts(head,head_origin,face)

    for side in (-1,1):
        suffix='L' if side>0 else 'R'
        shoulder=(side*width*.83,.0,.771 if plush else .805)
        pose={'skater':(.21,.092),'diver':(.099,-.121),'magician':(.19,-.105),'guard':(.092,.054),'rescue':(.16,-.11),'joker':(.207,-.10),'batman':(.175,-.09)}
        spread,reach=pose.get(key,(.14,-.025)) if not plush else (.185 if is_bird else .14,-.025)
        elbow=(shoulder[0]+side*spread,reach,shoulder[2]-(.115 if not plush and side>0 and key in ('magician','joker','rescue') else .177))
        hand=(elbow[0]+side*.059,-.075,elbow[2]-.108)
        arm=attach(parent,shoulder,'joint.arm.'+suffix)
        forearm=attach(arm,Vector(elbow)-Vector(shoulder),'joint.forearm.'+suffix)
        def upper():
            if plush:
                sphere('Round shoulder seam',shoulder,(.091,.092,.088),primary)
                art.beam('Rounded fabric upper limb',shoulder,elbow,.078,.086,primary)
            else:
                art.beam('Upper sleeve',shoulder,elbow,.064,.068,primary)
                sphere('Action figure hinge cap',elbow,(.058,.052,.058),secondary)
                art.ring('Recessed elbow pin',Vector(elbow)+Vector((0,-.046,0)),.037,.008,detail,True,major=12)
        def lower():
            sphere('Continuous elbow joint',elbow,(.071,.067,.067),primary if plush else secondary)
            art.beam('Padded lower limb' if plush else 'Articulated forearm',elbow,hand,.066,.071,secondary)
            sphere('Stuffed paw' if plush else 'Molded glove',hand,(.074,.066,.076),detail if plush else art.ink)
            if not plush and key=='robin' and side==1:
                rod('Robin extending staff',(hand[0],hand[1]-.03,.25),(hand[0],hand[1]-.03,1.06),.027,detail)
            if not plush and key=='batman' and side==1:
                box('Grapnel casing',(hand[0],hand[1]-.036,hand[2]+.017),(.100,.126,.136),secondary,.021)
        parts(arm,shoulder,upper)
        parts(forearm,elbow,lower)
        hip=(side*.115,.015,.464)
        stance=.175 if key in ('guard','diver','batman','skater') else .132
        knee=(side*(.208 if plush else stance),-.073 if not plush and side>0 and key in ('scout','fox','skater') else -.029,.245)
        foot=(knee[0]+side*.015,-.059,.093)
        thigh=attach(parent,hip,'joint.leg.'+suffix)
        shin=attach(thigh,Vector(knee)-Vector(hip),'joint.shin.'+suffix)
        def leg():
            art.beam('Rounded upper leg',hip,knee,.087 if plush else .071,.078,primary)
            if not plush:
                sphere('Molded knee hinge',knee,(.066,.064,.061),secondary)
        def feet():
            sphere('Continuous knee joint',knee,(.072,.071,.071),primary if plush else secondary)
            art.beam('Stuffed lower leg' if plush else 'Articulated shin',knee,foot,.067,.073,primary)
            sphere('Weighted paw' if plush else 'Molded boot',(foot[0],foot[1]-.019,.080),(.092,.110,.068),detail if plush else art.ink)
            if key=='skater':
                for y in (-.149,.008):
                    for x in (foot[0]-.075,foot[0]+.075):
                        sphere('Skate wheel',(x,y,.034),(.030,.030,.030),secondary)
        parts(thigh,hip,leg)
        parts(shin,knee,feet)
        extra_angles={'octopus':[(-.26,.07),(-.18,.18),(0,.23),(.18,.18),(.26,.07)],
                      'lobster':[(side*.31,.12),(side*.32,.21)]}
        if key in extra_angles and (key!='octopus' or side>0):
            for i,(x,y) in enumerate(extra_angles[key]):
                base=(x*.51,.075,.382)
                curl=attach(parent,base,'joint.flipper.'+suffix+str(i))
                parts(curl,base,lambda: art.path('Soft curled extra limb',
                    [base,(x,y,.20),(x*1.2,y-.043,.11),(x*1.35,y-.13,.16)],.056,primary))
        if is_bird:
            parts(arm,shoulder,lambda: sphere('Folded plush wing',(shoulder[0]*1.34,.049,.65),(.104,.099,.198),primary,side*.55))

def merge(root_item):
    objects=[obj for obj in root_item.children_recursive if obj.type=='MESH']
    buckets={}
    for obj in objects:
        if len(obj.data.materials)==1:
            buckets.setdefault((obj.parent,obj.data.materials[0].name),[]).append(obj)
    for group in buckets.values():
        if len(group)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in group:obj.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        bpy.ops.object.join()

def condition_detail(node,category,index):
    if category=='figure' and index%3==2:
        backing=attach(node,(0,0,0),'condition.box')
        def box_art():
            box('Foil-backed Gotham toy shop card',(0,.265,.672),(.875,.056,1.337),art.ink,.035)
            box('Embossed collector header',(0,.228,1.267),(.767,.023,.105),art.gold,.013)
            for x in (-.414,.414):
                rod('Clear blister flange',(x,.192,.095),(x,.192,1.170),.012,art.silver)
            for z in (.093,1.170):
                rod('Clear blister edge',(-.414,.192,z),(.414,.192,z),.012,art.silver)
        parts(backing,(0,0,0),box_art)
    elif category in ('plush','figure') and index%3==0:
        backing=attach(node,(0,0,0),'condition.repair')
        def marks():
            if category=='plush':
                for n in range(4):
                    rod('Hand-sewn repair stitch',(-.096,-.190,.550+n*.026),(-.055,-.192,.563+n*.026),.004,art.thread)
            else:
                box('Old handwritten-price tag',(.081,-.158,.551),(.061,.008,.035),art.bone,.004)
                for n in range(3):
                    rod('Faded pencil line',(.059,-.164,.545+n*.007),(.095-n*.007,-.164,.545+n*.007),.002,art.ink)
        parts(backing,(0,0,0),marks)

def export():
    catalog=[]
    for page in range(5):
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        display=[]
        for category,entries in [('jewelry',JEWELRY),('plush',PLUSH),('figure',FIGURES)]:
            for index in range(page*3,page*3+3):
                entry=entries[index]
                key=category+'-'+str(index+1)
                node=attach(None,(0,0,0),'prop-'+key)
                if category=='jewelry':
                    jewelry(node,entry)
                else:
                    toy(node,entry,category=='plush')
                condition_detail(node,category,index)
                merge(node)
                scale=.34 if category=='plush' else .225
                if category=='jewelry':
                    scale={'necklace':.205,'earrings':.066,'bracelet':.115}[entry[1]]
                node.scale=(scale,)*3
                display.append(dict(id=key,name=entry[0],kind=category,slot=entry[1] if category=='jewelry' else None,batman=index>=10,condition=('Boxed' if category=='figure' and index in (2,8,14) else 'Repaired' if category=='plush' and index%3==0 else 'Play-worn' if category=='figure' and index%3==0 else 'Loose')))
        with tempfile.TemporaryDirectory() as tmp:
            glb=Path(tmp)/'page.glb'
            bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_texcoords=False,export_apply=True)
            compressed=gzip.compress(glb.read_bytes(),compresslevel=9,mtime=0)
        path=f'assets/interactive-loot/set-{page+1}.glb.gz'
        (root/path).write_bytes(compressed)
        catalog.append(dict(path=path,items=display))
        print(f'Exported gallery set {page+1}, {len(compressed):,} bytes',flush=True)
    (root/'interactive-loot-catalog.js').write_text('const INTERACTIVE_LOOT_CATALOG = '+json.dumps(catalog,indent=2)+';\n')
if __name__=='__main__':
    export()
