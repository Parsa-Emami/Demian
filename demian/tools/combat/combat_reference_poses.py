from math import cos, sin, tau

from darya_v16_motion import Pose, gait, smooth

NEUTRAL = Pose()
STANCE = Pose((0, 5, .04), ((12, 0, -.06), (-12, 0, .10)), ((23, -25), (14, -30)))
GUARD = Pose((-3, 10, .09), ((13, 0, -.05), (-13, 0, .10)), ((17, -35), (24, -33)))

LIGHT_DRAW = Pose((-9, 8, -.16), ((10, 0, .14), (-16, 0, .06)), ((-15, -20), (17, -31)))
LIGHT_HIT = Pose((13, 5, .21), ((19, 0, -.10), (-18, 0, .30)), ((38, -27), (10, -20)))
LIGHT_FOLLOW = Pose((17, 8, .26), ((22, 0, -.10), (-15, 0, .43)), ((33, -19), (8, -16)))
BACK_DRAW = Pose((-8, 9, -.11), ((22, 0, -.09), (-13, 0, .22)), ((17, -32), (-18, -15)))
BACK_HIT = Pose((14, 7, .23), ((24, 0, 0), (-16, 0, .33)), ((5, -24), (43, -30)))
BACK_FOLLOW = Pose((19, 11, .33), ((23, 0, -.06), (-10, 0, .48)), ((7, -25), (33, -16)))
LOW_LOAD = Pose((-10, 17, -.22), ((17, 0, -.07), (-16, 0, .15)), ((12, -9), (-14, -36)))
LOW_DRIVE = Pose((17, 21, .53), ((26, 0, -.10), (-28, 0, .36)), ((25, -12), (31, -32)))
LOW_FOLLOW = Pose((22, 22, .61), ((30, 0, -.05), (-20, 0, .55)), ((22, -7), (27, -24)))
WINDUP = Pose((-14, 9, -.47), ((16, 0, .14), (-23, 0, .11)), ((-18, -34), (-14, -52)))
OVERHEAD = Pose((-2, 1, -.32), ((12, 0, .18), (-24, 0, .17)), ((18, -47), (16, -50)))
CHOP = Pose((18, 18, .66), ((26, 0, -.08), (-20, 0, .46)), ((34, -9), (34, -13)))
CHOP_FOLLOW = Pose((23, 23, .79), ((28, 0, -.12), (-16, 0, .30)), ((17, -6), (19, -10)))
TUCK = Pose((5, 15, .16), ((18, -26, -.21), (-14, -13, .22)), ((23, -26), (14, -34)))
LEAP = Pose((7, 0, .18), ((18, -12, -.21), (-18, -25, .48)), ((22, -34), (11, -21)))
AIR_HIT = Pose((12, 7, .38), ((28, -22, -.24), (-20, -14, .43)), ((37, -6), (22, -19)))
DIVE = Pose((15, 15, .79), ((-10, -17, .45), (-26, -15, .70)), ((30, 3), (25, -2)))
BRACE = Pose((2, 13, .34), ((15, 0, -.15), (-19, 0, .26)), ((9, -18), (20, -23)))
CROUCH = Pose((5, 25, .35), ((12, 0, -.10), (-15, 0, .24)), ((15, -29), (14, -30)))
ROLL_TUCK = Pose((12, 34, 1.05), ((2, -13, .43), (-21, -19, .64)), ((10, -10), (6, -12)))
ROLL_EXIT = Pose((16, 26, .64), ((24, -3, -.19), (-13, 0, .43)), ((4, -15), (10, -21)))
RECOIL = Pose((-15, 3, -.48), ((13, 0, .08), (-17, 0, .34)), ((19, -34), (10, -18)))
RECOIL_LOW = Pose((-22, 17, -.69), ((16, 0, .24), (-27, 0, .11)), ((30, -16), (4, -33)))
WOBBLE = Pose((-11, 24, .24), ((11, 0, .22), (-16, 0, .11)), ((8, -17), (8, -23)))
DOWN = Pose((-5, 42, -1.35), ((39, -5, .18), (32, -14, -.28)), ((27, -3), (8, -20)))
DOWN_END = Pose((-11, 47, -1.50), ((35, -3, .11), (30, -9, -.22)), ((22, -7), (4, -14)))
KNEEL = Pose((3, 26, .42), ((22, 0, -.11), (-12, -1, .52)), ((19, -12), (9, -23)))
PARRY = Pose((4, 10, .14), ((15, 0, -.06), (-14, 0, .14)), ((28, -34), (17, -29)))
PARRY_OUT = Pose((11, 9, .18), ((18, 0, -.09), (-20, 0, .19)), ((32, -41), (8, -29)))
SHIELD = Pose((-8, 17, -.19), ((10, 0, .10), (-18, 0, .22)), ((25, -27), (22, -32)))
POWER_CHARGE = Pose((-6, 20, -.24), ((18, 0, -.08), (-18, 0, .15)), ((-11, -25), (12, -23)))
POWER_RELEASE = Pose((15, 8, .36), ((22, 0, -.12), (-20, 0, .43)), ((34, -34), (38, -29)))
POWER_EXTEND = Pose((22, 20, .52), ((29, 0, -.14), (-23, 0, .54)), ((37, -18), (35, -14)))
HEAL_IN = Pose((0, 13, .14), ((12, 0, -.07), (-11, 0, .08)), ((16, -21), (16, -20)))
HEAL_UP = Pose((-2, 2, -.15), ((11, 0, -.05), (-12, 0, .09)), ((4, -34), (7, -40)))
VICTORY = Pose((0, 1, -.14), ((10, 0, -.05), (-10, 0, .07)), ((14, -52), (2, -15)))
VICTORY_TIP = Pose((2, -2, -.21), ((9, -2, -.18), (-9, 0, .13)), ((12, -56), (4, -21)))

ATTACK_KEYS = {
    'light-1': ((STANCE, LIGHT_DRAW), (LIGHT_HIT, LIGHT_FOLLOW), (LIGHT_FOLLOW, BACK_DRAW, STANCE)),
    'light-2': ((BACK_DRAW, BACK_DRAW.tween(LOW_LOAD, .4)), (BACK_HIT, BACK_FOLLOW), (BACK_FOLLOW, LOW_LOAD, STANCE)),
    'light-3': ((LOW_LOAD, LIGHT_DRAW, OVERHEAD), (LOW_DRIVE, LOW_FOLLOW), (LOW_FOLLOW, BRACE, STANCE)),
    'heavy': ((STANCE, WINDUP, OVERHEAD), (CHOP, CHOP_FOLLOW), (CHOP_FOLLOW, KNEEL, BRACE, STANCE)),
    'jump-attack': ((LEAP, TUCK, OVERHEAD), (AIR_HIT, DIVE), (DIVE, TUCK, BRACE)),
    'counter': ((PARRY_OUT, LOW_LOAD), (LOW_DRIVE, POWER_RELEASE), (POWER_RELEASE, BRACE, STANCE)),
    'special': ((STANCE, HEAL_IN, POWER_CHARGE, OVERHEAD), (POWER_RELEASE, POWER_EXTEND),
                (POWER_EXTEND, LOW_FOLLOW, BRACE, STANCE)),
}

ACTION_KEYS = {
    'charged': (STANCE, LOW_LOAD, POWER_CHARGE, WINDUP, OVERHEAD, POWER_RELEASE, BACK_FOLLOW, STANCE),
    'downward-attack': (LEAP, OVERHEAD, AIR_HIT, DIVE, CHOP_FOLLOW, KNEEL),
    'air-dash': (TUCK, LEAP, AIR_HIT, POWER_EXTEND, LEAP, BRACE),
    'dodge-roll': (STANCE, CROUCH, ROLL_TUCK, ROLL_EXIT, BRACE, STANCE),
    'ground-dash': (STANCE, CROUCH, LEAP, LOW_DRIVE, LIGHT_FOLLOW, STANCE),
    'parry': (GUARD, PARRY, PARRY_OUT, GUARD),
    'perfect-parry': (PARRY_OUT, POWER_RELEASE, PARRY, GUARD),
    'block-reaction': (GUARD, SHIELD, RECOIL, BRACE, GUARD),
    'hit-reaction': (STANCE, RECOIL, WOBBLE, BRACE, STANCE),
    'heavy-hit-reaction': (GUARD, RECOIL_LOW, RECOIL, WOBBLE, KNEEL, STANCE),
    'knockback': (RECOIL, RECOIL_LOW, WOBBLE, KNEEL, BRACE),
    'stagger': (WOBBLE, RECOIL_LOW, BRACE, WOBBLE.tween(DOWN, .13), KNEEL),
    'guard-break': (GUARD, SHIELD, RECOIL_LOW, WOBBLE, KNEEL, BRACE, STANCE),
    'knockdown': (WOBBLE, RECOIL_LOW, DOWN, DOWN_END),
    'get-up': (DOWN_END, DOWN, KNEEL, CROUCH, BRACE, STANCE),
    'heal': (STANCE, HEAL_IN, HEAL_UP, HEAL_UP.tween(VICTORY_TIP, .4), KNEEL.tween(HEAL_IN, .55), BRACE, STANCE),
    'ultimate': (STANCE, CROUCH, POWER_CHARGE, WINDUP, LEAP, OVERHEAD, POWER_RELEASE, DIVE,
                 POWER_EXTEND, LOW_FOLLOW, KNEEL, BRACE, STANCE),
    'defeat': (RECOIL_LOW, WOBBLE, KNEEL, DOWN, DOWN_END),
    'victory': (VICTORY, BRACE, VICTORY_TIP, VICTORY.tween(HEAL_UP, .3), STANCE, NEUTRAL),
    'jump': (LEAP, TUCK, LEAP.tween(TUCK, .85), BRACE),
    'landing': (BRACE, CROUCH, KNEEL.tween(BRACE, .75), STANCE),
    'ready': (NEUTRAL, HEAL_IN, STANCE),
    'settle': (BRACE, LIGHT_DRAW.tween(STANCE, .6), STANCE),
    'recovery': (CHOP_FOLLOW, KNEEL, BRACE, STANCE),
}


def sample_keys(keys, count, *, omit_start=False, omit_end=False):
    for frame in range(count):
        phase = (frame + omit_start) / (count - 1 + omit_start + omit_end)
        index = phase * (len(keys) - 1)
        segment = min(int(index), len(keys) - 2)
        yield keys[segment].tween(keys[segment + 1], smooth(index - segment))


def stance_cycle(base, count, amplitude):
    for frame in range(count):
        phase = tau * frame / count
        bob, weight = cos(phase), sin(phase)
        shift, drop, tilt = base.body
        near, far = base.hands
        yield Pose((shift + amplitude * weight, drop + amplitude * (1 - bob), tilt + weight * .038),
                   base.feet, ((near[0] + 2.8 * bob, near[1] + amplitude * weight),
                               (far[0] - 2.6 * bob, far[1] - amplitude * weight)))


def travel(state, phase):
    gait_pose = gait('e', state, phase)
    shift, drop, tilt = gait_pose.body
    hands = tuple((x * .64 + 9, y * .72 - 12) for x, y in gait_pose.hands)
    return Pose((shift, drop + 2.8, tilt), gait_pose.feet, hands)


def travel_keys(clip):
    walk = travel('walk', 0)
    run = travel('run', 0)
    return {
        'start-walk': (STANCE, BRACE.tween(walk, .65), walk),
        'start-run': (STANCE, CROUCH.tween(run, .55), run),
        'walk-to-run': (walk, travel('walk', .15).tween(travel('run', .15), .6), run),
        'run-to-walk': (run, travel('run', .12).tween(travel('walk', .12), .6), walk),
    }[clip]


def poses_for(clip, phase_frames):
    if clip in ATTACK_KEYS:
        phases = ATTACK_KEYS[clip]
        for i, (keys, count) in enumerate(zip(phases, phase_frames, strict=True)):
            yield from sample_keys(keys, count, omit_start=i == 2, omit_end=i == 2 and phases[0][0] == keys[-1])
        return
    count, = phase_frames
    if clip in ('combat-walk', 'combat-run'):
        for index in range(count):
            yield travel(clip.removeprefix('combat-'), index / count)
    elif clip in ('combat-idle', 'guard-idle'):
        yield from stance_cycle(STANCE if clip == 'combat-idle' else GUARD, count, 3.2)
    else:
        keys = ACTION_KEYS[clip] if clip in ACTION_KEYS else travel_keys(clip)
        yield from sample_keys(keys, count, omit_end=keys[0] == keys[-1])
