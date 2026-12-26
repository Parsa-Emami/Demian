import os
import re
from pathlib import Path
import unreal as ue

source = Path(__file__).resolve().parent/'FBX'
batch = os.environ.get('DEMIAN_CAST_BATCH', 'Study01')
if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,47}',batch):
    raise ValueError('Use a new alphanumeric batch name')
dest = '/Game/CaspianLab/'+batch
assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
tools = ue.AssetToolsHelpers.get_asset_tools()
if assets.does_directory_exist(dest):
    raise RuntimeError('Batch already exists. Set DEMIAN_CAST_BATCH to a new identifier.')
for subject in ('Helia','Hannaneh'):
    skeleton = None
    for clip,frames in [('Idle',90),('Walk',32),('Run',24),('Sprint',20),('Hover',60)]:
        base = subject+'_'+clip
        task = ue.AssetImportTask()
        ui = ue.FbxImportUI()
        initial = skeleton is None
        ui.set_editor_property('automated_import_should_detect_type',False)
        ui.set_editor_property('mesh_type_to_import',ue.FBXImportType.FBXIT_SKELETAL_MESH if initial else ue.FBXImportType.FBXIT_ANIMATION)
        for field,value in dict(import_mesh=initial,import_as_skeletal=True,import_animations=True,import_materials=initial,import_textures=False).items():
            ui.set_editor_property(field,value)
        if not initial:
            ui.set_editor_property('skeleton',skeleton)
        data = ui.get_editor_property('anim_sequence_import_data')
        data.set_editor_property('use_default_sample_rate',True)
        for field,value in dict(filename=str(source/(base+'.fbx')),destination_path=dest+'/'+subject,
                                destination_name=base,automated=True,save=True,replace_existing=False,
                                options=ui,factory=ue.FbxFactory()).items():
            task.set_editor_property(field,value)
        tools.import_asset_tasks([task])
        results = [assets.load_asset(p) for p in task.get_editor_property('imported_object_paths')]
        if initial:
            mesh, = [item for item in results if isinstance(item,ue.SkeletalMesh)]
            skeleton = mesh.get_editor_property('skeleton')
            if not skeleton:
                raise ValueError(base+' has no skeleton')
        seq, = [item for item in results if isinstance(item,ue.AnimSequence)]
        if seq.get_editor_property('skeleton') != skeleton or abs(seq.get_play_length()-frames/30)>.035:
            raise ValueError(base+' unexpected skeleton or duration')
        ue.log('Validated '+seq.get_path_name())
