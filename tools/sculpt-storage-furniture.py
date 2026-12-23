"""Sculpt the locker and Test Island storage collection in Blender (meters)."""
import gzip
import importlib.util
import json
import math
from pathlib import Path
import tempfile

import bpy

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('prop_art',Path(__file__).with_name('sculpt-loot-showcase.py'))
art=importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)
source=(ROOT/'storage-furniture.js').read_text()
sets=json.loads(source.split('const STORAGE_FURNITURE = ',1)[1].split(';',1)[0])
out=ROOT/'assets/storage-furniture'
out.mkdir(parents=True,exist_ok=True)

def empty(name,parent=None,location=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=location
    return obj

def paint(name,hexcode,rough=.77,metal=0,alpha=1):
    m=art.material(name,hexcode,rough,metal)
    m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=alpha
    return m

def model(entry):
    key=entry['form']
    w,h,d=entry['size']
    root=empty('prop-'+entry['id'])
    root['resale']=entry['price']
    main=paint(entry['name']+' body',entry['color'][1:])
    edge=paint(entry['name']+' trim',entry['accent'][1:],.46,.14)
    ink=paint('Dark recessed molding','29252e')
    brass=paint('Soft aged hardware','b38952',.34,.54)
    silver=paint('Satin aluminum hardware','969093',.42,.43)
    glass=paint('Thin lightly smoked glass','9cc1c7',.20,0,.26)
    worn=paint('Exposed paper and old veneer','be9e71')
    pale=paint('Printed label paper','d6c6a1')
    lining=paint('Burgundy lining','523745')
    frame=main
    parent=root
    def box(name,x,y,z,sx,sy,sz,mat=main,r=.009):
        obj=art.block(name,(x,y,z),(sx,sy,sz),mat,r)
        obj.parent=parent
        return obj
    def rod(name,a,b,r,mat=edge):
        obj=art.beam(name,a,b,r,r,mat)
        obj.parent=parent
        return obj
    def curve(name,points,r,mat=edge):
        obj=art.path(name,points,r,mat)
        obj.parent=parent
        return obj
    def rivet(x,y,z,r=.009,mat=silver):
        obj=art.ell('Raised fastener',(x,y,z),(r,r*.6,r),mat,segments=10)
        obj.parent=parent
    def label(x,y,z,width,height,mat=pale):
        box('Printed inventory plate',x,y,z,width,.009,height,mat,.003)
        for i in range(3):
            box('Faded inventory ink',x-width*.15,y-.005,z+height*(i/4-.23),
                width*(.58-i*.07),.003,height*.06,ink,.001)
    def weather(y,z,span):
        for k in range(5):
            x=(-.39+.173*k)*span
            curve('Shallow rubbed surface mark',[(x,y,z+.018*(k%2)),(x+span*.13,y-.001,z+.013*(k%2)+.003)],.0011,worn)
    def feet(z,mat=ink,style='block'):
        for x in (-w*.40,w*.40):
            for y in (-d*.36,d*.36):
                if style=='turned':
                    obj=art.ell('Turned foot',(x,y,z*.50),(.050,.053,z*.61),mat,segments=16)
                    obj.parent=parent
                else:
                    box('Recessed foot',x,y,z*.5,w*.10,d*.15,z,mat,.012)
    def shell(base,top,t,back=main,front=ink):
        z=(base+top)/2
        box('Left side wall',-w/2+t/2,0,z,t,d,top-base)
        box('Right side wall',w/2-t/2,0,z,t,d,top-base)
        box('Back wall',0,d/2-t/2,z,w-2*t,t,top-base,back)
        box('Recessed bottom',0,0,base+t/2,w-2*t,d-t,t,front)
    def hinge(i,location,marker):
        node=empty('section-'+str(i),root,location)
        # glTF local coordinates: x, up, forward.
        empty('content-'+str(i),node,marker)
        return node
    def drawer(i,z,thick,body_h):
        nonlocal parent
        parent=hinge(i,(0,0,z),(0,-d*.32,.037))
        inner=w*.78
        box('Drawer bottom',0,-d*.025,-body_h*.40,inner,d*.78,.022,lining,.004)
        for x in (-inner*.49,inner*.49):
            box('Drawer side runner',x,-d*.025,0,.022,d*.78,body_h*.80,edge,.005)
        box('Recessed drawer back',0,d*.35,0,inner,.023,body_h*.80,main,.004)
        box('Raised drawer face',0,-d*.51,0,w*.87,thick,body_h,main,.017)
        if key in ('bowfront','tallboy','sideboard','apothecary'):
            box('Inset veneer field',0,-d*.51-thick*.53,0,w*.75,.012,body_h*.70,edge,.010)
        if key in ('apothecary','steel','locker'):
            label(-w*.22,-d*.51-thick*.63,0,w*.22,body_h*.30,edge)
        rod('Sculpted drawer pull',(-w*.092,-d*.51-thick*.72,0),(w*.092,-d*.51-thick*.72,0),.012,brass)
        for x in (-w*.085,w*.085):
            rivet(x,-d*.51-thick*.62,0,.014,brass)
        parent=root

    if key in ('box','produce','mail','bin','clear','hopper','trunk','cedar','road','bench'):
        cardboard=key in ('box','produce','mail')
        plastic=key in ('bin','clear','hopper')
        top=h*.82
        t=.016 if cardboard else .024 if plastic else .042
        if key=='clear':
            main=paint('Translucent molded teal plastic',entry['color'][1:],.44,0,.51)
        floor=.10 if key=='bench' else .045
        if key=='hopper':
            top=h*.92
        shell(floor,top,t,main,lining if not cardboard and not plastic else ink)
        if key=='produce':
            box('Low front lip',0,-d/2+t/2,h*.28,w-2*t,t,h*.45,main,.008)
            for x in (-w*.39,w*.39):
                box('Folded corner guard',x,-d*.49,h*.50,w*.14,.033,h*.85,edge,.005)
            label(0,-d*.53,h*.37,w*.33,h*.24)
        elif key=='hopper':
            box('Angled grab lip',0,-d*.50,h*.22,w*.96,t*2,h*.29,edge,.013)
            label(0,-d*.55,h*.21,w*.30,h*.17,edge)
        else:
            box('Front wall',0,-d/2+t/2,(top+floor)/2,w-2*t,t,top-floor,main,.009)
            label(-w*.19 if cardboard else 0,-d*.514,h*.42,w*.24,h*.17,edge if plastic else pale)
        if cardboard:
            weather(-d*.513,h*.28,w)
            for x in (-w*.465,w*.465):
                box('Folded corrugated edge',x,-d*.51,top*.52,.043,.018,top*.80,worn,.004)
        elif plastic:
            for x in (-w*.43,-w*.24,w*.24,w*.43):
                box('Raised molded rib',x,-d*.517,top*.46,.023,.030,top*.62,edge,.008)
            for y in (-d*.39,d*.39):
                box('Molded stacking rail',0,y,.045,w*.92,.043,.052,edge,.009)
        else:
            feet(floor,edge,'turned' if key=='cedar' else 'block')
            for z in (top*.22,top*.87):
                box('Proud front molding',0,-d*.514,z,w*.98,.035,.030,edge,.008)
            if key in ('road','trunk'):
                for x in (-w*.40,w*.40):
                    box('Metal corner strap',x,-d*.52,top*.55,.051,.029,top*.82,silver if key=='road' else brass,.005)
                    for z in (top*.27,top*.56,top*.79):
                        rivet(x,-d*.541,z)
            if key=='cedar':
                for z in (top*.38,top*.55,top*.70):
                    weather(-d*.515,z,w)
            if key=='bench':
                for x in (-w*.45,w*.45):
                    box('Rounded bench arm',x,0,h*.826,.080,d*.91,.102,edge,.018)
        if entry['motions'][0]=='lid':
            parent=hinge(0,(0,d*.49,top),(0,-d*.50,-top*.78))
            thickness=h-top if not cardboard else .032
            if key=='trunk':
                for j in range(9):
                    q=(j+.5)/9
                    arch=math.sin(math.pi*q)*(h-top)*.69
                    box('Curved steamer crown rib',0,-d*q,arch,w*1.016,d*.121,.057,main,.013)
                for x in (-w*.36,w*.36):
                    curve('Arched brass strap',[(x,-d*j/12,math.sin(math.pi*j/12)*(h-top)*.69+.032) for j in range(13)],.012,brass)
            else:
                box('Lifting lid' if not cardboard else 'Folded lid flap',0,-d*.50,thickness*.43,w*1.02,d*1.018,thickness*.87,edge if plastic else main,.018 if not cardboard else .005)
                if cardboard:
                    box('Old packing tape',0,-d*.50,thickness,.125,d*.95,.004,edge,.001)
                    if key=='mail':
                        box('Diagonal address stamp',-w*.17,-d*.63,thickness+.003,w*.25,d*.20,.004,pale,.004)
                elif key=='bench':
                    for x in (-w*.22,0,w*.22):
                        curve('Lift-seat upholstery piping',[(x,-d*.91,thickness*.89),(x,-d*.52,thickness*.92),(x,-d*.12,thickness*.89)],.004,edge)
                else:
                    for x in (-w*.36,w*.36):
                        box('Lid face clamp',x,-d*1.007,.010,.057,.051,.062,brass if not plastic else edge,.007)
            parent=root
        else:
            node=hinge(0,(0,0,0),(0,0,h*.28))
    else:
        floor=.14 if key in ('bowfront','arched','sideboard','vitrine','records','desk') else .09
        t=.047 if w>.85 else .038
        crown=h*.93
        window=key in ('arched','sloped','museum','figure','vitrine','corner')
        low=key in ('sloped','vitrine')
        box('Faceted plinth cap',0,0,h*.09,w*1.04,d*1.035,.073,ink,.012)
        feet(floor,main,'turned' if key in ('arched','bowfront','sideboard','vitrine','records') else 'block')
        if low:
            crown=h*.56
        shell(floor,crown,t,edge if key=='apothecary' else main,lining)
        if not low:
            box('Beveled crown rail',0,0,h*.965,w*1.055,d*1.041,h*.07,edge,.015)
        for x in (-w*.45,w*.45):
            box('Framed upright stile',x,-d*.497,(floor+crown)/2,.054,.063,crown-floor,edge,.012)
        motions=entry['motions']
        if all(m=='slide' for m in motions):
            span=(crown-floor-.029)/len(motions)
            for i in range(len(motions)):
                drawer(i,crown-(i+.50)*span,.040,span*.86)
            if key=='steel':
                for x in (-w*.45,w*.45):
                    for j in range(5):
                        rivet(x,-d*.535,h*(.24+j*.137))
        elif low:
            box('Solid pedestal front',0,-d*.48,(floor+crown)/2,w*.89,.056,crown-floor,main,.012)
            label(0,-d*.53,h*.38,w*.25,.066,edge)
            base=crown+.022
            top=h*.94
            for side in (-1,1):
                for y,z in ((-d*.43,base+.07),(d*.43,(base+top)/2)):
                    box('Corner vitrine post',side*w*.46,y,z,.039,.043,z-base+.06,edge,.005)
                box('Side glass',side*w*.468,0,(base+top)*.51,.012,d*.88,top-base,glass,.003)
            parent=hinge(0,(0,d*.46,top),(0,-d*.46,base-top+.029))
            tilt=.29 if key=='sloped' else .11
            pane=box('Tilted top glass',0,-d*.44,-.068,w*.88,d*.94,.017,glass,.003)
            pane.rotation_euler.x=tilt
            for x in (-w*.457,w*.457):
                rod('Sloping glass edge',(x,-d*.945,-.126),(x,.018,-.012),.012,edge)
            for y,z in ((-d*.945,-.126),(.018,-.012)):
                rod('Glass crossbar',(-w*.46,y,z),(w*.46,y,z),.012,edge)
            box('Lid finger pull',0,-d*.97,-.135,.115,.035,.029,brass,.006)
            parent=root
        else:
            door_i=next(i for i,v in enumerate(motions) if v in ('door','roll'))
            drawers=[i for i,v in enumerate(motions) if v=='slide']
            base=floor+.030
            finish=crown-.026
            if drawers:
                width=(crown-floor)*.23
                for i in drawers:
                    low_drawer=key in ('museum','corner','locker')
                    z=base+width*.50 if low_drawer else finish-width*.48
                    drawer(i,z,.043,width*.90)
                    if low_drawer:
                        base+=width
                    else:
                        finish-=width
            shelf_levels=[base+(finish-base)*.41,base+(finish-base)*.70] if key!='records' else []
            for z in shelf_levels:
                box('Free-standing interior shelf',0,-d*.02,z,w*.86,d*.81,.026,edge,.004)
            pivot=(-w*.451,-d*.506,base)
            motion=motions[door_i]
            if motion=='roll':
                pivot=(0,-d*.509,base)
            parent=hinge(door_i,pivot,(0,0,0))
            inner_w=w*.895
            dh=finish-base
            mid=0 if motion=='roll' else inner_w*.50
            if motion=='roll':
                for n in range(13):
                    box('Rounded tambour slat',mid,0,dh*(n+.5)/13,inner_w,.041,dh/13*.97,edge,.007)
            elif window:
                for x in (0,inner_w):
                    box('Glass door stile',x,0,dh*.49,.041,.047,dh*.98,edge,.009)
                for z in (.025,dh-.02):
                    box('Glass door rail',mid,0,z,inner_w,.046,.042,edge,.008)
                if key=='arched':
                    a=[(mid+math.cos(j*math.pi/16)*inner_w*.47,0,dh*.80+math.sin(j*math.pi/16)*dh*.175) for j in range(17)]
                    curve('Arch muntin',a,.017,edge)
                box('Inset glass door',mid,.012,dh*.47,inner_w*.94,.013,dh*.90,glass,.006)
                if key in ('figure','museum','corner'):
                    rod('Vertical art-deco glazing rib',(mid,.008,.026),(mid,.008,dh-.024),.008,edge)
            else:
                box('Recessed cupboard door',mid,0,dh*.50,inner_w,.045,dh,main,.014)
                box('Inset raised panel',mid,-.027,dh*.50,inner_w*.83,.017,dh*.79,edge,.011)
                if key=='records':
                    for k in range(6):
                        rod('Speaker grille slat',(inner_w*.27,-.039,dh*(.25+k*.099)),(inner_w*.57,-.039,dh*(.25+k*.099)),.005,ink)
                if key=='locker':
                    for k in range(5):
                        box('Stamped door vent',mid,-.044,dh*(.57+k*.054),inner_w*.53,.008,.015,ink,.005)
            hx=mid if motion=='roll' else inner_w*.87
            hz=dh*.10 if motion=='roll' else dh*.49
            rod('Door handle',(hx,-.042,hz-.038),(hx,-.042,hz+.037),.012,brass)
            parent=root
            if key=='desk':
                box('Writing surface',0,-d*.09,base+.017,w*1.01,d*1.16,.042,edge,.012)
            if entry.get('themed'):
                label(-w*.29,-d*.539,h*.91,w*.24,.058,brass)

def merge_panels():
    # Preserve pivots and glass materials while keeping the number of draws small.
    buckets={}
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH' and len(obj.data.materials)==1:
            buckets.setdefault((obj.parent,obj.data.materials[0]),[]).append(obj)
    for objects in buckets.values():
        if len(objects)<2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        bpy.ops.object.join()

for group in sets:
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for entry in group['items']:
        model(entry)
    merge_panels()
    with tempfile.TemporaryDirectory() as scratch:
        p=Path(scratch)/'storage.glb'
        bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',export_apply=True,export_texcoords=False)
        (ROOT/group['path']).write_bytes(gzip.compress(p.read_bytes(),compresslevel=9,mtime=0))
    print('Exported',len(group['items']),group['title'],flush=True)
