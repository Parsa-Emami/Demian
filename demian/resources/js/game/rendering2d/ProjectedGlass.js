const amber = [[255, 222, 145], [255, 160, 103], [103, 226, 209], [255, 248, 203]];
const moon = [[131, 203, 255], [172, 142, 247], [82, 231, 218], [216, 248, 255]];
const distanceToBar = x => Math.abs(x - Math.round(x));

const panes = {
    lantern(x, y, radius) {
        const spoke = Math.cos(8 * Math.atan2(y, x));
        if (radius < .22) return 3;
        if (radius < .29 || radius > .69 + .18 * spoke) return -1;
        return spoke > .2 ? 0 : 1;
    },
    salon(x, y, radius) {
        if (Math.abs(radius - .64) < .045) return -1;
        const u = (x + y) * 2.45 + .5;
        const v = (x - y) * 2.45 + .5;
        if (Math.min(distanceToBar(u), distanceToBar(v)) < .082) return -1;
        return (Math.floor(u) + 2 * Math.floor(v)) & 3;
    },
    conservatory(x, y) {
        const stem = x - .24 * y;
        const tip = Math.abs(stem);
        const leaf = distanceToBar(1.7 * y + 1.15 * tip);
        if (tip < .04 || tip > .71 || leaf > 1.92 * tip * (.71 - tip)) return -1;
        return stem > 0 ? 2 : 0;
    },
    patisserie(x, y, radius) {
        const petal = Math.cos(10 * Math.atan2(y, x));
        if (radius < .23) return 3;
        if (radius < .33 || radius > .73 + .105 * petal) return -1;
        return petal > 0 ? 1 : 0;
    },
    terrace(x, y) {
        const arch = distanceToBar(2.45 * x);
        if (arch > .41 || y < -.13 - .63 * Math.sqrt(1 - (arch / .41) ** 2)) return -1;
        return arch > .32 ? 3 : 0;
    },
    harbor(x, y) {
        const ripple = 5 * y + .33 * Math.sin(x * 9 + 3 * y);
        if (distanceToBar(ripple) > .27 || Math.abs(x + y * .21) < .055) return -1;
        return Math.round(ripple) % 3 ? 0 : 3;
    },
    awning(x, y) {
        const stripe = 3.65 * x;
        if (distanceToBar(stripe) > .42 || y > .48 + .23 * Math.cos(stripe * Math.PI * 2)) return -1;
        return Math.round(stripe) & 1;
    },
    circuit(x, y) {
        const corner = Math.abs(x) + .55 * Math.abs(y);
        if (distanceToBar(corner * 3) < .105 || Math.abs(y) < .07) return -1;
        return corner < .32 ? 3 : corner < .66 ? 0 : 2;
    },
};

export function glassMask(motif, night) {
    if (!Object.hasOwn(panes, motif)) return null;
    const pane = panes[motif];
    const palette = night ? moon : amber;
    return (out, i, u, v) => {
        const y = 2 * v - 1;
        const x = (2 * u - 1) / (.86 + .12 * y);
        const radius = Math.hypot(x, y);
        if (radius >= .96) return;
        const index = pane(x, y, radius);
        if (index < 0) return;
        const color = palette[index];
        const fade = Math.min(1, (.96 - radius) * 3.1);
        const grain = .9 + .1 * Math.sin(i * 12.31);
        out[i] = color[0];
        out[i + 1] = color[1];
        out[i + 2] = color[2];
        out[i + 3] = 192 * grain * fade * (.88 - .32 * y);
    };
}
