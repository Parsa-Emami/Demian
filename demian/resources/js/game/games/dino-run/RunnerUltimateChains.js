const props = {
    sign: ['swing', 55, 24, 40, 'duck'],
    shutter: ['shutter', 50, 152, 39, 'duck'],
    stride: ['stride', 38, 72, 0, 'run'],
    stack: ['stack', 47, 134, 0, 'double'],
    cart: ['cart', 46, 39, 0, 'jump'],
    drop: ['drop', 38, 42, 0, 'jump'],
    cone: ['traffic-cone', 32, 38, 0, 'jump'],
    crate: ['coffee-crate', 36, 44, 0, 'jump'],
    tray: ['serving-tray', 56, 20, 42, 'duck'],
    pipe: ['pipe', 60, 25, 41, 'duck'],
    awning: ['awning', 56, 29, 151, 'short'],
};
const chain = (recovery, sequence, commands) => ({ recovery, sequence, commands });

export const chains = {
    passage: chain(48, [[0, 'stride'], [16, 'stride']], []),
    release: chain(56, [[0, 'shutter'], [19, 'stride'], [30, 'stride']], [[-10, 11, 'duck']]),
    underpass: chain(60, [[0, 'stride'], [20, 'shutter'], [30, 'tray']], [[11, 42, 'duck']]),
    weave: chain(73, [[0, 'shutter'], [18, 'stride'], [35, 'sign'], [44, 'shutter']],
        [[-10, 10, 'duck'], [28, 54, 'duck']]),
    slalom: chain(82, [[0, 'stride'], [17, 'shutter'], [26, 'sign'], [44, 'stride'], [54, 'stride']],
        [[9, 36, 'duck']]),
    spring: chain(80, [[0, 'shutter'], [27, 'cart'], [38, 'crate']],
        [[-10, 10, 'duck'], [13, 53, 'jump']]),
    plunge: chain(65, [[0, 'drop'], [27, 'shutter'], [37, 'pipe']],
        [[-14, 9, 'jump'], [10, 17, 'down'], [18, 49, 'duck']]),
    squeeze: chain(74, [[0, 'cone'], [27, 'shutter'], [46, 'stride']],
        [[-14, 9, 'jump'], [10, 17, 'down'], [18, 37, 'duck']]),
    switchback: chain(92, [[0, 'shutter'], [27, 'drop'], [54, 'shutter'], [62, 'sign']],
        [[-10, 10, 'duck'], [13, 36, 'jump'], [37, 44, 'down'], [45, 74, 'duck']]),
    vault: chain(73, [[0, 'cone'], [13, 'stack'], [28, 'cart'], [36, 'crate']],
        [[-14, 0, 'jump'], [2, 45, 'jump']]),
    skyline: chain(74, [[0, 'cart'], [10, 'stack'], [19, 'stack'], [29, 'crate'], [36, 'cone']],
        [[-14, 0, 'jump'], [2, 45, 'jump']]),
    airlock: chain(93, [[0, 'cone'], [12, 'stack'], [22, 'stack'], [54, 'shutter'], [64, 'tray']],
        [[-14, 0, 'jump'], [2, 30, 'jump'], [31, 45, 'down'], [46, 76, 'duck']]),
    hop: chain(48, [[0, 'cone'], [1, 'awning'], [9, 'cone'], [10, 'awning']], [[-11, -7, 'jump']]),
    rhythm: chain(85, [[0, 'cone'], [1, 'awning'], [8, 'crate'], [41, 'crate'], [42, 'awning'], [50, 'cone']],
        [[-11, -7, 'jump'], [30, 34, 'jump']]),
    cascade: chain(66, [[0, 'shutter'], [9, 'tray'], [18, 'sign'], [27, 'pipe'], [36, 'shutter']],
        [[-12, 49, 'duck']]),
    volley: chain(53, [[0, 'cart'], [6, 'crate'], [12, 'drop'], [18, 'cone']], [[-13, 27, 'jump']]),
};

export function buildChain(encounter, course, distance) {
    for (const [offset, item] of course.sequence) {
        const [appearance, w, h, y, response] = props[item];
        const anchor = encounter.anchor + offset;
        const hazard = { appearance, anchor, x: distance(anchor), y, w, h, response };
        encounter.hazards.push(hazard);
        if (course === chains.hop || course === chains.rhythm) hazard.response = 'short';
        if (item === 'stack') encounter.hazards[0].response = 'double';
    }
    const heights = { short: 80, jump: 94, double: 158, duck: 14, run: 42 };
    for (const [index, hazard] of encounter.hazards.entries()) {
        const y = index === 0 && hazard.response === 'double' ? 103 : heights[hazard.response];
        if (hazard.appearance === 'awning') continue;
        encounter.pickups.push({ x: hazard.x + 12, y, w: 12, h: 16, value: index === 2 ? 50 : 25, collected: false });
    }
    return encounter;
}

export function chainInput(course, time) {
    for (const [start, end, action] of course.commands) {
        if (time < start || time > end) continue;
        if (action === 'duck') return { duck: true };
        if (action === 'down') return { fastFall: true };
        return { jump: time === start, jumpHeld: true };
    }
    return {};
}
