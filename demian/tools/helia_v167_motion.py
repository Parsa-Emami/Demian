from dataclasses import replace
from math import cos, pi, sin, tau

from darya_v16_motion import HEADING, Pose, airborne, compact, sampled, sequence, smooth, social, step


def stride(direction, state, phase, runner):
    heading, depth = HEADING[direction]
    reach, lift, stance, lean, swing, arm = {
        'walk': (11, 8, .61, .045, 12, 3),
        'run': (17, 15, .43, .115, 21, 12),
        'sprint': (20, 21, .37, .165, 26, 17)
    }[state]
    if runner:
        lift *= 1.11
        swing *= 1.06
    feet, hands = [], []
    for index in range(2):
        local = (phase + index / 2) % 1
        travel, height, pitch = step(local, stance, reach, lift)
        roll = .22 * sin(pi * local / stance) if local < stance else 0
        side = 2 * index - 1
        feet.append((heading * travel - depth * side * height * .09,
                     height + depth * travel * .13, (pitch - roll) * heading))
        drive = cos(tau * (local - .045))
        hands.append((-heading * swing * drive + side * abs(depth) * 3.5 * drive,
                      -arm * (1 + drive * depth * .62) - 5 * drive ** 2))
    t = phase % .5
    flight = 0 if t <= stance else (2 if state == 'run' else 3) * sin(pi * (t - stance) / (.5 - stance))
    sway = (1.3 + abs(depth)) * sin(tau * phase)
    load = (1.8 if state == 'walk' else 2.9) * cos(2 * tau * (phase - .10))
    return Pose((sway, 1.4 + load, heading * (lean + .014 * sin(2 * tau * phase))),
                tuple(feet), tuple(hands), flight)


def clips_for(direction, runner):
    heading, depth = HEADING[direction]
    facing = heading or .44 * depth
    clips = {name: sampled(32 if runner and name != 'walk' else 16,
                           lambda p: stride(direction, name, p, runner), loop=True)
             for name in ('walk', 'run', 'sprint')}
    walk, run, sprint = (clips[name] for name in ('walk', 'run', 'sprint'))
    idle = sampled(8, lambda p: Pose((1.1 * sin(tau * p), 1.4 * (1 - cos(tau * p)), .025 * sin(tau * p)),
                                     hands=((0, -1.6 * sin(tau * p)), (0, 1.6 * sin(tau * p)))), loop=True)
    still = idle[0]
    soft = compact(direction, .14)
    prepare = compact(direction, .40)
    contact = compact(direction, .38)
    rise = airborne(direction, .77, .39, .7)
    apex = airborne(direction, .18, .88, .64)
    falling = airborne(direction, .39, .71, .35)
    brace = airborne(direction, .10, .24, .41)
    end = run[0] if runner else still
    turn = Pose((-5 * facing, 6, -.16 * facing), ((4, -4, .15), (-4, 0, 0)), ((7, -9), (-7, -6)))
    evade = Pose((-12 * facing, 20, -.48 * facing), ((18, 0, -.2), (-15, -12, .24)), ((4, -26), (-9, -18)))
    clips.update({
        'idle': idle, 'breathe': idle, 'blink': [replace(pose, blink=i in (3, 4)) for i, pose in enumerate(idle)],
        'takeoff': sequence([prepare, airborne(direction, 1, .10, .85), rise], 6),
        'jump': sequence([rise, apex, falling], 8), 'fall': sequence([falling, brace, contact], 8),
        'land': sequence([contact, soft, end], 8),
        'hard-landing': sequence([contact, compact(direction, .77), soft, end], 8),
        'crouch': sequence([compact(direction, .72), compact(direction, 1, phase=1),
                            compact(direction, .83)], 4 if runner else 6),
        'run-start': sequence([still, prepare, run[0]], 6),
        'turn': sequence([still, turn, prepare, soft], 6),
        'dodge': sequence([soft, evade, compact(direction, .61), still], 8),
    })
    for suffix, side in (('', 0), ('-b', 1)):
        a, b, c = (poses[side * len(poses) // 2] for poses in (walk, run, sprint))
        clips['run-to-sprint' + suffix] = sequence([b, c], 6)
        if not runner:
            clips.update({'stop' + suffix: sequence([a, soft, still], 6),
                          'run-stop' + suffix: sequence([b, a, still], 6),
                          'sprint-stop' + suffix: sequence([c, b, soft, still], 8),
                          'walk-to-run' + suffix: sequence([a, b], 6),
                          'walk-to-sprint' + suffix: sequence([a, b, c], 6)})
    if runner:
        slides = sampled(8, lambda p: compact(direction, .92 + .08 * smooth(p), mode='slide', phase=p))
        impact = compact(direction, .80, mode='slide', phase=.8)
        clips.update({'slide': slides, 'slide-enter': slides[:4],
                      'obstacle-hit': sequence([run[0], brace, impact], 8),
                      'stumble': sequence([impact, contact, turn, soft], 8),
                      'recover': sequence([soft, prepare, run[0]], 8),
                      'defeat': sequence([contact, evade, impact, slides[-1]], 12),
                      'record-break': sampled(16, lambda p: social(direction, p, True), loop=True)})
        for index, pose in enumerate(slides):
            name = 'slide-exit' if index == 7 else f'slide-exit-{index}'
            clips[name] = sequence([pose, contact, run[0]], 6)
    else:
        clips.update({'start': sequence([still, soft, walk[0]], 6),
                      'sprint-start': sequence([still, prepare, sprint[0]], 6),
                      'slide': sequence([prepare, compact(direction, .82, mode='slide'),
                                         compact(direction, .92, mode='slide', phase=1), soft], 8),
                      'crawl': sampled(8, lambda p: compact(direction, mode='crawl', phase=p), loop=True),
                      'crawl-idle': sampled(4, lambda p: compact(direction, .94 + .06 * p,
                                                                 mode='crawl', phase=.08 * p)),
                      'wave': sampled(8, lambda p: social(direction, p), loop=True),
                      'win': sampled(12, lambda p: social(direction, p, True), loop=True),
                      'celebrate': sampled(12, lambda p: replace(social(direction, p, True),
                                           body=(4 * sin(tau * p), 4 * cos(2 * tau * p), .09 * sin(tau * p)),
                                           clearance=6 * max(0, -cos(tau * p))), loop=True)})
        for key in ('walk', 'run', 'sprint'):
            clips['land-' + key] = sequence([contact, soft, clips[key][0]], 7)
        clips['salute'] = clips['wave']
    clips.update({'tiptoe': walk, 'hop': clips['jump'], 'hover': clips['jump'],
                  'dash': sprint[::4] if runner else sprint,
                  'skid': clips['slide'] if runner else clips['run-stop'][:4] + clips['sprint-stop'][4:],
                  'ready': clips['run-start'][:4] if runner else idle})
    return clips
