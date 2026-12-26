import bpy as b
import hashlib, math, sys, json
from pathlib import Path
from math import sin, cos, pi, exp

root = Path(__file__).resolve().parents[3]
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)
refs = [
    ('Helia', 'helia-v1615/helia.webp', 'a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e'),
    ('Hannaneh', 'hannaneh-v17/hannaneh.webp', 'd90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717')
]
gate = json.loads((root/'demian/docs/character-standards/cqa-01/helia-3.18.4.json').read_text())
assert gate['status'] == 'PASS' and gate['version'] == '3.18.4'
for name, source, digest in refs:
    assert hashlib.sha256((root/'demian/sources'/source).read_bytes()).hexdigest() == digest
    h = name == 'Helia'
    b.ops.wm.read_factory_settings(use_empty=True)
    scene = b.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = .01
    scene.render.fps = 30
    b.ops.object.armature_add(enter_editmode=True)
    rig = b.context.object
    rig.name = 'Armature'
    bones = rig.data.edit_bones
    bones.remove(bones[0])
    def bone(key, parent, a, z):
        v = bones.new(key)
        v.head, v.tail = a, z
        if parent:
            v.parent = bones[parent]
    bone('root', None, (0,0,0), (0,0,12))
    for key,parent,z,t in [('pelvis','root',82,94),('spine','pelvis',94,119),('neck','spine',119,128),('head','neck',128,157)]:
        bone(key,parent,(0,0,z),(0,0,t))
    for s,k in [(1,'_l'),(-1,'_r')]:
        for key,parent,a,z in [
            ('arm','spine',(15,0,115),(21,0,94)),('forearm','arm'+k,(21,0,94),(24,-2,76)),
            ('hand','forearm'+k,(24,-2,76),(25,-2,66)),('thigh','pelvis',(8,0,82),(9,-1,46)),
            ('shin','thigh'+k,(9,-1,46),(10,0,9)),('foot','shin'+k,(10,0,9),(10,-11,5))]:
            bone(key+k,parent,(s*a[0],*a[1:]),(s*z[0],*z[1:]))
    b.ops.object.mode_set(mode='OBJECT')
    verts, faces, slots, weights = [], [], [], {}
    colors = dict(skin='EAA77A' if h else 'EFB384',hair='48261D' if h else '221920',shine='804832' if h else 'F7CA87',
                  shirt='211C20' if h else '302632',pants='302B2B' if h else '211F29',boot='16141A',gold='DDA451',eye='24151B',white='FFF3DD',lip='9E4643')
    def loft(mat, rows, n=16):
        start = len(verts)
        def face(f):
            faces.append(f)
            slots.append(list(colors).index(mat))
        for j,(x,y,z,w,d,bind) in enumerate(rows):
            for i in range(n):
                t = 2*pi*i/n
                p = len(verts)
                for key,amount in ({bind:1} if isinstance(bind,str) else bind).items():
                    weights.setdefault(key,[]).append((p,amount))
                verts.append((x+w*cos(t),y+d*sin(t),z))
                if j:
                    q = p+1 if i+1<n else p+1-n
                    face((p-n,q-n,q,p))
        face(tuple(reversed(range(start,start+n))))
        face(tuple(range(len(verts)-n,len(verts))))
    def oval(mat,key,x,y,z,w,d,r):
        loft(mat,[(x,y,z+r*sin(i*pi/10),w*cos(i*pi/10),d*cos(i*pi/10),key) for i in range(-4,5)])
    loft('skin',[(0,0,z,5,5,'neck') for z in [116,132]])
    loft('skin',[(0,0,z,w,d,'head') for z,w,d in [(125,4,6),(128,10,11),(135,15,14),(145,16 if h else 15,14.6),(154,13,12),(158,7,6)]],32)
    oval('skin','head',0,-14,136,1.2,1.25,1.4)
    oval('lip','head',0,-13.1,132,3,.65,.7)
    oval('hair','head',0,6,143,19,13,20)
    oval('hair','head',0,3,155,17,12,8)
    for s,k in [(1,'_l'),(-1,'_r')]:
        for mat,x,y,z,w,d,r in [('white',6,-13.4,140,3.5,1,2.8),('eye',6,-14.2,140,2.35,.8,2.7),('white',5.5,-15,141,.7,.3,.7),('hair',6,-13.8,145,3.8,.7,.6)]:
            oval(mat,'head',s*x,y,z,w,d,r)
        oval('hair','head',s*6,-14,142.5,3.8,.6,.5)
        oval('lip','head',s*2.5,-13,132.4 if h else 133,.85,.5,.48)
        if h:
            for j in range(4):
                oval('hair','head',s*(15+j),j*3,127+j*3,5,5,5)
        for j in range(6):
            rows = []
            for i in range(15):
                u=i/14
                x=1.5+15*sin(u*2.4)+sin(u*15+j*.5)*(2.2 if h else 1.1)+.58*j+3*exp(-((u-.30)/.14)**2)
                rows.append((s*x,-10+3.6*j,122+j*.45+37*(1-u),.45+3.5*sin(pi*u)**.6,3,'head' if u<.78 else {'head':.85,'neck':.15}))
            loft('shine' if j==0 or (not h and j==2) else 'hair',rows[::-1],10)
        upper,lower,hand='arm'+k,'forearm'+k,'hand'+k
        thigh,shin,foot='thigh'+k,'shin'+k,'foot'+k
        loft('shirt',[(s*x,0,z,w,w,bind) for x,z,w,bind in [
            (22 if h else 24,91 if h else 76,5 if h else 6,lower),(21,94,6 if h else 8,{upper:.5,lower:.5}),
            (18,106,5 if h else 8,upper),(15,115,6,upper),(14,119,3,{upper:.6,'spine':.4})]])
        loft('skin',[(s*x,-2,z,w,w*.8,bind) for x,z,w,bind in [(25,66,1,hand),(25,70,3.7,hand),(24,76,2.6,{hand:.5,lower:.5}),(22,87,3.6,lower),(21,94,3.6,lower)]])
        oval('skin',hand,s*22,-3,72,1.6,1.7,3)
        if h:
            oval('pants',lower,s*21,-.6,92,6.3,6,2.2)
        else:
            oval('shirt',lower,s*24,-1,78,6.5,6,3.2)
        for z in [6,8,10]:
            oval('pants',foot,s*10,-7,z,4,.7,.48)
        if s==1 and h:
            oval('gold',lower,24,-2,78,3.6,3.5,1.5)
            oval('boot',lower,24,-5,78,2,1,2)
        loft('pants',[(s*x,0,z,w,w*1.1,bind) for x,z,w,bind in [
            (10,8,9 if h else 4,shin),(10,17,8 if h else 4,shin),(9,36,8 if h else 5,shin),
            (9,46,8 if h else 5,{shin:.5,thigh:.5}),(8,56,8 if h else 6,thigh),(8,77,9,thigh),(7,86,8,{'pelvis':.8,thigh:.2}),(7,91,7,'pelvis')]])
        loft('boot',[(s*10,y,z,w,d,foot) for y,z,w,d in [(-4,0,6,11),(-4,4,6.5,11),(-4,7,6,10),(0,10,5,6),(0,12 if h else 19,5,5)]])
    loft('shirt',[(0,0,z,w,d,bind) for z,w,d,bind in [(74 if not h else 87,18 if not h else 16,12,'pelvis'),(91,12 if h else 18,10,{'pelvis':.6,'spine':.4}),(105,15,11,'spine'),(115,17,9,'spine'),(120,7,6,'spine')]])
    if h:
        loft('boot',[(0,0,z,15,11,'pelvis') for z in [86,91]])
        oval('gold','pelvis',0,-11,89,3,1,2)
        oval('gold','spine',0,-10.6,111,1.4,1.5,2)
        for side in [-1,1]:
            loft('gold',[(0,-10.6,111,.32,.32,'spine'),(side*5,-6.1,120,.32,.32,'spine')])
            oval('pants','pelvis',side*7,-10,89,.8,1,3.2)
        loft('skin',[(0,-10.5,113,.3,.3,'spine'),(0,-7,120,5,2,'spine')])
    else:
        oval('shirt','neck',0,0,121,11,10,5)
        oval('gold','neck',7,-8,120,1.2,1,1.2)
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj=b.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    for key,color in colors.items():
        m=b.data.materials.new(name+'_'+key)
        m.diffuse_color=tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
        m.metallic=.72 if key=='gold' else 0
        m.roughness=.35 if key in ('eye','gold') else .77
        mesh.materials.append(m)
    for poly,slot in zip(mesh.polygons,slots):
        poly.material_index=slot
        poly.use_smooth=True
    for key,group in weights.items():
        vg=obj.vertex_groups.new(name=key)
        for index,value in group:
            vg.add([index],value,'REPLACE')
    assert all(abs(sum(g.weight for g in v.groups)-1)<.00001 for v in mesh.vertices)
    assert not mesh.validate()
    obj.parent=rig
    obj.modifiers.new('Skin','ARMATURE').object=rig
    scene.frame_start=1
    for clip,frames,angle in [('Idle',90,0),('Walk',32,23),('Run',24,41),('Sprint',20,54),('Hover',60,0)]:
        scene.frame_end=frames+1
        rig.animation_data_clear()
        for i in range(frames+1):
            t=2*pi*i/frames
            for p in rig.pose.bones:
                p.rotation_mode='XYZ'
                a=0
                phase=t+(pi if p.name.endswith('_r') else 0)
                if p.name.startswith('thigh_'): a=angle*sin(phase)
                if p.name.startswith('shin_'): a=-angle*1.4*max(0,cos(phase))**2
                if p.name.startswith('arm_'): a=-.8*angle*sin(phase)
                if p.name.startswith('forearm_'): a=10+angle*.85
                if p.name=='spine': a=1.5*sin(t)+angle*.2
                p.rotation_euler=(math.radians(a),0,0)
                p.keyframe_insert('rotation_euler',frame=i+1)
            pelvis=rig.pose.bones['pelvis']
            pelvis.location.y=12+2*sin(t) if clip=='Hover' else (angle*.05*(1-cos(2*t)) if angle else .35*sin(t))
            pelvis.keyframe_insert('location',frame=i+1)
        rig.animation_data.action.name=name+'_'+clip
        scene.frame_set(1)
        if clip=='Idle':
            b.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')))
        b.ops.export_scene.fbx(filepath=str(out/(name+'_'+clip+'.fbx')),object_types={'ARMATURE','MESH'},add_leaf_bones=False,bake_anim_use_all_actions=False,bake_anim_use_nla_strips=False,bake_anim_simplify_factor=0)
