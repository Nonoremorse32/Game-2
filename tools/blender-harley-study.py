import bpy, os, json, math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('assets/harley-v2.glb'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
print('Imported meshes:',[(o.name,[m.name for m in o.data.materials]) for o in meshes])
body=[o for o in meshes if any(m and m.name=='Fitted body skin' for m in o.data.materials)]
if not body: raise RuntimeError('Original Harley body material not found')
for o in meshes:
    if o not in body: bpy.data.objects.remove(o,do_unlink=True)
for o in body:
    # Preserve every donor vertex and face. Neutral opaque sculpt-study material.
    mat=bpy.data.materials.new('Neutral clay'); mat.diffuse_color=(.55,.58,.62,1)
    o.data.materials.clear(); o.data.materials.append(mat)
    for p in o.data.polygons: p.material_index=0
os.makedirs('blender-output',exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('blender-output/harley-body-neck.blend'))
# Render the neck and shoulder region only, as a technical fit study.
points=[o.matrix_world@Vector(v) for o in body for v in o.bound_box]
lo=Vector(tuple(min(v[k] for v in points) for k in range(3))); hi=Vector(tuple(max(v[k] for v in points) for k in range(3)))
center=(lo+hi)/2; height=hi.z-lo.z
target=Vector((center.x,center.y,hi.z-height*.075))
scene=bpy.context.scene; scene.render.engine='BLENDER_WORKBENCH'; scene.render.resolution_x=800;scene.render.resolution_y=800;scene.render.resolution_percentage=100
sh=scene.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.background_type='WORLD'
scene.world.color=(.12,.12,.12)
bpy.ops.object.camera_add(); cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=height*.29
for name,direction in [('front',(0,-1,.04)),('side',(1,0,.04)),('back',(0,1,.04))]:
    cam.location=target+Vector(direction)*height*2
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.abspath('blender-output/'+name+'.png')
    bpy.ops.render.render(write_still=True)
with open('blender-output/report.json','w') as f:json.dump({'meshes':[{'name':o.name,'vertices':len(o.data.vertices),'faces':len(o.data.polygons)} for o in body],'source':'assets/harley-v2.glb','geometry_edited':False},f,indent=2)
