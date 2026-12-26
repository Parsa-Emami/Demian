import bpy as b
from pathlib import Path
import sys, math
folder = Path(sys.argv[sys.argv.index('--')+1])
reference = None
for subject in ('Helia','Hannaneh'):
    for clip,frames in [('Idle',90),('Walk',32),('Run',24),('Sprint',20),('Hover',60)]:
        path = folder/(subject+'_'+clip+'.fbx')
        b.ops.wm.read_factory_settings(use_empty=True)
        b.context.scene.render.fps=30
        b.ops.import_scene.fbx(filepath=str(path),anim_offset=0)
        rig, = [o for o in b.context.scene.objects if o.type=='ARMATURE']
        mesh, = [o for o in b.context.scene.objects if o.type=='MESH']
        structure = {v.name:v.parent.name if v.parent else None for v in rig.data.bones}
        reference = reference or structure
        assert structure == reference and len(structure)==17
        assert mesh.find_armature()==rig and all(v.groups for v in mesh.data.vertices)
        assert 1.5 < mesh.dimensions.z < 1.8, mesh.dimensions.z
        assert rig.animation_data.action
        def pose(i):
            b.context.scene.frame_set(i)
            return [x for bone in rig.pose.bones for row in bone.matrix for x in row]
        start=pose(1)
        for i in range(2,frames+2):
            current=pose(i)
            assert all(math.isfinite(x) for x in current)
            if i==frames//4:
                assert max(abs(a-z) for a,z in zip(start,current))>.001
        assert tuple(round(x) for x in rig.animation_data.action.frame_range)==(1,frames+1)
        assert max(abs(a-z) for a,z in zip(start,current))<.001
        print('PASS',path.name,frames,len(mesh.data.vertices))
