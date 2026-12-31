# things found and brought into the valley: a water mill (denj666), a wooden well (ahmagh2e), an old bare tree (iGauravRajput), a luna moth
# (Meleagors). Lightened, laid out on few materials, set to the size they have here, and what turns given its own origin on its axle.
import bpy, math
from mathutils import Vector, Matrix
R=r'C:\Users\kumar\yugure_blender\newmodels'; user=bpy.context.window.scene
for s in [s for s in bpy.data.scenes if s.name.startswith(('YG_Finds','YG_Preview'))]: bpy.data.scenes.remove(s)
sc=bpy.data.scenes.new('YG_Finds'); bpy.context.window.scene=sc
def img(p,data=False): i=bpy.data.images.load(p,check_existing=True); i.colorspace_settings.name='Non-Color' if data else 'sRGB'; return i
def mat(name,col,nor=None,orm=None,rough=None,alpha=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; T=m.node_tree; b=next(n for n in T.nodes if n.type=='BSDF_PRINCIPLED'); L=T.links
    def tx(p,d): n=T.nodes.new('ShaderNodeTexImage'); n.image=img(p,d); return n
    c=tx(col,False); L.new(c.outputs[0],b.inputs['Base Color'])
    if alpha: L.new(c.outputs[1],b.inputs['Alpha'])
    if nor: n=T.nodes.new('ShaderNodeNormalMap'); L.new(tx(nor,True).outputs[0],n.inputs['Color']); L.new(n.outputs[0],b.inputs['Normal'])
    if orm: s=T.nodes.new('ShaderNodeSeparateColor'); L.new(tx(orm,True).outputs[0],s.inputs[0]); L.new(s.outputs[1],b.inputs['Roughness']); b.inputs['Metallic'].default_value=0
    if rough: L.new(tx(rough,True).outputs[0],b.inputs['Roughness']); b.inputs['Metallic'].default_value=0
    return m
def news(f): a=set(sc.objects); f(); bpy.context.view_layer.update(); return [o for o in sc.objects if o not in a]
def only(L): 
    for o in sc.objects: o.select_set(False)
    for o in L: o.select_set(True)
    bpy.context.view_layer.objects.active=L[0]
def flat(o): m=o.matrix_world.copy(); o.parent=None; o.data=o.data.copy(); o.data.transform(m); o.matrix_world=Matrix()
def thin(o,ratio): d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; only([o]); bpy.ops.object.modifier_apply(modifier='d')
def place(o,at,s): o.data.transform(Matrix.Scale(s,4)@Matrix.Translation(-Vector(at))); o.location=Vector((0,0,0))
out=[]
try:
    # ---- the mill
    M=[o for o in news(lambda:bpy.ops.import_scene.gltf(filepath=R+r'\mill\scene.gltf'))]; me=[o for o in M if o.type=='MESH']; mm=mat('YF_Mill',R+r'\mill_baseColor.png',R+r'\mill_normal.png',R+r'\mill_metallicRoughness.png'); worst=0
    for o in me:
        k=int(o.data.materials[0].name.split('.')[0].split('_')[-1]); flat(o); uv=o.data.uv_layers.active.data
        for u in uv: x,y=u.uv; worst=max(worst,-x,-y,x-1,y-1); x=min(.998,max(.002,x)); y=min(.998,max(.002,y)); u.uv=((k%6+x)/6, 1-((k//6)+1-y)/3)
        o.data.materials.clear(); o.data.materials.append(mm)
    out.append(('uv beyond',round(worst,3))); G={'Wheel':[4,6,7,11,13],'Gear':[9],'Stone':[27]}; S=2.15; C=Vector((0.05,0,0)); AX={'Wheel':(0.052,0,0.70),'Gear':(0.024,0.012,0),'Stone':(0.024,0.012,0)}; used=set(); keep={4:.16,6:.13,7:.13,9:.16,11:.3,13:.12,15:.22,39:.25}
    NO={o:int(o.name.split('.')[0].split('_')[-1]) for o in me}; N=NO.get
    rest=list(me)
    for o in me: thin(o,keep.get(N(o),.25))
    parts={}
    for g,ids in list(G.items())+[('Frame',None)]:
        L=[o for o in rest if (N(o) in ids if ids else True)]; rest=[o for o in rest if o not in L]; only(L)
        if len(L)>1: bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active; o.name='YF_Mill_'+g; parts[g]=o
    for g,o in parts.items(): a=AX.get(g,(0,0,0)); place(o,a,S); o.location=Vector(a)*S; out.append((o.name,len(o.data.polygons)))
    # ---- the well
    w=[o for o in news(lambda:bpy.ops.import_scene.fbx(filepath=R+r'\well\source\the well.fbx')) if o.type=='MESH'][0]; flat(w); w.data.materials.clear(); w.data.materials.append(mat('YF_Well',R+r'\well\textures\BaseColor.png',R+r'\well\textures\Normal.png',None,R+r'\well\textures\Roughness.png')); place(w,(0,0,0),.66); w.name='YF_Well'; w['uv']=len(w.data.uv_layers)
    out.append(('well',len(w.data.polygons),[round(v,2) for v in w.dimensions]))
    # ---- the old tree
    t=[o for o in news(lambda:bpy.ops.import_scene.gltf(filepath=R+r'\oldtree\tree.glb')) if o.type=='MESH'][0]; flat(t); z=min(v.co.z for v in t.data.vertices); thin(t,.17); place(t,(0,0,z),4.4); t.name='YF_OldTree'; t.data.materials[0].name='YF_OldTree'; out.append(('tree',len(t.data.polygons)))
    # ---- the moth, wings spread flat (its own rest pose)
    X=news(lambda:bpy.ops.wm.usd_import(filepath=R+r'\moth\scene.usdc')); arm=[o for o in X if o.type=='ARMATURE'][0]; arm.data.pose_position='REST'; bpy.context.view_layer.update(); m=[o for o in X if o.type=='MESH' and len(o.vertex_groups)>9][0]
    dg=bpy.context.evaluated_depsgraph_get(); ev=bpy.data.meshes.new_from_object(m.evaluated_get(dg)); mw=m.matrix_world.copy(); q=bpy.data.objects.new('YF_Moth',ev); sc.collection.objects.link(q); ev.transform(mw)
    out.append(('moth rest',[round(v) for v in q.dimensions],len(ev.polygons),[ma.name for ma in ev.materials]))
    for o in sc.objects: o.hide_render=not o.name.startswith('YF_')
    bpy.ops.wm.save_as_mainfile(filepath=R+r'\finds.blend',copy=True)
    for n,sel in (('finds_mill',[o for o in sc.objects if o.name.startswith('YF_Mill')]),('finds_well',[w]),('finds_tree',[t]),('finds_moth',[q])):
        only(sel); bpy.ops.export_scene.gltf(filepath=R+'\\'+n+'_raw.glb',use_selection=True,export_format='GLB',export_apply=False,export_animations=False,export_skins=False,use_active_scene=True)
finally: bpy.context.window.scene=user
print(out)
