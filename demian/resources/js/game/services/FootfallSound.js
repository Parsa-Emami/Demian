const surfaces = new Map([
    ['walk', [.105, 148, .060, .038]],
    ['run', [.116, 128, .087, .055]],
    ['sprint', [.125, 115, .105, .078]],
    ['launch', [.135, 192, .042, .092]],
    ['land', [.206, 93, .165, .098]],
]);

export function footfallBuffer(context, kind, variant) {
    const shape = surfaces.get(kind);
    if (!shape) return null;
    const [duration, pitch, body, cloth] = shape;
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    let seed = 7949 + variant * 109;
    let low = 0, mid = 0, phase = 0;
    const bass = 1 - Math.exp(-2 * Math.PI * 320 / rate);
    const treble = 1 - Math.exp(-2 * Math.PI * 2900 / rate);
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate, f = t / duration;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1;
        low += bass * (noise - low);
        mid += treble * (noise - mid);
        phase += 2 * Math.PI * pitch * (1 + variant * .027 + .7 * Math.exp(-t * 76)) / rate;
        const impact = Math.sin(phase) * Math.exp(-6 * f);
        const scuff = (mid - low) * (Math.exp(-12 * f) + .52 * Math.exp(-Math.abs(f - .21) * 15));
        samples[i] = Math.min(1, t * 850, (1 - f) * 12) * (body * impact + cloth * scuff);
    }
    return buffer;
}
