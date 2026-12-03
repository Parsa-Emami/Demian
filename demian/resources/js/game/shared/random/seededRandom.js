export default function seededRandom(seed = 1) {
    let value = Number(seed) >>> 0;
    return () => {
        value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
        return value / 4294967296;
    };
}
