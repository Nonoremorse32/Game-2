"""Author Gotham electronics in Blender, including screen surfaces and moving parts."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('prop_art', Path(__file__).with_name('sculpt-loot-showcase.py'))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
catalog = json.loads((ROOT/'electronics-catalog.js').read_text().split(' = ', 1)[1].strip().rstrip(';'))


def empty(name, parent=None, position=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent, obj.location = parent, position
    return obj


def make(entry):
    w,h,d = entry['size']
    form,style = entry['form'],entry['style']
    root = empty('prop-'+entry['id'])
    parent = root
    main = art.material(entry['name']+' enamel',entry['color'][1:],.54,.18)
    trim = art.material(entry['name']+' hardware',entry['accent'][1:],.35,.39)
    ink = art.material('Charcoal Bakelite','25282e',.60)
    bone = art.material('Warmed ivory ceramic','e1cfac',.43)
    amber = art.material('Amber pilot light','f4b14e',.31)
    glass = art.material('Smoked glass and polycarbonate','253947',.24,.20)
    steel = art.material('Brushed machine steel','a5a4a4',.29,.55)
    jade = art.material('Gotham oxidized blue-green','548675',.46,.26)
    bread = art.material('Toasted bread crust','a7663c',.80)
    mica = art.material('Champagne mica','c39f6c',.46,.41)

    def put(obj):
        obj.parent = parent
        return obj

    def box(name,x,y,z,a,b,c,m=main,r=.012):
        return put(art.block(name,(x,y,z),(a,b,c),m,min(r,a*.36,b*.36,c*.36)))

    def cyl(name,x,y,z,r,t,m=trim,axis='z',n=24):
        obj=put(art.drum(name,(x,y,z),r,t,m,vertices=n,face=axis=='y'))
        if axis=='x':obj.rotation_euler.y=math.pi/2
        return obj

    def wire(name,pts,r,m=trim):
        return put(art.path(name,pts,r,m,smooth=False))

    def ball(name,x,y,z,a,b,c,m=trim):
        return put(art.ell(name,(x,y,z),(a,b,c),m,segments=12))

    def grip(x,y,z):
        empty('grip',root,(x,y,z))

    def screen(x,y,z,width,height,flat=False):
        verts=[(x-width/2,y-height/2,z),(x+width/2,y-height/2,z),(x+width/2,y+height/2,z),(x-width/2,y+height/2,z)] if flat else [
            (x-width/2,y,z-height/2),(x+width/2,y,z-height/2),(x+width/2,y,z+height/2),(x-width/2,y,z+height/2)]
        data=bpy.data.meshes.new('Screen UV')
        data.from_pydata(verts,[],[(0,1,2,3)])
        uv=data.uv_layers.new()
        for i,p in enumerate(((0,0),(1,0),(1,1),(0,1))):uv.data[i].uv=p
        obj=bpy.data.objects.new('device-screen',data)
        bpy.context.collection.objects.link(obj)
        put(obj)
        obj.data.materials.append(glass)

    def pilot(x,y,z,dx=.012):
        nonlocal parent
        previous=parent
        parent=empty('device-led',root,(x,y,z))
        ball('Pilot lens',0,0,0,dx,dx*.52,dx*.68,amber)
        parent=previous

    def vents(x,y,z,width,num=6,side=False):
        for i in range(num):
            slide=(i/(num-1)-.5)*width
            if side:
                box('Recessed side cooling vent',x,y+slide,z,.004,.007,h*.26,ink,.002)
            else:
                box('Recessed cooling vent',x+slide,y,z,.007,.004,h*.12,ink,.002)

    def feet(z=.026):
        for x in (-w*.37,w*.37):
            for y in (-d*.35,d*.35):
                cyl('Inset rubber foot',x,y,z*.42,min(w,d)*.090,z*.95,ink,n=12)

    def badge(x,y,z,size):
        pts=[(-1,.16),(-.59,.29),(-.35,.04),(-.13,.02),(-.09,.28),(0,.16),(.09,.28),(.13,.02),(.35,.04),(.59,.29),(1,.16),(.56,-.08),(.31,-.10),(0,-.33),(-.31,-.10),(-.56,-.08)]
        data=bpy.data.meshes.new('Cast bat badge')
        data.from_pydata([(x+u*size,y,z+v*size) for u,v in pts],[],[tuple(reversed(range(len(pts))))])
        obj=bpy.data.objects.new('Cast bat emblem',data);bpy.context.collection.objects.link(obj);put(obj)
        data.materials.append(ink)

    if form=='lamp':
        cyl('Weighted desk plinth',0,0,.028,d*.45,.054,main)
        cyl('Stippled plinth ring',0,0,.058,d*.39,.019,trim)
        if style=='bank':
            wire('Swan-neck brass stem',[(0,0,.05),(0,.038,.14),(0,.05,.28),(0,-.016,.331)],.015)
            for i in range(10):
                a=math.pi*i/10
                b=math.pi*(i+1)/10
                rect=[(-w*.46,.073*math.cos(a),.291+.076*math.sin(a)),(w*.46,.073*math.cos(a),.291+.076*math.sin(a)),
                    (w*.46,.073*math.cos(b),.291+.076*math.sin(b)),(-w*.46,.073*math.cos(b),.291+.076*math.sin(b))]
                ob=art.path('Cast shade ribs',rect,.004,trim,loop=True,smooth=False);put(ob)
                data=bpy.data.meshes.new('Curved shade');data.from_pydata(rect,[],[(0,1,2,3)])
                ob=bpy.data.objects.new('Green glass facet',data);bpy.context.collection.objects.link(ob);put(ob);data.materials.append(jade)
            parent=empty('device-led',root,(0,0,.289))
            box('Lamp diffuser',0,0,0,w*.79,.118,.014,bone,.012)
            parent=root
            wire('Pull chain',[(.114,0,.295),(.114,0,.175)],.003)
            ball('Pull chain end',.114,0,.170,.009,.009,.012)
        else:
            wire('Tiny searchlight yoke',[(-w*.44,0,.231),(0,0,.106),(w*.44,0,.231)],.013)
            cyl('Cast miniature signal body',0,0,h*.65,w*.427,d*.59,main,'y')
            cyl('Threaded reflector rim',0,-d*.317,h*.65,w*.451,.035,trim,'y')
            cyl('Rigid warm lens',0,-d*.400,h*.65,w*.40,.019,bone,'y')
            badge(0,-d*.443,h*.65,w*.327)
            pilot(w*.31,-d*.398,.068,.008)
        grip(-w*.19,.08,.08)

    elif form in ('console','tv'):
        bottom=.030 if form=='tv' else .016
        top=h*.97
        if form=='tv' and style!='wide':
            for x in (-w*.350,w*.350):
                for y in (-d*.32,d*.32):
                    r=min(w,d)*.101
                    cyl('Molded TV rubber foot',x,y,.020,r,.037,ink,n=18)
                    cyl('Fitted TV foot socket',x,y,bottom+.007,r*1.20,.028,main,n=18)
        elif form=='console':
            feet(.033)
        if style=='wide' and form=='tv':
            bottom=.078
        box('Curved case shell',0,0,(top+bottom)/2,w,d*.94,top-bottom,main,.050 if style in ('portable','cabinet','monitor','cube') else .021)
        if form=='tv':
            crt=style in ('portable','cabinet','monitor')
            sw=w*(.70 if crt else .91)
            sh=(top-bottom)*(.75 if crt else .84)
            sx=-w*.080 if crt else 0
            z=(top+bottom)/2+(.016 if crt else .005)
            border=max(.010,w*.031)
            frame_y=-d*.470
            glass_y=frame_y-.018
            box('Screen frame fitted inside cabinet',sx,frame_y,z,sw+2*border,.040,sh+2*border,ink,.015)
            box('Recessed optical backing',sx,glass_y,z,sw,.009,sh,glass,.008)
            screen(sx,glass_y-.006,z,sw*.982,sh*.974)
            if crt:
                cyl('Knurled channel dial',w*.385,-d*.464,h*.74,w*.070,.034,trim,'y',16)
                for i in range(8):
                    box('Speaker slit',w*.384,-d*.472,h*(.24+i*.041),w*.115,.005,.007,ink,.002)
                if style=='portable':
                    wire('Telescoping rabbit ears',[(-w*.29,0,h*1.19),(-.037,0,h*.97),(w*.29,0,h*1.25)],.005,steel)
                if style=='cabinet':
                    box('Walnut bottom rail',0,-d*.443,h*.10,w*.94,.046,h*.12,trim,.011)
            else:
                box('Bolted center stand neck',0,.043,.077,w*.18,.098,.125,steel,.010)
                box('Cast flat stand',0,.036,.022,w*.56,d*.76,.036,trim,.016)
            if style=='wide':
                box('Integrated lower status strip',0,-d*.465,bottom+.016,w*.92,.037,.031,main,.012)
                pilot(w*.37,-d*.465-.020,bottom+.018,.008)
            else:
                pilot(w*.37,-d*.478,max(bottom+.022,z-sh*.5-.018),.008)
        else:
            if style=='cube':
                empty('device-slot',root,(0,0,h*.99))
                cyl('Inset optical cover',0,0,h*.987,w*.392,.018,ink)
                wire('Recessed luggage handle',[(-w*.29,d*.40,h*.82),(-w*.32,d*.57,h*.86),(w*.32,d*.57,h*.86),(w*.29,d*.40,h*.82)],.015)
            elif style=='cartridge':
                box('Deep cartridge well',0,d*.13,h*.981,w*.66,d*.35,.012,ink,.006)
                empty('device-slot',root,(0,d*.13,h*.96))
            else:
                box('Floating upper shell',0,0,h*.95,w*.95,d*.94,.028,trim,.012)
                box('Optical disc loading slot',0,-d*.481,h*.55,w*.52,.006,.009,ink,.002)
                empty('device-slot',root,(0,-d*.46,h*.52))
            for x in (-w*.33,-w*.12,w*.10):
                box('Controller input socket',x,-d*.477,h*.37,.035,.007,.024,ink,.005)
            vents(w*.491,0,h*.47,d*.38,side=True)
            pilot(w*.346,-d*.491,h*.46,.009)
        grip(-w*.39,.018,h*.54)

    elif form in ('handheld','controller','phone'):
        upright=style in ('vertical','wide','flip','touch')
        if upright:
            box('Rounded pocket shell',0,0,h*.50,w,d,h,main,.021)
            has_keys=form=='handheld' or style=='flip'
            y=-d*.519
            z=h*(.66 if has_keys else .52)
            sw=w*(.70 if style!='wide' else .49)
            sh=h*(.43 if style=='vertical' else .68 if style=='wide' else .42 if has_keys else .81)
            box('Screen surround',0,y+.002,z,sw+.016,.009,sh+.015,ink,.008)
            screen(0,y-.004,z,sw,sh)
            if style=='flip':
                cyl('Folding hinge barrel',0,-d*.35,h*.45,.010,w*.94,trim,'x')
                for i in range(9):
                    box('Raised phone keypad',((i%3)-1)*w*.21,y-.006,h*(.33-(i//3)*.079),w*.13,.009,h*.054,trim,.003)
            elif form=='handheld':
                cx=-w*(.18 if style=='vertical' else .366)
                cz=h*(.31 if style=='vertical' else .61)
                box('Directional cross horizontal',cx,y-.005,cz,w*.19,.012,.014,ink,.004)
                box('Directional cross vertical',cx,y-.005,cz,.014,.012,h*.126,ink,.004)
                for i in range(2):
                    cyl('Oversized game button',w*(.19+.14*i if style=='vertical' else .36),y-.010,h*(.29+.12*i),.0095,.015,trim,'y',14)
            else:
                box('Narrow speaker grille',0,y-.002,h*.976,w*.29,.005,.006,ink,.001)
                cyl('Pinhole selfie lens',w*.342,y-.004,h*.978,.004,.007,glass,'y',12)
            if form=='handheld':
                box('Recessed removable card bay',0,d*.478,h*.89,w*.58,.010,h*.16,ink,.005)
                empty('device-slot',root,(0,d*.49,h*.86))
            grip(-w*.34,.005,h*.33)
        elif style=='arcade':
            box('Weighty arcade controller',0,0,.046,w,d,.091,main,.025)
            box('Metal controller top plate',0,0,.097,w*.94,d*.91,.018,trim,.006)
            parent=empty('device-motion',root,(-w*.27,0,.111))
            wire('Arcade joystick stem',[(0,0,0),(0,0,.058)],.006,ink)
            ball('Arcade joystick knob',0,0,.068,.023,.023,.023,main)
            parent=root
            for i in range(6):
                cyl('Arcade action switch',w*(.09+.19*(i%3)),d*(.13 if i<3 else -.12),.116,.015,.025,jade if i%2 else main,n=18)
            grip(-w*.38,.034,.06)
            pilot(w*.35,-d*.473,.06)
        else:
            box('Controller center',0,.018,.038,w*.85,d*.72,.075,main,.027)
            for x in (-w*.31,w*.31):
                ball('Sculpted palm grip',x,-d*.23,.032,.033,d*.37,.031,main)
                cyl('Textured thumbstick',x*.70,.0,.078,.016,.025,ink)
            for i in range(4):
                a=i*math.tau/4
                cyl('Face buttons',w*.29+.023*math.cos(a),d*.23+.023*math.sin(a),.079,.009,.018,trim,n=14)
            box('D-pad east-west',-w*.31,d*.23,.079,.044,.012,.013,ink,.005)
            box('D-pad north-south',-w*.31,d*.23,.079,.012,.044,.013,ink,.005)
            pilot(0,-.005,.087,.011)
            grip(-w*.30,-.037,.032)

    elif form=='clock':
        if style=='bells':
            cyl('Rounded steel clock body',0,0,h*.445,w*.447,d*.80,main,'y')
            cyl('Polished face bezel',0,-d*.421,h*.445,w*.409,.026,trim,'y')
            cyl('Recessed porcelain face',0,-d*.565,h*.445,w*.358,.009,bone,'y')
            for j in range(12):
                a=math.tau*j/12
                x,z=w*.307*math.cos(a),h*.445+w*.307*math.sin(a)
                wire('Clock face hour mark',[(x,-d*.616,z),(x*.85,-d*.616,h*.445+(z-h*.445)*.85)],.0022,ink)
            for x in (-w*.29,w*.29):
                ball('Alarm bell dome',x,0,h*.88,.039,.044,.034,trim)
                wire('Alarm bell stand',[(x,0,h*.73),(x,0,h*.87)],.007,steel)
                ball('Splayed clock foot',x,.002,.014,.023,.031,.016,trim)
            parent=empty('device-motion',root,(0,-d*.620,h*.445))
            wire('Long alarm clock hand',[(0,0,0),(.012,0,w*.29)],.0024,ink)
            wire('Short alarm clock hand',[(0,-.002,0),(-w*.19,-.002,-w*.10)],.0034,ink)
            parent=root
        else:
            feet(.016)
            box('Inset panel clock case',0,0,h*.533,w,d,h*.84,main,.025)
            box('Face window surround',0,-d*.482,h*.55,w*.79,.017,h*.62,ink,.008)
            screen(0,-d*.555,h*.55,w*.70,h*.44)
        pilot(w*.35,-d*.509,.025,.007)
        grip(-w*.36,.022,h*.49)

    elif form=='kitchen':
        if style in ('kettle','rice'):
            r=min(w,d)*.43
            cyl('Insulated circular base',0,0,.026,r,.049,ink)
            ball('Enamel cooking vessel',0,0,h*.47,r,r,h*.40,main)
            cyl('Sealed vessel lid',0,0,h*.83,r*.79,.018,trim)
            ball('Stay-cool cap',0,0,h*.916,r*.29,r*.29,h*.082,ink)
            if style=='kettle':
                wire('Swept pouring spout',[(r*.61,-.012,h*.42),(r*1.01,-.019,h*.57),(r*1.25,-.022,h*.74)],r*.228,trim)
                wire('Insulated curved grab handle',[(-r*.70,0,h*.73),(-r*1.25,0,h*.66),(-r*1.27,0,h*.40),(-r*.77,0,h*.27)],.013,ink)
            else:
                box('Cook and keep-warm controls',0,-r*.92,h*.40,w*.38,.028,.048,trim,.011)
            pilot(0,-r*.95,h*.302,.008)
        elif style=='toast':
            feet()
            box('Rounded enamel toaster shell',0,0,h*.46,w,d,h*.77,main,.035)
            box('Chrome crumb guard',0,0,h*.866,w*.94,d*.98,.035,steel,.015)
            for y in (-d*.18,d*.18):
                box('Dark bread slot',0,y,h*.959,w*.71,.033,.009,ink,.004)
            parent=empty('device-motion',root,(0,0,h*.923))
            for y in (-d*.18,d*.18):
                box('Risen toast crust',0,y,.035,w*.56,.025,.065,bread,.014)
            parent=root
            box('Push-down toast lever',w*.484,-.02,h*.53,.036,.036,.022,trim,.005)
            pilot(-w*.35,-d*.506,h*.37)
        elif style in ('blend','mix','coffee'):
            feet(.023)
            box('Weighted appliance drive base',0,0,.058,w,d,.10,main,.024)
            if style=='blend':
                lower=cyl('Jar retainer ring',0,0,.115,d*.43,.024,trim)
                jar=art.material('Clear blender jar '+entry['id'],'6f9c98',.16,.10)
                jar.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.40
                cyl('Transparent mixing jar',0,0,h*.63,d*.403,h*.51,jar,n=16)
                cyl('Jar lid',0,0,h*.932,d*.43,.031,ink)
                wire('Clear jar handle',[(w*.30,0,h*.78),(w*.57,0,h*.76),(w*.53,0,h*.50),(w*.34,0,h*.48)],.010,trim)
                parent=empty('device-motion',root,(0,0,h*.402))
                box('Blender mixing paddle',0,0,0,w*.45,.026,.040,steel,.005)
                parent=root
            elif style=='mix':
                box('Stand mixer column',-w*.329,0,h*.56,w*.27,d*.48,h*.67,main,.028)
                box('Rounded drive head',-w*.081,0,h*.887,w*.80,d*.49,h*.22,main,.028)
                ball('Stainless mixing bowl',w*.186,0,h*.373,d*.409,d*.409,h*.231,steel)
                cyl('Bowl lip',w*.186,0,h*.56,d*.421,.026,trim)
                parent=empty('device-motion',root,(w*.17,0,h*.67))
                wire('Whisk loop',[(-.028,0,0),(-.030,0,-.045),(0,0,-.063),(.030,0,-.045),(.028,0,0)],.005,steel)
                parent=root
            else:
                box('Coffee maker column',0,d*.27,h*.48,w*.94,d*.38,h*.82,main,.019)
                box('Espresso group head',0,-d*.07,h*.78,w,d*.89,h*.37,main,.024)
                cyl('Brew head',0,-d*.08,h*.58,w*.18,.036,steel)
                wire('Portafilter handle',[(0,-d*.10,h*.58),(.01,-d*.53,h*.56)],.013,ink)
                cyl('Ceramic espresso cup',0,-d*.13,h*.306,w*.151,.079,bone)
                ball('Inset espresso',0,-d*.13,h*.424,w*.134,w*.128,.008,bread)
            cyl('Selector knob',w*.32,-d*.51,.067,.025,.023,trim,'y',14)
            pilot(-w*.31,-d*.517,.065,.009)
        elif style=='waffle':
            box('Base iron shell',0,0,.045,w,d*.89,.083,main,.022)
            for j in range(5):
                box('Cast waffle-square grid rail',w*(j-2)*.115,-.005,.088,.009,d*.63,.011,ink,.002)
                box('Crosswise waffle-square grid rail',0,d*(j-2)*.12,.091,w*.64,.009,.011,ink,.002)
            parent=empty('device-motion',root,(0,d*.40,.097))
            box('Hinged waffle lid',0,-d*.39,.034,w,d*.88,.060,main,.024)
            wire('Cool-touch waffle grip',[(-w*.22,-d*.76,.028),(-w*.20,-d*.93,.029),(w*.20,-d*.93,.029),(w*.22,-d*.76,.028)],.012,trim)
            parent=root
            pilot(w*.35,-d*.46,.058,.007)
        else:
            box('Tared scale base',0,0,h*.46,w,d,h*.74,main,.012)
            box('Brushed weighing plate',0,d*.02,h*.894,w*.91,d*.81,.015,steel,.007)
            screen(0,-d*.382,h*1.056,w*.38,d*.16,True)
            pilot(w*.31,-d*.401,h*.055,.006)
        grip(-w*.38,.012,h*.44)

    else:
        if style=='fan':
            cyl('Weighted fan foot',0,0,.022,w*.42,.039,main)
            wire('Tilting fan stand',[(0,0,.026),(0,.025,.123),(0,.01,.203)],.018)
            sh=h*.63
            parent=empty('device-motion',root,(0,-d*.24,sh))
            for j in range(4):
                a=j*math.pi/2
                ob=ball('Balanced steel blade',w*.205*math.cos(a),0,w*.205*math.sin(a),w*.176,.009,w*.095,steel)
                ob.rotation_euler.y=-a+.45
            parent=root
            ring=art.ring('Fan safety-cage rim',(0,-d*.40,sh),w*.43,.009,trim,vertical=True,major=36);put(ring)
            for j in range(12):
                a=j*math.tau/12
                wire('Attached fan cage rib',[(0,-d*.53,sh),(w*.26*math.cos(a),-d*.51,sh+w*.26*math.sin(a)),(w*.43*math.cos(a),-d*.40,sh+w*.43*math.sin(a))],.0037,trim)
            cyl('Fan hub cap',0,-d*.535,sh,.027,.020,main,'y')
        elif style=='torch':
            cyl('Knurled torch barrel',0,.004,h*.50,w*.382,d*.87,main,'y')
            cyl('Torch reflector collar',0,-d*.37,h*.50,w*.55,.063,trim,'y')
            cyl('Inset focused lens',0,-d*.52,h*.50,w*.455,.019,bone,'y')
            pilot(0,-d*.571,h*.50,.019)
            box('Rubber thumb switch',0,.015,h*.86,.027,.039,.016,ink,.006)
        elif style in ('camera','camcorder','projector'):
            box('Cast imaging camera body',0,0,h*.46,w,d*.79,h*.84,main,.026)
            cyl('Lens barrel',-w*.14,-d*.42,h*.498,min(w,h)*.27,d*.40,ink,'y')
            cyl('Machined lens focus ring',-w*.14,-d*.63,h*.498,min(w,h)*.24,.016,trim,'y')
            cyl('Deep blue convex lens',-w*.14,-d*.68,h*.498,min(w,h)*.19,.011,glass,'y')
            if style=='camera':
                box('Flash diffuser',w*.29,-d*.406,h*.77,w*.23,.017,h*.20,bone,.007)
                box('Photo output slot',0,-d*.457,h*.205,w*.76,.010,.013,ink,.002)
                parent=empty('device-motion',root,(0,-d*.375,h*.206))
                box('Ejected photographic print',0,-.048,0,w*.62,.093,.007,bone,.003)
                box('Developing photo image',0,-.058,.004,w*.46,.057,.002,glass,.0005)
                parent=root
            elif style=='projector':
                parent=empty('device-motion',root,(-w*.08,0,h*.82))
                for x,r in ((0,h*.26),(w*.29,h*.192)):
                    cyl('Reel housing',x,0,0,r,.059,trim,'y')
                    for j in range(5):
                        a=j*math.tau/5
                        cyl('Recessed film spool cutout',x+r*.59*math.cos(a),-.032,r*.59*math.sin(a),r*.18,.008,ink,'y',12)
                parent=root
            else:
                wire('Camcorder top carry handle',[(-w*.31,.03,h*.74),(-w*.27,.02,h*1.09),(w*.31,.02,h*1.09),(w*.36,.03,h*.73)],.010)
                box('Recording viewfinder',w*.31,-.01,h*.78,.042,.080,.055,ink,.010)
            pilot(w*.33,-d*.42,h*.68,.009)
        elif style in ('record','discman'):
            feet(.017)
            box('Record transport plinth',0,0,h*.47,w,d,h*.77,main,.016)
            parent=empty('device-motion',root,(-w*.10,0,h*.91))
            cyl('Spinning media disc',0,0,0,min(w,d)*.39,.016,ink if style=='record' else steel,n=40)
            cyl('Pale disc label',0,0,.010,min(w,d)*.11,.006,trim,n=24)
            box('Asymmetric radial playback marker',min(w,d)*.15,0,.009,min(w,d)*.10,.007,.003,jade,.001)
            parent=root
            wire('Bent turntable tonearm' if style=='record' else 'Disc-lid hinge cover',[(w*.38,d*.35,h*1.18),(w*.36,d*.25,h*1.19),(w*.20,-d*.16,h*1.11)],.008,trim)
            pilot(w*.32,-d*.48,h*.53,.007)
        elif style in ('laptop','walkie','pager','meter'):
            if style=='laptop':
                box('Wedge laptop base',0,.010,.027,w,d,.047,main,.016)
                box('Gloss flip-up laptop lid',0,d*.399,h*.55,w,.037,h*.90,main,.017)
                screen(0,d*.306,h*.557,w*.86,h*.72)
                for x in range(9):
                    for y in range(4):box('Laptop keycap',(x-4)*w*.086,(y-1)*d*.112,.054,w*.073,d*.092,.009,ink,.002)
                box('Recessed touchpad',0,-d*.33,.050,w*.30,d*.157,.006,trim,.004)
            else:
                box('Ribbed shock-resistant case',0,0,h*.47,w,d,h*.91,main,.016)
                screen(0,-d*.522,h*.63,w*.78,h*.295)
                if style=='walkie':
                    wire('Rubber-tipped radio aerial',[(w*.31,0,h*.79),(w*.31,0,h*1.10)],.007,ink)
                    for x in range(4):box('Speaker grille opening',0,-d*.5,h*(.29+x*.042),w*.64,.005,.008,ink,.002)
                elif style=='meter':
                    cyl('Multimeter selector wheel',0,-d*.53,h*.287,w*.21,.022,trim,'y',18)
                    for x in (-w*.24,w*.245):
                        cyl('Recessed test lead port',x,-d*.512,h*.12,.010,.010,ink,'y',12)
                else:
                    for x in (-w*.27,w*.27):
                        box('Pager rubber side key',x,-d*.51,h*.26,.025,.009,.015,trim,.003)
            pilot(w*.39,-d*.5,h*.29,.006)
        else:
            feet()
            box('Rugged audio-video case',0,0,h*.52,w,d,h*.86,main,.018)
            if style in ('radio','scanner'):
                for i in range(7):
                    box('Machined inset speaker grille',-w*.23+i*w*.059,-d*.505,h*.37,w*.035,.006,h*.36,ink,.003)
                screen(0,-d*.521,h*.80,w*.69,h*.17)
                cyl('Large rotary tuning control',w*.345,-d*.523,h*.50,w*.083,.025,trim,'y',16)
            elif style=='cassette':
                for x in (-w*.23,w*.23):
                    box('Cassette well surround',x,-d*.486,h*.51,w*.41,.020,h*.59,ink,.007)
                    for dx in (-w*.088,w*.088):
                        cyl('Visible cassette winding hole',x+dx,-d*.508,h*.55,h*.144,.011,trim,'y',14)
                screen(0,-d*.521,h*.91,w*.48,h*.095)
            elif style=='vcr':
                box('Hinged VHS slot',0,-d*.507,h*.64,w*.67,.012,h*.23,ink,.006)
                parent=empty('device-motion',root,(0,-d*.39,h*.59))
                box('Ejected VHS tape',0,-d*.117,0,w*.52,d*.38,.024,ink,.006)
                box('Faded video tape label',0,-d*.18,.014,w*.37,d*.10,.005,bone,.002)
                parent=root
            for x in (-w*.32,-w*.22,-w*.12):
                box('Beveled transport key',x,-d*.515,h*.162,w*.061,.012,.012,trim,.003)
            pilot(w*.37,-d*.528,h*.15,.008)

        grip(-w*.38,.014,h*.43)

    if entry['themed'] and form not in ('lamp','tv'):
        badge(w*.29,-d*.535,h*.16,min(w,h)*.117)


def export(only=None):
    for index,group in enumerate(catalog,1):
        if only is not None and index!=only:continue
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        for item in group['items']:
            make(item)
        batches={}
        for obj in bpy.context.scene.objects:
            if obj.type=='MESH' and obj.name.startswith('device-screen') is False:
                batches.setdefault((obj.parent,obj.data.materials[0]),[]).append(obj)
        for objects in batches.values():
            if len(objects)<2:continue
            bpy.ops.object.select_all(action='DESELECT')
            for obj in objects:obj.select_set(True)
            bpy.context.view_layer.objects.active=objects[0]
            bpy.ops.object.join()
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/'pack.glb'
            bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_apply=True,export_texcoords=True)
            asset=ROOT/group['path']
            asset.parent.mkdir(parents=True,exist_ok=True)
            asset.write_bytes(gzip.compress(out.read_bytes(),compresslevel=9,mtime=0))
        print('Exported',len(group['items']),group['title'],flush=True)


if __name__=='__main__':
    import sys
    export(int(sys.argv[-1]) if '--' in sys.argv else None)
