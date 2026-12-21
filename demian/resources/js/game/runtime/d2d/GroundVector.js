export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => (1 - t) * a + t * b;

export class GroundVector {
    constructor(x = 0, z = 0) {
        this.x = x;
        this.z = z;
    }

    set(x, z) {
        this.x = x;
        this.z = z;
        return this;
    }

    copy(point) { return this.set(point.x, point.z); }
    clone() { return new GroundVector(this.x, this.z); }
    add(point) { return this.set(this.x + point.x, this.z + point.z); }
    sub(point) { return this.set(this.x - point.x, this.z - point.z); }
    multiplyScalar(k) { return this.set(this.x * k, this.z * k); }
    dot(point) { return this.x * point.x + this.z * point.z; }
    lengthSq() { return this.dot(this); }
    length() { return Math.sqrt(this.lengthSq()); }
    normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }

    distanceTo(point) {
        const x = this.x - point.x;
        const z = this.z - point.z;
        return Math.sqrt(x * x + z * z);
    }

    lerp(point, t) {
        return this.set(this.x + (point.x - this.x) * t, this.z + (point.z - this.z) * t);
    }
}
