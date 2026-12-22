"""Export nine original Test Island collectibles. Run with Blender in background."""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.noise import noise_vector

TAU = 2 * math.pi
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'loot-showcase'
OUT.mkdir(parents=True, exist_ok=True)

def material(name, hex_color, roughness=.63, metal=0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    rgb = tuple(int(hex_color[i:i+2], 16)/255 for i in (0, 2, 4))
    linear = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb)
    mat.diffuse_color = (*linear, 1)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*linear, 1)
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Metallic'].default_value = metal
    return mat

denim = material('Faded indigo fabric','546987',.96)
thread = material('Oat-colored embroidery','ead4ad',.95)
peach = material('Muted coral felt','c88772',.91)
cream = material('Honey-colored fleece','f5d6a3',.96)
brick = material('Burnt paprika fabric','a74742',.91)
mauve = material('Dusty plum velvet','77526f',.91)
ink = material('Satin black buttons','2a2531',.32)
seal_gray = material('Slate-blue velour','63879a',.89)
seal_belly = material('Pale gray velour','b1c6c6',.94)
FABRIC = {mat.name for mat in (denim, thread, peach, cream, brick, mauve, seal_gray, seal_belly)}
gold = material('Antique gold','c89749',.29,.78)
bright = material('Polished gold edges','f0cc82',.23,.65)
silver = material('Brushed silver','b3c5cc',.25,.72)
black = material('Oxidized silver','524f63',.39,.57)
red = material('Garnet facets','a31c41',.19,.29)
red_hi = material('Garnet crown','eb527e',.14,.26)
blue = material('Icy blue stone','508997',.16,.33)
blue_hi = material('Pale blue stone','b1ebda',.18,.25)
green = material('Green enamel','37685b',.31,.22)
green_hi = material('Light green enamel','7bae79',.35,.16)
marble = material('Blue-black stone','3c445a',.83)
mortar = material('Carved stone edges','66718a',.81)
plinth = material('Dark painted plinth','352e39',.66)
rust = material('Painted copper','9a5c4b',.47,.39)
oxide = material('Verdigris','3a8073',.53,.32)
glass = material('Round aqua porthole','64c9c8',.21,.37)
leather = material('Red-brown coat','8d3f35',.71)
fox = material('Orange painted resin','d68650',.62)
bone = material('Ivory painted resin','ebc8a7',.65)
scarf = material('Teal scarf','3d7771',.75)

def active(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

def finish(obj, name, mat, smooth=False):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj

def ell(name, position, size, mat, tilt=0, segments=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=12, location=position)
    obj = bpy.context.object
    obj.scale = size
    obj.rotation_euler.y = tilt
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, True)

def beam(name, a, b, width, depth, mat):
    start, end = Vector(a), Vector(b)
    obj = ell(name, (start+end)/2, (width, depth, (start-end).length/2+width*.45), mat)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = (end-start).to_track_quat('Z','Y')
    return obj

def bevel(obj, amount, segments=2):
    active(obj)
    mod = obj.modifiers.new('Soft manufactured edges', 'BEVEL')
    mod.width = amount
    mod.segments = segments
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod = obj.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    mod.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=mod.name)

def block(name, position, size, mat, softness, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.y = tilt
    bevel(obj, softness, 3)
    return finish(obj,name,mat,True)

def drum(name, position, radius, thickness, mat, vertices=32, face=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius, depth=thickness,location=position)
    obj = bpy.context.object
    if face:
        obj.rotation_euler.x = math.pi/2
    bevel(obj,min(thickness*.21,radius*.08))
    return finish(obj,name,mat,True)

def ring(name, position, radius, wire, mat, vertical=True, stretch=(1,1,1), major=40):
    bpy.ops.mesh.primitive_torus_add(major_segments=major,minor_segments=8,
        location=position, major_radius=radius,minor_radius=wire)
    obj = bpy.context.object
    obj.scale=stretch
    if vertical:
        obj.rotation_euler.x=math.pi/2
    return finish(obj,name,mat,True)

def path(name, coords, radius, mat, loop=False, smooth=True):
    curve=bpy.data.curves.new(name,'CURVE')
    curve.dimensions='3D'
    curve.resolution_u=8
    curve.bevel_depth=radius
    curve.bevel_resolution=1
    spline=curve.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        spline.bezier_points.add(len(coords)-1)
        for point, xyz in zip(spline.bezier_points,coords):
            point.co=xyz
            point.handle_left_type=point.handle_right_type='AUTO'
    else:
        spline.points.add(len(coords)-1)
        for point, xyz in zip(spline.points,coords):
            point.co=(*xyz,1)
    spline.use_cyclic_u=loop
    obj=bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    active(obj)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object

def stitches(name, coords, radius, length, mat=thread):
    for a,b in zip(coords, coords[1:]):
        v1,v2=Vector(a),Vector(b)
        pieces=max(1,round((v2-v1).length/(length*1.8)))
        for j in range(pieces):
            start=v1.lerp(v2,(j+.2)/pieces)
            end=v1.lerp(v2,(j+.72)/pieces)
            path(name,[start,end],radius,mat,smooth=False)

def sculpt(name, parts, mat, voxel=.026, faces=3800):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=name
    remesh=obj.modifiers.new('Continuous sculpted volume','REMESH')
    remesh.mode='VOXEL'
    remesh.voxel_size=voxel
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    smooth=obj.modifiers.new('Soften sculpt transitions','SMOOTH')
    smooth.factor=1.2
    smooth.iterations=8
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.quads_convert_to_tris(quad_method='BEAUTY',ngon_method='BEAUTY')
    bpy.ops.object.mode_set(mode='OBJECT')
    if len(obj.data.polygons)>faces:
        decimate=obj.modifiers.new('Mobile triangle budget','DECIMATE')
        decimate.ratio=faces/len(obj.data.polygons)
        bpy.ops.object.modifier_apply(modifier=decimate.name)
    obj.data.materials.clear()
    return finish(obj,name,mat,True)

def shape(name, points, y, thickness, mat, softness=.014):
    n=len(points)
    verts=[(x,y+dy,z) for dy in (-thickness/2,thickness/2) for x,z in points]
    polygons=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    polygons += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],polygons)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    if softness:
        bevel(obj,softness)
    return finish(obj,name,mat)

def gem(name, position, rx, rz, angles, crown, pavilion):
    x,y,z=position
    layers=[(-.55,.52),(-.23,1),(.04,.96),(.29,.47)]
    verts=[(x+rx*scale*math.cos(a),y-depth*rx,z+rz*scale*math.sin(a))
        for depth,scale in layers for a in angles]
    n=len(angles)
    sides=[]
    for j in range(3):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            sides.extend([(a,b,b+n),(a,b+n,a+n)])
    sides.extend([tuple(reversed(range(n))),tuple(range(3*n,4*n))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],sides)
    mesh.materials.append(crown)
    mesh.materials.append(pavilion)
    for face in mesh.polygons:
        face.material_index=1 if face.index%6 in (0,1,2) else 0
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def ellipse(rx,rz,cx,cy,cz,n=14):
    return [(cx+rx*math.cos(i*TAU/n),cy,cz+rz*math.sin(i*TAU/n)) for i in range(n)]

def patch_hare():
    parts=[ell('Seated body',(0,.02,.49),(.36,.29,.46),None),
           ell('Soft head',(0,-.035,1.02),(.34,.29,.31),None),
           beam('Bent left ear',(-.19,.035,1.19),(-.39,.10,1.71),.115,.082,None),
           beam('Short folded ear',(.16,.03,1.18),(.27,-.065,1.55),.10,.083,None),
           ell('Folded tip',(.285,-.10,1.58),(.10,.095,.12),None,.43)]
    for x in (-1,1):
        parts += [ell('Bean-filled paw',(x*.235,-.16,.16),(.19,.25,.16),None),
                  beam('Resting arm',(x*.27,0,.66),(x*.38,-.19,.31),.105,.115,None)]
    parts.append(ell('Cotton tail',(0,.28,.30),(.15,.15,.14),None))
    sculpt('Continuous indigo bunny shell',parts,denim)
    for x,z,tilt in [(-.31,1.51,-.36),(.24,1.43,.35)]:
        ell('Recessed coral inner ear',(x,-.11 if x>0 else -.04,z),(.067,.045,.17),peach,tilt)
    ell('Mended belly patch',(0,-.245,.54),(.241,.070,.278),cream)
    stitches('Visible belly running stitch',ellipse(.198,.23,0,-.307,.54)+[(.199,-.307,.54)],.006,.056,peach)
    ell('Cream velvet muzzle',(0,-.275,.92),(.173,.076,.102),cream)
    ell('Embroidery knot nose',(0,-.352,.957),(.050,.023,.031),peach)
    path('Thread smile',[(-.085,-.343,.916),(-.042,-.35,.895),(0,-.35,.923),(.045,-.35,.898),(.086,-.343,.916)],.007,ink)
    for x in (-.135,.135):
        ell('Sewn black glass eye',(x,-.300,1.057),(.053,.022,.054),ink)
        ell('Eye glint',(x-.013,-.322,1.073),(.014,.005,.014),thread)
    stitches('Repaired head seam',[(-.02,-.28,1.19),(-.025,-.233,1.25),(-.035,-.13,1.30),(-.05,.02,1.325),(-.07,.18,1.29)],.006,.055)

def ember_moth():
    p=[ell('Moth belly',(0,.04,.42),(.24,.19,.40),None),
       ell('Plush head',(0,-.035,.79),(.25,.205,.22),None)]
    for side in (-1,1):
        p += [ell('Curved lower wing',(side*.305,.115,.30),(.29,.11,.25),None,side*.65),
              ell('Broad upper wing',(side*.34,.15,.58),(.40,.12,.26),None,side*-.39),
              ell('Seated feet',(side*.13,-.08,.108),(.12,.15,.10),None)]
    sculpt('One plush wing and body shell',p,brick,.023,3500)
    for side in (-1,1):
        outline=[(side*x,z) for x,z in [( .17,.52),(.25,.68),(.53,.82),(.68,.77),(.68,.63),(.49,.52),(.40,.42),(.52,.32),(.43,.20),(.27,.21)]]
        shape('Cut velvet wing applique',outline,.013,.039,mauve)
        ell('Wing eyespot',(side*.45,-.027,.60),(.104,.036,.101),cream,side*.30)
        ell('Rust center',(side*.46,-.057,.61),(.058,.017,.056),brick)
        stitches('Wing stitching',[(side*.24,-.02,.57),(side*.32,-.02,.69),(side*.50,-.02,.76),(side*.61,-.02,.71)],.006,.056)
        path('Covered antenna',[(side*.09,-.04,.95),(side*.13,-.07,1.06),(side*.21,-.085,1.12)],.034,mauve)
        ell('Antenna tassel',(side*.219,-.085,1.123),(.059,.052,.06),cream)
        ell('Button eye',(side*.087,-.224,.79),(.041,.021,.045),ink)
        ell('Eye thread',(side*.092,-.244,.799),(.011,.006,.011),thread)
    ell('Cream bib',(0,-.139,.49),(.152,.051,.23),cream)
    path('Friendly mouth',[(-.044,-.226,.737),(0,-.236,.719),(.045,-.226,.737)],.007,ink)

def harbor_seal():
    parts=[ell('Plump curled body',(0,.19,.30),(.37,.53,.29),None),
           ell('Uplifted head',(-.09,-.26,.57),(.31,.29,.27),None),
           ell('Left curved flipper',(-.29,.02,.18),(.22,.27,.112),None,-.25),
           ell('Right curved flipper',(.28,.14,.17),(.23,.25,.117),None,.34),
           ell('Split tail lobe',(-.13,.62,.20),(.146,.25,.12),None),
           ell('Split tail lobe',(.09,.64,.24),(.15,.25,.12),None)]
    sculpt('Rounded one-piece seal plush',parts,seal_gray,.021,3300)
    ell('Ivory snout',(-.09,-.46,.51),(.20,.115,.13),seal_belly)
    for x in (-.21,.03):
        ell('Black embroidered eye',(x,-.511,.647),(.042,.028,.041),ink)
        ell('Stitched glint',(x-.009,-.536,.661),(.011,.008,.012),thread)
    ell('Soft triangle nose',(-.09,-.565,.565),(.059,.028,.036),ink)
    for side in (-1,1):
        for i in range(3):
            path('Cream embroidered whisker',[(side*.070-.09,-.564,.526-i*.021),
                 (side*.151-.09,-.525,.552-i*.035)],.006,thread,smooth=False)
    for x,y,z,size in [(-.24,.10,.53,.05),(.05,.20,.573,.07),(.17,.36,.49,.06),(-.12,.45,.535,.059),(.23,-.06,.47,.037)]:
        ell('Visible dapple patch',(x,y,z),(size,size*.80,.014),seal_belly)
    block('Fabric laundry tag',(.27,.40,.15),(.18,.12,.022),cream,.011,.22)

def moonstone_signet():
    ring('Solid comfort-fit silver shank',(0,0,.31),.265,.048,silver,True,(1,.97,1.4))
    for side in (-1,1):
        path('Tapered engraved silver shoulder',[(side*.223,-.005,.41),(side*.18,-.02,.52),(side*.10,-.02,.585)],.069,black)
        for z,x in [(.465,.20),(.518,.16),(.55,.125)]:
            path('Cut shoulder ornament',[(side*x,-.075,z),(side*(x-.044),-.099,z+.025)],.010,silver,smooth=False)
    block('Octagonal stone gallery',(0,0,.585),(.35,.18,.14),silver,.044)
    border=[(.205*math.cos(i*TAU/8+math.pi/8),.585+.131*math.sin(i*TAU/8+math.pi/8)) for i in range(8)]
    shape('Dark recessed bezel',border,-.097,.040,black,.012)
    gem('Ice-blue octagonal moonstone',(0,-.113,.585),.174,.106,[i*TAU/8+math.pi/8 for i in range(8)],blue_hi,blue)
    for x,z in border[::2]:
        ell('Silver prong',(x*.84,-.143,.585+(z-.585)*.85),(.023,.030,.022),silver,segments=12)

def enamel_cicada():
    for side in (-1,1):
        silhouette=[(side*x,z) for x,z in [( .025,.49),(.15,.55),(.35,.58),(.45,.55),(.42,.49),(.36,.39),(.27,.29),(.09,.20),(.038,.27)]]
        shape('Cast wing gold rim',silhouette,0,.046,gold,.022)
        inlay=[(x*.86,.40+(z-.40)*.81) for x,z in silhouette]
        shape('Recessed translucent green enamel',inlay,-.030,.024,green,.014)
        for i in range(4):
            path('Hand-inlaid wing vein',[(.085*side,-.049,.32),((.155+i*.031)*side,-.05,.39+i*.022),
                 ((.25+i*.043)*side,-.048,.31+i*.06)],.0065,bright)
        ell('Enamel wing highlight',(.275*side,-.048,.45),(.040,.012,.024),green_hi,-side*.5)
    ell('Cicada engraved abdomen',(0,-.042,.358),(.078,.054,.197),gold)
    for i in range(5):
        z=.24+i*.051
        path('Raised abdomen band',[(-.047,-.074,z),(0,-.097,z-.012),(.047,-.074,z)],.008,black)
    ell('Cicada dark head',(0,-.055,.555),(.091,.056,.080),black)
    for x in (-.053,.053):
        ell('Ruby cabochon eye',(x,-.106,.574),(.032,.019,.034),red_hi,segments=16)
    path('Rear pin and catch',[(-.31,.040,.37),(-.19,.068,.43),(.24,.069,.435),(.29,.032,.405)],.014,gold)
    block('Pin clasp',(.26,.028,.411),(.07,.065,.058),bright,.015)

def garnet_teardrop():
    angles=[i*TAU/10 for i in range(10)]
    outline=[(.164*math.cos(a)*(1+.38*math.sin(a)),.200+.16*math.sin(a)) for a in angles]
    shape('Heavy pendant gold bezel',outline,0,.095,gold,.034)
    gem('Deep rose-cut garnet',(0,-.050,.20),.124,.123,angles,red,red_hi)
    for side in (-1,1):
        path('Forged decorative gold scroll',[(side*.034,-.058,.342),(side*.088,-.061,.31),
             (side*.135,-.052,.238),(side*.116,-.066,.17)],.013,bright)
        for i in range(3):
            ell('Beaded lower gold rail',(side*(.045+i*.027),-.062,.074+i*.019),(.018,.017,.016),bright,segments=12)
    ring('Pendant bail',(0,0,.393),.058,.020,bright,stretch=(.75,1,1))
    for i in range(39):
        angle=.14+i*(TAU-.28)/38
        x=.260*math.sin(angle)
        z=.765-.397*math.cos(angle)
        link=ring('Individually cast chain link',(x,.013*math.cos(angle),z),.043,.008,gold,
            vertical=False,stretch=(1.12,.68,1),major=12)
        tangent=Vector((.260*math.cos(angle),0,.397*math.sin(angle))).normalized()
        across=Vector((0,1,0)) if i%2 else Vector((-tangent.z,0,tangent.x))
        link.rotation_euler=Matrix((tangent,across,tangent.cross(across))).transposed().to_euler()
    path('Rear pendant maker mark',[(-.04,.051,.202),(0,.052,.243),(.04,.051,.202),(0,.052,.18),(-.04,.051,.202)],.008,bright)

def gargoyle():
    drum('Octagonal rooftop plinth',(0,0,.095),.46,.19,plinth,8)
    drum('Beveled slate footing',(0,0,.207),.407,.079,mortar,8)
    p=[ell('Crouched body',(0,.035,.55),(.241,.19,.31),None,-.10),
       ell('Heavy square jaw',(0,-.116,.88),(.222,.19,.159),None),
       ell('Gargoyle cranium',(0,-.021,.99),(.216,.177,.184),None)]
    for side in (-1,1):
        p.extend([beam('Fist and forearm',(side*.15,-.015,.72),(side*.26,-.18,.34),.098,.102,None),
                  ell('Crouched knee',(side*.234,.025,.48),(.153,.154,.218),None,side*.4),
                  ell('Clawed foot',(side*.228,-.091,.292),(.14,.193,.079),None),
                  beam('Swept stone horn',(side*.137,.012,1.056),(side*.23,.054,1.28),.062,.075,None)])
        points=[(side*x,z) for x,z in [(.10,.67),(.20,1.02),(.48,1.19),(.61,1.08),(.53,.92),(.53,.81),(.41,.84),(.37,.69),(.27,.72),(.23,.57)]]
        shape('Carved bat wing',points,.146,.084,marble,.039)
        path('Wing spine',[(side*.18,.086,.68),(side*.272,.096,.92),(side*.48,.094,1.14)],.018,mortar)
        path('Carved wing rib',[(side*.22,.099,.707),(side*.39,.094,.90),(side*.554,.11,1.071)],.013,mortar)
        path('Rounded rear wing support',[(side*.14,.223,.70),(side*.248,.202,.89),(side*.40,.191,1.065)],.040,marble)
        path('Worn rear wing fold',[(side*.231,.194,.762),(side*.37,.194,.905),(side*.51,.194,1.068)],.015,mortar)
    sculpt('Single crouching stone sculpture',p,marble,.022,3700)
    for side in (-1,1):
        beam('Carved angular eyebrow',(side*.037,-.186,.985),(side*.175,-.165,1.015),.035,.033,mortar)
        ell('Onyx eye cavity',(side*.099,-.203,.962),(.045,.025,.028),ink,segments=14)
        for i in range(3):
            beam('Carved toe',(side*(.165+i*.052),-.21,.301),(side*(.165+i*.052),-.258,.27),.023,.032,mortar)
    ell('Rough muzzle',(0,-.233,.892),(.121,.079,.053),mortar)
    path('Chiseled mouth', [(-.109,-.265,.847),(0,-.284,.83),(.11,-.262,.846)],.010,ink)
    path('Curling stone tail',[(.0,.25,.49),(-.32,.21,.35),(-.35,.035,.29),(-.27,-.05,.26)],.037,marble)

def tide_diver():
    drum('Black display base',(0,0,.081),.38,.162,plinth,32)
    drum('Etched brass ring',(0,0,.163),.346,.043,gold)
    for side in (-1,1):
        block('Deep-sea weighted boot',(side*.14,-.055,.24),(.23,.35,.142),black,.044)
        beam('Painted articulated leg',(side*.14,0,.26),(side*.115,.015,.53),.074,.077,oxide)
        ell('Copper knee cap',(side*.145,-.084,.388),(.072,.043,.076),rust)
        beam('Rounded suit sleeve',(side*.17,.019,.725),(side*.30,-.018,.49),.072,.079,oxide)
        ell('Copper glove',(side*.304,-.034,.478),(.076,.072,.10),rust)
    block('Beveled pressure suit torso',(0,.035,.633),(.376,.31,.31),oxide,.095)
    ell('One-piece domed copper helmet',(0,.016,.94),(.246,.221,.252),rust)
    drum('Porthole rolled brass flange',(0,-.194,.963),.153,.063,gold,face=True)
    drum('Turquoise glass lens',(0,-.233,.963),.119,.039,glass,face=True)
    ring('Metal porthole gasket',(0,-.253,.963),.126,.014,black)
    for i in range(7):
        a=i*TAU/7
        ell('Porthole brass rivet',(.138*math.cos(a),-.25,.963+.138*math.sin(a)),(.014,.009,.014),bright,segments=10)
    for x in (-.105,.105):
        beam('Visible copper air bottles',(x,.20,.52),(x,.20,.81),.075,.075,gold)
    path('Breathing hose',[(.03,.229,.802),(.19,.26,.778),(.293,.10,.881),(.246,-.05,.9)],.024,black)
    block('Triangular chest gauge housing',(0,-.117,.633),(.21,.07,.153),rust,.045)
    drum('Chest gauge',(0,-.157,.634),.051,.026,glass,vertices=20,face=True)
    path('Porthole painted glint',[(-.084,-.254,1.010),(-.055,-.258,1.041),(-.014,-.257,1.058)],.009,blue_hi)

def fox_courier():
    drum('Round weathered cobblestone pedestal',(0,0,.074),.364,.148,plinth,24)
    drum('Cobbled top',(0,0,.152),.335,.045,mortar,24)
    for i in range(-2,3):
        path('Cobble grout',[(-.23,i*.089,.177),(.21,i*.089,.177)],.004,plinth,smooth=False)
    for side in (-1,1):
        ell('Fox boot',(side*.095,-.055,.234),(.083,.131,.074),black)
        beam('Painted trouser leg',(side*.08,.018,.25),(side*.079,.036,.491),.067,.066,marble)
    sculpt('Sculpted courier coat',[ell('Body',(0,.03,.597),(.185,.133,.231),None,-.04),
        beam('Arm holding satchel',(-.145,.02,.708),(-.207,-.079,.535),.069,.069,None),
        beam('Free sleeve',(.132,.026,.718),(.222,-.031,.618),.064,.072,None)],leather,.017,2100)
    sculpt('Continuous fox head and ears',[ell('Rounded skull',(0,-.016,.907),(.179,.15,.155),None),
        ell('Shaped fox snout',(0,-.132,.867),(.110,.105,.072),None),
        beam('Tall pointed left ear',(-.105,-.001,.985),(-.162,.011,1.16),.055,.042,None),
        beam('Tilted right ear',(.103,.010,.986),(.134,.035,1.137),.059,.043,None)],fox,.014,2140)
    for side in (-1,1):
        ell('Inner ear ivory paint',(side*.121,-.024,1.084),(.032,.017,.064),bone,side*.29)
        ell('Cream muzzle cheek',(side*.061,-.160,.863),(.070,.061,.051),bone,side*.13)
        ell('Small glossy eye',(side*.077,-.147,.931),(.025,.015,.027),ink,segments=16)
    ell('Charcoal fox nose',(0,-.229,.874),(.034,.019,.023),ink,segments=16)
    ring('Raised wrapped teal scarf',(0,.013,.788),.144,.035,scarf,False,stretch=(1, .82,1))
    shape('Sculpted scarf tail',[(.09,.782),(.131,.793),(.146,.657),(.093,.649),(.082,.718)],-.123,.034,scarf,.013)
    path('Satchel strap',[(-.128,-.095,.752),(-.054,-.116,.699),(.052,-.128,.618),(.131,-.103,.546)],.017,black)
    block('Rounded courier satchel',(.188,-.045,.49),(.157,.18,.144),rust,.028,.12)
    block('Brass satchel clasp',(.196,-.14,.511),(.05,.018,.036),gold,.007)
    ell('Raised fox brush tail',(.255,.166,.468),(.125,.100,.263),fox,.65)
    ell('Painted ivory tip',(.357,.169,.609),(.073,.084,.106),bone,.64)

RECIPES=[
    ('patchwork-hare',patch_hare,.43), ('ember-moth',ember_moth,.38), ('harbor-seal',harbor_seal,.27),
    ('moonstone-signet',moonstone_signet,.047), ('enamel-cicada',enamel_cicada,.079), ('garnet-teardrop',garnet_teardrop,.108),
    ('roofline-gargoyle',gargoyle,.29), ('tide-diver',tide_diver,.25), ('fox-courier',fox_courier,.27),
]

def build(recipe):
    name, design, meters=recipe
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    design()
    objects=[obj for obj in bpy.context.scene.objects if obj.type=='MESH']
    for obj in objects:
        obj.data.calc_loop_triangles()
    count=sum(len(obj.data.loop_triangles) for obj in objects)
    if count>16000:
        raise ValueError(f'{name}: too many triangles ({count})')
    bpy.context.view_layer.update()
    points=[obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    low=min(p.z for p in points)
    high=max(p.z for p in points)
    scale=meters/(high-low)
    bpy.ops.object.empty_add(type='PLAIN_AXES')
    root=bpy.context.object
    root.name=name
    for obj in objects:
        obj.parent=root
        obj.location.z-=low
    root.scale=(scale,)*3
    # Merge same-material detail such as embroidery and rivets to limit draw calls.
    groups={}
    for obj in objects:
        if len(obj.data.materials)==1:
            groups.setdefault(obj.data.materials[0].name,[]).append(obj)
    for label,parts in groups.items():
        if len(parts)<2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.join()
        parts[0].name=label
    for obj in root.children:
        if not obj.data.materials or obj.data.materials[0].name not in FABRIC:
            continue
        mat=obj.data.materials[0]
        nodes=mat.node_tree.nodes
        tone=nodes.get('Cloth Tone')
        if tone is None:
            tone=nodes.new('ShaderNodeVertexColor')
            tone.name='Cloth Tone'
            tone.layer_name='Cloth Tone'
            mat.node_tree.links.new(tone.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
        palette=tuple(mat.diffuse_color)
        layer=obj.data.color_attributes.new(name='Cloth Tone',type='BYTE_COLOR',domain='POINT')
        obj.data.color_attributes.active_color=layer
        for vertex in obj.data.vertices:
            # Bake broad nap and fine irregularity into the mesh for the web renderer.
            point=obj.matrix_local @ vertex.co
            broad=noise_vector(point*10.2)[0]
            grain=noise_vector(point*114.5)[1]
            change=1+.23*broad+.11*grain
            layer.data[vertex.index].color=(*[min(1,v*change) for v in palette[:3]],1)
    return root,count

def export_all():
    for recipe in RECIPES:
        root,count=build(recipe)
        bpy.ops.export_scene.gltf(filepath=str(OUT/(root.name+'.glb')),export_format='GLB',
            export_texcoords=False,export_yup=True,export_apply=True)
        print(f'{root.name} — {count:,} triangles',flush=True)

if __name__=='__main__':
    export_all()
