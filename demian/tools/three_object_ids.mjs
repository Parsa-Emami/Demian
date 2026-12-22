const uuidWords = [0, 1, 2, 3].map(i => 'const d' + i + ' = Math.random() * 0xffffffff | 0;').join('\n\t');

export function threeObjectIds() {
    return {
        name: 'demian-three-object-ids',
        enforce: 'pre',
        transform(code, id) {
            const path = id.split('?')[0].replaceAll('\\', '/');
            if (!/\/three\/(?:build\/three\.core|src\/math\/MathUtils)\.js$/.test(path)) return;
            const source = code.replaceAll('\r\n', '\n');
            const start = source.indexOf('function generateUUID() {');
            const end = source.indexOf('\n}', start);
            const words = source.indexOf(uuidWords, start);
            if (start < 0 || words < start || words >= end) {
                throw new Error('Recheck Three.js UUID generation before changing the pinned engine version.');
            }
            const secure = 'const [d0, d1, d2, d3] = globalThis.crypto.getRandomValues(new Uint32Array(4));';
            return source.slice(0, words) + secure + source.slice(words + uuidWords.length);
        },
    };
}
