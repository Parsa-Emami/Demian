import { joints } from './HeliaRig.js';

function design(chin, radius, build, leg, hair, cut, length, shirt, pants, extras) {
    return { chin, radius, build, leg, hair, cut, length, shirt, pants, ...extras };
}

const ink = 0x221d25, brown = 0x4c3028, charcoal = 0x353039, coal = 0x201c20;
const looks = {
    ainaz: design(143,56,.98,1.08,0x563325,'part',224,0xecd5b4,0xf2dcbc,{ cuff:true, gold:true, sole:0xd9ba94 }),
    amin: design(158,65,1.49,1.12,coal,'crop',101,0x08968d,0x2d303a,{ tee:true, watch:true, skin:0xe79560, stubble:true }),
    amirreza: design(155,57,1.17,.98,0x251d1a,'curls',98,0x204486,0x1e222b,{ wings:'ivory', watch:true, skin:0xefad66, stubble:true, sole:0xdbc2a6 }),
    arsal: design(151,61,1.08,1.03,0x2a2523,'comb',104,0x343032,0x2a272b,{ tie:true, moustache:true }),
    dandelox: design(148,52,.97,.72,brown,'updo',133,0x302124,0x211c22,{ dress:367, jacket:true }),
    darya: design(117,46,.95,1.04,0x472d25,'waves',175,0x20202f,0x383133,{ tee:true, sole:0xe4c6a9 }),
    elaheh: design(156,58,1.01,.99,brown,'curls',142,ink,0x50495e,{ collar:true, rip:true, belt:true, sole:0xe0d4c7 }),
    hanna: design(139,53,1.02,.76,0x492c21,'waves',237,0x21222d,0x1c1b22,{ dress:357, bag:true, frames:0x21191c }),
    hannaneh: design(118,42,1.02,.72,0x301f1f,'bob',126,0x292227,0x373036,{ chunky:true, collar:true, streak:true, boots:true }),
    hossein: design(165,61,1.30,1.08,0x282225,'comb',94,0x333444,0x272731,{ frames:0xbe9665, belt:true, beard:true, skin:0xe99259 }),
    iman: design(162,61,1.43,1.11,coal,'crop',104,0x343339,0x222127,{ tee:true, beard:true, watch:true, skin:0xea9a60 }),
    kiana: design(135,51,.93,.91,0x311e2c,'part',294,0x2c212a,0x281e28,{ hoodie:true }),
    marjan: design(142,51,1.16,1.13,0x533427,'waves',191,0x38312e,0x473d35,{ cuff:true, buttons:true, sole:0xe0c7a6 }),
    mobina: design(152,56,1.05,1.09,0x9d1c30,'curls',141,0x2c2629,0x2c2327,{ tee:true, sole:0xede0c7 }),
    mohana: design(157,57,.95,.94,0x602f20,'waves',231,0x282742,0x38292e,{ tee:true, frames:0xc01834, watch:true, sole:0xead8c1 }),
    mojtaba: design(123,44,1.05,.84,0x19151a,'curls',94,0x1e1e25,0x1d1b20,{ frames:0x15141a, wings:'ember', beard:true, watch:true, skin:0xeaa561, sole:0x968675 }),
    mori: design(154,58,1.10,.91,0x382421,'curls',96,0x35477e,0x303c53,{ frames:0x1c1720, collar:true, sole:0xe0cdb3 }),
    negar: design(127,47,.90,1.06,0x48251e,'bob',128,0xf3bd25,0x282126,{ tee:true, watch:true, jacket:true, band:true, gold:true, sole:0xe6c9a9 }),
    rez: design(110,40,1.13,.91,0x382019,'curls',105,0x31282b,0x74503a,{ chunky:true, cargo:true, moustache:true, sole:0xead6c1 }),
    sadro: design(159,62,1.06,1.02,0x4c2b21,'crop',103,0x3e3337,0x372b2d,{ hoops:true, cross:true, sole:0xb6a290 }),
    setayesh: design(161,57,1.00,1.10,0x882c12,'mane',160,0x1c2024,0x352f28,{ tee:true, cargo:true, gold:true, sole:0xdfcfbd }),
    tiam: design(163,58,1.14,1.24,0x2b1d23,'waves',220,0x202037,0x93234c,{ tee:true, frames:0x23191a, plaid:true, bird:true, sole:0xe8c5a6 }),
    uzudi: design(164,59,1.22,1.04,0x302220,'sweep',103,0x343034,0x685441,{ tee:true, wings:'onyx', moustache:true, plugs:true, shorts:true, skin:0xc88251, sole:0xcdaf91 }),
    yalda: design(160,59,1.18,.99,0x563328,'bob',150,0x2a364c,0x444756,{ rip:true, hoodie:true, sole:0xe8d6c6 }),
    zohre: design(129,47,.98,1.00,0x402424,'fringe',162,0xbd1328,0x32262b,{ boots:true, knit:true }),
};

export const designs = Object.freeze(Object.fromEntries(Object.entries(looks).map(([slug, look], slot) => {
    const { chin, build, leg } = look;
    const project = y => y <= 133 ? y * chin / 133 : chin + (y-133) * (396-chin) / 263;
    const skeleton = joints.map(([name,parent,x,y,z],i) =>
        [name,parent,x * (i >= 3 && (i-3)%5 < 2 ? build : .8 + .2*leg),project(y),z]);
    return [slug, Object.freeze({ slug, slot, project, skeleton, skin:0xffb67d, ...look })];
})));

export async function loadWorldFaces() {
    const sheet = new Image();
    sheet.src = new URL('./WorldFaces.webp',import.meta.url).href;
    await sheet.decode();
    if (sheet.naturalWidth !== 640 || sheet.naturalHeight !== 960) throw Error('Invalid character texture');
    return sheet;
}
