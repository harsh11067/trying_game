# ---- b8
# macaw clips: Idle, Preen, Fly (one wing beat, on the spot), Glide, Takeoff, Land
import bpy, math, mathutils
from mathutils import Matrix, Quaternion, Vector
user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']
try:
    bpy.context.window.scene=S; arm=bpy.data.objects['Armature.001']; P=arm.pose.bones; names=[b.name for b in P]
    A={k:next(a for a in bpy.data.actions if a.name.endswith('ALL_'+k)) for k in ('Idle','IdleClean','Land')}
    def use(a):
        arm.animation_data.action=a
        if a.slots: arm.animation_data.action_slot=a.slots[0]
    def sample(a,fs):
        use(a); out=[]
        for f in fs: S.frame_set(int(f),subframe=f-int(f)); out.append({n:P[n].matrix_basis.decompose() for n in names})
        return out
    use(A['Land'])
    for f in (1,369,381,393,207): S.frame_set(f); print(f,{n:([round(math.degrees(x)) for x in P[n].matrix_basis.to_euler()],[round(x,1) for x in P[n].location]) for n in ('RL_BoneRoot','RootNode_0','Hips','Bip01_Pelvis')}, [[round(c,2) for c in (arm.matrix_world.to_3x3().normalized()@P['Hips'].matrix.to_3x3().normalized()).col[i]] for i in range(3)])
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
    for a in list(bpy.data.actions):
        if a.name.startswith('YP_'): bpy.data.actions.remove(a)
    def bake(name,keys,step):
        arm.animation_data.action=None; a=bpy.data.actions.new('YP_'+name); arm.animation_data.action=a
        for i,k in enumerate(keys):
            for n,(l,q,s) in k.items():
                b=P[n]; b.rotation_mode='QUATERNION'; b.location=l; b.rotation_quaternion=q; b.scale=s
                b.keyframe_insert('rotation_quaternion',frame=1+i*step)
                if n in ROOT: b.keyframe_insert('location',frame=1+i*step)
        return a
    ROOT={'RL_BoneRoot','RootNode_0','Hips','Bip01_Pelvis'}
    idle=sample(A['Idle'],range(1,400,6)); pre=sample(A['IdleClean'],range(1,402,6)); beat=sample(A['Land'],[369+i*2 for i in range(13)]); gl=sample(A['Land'],[201,207,213,219,213,207,201]); tk=sample(A['Land'],range(33,64,3)); ld=sample(A['Land'],range(497,562,4)); stand=idle[0]
    mid=beat[6]
    def fix(ks,ref):      # on the spot, heading kept: the trunk as it is in the middle of the beat
        return [{n:((ref[n][0],ref[n][1],v[2]) if n in ROOT else v) for n,v in k.items()} for k in ks]
    def level(k,pitch):      # the same trunk, but facing +X over the spot, not banked
        for n,(l,q,sc) in k.items(): P[n].rotation_mode='QUATERNION'; P[n].location=l; P[n].rotation_quaternion=q; P[n].scale=sc
        bpy.context.view_layer.update(); H=P['Hips'].matrix.copy(); hd=(P['Bip01_Head'].matrix.translation-P['Hips'].matrix.translation).normalized(); wl=(P['BN_Wing_L_02'].matrix.translation-P['BN_Wing_R_02'].matrix.translation).normalized()
        x=hd; y=(wl-x*wl.dot(x)).normalized(); z=x.cross(y); B=Matrix((x,y,z)).transposed(); c,s_=math.cos(pitch),math.sin(pitch); W=Matrix(((c,0,-s_),(0,1,0),(s_,0,c)))
        N=(W@B.inverted()@H.to_3x3()).to_4x4(); N.translation=Vector((0,0,REST)); P['Hips'].matrix=N; bpy.context.view_layer.update(); r=dict(k); r['Hips']=P['Hips'].matrix_basis.decompose(); return r
    arm.animation_data.action=None
    for n,(l,q,sc) in stand.items(): P[n].location=l; P[n].rotation_mode='QUATERNION'; P[n].rotation_quaternion=q
    bpy.context.view_layer.update(); REST=P['Hips'].matrix.translation.z; print('rest',REST, P['Bip01_Head'].matrix.translation[:],P['Bip01_L_Toe2Nub'].matrix.translation[:])
    mid=level(mid,0.12); beat=fix(beat,mid)
    for i in range(9,13):      # and the end runs into the beginning
        u=(i-8)/4; beat[i]={n:(a[0],a[1].slerp(beat[0][n][1],u),a[2]) for n,a in beat[i].items()}
    gl=fix(gl,level(gl[1],0.05))
    for nm,k,st in (('Idle',idle,6),('Preen',pre,6),('Fly',beat,2),('Glide',gl,12),('Takeoff',tk,3),('Land',ld,4)):
        a=bake(nm,k,st); print(nm,a.frame_range[:])
    arm.animation_data.action=None
    for nm in ('Idle','Preen','Fly','Glide','Takeoff','Land'):
        a=bpy.data.actions['YP_'+nm]; t=arm.animation_data.nla_tracks.new(); t.name=nm; s=t.strips.new(nm,1,a); t.mute=False
    # a look
    R='C:/Users/kumar/yugure_blender/new2/'; c=bpy.data.objects['yb_cam']; hide={o:o.hide_render for o in S.objects}
    for o in S.objects:
        if o.type=='MESH': o.hide_render=o.name!='U3DMesh'
    S.render.resolution_x=480; S.render.resolution_y=320; c.location=(1.9,-1.9,.9); c.rotation_euler=(Vector((0,0,.25))-c.location).to_track_quat('-Z','Y').to_euler(); c.data.lens=40
    for t in arm.animation_data.nla_tracks: t.mute=True
    for i,(nm,f) in enumerate((('Fly',1),('Fly',7),('Fly',13),('Fly',19),('Glide',1),('Takeoff',1),('Takeoff',16),('Takeoff',31),('Land',1),('Land',20),('Land',40),('Preen',200))):
        t=arm.animation_data.nla_tracks[nm]; t.mute=False; S.frame_set(f); S.render.filepath=R+f'q_{i:02d}.jpg'; bpy.ops.render.render(write_still=True); t.mute=True
    for t in arm.animation_data.nla_tracks: t.mute=False
    for o,h in hide.items(): o.hide_render=h
finally: bpy.context.window.scene=user
# ---- b6
# the bison: a lighter mesh, its own walk, and grazing / looking about / a shake made from its bones
import bpy, math
from mathutils import Quaternion, Vector
user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']; R='C:/Users/kumar/yugure_blender/new2/'
try:
    bpy.context.window.scene=S; arm=bpy.data.objects['Armature']; P=arm.pose.bones; walk=bpy.data.actions.get('Walk') or next(a for a in bpy.data.actions if 'ArmatureAction' in a.name); walk.name='Walk'
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
    for a in list(bpy.data.actions):
        if a.name.startswith('YB_'): bpy.data.actions.remove(a)
    X,Y,Z=Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)); D=math.radians; s=math.sin; T=2*math.pi
    LEGS={'Bone.010.l':0,'Bone.011.l':0,'Bone.014.l':0,'Bone.010.r':0,'Bone.011.r':0,'Bone.014.r':0}
    tail=lambda u,k=1: {'Bone.006':Quaternion(Y,D(7*k*s(T*u))),'Bone.007':Quaternion(Y,D(11*k*s(T*u-.6))),'Bone.008':Quaternion(Y,D(15*k*s(T*u-1.2))),'Bone.009':Quaternion(Y,D(17*k*s(T*u-1.8)))}
    def graze(u):      # nose in the grass, tearing and chewing, a step of the head to the side now and then
        tear=max(0,s(T*u*4))**3; side=s(T*u); r={'Bone.002':Quaternion(X,D(2)),'Bone.003':Quaternion(X,D(17)),'Bone.004':Quaternion(X,D(27+1.2*tear))@Quaternion(Z,D(5*side)),'Bone.005':Quaternion(X,D(4-5*tear+1.2*s(T*u*18)))@Quaternion(Z,D(7*side)),'Bone.010.l':Quaternion(X,D(-9)),'Bone.011.l':Quaternion(X,D(5)),'Bone.010.r':Quaternion(X,D(6)),'Bone.011.r':Quaternion(X,D(2))}; r.update(tail(u*6,.8+.5*s(T*u))); return r
    def idle(u):       # head up a little, chewing, looking slowly from side to side
        look=s(T*u); br=s(T*u*3); r={'Bone.002':Quaternion(X,D(.5*br)),'Bone.003':Quaternion(X,D(-2))@Quaternion(Z,D(5*look)),'Bone.004':Quaternion(X,D(-5+.6*br))@Quaternion(Z,D(10*look)),'Bone.005':Quaternion(X,D(3+1.0*s(T*u*14)))@Quaternion(Z,D(9*look)),'Bone.010.l':Quaternion(X,D(-3)),'Bone.010.r':Quaternion(X,D(3)),'Bone.011.l':Quaternion(X,D(2))}; r.update(tail(u*5,.7)); return r
    def shake(u):      # flies: the great head swung, and the mane after it
        w=s(math.pi*u)**1.5*s(T*u*5); w2=s(math.pi*u)**1.5*s(T*u*5-.7); r={'Bone.003':Quaternion(X,D(3)),'Bone.004':Quaternion(X,D(4))@Quaternion(Y,D(9*w)),'Bone.005':Quaternion(X,D(4))@Quaternion(Y,D(17*w2))}; r.update(tail(u*2,1.6)); return r
    for nm,fn,n in (('Eating',graze,240),('Idle',idle,300),('Shake',shake,48)):
        arm.animation_data.action=None; a=bpy.data.actions.new('YB_'+nm); arm.animation_data.action=a
        for f in range(0,n+1,4):
            r=fn(f/n)
            for b in P:
                b.rotation_mode='QUATERNION'; b.rotation_quaternion=r.get(b.name,Quaternion()); b.location=(0,0,0); b.keyframe_insert('rotation_quaternion',frame=1+f)
    arm.animation_data.action=None
    for nm,a in (('Walk',walk),('Eating',bpy.data.actions['YB_Eating']),('Idle',bpy.data.actions['YB_Idle']),('Shake',bpy.data.actions['YB_Shake'])):
        t=arm.animation_data.nla_tracks.new(); t.name=nm; t.strips.new(nm,1,a)
    c=bpy.data.objects['yb_cam']; hide={o:o.hide_render for o in S.objects}
    for o in S.objects:
        if o.type=='MESH': o.hide_render=o.name!='Bison'
    c.location=(13,-5,3.5); c.rotation_euler=(Vector((0,-.3,1.7))-c.location).to_track_quat('-Z','Y').to_euler(); c.data.lens=45
    for t in arm.animation_data.nla_tracks: t.mute=True
    for i,(nm,f) in enumerate((('Eating',1),('Eating',60),('Idle',75),('Shake',14))):
        t=arm.animation_data.nla_tracks[nm]; t.mute=False; S.frame_set(f); S.render.filepath=R+f'g_{i}.jpg'; bpy.ops.render.render(write_still=True); t.mute=True
    dg=bpy.context.evaluated_depsgraph_get(); arm.animation_data.nla_tracks['Eating'].mute=False; S.frame_set(20); m=bpy.data.objects['Bison'].evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); q=[v.co for v in m.vertices if v.co.y<-2.0]; print('nose lowest',min(v.z for v in q), 'feet',min(v.co.z for v in m.vertices))
    for t in arm.animation_data.nla_tracks: t.mute=False
    for o,h in hide.items(): o.hide_render=h
finally: bpy.context.window.scene=user
# ---- b9
# the scarlet macaw on the blue one's bones: weights carried over in the perched pose, then taken back to the rest pose
import bpy, math, mathutils
from mathutils import Matrix, Vector
user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']; R='C:/Users/kumar/yugure_blender/new2/'
try:
    bpy.context.window.scene=S; arm=bpy.data.objects['Armature.001']; A=bpy.data.objects['U3DMesh']; B=bpy.data.objects['node_id30']
    for t in arm.animation_data.nla_tracks: t.mute=t.name!='Idle'
    S.frame_set(1); dg=bpy.context.evaluated_depsgraph_get()
    def bb(pts): return Vector([min(p[i] for p in pts) for i in range(3)]),Vector([max(p[i] for p in pts) for i in range(3)])
    ae=A.evaluated_get(dg).to_mesh(); pa=[A.matrix_world@v.co for v in ae.vertices]; print('blue posed',bb(pa))
    old=bpy.data.objects.get('Scarlet')
    if old: bpy.data.objects.remove(old)
    o=B.copy(); o.data=B.data.copy(); o.name='Scarlet'; S.collection.objects.link(o)
    for x in S.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
    d=o.modifiers.new('d','DECIMATE'); d.ratio=0.2; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    pb=[v.co.copy() for v in o.data.vertices]; print('scarlet raw',bb(pb),len(o.data.polygons))
    # feet lowest points and head: which way does it face?
    lo,hi=bb(pb); top=sorted(pb,key=lambda p:-p.z)[:60]; print('top',sum(top,Vector())/60,'tail',sum(sorted(pb,key=lambda p:p.z)[:30],Vector())/30)
    print('mats',[ (m.name,[(n.type,n.image.size[:] if n.type=='TEX_IMAGE' and n.image else None) for n in m.node_tree.nodes]) for m in o.data.materials])
    top=sorted(pa,key=lambda p:-p.z)[:30]; print('blue top',sum(top,Vector())/30,'tail',sum(sorted(pa,key=lambda p:p.z)[:30],Vector())/30)
finally: bpy.context.window.scene=user
# ---- b11
import bpy, math
from mathutils import Matrix, Vector, Quaternion
user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']; R='C:/Users/kumar/yugure_blender/new2/'
def mat(n,f,alpha=False,rough=.8):
    m=bpy.data.materials.get(n) or bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(R+f,check_existing=True); t.image.reload(); nt.links.new(t.outputs[0],b.inputs['Base Color']); nt.links.new(b.outputs[0],o.inputs[0]); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=0
    if alpha: nt.links.new(t.outputs[1],b.inputs['Alpha'])
    return m
def only(*L):
    for o in S.objects: o.select_set(o in L)
    bpy.context.view_layer.objects.active=L[0]
try:
    bpy.context.window.scene=S
    # ---- scarlet
    arm=bpy.data.objects['Armature.001']; P=arm.pose.bones; o=bpy.data.objects['Scarlet']
    for t in arm.animation_data.nla_tracks: t.mute=t.name!='Idle'
    S.frame_set(1); k=.058; top=Vector((1.95,0,3.87)); to=Vector((.150,-.014,.650)); n=Vector((.5,0,.86)).normalized(); inv=arm.matrix_world.inverted()
    M={b:arm.matrix_world@P[b].matrix@arm.data.bones[b].matrix_local.inverted()@inv for b in ('Bip01_Head','Bip01_Neck1','Bip01_Neck','Bip01_Spine1','Bip01_Spine','BN_Tail_01','BN_Tail_03','Bip01_L_Foot','Hips')}
    o.vertex_groups.clear(); g={b:o.vertex_groups.new(name=b) for b in M}; sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))
    if not o.get('set'):
        for v in o.data.vertices:
            q=v.co-top; p=q.dot(n); h=sm(-2.3,-1.5,p); nk=sm(-3.9,-2.3,p)*(1-h); tl=sm(-3.2,-5.2,v.co.x)*(1-h-nk); feet=sm(-2.6,-3.1,v.co.z)*(1 if v.co.x>-2.6 else 0)*(1-tl); body=max(0,1-h-nk-tl); w={'Bip01_Head':h,'Bip01_Neck':nk,'BN_Tail_01':tl,'Bip01_L_Foot':feet*body,'Bip01_Spine':body*(1-feet)}
            T=Matrix(((0,)*4,)*4); W=Vector((to.x+q.x*k,to.y+q.y*k,to.z+q.z*k))
            for b,x in w.items():
                if x>1e-4: g[b].add([v.index],x,'REPLACE'); T=T+M[b]*x
            v.co=T.inverted()@W
        o['set']=1
    for m in list(o.modifiers): o.modifiers.remove(m)
    o.parent=arm; o.matrix_parent_inverse=inv; o.data.materials.clear(); o.data.materials.append(mat('scarlet','scarlet_c.jpg',rough=.62)); x=o.modifiers.new('a','ARMATURE'); x.object=arm
    for p_ in o.data.polygons: p_.use_smooth=True
    A=bpy.data.objects['U3DMesh']; A.data.materials.clear(); A.data.materials.append(mat('macaw','macaw_c.png',True,.62))
    for p_ in A.data.polygons: p_.use_smooth=True
    for t in arm.animation_data.nla_tracks: t.mute=False
    only(arm,A,o); bpy.ops.export_scene.gltf(filepath=R+'parrots_raw.glb',use_selection=True,export_format='GLB',export_animation_mode='NLA_TRACKS',use_active_scene=True,export_yup=True,export_image_format='AUTO',export_force_sampling=True,export_frame_step=2,export_optimize_animation_size=True)
    # ---- bison
    arm2=bpy.data.objects['Armature']; b=bpy.data.objects['Bison']
    if len(b.data.polygons)>14000: only(b); d=b.modifiers.new("d","DECIMATE"); d.ratio=.6; bpy.ops.object.modifier_move_to_index(modifier='d',index=0); bpy.ops.object.modifier_apply(modifier='d')
    b.data.materials.clear(); b.data.materials.append(mat('bison','bison_c.jpg',rough=.9)); print('bison tris',len(b.data.polygons))
    only(arm2,b); bpy.ops.export_scene.gltf(filepath=R+'bison_raw.glb',use_selection=True,export_format='GLB',export_animation_mode='NLA_TRACKS',use_active_scene=True,export_yup=True,export_force_sampling=True,export_frame_step=4,export_optimize_animation_size=True)
    # a look at the two
    c=bpy.data.objects['yb_cam']; hide={q:q.hide_render for q in S.objects}
    for q in S.objects:
        if q.type=='MESH': q.hide_render=q.name!='Scarlet'
    for t in arm.animation_data.nla_tracks: t.mute=t.name!='Idle'
    c.location=(1.2,-1.5,.7); c.rotation_euler=(Vector((0,0,.35))-c.location).to_track_quat('-Z','Y').to_euler(); c.data.lens=60
    for i,f in enumerate((1,110,230)): S.frame_set(f); S.render.filepath=R+f's_{i}.jpg'; bpy.ops.render.render(write_still=True)
    bpy.data.objects['U3DMesh'].hide_render=False; S.frame_set(1); S.render.filepath=R+'s_3.jpg'; bpy.ops.render.render(write_still=True)
    for q,h in hide.items(): q.hide_render=h
    for t in arm.animation_data.nla_tracks: t.mute=False
finally: bpy.context.window.scene=user
# ---- b12
# the stone basin cut out of the street it was scanned in, made light, its colour and relief baked on to a sheet of its own
import bpy, bmesh, math, time
from mathutils import Vector
t0=time.time(); user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']; R='C:/Users/kumar/yugure_blender/new2/'
def only(*L):
    for o in S.objects: o.select_set(o in L)
    bpy.context.view_layer.objects.active=L[0]
try:
    bpy.context.window.scene=S; F=bpy.data.objects['Fountain']
    for n in ('BasinHi','Basin'):
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    hi=F.copy(); hi.data=F.data.copy(); hi.name='BasinHi'; S.collection.objects.link(hi); bm=bmesh.new(); bm.from_mesh(hi.data); M=F.matrix_world; bm.transform(M)
    X0,X1,Y0,Y1,Z0=-3.42,6.22,-8.66,2.42,1.2
    for co,no in (((X0,0,0),(-1,0,0)),((X1,0,0),(1,0,0)),((0,Y0,0),(0,-1,0)),((0,Y1,0),(0,1,0)),((0,0,Z0),(0,0,-1))):
        g=bm.verts[:]+bm.edges[:]+bm.faces[:]; bmesh.ops.bisect_plane(bm,geom=g,plane_co=co,plane_no=no,clear_outer=True)
    bm.to_mesh(hi.data); bm.free(); hi.matrix_world.identity(); print('cut',len(hi.data.polygons),[round(v,2) for v in hi.dimensions],round(time.time()-t0,1))
    # the paving left along its foot goes
    bm=bmesh.new(); bm.from_mesh(hi.data); cut=[f for f in bm.faces if (lambda c:c.z<4.6 and f.normal.z>.55 and (c.x<-3.12 or c.x>5.95 or c.y<-8.35 or c.y>2.1))(f.calc_center_median())]; bmesh.ops.delete(bm,geom=cut,context='FACES'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(hi.data); bm.free()
    lo=hi.copy(); lo.data=hi.data.copy(); lo.name='Basin'; S.collection.objects.link(lo); only(lo); d=lo.modifiers.new('d','DECIMATE'); d.ratio=8500/len(lo.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
    for p in lo.data.polygons: p.use_smooth=True
    while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
    lo.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT'); print('low',len(lo.data.polygons),round(time.time()-t0,1))
    hm=bpy.data.materials.new('hi'); hm.use_nodes=True; nt=hm.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); e=nt.nodes.new('ShaderNodeEmission'); t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(R+'fountain/PompeiiFountain-VII-IV_01_Model_3_u1_v1_diffuse.jpg',check_existing=True); nt.links.new(t.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0]); hi.data.materials.clear(); hi.data.materials.append(hm)
    lm=bpy.data.materials.new('basin'); lm.use_nodes=True; nt=lm.node_tree; im={}
    for k in ('c','n'):
        i_=bpy.data.images.new('basin_'+k,1536,1536,alpha=False,float_buffer=False); i_.colorspace_settings.name='sRGB' if k=='c' else 'Non-Color'; n=nt.nodes.new('ShaderNodeTexImage'); n.image=i_; im[k]=n
    lo.data.materials.clear(); lo.data.materials.append(lm); S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=1; S.render.bake.use_selected_to_active=True; S.render.bake.cage_extrusion=.12; S.render.bake.max_ray_distance=.4; S.render.bake.margin=6
    for x in S.objects: x.select_set(x in (hi,lo))
    bpy.context.view_layer.objects.active=lo
    for k,ty in (('c','EMIT'),('n','NORMAL')):
        nt.nodes.active=im[k]; bpy.ops.object.bake(type=ty); im[k].image.filepath_raw=R+f'basin_{k}.png'; im[k].image.file_format='PNG'; im[k].image.save(); print(k,round(time.time()-t0,1))
finally:
    S.render.engine=[e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items if 'EEVEE' in e.identifier][0]; bpy.context.window.scene=user
# ---- b13
import bpy, math
from mathutils import Matrix, Vector
user=bpy.context.window.scene; S=bpy.data.scenes['YG_Beasts']; R='C:/Users/kumar/yugure_blender/new2/'
try:
    bpy.context.window.scene=S; lo=bpy.data.objects['Basin']; old=bpy.data.objects.get('YF_Basin')
    for n in ('YF_Basin','YF_Core'):
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    k=.14; C=Vector((1.4,-3.1,1.25)); T=Matrix.Scale(k,4)@Matrix.Translation(-C)
    o=lo.copy(); o.data=lo.data.copy(); o.name='YF_Basin'; S.collection.objects.link(o); o.data.transform(T)
    m=bpy.data.materials.new('basin'); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); c=nt.nodes.new('ShaderNodeTexImage'); c.image=bpy.data.images.load(R+'basin_c2.jpg',check_existing=True); c.image.reload(); n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(R+'basin_n.png',check_existing=True); n.image.colorspace_settings.name='Non-Color'; q=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(c.outputs[0],b.inputs['Base Color']); nt.links.new(n.outputs[0],q.inputs['Color']); nt.links.new(q.outputs[0],b.inputs['Normal']); b.inputs['Roughness'].default_value=.9; b.inputs['Metallic'].default_value=0
    o.data.materials.clear(); o.data.materials.append(m)
    # what the scan did not see (the sides let into the street): plain slabs just behind its skin
    import bmesh; bm=bmesh.new(); X=(-3.18,6.0); Y=(-8.4,2.28); t=1.0; Zt=6.75
    for (x0,x1,y0,y1) in ((X[0],X[0]+t,Y[0],Y[1]),(X[1]-t,X[1],Y[0],Y[1]),(X[0],X[1],Y[0],Y[0]+t),(X[0],X[1],Y[1]-t,Y[1])):
        g=bmesh.ops.create_cube(bm,size=1)['verts']; bmesh.ops.transform(bm,matrix=Matrix.Translation(((x0+x1)/2,(y0+y1)/2,Zt/2-.6))@Matrix.Diagonal((x1-x0,y1-y0,Zt+1.2,1)),verts=g)
    me=bpy.data.meshes.new('core'); bm.to_mesh(me); bm.free(); me.transform(T); core=bpy.data.objects.new('YF_Core',me); S.collection.objects.link(core); me.materials.append(m); uv=me.uv_layers.new(name='UVMap')
    for p in me.polygons:      # the same hewn stone: a patch of the sheet laid on every face
        L=list(p.loop_indices)
        for li,(u,v) in zip(L,((0,0),(1,0),(1,1),(0,1))): z=me.vertices[me.loops[li].vertex_index].co; n=p.normal; h=(z.y if abs(n.x)>.5 else z.x)/1.9+.5; w=(z.z+.1)/1.15 if abs(n.z)<.5 else z.y/1.9+.5; uv.data[li].uv=(.768+.125*max(0,min(1,h)),.035+.28*max(0,min(1,w)))
    for x in S.objects: x.select_set(x in (o,core))
    bpy.context.view_layer.objects.active=o; bpy.ops.export_scene.gltf(filepath=R+'basin_raw.glb',use_selection=True,export_format='GLB',export_animations=False,use_active_scene=True,export_image_format='AUTO')
    hide={x:x.hide_render for x in S.objects}
    for x in S.objects:
        if x.type=='MESH': x.hide_render=x not in (o,core)
    cam=bpy.data.objects['yb_cam']; S.render.resolution_x=640; S.render.resolution_y=480
    for i,(p_,l) in enumerate((((-2.3,-1.6,1.7),(0,0,.5)),((2.0,-2.0,1.5),(0,0,.5)),((1.6,2.2,1.5),(0,0,.5)))): cam.location=p_; cam.rotation_euler=(Vector(l)-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.lens=42; S.render.filepath=R+f'w_{i}.jpg'; bpy.ops.render.render(write_still=True)
    for x,h in hide.items(): x.hide_render=h
    bpy.data.libraries.write(R+'beasts.blend',{S},fake_user=True,compress=True)
finally: bpy.context.window.scene=user
