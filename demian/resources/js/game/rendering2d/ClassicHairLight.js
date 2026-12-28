const helia = {
    s: [
        'M39 61Q47 27 82 18Q54 30 39 61M54 68Q66 39 83 36Q68 43 54 68M28 80Q41 85 61 69Q46 87 28 80M45 95Q37 107 49 117Q33 109 45 95',
        'M124 38Q143 48 141 72Q138 53 124 38M117 65Q131 85 150 82Q129 90 117 65M145 99Q152 108 137 123Q147 109 145 99',
    ],
    se: [
        'M35 55Q48 25 77 19Q54 28 35 55M51 61Q64 41 73 43Q66 45 51 61M35 84Q52 88 64 79Q49 93 35 84',
        'M107 33Q133 38 146 66Q123 41 107 33M110 57Q128 80 159 80Q130 86 110 57M135 91Q152 104 135 121Q147 103 135 91',
    ],
    e: [
        'M34 59Q42 29 77 24Q52 30 34 59M51 50Q68 33 90 33Q68 38 51 50M76 58Q90 78 114 76Q91 84 76 58',
        'M107 28Q137 30 153 67Q133 36 107 28M124 73Q153 92 168 86Q152 97 124 73M136 96Q153 106 133 127Q146 109 136 96',
    ],
    n: [
        'M38 57Q47 25 75 20Q53 30 38 57M52 68Q59 41 73 36Q63 44 52 68M47 75Q42 91 28 94Q36 88 47 75M59 83Q46 101 63 119Q40 108 59 83',
        'M109 19Q144 22 150 61Q139 27 109 19M141 75Q149 88 159 90Q147 93 141 75M98 68Q98 99 115 108Q95 104 98 68',
    ],
    ne: [
        'M40 58Q47 25 85 19Q55 28 40 58M56 52Q63 36 82 34Q70 38 56 52M33 87Q53 83 58 67Q54 88 33 87M54 91Q42 107 61 122Q36 111 54 91',
        'M102 19Q133 17 146 51Q129 22 102 19M104 85Q132 87 145 58Q137 92 104 85M95 77Q93 100 113 108Q94 105 95 77',
    ],
};

const hannaneh = {
    s: [
        'M33 79Q40 29 78 13Q45 33 33 79M28 99Q53 86 59 57Q59 83 28 99M47 99Q29 122 54 131Q36 120 47 99',
        'M109 14Q146 20 154 73Q142 28 109 14M132 61Q140 84 161 95Q138 87 132 61M146 98Q157 119 141 132Q154 117 146 98',
    ],
    se: [
        'M40 65Q48 23 85 16Q53 28 40 65M29 97Q49 83 53 58Q55 85 29 97M47 99Q31 114 51 128Q37 114 47 99',
        'M105 17Q136 12 158 71Q133 22 105 17M112 52Q123 85 152 98Q121 91 112 52M139 92Q159 117 136 126Q154 115 139 92',
    ],
    e: [
        'M43 40Q56 19 75 23Q57 23 43 40M75 26Q85 51 75 78Q82 51 75 26M94 83Q70 102 88 122Q75 104 94 83',
        'M90 13Q128 17 149 64Q122 23 90 13M104 39Q119 76 160 89Q118 82 104 39M123 86Q151 106 129 123Q144 108 123 86',
    ],
    n: [
        'M35 76Q43 24 83 13Q48 28 35 76M50 95Q72 74 67 33Q76 73 50 95M47 88Q22 110 45 122Q28 111 47 88',
        'M104 14Q146 26 153 72Q142 32 104 14M110 51Q110 77 131 93Q108 84 110 51M133 77Q163 104 143 122Q158 103 133 77',
    ],
    ne: [
        'M54 35Q68 10 92 20Q69 14 54 35M76 25Q93 60 65 84Q87 59 76 25M73 87Q55 105 77 126Q59 104 73 87',
        'M106 19Q148 25 157 74Q143 32 106 19M113 48Q134 80 160 90Q130 86 113 48M120 85Q147 106 127 129Q140 106 120 85',
    ],
};

const cache = new Map();

function reflection(ctx, warm, flow) {
    if (!ctx.createLinearGradient) return warm ? '#ffcb88' : '#a69ad9';
    const shift = 11 * flow;
    const light = ctx.createLinearGradient(94, 8 + shift, 112, 138 + shift);
    light.addColorStop(0, warm ? '#ffb56fac' : '#bb99d2bb');
    light.addColorStop(.26, warm ? '#fff1be' : '#eee4ff');
    light.addColorStop(.39, warm ? '#ffca85' : '#bdc8ff');
    light.addColorStop(.61, warm ? '#eb8d628f' : '#9984b195');
    light.addColorStop(1, warm ? '#ffc482e6' : '#85d4ff');
    return light;
}

export function paintHairLight(ctx, slug, view, reversed, flow = 0) {
    const paths = (slug === 'helia' ? helia : slug === 'hannaneh' ? hannaneh : null)?.[view];
    if (!Array.isArray(paths) || typeof Path2D !== 'function') return;
    if (!cache.has(paths)) cache.set(paths, paths.map(d => new Path2D(d)));
    const [left, right] = cache.get(paths);
    ctx.save();
    const drift = Math.max(-1, Math.min(1, flow));
    ctx.globalAlpha *= .43 + .06 * drift;
    ctx.fillStyle = reflection(ctx, true, drift);
    ctx.fill(reversed ? right : left);
    ctx.fillStyle = reflection(ctx, false, drift);
    ctx.fill(reversed ? left : right);
    ctx.restore();
}
