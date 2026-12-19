# Blender frost tower sample -> GLB (Y-up, ~game scale: footprint ~3.5, height ~5)
import bpy, bmesh, math, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name, hexc, rough=0.8, metal=0.0, emit=None, alpha=1.0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
    c=tuple(int(hexc[i:i+2],16)/255 for i in (1,3,5)); c=tuple(x**2.2 for x in c)
    b.inputs["Base Color"].default_value=(*c,1); b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal
    if emit: b.inputs["Emission Color"].default_value=(*c,1); b.inputs["Emission Strength"].default_value=emit
    return m
SAND=mat("sandstone","#efe3c2"); SAND_D=mat("sandDark","#cbbd98"); OAK=mat("oak","#7a4a24"); LIME=mat("lime","#a3e635",0.7)
ICE=mat("ice","#7dd3fc",0.15,0.1,emit=0.6); ICE_D=mat("iceDeep","#38bdf8",0.2,0.1,emit=0.4); STONE=mat("stone","#8f8a80")
def fin(o,m,bevel=0.05,seg=2,smooth=False):
    o.data.materials.append(m)
    if bevel: md=o.modifiers.new("bv","BEVEL"); md.width=bevel; md.segments=seg; md.limit_method='ANGLE'
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    return o
def cyl(r1,r2,d,z,v=16,m=SAND,**k):
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r1,radius2=r2,depth=d,location=(0,0,z)); return fin(bpy.context.object,m,**k)
def box(sx,sy,sz,loc,rotz=0,m=SAND,**k):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=(0,0,rotz)); o=bpy.context.object; o.scale=(sx,sy,sz); return fin(o,m,**k)
cyl(2.0,1.9,0.4,0.2,m=STONE,bevel=0.08)                 # plinth
body=cyl(1.55,1.35,2.6,1.7,v=20,m=SAND,bevel=0.06)       # tapered body
# brick courses: thin rings alternating tone
for i in range(5): cyl(1.56-0.04*i,1.52-0.04*i,0.08,0.7+i*0.5,v=20,m=SAND_D,bevel=0.0)
cyl(1.85,1.75,0.35,3.15,v=20,m=SAND_D,bevel=0.06)        # parapet base
for i in range(10):
    a=i/10*2*math.pi; box(0.42,0.36,0.5,(1.66*math.cos(a),1.66*math.sin(a),3.55),a,m=SAND,bevel=0.05)
# door + oak frame
box(0.75,0.3,1.25,(0,-1.42,0.95),0,m=OAK,bevel=0.06)
# lime banners
for a in (math.pi*0.25, math.pi*0.75, math.pi*1.25, math.pi*1.75):
    o=box(0.5,0.06,0.9,(1.5*math.cos(a),1.5*math.sin(a),2.45),a+math.pi/2,m=LIME,bevel=0.02)
# crystal cluster: elongated octahedra
def crystal(loc,h,r,tilt,rz,m=ICE):
    bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=r,radius2=0,depth=h,location=loc,rotation=(tilt,0,rz)); o=bpy.context.object
    bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=r,radius2=0,depth=h*0.35,location=(loc[0],loc[1],loc[2]-h*0.67),rotation=(tilt+math.pi,0,rz)); o2=bpy.context.object
    for x in (o,o2): fin(x,m,bevel=0.0)
crystal((0,0,4.35),1.9,0.42,0,0)
main_parts=[o for o in bpy.context.scene.objects if o.data and o.data.materials and o.data.materials[0].name=='ice']
bpy.ops.object.select_all(action='DESELECT')
for o in main_parts: o.select_set(True)
bpy.context.view_layer.objects.active=main_parts[0]; bpy.ops.object.join()
cr=bpy.context.object; cr.name='crystal'; bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
for i in range(5):
    a=i/5*2*math.pi; crystal((0.55*math.cos(a),0.55*math.sin(a),3.85),0.9,0.2,0.45,a+math.pi/2,m=ICE_D)
out=sys.argv[sys.argv.index('--')+1]
bpy.ops.export_scene.gltf(filepath=out, export_apply=True, export_yup=True)
print("exported", out)
