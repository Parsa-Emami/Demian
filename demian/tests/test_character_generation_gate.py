import json
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch
import hashlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import check_helia_reference as reference
from check_helia_v167 import verify_baseline
from check_helia_v169 import verify_slide
from check_helia_v1610 import silhouette
from check_helia_v1618 import SEAL, verify_motion, verify_site
from audit_cqa02 import check_pair, compare_routes
from approved_helia import APPROVAL, APPROVAL_SHA, SPRITE, SPRITE_SHA, check_route, verify_approved
from character_sheet_review import REVIEWS, OBSERVATIONS, draft, own_source, sheet_targets, verify_sheet
from classic_pair_standard import STANDARD, STANDARD_SHA, anchor_signature, check_textures, read_standard, verify_pair
from enforce_character_generation import (
    ROOT, POLICY_PATH, affected, signature, check_acceptance, check_owner_activation, checked_path, read_json,
)

class HeliaGoldenReferenceTest(unittest.TestCase):
    def test_helia_silhouette_accepts_diagonal_edges_and_rejects_detached_pixels(self):
        from PIL import Image

        frame = Image.new('RGBA', (8, 8))
        with self.assertRaisesRegex(ValueError, 'found 0'):
            silhouette(frame, 'empty')
        for i in range(2, 6):
            frame.putpixel((i, i), (24, 20, 17, 255))
        frame.putpixel((6, 1), (24, 20, 17, 32))
        self.assertEqual(silhouette(frame, 'limb'), (2, 2, 6, 6))
        frame.putpixel((6, 1), (24, 20, 17, 33))
        with self.assertRaisesRegex(ValueError, 'hand.*found 2'):
            silhouette(frame, 'hand')

    def test_world_rig_keeps_two_fixed_length_segments_and_swaps_support(self):
        from math import dist
        from stride_cycle import GAITS, cycle, solve_leg

        for gait, spec in GAITS.items():
            knees = []
            for tick in range(32):
                pose = cycle(gait, tick)
                step = pose.legs[0]
                self.assertEqual(step, cycle(gait, tick + 16).legs[1])
                joint, heel = solve_leg(pose.height, step)
                knees.append(joint)
                self.assertAlmostEqual(dist((0, 0), joint), 21)
                self.assertAlmostEqual(dist(joint, heel), 21)
                if tick <= spec.contact:
                    self.assertEqual(step.clearance, 0)
                if tick in (0, 16):
                    front, back = pose.legs[::1 if tick == 0 else -1]
                    self.assertGreater(front.reach, 0)
                    self.assertLess(back.reach, 0)
                    self.assertLess(front.shoulder, back.shoulder)
                    self.assertEqual(front.clearance, 0)
            self.assertLess(max(dist(joint, knees[i - 1]) for i, joint in enumerate(knees)), 8.5)

    def test_helia_1618_bends_and_joint_travel_across_both_half_cycles(self):
        from math import dist
        from build_helia_v1618 import read_lift, world_poses
        from helia_v1617_motion import arm, lower_chain, GAITS

        poses = world_poses(read_lift(reference.PRACTICE))
        for gait in GAITS:
            for side in (0, 1):
                joints = []
                for pose in poses[gait]:
                    step = pose.legs[side]
                    knee, ankle = lower_chain(pose.height, step)
                    elbow, hand = arm(step)
                    self.assertAlmostEqual(dist((0, 0), knee), 21)
                    self.assertAlmostEqual(dist(knee, ankle), 21)
                    self.assertAlmostEqual(dist((0, 0), elbow), 15)
                    self.assertAlmostEqual(dist(elbow, hand), 14)
                    self.assertGreater(knee[0] * ankle[1] - knee[1] * ankle[0], 0)
                    self.assertLess(elbow[0] * hand[1] - elbow[1] * hand[0], 0)
                    self.assertLess(step.flexion, 100)
                    joints.append((knee, ankle, elbow, hand))
                self.assertEqual(len(joints), 32)
                for track, limit in zip(zip(*joints), (7.5, 7, 3, 5.2)):
                    self.assertLess(max(dist(point, track[i - 1]) for i, point in enumerate(track)), limit, (gait, side))

    def test_sheet_and_intermediate_revisions_are_bound_to_the_pack(self):
        from check_helia_v1613 import reference as current
        from check_helia_v1616 import SHEET as old_sheet, reference as prior_pack
        from check_helia_v1617 import reference as previous_world
        from check_helia_v1618 import SHEET, reference as latest
        from check_helia_v1612 import reference as previous
        from audit_playable_human_animation import digest

        seal = current()
        runner = seal['profiles']['runner']
        prior = previous()['profiles']['runner']
        self.assertEqual(runner['motionSha256'], prior['motionSha256'])
        self.assertNotEqual(runner['rgbaSha256'], prior['rgbaSha256'])
        self.assertEqual(seal['previousSha256'], digest(reference.DOCS / 'helia-v1612.json'))
        self.assertEqual(prior_pack()['previousSha256'], digest(reference.DOCS / 'helia-v1613.json'))
        self.assertEqual(prior_pack()['referenceSha256'], digest(old_sheet))
        self.assertEqual(latest()['previousSha256'], digest(reference.DOCS / 'helia-v169.json'))
        self.assertEqual(previous_world()['rollbackSha256'], digest(reference.DOCS / 'helia-v1616.json'))
        self.assertEqual(latest()['rollbackSha256'], digest(reference.DOCS / 'helia-v1617.json'))
        self.assertEqual(latest()['referenceSha256'], digest(SHEET))
        identity = read_json(reference.PRACTICE / 'manifests/helia_identity_contract_v16.json')
        self.assertEqual(identity['reference_sha256'], digest(SHEET))
        self.assertEqual(identity['worldReference']['sha256'], digest(SHEET))
        self.assertEqual(identity['worldReference']['path'], 'demian/' + SHEET.relative_to(ROOT).as_posix())
        self.assertEqual(identity['runnerReference'], identity['worldReference'])

    def test_helia_1615_preserves_bend_direction_length_and_planted_ankles(self):
        from math import dist
        from helia_v1615_motion import SUPPORT, arm, leg, routes, stride

        def cross(a, b):
            return a[0] * b[1] - a[1] * b[0]

        for gait, (end, length, *_) in SUPPORT.items():
            knees, elbows, wrists, support = [], [], [], []
            for tick in range(32):
                pose = stride(gait, tick)
                step = pose.legs[0]
                self.assertEqual(step, stride(gait, tick + 16).legs[1])
                knee, ankle = leg(pose.height, step)
                elbow, wrist = arm(step)
                self.assertGreater(cross(knee, ankle), 0)
                self.assertLess(cross(elbow, wrist), 0)
                self.assertTrue(10 <= step.flexion <= 100)
                knees.append(knee)
                elbows.append(elbow)
                wrists.append(wrist)
                if tick <= end:
                    self.assertEqual(step.clearance, 0)
                    support.append(ankle[0] - .19 * pose.lean + tick * length * 160 * .7 / (3.75 * 32))
            self.assertLess(max(support) - min(support), 1e-8)
            for points, limit in ((knees, 7.5), (elbows, 3), (wrists, 6)):
                self.assertLess(max(dist(p, points[i - 1]) for i, p in enumerate(points)), limit, gait)
        for poses in routes().values():
            for pose in poses:
                for step in pose.legs:
                    knee, ankle = leg(pose.height, step)
                    elbow, wrist = arm(step)
                    self.assertAlmostEqual(dist((0, 0), knee), 21)
                    self.assertAlmostEqual(dist(knee, ankle), 21)
                    self.assertAlmostEqual(dist((0, 0), elbow), 15)
                    self.assertAlmostEqual(dist(elbow, wrist), 14)
                    self.assertGreater(cross(knee, ankle), 0)
                    self.assertLess(cross(elbow, wrist), 0)

    def test_projected_support_ankle_travels_less_than_1611(self):
        from math import sqrt
        from helia_v1612_motion import stride
        from helia_v1613_motion import stride as weighted
        from helia_v1611_motion import stride as previous

        atlas = read_json(reference.PRACTICE / 'helia-atlas-v16-runtime.json')
        scale = 160 * .7 / atlas['display']['worldHeight']
        for gait, end in [('walk', 16), ('run', 10), ('sprint', 8)]:
            advance = atlas['motion']['locomotionProfile']['strideLengths'][gait] * scale / 32

            def rms(generator):
                poses = [generator(gait, i) for i in range(end + 1)]
                x = [p.legs[0].reach - .19 * p.lean + i * advance for i, p in enumerate(poses)]
                return sqrt(sum((a - b) ** 2 for a, b in zip(x, x[1:])) / end)

            self.assertLess(rms(stride), rms(previous), gait)
            self.assertLessEqual(rms(weighted), rms(stride) + 1e-10, gait)
            self.assertLess(rms(weighted), {'walk': .05, 'run': .53, 'sprint': .01}[gait])
            self.assertLess(rms(stride), {'walk': .12, 'run': .85, 'sprint': .01}[gait])

    def test_eight_way_anatomy_and_air_pose_continuity(self):
        from math import dist
        from helia_v1613_motion import routes as actions, stride
        from stride_cycle import solve_leg

        for gait, support in [('walk', 16), ('run', 10), ('sprint', 8)]:
            knees, reach = [], []
            for tick in range(32):
                pose = stride(gait, tick)
                step = pose.legs[0]
                self.assertEqual(step, stride(gait, tick + 16).legs[1])
                knee, ankle = solve_leg(pose.height, step)
                self.assertAlmostEqual(dist((0, 0), knee), 21)
                self.assertAlmostEqual(dist(knee, ankle), 21)
                knees.append(knee)
                if tick <= support:
                    self.assertEqual(step.clearance, 0)
                    reach.append(step.reach)
                if tick in (0, 16):
                    front, rear = pose.legs[::1 if tick == 0 else -1]
                    self.assertGreater(front.reach, 0)
                    self.assertLess(rear.reach, 0)
                    self.assertLess(front.shoulder, rear.shoulder)
            self.assertTrue(all(a > b for a, b in zip(reach, reach[1:])))
            self.assertLess(max(dist(knee, knees[i - 1]) for i, knee in enumerate(knees)), 8.5)
        for poses in actions().values():
            for pose in poses:
                for step in pose.legs:
                    solve_leg(pose.height, step)
        for profile in ('lite', 'compact', 'runtime', 'mobile', 'detail'):
            atlas = read_json(reference.PRACTICE / f'helia-atlas-v16-{profile}.json')
            for name, target in [('takeoff', 'jump'), ('jump', 'fall'), ('fall', 'land'), ('fall', 'hard-landing')]:
                for direction, keys in atlas['animations'][name]['framesByDirection'].items():
                    following = atlas['animations'][target]['framesByDirection'][direction]
                    self.assertEqual(atlas['frames'][keys[-1]], atlas['frames'][following[0]])

    def test_loaded_stride_jump_and_landing_follow_through(self):
        from dataclasses import astuple
        from helia_v1613_motion import ABSORB, BRACE, DRIVE, EXTEND, LOAD, routes

        def same_pose(left, right):
            for a, b in zip(astuple(left)[:3], astuple(right)[:3], strict=True):
                self.assertAlmostEqual(a, b, places=10)
            for a, b in zip(left.legs, right.legs, strict=True):
                for x, y in zip(astuple(a), astuple(b), strict=True):
                    self.assertAlmostEqual(x, y, places=10)

        clips = routes()
        for gait in ('walk', 'run', 'sprint'):
            poses = clips[gait]
            self.assertLess(poses[3].height, poses[0].height)
            self.assertLess(poses[3].height, poses[10].height)
            same_pose(clips['land-' + gait][-1], poses[0])
            same_pose(clips['land-' + gait][2], ABSORB)
        same_pose(clips['takeoff'][0], LOAD)
        same_pose(clips['takeoff'][3], EXTEND)
        self.assertGreater(EXTEND.height, LOAD.height)
        same_pose(clips['jump'][0], DRIVE)
        self.assertGreater(DRIVE.legs[0].clearance, DRIVE.legs[1].clearance)
        self.assertLess(BRACE.height, ABSORB.height)
        same_pose(clips['land'][-1], clips['hard-landing'][-1])

    def test_world_profiles_match_the_current_seal_and_both_feet_are_visible(self):
        import numpy as np
        from PIL import Image
        from audit_playable_human_animation import logical_frame

        for profile, seal in read_json(SEAL)['profiles'].items():
            if profile not in ('desktop', 'runner'):
                verify_motion(reference.PRACTICE, profile, seal)
        path = reference.PRACTICE / 'helia-atlas-v16-runtime.json'
        atlas = read_json(path)
        with Image.open(path.with_name(atlas['meta']['image'])) as source:
            sheet = source.convert('RGBA')
        cell = atlas['meta']['frameSize']['w']
        for gait in ('walk', 'run', 'sprint'):
            for direction in ('n', 's'):
                names = atlas['animations'][gait]['framesByDirection'][direction]
                positions = []
                for i in (4, 20):
                    frame = logical_frame(sheet, atlas['frames'][names[i]], cell)
                    alpha = np.asarray(frame.getchannel('A'))
                    sole = alpha[round(.94 * cell) - 2:round(.94 * cell)]
                    positions.append(np.where(sole > 80)[1].mean())
                self.assertGreater(abs(positions[0] - positions[1]), .05 * cell, (direction, gait, positions))

    def test_new_world_art_rejects_repeated_poses_and_bad_contacts(self):
        from audit_playable_human_animation import CONTRACT, audit_atlas
        from enforce_character_generation import check_world_locomotion

        policy, contract = read_json(POLICY_PATH), read_json(CONTRACT)
        path = reference.PRACTICE / 'helia-atlas-v16-lite.json'
        atlas = read_json(path)
        report = audit_atlas(path, contract, 'helia', '16.18', 'lite')
        check_world_locomotion(atlas, report, policy, contract)
        atlas['motion']['phaseAwareGaitTransitions'] = False
        with self.assertRaisesRegex(ValueError, 'displayed stride'):
            check_world_locomotion(atlas, report, policy, contract)
        atlas['motion']['phaseAwareGaitTransitions'] = True
        for gait in ('walk', 'run', 'sprint'):
            row = report['frames'][gait]['nw']
            row['distinct'] = 31
            with self.assertRaisesRegex(ValueError, '32 distinct'):
                check_world_locomotion(atlas, report, policy, contract)
            row['distinct'] = 32
            atlas['animations'][gait]['contactFrames'] = [0, 8]
            with self.assertRaisesRegex(ValueError, 'alternating support'):
                check_world_locomotion(atlas, report, policy, contract)
            atlas['animations'][gait]['contactFrames'] = [0, 16]

    def test_isolated_rc1_rebuild_matches_the_reviewed_seven_profiles(self):
        def check_dependents(pack):
            verify_baseline(pack)
            check_pair(pack)
        reference.verify(on_verified_pack=check_dependents)

    def test_practice_golden_rejects_missing_or_mixed_sheets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            fighter = root / 'assets/characters/helia'
            fighter.mkdir(parents=True)
            with self.assertRaises(ValueError):
                verify_site(root)
            for original in reference.PRACTICE.rglob('*'):
                if original.is_file():
                    target = fighter / original.relative_to(reference.PRACTICE)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(original, target)
            texture = fighter / 'helia-spritesheet-v16-mobile.png'
            texture.unlink()
            texture.write_bytes(b'wrong pixels')
            with self.assertRaisesRegex(ValueError, 'helia-spritesheet-v16-mobile'):
                verify_site(root)

    def test_runner_rejects_changed_pose_order_timing_or_contact_phases(self):
        profile = read_json(SEAL)['profiles']['runner']
        verify_motion(reference.PRACTICE, 'runner', profile)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / 'dino-run-v16'
            folder.mkdir()
            path = folder / 'atlas.json'
            source = reference.PRACTICE / 'dino-run-v16/atlas.json'
            for change in ['pose', 'trim', 'timing', 'contact', 'handoff']:
                with self.subTest(change=change):
                    atlas = read_json(source)
                    run = atlas['animations']['run']
                    route = run['framesByDirection']['w']
                    if change == 'pose':
                        route[5], route[6] = route[6], route[5]
                    elif change == 'trim':
                        atlas['frames'][route[4]]['trim']['x'] += 1
                    elif change == 'timing':
                        run['fps'] += 1
                    elif change == 'contact':
                        run['contactFrames'][1] -= 1
                    else:
                        atlas['motion']['phaseAwareGaitTransitions'] = False
                    path.write_text(json.dumps(atlas))
                    with self.assertRaisesRegex(ValueError, '16.9 poses|stride handoff'):
                        verify_motion(root, 'runner', profile)

    def test_slide_rig_uses_unit_transforms_and_preserves_both_leg_segments(self):
        from math import dist
        from unittest.mock import patch

        import cv2
        import helia_v169_slide as rig
        from build_helia_v164 import unpack
        from PIL import Image

        folder = reference.PRACTICE / 'dino-run-v16'
        atlas = read_json(folder / 'atlas.json')
        with Image.open(folder / atlas['meta']['image']) as img:
            art = unpack(atlas, img.convert('RGBA'))
        solve = rig.bend
        joints = []

        def measure(hip, ankle, thigh, shin):
            knee = solve(hip, ankle, thigh, shin)
            self.assertAlmostEqual(dist(hip, knee), thigh)
            self.assertAlmostEqual(dist(knee, ankle), shin)
            joints.append(knee)
            return knee

        with patch.object(rig, 'bend', measure), patch.object(
                cv2, 'getRotationMatrix2D', wraps=cv2.getRotationMatrix2D) as rotations:
            for d in ('e', 'w'):
                run = art[atlas['animations']['run']['framesByDirection'][d][0]]
                slide = art[atlas['animations']['slide']['framesByDirection']['e'][0]]
                model = rig.RunnerSlide(run, slide, d)
                for key in (*rig.SLIDE, *rig.RISE):
                    model.pose(*key)
        self.assertGreaterEqual(len(joints), 32)
        self.assertGreater(rotations.call_count, len(joints))
        self.assertTrue(all(call.args[2] == 1 for call in rotations.call_args_list))

    def test_slide_rejects_an_altered_face_even_when_the_canvas_and_pivot_are_unchanged(self):
        from PIL import Image
        folder = reference.PRACTICE / 'dino-run-v16'
        atlas = read_json(folder / 'atlas.json')
        with Image.open(folder / atlas['meta']['image']) as img:
            sheet = img.convert('RGBA')
        verify_slide(atlas, sheet)
        key = atlas['animations']['slide-exit']['framesByDirection']['e'][3]
        r = atlas['frames'][key]
        sheet.paste((255, 0, 255, 255), (r['x'], r['y'] + 9, r['x'] + r['w'], r['y'] + 12))
        with self.assertRaisesRegex(ValueError, 'run face changed'):
            verify_slide(atlas, sheet)

    def test_pair_rejects_retimed_clips_missing_headings_and_changed_contacts(self):
        clip = dict(fps=24, loop=True, frames=['a', 'b'], contactFrames=[0, 1],
                    framesByDirection={'w': ['a', 'b'], 'e': ['c', 'd']})
        template = {'run': clip}
        for change in (dict(fps=25), dict(loop=False), dict(contactFrames=[1, 0]),
                       dict(framesByDirection={'w': ['a', 'b']}), dict(frames=['c', 'd']),
                       dict(framesByDirection={'w': ['a', 'b'], 'e': ['c']})):
            with self.subTest(change=change), self.assertRaises(ValueError):
                compare_routes({'run': {**clip, **change}}, template, 'fixture')

    def test_pair_allows_distinct_art_for_identical_timing(self):
        def clip(key):
            return {'run': dict(fps=24, loop=True, frames=[key], framesByDirection={'e': [key]})}
        self.assertEqual(compare_routes(clip('rez'), clip('helia'), 'fixture'), 1)

    def test_mixed_missing_extra_and_replaced_files_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root / 'atlas.json'
            file.write_bytes(b'rc1')
            original = reference.inventory(root)
            for value in (b'practice', b'rc1 '):
                file.write_bytes(value)
                with self.assertRaisesRegex(ValueError, 'atlas.json'):
                    reference.check_files(root, original)
            file.unlink()
            with self.assertRaisesRegex(ValueError, 'atlas.json'):
                reference.check_files(root, original)
            file.write_bytes(b'rc1')
            (root / 'orphan.webp').write_bytes(b'extra')
            with self.assertRaisesRegex(ValueError, 'orphan.webp'):
                reference.check_files(root, original)

    def test_self_reported_hashes_cannot_replace_the_reviewed_evidence(self):
        golden = reference.read_json(reference.GOLDEN)
        golden['profiles']['runner']['imageSha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'runner reviewed imageSha256'):
            reference.check_inputs(golden)

    def test_reference_cannot_silently_drop_desktop(self):
        golden = reference.read_json(reference.GOLDEN)
        del golden['profiles']['desktop']
        with self.assertRaisesRegex(ValueError, 'golden profiles'):
            reference.check_inputs(golden)


class ClassicPairTest(unittest.TestCase):
    def test_reference_art_and_each_profile_preserve_the_subject_anchors(self):
        expected = verify_pair(ROOT)['hannaneh']['worldAnchorSha256']
        pack = ROOT / 'public/assets/characters/hannaneh'
        for profile in ('lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail'):
            atlas = read_json(pack / f'hannaneh-atlas-v16-{profile}.json')
            self.assertEqual(anchor_signature(atlas), expected, profile)
        last = atlas['animations']['sprint']['framesByDirection']['n'][-1]
        point = atlas['frames'][last]['midNeck']
        point[0] += 1
        self.assertNotEqual(anchor_signature(atlas), expected)
        point[2] *= -1
        with self.assertRaisesRegex(ValueError, 'half-step facing'):
            anchor_signature(atlas)
        del atlas['frames'][last]['midNeck']
        with self.assertRaisesRegex(ValueError, 'half-step coverage'):
            anchor_signature(atlas)

    def test_donated_art_and_oversized_new_textures_are_rejected(self):
        subjects = read_standard(ROOT)['subjects']
        with tempfile.TemporaryDirectory() as output:
            folder = Path(output)
            for slug in subjects:
                shutil.copyfile(ROOT / 'public/assets/classic' / slug / '17.0/portrait.webp', folder / 'portrait.webp')
                with self.subTest(slug=slug), self.assertRaisesRegex(ValueError, 'copied Classic'):
                    check_textures(folder, subjects, 'rez')
            size = max(s['textures']['portrait'][2] for s in subjects.values())
            (folder / 'portrait.webp').write_bytes(b'x' * (size + 1))
            with self.assertRaisesRegex(ValueError, 'transfer exceeds'):
                check_textures(folder, subjects, 'rez')

    def test_technical_measurements_do_not_transfer_approval(self):
        standard = read_standard(ROOT)
        self.assertIs(standard['ownerApprovalTransferred'], False)
        with tempfile.TemporaryDirectory() as output:
            file = Path(output) / STANDARD
            file.parent.mkdir(parents=True)
            file.write_text(json.dumps({**standard, 'ownerApprovalTransferred': True}))
            with self.assertRaisesRegex(ValueError, 'technical standard changed'):
                read_standard(Path(output))


class ApprovedHeliaTest(unittest.TestCase):
    def test_exact_owner_decision_and_reviewed_presentation(self):
        policy = read_json(POLICY_PATH)
        decision = verify_approved(ROOT, policy)
        self.assertEqual(decision['version'], '3.18.4')
        self.assertEqual(decision['sourceCommit'], '5a41e95fe0cfa3704bf13a347c9b0e80b5f66875')
        self.assertEqual(decision['releaseId'], '8958dcf75031303e')
        self.assertEqual(decision['approval']['basis'], 'OWNER_APPROVAL')
        self.assertEqual(decision['status'], 'PASS')
        self.assertFalse(decision['approval']['transferable'])
        self.assertFalse(decision['technicalEvidence']['productionAuthorization'])
        self.assertLessEqual(set(decision['technicalEvidence']['unverified']), set(policy['requiredAcceptance']))
        self.assertEqual(policy['sheetWorkflow']['appliesTo'], ['new', 'redesign'])
        self.assertFalse(policy['redesignPolicy']['ownerApprovalTransfer'])
        roster = read_json(ROOT / 'docs/character-standards/RC1-MIGRATION-ROSTER.json')
        self.assertEqual(roster['approvedCharacterReference'], policy['approvedCharacterReference'])
        approved = [row for row in roster['roster'] if row['status'] == 'owner-approved-reference']
        self.assertEqual([(row['slug'], row['releaseId']) for row in approved], [('helia', decision['releaseId'])])

    def test_new_profiles_match_helia_timing_in_world_combat_and_runner(self):
        from enforce_character_generation import check_sprite_timing
        for file, group in [('helia-atlas-v16-lite.json', 'animations'),
                            ('helia-atlas-v16-lite.json', 'arenaAnimations'),
                            ('dino-run-v16/atlas.json', 'animations')]:
            baseline = read_json(reference.PRACTICE / file)
            candidate = read_json(ROOT / 'public/assets/characters/hannaneh' / file.replace('helia-', 'hannaneh-'))
            check_sprite_timing(candidate, baseline)
            clip = next(iter(candidate[group].values()))
            exposures = next(iter(clip['framesByDirection'].values()))
            exposures[:2] = reversed(exposures[:2])
            with self.assertRaisesRegex(ValueError, 'exposure order mismatch'):
                check_sprite_timing(candidate, baseline)
            exposures[:2] = reversed(exposures[:2])
            clip['fps'] += 1
            with self.assertRaisesRegex(ValueError, 'timing mismatch'):
                check_sprite_timing(candidate, baseline)
            clip['fps'] -= 1
            next(iter(clip['framesByDirection'].values())).pop()
            with self.assertRaisesRegex(ValueError, 'exposure count mismatch'):
                check_sprite_timing(candidate, baseline)

    def test_owner_sprite_decision_preserves_predecessors_and_does_not_claim_hardware(self):
        from audit_playable_human_animation import digest
        record = read_json(ROOT / SPRITE)
        self.assertEqual(record['version'], '3.23.0')
        self.assertEqual(record['priority9'], 'owner-accepted')
        self.assertFalse(record['physicalDeviceReportsAttached'])
        self.assertFalse(record['approvalTransferable'])
        self.assertFalse(record['productionAuthorization'])
        self.assertEqual(record['previousDecisionSha256'], APPROVAL_SHA)
        self.assertEqual(digest(ROOT / SPRITE), SPRITE_SHA)
        previous = ROOT / 'sources/helia-v3230/HeliaNocturne.js'
        with patch('approved_helia.digest', side_effect=lambda path: 'a' * 64 if path == previous else digest(path)):
            with self.assertRaisesRegex(ValueError, '3.23.0 renderer changed'):
                verify_approved(ROOT, read_json(POLICY_PATH))

    def test_classic_lantern_keeps_previous_and_current_files_independently_checked(self):
        policy = read_json(POLICY_PATH)
        manifest = ROOT / 'docs/character-standards/cqa-01/classic-lantern.json'
        flight = manifest.with_name('classic-flight.json')
        ground = manifest.with_name('classic-ground.json')
        checks = [(ground, 'Helia ground revision changed'), (manifest, 'Lantern revision changed'), (flight, 'Helia flight revision changed'),
                  (ROOT / 'sources/helia-pre-flight/HeliaContours.js', 'previous Lantern contour changed')]
        continuity = manifest.with_name('classic-continuity.json')
        stride = manifest.with_name('classic-stride.json')
        acting = manifest.with_name('classic-performance-335.json')
        checks.append((acting, 'Helia performance 3.35 revision changed'))
        trails = manifest.with_name('classic-trails-337.json')
        travel = manifest.with_name('classic-travel-338.json')
        checks.append((travel, 'Helia travel 3.38 revision changed'))
        prism = manifest.with_name('classic-prism-acting.json')
        duet = manifest.with_name('classic-duet.json')
        checks.append((duet, 'Classic duet revision changed'))
        checks.append((manifest.with_name('classic-turn-344.json'), 'Classic turn revision changed'))
        checks.append((ROOT / 'sources/helia-pre-turn-344/WorldLocomotion.js', 'previous Classic duet locomotion changed'))
        motion = manifest.with_name('classic-motion-353.json')
        checks.append((motion, 'Classic motion revision changed'))
        checks.append((manifest.with_name('classic-motion-354.json'), 'Classic cast revision changed'))
        traversal = manifest.with_name('classic-motion-355.json')
        checks.append((traversal, 'Classic traversal revision changed'))
        family = manifest.with_name('helia-family.json')
        checks.append((family, 'Classic family reference changed'))
        checks.append((manifest.with_name('classic-pair-3.42.0.json'), 'invalid Classic family reference'))
        lock = read_json(family)
        for component in lock['archive']:
            checks.append((ROOT / 'sources/classic-pre-family' / (Path(component).name + '.js'),
                           'previous Classic family component changed'))
            checks.append((ROOT / 'resources/js/game' / (component + '.js'),
                           'live Helia renderer|Lantern component changed'))
        for component in lock['cast']:
            checks.append((ROOT / component, 'Classic cast reference changed'))
        arsal = manifest.with_name('arsal-3.57.0.json')
        checks.append((arsal, 'Arsal Practice revision changed'))
        revision = read_json(arsal)
        for file in revision['runtime'] | revision['assets']:
            if file in lock['cast']:
                checks.append((ROOT / 'sources/classic-pre-arsal' / Path(file).name,
                               'previous Classic cast component changed'))
            else:
                checks.append((ROOT / file, 'Classic cast reference changed'))
        record = read_json(traversal)
        self.assertEqual(len(record['archive']), 10)
        self.assertEqual(set(record['runtime']), set(record['archive']) | {'rendering2d/ClassicFootPlant'})
        for component in record['archive']:
            path = ROOT / 'sources/classic-pre-motion-355' / (Path(component).name + '.js')
            checks.append((path, 'previous Classic traversal component changed'))
        checks.extend((ROOT / 'resources/js/game/rendering2d' / name, error) for name, error in [
            ('ClassicFootPlant.js', 'Lantern component changed'), ('SurfaceContact.js', 'live Helia renderer'),
        ])
        for name in ['HannanehClassic.js', 'HannanehBody.js']:
            checks.append((ROOT / 'sources/hannaneh-pre-motion-353' / name, 'previous Classic Hannaneh motion changed'))
        for component in set(read_json(motion)['runtime']) - set(read_json(duet)['runtime']):
            checks.append((ROOT / 'resources/js/game' / (component + '.js'), 'live Helia renderer'))
        for component in read_json(duet)['runtime']:
            error = 'Lantern component changed' if component.startswith(('rendering2d/Classic', 'rendering2d/Hannaneh')) else 'live Helia renderer'
            checks.append((ROOT / 'resources/js/game' / (component + '.js'), error))
        checks.extend((file, 'live Helia renderer|Lantern component changed')
                      for file in (ROOT / 'sources/helia-pre-duet').glob('*.js'))
        checks.append((prism, 'Classic acting revision changed'))
        checks.append((ROOT / 'resources/js/game/games/dino-run/RunnerEdge.js', 'invalid Classic acting revision'))
        checks.append((ROOT / 'resources/js/game/rendering2d/ClassicActing.js', 'Lantern component changed'))
        prism_archive = ROOT / 'sources/helia-pre-prism'
        checks.append((prism_archive / 'HannanehClassic.js', 'Lantern component changed'))
        checks.extend((prism_archive / name, 'live Helia renderer') for name in ['HeliaAirPose.js', 'HeliaTurnaround.js'])
        light = manifest.with_name('classic-lantern-light.json')
        checks.append((light, 'Classic lantern light revision changed'))
        checks.append((ROOT / 'resources/js/ui/PlayerPortrait.js', 'invalid Classic lantern light revision'))
        checks.append((ROOT / 'resources/js/game/rendering2d/ClassicHairLight.js', 'Lantern component changed'))
        light_archive = ROOT / 'sources/helia-pre-lantern-light'
        checks.append((light_archive / 'HannanehClassic.js', 'Lantern component changed'))
        checks.extend((light_archive / name, 'live Helia renderer') for name in ['HeliaNocturne.js', 'HeliaTurnaround.js'])
        for key in read_json(travel)['runtime']:
            checks.append((ROOT / 'resources/js/game/rendering2d' / f'Helia{key}.js', 'live Helia renderer'))
            if key not in ('JointFit', 'Travel'):
                checks.append((ROOT / 'sources/helia-pre-travel-338' / f'Helia{key}.js', 'live Helia renderer'))
        checks.extend((ROOT / 'resources/js/game' / (k + '.js'), 'live Helia renderer')
                      for k in read_json(travel)['related'])
        previous = ROOT / 'sources/helia-pre-trails-337'
        checks.append((trails, 'Helia trails 3.37 revision changed'))
        checks.append((previous / 'ClassicDetails.js', 'archived Lantern component'))
        for key in read_json(trails)['runtime']:
            checks.append((previous / f'Helia{key}.js', 'live Helia renderer'))
            checks.append((ROOT / 'resources/js/game/rendering2d' / f'Helia{key}.js', 'live Helia renderer'))
        checks.extend((ROOT / 'sources/helia-pre-performance-335' / f'Helia{k}.js', 'live Helia renderer')
                      for k in ['Flight', 'AirPose', 'Nocturne', 'Turnaround'])
        checks.extend((ROOT / 'resources/js/game/rendering2d' / f'Helia{k}.js', 'live Helia renderer')
                      for k in read_json(acting)['runtime'])
        checks.append((ROOT / 'resources/js/game/characters/motion/WorldLocomotion.js', 'live Helia renderer'))
        checks.append((stride, 'Helia stride revision changed'))
        checks.append((ROOT / 'sources/helia-pre-stride/HeliaTurnaround.js', 'previous Helia continuity turnaround changed'))
        checks.append((continuity, 'Helia continuity revision changed'))
        checks.append((ROOT / 'sources/helia-pre-continuity/HeliaTurnaround.js', 'previous Lantern turnaround changed'))
        checks.extend((ROOT / 'resources/js/game/rendering2d' / f'Helia{k}.js', 'live Helia renderer')
                      for k in read_json(continuity)['runtime'].keys() | read_json(stride)['runtime'].keys())
        checks.extend((ROOT / 'sources/helia-pre-ground' / f'Helia{k}.js', 'previous Helia flight renderer')
                      for k in read_json(ground)['runtime'])
        checks.extend((ROOT / 'resources/js/game/rendering2d' / f'Helia{k}.js', 'live Helia renderer')
                      for k in read_json(flight)['runtime'])
        checks.extend((ROOT / 'sources/helia-pre-lantern' / f'Helia{k}.js', 'previous Helia performance renderer')
                      for k in read_json(manifest)['runtime'])
        checks.extend((ROOT / 'resources/js/game' / (k + '.js'), 'Lantern component changed')
                      for k in read_json(manifest)['related'])
        for path, message in checks:
            def changed(probe):
                return '0' * 64 if probe == path else hashlib.sha256(probe.read_bytes()).hexdigest()
            with self.subTest(path=path), patch('approved_helia.digest', side_effect=changed):
                with self.assertRaisesRegex(ValueError, message):
                    verify_approved(ROOT, policy)

    def test_approved_and_live_renderers_are_pinned_separately(self):
        files = read_json(ROOT / APPROVAL)['files']
        policy = read_json(POLICY_PATH)
        for key in ('Contours', 'Nocturne', 'Turnaround', 'WorldPose'):
            approved = ROOT / files[key]['path']
            live = ROOT / 'resources/js/game/rendering2d' / approved.name
            previous = ROOT / 'sources/helia-v3181' / approved.name
            self.assertEqual(approved.parent, ROOT / 'sources/helia-v3184')
            for target, message in ((live, 'live Helia renderer'), (approved, 'approved Helia file'),
                                    (previous, 'previously approved Helia file')):
                def changed(path):
                    return 'f' * 64 if path == target else hashlib.sha256(path.read_bytes()).hexdigest()

                with self.subTest(path=target), patch('approved_helia.digest', side_effect=changed):
                    with self.assertRaisesRegex(ValueError, message):
                        verify_approved(ROOT, policy)

    def test_no_silent_repin_or_motion_downgrade(self):
        for key, field, value in (('approvedCharacterReference', 'sha256', 'f' * 64),
                                  ('approvedCharacterReference', 'version', '3.18.1'),
                                  ('spriteReference', 'version', '3.18.4'),
                                  ('spriteReference', 'sha256', APPROVAL_SHA),
                                  ('ownerProductAcceptance', 'records', []),
                                  ('worldLocomotion', 'contacts', [0, 15])):
            policy = read_json(POLICY_PATH)
            policy[key][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                verify_approved(ROOT, policy)

    def test_all_character_master_prompts_point_to_the_approved_release(self):
        prompts = list((ROOT / 'docs').rglob('*MASTER-PROMPT.md'))
        self.assertGreaterEqual(len(prompts), 2)
        for path in prompts:
            with self.subTest(path=path):
                text = path.read_text(encoding='utf8')
                self.assertIn('cqa-01/' + Path(APPROVAL).name, text)
                self.assertIn('cqa-01/' + Path(SPRITE).name, text)
                self.assertIn('cqa-01/' + STANDARD.name, text)
                self.assertIn('SHEET-TO-GAME.fa.md', text)
                self.assertNotIn('helia-3.18.1.json', text)

    def test_renderer_revision_in_all_three_browser_layouts(self):
        decision = read_json(ROOT / APPROVAL)
        report = read_json(ROOT / decision['files']['routes']['path'])
        self.assertEqual(report['version'], decision['version'])
        for layout in ('desktop', 'normal', 'saveData'):
            variant = 'lite' if layout == 'saveData' else 'detail'
            with self.subTest(layout=layout):
                sample = report[layout]
                self.assertEqual(sample['variant'], variant)
                self.assertEqual(sample['saveData'], layout == 'saveData')
                self.assertEqual(sample['sheet'], 960)
                atlas = read_json(reference.PRACTICE / f'helia-atlas-v16-{variant}.json')
                check_route(sample, atlas['animations'])

    def test_either_network_requires_every_gait_and_same_heading_stops(self):
        animations = read_json(reference.PRACTICE / 'helia-atlas-v16-lite.json')['animations']
        for index, field, value in ((1, 3, 'w'), (1, 4, 'run'), (1, 6, 30), (0, 5, 'unrelated-pose')):
            log = read_json(ROOT / 'docs/helia-turnaround/mobile/after.json')
            log['log'][index][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                check_route(log, animations)
        log = read_json(ROOT / 'docs/helia-turnaround/mobile/normal.json')
        log['log'][-2:] = log['log'][:2]
        with self.assertRaises(ValueError):
            check_route(log, animations)

    def test_overlay_practice_and_removed_review_are_design_changes(self):
        paths = ['demian/public/assets/classic/rose/17.0/portrait.webp',
                 'playable/assets/classic/kiana/17.0/turnaround.webp',
                 'demian/public/assets/starlight/rez/16.19/world/turnaround.webp',
                 'demian/public/assets/lobby/negar/portrait.webp',
                 'demian/public/assets/characters/arsal/special.webp',
                 'demian/public/assets/characters/legacy/source-v15/unused.webp',
                 'demian/resources/game/zohre-practice.json',
                 f'demian/{REVIEWS}/mojtaba/review.json', 'demian/public/assets/lobby/open-world.webp']
        expected = {'rez', 'negar', 'arsal', 'zohre', 'mojtaba', 'rose', 'kiana'}
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(sheet_targets(Path(tmp), paths, expected | {'legacy'}), expected)


class RetiredCharacterTest(unittest.TestCase):
    def test_only_whole_retired_output_is_excluded_from_sheet_reviews(self):
        from enforce_character_generation import review_paths
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / 'assets/characters'
            folder.mkdir(parents=True)
            active = [{'slug': 'helia'}]
            (root / 'characters.json').write_text(json.dumps({'data': active}))
            manifest = folder / 'character-manifest-v4.json'
            manifest.write_text(json.dumps({'characters': active}))
            removed = 'playable/assets/characters/rose/portrait.webp'
            jump = 'playable/assets/combat/directional-jump-v1/rose/right.webp'
            public = 'demian/public/assets/characters/rose/portrait.webp'
            retained = 'playable/assets/characters/helia/portrait.webp'
            changed = 'playable/assets/characters/rose/new.webp'
            paths = [removed, jump, public, retained, changed]
            deleted = {removed, jump, public, retained}
            self.assertEqual(review_paths(root, paths, deleted), [public, retained, changed])
            (folder / 'rose').mkdir()
            self.assertEqual(review_paths(root, paths, deleted), paths)
            manifest.write_text(json.dumps({'characters': []}))
            with self.assertRaises(ValueError):
                review_paths(root, paths, deleted)


class CharacterSheetReviewTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.policy = read_json(POLICY_PATH)
        self.decision = read_json(ROOT / APPROVAL)
        self.folder = self.root / REVIEWS / 'rez'
        self.folder.mkdir(parents=True)
        sources = self.root / 'sources/rez'
        sources.mkdir(parents=True)
        self.seal = read_json(ROOT / self.policy['acceptanceDirectory'] / 'rez.json')
        for pin in [*self.seal['identity'].values(), self.decision['files']['motion'],
                    self.decision['files']['presentationIndex']]:
            path = self.root / pin['path']
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / pin['path'], path)
        self.sheet = 'sources/rez/sheet.webp'
        shutil.copyfile(ROOT / 'sources/rez/runner-west.webp', self.root / self.sheet)
        shutil.copyfile(ROOT / 'sources/rez/runner-east.webp', self.folder / 'comparison.webp')
        self.pack = ROOT / 'public/assets/characters/rez'
        art = draft(self.root, 'rez', self.seal, self.sheet, [])['artSha256']
        for mode, name in [('normal', 'normal'), ('save-data', 'after')]:
            report = read_json(ROOT / f'docs/helia-turnaround/mobile/{name}.json')
            profile = 'mobile' if mode == 'normal' else 'lite'
            clips = read_json(self.pack / f'rez-atlas-v16-{profile}.json')['animations']
            for sample in report['log']:
                sample[5] = clips[sample[4]]['framesByDirection'][sample[3]][0]
            report.update(character='rez', artRevision=self.seal['artRevision'], artSha256=art,
                          mode=mode, profile=profile, saveData=mode == 'save-data',
                          imageRevision=self.seal['profiles'][profile]['imageSha256'])
            (self.folder / f'{mode}.json').write_text(json.dumps(report))
        self.review = draft(self.root, 'rez', self.seal, self.sheet, [])

    def verify(self):
        (self.folder / 'review.json').write_text(json.dumps(self.review))
        verify_sheet(self.root, 'rez', self.policy, self.decision, self.seal, self.pack)

    def test_draft_is_unsigned_and_completed_evidence_is_rechecked(self):
        self.assertEqual(self.review['referenceSha256'], APPROVAL_SHA)
        self.assertEqual(self.review['technicalReferenceSha256'], STANDARD_SHA)
        for field in ('ownerApprovalTransferred', 'independentReview', 'physicalDeviceMeasured', 'productionAuthorization'):
            self.assertIs(self.review[field], False)
        with self.assertRaisesRegex(ValueError, 'reviewer'):
            self.verify()
        self.review.update(reviewer='test fixture', observations={k: 'tested ' + k for k in OBSERVATIONS})
        self.verify()
        self.assertEqual(sheet_targets(self.root, [], set()), {'rez'})
        (self.folder / 'save-data.json').write_text('{}')
        with self.assertRaisesRegex(ValueError, 'evidence mismatch'):
            self.verify()

    def test_texture_from_another_mode_or_duplicated_network_capture_is_rejected(self):
        from audit_playable_human_animation import digest
        path = self.folder / 'save-data.json'
        route = read_json(path)
        for field, value in [('saveData', False), ('imageRevision', self.seal['profiles']['mobile']['imageSha256'])]:
            path.write_text(json.dumps({**route, field: value}))
            self.review['evidence'][path.name] = digest(path)
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'mode or rendered texture'):
                self.verify()

    def test_missing_hand_and_joint_observations_block_a_new_sheet_or_redesign(self):
        self.review.update(reviewer='test fixture', observations={k: 'tested ' + k for k in OBSERVATIONS})
        for key in ('northArmsAndJoints', 'southArmsAndJoints', 'handScaleAndWrist', 'strideAndJointContinuity',
                    'materialsAndLighting', 'combatTiming', 'textureAndFrameBudget'):
            value = self.review['observations'].pop(key)
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key):
                self.verify()
            self.review['observations'][key] = value

    def test_other_classic_art_and_archived_portraits_are_not_new_source_sheets(self):
        for name in ['public/assets/characters/arsal/source-v14/reference.jpg',
                     'public/assets/classic/helia/17.0/turnaround.webp', 'sources/helia-v17/views.webp']:
            donor = self.root / name
            donor.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, donor)
            shutil.copyfile(donor, self.root / self.sheet)
            self.review = draft(self.root, 'rez', self.seal, self.sheet, [])
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'belongs to Helia'):
                self.verify()

    def test_copied_sheet_and_other_character_directory_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'sources/rez'):
            own_source(ROOT, 'rez', 'sources/helia-v1615/helia.webp')
        shutil.copyfile(ROOT / self.decision['files']['sheet']['path'], self.root / self.sheet)
        self.review = draft(self.root, 'rez', self.seal, self.sheet, [])
        with self.assertRaisesRegex(ValueError, 'belongs to Helia'):
            self.verify()

    def test_supplemental_angle_must_match_the_reviewed_build(self):
        self.review = draft(self.root, 'rez', self.seal, self.sheet,
                            [('nw', self.seal['identity']['turnaround']['path'])])
        self.assertEqual(self.review['views']['nw'], self.seal['identity']['turnaround'])
        with self.assertRaisesRegex(ValueError, 'different build or mode'):
            self.verify()

    def test_sheet_tampering_and_missing_view_do_not_pass(self):
        del self.review['views']['nw']
        with self.assertRaisesRegex(ValueError, 'all eight'):
            self.verify()
        self.review['views']['nw'] = 'sheet'
        self.review['sheet']['sha256'] = 'a' * 64
        with self.assertRaisesRegex(ValueError, 'sheet source'):
            self.verify()

    def test_legacy_or_transferred_receipt_cannot_cover_new_art(self):
        for key, value in [('character', 'negar'), ('artRevision', '16.999'), ('referenceSha256', '0' * 64),
                           ('spriteReferenceSha256', APPROVAL_SHA), ('technicalReferenceSha256', SPRITE_SHA),
                           ('ownerApprovalTransferred', True), ('productionAuthorization', True)]:
            self.review = draft(self.root, 'rez', self.seal, self.sheet, [])
            self.review[key] = value
            with self.subTest(field=key), self.assertRaisesRegex(ValueError, 'does not match'):
                self.verify()
        self.review = draft(self.root, 'rez', self.seal, self.sheet, [])
        portrait = self.root / 'public/assets/lobby/rez/portrait.webp'
        portrait.parent.mkdir(parents=True)
        shutil.copyfile(self.root / self.sheet, portrait)
        with self.assertRaisesRegex(ValueError, 'does not match'):
            self.verify()


class CharacterGenerationGateTest(unittest.TestCase):
    def setUp(self):
        self.old = {'slug': 'legacy', 'packVersion': 14}
        self.policy = {'legacyRegistry': {'legacy': signature(self.old)}, 'reference': {},
                       'requiredAcceptance': ['androidPhysical']}
    def test_unchanged_legacy_is_not_certified(self):
        self.assertEqual(affected({'legacy': self.old}, {'legacy': self.old}, ['README.md'], self.policy, set()), set())
    def test_new_and_rebuilt_registrations(self):
        new = {'slug': 'new', 'packVersion': 16}
        self.assertEqual(affected({'legacy': self.old, 'new': new}, {'legacy': self.old}, [], self.policy, set()), {'new'})
        changed = {**self.old, 'packVersion': 16}
        self.assertEqual(affected({'legacy': changed}, {'legacy': self.old}, [], self.policy, set()), {'legacy'})
    def test_asset_change_requires_migration(self):
        self.assertEqual(affected({'legacy': self.old}, {'legacy': self.old},
            ['demian/public/assets/characters/legacy/legacy-atlas-v14-mobile.json'], self.policy, set()), {'legacy'})
    def test_fully_removed_packs_do_not_require_a_live_seal(self):
        path = 'demian/public/assets/characters/legacy/legacy-atlas-v14-mobile.json'
        self.assertEqual(affected({}, {'legacy': self.old}, [path], self.policy, set()), set())
        self.assertEqual(affected({}, {'legacy': self.old}, [path], self.policy, {'legacy'}), {'legacy'})

    def test_no_approval_without_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                check_acceptance(Path(tmp), {'status': 'accepted', 'reference': {}}, self.policy, {})
            with self.assertRaises(ValueError):
                checked_path(Path(tmp), '../outside')
    def test_emulation_cannot_be_physical_acceptance(self):
        with tempfile.TemporaryDirectory() as tmp:
            import hashlib
            p=Path(tmp)/'evidence.json'; p.write_text('{}')
            row={'status':'PASS','reviewer':'reviewer','sourceCommit':'a'*40,'releaseId':'b'*16,
                 'evidence':'evidence.json','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),
                 'physical':False,'model':'emulator','os':'Android','browser':'Chromium'}
            record={'status':'accepted','reference':{},'sourceCommit':'a'*40,'releaseId':'b'*16,
                    'profiles':{},'gates':{'androidPhysical':row}}
            with self.assertRaisesRegex(ValueError, 'physical device'):
                check_acceptance(Path(tmp),record,self.policy,{})

    def test_owner_activation_is_pinned_to_negar_and_the_existing_seal(self):
        policy = read_json(POLICY_PATH)
        path = ROOT / policy['acceptanceDirectory'] / 'negar.json'
        seal = read_json(path)
        self.assertTrue(check_owner_activation(ROOT, path, seal, policy))
        self.assertFalse(check_owner_activation(ROOT, path, {**seal, 'character': 'hannaneh'}, policy))
        with self.assertRaisesRegex(ValueError, 'exact reviewed pack'):
            check_owner_activation(ROOT, path, {**seal, 'artRevision': '16.1'}, policy)
        with tempfile.TemporaryDirectory() as tmp:
            changed_path = Path(tmp) / 'negar.json'
            changed_path.write_bytes(path.read_bytes() + b'\n')
            with self.assertRaisesRegex(ValueError, 'exact reviewed pack'):
                check_owner_activation(ROOT, changed_path, seal, policy)


class SceneEvidenceTest(unittest.TestCase):
    def fixture(self):
        audit = {'runtime': {'atlasSha256': 'a'*64, 'imageSha256': 'b'*64,
                             'frames': {'walk': {'s': {'exposures': 4}}}}}
        samples = [{'frameIndex': i, 'normalizedRenderScale': [1, 1],
                    'contact': {'foot': 'left' if i < 2 else 'right',
                                'segment': 'first' if i < 2 else 'second',
                                'world': [1 if i < 2 else 2, 0]}} for i in range(4)]
        report = {'sourceCommit': 'c'*40, 'releaseId': 'd'*16,
                  'coordinateSpace': 'camera-compensated-world', 'maxNormalizedFootDrift': .01,
                  'profiles': {'runtime': {'atlasSha256': 'a'*64, 'imageSha256': 'b'*64,
                                           'neutralBodyHeightWorld': 1,
                                           'routes': {'walk': {'s': samples}}}}}
        return audit, report, samples
    def check(self, audit, report):
        from validate_character_scene_evidence import validate_scene_evidence
        validate_scene_evidence(report, 'c'*40, 'd'*16, audit)
    def test_complete_stationary_contact(self):
        audit, report, _ = self.fixture()
        self.check(audit, report)
    def test_scale_drift(self):
        audit, report, samples = self.fixture()
        samples[1]['normalizedRenderScale'][0] = 1.01
        with self.assertRaisesRegex(ValueError, 'body scale'):
            self.check(audit, report)
    def test_planted_foot_drift(self):
        audit, report, samples = self.fixture()
        samples[1]['contact']['world'][0] += .02
        with self.assertRaisesRegex(ValueError, 'planted-foot drift'):
            self.check(audit, report)
    def test_missing_exposure(self):
        audit, report, samples = self.fixture()
        samples.pop()
        with self.assertRaisesRegex(ValueError, 'every displayed frame'):
            self.check(audit, report)
    def test_missing_support_foot(self):
        audit, report, samples = self.fixture()
        samples[2]['contact'] = None
        with self.assertRaisesRegex(ValueError, 'both support feet'):
            self.check(audit, report)

class ZohreCleanSheetTest(unittest.TestCase):
    def test_every_runtime_source_board_is_fresh_and_registered(self):
        from PIL import Image
        from prepare_zohre_v16_clean_sheet import ART, HELIA_ART, PREVIOUS, REVISION
        from build_helia_v16 import digest, read
        layout = read(ART / 'layout.json')
        template = read(HELIA_ART / 'layout.json')
        actions = read(HELIA_ART / 'v16.6.json')['additionalSource']
        old = read(PREVIOUS)
        self.assertEqual(layout['artRevision'], REVISION)
        self.assertNotEqual(layout['referenceSha256'], old['referenceSha256'])
        self.assertEqual(layout['motionReferenceAtlases'], old['motionReferenceAtlases'])
        self.assertEqual(set(layout['sheets']), set(template['sheets']) | {'action-keys-v166'})
        self.assertEqual(len({spec['rawSha256'] for spec in layout['sheets'].values()}), 11)
        self.assertEqual(sum(spec['sourcePoseCount'] for spec in layout['sheets'].values()), 275)
        for name, spec in layout['sheets'].items():
            with self.subTest(board=name):
                expected = actions['sha256'] if name == 'action-keys-v166' else template['sheets'][name]['sha256']
                self.assertEqual(spec['templateSha256'], expected)
                self.assertNotEqual(spec['sha256'], expected)
                self.assertEqual(digest(ART / spec['file']), spec['sha256'])
                self.assertEqual(len(spec['poses']), spec['sourcePoseCount'])
                cols, rows = spec['grid']
                with Image.open(ART / spec['file']) as im:
                    self.assertEqual(im.size, (160 * cols, 160 * rows))
                    for index, registered in enumerate(spec['poses']):
                        col, row = index % cols, index // cols
                        crop = im.crop((160*col,160*row,160*(col+1),160*(row+1))).convert('RGBA')
                        self.assertEqual(set(crop.getchannel('A').get_flattened_data()), {0, 255})
                        self.assertEqual(list(crop.getbbox()), registered['registeredBounds'])
                        self.assertEqual(registered['registeredBounds'][3], registered['templateBounds'][3])


if __name__ == '__main__':
    unittest.main()
