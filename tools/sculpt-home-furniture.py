"""Author the Gotham home collection and both states of each rug."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy
from mathutils import Vector
from mathutils.noise import noise

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('prop_art', Path(__file__).with_name('sculpt-loot-showcase.py'))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
sets = json.loads((ROOT/'home-furniture.js').read_text().split(' = ', 1)[1].strip().rstrip(';'))
TAU = math.tau


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def mesh(name, vertices, faces, material, parent, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.parent = parent
    ob.data.materials.append(material)
    for p in data.polygons:
        p.use_smooth = smooth
    return ob


def model(entry):
    form, style = entry['form'], entry['style']
    w, h, d = entry['size']
    root = empty('prop-'+entry['id'])
    parent = root
    fabric = form in ('sofa', 'armchair', 'ottoman', 'rug', 'bed', 'screen')
    base = art.material(entry['name']+' main finish',entry['color'][1:],.88 if fabric else .48)
    trim = art.material(entry['name']+' contrast finish',entry['accent'][1:],.44,.23)
    shadow = art.material('Blackened iron','242631',.62,.32)
    linen = art.material('Warm linen and opal glass','e5ceac',.85)
    brass = art.material('Aged brass hardware','bc9255',.38,.55)
    steel = art.material('Satin forged steel','9a9eaa',.34,.5)
    smoke = art.material('Tempered smoked glass','26303d',.22,.40)
    signature = art.material('Dark woven Gotham motifs','282735',.88)

    def mount(obj):
        obj.parent=parent
        return obj

    def box(name,xyz,size,mat=base,r=.017,tilt=0):
        return mount(art.block(name,xyz,size,mat,r,tilt))

    def sphere(name,xyz,size,mat=base,n=16):
        return mount(art.ell(name,xyz,size,mat,segments=n))

    def path(name,points,r,mat=trim,loop=False):
        return mount(art.path(name,points,r,mat,loop=loop,smooth=False))

    def cylinder(name,xyz,r,t,mat=base,axis='z',n=24):
        obj=mount(art.drum(name,xyz,r,t,mat,vertices=n,face=axis=='y'))
        if axis=='x':
            obj.rotation_euler.y=math.pi/2
        return obj

    def lathe(name,xy,profile,mat=base,axis='z',steps=32):
        verts=[]
        for z,r in profile:
            for i in range(steps):
                a=TAU*i/steps
                u,v=r*math.cos(a),r*math.sin(a)
                verts.append((xy[0]+u,xy[1]+v,z) if axis=='z' else (xy[0]+u,z,xy[1]+v))
        faces=[tuple(range(steps-1,-1,-1))]
        for k in range(len(profile)-1):
            for j in range(steps):
                p=k*steps+j
                q=k*steps+(j+1)%steps
                faces.append((p,q,q+steps,p+steps))
        faces.append(tuple(range(len(verts)-steps,len(verts))))
        return mesh(name,verts,faces,mat,parent,True)

    def outline(width,depth,y=0,z=0,kind='soft',n=48):
        points=[]
        for j in range(n):
            a=j*TAU/n
            x,k=math.cos(a),math.sin(a)
            exponent=.48 if kind=='soft' else 1
            points.append((width/2*math.copysign(abs(x)**exponent,x),
                y+depth/2*math.copysign(abs(k)**exponent,k),z))
        return points

    def slab(name,width,depth,y,z,t,mat,kind='soft'):
        loops=[outline(width*f,depth*f,y,z+dz,kind,32) for f,dz in ((.95,-t/2),(1,-t*.24),(1,t*.24),(.95,t/2))]
        pts=sum(loops,[])
        n=len(loops[0])
        faces=[tuple(range(n-1,-1,-1))]
        for k in range(3):
            for j in range(n):
                p=k*n+j
                q=k*n+(j+1)%n
                faces.append((p,q,q+n,p+n))
        faces.append(tuple(range(3*n,4*n)))
        return mesh(name,pts,faces,mat,parent,True)

    def straight(name,a,b,r,mat=trim):
        return path(name,[a,b],r,mat)

    def turnleg(x,y,height,mat=trim):
        lathe('Turned solid leg',(x,y),[(0,.019),(.025,.023),(height*.40,.031),
            (height*.65,.025),(height*.86,.044),(height,.040)],mat,steps=16)

    def feet(height,mat=shadow):
        for x in (-w*.375,w*.375):
            for y in (-d*.335,d*.335):
                turnleg(x,y,height,mat)
                box('Inset solid leg mounting block',(x,y,height-.025),(.12,.13,.063),mat,.013)

    def crest(x,y,z,r,mat=brass,floor=False):
        pts=[(-1,.19),(-.66,.13),(-.50,.31),(-.30,.01),(-.14,-.01),(-.10,.32),
             (-.03,.18),(.03,.18),(.10,.32),(.14,-.01),(.30,.01),(.50,.31),(.66,.13),
             (1,.19),(.71,-.16),(.53,-.12),(.39,-.22),(.30,-.14),(.16,-.22),
             (0,-.37),(-.16,-.22),(-.30,-.14),(-.39,-.22),(-.53,-.12),(-.71,-.16)]
        vertices=[(x+a*r,y+b*r,z) if floor else (x+a*r,y,z+b*r) for a,b in pts]
        # Radial triangles keep the concave embroidered outline intact in glTF.
        vertices.append((x,y,z))
        return mesh('Bat emblem',(vertices),[(len(pts),i,(i+1)%len(pts)) for i in range(len(pts))],mat,parent)

    def stripes(points,mat=trim):
        for a,b in zip(points[::2],points[1::2]):
            straight('Inset piping',a,b,.004,mat)

    if form in ('sofa','armchair','diningChair','bench'):
        sofa=form=='sofa'
        chair=form=='diningChair'
        bench=form=='bench'
        deck=.43 if chair else .41 if bench else .37
        rounded=style in ('shell','chester','wing','club')
        lower=.26 if chair or bench else .18 if style in ('cane','deco') else .115
        feet(lower+.052,trim if style not in ('diner','rail') else steel)
        slab('Shaped seat frame',w*.94,d*.89,0,(deck+lower)/2,deck-lower,trim if chair or style=='cane' else base)
        n=3 if sofa else 1
        use=.78 if rounded else .87
        for i in range(n):
            cx=w*use*((i+.5)/n-.5)
            cushion=slab('Lofted seat cushion',w*use/n*.96,d*.72,-d*.075,deck+.051,.11,
                trim if style in ('cane','rail') else base)
            cushion.location.x=cx
            coords=[(cx+x,y,z) for x,y,z in outline(w*use/n*.95,d*.716,-d*.075,deck+.065)]
            path('Continuous seat welt',coords,.005,trim if style!='chester' else shadow,True)
        if style in ('shell','wing','club','chester'):
            # Panels vary in height and depth to create a continuous sculpted back.
            columns=9 if sofa else 5
            for j in range(columns):
                q=2*(j+.5)/columns-1
                top=h-(abs(q)*(.12 if style=='shell' else .055))
                cy=d*(.331-abs(q)**2*(.15 if style in ('shell','club') else .055))
                x=w*.89*q/2
                panel=box('Shaped upholstered back panel',(x,cy,(top+deck)/2),(
                    w*.98/columns,d*.23,top-deck),base,.062,tilt=q*.11 if style=='shell' else 0)
                panel.rotation_euler.x=-.09
                straight('Back channel seam',(x,cy-d*.123,deck+.10),(x,cy-d*.134,top-.058),.0037,trim if style=='shell' else shadow)
                if style=='chester':
                    for z in (.55,.67):
                        sphere('Deep-set tuft button',(x,cy-d*.132,z),(.015,.009,.016),shadow,10)
            for sign in (-1,1):
                x=sign*w*.44
                span=(deck+.20) if style!='wing' else (h-.11)
                if style=='wing':
                    box('Tapered wing cheek',(x,d*.17,(deck+span)/2),
                        (w*.118,d*.37,span-deck),base,.054,tilt=-sign*.09)
                else:
                    slab('Swept upholstered arm',w*.13,d*.91,0,deck+.135,.25,base).location.x=x
                if style=='chester':
                    cyl=cylinder('Rolled leather arm',(x,-d*.03,deck+.24),.095,d*.83,base,'y',20)
                    for y in (-d*.43,d*.37):
                        sphere('Leather roll end',(x,y,deck+.24),(.090,.027,.092),trim,16)
                for j in range(6 if style in ('chester','wing') else 0):
                    sphere('Brass nailhead',(x,-d*.435,deck+.035+j*.025),(.008,.006,.008),brass,8)
        else:
            if style=='diner':
                panel=box('Pressed chrome seat back',(0,d*.29,h*.83),(w*.88,.082,h*.27),steel,.035)
                panel.rotation_euler.x=-.16
                box('Two tone vinyl inset',(0,d*.237,h*.83),(w*.77,.034,h*.204),base,.016)
                for x in (-w*.38,w*.38):
                    straight('Tubular chrome upright',(x,d*.25,.31),(x,d*.30,h*.83),.019,steel)
            else:
                for x in (-w*.47,w*.47):
                    straight('Rear stanchion',(x,d*.34,.21),(x,d*.39,h*.93),.023,trim)
                for z in (deck+.15,h*.91):
                    path('Crest rail',[(-w*.47,d*.38,z),(-w*.24,d*.397,z+.035),(0,d*.41,z+.052),
                        (w*.24,d*.397,z+.035),(w*.47,d*.38,z)],.022,trim)
                for j in range(9 if style!='deco' else 13):
                    q=(j-((8 if style!='deco' else 12)/2))/(8 if style!='deco' else 12)
                    foot=q*w*(.38 if style=='fan' else .88)
                    straight('Cane back spline' if style=='cane' else 'Fanback splat',(foot,d*.365,deck+.15),
                        (q*w*.89,d*.395,h*.93+.031*math.cos(q*math.pi)),.010 if style=='cane' else .013,trim)
                if style in ('deco','cane','rail'):
                    for x in (-w*.45,w*.45):
                        path('Hardwood armrest',[(x,d*.36,deck+.22),(x,-d*.31,deck+.20),(x,-d*.36,deck-.01)],.023,trim)
            if style=='deco':
                for x in (-w*.30,-w*.10,w*.10,w*.30):
                    box('Tailored back cushion',(x,d*.278,h*.69),(w*.18,d*.165,h*.43),base,.054)
                crest(0,d*.464,h*.78,.060)
            if style=='fan':
                crest(0,d*.348,h*.83,.070)

    elif form in ('coffee','diningTable','island'):
        z=h-.041
        roundtop=style=='bistro'
        if style in ('bistro','crescent'):
            slab('Sculpted radial top',w,d,0,z,.074,base,'round')
            for f in (.80,.92):
                path('Inlaid elliptical border',outline(w*f,d*f,0,h-.003,'round'),.0064,trim,True)
            for row in (.22,.40,.60):
                for side in (-1,1):
                    path('Fan inlay',[(0,side*d*.36,h-.001),(side*w*row*.45,0,h-.001),
                        (0,-side*d*.37,h-.001)],.0045,trim)
        else:
            slab('Beveled hardwood worktop',w,d,0,z,.081,trim if form=='island' else base)
            path('Brass edge band',outline(w*.97,d*.97,0,h-.057),.006,trim,True)
            for i in range(4 if form=='island' else 2):
                y=d*((i+1)/(5 if form=='island' else 3)-.5)*.78
                straight('Joined plank line',(-w*.41,y,h+.001),(w*.41,y,h+.001),.0035,shadow)
        if roundtop or style=='crescent':
            cylinder('Wide foot', (0,0,.035),min(w,d)*.34,.061,shadow)
            lathe('Turned fluted pedestal',(0,0),[(.052,.12),(.13,.13),(.22,.071),(h*.70,.052),(h-.038,.108)],trim)
            for a in range(6):
                t=a*TAU/6
                straight('Stem fluting',(.056*math.cos(t),.056*math.sin(t),.177),
                    (.052*math.cos(t),.052*math.sin(t),h*.85),.006,base)
        elif style=='trestle':
            for x in (-w*.34,w*.34):
                box('Trestle foot',(x,0,.065),(.15,d*.87,.13),trim,.034)
                box('Carved trestle riser',(x,0,h*.48),(.102,d*.27,h*.91),base,.026)
                for y in (-d*.29,d*.29):
                    straight('Diagonal brace',(x,y,.16),(x,y*.42,h-.098),.044,base)
            box('Through-tenon stretcher',(0,0,h*.33),(w*.77,.123,.10),trim,.018)
        else:
            feet(h-.052, steel if style=='foundry' else shadow)
            for y in (-d*.43,d*.43):
                box('Lower table apron',(0,y,h-.118),(w*.85,.045,.112),base,.007)
            if style in ('foundry','block'):
                slab('Inset lower shelf',w*.89,d*.84,0,h*.30,.043,base)
                for x in (-w*.35,-w*.23,w*.23,w*.35):
                    sphere('Set-in metal rivet',(x,-d*.454,h-.117),(.014,.006,.014),brass,8)
            if style=='block':
                for x in (-w*.23,w*.23):
                    box('Utility drawer face',(x,-d*.455,h-.155),(w*.40,.052,.127),base,.012)
                    straight('Drawer handle',(x-.08,-d*.49,h-.15),(x+.08,-d*.49,h-.15),.012,brass)

    elif form=='lamp':
        if style=='signal':
            for k in range(3):
                a=TAU*k/3
                foot=(math.cos(a)*w*.49,math.sin(a)*w*.49,.03)
                straight('Extended surveyor tripod leg',foot,(0,0,h*.59),.021,shadow)
                sphere('Rubber tripod cap',foot,(.037,.037,.032),base,12)
            straight('Telescope extension',(0,0,h*.50),(0,0,h*.79),.023,steel)
            cylinder('Vented aluminium spotlight',(0,.001,h*.82),w*.43,.242,base,'y')
            cylinder('Focus collar',(0,-.124,h*.82),w*.457,.043,trim,'y')
            cylinder('Frosted searchlight lens',(0,-.154,h*.82),w*.384,.024,linen,'y')
            crest(0,-.169,h*.82,w*.32,shadow)
            for x in (-w*.46,w*.46):
                straight('Adjustable spotlight yoke',(0,0,h*.67),(x,0,h*.82),.022,brass)
        else:
            cylinder('Weighted plinth',(0,0,.04),w*.44,.078,base)
            cylinder('Plinth accent',(0,0,.073),w*.41,.019,trim)
            if style=='arc':
                pts=[(0,0,z*h) for z in (.05,.26,.54,.75)]+[(0,-d*.42*(1-math.cos(a)),h*(.75+.25*math.sin(a))) for a in (0,.33,.66,.99,1.31,1.57)]
                path('Sweeping tubular arm',pts,.023,trim)
                lathe('Brass shade bell',(0,-d*.42),[(h*.82,w*.45),(h*.85,w*.44),(h*.94,w*.31),(h*.99,w*.117)],base)
                cylinder('Pale shade lining',(0,-d*.42,h*.825),w*.42,.014,linen)
            elif style=='opal':
                lathe('Cast torchiere stem',(0,0),[(.08,.06),(.22,.037),(h*.70,.020),(h*.83,.035),(h*.89,.078)],trim)
                lathe('Upturned opal shade',(0,0),[(h*.87,.069),(h*.91,.121),(h*.96,.188),(h*.998,.214)],linen)
                cylinder('Cast shade rim',(0,0,h*.996),.218,.016,trim)
            else:
                straight('Brass lamp stem',(0,0,.08),(0,0,h*.90),.022,trim)
                for z in (.115,h*.79):
                    cylinder('Decorative stem collar',(0,0,z),.048,.059,base)
                hues=[base,trim,art.material('Blue glass insets','4c7792',.38),linen]
                for i in range(20):
                    a,b=TAU*i/20,TAU*(i+1)/20
                    c=(a+b)*.5
                    point=lambda angle,r,z:(r*math.cos(angle),r*math.sin(angle),h*z)
                    pts=[point(a,w*.48,.82),point(b,w*.48,.82),point(b,w*.26,.88),point(b,w*.11,.97),point(a,w*.11,.97),point(a,w*.26,.88),point(c,w*.358,.884)]
                    for j in range(6):
                        mesh('Individual stained glass panel',pts,[(6,j,(j+1)%6)],hues[(i+j*3+(i%2))%len(hues)],parent)
                    path('Lead seam',[pts[0],pts[5],pts[4]],.007,shadow)
                    straight('Lead lattice',pts[5],pts[2],.006,shadow)
                cylinder('Crown finial',(0,0,h*.974),.058,.042,trim)
                cylinder('Shade rim',(0,0,h*.821),w*.48,.018,trim)
        straight('Small pull chain',(.072,0,h*.82),(.072,0,h*.69),.0045,brass)
        sphere('Pull chain finial',(.072,0,h*.68),(.011,.011,.023),brass,10)

    elif form in ('stove','fridge','microwave'):
        plinth=.030 if form=='microwave' else .052
        top=h*.97
        feet(plinth+.019)
        box('Enamel appliance shell',(0,d*.035,(top+plinth)*.5),(w*.98,d*.89,top-plinth),base,.062 if style=='retro' else .031)
        if form=='stove':
            box('Control deck',(0,.006,h*.918),(w,d*.99,.067),shadow,.015)
            for x in (-w*.245,w*.245):
                for y in (-d*.228,d*.228):
                    if style=='gas':
                        cylinder('Sealed gas burner',(x,y,h*.964),w*.108,.045,shadow)
                        cylinder('Burner cap',(x,y,h*.988),w*.067,.034,steel)
                        for dx,dy in ((-.12,0),(.12,0),(0,-.12),(0,.12)):
                            straight('Cast pan support',(x+dx,y+dy,h*.999),(x+dx*.42,y+dy*.42,h*.999),.012,shadow)
                    else:
                        path('Etched induction loop',outline(w*.235,w*.235,y,h*.963,'round'),.0045,trim,True).location.x=x
            box('Oven door surround',(0,-d*.466,h*.43),(w*.88,.071,h*.55),base,.033)
            box('Inset double glazed oven window',(0,-d*.507,h*.45),(w*.71,.037,h*.31),smoke,.028)
            straight('Oven rail',(-w*.31,-d*.555,h*.678),(w*.31,-d*.555,h*.678),.018,trim)
            box('Broiler drawer seam',(0,-d*.483,h*.13),(w*.85,.020,.048),steel,.007)
            for j in range(5):
                cylinder('Fluted temperature dial',((j-2)*w*.16,-d*.501,h*.811),.029,.041,trim,'y',16)
        elif form=='fridge':
            french=style=='french'
            doors=[(-w*.23,h*.66,w*.445,h*.58),(w*.23,h*.66,w*.445,h*.58),(0,h*.212,w*.92,h*.30)] if french else [(0,h*.61,w*.949,h*.65),(0,h*.162,w*.949,h*.23)]
            for x,z,sw,sh in doors:
                box('Curved gasket',(x,-d*.437,z),(sw+.009,.061,sh+.007),shadow,.045)
                box('Enamel freezer door' if z<h*.35 else 'Enamel refrigerator door',(x,-d*.475,z),(sw,.096,sh),base,.062 if not french else .026)
                if z<h*.35:
                    straight('Freezer pull',(x-w*.23,-d*.55,z+.048),(x+w*.23,-d*.55,z+.048),.018,trim)
                else:
                    hx=x+((-math.copysign(w*.155,x)) if french else -w*.334)
                    straight('Refrigerator pull',(hx,-d*.55,z-sh*.22),(hx,-d*.55,z+sh*.24),.019,trim)
            if french:
                crest(w*.25,-d*.54,h*.89,.058)
            else:
                for i in range(4):
                    box('Embossed maker badge',(w*.26-i*.025,-d*.528,h*.856),(.019,.017,.021),trim,.003)
        else:
            box('Microwave door frame',(-w*.10,-d*.46,h*.50),(w*.70,.071,h*.74),trim,.026)
            box('Tinted viewing screen',(-w*.108,-d*.510,h*.50),(w*.606,.032,h*.61),smoke,.023)
            for i in range(6):
                straight('Perforated screen line',(-w*.342,-d*.531,h*(.33+i*.062)),(w*.099,-d*.531,h*(.33+i*.062)),.0018,steel)
            if style=='dial':
                for z,r in ((h*.36,.030),(h*.64,.036)):
                    cylinder('Knurled mechanical timer',(w*.31,-d*.478,z),r,.044,trim,'y',18)
            else:
                box('Recessed clock display',(w*.32,-d*.454,h*.70),(.10,.024,.050),shadow,.006)
                for i in range(3):
                    for j in range(2):
                        box('Raised keypad button',(w*(.266+.116*j),-d*.472,h*(.30+.103*i)),(.029,.014,.020),steel,.0045)
            for j in range(5):
                box('Vent cutout',(-w*.29+j*.040,.24*d,h*.984),(.015,d*.29,.012),shadow,.002)

    elif form=='rug':
        parent=empty('rug-rolled',root)
        radius=h*.463
        cylinder('Rolled woven pile',(0,0,radius),radius,w*.982,base,'x',40)
        for sign in (-1,1):
            spiral=[]
            for i in range(65):
                a=i/64*TAU*3.1
                q=radius*(.10+.88*i/64)
                spiral.append((sign*(w*.493+.0015),q*math.cos(a),radius+q*math.sin(a)))
            path('Exposed tightly coiled weaving',spiral,.0044,trim)
        for x in (-w*.37,w*.37):
            cylinder('Visible border stripe on roll',(x,0,radius),radius*1.009,.044,trim,'x')
        slab('Short loose leading edge',w*.976,.091,-.055,.014,.022,base)
        parent=empty('rug-flat',root)
        span=entry['laid'][2]
        kind='round' if style=='botanical' else 'soft'
        slab('Flattened woven pile',w,span,0,.015,.027,base,kind)
        for f in (.92,.86,.72 if style not in ('stripe','diamond') else .82):
            path('Woven border',outline(w*f,span*f,0,.030,kind,64),.008 if f==.86 else .005,trim,True)
        if style=='medallion':
            for y in (-span*.25,0,span*.25):
                scale=.23 if not y else .115
                crest(0,y,.034,w*scale,trim,True)
                path('Medallion outline',outline(w*.61 if not y else w*.31,.42 if not y else .25,y,.032,'round'),.005,trim,True)
        elif style=='botanical':
            for k in range(8):
                a=k*TAU/8
                x,y=math.cos(a),math.sin(a)
                ctr=(x*w*.23,y*w*.23,.032)
                rotated=[(ctr[0]+x*u-y*v,ctr[1]+y*u+x*v,.033) for u,v in ((-.10,0),(0,.068),(.091,0),(0,-.068))]
                mesh('Woven leaf',rotated,[(0,1,2,3)],trim,parent)
                straight('Leaf stem',(ctr[0]*.44,ctr[1]*.44,.033),(ctr[0]+x*.12,ctr[1]+y*.12,.033),.005,trim)
        elif style=='diamond':
            for j in range(-2,3):
                for k in range(-1,2):
                    x,y=k*w*.22,j*span*.119
                    pts=[(x-w*.095,y,.033),(x,y+span*.056,.033),(x+w*.095,y,.033),(x,y-span*.056,.033)]
                    mesh('Harlequin woven diamond',pts,[(0,1,2,3)],trim if (j+k)%2==0 else signature,parent)
        else:
            for j in range(-3,4):
                y=j*span*.092
                if style=='runner':
                    for f in (.11,.04):
                        path('Marquee chevron',[(-w*.34,y+span*f,.033),(0,y,.033),(w*.34,y+span*f,.033)],.007,trim)
                else:
                    straight('Woven contrast stripe',(-w*.35,y,.034),(w*.35,y,.034),.011 if j%2 else .004,trim)

    elif form in ('shelf','screen','mirror','coat'):
        if form=='shelf':
            for x in (-w*.43,w*.43):
                for sign in (-1,1):
                    straight('Ladder shelf stile',(x,sign*d*.43,.024),(x,sign*d*.17,h),.035,trim)
            for j in range(5):
                level=.19+j*h*.164
                shelf_d=d*(.95-j*.109)
                slab('Inset book shelf',w*.94,shelf_d,0,level,.054,base)
                straight('Gilded lip',(-w*.45,-shelf_d*.485,level),(w*.45,-shelf_d*.485,level),.009,trim)
            box('Joined ladder crown crossbar',(0,-d*.09,h*.931),(w*.91,.092,.124),base,.017)
            crest(0,-d*.153,h*.95,.092)
        elif form=='screen':
            for k in (-1,0,1):
                x=k*w*.325
                y=d*.23 if k==0 else -d*.13
                box('Tall silk leaf',(x,y,h*.51),(w*.317,.046,h*.87),base,.018)
                for x2 in (x-w*.15,x+w*.15):
                    straight('Lacquered leaf stile',(x2,y,.035),(x2,y,h*.953),.021,trim)
                for z in (.157,h*.927):
                    straight('Raised leaf rail',(x-w*.15,y,z),(x+w*.15,y,z),.018,trim)
                for j in (-1,0,1):
                    ps=[(x+j*.037+w*.10*math.sin(a)*.73,y-.028,.31+h*.54*a/math.pi) for a in (0,.40,.8,1.2,1.6,2.0,2.4,2.8,3.14)]
                    path('Repeating silk leaf embroidery',ps,.0045,trim)
        elif form=='mirror':
            for x in (-w*.40,w*.40):
                straight('Cheval stand',(x,0,.065),(x,0,h*.71),.036,trim)
                box('Sled foot',(x,0,.054),(.082,d,.108),base,.025)
            panel=slab('Carved mirror frame',w*.86,h*.78,0,0,.065,trim,'soft')
            panel.rotation_euler.x=math.pi/2
            panel.location.z=h*.583
            reflection=slab('Smoked looking glass',w*.73,h*.705,0,0,.020,steel,'soft')
            reflection.rotation_euler.x=math.pi/2
            reflection.location=(0,-.040,h*.583)
            for x in (-w*.42,w*.42):
                box('Joined mirror pivot collar',(x*.94,-.004,h*.54),(.13,.083,.061),base,.012)
                sphere('Pivot bolt',(x,-.047,h*.54),(.034,.025,.034),brass,12)
        else:
            lathe('Bentwood central coat stem',(0,0),[(.10,.062),(.24,.041),(h*.76,.029),(h*.91,.040),(h*.96,.028)],base)
            sphere('Carved acorn finial',(0,0,h*.967),(.044,.044,.058),trim)
            for k in range(4):
                a=k*TAU/4+.3
                point=lambda r,z:(r*math.cos(a),r*math.sin(a),z)
                path('Bentwood hook',[point(r,z*h) for r,z in ((.022,.77),(.10,.78),(.18,.84),(.22,.9),(.205,.94),(.166,.939))],.017,trim)
                path('Bentwood foot',[point(r,z) for r,z in ((.018,.31),(.082,.23),(.174,.12),(.28,.05))],.028,base)
    elif form in ('stool','ottoman'):
        if form=='stool':
            feet(h*.884,shadow)
            path('Ring footrest',outline(w*.77,d*.77,0,h*.42,'round'),.016,steel,True)
            cylinder('Teardrop seat underside',(0,0,h*.84),w*.46,.059,trim)
            slab('Convex drafting seat',w,d,0,h*.92,.101,base,'round')
            for j in range(7):
                k=j*TAU/7
                sphere('Seat seam pin',(math.cos(k)*w*.43,math.sin(k)*d*.43,h*.96),(.009,.009,.007),brass,8)
        else:
            cylinder('Brass plinth',(0,0,.048),w*.465,.097,trim)
            lathe('Pleated skirt backing',(0,0),[(.080,w*.452),(.14,w*.473),(h*.69,w*.453),(h*.86,w*.461)],base)
            for i in range(28):
                a=i*TAU/28
                path('Velvet skirt pleat',[(r*math.cos(a),r*math.sin(a),z) for r,z in
                    ((w*.453,.09),(w*.486,.161),(w*.466,.30),(w*.461,h*.86))],.011,base)
            slab('Upholstered cocktail seat',w,d,0,h*.883,.109,base,'round')
            path('Welted seat edge',outline(w*.975,d*.975,0,h*.875,'round'),.006,trim,True)
    elif form=='cart':
        for z in (.22,.61):
            slab('Rimmed serving tray',w,d,0,z,.060,base)
            path('Raised brass tray rim',outline(w*.953,d*.96,0,z+.051),.018,trim,True)
        for x in (-w*.42,w*.42):
            for y in (-d*.36,d*.36):
                straight('Tubular cart upright',(x,y,.10),(x,y,h*.93),.019,trim)
        for x in (-w*.42,w*.42):
            path('Servicing handle',[(x,-d*.38,h*.85),(x/1.2,-d*.51,h*.99),(0,-d*.54,h*.99)],.018,trim)
            for y in (-d*.34,d*.34):
                box('Forked caster bracket',(x,y,.136),(.082,.066,.089),trim,.011)
                cylinder('Rubber caster',(x,y,.095),.082,.049,shadow,'x')
                cylinder('Solid caster hub',(x*1.09,y,.095),.049,.026,brass,'x')
    elif form=='bed':
        for x in (-w*.46,w*.46):
            for y in (-d*.43,d*.43):
                straight('Iron post',(x,y,.03),(x,y,h*.92),.029,trim)
                sphere('Bedpost finial',(x,y,h*.95),(.045,.045,.045),brass,12)
        for y in (-d*.43,d*.43):
            box('Welded mattress support rail',(0,y,.329),(w*.94,.058,.067),shadow,.012)
        slab('Mattress cushion',w*.93,d*.89,0,.44,.212,linen)
        slab('Folded blue quilt',w*.89,d*.82,0,.55,.077,base)
        for j in range(9):
            x=w*(j-4)*.091
            straight('Quilt seam',(x,-d*.38,.594),(x,d*.38,.594),.004,trim)
        for y in (-d*.429,d*.429):
            path('Arched iron daybed rail',[(w*.46*math.cos(a),y,h*(.79+math.sin(a)*.152)) for a in [i*math.pi/16 for i in range(17)]],.019,shadow)
            for j in range(11):
                x=w*(j-5)*.081
                straight('Spindle', (x,y,.25),(x,y,h*(.79+.146*math.sqrt(1-(x/(w*.46))**2))),.010,shadow)
        for x in (-w*.32,w*.32):
            sphere('Linen bolster cushion',(x,0,.608),(w*.135,d*.31,.136),linen)


def finish():
    buckets={}
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH' and len(obj.data.materials)==1:
            buckets.setdefault((obj.parent,obj.data.materials[0]),[]).append(obj)
    for (_,mat), objects in buckets.items():
        first=objects[0]
        if len(objects)>1:
            bpy.ops.object.select_all(action='DESELECT')
            for obj in objects:
                obj.select_set(True)
            bpy.context.view_layer.objects.active=first
            bpy.ops.object.join()
        if mat.name.endswith('main finish') and mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value>.8:
            color=tuple(mat.diffuse_color)
            node=mat.node_tree.nodes.get('Fabric nap')
            if not node:
                node=mat.node_tree.nodes.new('ShaderNodeVertexColor')
                node.name='Fabric nap'
                node.layer_name='Fabric nap'
                mat.node_tree.links.new(node.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
            layer=first.data.color_attributes.new(name='Fabric nap',type='BYTE_COLOR',domain='POINT')
            first.data.color_attributes.active_color=layer
            for vertex in first.data.vertices:
                p=first.matrix_local@vertex.co
                factor=1+.17*noise(p*14.3)+.10*noise(p*190.0)
                layer.data[vertex.index].color=(*[min(1,c*factor) for c in color[:3]],1)


import sys
only=set(map(int,sys.argv[sys.argv.index('--')+1:])) if '--' in sys.argv else None
for index,group in enumerate(sets,1):
    if only and index not in only:continue
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for entry in group['items']:
        model(entry)
    finish()
    with tempfile.TemporaryDirectory() as scratch:
        temp=Path(scratch)/'furniture.glb'
        bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',export_apply=True,export_texcoords=False)
        target=ROOT/group['path']
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(gzip.compress(temp.read_bytes(),compresslevel=9,mtime=0))
    print('Exported',len(group['items']),group['title'],flush=True)
