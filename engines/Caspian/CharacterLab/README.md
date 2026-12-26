# Caspian Character Lab

Archived 3D study. Do not run the FBX steps for Demian gameplay. The active [2D criteria](classic-2d.csv) and [Combat2D](../Combat2D.md) replace this experiment for new work.

Isolated experimental source. No asset here is an approved replacement. The shipped canvas runner and Classic paths stay unchanged. Start at [the production brief](../../../demian/docs/character-standards/CASPIAN-RD.fa.md).

Blender 4.3.2, from this folder, with a fresh output directory:

    blender -b --python-exit-code 1 -P build.py -- /tmp/caspian-cast
    blender -b --python-exit-code 1 -P verify.py -- /tmp/caspian-cast
    blender -b --python-exit-code 1 -P verify.py -- FBX

The editable .blend contains Idle. Each binary FBX contains a mesh, a matching 17-bone hierarchy and one baked 30 fps clip. Blender +X is anatomical left, camera looking along +Y. One scene unit = 1 cm. References are hash-checked, geometry is hand parameterized, not traced or scanned. Rebuild in scratch, review, then select FBX files explicitly. Do not compare binary hashes of fresh exports with timestamped headers.

## Unreal review (not run here)

Open DinoRun59.uproject in the matching editor. Use legacy FBX import for these FbxImportUI options. With PythonScriptPlugin enabled run CharacterLab/import_cast.py using Execute Python Script. It imports Idle first per subject and uses its skeleton for the four additional animation-only imports. No replacements. An incomplete import can leave assets in the batch folder. Use a fresh DEMIAN_CAST_BATCH environment name for a retry. Inspect Output Log for ten validated paths. Open the skeletal mesh and each animation, verify facing, 1.5–1.8 m bounds, 30 Hz sampling, material slots and left wrist. The two skeleton assets have compatible names, not a shared UObject. Check retarget poses manually before sharing animation.

The rig has rigid regions and blended seams, no fingers or facial controls. Overlaps, foot sliding, motion direction, base color conversion, hair and cloth intersections remain art review items. No collision, IK, production skin, UV textures, or shipped runtime activation. In particular a closed cycle is not proof of valid contacts. Compare all eight camera bearings, original scale and gaze, and normal/Save Data gameplay before any promotion. Never put generated review assets into a release by default.

![Blender front study only — Helia left and Hannaneh right](study.jpg)

Evidence at base 2b45d7d0 with router and unreal-cpp-gameplay guidance: Blender 4.3.2 round trip passed 10 clips (17 bones, 8728 and 6872 vertices). Python syntax checked, no UE Editor. Existing Classic motion regression covered 174 exposures each. UI layers, upstream skill integrity, playable PWA and versioned chunk gates passed. Standalone C++ parity and controls passed with leak detection disabled due to ptrace. No native, device or replacement browser acceptance.
