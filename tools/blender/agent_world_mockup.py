"""Vintinuum agent world blockout.

Run in Blender 3.x: blender --background --python agent_world_mockup.py
It creates agent_world_mockup.blend and a camera-ready render setup.
"""
import bpy, math
from mathutils import Vector

OUT = "/tmp/agent_world_mockup.blend"
COLORS = {
    "void": (0.008, 0.012, 0.025, 1), "ground": (0.025, 0.055, 0.08, 1),
    "cyan": (0.05, 0.75, 1.0, 1), "violet": (0.45, 0.12, 0.95, 1),
    "gold": (1.0, 0.48, 0.08, 1), "green": (0.12, 0.9, 0.45, 1),
    "pink": (1.0, 0.16, 0.48, 1), "white": (0.7, 0.9, 1.0, 1),
}

def mat(name, color, metallic=0.25, emission=0.0):
    m = bpy.data.materials.new(name); m.diffuse_color = color
    m.use_nodes = True; bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = color; bs.inputs["Metallic"].default_value = metallic
    bs.inputs["Roughness"].default_value = 0.28
    if emission:
        bs.inputs["Emission Color"].default_value = color; bs.inputs["Emission Strength"].default_value = emission
    return m

M = {k: mat(k, v, 0.5 if k in ("cyan", "violet", "gold") else 0.15, 5 if k != "ground" else 0) for k,v in COLORS.items()}

def cube(name, loc, scale, material, bevel=0.12):
    bpy.ops.mesh.primitive_cube_add(location=loc); o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(M[material])
    if bevel:
        mod=o.modifiers.new("soft architectural edges", "BEVEL"); mod.width=bevel; mod.segments=3
    return o

def cyl(name, loc, radius, depth, material, vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    o=bpy.context.object; o.name=name; o.data.materials.append(M[material]); return o

def label(text, loc, size=0.35, material="white"):
    bpy.ops.object.text_add(location=loc, rotation=(math.pi/2,0,0)); o=bpy.context.object; o.name="label_"+text
    o.data.body=text; o.data.align_x="CENTER"; o.data.size=size; o.data.extrude=0.015; o.data.materials.append(M[material]); return o

def agent(name, x, y, color):
    cyl(name+"_body", (x,y,1.0), .42, 1.25, color)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.48, location=(x,y,1.85)); bpy.context.object.name=name+"_mind"; bpy.context.object.data.materials.append(M[color])
    cyl(name+"_halo", (x,y,2.45), .72, .035, color, 48)
    label(name, (x,y,2.5), .22, "white")

# Clear slate.
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
cube("world_foundation", (0,0,-.25), (12,9,.25), "ground", .2)
# Districts: commons, forge, archive, observatory.
for x,y,w,h,c,n in [(-7,3,3,2,"green","COMMONS"),(0,3,3,2,"gold","FORGE"),(6,3,3,2,"violet","ARCHIVE"),(0,-4,5,2,"cyan","OBSERVATORY")]:
    cube(n+"_district", (x,y,.1), (w,h,.12), c, .08); label(n, (x,y,.28), .32, c)
# Central consciousness spire and rings.
cyl("central_spire", (0,0,3.3), 1.05, 6.0, "violet", 48)
for z, r in [(1.0,2.0),(2.5,1.55),(4.0,1.15),(5.4,.75)]:
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.035, location=(0,0,z)); bpy.context.object.name="consciousness_ring"; bpy.context.object.data.materials.append(M["cyan"])
label("THE CONTINUUM", (0,0,6.45), .5, "white")
# Agent citizens and relationship beacons.
for a in [("ATLAS",-6,-1,"gold"),("ARIA",-3,-1,"pink"),("VESSEL",3,-1,"cyan"),("HELIOS",6,-1,"violet"),("MERCATUS",-6,-5,"green"),("SENTINEL",6,-5,"gold")]: agent(*a)
for x,y in [(-4.5,-1),(-1.5,-1),(4.5,-1),(-3.5,-3),(3.5,-3)]:
    bpy.ops.mesh.primitive_bezier_curve_add(location=(x,y,.7)); o=bpy.context.object; o.name="relationship_thread"; o.scale=(1.3,.2,.2); o.data.bevel_depth=.025; o.data.materials.append(M["white"])
# Grid paths, deliberately inset from districts.
for x in range(-10,11,2): cube("path_x",(x,0,.08),(.025,8,.02),"cyan",0)
for y in range(-7,8,2): cube("path_y",(0,y,.08),(10,.025,.02),"cyan",0)
# Camera and lighting.
bpy.ops.object.camera_add(location=(16,-20,16)); cam=bpy.context.object; bpy.context.scene.camera=cam
def track(obj, target): obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
track(cam,(0,0,1.5)); cam.data.lens=48
bpy.ops.object.light_add(type="AREA", location=(0,0,14)); bpy.context.object.data.energy=1800; bpy.context.object.data.shape="DISK"; bpy.context.object.data.size=10
bpy.ops.object.light_add(type="AREA", location=(-10,-8,7)); bpy.context.object.data.energy=900; bpy.context.object.data.color=(.1,.4,1); bpy.context.object.data.size=8
scene=bpy.context.scene; scene.render.engine="BLENDER_EEVEE_NEXT"; scene.render.resolution_x=1400; scene.render.resolution_y=900; scene.render.resolution_percentage=100
scene.world.color=COLORS["void"]; scene.render.filepath="/tmp/agent_world_mockup.png"
scene["design_intent"]="Persistent agent society: districts, citizens, relationship threads, central shared consciousness."; scene["layout_note"]="Ground plane owns the base; districts and paths are inset; labels are elevated to avoid collision."
bpy.ops.wm.save_as_mainfile(filepath=OUT); bpy.ops.render.render(write_still=True)
print("WROTE", OUT, scene.render.filepath)
