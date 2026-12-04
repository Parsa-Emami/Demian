from math import pi, sin
from statistics import median

from PIL import Image, ImageOps

from darya_v16_motion import CELL, DIRECTIONS, GROUND, HEIGHT, SIDE
from helia_motion_art import PoseSpan, align_standing, box, breathe, compress, grounded, grounded_bridge, release_pose


MIRRORS = {'se': 'sw', 'e': 'w', 'ne': 'nw'}


def register(pose, scale):
    pose = pose.crop(box(pose))
    size = tuple(round(axis * scale) for axis in pose.size)
    if max(size) >= CELL - 2:
        raise ValueError(f'Pose exceeds the registered source canvas: {size}')
    sprite = pose.resize(size, Image.Resampling.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL))
    cell.paste(sprite, ((CELL - size[0]) // 2, GROUND - size[1]))
    return cell


def sheet_rows(poses, spec):
    columns = spec['columns']
    return {direction: [poses[str(index * columns + column)] for column in range(columns)]
            for index, direction in enumerate(spec['directions'])}


def normalize_row(poses, *, reference=None, height=HEIGHT):
    reference = poses if reference is None else reference
    scale = height / median(box(pose)[3] - box(pose)[1] for pose in reference)
    return [register(pose, scale) for pose in poses]


def in_direction(rows, direction):
    if direction in rows:
        return rows[direction]
    return [ImageOps.mirror(pose) for pose in rows[MIRRORS[direction]]]


def sample(keys, count, *, loop=False):
    following = [*keys[1:], keys[0]] if loop else keys[1:]
    intervals = count if loop else count - 1
    frames = []
    for index, (first, last) in enumerate(zip(keys, following)):
        exposures = (index + 1) * intervals // len(following) - index * intervals // len(following)
        if exposures < 1:
            raise ValueError('A source key would be dropped from the animation')
        span = PoseSpan(first, last)
        frames.extend(span.sample((tick + .08) / exposures if tick * 2 == exposures else tick / exposures)
                      for tick in range(exposures))
    return frames if loop else [*frames, keys[-1]]


def gait(keys, count, lift):
    frames = sample(keys, count, loop=True)
    for index, pose in enumerate(frames):
        half_phase = (2 * index / count) % 1
        airborne_lift = lift * sin(pi * (half_phase - .55) / .45) if half_phase > .55 else 0
        frames[index] = grounded(pose, round(airborne_lift))
    return frames


def flight(keys, recovery):
    prepare, launch, rise, apex, descend, impact = keys
    settle = PoseSpan(impact, recovery).sample(.48)
    brace = PoseSpan(descend, impact).sample(.46)
    return {
        'takeoff': sample([prepare, launch, rise], 6),
        'jump': sample([rise, apex, descend], 8),
        'fall': sample([descend, brace, impact], 8),
        'land': sample([impact, settle, recovery], 8),
        'hard-landing': sample([impact, compress(impact, .09), settle, recovery], 8),
    }


def crawl_cycle(first, second):
    weight_shift = PoseSpan(second, first)
    reach = PoseSpan(first, second)
    return [first, *(reach.sample(phase) for phase in (.19, .40, .78)),
            second, *(compress(weight_shift.sample(phase), .025) for phase in (.25, .48, .74))]


def runner_poses(poses, standing, walk, victory):
    local = normalize_row(poses, reference=poses[:16])
    run = gait(local[:8], 32, 3)
    sprint = gait(local[8:16], 32, 5)
    ready = local[23]
    slides = sample([local[28], local[29]], 8)
    clips = flight(local[16:22], run[0])
    crouch = local[16]
    clips.update({
        'idle': breathe(standing), 'walk': walk, 'run': run, 'sprint': sprint,
        'blink': [standing], 'crouch': breathe(crouch, 4), 'turn': sample([standing, ready, standing], 6),
        'run-start': sample([standing, ready, walk[4], run[0]], 6),
        'slide': slides, 'slide-enter': slides[:4],
        'obstacle-hit': sample([run[0], local[22], slides[-1]], 8),
        'stumble': sample([slides[-1], local[22], crouch], 6),
        'recover': sample([crouch, ready, run[0]], 8),
        'defeat': sample([crouch, slides[-1]], 8),
        'record-break': sample([standing, ready, victory, standing], 12),
    })
    for suffix, contact in (('', 0), ('-b', 16)):
        clips['run-to-sprint' + suffix] = sample([run[contact], sprint[contact]], 6)
    for index, slide in enumerate(slides):
        name = 'slide-exit' if index == len(slides) - 1 else f'slide-exit-{index}'
        clips[name] = sample([slide, local[30], run[0]], 6)
    return clips


def world_transitions(idle, walk, run, sprint):
    ready = release_pose(idle, walk[3])
    preparation = sample([idle, ready], 4)
    clips = {}
    for start, poses in (('start', walk), ('run-start', run), ('sprint-start', sprint)):
        clips[start] = [*preparation[:-1], *sample([ready, poses[0]], 3)]
    for suffix, contact in (('', 0), ('-b', 8)):
        for stop, poses in (('stop', walk), ('run-stop', run)):
            clips[stop + suffix] = [*sample([poses[contact], ready], 3), *preparation[-2::-1]]
        run_stop = clips['run-stop' + suffix]
        sprint_to_run = grounded_bridge(sprint[contact], run[contact], 4)
        clips['sprint-stop' + suffix] = [sprint_to_run[0], sprint_to_run[2], *run_stop]
        walk_to_run = grounded_bridge(walk[contact], run[contact], 4)
        clips['walk-to-run' + suffix] = walk_to_run
        clips['run-to-sprint' + suffix] = list(reversed(sprint_to_run))
        clips['walk-to-sprint' + suffix] = [walk_to_run[0], walk_to_run[2], sprint_to_run[2], sprint_to_run[0]]
    return clips


def locomotion(sheets, layout):
    descriptions = layout['sheets']
    rows = {name: sheet_rows(sheets[name], descriptions[name])
            for name in ('world-walk', 'world-run', 'world-sprint', 'world-air', 'world-low')}
    running = list(sheets['runner-east'].values())
    world, runners = {}, {}
    for direction in DIRECTIONS:
        idle = normalize_row([sheets['turnaround'][direction]])[0]
        walk = gait(normalize_row(in_direction(rows['world-walk'], direction)), 16, 0)
        run = gait(normalize_row(in_direction(rows['world-run'], direction), height=HEIGHT + 2), 16, 2)
        sprint = gait(normalize_row(in_direction(rows['world-sprint'], direction), height=HEIGHT + 2), 16, 4)
        low = in_direction(rows['world-low'], direction)
        ready, crouch, crawl_a, crawl_b, slide, victory = normalize_row(low, reference=low[:1])
        if direction in SIDE:
            local = running if direction == 'e' else [ImageOps.mirror(pose) for pose in running]
            runners[direction] = runner_poses(local, idle, walk, victory)
        idle = align_standing(idle, walk[3])
        air = in_direction(rows['world-air'], direction)
        air_keys = normalize_row(air, reference=[air[0], air[1], air[4]], height=HEIGHT - 4)
        air_keys[0] = grounded_bridge(idle, air_keys[0], 3)[1]
        clips = flight(air_keys, idle)
        clips.update(world_transitions(idle, walk, run, sprint))
        landing = clips['land'][:4]
        for state, frames in (('walk', walk), ('run', run), ('sprint', sprint)):
            clips['land-' + state] = [*landing[:-1], *grounded_bridge(landing[-1], frames[0], 4)]
        greeting = sample([idle, ready, victory, idle], 8)
        clips.update({
            'idle': breathe(idle), 'walk': walk, 'run': run, 'sprint': sprint,
            'blink': [idle], 'turn': sample([idle, ready, idle], 4),
            'crouch': breathe(crouch, 4), 'crawl': crawl_cycle(crawl_a, crawl_b),
            'crawl-idle': [crawl_a], 'slide': sample([crouch, slide, crawl_b, crouch], 9),
            'wave': greeting, 'win': [*greeting[:5], *([greeting[4]] * 4), *greeting[5:]],
        })
        world[direction] = clips
    return world, {direction: runners[direction] for direction in SIDE}


def companion(sprites, spec):
    rows = sheet_rows(sprites, spec)
    animations = {}
    for direction in DIRECTIONS:
        idle, ready, step_a, step_b, reach, gather = normalize_row(in_direction(rows, direction), height=136)
        animations[direction] = {
            'idle': breathe(idle, 4),
            'walk': sample([step_a, ready, step_b, ready], 8, loop=True),
            'run': gait([reach, gather], 8, 3),
        }
    return animations
