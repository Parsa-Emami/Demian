from math import cos, tau
from pathlib import Path

from build_arsal_v16 import (
    ART, BUDGETS, REFINED_REVISION, ROOT, RUNNER_BUDGET_MIB, WORLD_CELLS, build_frames,
    create_atlas, expected_atlases, read, verify_atlas, verify_source, write,
)
from combat.combat_reference_poses import sample_keys
from combat.combat_reference_rig import CombatRig, sources, turnaround_poses
from darya_v16_motion import NEUTRAL, Pose, gait

GAITS = ('walk', 'run', 'sprint')


def gait_pose(direction, moving, phase, runner):
    base = gait(direction, moving, phase, runner=runner)
    shift, height, tilt = base.body
    hands = tuple((x * .9, y * .82) for x, y in base.hands)
    contact = max(0, cos(phase * 2 * tau)) ** 3 if runner and moving == 'run' else 0
    return Pose((shift, height * .8 - 2.4 * contact, tilt * .84 * (1 - .23 * contact)),
                base.feet, hands, base.clearance)


def refine_direction(library, rig, direction, runner):
    counts = (16, 24, 24) if runner else (12, 16, 16)
    keys = {moving: [gait_pose(direction, moving, index / count, runner) for index in range(count)]
            for moving, count in zip(GAITS, counts, strict=True)}

    def sprites(poses):
        return [rig.render(pose)[0] for pose in poses]

    for moving, poses in keys.items():
        library[moving] = sprites(poses)
    library['dash'] = library['sprint']
    walk, run = keys['walk'], keys['run']
    loading = walk[0].tween(NEUTRAL, .55)
    bridge = list(sample_keys((NEUTRAL, loading, walk[0]), 6))
    library['start'] = sprites(bridge)
    library['stop'] = sprites(sample_keys((walk[-1], walk[0].tween(NEUTRAL, .7), NEUTRAL), 6))
    if runner:
        library['run-start'] = sprites(sample_keys((NEUTRAL, loading, run[0]), 6))
        for state in ('land', 'slide-exit', 'recover'):
            library[state][-1] = library['run'][0]
    return library


def refine(destination):
    destination = Path(destination)
    if not (destination / 'manifests/character_manifest_v4.json').is_file():
        raise ValueError('Refining the gait requires an isolated copy of the sealed Arsal V16 candidate')
    layout = read(ART / 'layout.json')
    world, side = build_frames(layout, verify_source(layout))
    standing = turnaround_poses('arsal', sources(ROOT, 'arsal'))
    rigs = {direction: CombatRig(art, direction, 'arsal') for direction, art in standing.items()}
    for direction, library in world.items():
        refine_direction(library, rigs[direction], direction, False)
    side_view = {direction: refine_direction({**library}, rigs[direction], direction, False)
                 for direction, library in side.items()}
    for direction, library in side.items():
        refine_direction(library, rigs[direction], direction, True)
    reports = {}
    for variant, name in expected_atlases().items():
        cell, budget = (96, RUNNER_BUDGET_MIB) if variant == 'runner' else (WORLD_CELLS[variant], BUDGETS[variant])
        target = destination / name
        create_atlas(layout, world, side if variant == 'runner' else side_view,
                     variant, target, cell, budget, refined_gaits=True)
        reports[variant] = verify_atlas(layout, variant, target, refined_gaits=True)

    manifests = destination / 'manifests'
    for name in ('character_manifest_v4.json', 'arsal_animation_manifest_v16.json',
                 'arsal_reference_manifest.json', 'arsal_qa_status.json'):
        path = manifests / name
        data = read(path)
        data['art_revision'] = REFINED_REVISION
        if name == 'arsal_animation_manifest_v16.json':
            data['timing'] = 'V15 clip duration. Walk, run and sprint use independently articulated gait phases.'
            data['motion_source'] = 'tools/refine_arsal_v16_gaits.py'
        if name == 'arsal_qa_status.json':
            data['atlasReports'] = reports
        write(path, data, compact=name == 'arsal_qa_status.json')
    return reports
