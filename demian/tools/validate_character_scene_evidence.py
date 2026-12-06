"""Validate captured renderer geometry, not artistic quality or self-reported PASS flags.

Evidence must be captured from an actual build with camera/physics normalization.
This module is a verifier; it is not a scene recorder.
"""
import math


def finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def validate_scene_evidence(report, source_commit, release_id, audited):
    if report.get('sourceCommit') != source_commit or report.get('releaseId') != release_id:
        raise ValueError('scene evidence belongs to a different build')
    if report.get('coordinateSpace') != 'camera-compensated-world':
        raise ValueError('camera-compensated world measurements required')
    # Proposed maximum normalized foot drift: 1% of the neutral body height.
    # Renderer scale must remain uniform, with only floating-point tolerance.
    drift_limit = report.get('maxNormalizedFootDrift')
    if not finite(drift_limit) or not 0 <= drift_limit <= .01:
        raise ValueError('reviewed foot drift tolerance must be at most 1% of neutral height')
    profiles = report.get('profiles', {})
    if set(profiles) != set(audited):
        raise ValueError('scene evidence must cover all seven profiles')
    for profile, audit in audited.items():
        row = profiles[profile]
        if row.get('atlasSha256') != audit['atlasSha256'] or row.get('imageSha256') != audit['imageSha256']:
            raise ValueError(f'{profile}: scene capture atlas seal mismatch')
        height = row.get('neutralBodyHeightWorld')
        if not finite(height) or height <= 0:
            raise ValueError(f'{profile}: positive neutral body height required')
        routes = row.get('routes', {})
        if set(routes) != set(audit['frames']):
            raise ValueError(f'{profile}: missing motion clips')
        for clip, directions in audit['frames'].items():
            if set(routes[clip]) != set(directions):
                raise ValueError(f'{profile}/{clip}: missing directions')
            for direction, counts in directions.items():
                label = f'{profile}/{clip}/{direction}'
                samples = routes[clip][direction]
                if not isinstance(samples, list) or len(samples) != counts['exposures']:
                    raise ValueError(f'{label}: every displayed frame exposure must be measured')
                contact_groups = {}
                for index, sample in enumerate(samples):
                    if sample.get('frameIndex') != index:
                        raise ValueError(f'{label}: frame index mismatch')
                    scale = sample.get('normalizedRenderScale')
                    if (not isinstance(scale, list) or len(scale) != 2
                            or any(not finite(v) or abs(v - 1) > 1e-6 for v in scale)):
                        raise ValueError(f'{label}: nonuniform or changing renderer body scale')
                    contact = sample.get('contact')
                    if contact is None:
                        continue
                    foot, segment, point = contact.get('foot'), contact.get('segment'), contact.get('world')
                    if (foot not in ('left', 'right') or not isinstance(segment, str) or not segment
                            or not isinstance(point, list) or len(point) != 2 or not all(finite(v) for v in point)):
                        raise ValueError(f'{label}: invalid planted-foot measurement')
                    contact_groups.setdefault((foot, segment), []).append((index, point))
                measured_feet = set()
                for (foot, _), points in contact_groups.items():
                    if len(points) < 2:
                        continue
                    if any(b[0] != a[0] + 1 for a, b in zip(points, points[1:])):
                        raise ValueError(f'{label}: contact segment must be contiguous')
                    measured_feet.add(foot)
                    # Maximum pairwise drift catches oscillation and drift away
                    # from the first sample in opposite directions.
                    drift = max(math.dist(a[1], b[1]) for a in points for b in points) / height
                    if drift > drift_limit + 1e-12:
                        raise ValueError(f'{label}: {foot} planted-foot drift {drift:.6f}')
                if clip in ('walk', 'run', 'sprint') and measured_feet != {'left', 'right'}:
                    raise ValueError(f'{label}: both support feet require measured contact segments')
