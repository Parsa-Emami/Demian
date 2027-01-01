"""Verify the exact owner decision independently of pack and production acceptance."""
import base64
from itertools import product
from audit_playable_human_animation import atlas_path, digest, read_json

APPROVAL = 'docs/character-standards/cqa-01/helia-3.18.4.json'
APPROVAL_SHA = 'fa27204d8d5c13ffcc15d0cb87ad3cf518dbb1bacb2072d7405cb0cd7d085011'
ANATOMY = 'docs/character-standards/cqa-01/helia-world-anatomy.json'
ANATOMY_SHA = '26ab8f385d2ab956d4ba8b28a5c9eeee599540cd38ccb9aa962576cff7599938'
CLASSIC_SHA = '29e26046295fbfa32c767fdc434bdf292c17af361c9c90318e4a06f49acad8ea'
PERFORMANCE_SHA = '990033b9a90a088200a2e8bfe009ad0af8ce9b25a6913d598128fdb54e296a1d'
SPRITE = 'docs/character-standards/cqa-01/helia-3.23.0.json'
SPRITE_SHA = '0f5a59b32456bf924fdbc8883ba526252ec3daf0fbdaabe378659b64ffe946fb'
SHARED_NOCTURNE_SHA = '5bab46eb4acde1693deb48ca7153b73137236ff462e6bc8f0f845e0c772dce35'
LANTERN_SHA = '033f9206a2769d7cd3d4c2ebcc94e57894f67279f81729787092f6b8c2996f03'
TURN_SHA = 'fa5ed9a1eacac2b34101a9acb79ef25207106b84d6696ca618ea40652a7bfe20'
MOTION_SHA = 'f0fbc89bd72ffb6cddb33de209a24fdbf8b32c91e18e926f3ba2407acc3b650c'
CAST_SHA = '0b1b3ff3beaceb900323dd2f4b878917434f74be77a4c42b5fd8c22a7d7a37b2'
TRAVERSAL_SHA = 'a9ca7171c9ec332389556d67e3909df2904e9540536c0359902739ab13172275'
FAMILY_SHA = '425a36592629ee624d37b6593cfd80da5db2e7db2d7b76b0d977960d6b29bffc'
ARSAL_SHA = '0d80555382783c2ee11e0084297b57c2ce747af117c839582d66db94bdb66796'
PRE_FAMILY = 'sources/classic-pre-family'
PRE_TRAVERSAL = 'sources/classic-pre-motion-355'
DUET_SHA = 'e12aa4712cb84452644584049735e25b1e2e64dc1efa9099f17851b671a4b5aa'
PRISM_SHA = 'd5fb12f9b88313ae084c03e799bab11384d53c3a89f177691f3e58bbadd0903c'
LIGHT_SHA = '313dd17eb47fe2b3a48af80e6b0b557830aaca00657590684431135a39b3f500'
TRAVEL_SHA = '9cdb0d7ee0738e8c2b0cb85334fd0cfc419bfdee0b03a7d966f1fd7cf2bde18c'
TRAILS_SHA = 'bf55e27cf82633db4cadbe014f22cebb9f9f61316d51967bc12dfab8cd64033e'
ACTING_SHA = '0116fc6bc548dac6748b06da340532936beedd60f8868f25f2b092bfe4413b7c'
STRIDE_SHA = '0fb73f5f4fa9b8a5bfb5c2d6b244d25588e3cd681a3fd1b162f5ca10f647d9f3'
CONTINUITY_SHA = 'aa6cf46360971710e7b7fe73d7712ced2943f91cfe8d45af165bbff781e710d1'
GROUND_SHA = '299828c9aa23197eca08ff68a4066bbe22aa447873da5068826369cb9d0f62c1'
FLIGHT_SHA = 'f599364e9e824de235ba02e4e186b203e94c3a0d13b631ae910137c3953391c6'
REVISED = {'Contours', 'Nocturne', 'Turnaround', 'WorldPose'}
HEADINGS = ('s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se')
GAITS = ('walk', 'run', 'sprint')


def check_route(report, animations):
    log = report.get('log', [])
    required = set(product(HEADINGS, GAITS))
    if report.get('errors') != [] or len(log) != 2 * len(required):
        raise ValueError('expected 24 error-free movement/stop pairs')
    for move, stop in zip(log[::2], log[1::2]):
        if (len(move) != 7 or len(stop) != 7 or move[2] != 'playing' or stop[2] != 'playing'
                or (move[3], move[4]) not in required or stop[3] != move[3]
                or stop[4] not in ('idle', 'blink', 'ready') or not move[5] or not stop[5]
                or not 0 < move[6] == stop[6]):
            raise ValueError('missing or inconsistent heading, gait, stop, pose or displayed scale')
        required.remove((move[3], move[4]))
        for sample in (move, stop):
            direction, action, pose = sample[3:6]
            if pose not in animations[action]['framesByDirection'][direction]:
                raise ValueError(f'{direction}/{action}: pose missing from the target atlas')


def verify_traversal(root, motion_path, motion, previous):
    cast_path = motion_path.with_name('classic-motion-354.json')
    if digest(cast_path) != CAST_SHA:
        raise ValueError('Classic cast revision changed')
    cast = read_json(cast_path)
    if (cast['priorRevisionSha256'] != MOTION_SHA or cast['version'] != '3.54.0'
            or cast['status'] != 'technical-revision' or cast['ownerReview'] != 'pending'
            or cast['ownerApprovalTransferred'] is not False or cast['productionAuthorization'] is not False
            or cast['physicalDevicesVerified'] is not False):
        raise ValueError('invalid Classic cast revision')
    path = motion_path.with_name('classic-motion-355.json')
    if digest(path) != TRAVERSAL_SHA:
        raise ValueError('Classic traversal revision changed')
    record = read_json(path)
    archive = record['archive']
    changed = {
        'characters/ClassicFrames', 'characters/motion/ClassicRunnerMotion', 'characters/motion/WorldLocomotion',
        'games/dino-run/RunnerContact', 'rendering2d/HannanehBody', 'rendering2d/HeliaAirPose',
        'rendering2d/HeliaContours', 'rendering2d/HeliaFlight', 'rendering2d/HeliaTurnaround',
    }
    if (record['version'] != '3.55.0' or record['priorRevisionSha256'] != CAST_SHA
            or record['status'] != 'technical-revision' or record['ownerReview'] != 'pending'
            or record['ownerApprovalTransferred'] is not False or record['productionAuthorization'] is not False
            or record['review']['physicalDevicesVerified'] is not False or record['review']['independentReview'] is not False
            or record['characters'] != ['helia', 'hannaneh']
            or record['sourceSheetSha256'] != motion['sourceSheetSha256']
            or record['hannanehSheetSha256'] != motion['hannanehSheetSha256']
            or set(archive) != changed | {'rendering2d/SurfaceContact'}
            or set(record['runtime']) != set(archive) | {'rendering2d/ClassicFootPlant'}
            or any(archive[key] != previous[key] for key in changed)):
        raise ValueError('invalid Classic traversal revision')
    for component, expected in archive.items():
        archived = root / PRE_TRAVERSAL / (component.rsplit('/', 1)[-1] + '.js')
        if digest(archived) != expected:
            raise ValueError(f'previous Classic traversal component changed: {component}')
    return previous | record['runtime']


def verify_family(root, motion_path, motion, previous):
    path = motion_path.with_name('helia-family.json')
    if digest(path) != FAMILY_SHA:
        raise ValueError('Classic family reference changed')
    record = read_json(path)
    archive = record['archive']
    if (record['version'] != '3.56.0' or record['priorRevisionSha256'] != TRAVERSAL_SHA
            or record['status'] != 'reference-locked' or record['reference'] != 'helia'
            or record['characters'] != ['helia', 'hannaneh']
            or record['sourceSheetSha256'] != motion['sourceSheetSha256']
            or record['hannanehSheetSha256'] != motion['hannanehSheetSha256']
            or record['standardSha256'] != digest(path.with_name('classic-pair-3.42.0.json'))
            or record['ownerApprovalTransferred'] is not False or record['productionAuthorization'] is not False
            or record['physicalDevicesVerified'] is not False or record['independentReview'] is not False
            or set(archive) != set(record['runtime'])
            or any(archive[key] != previous[key] for key in archive.keys() & previous.keys())):
        raise ValueError('invalid Classic family reference')
    for component, expected in archive.items():
        archived = root / PRE_FAMILY / (component.rsplit('/', 1)[-1] + '.js')
        if digest(archived) != expected:
            raise ValueError(f'previous Classic family component changed: {component}')
    verify_arsal(root, path.with_name('arsal-3.57.0.json'), record['cast'])
    return previous | record['runtime']


def verify_arsal(root, path, cast):
    if digest(path) != ARSAL_SHA:
        raise ValueError('Arsal Practice revision changed')
    record = read_json(path)
    replaced = {'tools/cast/' + name + '.mjs' for name in ('limbs', 'paint', 'subjects')}
    if (record['familySha256'] != FAMILY_SHA or record['character'] != 'arsal'
            or record['motionReference'] != 'helia' or record['status'] != 'practice-candidate'
            or record['ownerApprovalTransferred'] is not False or record['productionAuthorization'] is not False
            or record['physicalDevicesVerified'] is not False or record['independentReview'] is not False
            or set(record['runtime']) & set(cast) != replaced):
        raise ValueError('invalid Arsal Practice revision')
    for file in replaced:
        archived = root / 'sources/classic-pre-arsal' / file.split('/')[-1]
        if digest(archived) != cast[file]:
            raise ValueError(f'previous Classic cast component changed: {file}')
    for file, expected in (cast | record['runtime'] | record['assets']).items():
        if digest(root / file) != expected:
            raise ValueError(f'Classic cast reference changed: {file}')


def verify_rendering(root, decision):
    files = decision['files']
    previous = decision['supersedes']
    if digest(root / previous['path']) != previous['sha256']:
        raise ValueError('previous Helia owner decision changed')
    for name, item in read_json(root / previous['path'])['files'].items():
        path = root / item['path']
        if name == 'presentation':
            path = root / 'sources/helia-v17/previous-Starlight.js'
        if name in REVISED:
            path = root / 'sources/helia-v3181' / path.name
        if digest(path) != item['sha256']:
            raise ValueError(f'previously approved Helia file changed: {name}')
    if digest(root / ANATOMY) != ANATOMY_SHA:
        raise ValueError('Helia rendering record changed')
    record = read_json(root / ANATOMY)
    if (record['baseDecisionSha256'] != APPROVAL_SHA or record['sourceSheetSha256'] != files['sheet']['sha256']
            or record['runnerSealSha256'] != files['runner']['sha256'] or set(record['runtime']) != REVISED
            or record['ownerApprovalTransferred'] is not False or record['status'] != 'technical-revision'
            or record['baseRendererCommit'] != decision['sourceCommit']
            or record['previousRendererSha256'] != files['reviewedRenderer']['sha256']
            or record.get('ownerReview') != 'pending'):
        raise ValueError('invalid Helia rendering revision')
    path = root / 'docs/character-standards/cqa-01/helia-classic-17.json'
    if digest(path) != CLASSIC_SHA:
        raise ValueError('classic Helia record changed')
    current = read_json(path)
    source = root / 'sources/helia-v17'
    if (current['priorRevisionSha256'] != ANATOMY_SHA or current['baseDecisionSha256'] != APPROVAL_SHA
            or current['ownerApprovalTransferred'] is not False or current['ownerReview'] != 'pending'
            or current['productionAuthorization'] is not False or current['presentationRevision'] != '17.0'
            or current['sourceSheetSha256'] != files['sheet']['sha256']
            or current['previousRendererSha256'] != files['presentation']['sha256']
            or current['runnerSealSha256'] != files['runner']['sha256']
            or set(current['views']) != set(HEADINGS) or current['pivot'] != [.5, .94]):
        raise ValueError('invalid classic Helia reference')
    performance_path = root / 'docs/character-standards/cqa-01/helia-performance-17.json'
    if digest(performance_path) != PERFORMANCE_SHA:
        raise ValueError('Helia performance revision changed')
    performance = read_json(performance_path)
    if (performance['priorRevisionSha256'] != CLASSIC_SHA or performance['character'] != 'helia'
            or performance['status'] != 'technical-revision' or performance['ownerReview'] != 'pending'
            or performance['ownerApprovalTransferred'] is not False or performance['productionAuthorization'] is not False
            or performance['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(performance['runtime']) != REVISED | {'Expression'}):
        raise ValueError('invalid Helia performance revision')
    lantern_path = root / 'docs/character-standards/cqa-01/classic-lantern.json'
    if digest(lantern_path) != LANTERN_SHA:
        raise ValueError('Lantern revision changed')
    lantern = read_json(lantern_path)
    if (lantern['status'] != 'technical-revision' or lantern['priorRevisionSha256'] != PERFORMANCE_SHA
            or lantern['ownerApprovalTransferred'] is not False or lantern['productionAuthorization'] is not False
            or lantern['ownerReview'] != 'pending' or lantern['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(lantern['runtime']) != {'Contours', 'Turnaround', 'WorldPose'}):
        raise ValueError('invalid Lantern revision')
    flight_path = root / 'docs/character-standards/cqa-01/classic-flight.json'
    if digest(flight_path) != FLIGHT_SHA:
        raise ValueError('Helia flight revision changed')
    flight = read_json(flight_path)
    if (flight['character'] != 'helia' or flight['status'] != 'technical-revision'
            or flight['ownerApprovalTransferred'] is not False or flight['productionAuthorization'] is not False
            or flight['ownerReview'] != 'pending' or flight['priorRevisionSha256'] != LANTERN_SHA
            or flight['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(flight['runtime']) != {'Contours', 'AirPose', 'Flight'}):
        raise ValueError('invalid Helia flight revision')
    ground_path = flight_path.with_name('classic-ground.json')
    if digest(ground_path) != GROUND_SHA:
        raise ValueError('Helia ground revision changed')
    ground = read_json(ground_path)
    if (ground['character'] != 'helia' or ground['status'] != 'technical-revision'
            or ground['ownerApprovalTransferred'] is not False or ground['productionAuthorization'] is not False
            or ground['ownerReview'] != 'pending' or ground['priorRevisionSha256'] != FLIGHT_SHA
            or ground['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(ground['runtime']) != {'Flight', 'AirPose'}):
        raise ValueError('invalid Helia ground revision')
    continuity_path = ground_path.with_name('classic-continuity.json')
    if digest(continuity_path) != CONTINUITY_SHA:
        raise ValueError('Helia continuity revision changed')
    continuity = read_json(continuity_path)
    if (continuity['character'] != 'helia' or continuity['status'] != 'technical-revision'
            or continuity['ownerApprovalTransferred'] is not False or continuity['productionAuthorization'] is not False
            or continuity['ownerReview'] != 'pending' or continuity['priorRevisionSha256'] != GROUND_SHA
            or continuity['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(continuity['runtime']) != {'Turnaround', 'Tailoring'}):
        raise ValueError('invalid Helia continuity revision')
    if digest(root / 'resources/js/game/rendering2d/HeliaTailoring.js') != continuity['runtime']['Tailoring']:
        raise ValueError('live Helia renderer changed: Tailoring')
    stride_path = continuity_path.with_name('classic-stride.json')
    if digest(stride_path) != STRIDE_SHA:
        raise ValueError('Helia stride revision changed')
    stride = read_json(stride_path)
    if (stride['character'] != 'helia' or stride['status'] != 'technical-revision'
            or stride['ownerApprovalTransferred'] is not False or stride['productionAuthorization'] is not False
            or stride['ownerReview'] != 'pending' or stride['priorRevisionSha256'] != CONTINUITY_SHA
            or stride['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(stride['runtime']) != {'Turnaround', 'Stride'}):
        raise ValueError('invalid Helia stride revision')
    if digest(root / 'resources/js/game/rendering2d/HeliaStride.js') != stride['runtime']['Stride']:
        raise ValueError('live Helia renderer changed: Stride')
    acting_path = stride_path.with_name('classic-performance-335.json')
    if digest(acting_path) != ACTING_SHA:
        raise ValueError('Helia performance 3.35 revision changed')
    acting = read_json(acting_path)
    if (acting['character'] != 'helia' or acting['status'] != 'technical-revision'
            or acting['ownerApprovalTransferred'] is not False or acting['productionAuthorization'] is not False
            or acting['ownerReview'] != 'pending' or acting['priorRevisionSha256'] != STRIDE_SHA
            or acting['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(acting['runtime']) != {'Flight', 'AirPose', 'Turnaround', 'Nocturne', 'Silhouette', 'RunnerArms'}
            or set(acting['related']) != {'characters/motion/WorldLocomotion'}):
        raise ValueError('invalid Helia performance 3.35 revision')
    before_duet = root / 'sources/helia-pre-duet'
    for component, expected in acting['related'].items():
        if digest(before_duet / (component.split('/')[-1] + '.js')) != expected:
            raise ValueError(f'live Helia renderer changed: {component}')
    trails_path = acting_path.with_name('classic-trails-337.json')
    if digest(trails_path) != TRAILS_SHA:
        raise ValueError('Helia trails 3.37 revision changed')
    trails = read_json(trails_path)
    if (trails['character'] != 'helia' or trails['status'] != 'technical-revision'
            or trails['ownerApprovalTransferred'] is not False or trails['productionAuthorization'] is not False
            or trails['ownerReview'] != 'pending' or trails['priorRevisionSha256'] != ACTING_SHA
            or trails['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(trails['runtime']) != {'AirPose', 'Flight', 'Turnaround', 'Contours', 'WorldPose'}
            or set(trails['related']) != {'rendering2d/ClassicDetails'}):
        raise ValueError('invalid Helia trails 3.37 revision')
    archive = root / 'sources/helia-pre-trails-337'
    live = root / 'resources/js/game/rendering2d'
    travel_path = trails_path.with_name('classic-travel-338.json')
    if digest(travel_path) != TRAVEL_SHA:
        raise ValueError('Helia travel 3.38 revision changed')
    travel = read_json(travel_path)
    if (travel['character'] != 'helia' or travel['status'] != 'technical-revision'
            or travel['ownerApprovalTransferred'] is not False or travel['productionAuthorization'] is not False
            or travel['ownerReview'] != 'pending' or travel['priorRevisionSha256'] != TRAILS_SHA
            or travel['sourceSheetSha256'] != current['sourceSheetSha256']
            or set(travel['runtime']) != {'AirPose', 'Flight', 'Turnaround', 'Nocturne', 'RunnerArms', 'Travel', 'JointFit'}
            or set(travel['related']) != {'characters/motion/RunnerFloor', 'games/dino-run/RunnerContact'}):
        raise ValueError('invalid Helia travel 3.38 revision')
    light_path = travel_path.with_name('classic-lantern-light.json')
    if digest(light_path) != LIGHT_SHA:
        raise ValueError('Classic lantern light revision changed')
    light = read_json(light_path)
    if (light['character'] != 'helia' or light['status'] != 'technical-revision'
            or light['ownerApprovalTransferred'] is not False or light['productionAuthorization'] is not False
            or light['ownerReview'] != 'pending' or light['priorRevisionSha256'] != TRAVEL_SHA
            or light['sourceSheetSha256'] != current['sourceSheetSha256']
            or light['hannanehSheetSha256'] != digest(root / 'sources/hannaneh-v17/hannaneh.webp')
            or light['portraitSha256'] != digest(root / 'resources/js/ui/PlayerPortrait.js')
            or set(light['runtime']) != {'HeliaTurnaround', 'HeliaNocturne', 'HannanehClassic', 'ClassicHairLight'}):
        raise ValueError('invalid Classic lantern light revision')
    prism_path = light_path.with_name('classic-prism-acting.json')
    if digest(prism_path) != PRISM_SHA:
        raise ValueError('Classic acting revision changed')
    prism = read_json(prism_path)
    if (prism['character'] != 'helia' or prism['status'] != 'technical-revision'
            or prism['ownerApprovalTransferred'] is not False or prism['productionAuthorization'] is not False
            or prism['ownerReview'] != 'pending' or prism['priorRevisionSha256'] != LIGHT_SHA
            or prism['sourceSheetSha256'] != light['sourceSheetSha256']
            or prism['hannanehSheetSha256'] != light['hannanehSheetSha256']
            or prism['runnerEdgeSha256'] != digest(live.parent / 'games/dino-run/RunnerEdge.js')
            or set(prism['runtime']) != {'HeliaTurnaround', 'HeliaAirPose', 'HannanehClassic', 'ClassicActing'}):
        raise ValueError('invalid Classic acting revision')
    duet_path = prism_path.with_name('classic-duet.json')
    if digest(duet_path) != DUET_SHA:
        raise ValueError('Classic duet revision changed')
    duet = read_json(duet_path)
    if (duet['characters'] != ['helia', 'hannaneh'] or duet['status'] != 'technical-revision'
            or duet['ownerApprovalTransferred'] is not False or duet['productionAuthorization'] is not False
            or duet['ownerReview'] != 'pending' or duet['priorRevisionSha256'] != PRISM_SHA
            or duet['sourceSheetSha256'] != prism['sourceSheetSha256']
            or duet['hannanehSheetSha256'] != prism['hannanehSheetSha256']):
        raise ValueError('invalid Classic duet revision')
    turn_path = duet_path.with_name('classic-turn-344.json')
    if digest(turn_path) != TURN_SHA:
        raise ValueError('Classic turn revision changed')
    turn = read_json(turn_path)
    locomotion = 'characters/motion/WorldLocomotion'
    if (turn['characters'] != duet['characters'] or turn['status'] != 'technical-revision'
            or turn['ownerApprovalTransferred'] is not False or turn['productionAuthorization'] is not False
            or turn['ownerReview'] != 'pending' or turn['priorRevisionSha256'] != DUET_SHA
            or turn['sourceSheetSha256'] != duet['sourceSheetSha256']
            or turn['hannanehSheetSha256'] != duet['hannanehSheetSha256']
            or set(turn['runtime']) != {locomotion} or turn['version'] != '3.44.0'):
        raise ValueError('invalid Classic turn revision')
    if digest(root / 'sources/helia-pre-turn-344/WorldLocomotion.js') != duet['runtime'][locomotion]:
        raise ValueError('previous Classic duet locomotion changed')
    motion_path = turn_path.with_name('classic-motion-353.json')
    if digest(motion_path) != MOTION_SHA:
        raise ValueError('Classic motion revision changed')
    motion = read_json(motion_path)
    prior = duet['runtime'] | turn['runtime']
    changed = {'rendering2d/HannanehClassic', 'rendering2d/HannanehBody'}
    if (motion['characters'] != turn['characters'] + list(motion['sheets']) or len(motion['characters']) != 16
            or motion['ownerApprovalTransferred'] is not False or motion['productionAuthorization'] is not False
            or motion['ownerReview'] != 'pending' or motion['status'] != 'technical-revision'
            or motion['priorRevisionSha256'] != TURN_SHA or motion['version'] != '3.53.0'
            or motion['sourceSheetSha256'] != turn['sourceSheetSha256']
            or motion['hannanehSheetSha256'] != turn['hannanehSheetSha256']
            or set(motion['runtime']).intersection(prior) != changed):
        raise ValueError('invalid Classic motion revision')
    for component in changed:
        archived = root / 'sources/hannaneh-pre-motion-353' / (component.rsplit('/', 1)[-1] + '.js')
        if digest(archived) != prior[component]:
            raise ValueError('previous Classic Hannaneh motion changed')
    previous = prior | motion['runtime'] | {'rendering2d/HeliaContours': trails['runtime']['Contours']}
    traversal = verify_traversal(root, motion_path, motion, previous)
    for component, expected in verify_family(root, motion_path, motion, traversal).items():
        if digest(live.parent / (component + '.js')) != expected:
            if component.startswith(('rendering2d/Classic', 'rendering2d/Hannaneh', 'combat/ClassicCombatRenderer')):
                raise ValueError(f'Lantern component changed: {component}')
            raise ValueError(f'live Helia renderer changed: {component}')
    before_prism = root / 'sources/helia-pre-prism'
    for revision in (prism, light):
        for name, expected in revision['runtime'].items():
            if revision is light and name in prism['runtime']:
                folder = before_prism
            else:
                folder = before_duet if 'rendering2d/' + name in duet['runtime'] else live
            if digest(folder / f'{name}.js') != expected:
                if name.startswith('Helia'):
                    raise ValueError(f'live Helia renderer changed: {name}')
                raise ValueError(f'Lantern component changed: {name}')
    before_light = root / 'sources/helia-pre-lantern-light'
    dino_337 = {name: acting['runtime'][name] for name in ('RunnerArms', 'Nocturne')}
    for name, expected in (travel['runtime'] | dino_337).items():
        folder = before_light if name in {'Turnaround', 'Nocturne'} else live
        if name == 'AirPose':
            folder = before_prism
        elif name in {'Flight', 'JointFit'}:
            folder = before_duet
        if digest(folder / f'Helia{name}.js') != expected:
            raise ValueError(f'live Helia renderer changed: {name}')
    for component, expected in travel['related'].items():
        source_file = before_duet / 'RunnerContact.js' if component == 'games/dino-run/RunnerContact' else live.parent / (component + '.js')
        if digest(source_file) != expected:
            raise ValueError(f'live Helia renderer changed: {component}')

    def before_travel(name):
        if name == 'Contours':
            return root / PRE_TRAVERSAL / 'HeliaContours.js'
        folder = root / 'sources/helia-pre-travel-338' if name in travel['runtime'] else live
        return folder / f'Helia{name}.js'

    for name, expected in trails['runtime'].items():
        if digest(before_travel(name)) != expected:
            raise ValueError(f'live Helia renderer changed: {name}')

    def before_trails(name):
        return archive / f'Helia{name}.js' if name in trails['runtime'] else before_travel(name)

    for name, expected in acting['runtime'].items():
        if digest(before_trails(name)) != expected:
            raise ValueError(f'live Helia renderer or archived performance changed: {name}')

    def prior_component(name):
        if name in acting['runtime']:
            return root / 'sources/helia-pre-performance-335' / f'Helia{name}.js'
        return before_trails(name)

    for name, expected in flight['runtime'].items():
        if name in ground['runtime']:
            if digest(root / 'sources/helia-pre-ground' / f'Helia{name}.js') != expected:
                raise ValueError(f'previous Helia flight renderer changed: {name}')
            expected = ground['runtime'][name]
        if digest(prior_component(name)) != expected:
            raise ValueError(f'live Helia renderer or archived ground renderer changed: {name}')
    for component, expected in lantern['related'].items():
        if component in trails['related']:
            if digest(archive / 'ClassicDetails.js') != expected:
                raise ValueError('archived Lantern component changed: ClassicDetails')
            expected = trails['related'][component]
        component_path = root / 'resources/js/game' / (component + '.js')
        if component == 'combat/ClassicCombatRenderer':
            component_path = root / PRE_FAMILY / 'ClassicCombatRenderer.js'
        if component == 'rendering2d/HannanehClassic':
            component_path = before_light / 'HannanehClassic.js'
        if component in {'rendering2d/ClassicDetails', 'rendering2d/HannanehBody'}:
            component_path = before_duet / (component.split('/')[-1] + '.js')
        if digest(component_path) != expected:
            raise ValueError(f'Lantern component changed: {component}')
    for key, sha in performance['runtime'].items():
        if key in lantern['runtime']:
            if digest(root / 'sources/helia-pre-lantern' / f'Helia{key}.js') != sha:
                raise ValueError(f'previous Helia performance renderer changed: {key}')
            sha = lantern['runtime'][key]
        if key == 'Turnaround':
            if digest(root / 'sources/helia-pre-continuity/HeliaTurnaround.js') != sha:
                raise ValueError('previous Lantern turnaround changed')
            if digest(root / 'sources/helia-pre-stride/HeliaTurnaround.js') != continuity['runtime'][key]:
                raise ValueError('previous Helia continuity turnaround changed')
            sha = stride['runtime'][key]
        if key == 'Contours':
            if digest(root / 'sources/helia-pre-flight/HeliaContours.js') != sha:
                raise ValueError('previous Lantern contour changed')
            sha = flight['runtime'][key]
        if key == 'Nocturne':
            if digest(root / 'sources/helia-v3230/HeliaNocturne.js') != sha:
                raise ValueError('approved Helia 3.23.0 renderer changed')
            sha = SHARED_NOCTURNE_SHA
        if digest(prior_component(key)) != sha:
            raise ValueError(f'live Helia renderer changed: {key}')
    for key in REVISED:
        if digest(source / f'previous-{key}.js') != record['runtime'][key]:
            raise ValueError(f'previous Helia runtime changed: {key}')
    if digest(root / PRE_FAMILY / 'HeliaStarlight.js') != current['presentationSha256']:
        raise ValueError('live Helia renderer changed: presentation')
    for name in ('key-art.webp', 'views.webp'):
        if digest(source / name) != current['masters'][name]:
            raise ValueError(f'classic Helia master changed: {name}')
    for directory in (root / 'public', root.parent / 'playable'):
        folder = directory / 'assets/classic/helia/17.0'
        if {p.name: digest(p) for p in folder.iterdir()} != current['images']:
            raise ValueError(f'classic Helia art differs from the review record: {directory}')
    for name, item in files.items():
        path = root / item['path']
        if name == 'presentation':
            path = source / 'previous-Starlight.js'
        if digest(path) != item['sha256']:
            raise ValueError(f'approved Helia file changed: {name}')
    reviewed = read_json(root / files['reviewedRenderer']['path'])
    if reviewed['runtime'] != {name: files[name]['sha256'] for name in REVISED}:
        raise ValueError('approved Helia renderer does not match the reviewed build')


def verify_approved(root, policy):
    ref = policy.get('approvedCharacterReference')
    if (ref != dict(character='helia', version='3.18.4', record=APPROVAL, sha256=APPROVAL_SHA)
            or digest(root / APPROVAL) != APPROVAL_SHA):
        raise ValueError('Helia 3.18.4 owner decision changed')
    if (policy.get('spriteReference') != dict(character='helia', version='3.23.0', record=SPRITE, sha256=SPRITE_SHA)
            or digest(root / SPRITE) != SPRITE_SHA):
        raise ValueError('Helia 3.23.0 sprite reference changed')
    sprite = read_json(root / SPRITE)
    if (sprite['previousDecisionSha256'] != APPROVAL_SHA or sprite['performanceSha256'] != PERFORMANCE_SHA
            or sprite['classicSha256'] != CLASSIC_SHA or sprite['directions'] != list(HEADINGS)
            or sprite['gaits'] != list(GAITS) or sprite['contacts'] != [0, 16] or sprite['exposures'] != 32
            or sprite['approvalTransferable'] is not False or sprite['subjectSheetRequired'] is not True
            or sprite['priority9'] != 'owner-accepted' or sprite['productionAuthorization'] is not False):
        raise ValueError('invalid owner sprite reference')
    decision = read_json(root / APPROVAL)
    keys = ('character', 'version', 'artRevision', 'presentationRevision', 'runnerRevision',
            'sourceCommit', 'releaseId')
    entry = {key: decision[key] for key in keys}
    if {**entry, 'record': APPROVAL} not in policy['ownerProductAcceptance']['records']:
        raise ValueError('missing exact Helia product acceptance')
    files = decision['files']
    verify_rendering(root, decision)
    routes = read_json(root / files['routes']['path'])
    bundle = read_json(root / files['bundle']['path'])
    evidence = decision['technicalEvidence']
    if (routes['version'] != decision['version'] or routes['sourceCommit'] != evidence['reviewBuild']
            or bundle['commitSha'] != evidence['reviewBuild'] or bundle['pwaReleaseId'] != evidence['reviewReleaseId']
            or bundle['status'] != 'passed'):
        raise ValueError('invalid Helia review build')
    motion = policy['worldLocomotion']
    if (motion['revision'] != decision['artRevision'] or motion['runnerReference'] != decision['runnerRevision']
            or policy['practiceGoldenReference']['seal'] != files['motion']['path']
            or policy['archivedDirectionalReference']['seal'] != files['runner']['path']
            or motion['gaits'] != list(GAITS) or motion['contacts'] != [0, 16]
            or motion['exposures'] != 32 or motion['distinctDecodedPoses'] != 32):
        raise ValueError('approved Helia motion standard changed')
    pack = root.parent / 'playable/assets/characters/helia'
    motion_seal = read_json(root / files['motion']['path'])
    profiles = motion_seal['profiles']
    if profiles['runner'] != read_json(root / files['runner']['path'])['profiles']['runner']:
        raise ValueError('approved Dino Run reference changed')
    for profile, pins in profiles.items():
        path = atlas_path(pack, 'helia', 16, profile)
        if path.relative_to(pack).as_posix() not in motion_seal['practice']:
            continue
        atlas = read_json(path)
        if digest(path) != pins['atlasSha256'] or digest(path.parent / atlas['meta']['image']) != pins['imageSha256']:
            raise ValueError(f'approved Helia profile changed: {profile}')
        for mode in {'detail': ('desktop', 'normal'), 'lite': ('saveData',)}.get(profile, ()):
            capture = routes[mode]
            if capture['variant'] != profile or capture['saveData'] != (mode == 'saveData'):
                raise ValueError(f'invalid Helia browser profile: {mode}')
            check_route(capture, atlas['animations'])
    index = read_json(root / files['presentationIndex']['path'])
    art = 'assets/starlight/helia/' + decision['presentationRevision']
    for directory in (root / 'public', root.parent / 'playable'):
        for path, integrity in index.items():
            actual = base64.b64encode(bytes.fromhex(digest(directory / art / path))).decode()
            if integrity != 'sha256-' + actual:
                raise ValueError(f'approved Helia presentation changed: {path}')
        for name in ('portrait', 'lobby'):
            item = files[name]
            if digest(directory / item['path'].removeprefix('public/')) != item['sha256']:
                raise ValueError(f'approved Helia {name} changed')
    return decision
