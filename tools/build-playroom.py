"""Build the original Test Island playroom toys and their moving part pivots."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('art',Path(__file__).with_name('sculpt-loot-showcase.py'))
art=importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
TAU=math.tau

# Names, shape, action, finish, accent, optional behavior data.
SETS=[
    ('Bounce and roll',[
        ('Foundry Superball','ball','bounce','c44451','ffc85b',.83),
        ('Harbor Foam Ball','ball','bounce','2e647a','eee3b6',.43),
        ('Gotham Moon Ball','ball','bounce','7985ad','e6ca8f',.66),
        ('Burnside Soapbox','car','windcar','a94c4a','eed69d',2.85),
        ('Port Authority Pickup','truck','push','527770','f5ce84',2.70),
        ('Mini Batmobile','batcar','push','353747','c8a562',4.75),
        ('Joker Chattering Teeth','teeth','chatter','a5425d','e7d7ae',0),
        ('Gotham Water Blaster','water','water','397b95','ff913d',0),
    ]),
    ('Street fair',[
        ('Foundry Tin Penguin','penguin','waddle','575c68','e4a458',0),
        ('Bristol Spinning Top','top','spin','5e5091','dfb765',0),
        ('Park Row Yo-Yo','yoyo','yo','9d5541','e4ac76',0),
        ('Midway Jack-in-the-Box','jack','pop','537d76','dda253',0),
        ('Old Gotham Music Box','music','music','534053','d3b272',0),
        ('Clocktower Snow Globe','globe','snow','385160','d6e4dc',0),
        ('Robinson Park Pinwheel','pinwheel','wind','bc644b','73a6a4',0),
        ('Foundry Brass Gyroscope','gyro','gyro','b98255','6c7098',0),
    ]),
    ('Boardwalk and gadgets',[
        ('Burnside Kaleidoscope','scope','color','654d71','e3ab7d',0),
        ('Gotham Penny Bank','bank','coin','426b66','e0b967',0),
        ('Laughing Pier Bubble Wand','bubble','bubbles','8d4b72','e6a977',0),
        ('Gotham Pocket Radio','radio','radio','527575','ddac71',0),
        ('Foundry Parade Drum','drum','drum','a14d45','e8bc79',0),
        ('Laughing Pier Ferris Wheel','wheel','wheel','526e99','e0a478',0),
        ('Bat-Signal Night Light','signal','signal','373b52','f1cd6e',0),
        ('Robin Wind-up Songbird','bird','chirp','965044','dcbd69',0),
    ]),
    ('Gotham rogues',[
        ('Catwoman Spring Kitten','cat','spring','574765','b3a4c8',0),
        ('Riddler Puzzle Cube','cube','twist','497958','e1ce70',0),
        ('Penguin Umbrella Spinner','umbrella','umbrella','403d63','bc99bf',0),
        ('Mr. Freeze Snow Dome','ice','frost','406b89','bfe4eb',0),
        ('Batgirl Decoder Wheel','decoder','decode','67508d','ddba78',0),
        ('Harley Boardwalk Carousel','carousel','carousel','a74762','475577',0),
    ]),
]
BATMAN={'batcar','teeth','signal','bird','cat','cube','umbrella','ice','decoder','carousel'}
# Palm contacts are authored in mesh space so scale and rotation keep the hand on the toy.
GRIPS={
    'car':(-.168,.112,.205),'truck':(-.173,-.108,.245),'batcar':(-.173,-.099,.214),
    'teeth':(-.177,.069,.099),'penguin':(-.083,.018,.257),'top':(0,0,.275),
    'yoyo':(-.097,-.009,.208),'jack':(-.183,.088,.201),'music':(-.185,.090,.196),
    'globe':(-.178,.064,.077),'pinwheel':(0,0,.210),'gyro':(-.164,.026,.084),
    'scope':(0,.020,.098),'bank':(-.174,.070,.170),'bubble':(0,0,.168),
    'radio':(-.192,.061,.190),'drum':(-.164,.014,.160),'wheel':(-.165,.025,.080),
    'signal':(-.188,.052,.199),'bird':(-.088,.024,.253),'cat':(-.165,.083,.071),
    'cube':(-.114,.016,.165),'umbrella':(0,0,.147),'ice':(-.176,.067,.072),
    'decoder':(-.181,.026,.080),'carousel':(-.179,.073,.080),
}

def aged_enamel(name,color):
    rgb=[int(color[i:i+2],16) for i in (0,2,4)]
    return art.material(name,'{:02x}{:02x}{:02x}'.format(*[round(v*.74+[17,15,18][i]) for i,v in enumerate(rgb)]),.58,.21)

def antique_trim(name,color):
    rgb=[int(color[i:i+2],16) for i in (0,2,4)]
    return art.material(name,'{:02x}{:02x}{:02x}'.format(*[round(v*.77+[31,24,14][i]) for i,v in enumerate(rgb)]),.38,.50)

def sphere(name,pos,size,mat,segments=20):
    return art.ell(name,pos,size,mat,segments=segments)
def block(name,pos,size,mat,r=.025):
    return art.block(name,pos,size,mat,r)
def cyl(name,pos,r,h,mat,face=False,n=24):
    return art.drum(name,pos,r,h,mat,n,face)
def beam(name,a,b,r,mat):
    return art.path(name,[a,b],r,mat,smooth=False)
def curve(name,points,r,mat,loop=False):
    return art.path(name,points,r,mat,loop)
def plate(name,outline,y,depth,mat):
    return art.shape(name,outline,y,depth,mat,.012)

def empty(name,parent,position=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=position
    return obj

def make(parent,group,offset,draw):
    before=set(bpy.context.scene.objects)
    mount=empty(group,parent,offset) if group else parent
    draw()
    for child in set(bpy.context.scene.objects)-before:
        if child.type=='MESH':
            child.parent=mount
            child.location-=Vector(offset)
    return mount

def spoke(center,r,mat,n=8):
    x,y,z=center
    for k in range(n):
        a=k*TAU/n
        beam('Rounded spoke',(x,y,z),(x+r*math.cos(a),y,z+r*math.sin(a)),.014,mat)

def bat(cx,z,w,y,mat):
    bases=[(-1,.25),(-.58,.1),(-.26,.33),(-.20,.54),(0,.36),(.20,.54),(.26,.33),(.58,.1),(1,.25),(.71,-.18),(.36,-.15),(0,-.50),(-.36,-.15),(-.71,-.18)]
    plate('Cast bat motif',[(cx+x*w,z+dz*w) for x,dz in bases],y,.028,mat)

def ball(parent,key,paint,trim,variant):
    r=.24
    def draw():
        sphere('Molded rubber body',(0,0,r),(r,r,r),paint,28)
        if variant>.78:
            for axis in (0,1):
                ring=art.ring('Raised soft rubber seam',(0,0,r),.235,.012,trim,False,major=32)
                ring.rotation_euler.x=axis*math.pi/2
        elif variant<.5:
            art.ring('Recessed contrast equator',(0,0,r),.234,.014,trim,False,major=30)
            for x in (-.092,.092):
                sphere('Inset stitched patch',(x,-.207,.283),(.071,.042,.063),trim,16)
        else:
            for points in [(0,-.220,.315),(.155,-.156,.234),(-.124,-.145,.134),(-.146,.121,.310),(.11,.15,.36)]:
                sphere('Textured impact crater',points,(.062,.057,.052),trim,16)
    make(parent,'toy-spin',(0,0,r),draw)

def car(parent,key,paint,trim):
    dark=art.ink
    def chassis():
        block('Rounded die-cast body',(0,0,.168),(.39,.78,.17),paint,.056)
        block('Cast metal axle housing',(0,0,.100),(.33,.63,.083),art.black,.028)
        for side in (-1,1):
            block('Riveted side rocker panel',(side*.183,-.001,.130),(.024,.465,.052),art.black,.010)
            for y in (-.142,.151):
                sphere('Pressed side rivet',(side*.194,y,.139),(.010,.013,.009),trim,12)
        for x in (-.128,.128):
            block('Inset ruby tail light',(x,.391,.162),(.068,.023,.039),art.red,.012)
        if key=='batcar':
            block('Smoked swept cockpit',(0,-.068,.267),(.239,.305,.134),dark,.041)
            for side in (-1,1):
                plate('Swept rear fin',[(side*.095,.224),(side*.228,.222),(side*.225,.380),(side*.148,.279)],.32,.076,paint)
                block('Amber headlight',(side*.124,-.387,.17),(.079,.018,.047),trim,.013)
            cyl('Rear exhaust crown',(0,.405,.17),.076,.038,trim,True,18)
        elif key=='truck':
            block('Rounded cab',(0,-.139,.276),(.34,.275,.186),paint,.045)
            block('Wraparound windscreen',(0,-.261,.291),(.272,.039,.089),art.glass,.017)
            block('Inset ribbed cargo bed',(0,.219,.237),(.30,.31,.045),dark,.017)
            for side in (-1,1):
                block('Bed side panel',(side*.156,.221,.272),(.050,.328,.091),paint,.018)
        else:
            block('Molded bubble cockpit',(0,.036,.228),(.231,.22,.108),art.glass,.043)
            block('Nose racing stripe',(0,-.226,.252),(.081,.239,.014),trim,.005)
            for side in (-1,1): cyl('Front running light',(side*.115,-.39,.167),.031,.033,trim,True,16)
        for side in (-1,1):
            block('Folded steel bumper',(0,side*.390,.126),(.36,.045,.061),trim,.018)
    make(parent,None,(0,0,0),chassis)
    if key=='car':
        pivot=(.214,.153,.197)
        def winding_key():
            beam('Wind-up shaft',(.186,.153,.197),(.266,.153,.197),.015,trim)
            for y in (.121,.185):
                loop=art.ring('Key finger loop',(.267,y,.197),.036,.010,trim,True,major=18)
                loop.rotation_euler.z=math.pi/2
        make(parent,'toy-key',pivot,winding_key)

    for i,(x,y) in enumerate([(x,y) for x in (-.207,.207) for y in (-.242,.247)]):
        def wheel():
            tire=cyl('Rubber tire',(x,y,.09),.093,.077,dark,n=24)
            tire.rotation_euler.y=math.pi/2
            hub=cyl('Pressed alloy hub',(x+math.copysign(.039,x),y,.09),.061,.019,trim,n=20)
            hub.rotation_euler.y=math.pi/2
            for a in range(5):
                q=a*TAU/5
                sphere('Hub lug',(x+math.copysign(.05,x),y+.039*math.sin(q),.09+.039*math.cos(q)),(.012,.011,.011),art.silver,12)
        make(parent,'toy-wheel-'+str(i),(x,y,.09),wheel)

def model(parent,shape,main,trim,action,param):
    dark,metal,white,glass=art.ink,art.gold,art.cream,art.glass
    if shape=='ball':
        ball(parent,shape,main,trim,param)
        empty('grip',parent,(0,.224,.26))
        return
    if shape in ('car','truck','batcar'):
        car(parent,shape,main,trim)
        return
    phase='toy-spin'
    def base():
        if shape in ('jack','music','signal','bank','radio','teeth','carousel'):
            if shape in ('carousel','teeth'):
                cyl('Stable molded base',(0,0,.075),.239,.13,main)
                cyl('Inset base trim',(0,0,.132),.215,.036,trim)
            else:
                block('Rounded fitted housing',(0,0,.147),(.444,.337,.265),main,.049)
                block('Inset bottom skirting',(0,0,.047),(.43,.327,.045),trim,.015)
                for side in (-1,1):
                    sphere('Rounded foot',(side*.144,-.099,.021),(.043,.046,.023),dark)
        if shape in ('jack','music','signal','bank','radio'):
            for side in (-1,1):
                block('Beveled cast corner guard',(side*.195,-.147,.161),(.042,.031,.176),art.black,.012)
                for z in (.102,.218):
                    sphere('Brass flush rivet',(side*.194,-.167,z),(.010,.008,.010),trim,12)
        elif shape in ('globe','ice','wheel','gyro','spring','cat','decoder'):
            cyl('Turned display base',(0,0,.049),.232,.095,main)
            cyl('Beveled metal edge',(0,0,.095),.210,.029,trim)
        if shape=='jack':
            art.ring('Box latch',(0,-.172,.237),.041,.010,metal,True,major=18)
            cyl('Dark box opening',(0,0,.265),.126,.020,dark)
            cyl('Rear hinge barrel',(0,.156,.286),.025,.263,metal,n=20).rotation_euler.y=math.pi/2
        if shape=='music':
            for x in (-.110,0,.110):
                cyl('Tuned brass plug',(x,-.175,.18),.029,.019,trim,True,18)
        if shape=='signal':
            for x in (-.14,.14):
                beam('Riveted projector yoke',(x,0,.21),(x,0,.378),.027,metal)
        if shape=='teeth':
            gum=art.material('Joker bubblegum pink jaw','b94b69',.59)
            curve('Continuous pink lower gum arc',[(-.175,.074,.161),(-.161,-.049,.161),(-.112,-.129,.161),(0,-.156,.161),(.112,-.129,.161),(.161,-.049,.161),(.175,.074,.161)],.037,gum)
            block('Deep dark inner mouth',(0,.015,.155),(.30,.252,.024),dark,.011)
            for j,x in enumerate((-.146,-.100,-.051,0,.051,.100,.146)):
                y=-.155+(abs(x)/.15)**1.8*.076
                width=.039 if j in (0,6) else .043
                tooth=block('Separate lower enamel tooth',(x,y,.204),(width,.059,.055),white,.012)
                tooth.rotation_euler.z=-x*.9
            for x in (-.145,.145):
                block('Attached rear hinge bracket',(x,.095,.239),(.047,.068,.176),gum,.018)
            beam('Winding key shaft',(.189,0,.085),(.289,0,.085),.016,metal)
            for y in (-.040,.040):
                key=art.ring('Brass wind-up key finger loop',(.287,y,.085),.038,.009,metal,True,major=18)
                key.rotation_euler.z=math.pi/2
        if shape=='bank':
            block('Coin slot',(0,0,.284),(.126,.02,.012),dark,.004)
            cyl('Front bank lock',(0,-.176,.169),.053,.020,trim,True,20)
        if shape=='radio':
            block('Recessed tuner face',(0,-.177,.203),(.345,.027,.067),dark,.015)
            for x in (-.12,-.087,-.054,-.021,.012,.045,.078,.111):
                beam('Dial tick',(x,-.197,.194),(x,-.197,.215),.003,trim)
            for z in (.102,.134,.161):
                beam('Embossed speaker slot',(-.132,-.178,z),(.036,-.178,z),.005,dark)
            beam('Telescoping antenna',(.132,.094,.266),(.183,.10,.476),.011,metal)
        if shape in ('wheel','gyro'):
            for x in (-.14,.14):
                beam('Riveted stand leg',(x,.04,.096),(0,.042,.411),.028,main)
        if shape=='drum':
            cyl('Painted drum shell',(0,0,.136),.194,.234,main)
            for z in (.036,.249):
                art.ring('Rolled chrome rim',(0,0,z),.192,.017,trim,False,major=30)
            cyl('Tensioned drum skin',(0,0,.253),.184,.019,white)
            for i in range(10):
                a=i*TAU/10
                beam('Tension lug',(.194*math.cos(a),.194*math.sin(a),.046),(.194*math.cos(a),.194*math.sin(a),.241),.010,trim)
        if shape=='pinwheel':
            cyl('Molded pinwheel foot',(0,0,.025),.099,.05,main)
            beam('Painted dowel',(0,0,.05),(0,0,.416),.019,trim)
        if shape=='bubble':
            cyl('Art Deco purple reservoir',(0,0,.126),.091,.241,main,n=20)
            cyl('Knurled antique brass bottle cap',(0,0,.250),.097,.044,trim,n=20)
            for dz in (.028,.193):
                art.ring('Inset brass fillet',(0,0,dz),.088,.008,trim,False,major=22)
            for side in (-1,1):
                curve('Pier chrome grip rib',[(side*.054,-.069,.067),(side*.064,-.069,.118),(side*.054,-.069,.185)],.007,trim)
            beam('Twisted copper wand shaft',(0,0,.254),(0,0,.411),.021,trim)
            art.ring('Scalloped outer bubble hoop',(0,0,.475),.074,.011,trim,True,major=30)
            art.ring('Midnight enamel bubble hoop',(0,-.002,.475),.060,.007,main,True,major=28)
            for t in range(8):
                a=t*TAU/8
                sphere('Small lamp-like brass bead',(.074*math.cos(a),-.008,.475+.074*math.sin(a)),(.012,.009,.011),trim,12)
    make(parent,None,(0,0,0),base)
    if shape=='bubble':empty('toy-nozzle',parent,(0,-.013,.475))

    if shape in ('penguin','bird','cat'):
        pivot=(0,0,.14 if shape=='cat' else .04)
        def animal():
            z=pivot[2]
            parts=[sphere('Continuous body',(0,0,z+.18),(.147,.115,.17),None),
                   sphere('Molded head',(0,-.024,z+.353),(.131,.116,.123),None)]
            if shape=='cat':
                for s in (-1,1):
                    parts.append(art.beam('Pointed ear',(s*.078,.006,z+.403),(s*.11,.001,z+.493),.049,.038,None))
            art.sculpt('Continuous painted tin shell',parts,main,.019,1750)
            sphere('Inset bib',(0,-.105,z+.173),(.096,.030,.128),white)
            for s in (-1,1):
                if shape=='cat':
                    curve('Painted cheek whisker',[(s*.043,-.173,z+.332),(s*.077,-.153,z+.332),(s*.104,-.128,z+.343)],.006,trim)
                sphere('Black inset eye',(s*.050,-.132,z+.373),(.024,.016,.024),dark,14)
                sphere('Stamped foot',(s*.074,-.024,z+.034),(.059,.075,.035),trim)
                if shape!='cat':sphere('Painted wing',(s*.128,.016,z+.191),(.047,.074,.122),main,16)
            sphere('Shaped beak or muzzle',(0,-.146,z+.327),(.055,.053,.042),trim)
            if shape=='cat':
                curve('Joined curled tail',[(0,.080,z+.096),(.095,.151,z+.12),(.174,.165,z+.22),(.161,.142,z+.28)],.029,main)
        make(parent,'toy-animal',pivot,animal)
    elif shape in ('top','gyro','wheel','pinwheel','decoder','carousel','umbrella'):
        z={'top':.16,'gyro':.414,'wheel':.418,'pinwheel':.416,'decoder':.13,'carousel':.159,'umbrella':.277}[shape]
        def spinning():
            if shape=='top':
                cyl('Turned enamel spinning disk',(0,0,.172),.211,.102,main)
                art.ring('Brass flywheel edge',(0,0,.178),.196,.023,trim,False,major=30)
                beam('Axle grip',(0,0,.212),(0,0,.325),.030,trim)
                sphere('Steel point',(0,0,.075),(.056,.056,.075),metal)
            elif shape=='gyro':
                art.ring('Full outer gimbal',(0,0,z),.225,.019,trim,True,major=30)
                art.ring('Offset inner gimbal',(0,0,z),.174,.017,main,False,major=28)
                cyl('Heavy brass flywheel',(0,0,z),.104,.058,trim,True)
                beam('Shaft across gimbals',(-.224,0,z),(.224,0,z),.014,metal)
            elif shape=='wheel':
                art.ring('Riveted Ferris wheel rim',(0,-.02,z),.26,.020,trim,True,major=32)
                spoke((0,-.02,z),.249,main)
                cyl('Hinged center hub',(0,-.023,z),.052,.083,metal,True)
                for i in range(8):
                    a=i*TAU/8
                    x,seat_z=.249*math.cos(a),z+.249*math.sin(a)
                    sphere('Gondola pivot pin',(x,-.049,seat_z),(.031,.032,.027),metal,14)
            elif shape=='pinwheel':
                for i in range(5):
                    a=i*TAU/5
                    points=[]
                    for dx,dz in [(0,0),(.095,-.039),(.217,-.008),(.119,.139),(.032,.093)]:
                        points.append((math.cos(a)*dx-math.sin(a)*dz,z+math.sin(a)*dx+math.cos(a)*dz))
                    plate('Folded pinwheel sail',points,-.015,.033,trim if i%2 else main)
                cyl('Polished pin cap',(0,-.046,z),.047,.026,metal,True)
            elif shape=='decoder':
                for dz,r,mat in ((0,.203,trim),(.023,.167,main),(.045,.103,dark)):
                    cyl('Stacked decoder disc',(0,0,z+dz),r,.027,mat,n=30)
                for i in range(12):
                    a=i*TAU/12
                    beam('Index mark',(.133*math.sin(a),.133*math.cos(a),z+.043),(.179*math.sin(a),.179*math.cos(a),z+.033),.006,white)
            elif shape=='umbrella':
                beam('Umbrella shaft',(0,0,.01),(0,0,.401),.024,metal)
                sphere('Continuous bell canopy',(0,0,z+.027),(.236,.236,.099),main)
                for i in range(8):
                    a=i*TAU/8
                    curve('Sewn exposed rib',[(0,0,z+.125),(.134*math.cos(a),.134*math.sin(a),z+.100),(.231*math.cos(a),.231*math.sin(a),z+.020)],.008,trim)
            else:
                cyl('Carousel turntable',(0,0,z),.212,.042,trim)
                beam('Center column',(0,0,z),(0,0,.49),.025,metal)
                sphere('Sculpted striped roof',(0,0,.477),(.222,.222,.065),main)
                for i in range(4):
                    a=i*TAU/4
                    x,y=.146*math.sin(a),.146*math.cos(a)
                    beam('Brass ride pole',(x,y,z+.012),(x,y,.439),.013,trim)
                    sphere('Two-tone ride seat',(x,y,.270),(.056,.076,.045),white if i%2 else main)
        rotor=make(parent,phase,(0,0,z),spinning)
        if shape=='wheel':
            for i in range(8):
                a=i*TAU/8
                x,seat_z=.249*math.cos(a),z+.249*math.sin(a)
                seat=make(rotor,'toy-seat-'+str(i),(x,-.06,seat_z),
                    lambda: (
                        beam('Hanging gondola arm',(x,-.051,seat_z),(x,-.07,seat_z-.063),.012,art.black),
                        block('Beveled gondola',(x,-.071,seat_z-.079),(.078,.089,.061),main,.018),
                        block('Gondola seat insert',(x,-.103,seat_z-.072),(.060,.025,.026),trim,.009)))
                seat.location-=Vector((0,0,z))
    elif shape in ('jack','music','signal','bank','radio','teeth'):
        z={'jack':.28,'music':.28,'signal':.369,'bank':.29,'radio':.184,'teeth':.147}[shape]
        def moving():
            if shape=='jack':
                curve('Coiled clown spring',[(.061*math.cos(i*.8),.061*math.sin(i*.8),z-.204+i*.0061) for i in range(35)],.012,metal)
                sphere('Enamel clown head',(0,-.014,z+.155),(.078,.067,.078),white)
                sphere('Clown nose',(0,-.077,z+.146),(.027,.024,.025),main)
                for x in (-.031,.031):
                    sphere('Clown painted eye',(x,-.073,z+.177),(.012,.011,.013),dark,14)
                curve('Clown painted smile',[(-.036,-.070,z+.125),(0,-.078,z+.116),(.036,-.070,z+.125)],.007,main)
                sphere('Ruffled clown hat',(0,-.005,z+.219),(.055,.052,.036),main,16)
                sphere('Hat tassel',(0,-.009,z+.253),(.024,.024,.028),trim,14)
            elif shape=='music':
                block('Beveled rotating music stand',(0,0,z+.024),(.36,.27,.05),trim,.020)
                cyl('Rotating music figure base',(0,0,z+.061),.105,.041,main)
                beam('Standing musician',(0,0,z+.102),(0,0,z+.215),.034,white)
                sphere('Painted musician head',(0,0,z+.251),(.042,.039,.046),trim)
                beam('Brass horn',(-.055,-.037,z+.175),(.083,-.072,z+.201),.024,metal)
            elif shape=='signal':
                cyl('Riveted signal housing',(0,0,z),.148,.128,main,True,28)
                cyl('Recessed amber lens',(0,-.069,z),.127,.026,trim,True,30)
                art.ring('Projector grille surround',(0,-.08,z),.139,.013,metal,True,major=28)
                bat(0,z,.109,-.085,dark)
            elif shape=='bank':
                cyl('Visible penny',(0,0,z+.052),.061,.015,trim,True,20)
            elif shape=='radio':
                cyl('Knurled volume dial',(.127,-.196,z-.018),.041,.031,trim,True,20)
            else:
                gum=art.material('Joker bubblegum pink jaw','b94b69',.59)
                curve('Continuous pink upper gum arc',[(-.175,.092,.323),(-.161,-.049,.323),(-.112,-.129,.323),(0,-.156,.323),(.112,-.129,.323),(.161,-.049,.323),(.175,.092,.323)],.034,gum)
                block('Curved molded palate',(0,-.016,.326),(.31,.258,.034),gum,.016)
                for j,x in enumerate((-.146,-.100,-.051,0,.051,.100,.146)):
                    y=-.158+(abs(x)/.15)**1.8*.073
                    height=.081 if j in (2,3,4) else .067
                    tooth=block('Separate upper enamel tooth',(x,y,.308-height*.33),(.043,.064,height),white,.013)
                    tooth.rotation_euler.z=-x*.9

        make(parent,'toy-action', (0,.095,.311) if shape=='teeth' else (0,0,z),moving)
        if shape=='jack':
            make(parent,'toy-lid',(0,.156,z),lambda: block('Hinged matching box lid',(0,.016,z+.017),(.45,.336,.047),trim,.023))
    elif shape in ('globe','ice'):
        z=.30
        def snow_scene():
            # Open metal meridians preserve the view of the miniature through the globe.
            for a in range(3):
                hoop=art.ring('Globe glass-edge meridian',(0,0,z),.181,.009,glass,True,major=36)
                hoop.rotation_euler.z=a*math.pi/3
            cyl('Snow diorama floor',(0,0,.126),.153,.039,white)
            if shape=='globe':
                block('Clock tower silhouette',(0,0,.239),(.103,.109,.194),main,.021)
                for x in (-.070,.070):
                    block('Snow-capped row house',(x,.043,.179),(.053,.070,.085),trim,.012)
                    sphere('Drift on row house',(x,.043,.222),(.034,.035,.013),white,12)
                    block('Miniature warm window',(x,.004,.185),(.021,.008,.029),metal,.005)
                cyl('Round tower clock',(0,-.064,.263),.033,.020,trim,True,18)
                sphere('Snowed-in roof',(0,0,.343),(.078,.075,.046),white)
            else:
                for x,y,dz in [(-.071,.031,.156),(.006,0,.204),(.077,-.018,.138)]:
                    v=sphere('Faceted ice cluster',(x,y,.141+dz/2),(.041,.050,dz/2),trim,8)
                    v.rotation_euler.y=x*4
        make(parent,'toy-action',(0,0,z),snow_scene)
        def dome():
            shell=art.material('Smoked clear globe glass','b5daed',.18,.06)
            shader=shell.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Alpha'].default_value=.16
            sphere('Clear glass shell',(0,0,z),(.182,.182,.182),shell,30)
            art.ring('Machined base ferrule',(0,0,.129),.151,.017,trim,False,major=30)
            for i in range(12):
                a=i*TAU/12
                cyl('Engraved base rivet',(.197*math.cos(a),.197*math.sin(a),.086),.009,.014,trim,n=10)
        make(parent,None,(0,0,0),dome)
    elif shape=='scope':
        def tube():
            cyl('Knurled color scope',(0,0,.10),.094,.430,main,True,28)
            for y in (-.210,-.135,.145,.209):
                art.ring('Beaded grip ring',(0,y,.10),.092,.014,trim,True,major=23)
            cyl('Colored scope glass',(0,-.229,.10),.073,.019,glass,True)
        make(parent,'toy-spin',(0,0,.10),tube)
    elif shape=='yoyo':
        def disk():
            for y in (-.068,.068):
                cyl('Turned wooden yo-yo cup',(0,y,.146),.144,.103,main,True,28)
                art.ring('Engraved brass rim',(0,y*1.58,.146),.120,.008,trim,True,major=28)
            cyl('Visible axle',(0,0,.146),.054,.092,trim,True,20)
            curve('Wound cotton string',[(.058*math.cos(i*.65),i*.002-.033,.146+.058*math.sin(i*.65)) for i in range(26)],.006,white)
        make(parent,'toy-spin',(0,0,.146),disk)
    elif shape=='cube':
        for layer in range(3):
            z=.054+layer*.108
            def layer_art():
                for x in (-.108,0,.108):
                    for y in (-.108,0,.108):
                        block('Inset puzzle tile',(x,y,z),(.101,.101,.101),main if (x==0 and y==0) or layer==1 else trim,.011)
            make(parent,'toy-layer-'+str(layer),(0,0,z),layer_art)

def merge(item):
    groups={}
    for obj in item.children_recursive:
        if obj.type=='MESH' and len(obj.data.materials)==1:
            groups.setdefault((obj.parent,obj.data.materials[0].name),[]).append(obj)
    for group in groups.values():
        if len(group)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in group:obj.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        bpy.ops.object.join()

def run(only=None):
    all_sets=[]
    count=0
    for page,(title,entries) in enumerate(SETS,1):
        if only is not None and page!=only:
            count+=len(entries)
            continue
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        items=[]
        for name,shape,action,color,accent,parameter in entries:
            count+=1
            is_bat=shape in BATMAN
            item_id='toy-'+str(count)
            items.append(dict(id=item_id,name=name,kind='toy',shape=shape,action=action,batman=is_bat,tuning=parameter))
            if shape=='water':continue
            a=aged_enamel(name+' aged enamel',color)
            b=antique_trim(name+' antique hardware',accent)
            parent=empty('prop-'+item_id,None)
            model(parent,shape,a,b,action,parameter)
            if shape in ('jack','radio','bank','drum','signal','wheel','globe','ice','cat','cube','carousel','decoder','music'):
                y={'radio':-.176,'bank':-.184,'jack':-.188,'cube':-.156}.get(shape,-.211)
                z={'wheel':.054,'globe':.061,'ice':.061,'cat':.061,'carousel':.05,'decoder':.052}.get(shape,.099)
                def maker_mark():
                    block('Stamped Gotham maker plate',(0,y,z),(.125,.012,.038),b,.006)
                    for x in (-.040,0,.040):
                        block('Inset maker plate glyph',(x,y-.008,z),(.016,.005,.017),art.ink,.002)
                make(parent,None,(0,0,0),maker_mark)
            if shape!='ball':
                empty('grip',parent,GRIPS[shape])
            merge(parent)
            parent.scale=(.83,)*3 if shape=='ball' else (.82,)*3
        relative=f'assets/playroom/set-{page}.glb.gz'
        with tempfile.TemporaryDirectory() as scratch:
            glb=Path(scratch)/'set.glb'
            bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_texcoords=False,export_apply=True)
            (ROOT/relative).write_bytes(gzip.compress(glb.read_bytes(),compresslevel=9,mtime=0))
        all_sets.append(dict(title=title,path=relative,items=items))
        print(f'Playroom set {page} exported',flush=True)
    if only is not None:return
    assert count==30 and sum(item['batman'] for group in all_sets for item in group['items'])==10
    (ROOT/'playroom-catalog.js').write_text('const PLAYROOM_CATALOG = '+json.dumps(all_sets,indent=2)+';\n')
if __name__=='__main__':
    import sys
    run(int(sys.argv[-1]) if '--' in sys.argv else None)

