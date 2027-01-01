import heads from './heads/layout.json' with { type:'json' };

export const directions = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];

function subject(slug, name, reference, colors, cut, options) {
    const [coat, pants, shoes, skin] = colors.split(' ').map(code => '#' + code);
    const [width, leg, sleeve, hair] = cut;
    const marks = heads[slug];
    const { gaze, chin } = marks;
    const eyes = [(168 - gaze[0]) * 384 / 168, gaze[1] * 276 / chin];
    return { slug, name, reference, coat, pants, shoes, skin, width, leg, sleeve, hair,
        ...options, ...marks, eyes, faceHeight:208, widthPx:1344, heightPx:208,
        source:'tools/cast/heads/'+slug+'.webp', layout:'tools/cast/heads/layout.json',
        order:directions.map((_,index)=>index) };
}

export const subjects = [
    subject('negar','نگار','روسری گل‌دار، پیراهن لیمویی و ساعت مشکی',
        'f2c532 39323a 211d25 f7af70',[0.92,1.08,0.54],{jacket:'ffd84d',watch:'black',chain:'gold',toe:true}),
    subject('mojtaba','مجتبی','عینک مشکی، ریش کامل و بال‌های شعله‌ور',
        '29232d 29232b 241d25 d08954',[1.03,1,0.49],{wings:'ember',watch:'black',toe:true}),
    subject('rez','رز','حلقهٔ گوش، پلیور زغالی، شلوار کارگو و کتانی کرم',
        '382d31 956c53 e7d1b3 e6a16c',[1.05,1.17,1],{cargo:true,rib:true,emblem:true}),
    subject('zohre','زهره','چتری شکلاتی، بافت قرمز یقه‌هفت و یقهٔ عاجی',
        'c0173d 393238 22191c f1a875',[0.97,1.02,1,14],{collar:'ivory',rib:true,hairTone:'341e20'}),
    subject('sinoo','سینو','موی شانه‌شده، هودی مشکی و شعله روی هر دو دست',
        '292129 26202a 241b24 e69c61',[1.04,1.08,1],{hood:true,emblem:true,toe:true}),
    subject('matin','متین','موی بسته، ریش مشکی، خالکوبی ساعدها و ساعت نقره‌ای',
        '27222a 242026 211a21 eaa266',[1.09,1.11,0.53],{tattoo:true,watch:'silver'}),
    subject('pezhman','پژمان','عینک روشن، پیش‌بند قهوه‌ای و نقش روی ساعد',
        '2b2327 2d2730 281f23 e49c68',[1.06,1.03,0.72],{tattoo:true,apron:true,toe:true,collar:'shirt'}),
    subject('darya','دریا','موهای حجیم، تیشرت تیره، شلوار گشاد و پیشی',
        '242233 494043 31282b efab76',[0.94,1.24,0.58,16],{hairTone:'3d2c28',companion:'pishi',chest:'demian',toe:true}),
    subject('arsal','ارسل','موی شانه‌خورده، سبیل، پیراهن زغالی، کراوات لوزی‌دار و نشان پشت Retro Mind',
        '29282b 302d2e 1e1b1c eab478',[1.02,1.01,1],{belt:true,collar:'shirt',chest:'tie',emblem:true}),
    subject('ainaz','آیناز','موی صاف بلند، کت و شلوار کرم و زنجیر ظریف',
        'eee3c6 f1d7b6 cda980 f3af7d',[0.93,1.19,0.8,33],{hairTone:'4a2a20',collar:'shirt',chain:'gold',bracelet:true}),
    subject('amin','امین','چهرهٔ گرد، پولوشرت فیروزه‌ای و ساعت فلزی',
        '07988d 39363a 27252b d58f58',[1.19,1.06,0.53],{collar:'polo',watch:'silver'}),
    subject('amirreza','امیررضا','پیراهن آبی دکمه‌دار، بال سفید و ستارهٔ پشت',
        '2851ae 212537 262129 df9459',[1.09,1,0.74],{wings:'ivory',collar:'shirt',watch:'black',toe:true,emblem:true}),
    subject('dandelox','دندلاکس','گیس جمع‌شده، کت نقش‌دار، دامن پلیسه و گربهٔ سیاه',
        '2c2025 312126 21171b e8a473',[0.87,0.93,1],{jacket:'3b2b2a',skirt:true,companion:'onyx'}),
    subject('elaheh','الهه','فر فندقی کوتاه، یقه‌اسکی و جین لبه‌دوزی‌شده',
        '282229 484658 ecddc4 f0b47d',[0.97,1.06,1],{belt:true,toe:true,denim:true,rib:true}),
    subject('hanna','حنا','عینک آفتابی، موی موج‌دار، کیف با نوار طلایی و کفش مشکی',
        '24212d 27232c 19141b e8a36a',[0.9,1.18,1,30],{hairTone:'301e1c',bag:true,skirt:true,jacket:'292732'}),
    subject('hossein','حسین','ریش کوتاه، عینک خلبانی، کمربند با سگک نقره‌ای',
        '26232e 292531 211c26 d5925a',[1.07,1,1],{collar:'shirt',belt:true}),
    subject('iman','ایمان','پولوشرت قرمز و مشکی، ریش کوتاه و ساعت گرد',
        '302f38 25232e 201c21 d9965e',[1.15,1,0.53],{collar:'polo',chest:'strokes',watch:'black'}),
    subject('kiana','کیانا','موی بسیار بلند با رگهٔ بنفش و سویشرت آزاد زغالی',
        '382733 2c222a 1c1824 ebac78',[1.04,0.98,1,44],{hairTone:'221826',rib:true}),
    subject('marjan','مرجان','موی شاه‌بلوطی، آستین تاخورده و کتانی دورنگ',
        '31272a 493e3a 29232b eaa973',[0.97,1.14,0.73,30],{hairTone:'49291f',collar:'shirt',toe:true}),
    subject('mobina','مبینا','فر قرمز، یقهٔ بلند و نشان دو رنگ روی سینه',
        '2b2327 2d2428 201820 f2b47c',[0.96,1.09,1],{chest:'patch',toe:true}),
    subject('mohana','مهنا','عینک قرمز، بافت سرمه‌ای و ساعت نقره‌ای',
        '242243 302631 f1ddc2 f3ab76',[0.95,1.04,0.55,29],{hairTone:'41231f',watch:'silver',rib:true,toe:true}),
    subject('mori','موری','عینک گرد، پلیور آبی بافت‌دار و شلوار جین نیلی',
        '344d90 31324c 262332 e6a374',[1.03,1,1],{rib:true,toe:true,denim:true}),
    subject('sadro','صدرو','حلقهٔ گوش، آویز صلیب و شلوار زغالی آزاد',
        '493637 49383a 332931 e8aa76',[1,1.12,1],{chain:'cross',collar:'shirt',toe:true}),
    subject('setayesh','ستایش','فر مسی، گردنبند طلایی و طرح ساعد',
        '252029 26232a 242025 e6a565',[0.96,1.14,0.5],{tattoo:true,chain:'gold',toe:true}),
    subject('tiam','تیام','عینک مشکی، شلوار چهارخانهٔ سرخابی و همایون روی شانه',
        '25243c cf225e e3ccb4 e8a873',[0.96,1.24,0.51,23],{hairTone:'2c1b23',plaid:true,bracelet:true,chest:'demian',companion:'homayoun'}),
    subject('uzudi','اوزودی','سبیل، بال سیاه، شلوارک ارتشی و نقش روی بازو',
        '302730 776046 28222c dc9255',[1.1,1.12,0.52],{tattoo:true,wings:'raven',shorts:true,chest:'patch',toe:true}),
    subject('yalda','یلدا','موی کوتاه، زیپ سرمه‌ای و کتانی با پنجهٔ عاجی',
        '2d3e51 535365 252337 edb37a',[1.02,1.03,1],{denim:true,collar:'zip',toe:true}),
];
