"""Sculpt compact Gotham antiques, legendary artifacts, and a Victorian motor carriage."""
import gzip
import json
import math
from pathlib import Path
import sys
import tempfile

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SETS = json.loads((ROOT/'gotham-relics.js').read_text().split(' = ', 1)[1].rstrip().rstrip(';'))
TAU = math.tau
PI = math.pi


def material(name, color, roughness=.59, metal=0, emission=0):
    m = bpy.data.materials.new(name)
    srgb = [int(color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    linear = tuple(x / 12.92 if x < .04045 else ((x+.055)/1.055)**2.4 for x in srgb)
    m.diffuse_color = (*linear, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*linear, 1)
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Metallic'].default_value = metal
    if emission:
        p.inputs['Emission Color'].default_value = (*linear, 1)
        p.inputs['Emission Strength'].default_value = emission
    return m


class Sculpture:
    def __init__(self, item):
        self.item = item
        self.w, self.h, self.d = item['size']
        self.root = bpy.data.objects.new('prop-'+item['id'], None)
        bpy.context.collection.objects.link(self.root)
        self.meshes = {}
        self.palette = {
            'body': material(item['name']+' lacquer',item['color'],.37,.13),
            'trim': material(item['name']+' burnished hardware',item['accent'],.34,.55),
            'ink': material('Carbon iron','#262836',.54,.30),
            'shade': material('Black walnut','#4b3234',.62,.02),
            'wood': material('Oiled walnut end grain','#86614d',.56,.02),
            'gold': material('High brass edges','#edc486',.36,.45),
            'paper': material('Aged cotton rag and ivory','#e4cd9b',.78),
            'silver': material('Hammered silver','#b9c4ca',.29,.55),
            'mirror': material('Blued polished glass','#6f9dac',.24,.42),
            'glow': material('Honey opal glass','#ffd683',.33,.05,.19),
            'leaf': material('Deep leaf enamel','#4e8e65',.55,.06),
            'moss': material('Shaded ivy','#2f524b',.74,.03),
            'red': material('Oxblood leather','#823d49',.69,.02),
            'stone': material('Garnet and vermilion lacquer','#b54762',.36,.22),
            'ice': material('Alpine glass','#7fd8ed',.28,.16,.16),
            'velvet': material('Old wine velvet','#452d45',.94),
            'rubber': material('Carbon rubber','#302b34',.88),
        }

    def world(self, p):
        return p[0]*self.w,p[1]*self.d,p[2]*self.h

    def add(self, pts, faces, key, smooth=False):
        verts, polygons, smooth_faces = self.meshes.setdefault(key, ([], [], []))
        start = len(verts)
        verts.extend(self.world(p) for p in pts)
        polygons.extend(tuple(start + i for i in f) for f in faces)
        smooth_faces.extend([smooth]*len(faces))

    def loft(self, points, mat, close=True, smooth=True):
        n = len(points[0])
        faces = [tuple(range(n-1,-1,-1))] if close else []
        for row in range(len(points)-1):
            for col in range(n):
                a=row*n+col
                b=row*n+(col+1)%n
                faces.append((a,b,b+n,a+n))
        if close:
            faces.append(tuple(range(n*(len(points)-1),n*len(points))))
        self.add(sum(points,[]),faces,mat,smooth)

    @staticmethod
    def outline(x,y,z,a,b,n=20,power=1):
        return [(x+a*math.copysign(abs(math.cos(i*TAU/n))**power,math.cos(i*TAU/n)),
                 y+b*math.copysign(abs(math.sin(i*TAU/n))**power,math.sin(i*TAU/n)),z) for i in range(n)]

    def box(self,x,y,z,w,d,h,key='body',roundness=.26):
        a,b=w/2,d/2
        k=min(a,b,h/2)*.27
        loops=[]
        for level,cut in ((z-h/2,k),(z-h/2+k,0),(z+h/2-k,0),(z+h/2,k)):
            loops.append(self.outline(x,y,level,a-cut,b-cut,20,roundness))
        self.loft(loops,key)

    def cylinder(self,p,axis,profile,key='trim',n=24):
        x,y,z=p
        loops=[]
        for offset,r in profile:
            section=[]
            for i in range(n):
                a=i*TAU/n
                u,v=r*math.cos(a),r*math.sin(a)
                section.append((x+u,y+v,z+offset) if axis=='z' else
                               (x+u,y-offset,z+v) if axis=='y' else (x+offset,y+u,z+v))
            loops.append(section)
        self.loft(loops,key,n>8,n>12)

    def disk(self,x,y,z,r,t,key='trim',axis='y',n=24):
        self.cylinder((x,y,z),axis,[(-t/2,r*.95),(-t*.36,r),(t*.36,r),(t/2,r*.96)],key,n)

    def bulb(self,x,y,z,rx,ry,rz,key='body',n=20):
        loops=[]
        for j in range(9):
            phi=-PI/2+(j+.001)*(PI-.0004)/8
            loops.append([(x+rx*math.cos(i*TAU/n)*math.cos(phi),
                           y+ry*math.sin(i*TAU/n)*math.cos(phi),z+rz*math.sin(phi)) for i in range(n)])
        self.loft(loops,key)

    def line(self,name,points,r,key='trim',closed=False,n=7):
        pts=[Vector(p) for p in points]
        vertices=[]
        for i,p in enumerate(pts):
            before=pts[(i-1)%len(pts)] if i or closed else pts[0]
            after=pts[(i+1)%len(pts)] if i<len(pts)-1 or closed else pts[-1]
            span=(after-before).normalized()
            guide=Vector((0,0,1) if abs(span.z)<.87 else (0,1,0))
            u=span.cross(guide).normalized()
            v=span.cross(u).normalized()
            vertices.append([tuple(p+r*(u*math.cos(j*TAU/n)+v*math.sin(j*TAU/n))) for j in range(n)])
        if closed:vertices.append(vertices[0])
        self.loft(vertices,key,not closed)

    def hoop(self,x,y,z,a,b,r,key='trim',flat=False,n=32):
        points=[(x+a*math.cos(i*TAU/n),y+(b*math.sin(i*TAU/n) if flat else 0),
                 z+(0 if flat else b*math.sin(i*TAU/n))) for i in range(n)]
        self.line('Rolled edge',points,r,key,True)

    def applique(self,points,y,key):
        n=len(points)
        loops=[[(x,y+shift,z) for x,z in points] for shift in (.008,-.008)]
        self.loft(loops,key,True,False)

    def bat(self,x,y,z,r,key='ink'):
        p=[(-1,.27),(-.55,.37),(-.33,.12),(-.16,.20),(-.10,.49),(0,.30),(.10,.49),(.16,.20),
           (.33,.12),(.55,.37),(1,.27),(.71,-.27),(.46,-.17),(.19,-.49),(0,-.30),
           (-.19,-.49),(-.46,-.17),(-.71,-.27)]
        self.applique([(x+a*r,z+b*r) for a,b in p],y,key)

    def text(self,word,x,y,z,length=.72,key='paper',angle=0):
        font=bpy.data.curves.new(word,'FONT')
        font.body=word
        font.size=min(.112,length/(max(len(word),1)*.66))
        font.align_x='CENTER'
        font.extrude=.0009
        ob=bpy.data.objects.new('Stamped '+word,font)
        bpy.context.collection.objects.link(ob)
        ob.parent=self.root
        ob.location=self.world((x,y,z))
        ob.rotation_euler=(PI/2,angle,0)
        ob.scale=(self.w,self.h,min(self.w,self.h))
        ob.data.materials.append(self.palette[key])
        bpy.context.view_layer.objects.active=ob
        ob.select_set(True)
        bpy.ops.object.convert(target='MESH')
        ob.select_set(False)

    def badge(self,txt=None,z=.18,y=-.34,w=.54):
        self.box(0,y,z,w,.071,.105,'trim')
        self.box(0,y-.038,z,w*.9,.017,.075,'ink')
        self.text(txt or self.item['stamp'],0,y-.049,z-.024,w*.82)

    def foot(self,base='shade',z=.105,w=.90,d=.87):
        self.box(0,0,z*.31,w,d,z*.62,base)
        self.box(0,0,z*.80,w*.97,d*.97,z*.32,'trim')
        for x in (-w*.36,w*.36):
            for y in (-d*.34,d*.34):
                self.bulb(x,y,.028,.054,.051,.027,'ink',12)

    def rivets(self,z,y=-.441,x=.354):
        for direction in (-1,1):self.disk(direction*x,y,z,.027,.025,'gold',n=12)

    def gem(self,x=0,y=0,z=.35,r=.29,key='stone'):
        self.cylinder((x,y,z),'z',[(0,r*.24),(r*.51,r),(r*.70,r*.92),(r*.9,r*.61)],key,10)
        self.cylinder((x,y,z+r*.88),'z',[(0,r*.60),(.012,r*.51)],'mirror' if key in ('ice','mirror') else key,10)

    def finish(self):
        for key,(verts,faces,smooth) in self.meshes.items():
            mesh=bpy.data.meshes.new(self.item['id']+' '+key)
            mesh.from_pydata(verts,[],faces)
            mesh.update()
            mesh.materials.append(self.palette[key])
            for p,is_smooth in zip(mesh.polygons,smooth):
                p.use_smooth=is_smooth
            ob=bpy.data.objects.new(key+' sculpt',mesh)
            bpy.context.collection.objects.link(ob)
            ob.parent=self.root
        return self.root


def draw_relic(o):
    s=o.item['style']
    b=o.box; disk=o.disk; tube=o.line; bulb=o.bulb
    if s in ('watch','coin','compact','demon','badge','brooch'):
        z=.43 if s!='badge' else .49
        o.foot('velvet',.075,.88,.84)
        if s=='badge':
            o.applique([(-.35,.71),(-.20,.82),(0,.91),(.20,.82),(.35,.71),(.28,.35),(0,.22),(-.28,.35)],0,'trim')
            o.applique([(-.26,.67),(0,.79),(.26,.67),(.19,.39),(0,.31),(-.19,.39)],-.04,'body')
            disk(0,-.087,.55,.15,.065,'trim',n=12)
            o.bat(0,-.13,.53,.14)
            o.text('G C P D',0,-.10,.39,.52)
        else:
            r=.38 if s=='coin' else .34
            disk(0,.01,z,r,.31,'trim')
            disk(0,-.165,z,r*.92,.049,'ink')
            disk(0,-.192,z,r*.85,.035,'paper' if s=='watch' else 'body')
            o.hoop(0,-.235,z,r*.85,r*.85,.013,'gold')
            if s in ('watch','demon'):
                for i in range(12):
                    a=i*TAU/12
                    disk(math.sin(a)*r*.68,-.234,z+math.cos(a)*r*.68,.018,.013,'ink' if s=='watch' else 'gold',n=10)
            if s=='watch':
                tube('Hour hand',[(0,-.259,z),(-.10,-.26,z+.095)],.014,'ink')
                tube('Minute hand',[(0,-.26,z),(.02,-.261,z+.16)],.008,'trim')
                disk(0,0,.82,.075,.19,'trim','z')
                o.hoop(0,0,.90,.09,.07,.014,'trim')
                o.text('1891',0,-.237,.29,.27,'ink')
            elif s=='coin':
                o.bat(0,-.223,z,.20,'silver')
                for j in range(3):
                    tube('Scar gouge',[(-.21,-.238,z-.18+j*.065),(-.02,-.241,z-.028+j*.062),(.20,-.239,z+.075+j*.05)],.011,'ink')
                o.text('DENT',0,-.228,.205,.39,'silver')
            elif s=='demon':
                o.applique([(0,.23),(-.16,.68),(-.28,.75),(-.20,.49),(0,.34),(.20,.49),(.28,.75),(.16,.68)],-.23,'gold')
            elif s=='compact':
                o.bat(0,-.23,z,.20,'gold')
                disk(0,0,.83,.10,.22,'trim','z')
                o.hoop(0,0,.82,.12,.085,.014)
            else:
                bulb(0,-.255,z+.055,.15,.085,.165,'paper')
                for i in range(14):
                    a=i*TAU/14
                    bulb(.285*math.cos(a),-.219,z+.285*math.sin(a),.030,.032,.030,'gold',10)
                o.text('M W',0,-.238,.225,.36,'gold')
    elif s in ('lantern','vigil','cryo','fear','orchid','wardian'):
        o.foot('ink' if s=='cryo' else 'shade',.13)
        if s in ('fear','wardian','orchid'):
            disk(0,0,.20,.35,.16,'ink','z')
            if s=='wardian':
                for x in (-.38,.38):
                    for y in (-.36,.36):tube('Wardian glazing bars',[(x,y,.20),(x,y,.66),(0,y,.90)],.025,'trim')
                for y in (-.36,.36):tube('Soldered ridgework',[(-.39,y,.65),(0,y,.90),(.39,y,.65)],.024,'trim')
                for x,z in ((-.38,.65),(.38,.65),(0,.90)):
                    tube('Lead greenhouse seam',[(x,-.37,z),(x,.37,z)],.018,'trim')
            else:
                for j in range(5):
                    a=j*TAU/5
                    tube('Braced display rib',[(.30*math.cos(a),.34*math.sin(a),.22),(.41*math.cos(a),.41*math.sin(a),.53),(.24*math.cos(a),.24*math.sin(a),.85),(0,0,.89)],.014,'trim')
            if s=='fear':
                for i in range(7):
                    a=i*TAU/7
                    bulb(.18*math.cos(a),.19*math.sin(a),.32+i*.061,.087,.085,.09,'body' if i%2 else 'stone')
                o.gem(0,0,.39,.20,'mirror')
            else:
                for i in range(5):
                    a=i*TAU/5
                    x,y=.21*math.cos(a),.25*math.sin(a)
                    z=.43+(.10*(i%3))
                    tube('Botanical stem',[(0,0,.22),(x*.4,y*.4,z*.73),(x,y,z)],.012,'moss')
                    bulb(x,y,z,.108,.076,.035,'leaf')
                    if s=='orchid':
                        for petal in range(5):
                            q=petal*TAU/5
                            bulb(x+.067*math.cos(q),y+.067*math.sin(q),z+.13,.054,.048,.036,'stone')
                        bulb(x,y,z+.16,.044,.041,.033,'gold')
        else:
            o.cylinder((0,0,0),'z',[(.16,.29),(.24,.33),(.30,.27)],'body')
            o.cylinder((0,0,0),'z',[(.30,.23),(.40,.265),(.60,.25),(.70,.21)],'ice' if s=='cryo' else 'glow')
            for j in range(6):
                a=j*TAU/6
                x,y=.30*math.cos(a),.30*math.sin(a)
                tube('Forged lantern upright',[(x,y,.24),(x*1.08,y*1.08,.48),(x*.78,y*.78,.73)],.023,'trim')
            o.cylinder((0,0,0),'z',[(.70,.31),(.75,.30),(.82,.16),(.86,.13)],'body')
            if s!='cryo':o.hoop(0,0,.87,.145,.109,.021)
            else:
                for k in (-1,1):
                    tube('Cryogenic return bend',[(k*.29,0,.28),(k*.41,0,.35),(k*.41,0,.72),(k*.16,0,.78)],.028,'ice')
        o.badge(z=.14,y=-.405)
    elif s in ('cigar','press','rule','trunk','music','pearls','deed'):
        w=.87
        o.foot('shade',.13,.96,.88)
        b(0,0,.34,w,.80,.37,'body')
        b(0,-.01,.57,.89,.80,.095,'trim')
        b(0,-.015,.633,.82,.70,.068,'body')
        if s in ('trunk','press','cigar'):
            for x in (-.30,.30):
                b(x,-.416,.347,.10,.061,.37,'wood' if s=='press' else 'trim')
                b(x,0,.664,.088,.76,.038,'trim')
                for j in range(3):disk(x,-.464,.24+j*.125,.017,.016,'ink',n=10)
            for sign in (-1,1):
                tube('Forged case handle',[(sign*.44,-.20,.46),(sign*.50,-.11,.39),(sign*.50,.11,.39),(sign*.44,.20,.46)],.019)
            for x in (-.10,.10):
                b(x,-.46,.51,.075,.042,.165,'gold')
            o.badge(y=-.451,z=.335)
        elif s=='rule':
            for z in (.71,.766,.821):
                b(0,-.02,z,.77,.28,.045,'paper' if z!=.766 else 'body')
            for i in range(13):
                x=(i-6)*.052
                b(x,-.164,.825,.005,.011,.034 if i%3==0 else .018,'ink')
            b(.108,0,.836,.13,.36,.04,'mirror')
            o.badge(y=-.431,z=.35)
        elif s=='music':
            o.cylinder((0,0,0),'z',[(.66,.29),(.71,.29),(.74,.25)],'ink')
            for sign in (-1,1):
                tube('Aerialist silhouettes',[(sign*.07,0,.74),(sign*.16,0,.85),(sign*.28,0,.90)],.024,'trim')
                bulb(sign*.16,0,.90,.035,.032,.039,'paper')
                tube('Circus rigging',[(sign*.20,0,.81),(sign*.10,0,.98)],.010,'gold')
            o.badge(y=-.431,z=.37)
        else:
            b(0,.30,.76,.84,.13,.32,'velvet')
            o.applique([(-.33,.65),(-.33,.86),(.33,.86),(.33,.65)],.215,'body')
            if s=='pearls':
                for i in range(28):
                    a=i*TAU/28
                    bulb(.305*math.cos(a),-.035+.214*math.sin(a),.70+.04*math.sin(a),.028,.029,.028,'paper',12)
                bulb(0,-.278,.62,.060,.041,.052,'stone')
                o.bat(0,.209,.76,.105,'gold')
            else:
                b(0,-.02,.73,.69,.50,.048,'paper')
                for i in range(5):
                    b(-.03,.14-i*.066,.756,.52-i*.06,.015,.004,'ink')
                disk(.19,-.16,.774,.09,.020,'stone','z',18)
                o.hoop(.19,-.16,.785,.066,.066,.010,'gold',True)
            o.badge(y=-.431,z=.36)
    elif s in ('key','staff','batons','scope','cipher','serpent'):
        o.foot('velvet',.12,.95,.87)
        if s=='key':
            o.hoop(0,0,.78,.27,.14,.057,'trim')
            o.bat(0,-.053,.78,.13,'gold')
            tube('Wrought key shank',[(0,0,.67),(-.015,0,.21)],.046)
            b(.14,0,.25,.32,.27,.10,'trim')
            for j in range(3):b(.23,0,.18+j*.043,.12,.22,.030,'gold')
        elif s=='serpent':
            pts=[(.31*math.cos(j*TAU/45),.29*math.sin(j*TAU/45),.45+.065*math.sin(j*TAU/22.5)) for j in range(43)]
            tube('Coiled serpent bangle',pts,.043,'trim')
            for i in range(0,len(pts),3):
                bulb(*pts[i],.063,.051,.035,'leaf',10)
            bulb(.32,-.08,.59,.095,.080,.080,'gold')
        else:
            runs=[(-.36,.36,.29)] if s in ('cipher','scope','staff') else [(-.35,.35,.22),(-.34,.34,.49)]
            for a,z,level in runs:
                thickness={'cipher':.22,'scope':.12,'staff':.049,'batons':.052}[s]
                o.cylinder((0,0,level),'x',[(a,thickness*.83),(a+.04,thickness),(z-.04,thickness),(z,thickness*.85)],'body')
                for j in range(7 if s=='cipher' else 4):
                    x=a+(z-a)*(j+1)/(8 if s=='cipher' else 5)
                    o.disk(x,0,level,thickness*(1.08 if s=='cipher' else 1.16),.047,'trim','x')
                    if s=='cipher':
                        for sub in range(8):
                            theta=sub*TAU/8
                            bulb(x,thickness*math.cos(theta),level+thickness*math.sin(theta),.013,.013,.013,'ink',8)
                if s=='scope':o.disk(z+.015,0,level,thickness*.67,.025,'mirror','x')
                tube('Resting display support',[(a*.64,0,.118),(a*.64,0,level-thickness*.55)],.025,'gold')
                tube('Resting display support',[(z*.64,0,.118),(z*.64,0,level-thickness*.55)],.025,'gold')
        o.badge(z=.13,y=-.43)
    elif s in ('camera','signal','oracle','telegraph','maze','joker','grandfather','stamper'):
        o.foot('shade',.105,.98,.91)
        if s in ('camera','signal'):
            key='body'
            z=.565
            if s=='camera':
                b(0,.249,.46,.70,.27,.60,'shade')
                for j in range(7):b(0,.14-j*.061,.53,.65-j*.049,.059,.53-j*.033,'ink' if j%2 else 'body')
                b(0,-.31,z,.43,.16,.45,'body')
            else:
                for x in (-.38,.38):tube('Bat Signal trunnion',[(x,0,.13),(x,.01,z+.03)],.064,'shade')
                o.cylinder((0,.015,z),'y',[(-.30,.25),(-.23,.36),(.21,.38),(.31,.34)],'body')
                for a in range(8):
                    t=a*TAU/8
                    tube('Reflector cooling fin',[(.31*math.cos(t),.23,z+.31*math.sin(t)),(.375*math.cos(t),-.215,z+.375*math.sin(t))],.020,'ink')
            r=.328 if s=='signal' else .206
            disk(0,-.36,z,r,.095,'trim')
            disk(0,-.415,z,r*.87,.042,'mirror' if s=='camera' else 'glow')
            o.hoop(0,-.442,z,r*.90,r*.90,.022,'gold')
            if s=='signal':o.bat(0,-.454,z,r*.70,'ink')
            else:
                disk(-.245,-.34,.79,.052,.04,'silver')
                for x in (-.24,.24):tube('Camera foot',( (x,0,.10),(x,0,.26)),.026,'trim')
        elif s=='oracle':
            b(0,.09,.642,.89,.60,.59,'body')
            b(0,-.24,.678,.76,.09,.39,'ink')
            b(-.021,-.298,.692,.66,.017,.30,'ice')
            for row in range(3):
                for col in range(8):b((col-3.5)*.094,-.14-row*.089,.285,.071,.065,.04,'ink')
            for i in range(6):b(-.22,-.308,.601+i*.032,.19+i*.040,.006,.013,'body')
            o.bat(.137,-.315,.727,.094,'body')
        elif s=='telegraph':
            b(0,0,.25,.90,.81,.27,'body')
            for x in (-.24,.24):
                disk(x,.09,.52,.13,.46,'ink','z')
                for j in range(6):disk(x,.09,.355+j*.049,.138,.019,'trim','z',20)
            tube('Telegraph key lever',[(-.26,-.30,.56),(.04,-.30,.67),(.35,-.30,.63)],.041,'trim')
            disk(.31,-.30,.675,.11,.073,'ink','z')
        elif s=='maze':
            b(0,.07,.52,.86,.57,.76,'trim')
            b(0,-.24,.55,.78,.09,.66,'body')
            lines=[(-.31,.25,-.31,.81),(-.31,.81,.32,.81),(.32,.81,.32,.30),(.32,.30,-.19,.30),(-.19,.30,-.19,.66),
                   (-.19,.66,.18,.66),(.18,.66,.18,.42),(.18,.42,-.063,.42),(-.063,.42,-.063,.55),(-.063,.55,.06,.55)]
            for x,z,u,v in lines:tube('Engraved gold labyrinth',[(x,-.304,z),(u,-.304,v)],.020,'gold')
            bulb(.064,-.329,.55,.043,.056,.044,'stone')
        elif s=='joker':
            b(0,.13,.535,.85,.47,.79,'velvet')
            b(0,-.16,.55,.70,.085,.73,'trim')
            b(0,-.216,.55,.62,.021,.64,'paper')
            for j in (-1,1):
                o.applique([(j*.17,.69),(j*.25,.61),(j*.17,.54),(j*.08,.61)],-.239,'stone')
            tube('Joker smile',[(-.21,-.25,.52),(0,-.25,.40),(.21,-.25,.52)],.031,'body')
            o.text('JOKER',0,-.242,.294,.49,'ink')
        elif s=='grandfather':
            b(0,.06,.49,.75,.63,.76,'shade')
            b(0,-.277,.45,.55,.087,.54,'body')
            o.cylinder((0,.04,.79),'y',[(-.29,.34),(.28,.34)],'wood')
            disk(0,-.275,.79,.253,.053,'trim')
            disk(0,-.314,.79,.210,.022,'paper')
            for j in range(12):
                a=j*TAU/12
                disk(.174*math.sin(a),-.335,.79+.174*math.cos(a),.009,.01,'ink',n=8)
            tube('Clock minute hand',[(0,-.345,.79),(.14,-.345,.835)],.008,'ink')
            tube('Clock hour hand',[(0,-.345,.79),(-.05,-.345,.89)],.010,'ink')
            tube('Suspended pendulum',[(0,-.345,.65),(0,-.345,.32)],.016,'trim')
            disk(0,-.35,.34,.088,.029,'gold')
        else:
            b(0,.046,.21,.86,.83,.18,'ink')
            for x in (-.29,.29):tube('Iron press upright',[(x,.08,.28),(x,.08,.83)],.063,'body')
            b(0,.08,.81,.78,.23,.10,'body')
            disk(0,0,.58,.075,.38,'silver','z')
            tube('Press handle',[(-.05,0,.80),(.15,-.15,.92),(.39,-.19,.92)],.035)
            b(0,0,.30,.45,.33,.038,'paper')
        if s!='joker':o.badge(z=.126,y=-.430)
    elif s in ('punch','tea','decanter','phonograph','scales','umbrella','regalia'):
        o.foot('shade',.11,.96,.88)
        if s=='punch':
            o.cylinder((0,0,0),'z',[(.13,.19),(.19,.23),(.24,.15),(.32,.21),(.47,.32),(.62,.38),(.68,.38),(.70,.34),(.64,.33),(.46,.24),(.37,.08)],'silver')
            o.hoop(0,0,.68,.384,.384,.023,'trim',True)
            for side in (-1,1):
                o.hoop(side*.355,0,.48,.095,.125,.022,'trim')
                disk(side*.25,-.30,.21,.102,.17,'silver','z')
                disk(side*.25,-.30,.29,.111,.040,'gold','z')
        elif s=='tea':
            bulb(-.04,.08,.44,.29,.24,.22,'paper')
            disk(-.04,.08,.61,.197,.075,'trim','z')
            bulb(-.04,.08,.69,.069,.063,.055,'body')
            tube('Curving teapot spout',[(.16,.08,.39),(.26,.08,.42),(.37,.08,.63),(.46,.08,.66)],.063,'paper')
            o.hoop(-.33,.08,.45,.132,.172,.037,'paper')
            for x in (-.26,.28):
                o.cylinder((x,-.26,0),'z',[(.16,.091),(.20,.086),(.36,.12),(.37,.10),(.29,.072),(.21,.05)],'paper')
                disk(x,-.26,.167,.154,.035,'trim','z')
        elif s=='decanter':
            o.cylinder((0,0,0),'z',[(.11,.26),(.17,.32),(.39,.35),(.56,.27),(.63,.13),(.83,.106),(.87,.129)],'mirror',12)
            o.gem(0,0,.83,.122,'ice')
            for j in range(10):
                a=j*TAU/10
                tube('Cut crystal flute',[(.23*math.cos(a),.23*math.sin(a),.18),(.342*math.cos(a),.342*math.sin(a),.38),(.23*math.cos(a),.23*math.sin(a),.56)],.013,'ice')
            o.bat(0,-.354,.38,.105,'gold')
        elif s=='phonograph':
            b(0,0,.225,.85,.78,.20,'shade')
            disk(-.12,.02,.35,.24,.038,'ink','z')
            for r in (.12,.15,.19,.218):o.hoop(-.12,.02,.372,r,r,.004,'silver',True)
            disk(-.12,.02,.376,.066,.012,'stone','z')
            tube('Curved tonearm',[(.27,.23,.30),(.30,.20,.52),(.24,.05,.60),(.08,-.055,.48)],.032)
            o.cylinder((.09,.059,.69),'y',[(-.14,.06),(-.07,.12),(.05,.16),(.31,.31),(.37,.365),(.388,.345),(.31,.331),(.11,.205),(-.03,.085)],'trim',32)
            o.hoop(.09,-.326,.69,.362,.362,.018,'gold')
        elif s=='scales':
            o.cylinder((0,0,0),'z',[(.11,.17),(.18,.18),(.22,.079),(.40,.070),(.77,.047),(.82,.061)],'trim')
            tube('Overhead balanced beam',[(-.44,0,.74),(-.29,0,.83),(0,0,.79),(.29,0,.83),(.44,0,.74)],.029)
            for x in (-.32,.32):
                for dx in (-.132,.132):tube('Individual pan chain',[(x,0,.76),(x+dx,0,.34)],.012,'gold')
                o.cylinder((x,0,0),'z',[(.26,.048),(.29,.13),(.34,.16),(.36,.16),(.39,.15),(.33,.12)],'trim')
            b(0,-.046,.82,.055,.087,.13,'ink')
        else:
            o.cylinder((0,0,0),'z',[(.13,.26),(.17,.29),(.23,.22),(.60,.26),(.63,.27),(.64,.23)],'body')
            for sign in (-1,1):
                tube('Upright rolled umbrella',[(sign*.10,0,.15),(sign*.15,0,.57),(sign*.19,0,.86),(sign*.30,0,.95),(sign*.34,0,.88)],.037,'silver' if s=='umbrella' else 'gold')
            if s=='regalia':
                o.cylinder((0,0,0),'z',[(.30,.11),(.43,.18),(.59,.23),(.68,.29),(.72,.38),(.78,.27),(.82,.055)],'velvet',16)
                for j in range(8):
                    a=j*TAU/8
                    tube('Embossed canopy rib',[(.355*math.cos(a),.355*math.sin(a),.723),(0,0,.82)],.011,'gold')
        o.badge(y=-.423,z=.13)
    elif s in ('puppet','mallet','mask','cowl','knight','bane','idol','award','diamond','mini'):
        o.foot('velvet' if s in ('cowl','knight','diamond','puppet','bane') else 'shade',.13,.94,.88)
        if s=='diamond':
            o.gem(0,0,.29,.37,'ice')
            o.cylinder((0,0,0),'z',[(.15,.28),(.24,.20),(.28,.22)],'ink')
            for i in range(5):
                t=i*TAU/5
                tube('Claw setting',[(.19*math.cos(t),.19*math.sin(t),.20),(.36*math.cos(t),.36*math.sin(t),.44),(.285*math.cos(t),.285*math.sin(t),.57)],.022,'gold')
        elif s=='puppet':
            bulb(0,0,.47,.17,.13,.21,'stone')
            bulb(0,-.016,.72,.16,.14,.124,'paper')
            for sign in (-1,1):
                tube('Jointed painted wooden arm',[(sign*.10,0,.52),(sign*.27,0,.45),(sign*.30,0,.55)],.038,'body')
                tube('Hanging marionette leg',[(sign*.11,0,.38),(sign*.16,0,.26),(sign*.10,-.087,.15)],.04,'ink')
                tube('Copper suspension line',[(sign*.29,0,.54),(sign*.24,0,.94)],.006,'silver')
                bulb(sign*.18,0,.80,.103,.082,.052,'body')
                disk(sign*.055,-.141,.73,.026,.020,'ink',n=10)
            b(0,0,.955,.60,.07,.027,'wood')
        elif s=='mallet':
            tube('Slanted ash mallet shaft',[(-.19,0,.19),(-.06,0,.41),(.07,0,.65)],.064,'wood')
            for j in range(5):b(-.17+j*.024,-.04,.225+j*.028,.14,.109,.037,'red')
            o.cylinder((.06,0,.69),'x',[(-.40,.12),(-.35,.18),(.29,.18),(.35,.12)],'body')
            for x in (-.30,.34):
                disk(x,0,.69,.185,.081,'trim','x')
            o.text('GOOD NIGHT',.06,-.188,.64,.48,'paper')
            o.applique([(-.08,.80),(-.02,.74),(-.08,.69),(-.14,.75)],-.184,'ink')
        elif s=='mini':
            b(0,0,.25,.70,.73,.21,'body')
            for x in (-.38,.38):
                for y in (-.28,.29):
                    o.disk(x,y,.228,.105,.14,'rubber','x',20)
                    o.disk(x+math.copysign(.08,x),y,.228,.067,.028,'silver','x',16)
                o.applique([(x*.85,.308),(x,.80),(x*.34,.44),(x*.44,.30)],.27,'body')
            o.loft([o.outline(0,.005,z,a,d,24,.6) for z,a,d in [(.32,.35,.41),(.40,.33,.38),(.48,.21,.24),(.58,.14,.14)]],'body')
            b(0,-.073,.49,.29,.085,.12,'mirror')
            b(0,-.42,.281,.21,.07,.090,'silver')
            for x in (-.27,.27):disk(x,-.39,.341,.068,.029,'glow')
            o.bat(0,-.428,.28,.080)
        elif s in ('idol','award'):
            bulb(0,.015,.38,.228,.21,.24,'body')
            bulb(0,.043,.69,.221,.18,.17,'body')
            if s=='idol':
                bulb(0,-.198,.63,.166,.16,.094,'leaf')
                for i in range(5):
                    x=(i-2)*.052
                    o.applique([(x-.02,.601),(x,.541),(x+.027,.61)],-.294,'paper')
            else:
                for j in range(5):
                    a=j*TAU/5
                    bulb(.21*math.cos(a),.14*math.sin(a),.57+j*.044,.097,.09,.105,'wood')
            for x in (-.105,.105):bulb(x,-.10,.732,.041,.059,.031,'glow' if s=='idol' else 'ink')
        else:
            o.cylinder((0,.07,0),'z',[(.12,.245),(.16,.22),(.21,.14),(.28,.126),(.34,.18)],'ink',20)
            z=.56
            bulb(0,.06,z,.335,.296,.325,'body')
            if s in ('cowl','knight'):
                o.applique([(-.28,.73),(-.26,.96),(-.12,.82),(.12,.82),(.26,.96),(.28,.73),(.28,.48),(.17,.38),(-.17,.38),(-.28,.48)],-.119,'body')
                for sign in (-1,1):
                    o.applique([(sign*.042,.623),(sign*.26,.685),(sign*.23,.594),(sign*.071,.583)],-.266,'ink')
                    o.applique([(sign*.087,.616),(sign*.235,.65),(sign*.207,.61)],-.286,'paper' if s=='knight' else 'gold')
                o.applique([(-.18,.55),(0,.51),(.18,.55),(.16,.42),(0,.372),(-.16,.42)],-.249,'silver' if s=='knight' else 'stone')
            else:
                for x in (-.135,.135):
                    o.hoop(x,-.215,.67,.100,.077,.025,'ink')
                    bulb(x,-.216,.667,.065,.029,.055,'red' if s=='bane' else 'paper')
                bulb(0,-.246,.485,.20,.11,.12,'ink' if s=='bane' else 'wood')
                for x in (-.13,-.065,0,.065,.13):
                    tube('Sewn or vented mouth',[ (x,-.334,.47),(x,-.348,.536)],.014,'silver' if s=='bane' else 'ink')
                if s=='bane':
                    for side in (-1,1):
                        tube('Ceremonial return hose',[(side*.14,-.26,.44),(side*.35,-.11,.43),(side*.41,.04,.63),(side*.26,.10,.81)],.038,'leaf')
                else:
                    for side in (-1,1):
                        for j in range(5):
                            tube('Frayed sewn burlap',[(side*(.23+j*.016),-.08,.59),(side*(.27+j*.018),-.04,.43)],.009,'paper')
        o.badge(z=.13,y=-.418)
    else:
        raise ValueError(f'Unsculpted relic {s}')


def motorcar(o):
    b=o.box; l=o.line; t=math.tau
    o.palette.update({
        'body':material('Raven midnight petrol enamel','#23424d',.24,.18),
        'fender':material('Baked black enamel fenders','#292a35',.29,.28),
        'red':material('Oxblood buttoned hide','#713543',.54,.03),
        'trim':material('Hand-burnished coach brass','#bd935c',.29,.57),
        'silver':material('Nickel-plated trim','#a5aaa9',.34,.50),
        'shade':material('Polished Madagascar walnut','#402f34',.48,.03),
    })
    # Coachbuilder's continuous body buck. Stations describe wheel arch clearance and
    # the taper from cast radiator to the open four-seat passenger compartment.
    stations=[(-.466,.242,.415,.665),(-.448,.251,.402,.695),(-.355,.267,.385,.728),(-.175,.292,.362,.771),
              (-.104,.326,.331,.785),(.014,.359,.325,.782),(.116,.386,.326,.760),
              (.273,.398,.357,.731),(.376,.355,.408,.722),(.425,.295,.466,.703)]
    shell=[]
    for y,w,lo,hi in stations:
        rim=[(-.86,0),(.86,0),(1,.16),(1,.66),(.92,.88),(.76,1),(-.76,1),(-.92,.88),(-1,.66),(-1,.16)]
        # The front bonnet is closed. The passenger tub has a broad cut-down step-in door.
        shell.append([(x*w,y,lo+(hi-lo)*z) for x,z in rim])
    o.loft(shell[:5],'body')
    for side in (-1,1):
        loops=[]
        for y,w,lo,hi in stations[4:]:
            loops.append([(side*w*x,y,lo+(hi-lo)*z) for x,z in ((.79,0),(1,.12),(1,.69),(.95,.91),(.82,.96),(.76,.77),(.79,.18))])
        if side<0:loops=[list(reversed(loop)) for loop in loops]
        o.loft(loops,'body')
    b(0,.151,.39,.672,.49,.10,'shade')
    b(0,.392,.57,.53,.074,.26,'body')
    b(0,-.096,.616,.61,.040,.32,'shade')
    b(0,-.026,.755,.67,.151,.047,'shade')
    for y in (-.07,.38):b(0,y,.338,.73,.074,.059,'ink')
    for side in (-1,1):
        x=side*.313
        l('Steel chassis rail',[(x,-.435,.33),(x,-.293,.29),(x,.29,.29),(x,.417,.36)],.028,'ink')
        b(side*.39,.008,.322,.157,.335,.050,'shade')
        l('Brass running-board edge',[(side*.464,-.16,.349),(side*.464,.19,.349)],.009,'trim')
        for j in range(9):b(side*.405,-.136+j*.032,.35,.102,.008,.009,'ink')
        l('Ivory hand-painted coachline',[(side*w*1.002,y-.003,.50+(hi-.65)*.48) for y,w,lo,hi in stations],.0058,'gold')
        l('Passenger door seam',[(side*.379,.024,.69),(side*.382,.024,.454),(side*.393,.217,.441),(side*.399,.22,.69)],.0048,'ink')
        l('Latched brass coach door handle',[(side*.403,.163,.658),(side*.431,.178,.659),(side*.423,.216,.663)],.010,'trim')
        for j in range(12):
            y=-.383+j*.0213
            l('Stamped bonnet vent',[(side*(.256+j*.0042),y,.533),(side*(.266+j*.0042),y+.009,.626)],.0048,'ink')
        l('Raised bonnet hinge rail',[(side*.195,-.448,.665),(side*.212,-.31,.722),(side*.225,-.112,.763)],.009,'trim')
        b(side*.292,-.047,.690,.041,.040,.104,'trim')
        b(side*.351,.146,.774,.078,.47,.039,'shade')
        # Sculpted, full-length wheel wings follow the tire sweeps.
        for end,center,radius in [('front',-.303,.219),('rear',.303,.237)]:
            ry=radius*o.h/o.d
            for j in range(3):
                x=side*(.369+j*.046)
                pts=[]
                for step in range(28):
                    a=(-.20+step*3.60/27)
                    pts.append((x,center+(ry+.012)*math.cos(a),radius+(radius+.091-j*.007)*math.sin(a)))
                if j==0:fender=[pts]
                else:fender.append(pts)
            faces=[]
            for band in range(2):
                for j in range(27):
                    k=band*28+j
                    faces.append((k,k+1,k+29,k+28) if side>0 else (k+28,k+29,k+1,k))
            o.add(sum(fender,[]),faces,'fender',True)
            inner=[(x,y,z-.017) for x,y,z in sum(fender,[])]
            o.add(inner,[tuple(reversed(face)) for face in faces],'fender',True)
            l('Rolled fender lip',fender[-1],.010,'trim')
            for x,thick in ((side*.421,.046),):
                loops=[]
                for offset,edge in [(-.039,.87),(-.030,.97),(0,1),(.030,.97),(.039,.87),(.026,.80),(-.026,.80)]:
                    loops.append([(x+offset,center+ry*edge*math.cos(j*t/40),radius+radius*edge*math.sin(j*t/40)) for j in range(40)])
                o.loft([*loops,loops[0]],'rubber',False)
                l('Coach wheel rim',[(x,center+ry*.833*math.cos(j*t/36),radius+radius*.833*math.sin(j*t/36)) for j in range(36)],.016,'trim',True)
                for j in range(14):
                    a=j*t/14
                    u,v=math.cos(a),math.sin(a)
                    l('Tapered ash wheel spoke',[(x,center+ry*.22*u,radius+radius*.22*v),
                       (x-side*.015,center+ry*.46*u,radius+radius*.46*v),(x,center+ry*.82*u,radius+radius*.82*v)],.010,'wood')
                o.cylinder((x,center,radius),'x',[(-.059,.047),(-.034,.061),(.034,.061),(.057,.047)],'ink',18)
                o.disk(x+side*.057,center,radius,.047,.021,'trim','x',20)
            l('Visible leaf spring',[(side*.295,center-.112,.327),(side*.295,center,.269),(side*.295,center+.112,.326)],.017,'ink')
            l('Forged spring shackle',[(side*.29,center,.27),(side*.399,center,radius)],.014,'silver')
        # Brass lighting buckets and cage mounts.
        x=side*.314
        l('Headlamp iron bracket',[(side*.267,-.371,.531),(x,-.405,.618),(x,-.410,.710)],.020,'ink')
        o.cylinder((x,-.420,.722),'y',[(-.041,.062),(-.01,.092),(.049,.099),(.072,.092)],'trim')
        o.disk(x,-.503,.722,.082,.021,'glow','y',28)
        o.hoop(x,-.514,.722,.080,.080,.010,'silver')
        for j in range(4):
            k=(j+1)*.025-.062
            l('Headlamp lens fluting',[(x+k,-.517,.682),(x+k,-.517,.764)],.0027,'gold')
        o.disk(side*.319,.426,.587,.044,.04,'stone','y',20)
    # Radiator ribs angle the polished edges into the surrounding dark shell.
    b(0,-.471,.562,.492,.055,.288,'trim')
    b(0,-.502,.562,.424,.028,.247,'ink')
    for j in range(15):
        x=(j-7)*.026
        l('Vertical radiator grille',[(x,-.52,.449),(x,-.527,.676)],.0036,'silver')
    o.hoop(0,-.535,.627,.073,.045,.009,'trim')
    o.bat(0,-.545,.626,.045,'gold')
    o.disk(0,-.461,.725,.036,.043,'trim','z')
    l('Radiator cap wings',[(-.070,-.461,.752),(-.027,-.461,.745),(0,-.461,.772),(.027,-.461,.745),(.070,-.461,.752)],.007,'gold')
    b(0,-.52,.390,.214,.035,.052,'ink')
    o.text('W 1898',0,-.541,.371,.175,'gold')
    for row,y in enumerate((.062,.292)):
        b(0,y,.532,.65,.142,.093,'red',.35)
        b(0,y+.065,.660,.654,.081,.23,'red',.38)
        for j in range(9):
            x=(j-4)*.067
            l('Tufted leather seat channel',[(x,y+.019,.56),(x,y+.016,.64),(x,y+.022,.732)],.005,'shade')
            o.bulb(x,y+.011,.648,.009,.009,.011,'red',10)
        l('Hand-stitched leather piping',[(-.315,y+.025,.574),(-.315,y+.026,.738),(0,y+.024,.779),
                            (.315,y+.026,.738),(.315,y+.025,.574)],.009,'red')
    for x in (-.257,-.156,-.086):
        o.disk(x,-.056,.676,.037,.024,'trim')
        o.disk(x,-.073,.676,.028,.013,'paper')
        l('Dashboard gauge needle',[(x,-.084,.674),(x+.011,-.085,.686)],.003,'ink')
    l('Raked steering column',[(.139,-.095,.604),(.151,-.011,.714),(.152,.023,.79)],.016,'trim')
    o.hoop(.152,.024,.802,.099,.086,.013,'wood')
    for k in range(3):
        a=k*t/3
        l('Steering wheel brass spider',[(.152,.024,.802),(.152+.083*math.cos(a),.024,.802+.078*math.sin(a))],.006,'trim')
    for x in (-.315,.315):
        l('Folding windscreen quarter frame',[(x,-.103,.776),(x,-.109,.867),(x,-.152,.937)],.012,'trim')
    l('Windscreen brass top rail',[(-.315,-.152,.936),(0,-.152,.954),(.315,-.152,.936)],.013,'trim')
    glass=material('Coach windscreen pale glass','#aed0d9',.21,.05)
    glass.diffuse_color=(*glass.diffuse_color[:3],.30)
    glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.30
    o.palette['glass']=glass
    o.add([(-.305,-.106,.777),(.305,-.106,.777),(.305,-.152,.936),(0,-.155,.95),(-.305,-.152,.936)],
          [(0,1,2,3,4),(4,3,2,1,0)],'glass')
    b(0,.424,.655,.53,.099,.115,'shade')
    for x in (-.21,.21):
        l('Rear leather tool roll strap',[(x,.365,.716),(x,.470,.718),(x,.481,.611)],.014,'red')
        b(x,.482,.65,.045,.020,.034,'trim')


def main():
    selected=list(range(len(SETS)))
    if '--' in sys.argv:
        selected=[int(arg) for arg in sys.argv[sys.argv.index('--')+1:]] or selected
    for index in selected:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        batch=SETS[index]
        for item in batch['items']:
            sculpt=Sculpture(item)
            (motorcar if item['kind']=='motorcar' else draw_relic)(sculpt)
            sculpt.finish()
        path=ROOT/batch['path']
        path.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory() as folder:
            glb=Path(folder)/'art.glb'
            bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_apply=True,export_texcoords=False)
            path.write_bytes(gzip.compress(glb.read_bytes(),compresslevel=9,mtime=0))
        print(f'{path.name}: {len(batch["items"])} sculpts, {path.stat().st_size:,} bytes',flush=True)


if __name__=='__main__':
    main()
