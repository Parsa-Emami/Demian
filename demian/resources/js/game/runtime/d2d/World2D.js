const mix = (a, b, t) => a + (b - a) * t;
const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;

export function groundPose(x, z, height) {
    return { x: finite(x), z: finite(z), jumpHeight: Math.max(0, finite(height)) };
}

export function interpolatePose(previous, current, alpha) {
    if (!previous || Math.hypot(current.x - previous.x, current.z - previous.z) > 4) return current;
    const t = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
    return {
        x: mix(previous.x, current.x, t),
        z: mix(previous.z, current.z, t),
        jumpHeight: mix(previous.jumpHeight, current.jumpHeight, t),
    };
}

export function project(camera, world) {
    const x = camera.viewportWidth / 2 + (finite(world?.x) - camera.position.x) * camera.pixelsPerUnit;
    const y = camera.playfieldCenterY + (finite(world?.z) - camera.position.z) * camera.pixelsPerUnit;
    return camera.pixelSnap ? { x: Math.round(x), y: Math.round(y) } : { x, y };
}

export function unproject(camera, screen) {
    return {
        x: camera.position.x + (finite(screen?.x) - camera.viewportWidth / 2) / camera.pixelsPerUnit,
        z: camera.position.z + (finite(screen?.y) - camera.playfieldCenterY) / camera.pixelsPerUnit,
    };
}
