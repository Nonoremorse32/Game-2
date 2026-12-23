"""Build hangable wall collectibles and removable game cartridges for Game 2."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('art', Path(__file__).with_name('sculpt-loot-showcase.py'))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
sets = json.loads((ROOT/'arcade-decor-catalog.js').read_text().split(' = ',1)[1].strip().rstrip(';'))
tau = math.tau


def empty(name,parent=None,xyz=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=xyz
    return obj


def make(item):
    w,h,d=item['size']
    root=empty('prop-'+item['id'])
    base=art.material(item['name']+' main finish',item['color'][1:],.76,.05)
    accent=art.material(item['name']+' aged accent',item['accent'][1:],.43,.29)
    pale=art.material('Old cream paper','e7d2a6',.83)
    ink=art.material('Carbon black ink','242635',.79)
    green=art.material('Oxidized blue brass','517b78',.51,.23)
    rust=art.material('Muted vermilion','b57864',.63,.16)
    warm=art.material('Opal lamp glass','f0be73',.32,.12)
    steel=art.material('Burnished pewter','8b9a9e',.32,.53)
    style=item.get('style',item.get('rule'))
    def mount(obj,parent=root):
        obj.parent=parent
        return obj
    def block(name,xyz,size,mat=base,r=.010,parent=root):
        return mount(art.block(name,xyz,size,mat,min(r,min(size)*.36)),parent)
    def disk(name,xyz,r,depth,mat=accent):
        return mount(art.drum(name,xyz,r,depth,mat,vertices=32,face=True))
    def path(name,points,r,mat=accent,loop=False,parent=root):
        return mount(art.path(name,points,r,mat,loop,smooth=False),parent)
    def poly(name,points,y,mat):
        data=bpy.data.meshes.new(name)
        data.from_pydata([(x,y,z) for x,z in points],[],[tuple(range(len(points)))])
        ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob)
        ob.data.materials.append(mat)
        return mount(ob)
    def label(text,x,z,size,y,mat=pale):
        data=bpy.data.curves.new('Letterpress '+text,'FONT')
        data.body=text
        data.size=min(size,w*.79/(max(1,len(text))*.64));data.space_character=1.08;data.align_x='CENTER'
        ob=bpy.data.objects.new('Letterpress '+text,data);bpy.context.collection.objects.link(ob)
        mount(ob)
        ob.location=(x,y,z);ob.rotation_euler.x=math.pi/2
        bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
        bpy.ops.object.convert(target='MESH')
        ob.data.materials.append(mat)
    def outline(cx,z,rx,rz,y,mat=accent,r=.008,count=40):
        path('Raised continuous edge',[(cx+rx*math.cos(tau*i/count),y,z+rz*math.sin(tau*i/count)) for i in range(count)],r,mat,True)
    def bat(cx,z,r,y,mat):
        p=[(-1,.20),(-.55,.29),(-.31,.02),(-.11,.11),(-.09,.32),(0,.18),(.09,.32),(.11,.11),(.31,.02),(.55,.29),(1,.20),(.53,-.12),(.32,-.11),(0,-.35),(-.32,-.11),(-.53,-.12)]
        poly('Cast bat silhouette',[(cx+x*r,z+a*r) for x,a in p],y,mat)
    def inset(y,z,ww,hh,edge,inner):
        block('Outer rabbet', (0,y,z),(ww,.025,hh),edge,.014)
        block('Set-in display field',(0,y-.016,z),(ww*.91,.014,hh*.91),inner,.008)
    def hanger(z):
        block('Recessed mount plate',(0,d*.34,z),(w*.24,.018,h*.13),steel,.005)
        for x in (-w*.081,w*.081):
            disk('Inset hanging fastener',(x,d*.353,z),min(w,h)*.023,.009,ink)

    if item['kind']=='gameMedia':
        block('Rounded injection-molded cartridge',(0,0,h*.53),(w,d*.92,h*.94),base,.008)
        block('Lower connector housing',(0,.002,h*.146),(w*.86,d*.86,h*.23),ink,.004)
        block('Recessed paper game label',(0,-d*.493,h*.61),(w*.88,.005,h*.58),accent,.005)
        block('Game art color field',(0,-d*.622,h*.632),(w*.80,.003,h*.45),ink,.003)
        if style in ('cross','lane'):
            for i in range(3):
                x=(i-1)*w*.20
                block('Lane graphic',(x,-d*.705,h*.65),(w*.076,.002,h*.28),base,.001)
        elif style in ('joust','jump'):
            bat(0,h*.66,w*.28,-d*.705,base)
        else:
            for i in range(3):
                disk('Printed pixel coin',((i-1)*w*.20,-d*.707,h*.65),w*.086,.002,base)
        title=item['name'].replace('’',"'").upper().split()
        label(' '.join(title[:-1]),0,h*.80,w*.090,-d*.71)
        label(title[-1],0,h*.39,w*.100,-d*.71)
        for i in range(9):
            block('Exposed connector tooth',((i-4)*w*.073,-d*.321,h*.098),(w*.038,.004,h*.092),accent,.001)
        empty('grip',root,(-w*.35,0,h*.44))
        return

    form=item['form']
    if form in ('poster','art'):
        if form=='poster':
            block('Heavy rough-edged screenprint stock',(0,0,h*.50),(w,.014,h),pale,.008)
            block('Printed background ink field',(0,-.008,h*.50),(w*.94,.004,h*.94),base,.005)
            for x in (-w*.438,w*.438):
                for z in (.058,h-.058):
                    disk('Small mounting tack',(x,-.016,z),.0065,.006,accent)
        else:
            inset(0,h*.50,w,h,accent,base)
            for x in (-w*.475,w*.475):
                block('Raised wooden fillet',(x,-.021,h*.5),(.019,.018,h*.97),accent,.006)
        y=-.029 if form=='poster' else -.035
        z=h*.49
        rim=w*.36
        if style in ('botanic','orchid','flower','still'):
            disk('Printed circular background',(0,y+.003,z),rim*.90,.003,ink)
            path('Drawn central stem',[(.06*w,y,h*.26),(-.03*w,y,z),(-.14*w,y,h*.72)],.005,accent)
            for i in range(10):
                q=i*tau/10
                x,r=(-.04+.20*math.cos(q))*w,z+.16*math.sin(q)*h
                poly('Printed stylized petal',[(x-.039*w,r),(x-.016*w,r+.044*h),(x+.055*w,r+.038*h),(x+.035*w,r-.023*h)],y-.004,accent if i%2 else green)
        elif style in ('gala','knights','jazz','relief'):
            disk('Solid evening medallion',(0,y+.002,z),rim,.005,ink)
            outline(0,z,rim*.95,rim*.95,y-.006,accent,.0027)
            if style=='gala':
                bat(0,z,rim*.89,y-.008,accent)
            else:
                for i in range(7):
                    a=i*tau/7
                    x,z2=math.cos(a)*rim*.55,z+math.sin(a)*rim*.55
                    path('Art deco radial mark',[(0,y-.006,z),(x,y-.006,z2),(x*1.25,y-.006,z+(z2-z)*1.25)],.004,accent if i%2 else pale)
        else:
            disk('Printed wide moon',(-w*.12,y+.004,h*.63),w*(.11 if style in ('rain','factory') else .17),.006,accent)
            for i in range(10):
                x=w*(i*.080-.398)
                rise=(.093+((i*5+jitter(style))%13)*.014)*h
                if style in ('manor','snow') and i in (3,4,5):rise*=1.36
                pts=[(x,h*.32),(x+w*.073,h*.32),(x+w*.073,h*.32+rise*.80),(x+w*.045,h*.32+rise),(x,h*.32+rise*.82)]
                poly('Layered skyline ink',pts,y-.004,ink if i%3 else green)
                if i%2==0:
                    for k in range(2):
                        block('Printed warm window',(x+w*.038,y-.006,h*.35+k*rise*.22),(w*.010,.002,h*.018),pale,.0006)
            if style in ('transit','ferry','water','reflect','snow'):
                for i in range(4):
                    x=w*((i%2)*.11-.23)
                    path('Printed broken reflections',[(x,y-.005,h*(.275+i*.009)),(x+w*(.42-i*.05),y-.005,h*(.271+i*.009))],.0033,accent)
            if style=='carnival':
                outline(w*.17,h*.58,w*.16,w*.16,y-.009,accent,.0038,28)
                for i in range(8):
                    a=i*tau/8
                    path('Printed wheel spoke',[(w*.17,y-.010,h*.58),(w*(.17+.16*math.cos(a)),y-.010,h*.58+w*.16*math.sin(a))],.002,accent)
        if form=='poster':
            words=item['name'].upper().split()
            split=2 if len(words)>3 else 1
            label(' '.join(words[:split]),0,h*.84,w*.113,y-.006)
            label(' '.join(words[split:]),0,h*.75,w*.080,y-.006,accent)
            label('GOTHAM CITY',0,h*.126,w*.087,y-.008)
            label('NIGHT EDITION',0,h*.079,w*.050,y-.008,accent)
        else:
            block('Engraved small gallery plate',(0,-.036,h*.061),(w*.32,.009,.020),accent,.003)
        hanger(h*.83)

    elif form=='clock':
        disk('Clock backing', (0,0,h*.50),w*.469,.062,base)
        disk('Fitted brass bezel',(0,-.035,h*.50),w*.435,.031,accent)
        disk('Porcelain dial',(0,-.053,h*.50),w*.396,.011,pale)
        for i in range(12):
            a=i*tau/12
            x,z=w*.33*math.sin(a),h*.50+w*.33*math.cos(a)
            path('Raised dial index',[(x,-.061,z),(x*.86,-.061,h*.50+(z-h*.50)*.86)],.0038,ink)
            if style=='sunburst':
                path('Anchored sun-ray',( (w*.433*math.cos(a),0,h*.50+w*.433*math.sin(a)),(w*.54*math.cos(a),0,h*.50+w*.54*math.sin(a)) ),.010,accent)
        for i,x in enumerate((.095,-.079)):
            path('Cast clock hand',[(0,-.066,h*.50),(x,-.065,h*.50+(.092 if i==0 else -.02))],.006,ink)
        disk('Central hands pin',(0,-.071,h*.50),.012,.009,accent)
        hanger(h*.76)

    elif form=='light':
        block('Flush-fitted wall plate',(0,.033,h*.43),(w*.73,.067,h*.72),base,.028)
        path('Connected cast bracket',[(0,-.006,h*.29),(0,-d*.27,h*.34),(0,-d*.38,h*.55)],.022,accent)
        lamp=empty('wall-bulb',root,(0,-d*.46,h*.59))
        if style=='amber':
            block('Fluted green amber diffuser',(0,0,0),(w*.72,.070,h*.44),warm,.028,lamp)
        else:
            block('Caged opal diffuser',(0,0,0),(w*.76,.070,h*.54),warm,.027,lamp)
        for x in (-w*.31,0,w*.31):
            path('Attached lamp diffuser guard',[(x,-d*.39,h*.34),(x,-d*.67,h*.48),(x,-d*.67,h*.75),(x,-d*.39,h*.84)],.009,accent)
        if style=='shield':bat(0,h*.60,w*.27,-d*.69,ink)
        hanger(h*.76)

    else:
        if style in ('mirror','port','barometer','plate','medal','mask','bell','crest'):
            rz=h*.43
            if style in ('mirror','port'):
                disk('Mirror mount back',(0,0,h*.5),min(w,h)*.47,.069,base)
                disk('Convex inset looking glass',(0,-.041,h*.50),min(w,h)*.392,.018,steel)
                outline(0,h*.50,min(w,h)*.427,min(w,h)*.427,-.051,accent,.012)
                if style=='port':
                    for i in range(8):
                        q=i*tau/8
                        disk('Fitted brass porthole screw',(w*.40*math.cos(q),-.06,h*.50+w*.40*math.sin(q)),.009,.011,accent)
            elif style=='bell':
                block('Bell mounting bracket',(0,.014,h*.72),(w*.54,.07,h*.33),base,.016)
                path('Cast hanging bracket',[(0,-.015,h*.76),(0,-.13,h*.76),(0,-.13,h*.61)],.018,steel)
                for z,r in ((.24,.32),(.30,.26),(.37,.22),(.49,.17),(.57,.11)):
                    mount(art.drum('Overlapping spun bronze bell tier',(0,-.120,h*z),w*r,h*.097,accent,vertices=30))
                path('Clapper',[(0,-.12,h*.23),(0,-.12,h*.13)],.010,steel)
            else:
                disk('Mounted circular back plate',(0,0,h*.50),min(w,h)*.48,.041,base)
                disk('Raised inner relief',(0,-.028,h*.50),min(w,h)*.414,.020,accent)
                if style=='crest':
                    bat(0,h*.515,w*.392,-.041,ink)
                if style=='mask':
                    for x in (-w*.20,w*.20):
                        disk('Raised theatrical eye surround',(x,-.055,h*.61),w*.14,.045,base)
                        disk('Dark eye opening',(x,-.082,h*.61),w*.082,.013,ink)
                    path('Curved carnival smile',[(-w*.24,-.083,h*.45),(0,-.083,h*.34),(w*.24,-.083,h*.45)],.010,base)
                if style in ('plate','barometer','medal'):
                    outline(0,h*.5,w*.315,w*.315,-.043,ink,.006)
                    label({'plate':'BRISTOL','barometer':'RAIN','medal':'GFD'}[style],0,h*.48,w*.106,-.046,ink)
        elif style=='pennant':
            poly('Tapered woven cloth flag',[(-w*.47,h*.88),(w*.47,h*.88),(w*.36,h*.36),(0,h*.08),(-w*.36,h*.36)],-.016,base)
            path('Wooden banner crossbar',[(-w*.53,-.020,h*.87),(w*.53,-.020,h*.87)],.012,accent)
            path('Taut attached hanging cord',[(-w*.41,-.02,h*.88),(0,-.02,h*.99),(w*.41,-.02,h*.88)],.005,accent)
            label('GOTHAM',0,h*.64,w*.14,-.02)
            bat(0,h*.42,w*.29,-.022,accent)
        elif style in ('planter','mobile'):
            path('Attached two-point hanging strap',[(-w*.32,-.027,h*.39),(0,-.027,h*.95),(w*.32,-.027,h*.39)],.008,accent)
            if style=='planter':
                block('Brass pottery rim',(0,-.041,h*.40),(w*.65,.12,h*.12),accent,.025)
                block('Ceramic plant pot',(0,-.044,h*.26),(w*.54,.105,h*.25),base,.026)
                for i in range(7):
                    x=w*(i-3)*.077
                    path('Stems enter planted bowl',[(0,-.080,h*.38),(x,-.082,h*(.52+.04*(i%3)))],.005,green)
                    poly('Dark green leaf',[(x-w*.055,h*.52),(x,h*.68),(x+w*.055,h*.53),(x,h*.48)],-.088,green)
            else:
                path('Suspended horizontal rod',[(-w*.35,-.025,h*.39),(w*.35,-.025,h*.39)],.009,accent)
                for j in range(5):
                    x=(j-2)*w*.167
                    path('Taut mobile support line',[(x,-.024,h*.40),(x,-.024,h*.235)],.0028,accent)
                    disk('Brass lunar phase',(x,-.024,h*.174),w*.071,.016,accent if j%2==0 else steel)
        else:
            inset(0,h*.50,w,h,accent,base)
            label({'map':'GOTHAM TRANSIT','keys':'GCPD','sign':'MONARCH','plaque':'ARKHAM'}[style],0,h*.72,w*.096,-.039)
            if style=='map':
                for i,mat in enumerate((accent,rust,green)):
                    path('Embossed transit route',[(x*w,-.040,(z+i*.055)*h) for x,z in [(-.32,.36),(-.16,.36),(-.11,.48),(.15,.48),(.32,.59)]],.004,mat)
            elif style=='keys':
                for i in range(4):
                    x=(i-1.5)*w*.18
                    path('Fixed brass key hook',[(x,-.026,h*.53),(x,-.065,h*.42),(x,-.092,h*.45)],.007,accent)
            elif style=='sign':
                for x in (-w*.38,w*.38):
                    for i in range(5):
                        disk('Marquee bulb',(x,-.034,h*(.25+i*.115)),.010,.009,warm)
                label('TONIGHT',0,h*.40,w*.123,-.041,accent)
            else:
                path('Relief engraved center rule',[(-w*.30,-.037,h*.52),(w*.30,-.037,h*.52)],.003,accent)
                label('NORTH WING',0,h*.38,w*.096,-.039,accent)
        hanger(h*.80)

    empty('grip',root,(-w*.35,0,h*.38))


def jitter(key):
    return sum(ord(c) for c in key)%13


def export(only=None):
    for number,group in enumerate(sets,1):
        if only and number not in only:continue
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        for entry in group['items']:
            make(entry)
        buckets={}
        for node in bpy.context.scene.objects:
            if node.type=='MESH' and node.data.materials:
                buckets.setdefault((node.parent,node.data.materials[0]),[]).append(node)
        for nodes in buckets.values():
            if len(nodes)<2:continue
            bpy.ops.object.select_all(action='DESELECT')
            for node in nodes:node.select_set(True)
            bpy.context.view_layer.objects.active=nodes[0]
            bpy.ops.object.join()
        with tempfile.TemporaryDirectory() as scratch:
            p=Path(scratch)/'pack.glb'
            bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',export_apply=True,export_texcoords=False)
            out=ROOT/group['path']
            out.parent.mkdir(parents=True,exist_ok=True)
            out.write_bytes(gzip.compress(p.read_bytes(),compresslevel=9,mtime=0))
        print('Exported',len(group['items']),group['title'],flush=True)


if __name__=='__main__':
    import sys
    export(set(map(int,sys.argv[sys.argv.index('--')+1:])) if '--' in sys.argv else None)
