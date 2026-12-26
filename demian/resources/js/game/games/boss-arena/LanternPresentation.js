import { Trial } from './LanternTrial.js';
import { drawHeliaRabbit } from '../../characters/HeliaRabbit.js';
import { drawClassicCombatFrame } from '../../combat/CombatReferenceAnimation.js';

export const trials = [
    ['arena', 'تالار فانوس', 'یکی از ده الگوی حمله را مقابل نگهبان تمرین کن.'],
    ['rush', 'زنجیرهٔ باس‌ها', 'ده رویارویی پشت سر هم با بازیابی محدود جان.'],
    ['descent', 'فرود سایه', 'سه ناحیه، هرکدام دو نبرد کوتاه و یک نبرد پایانی. از در سمت راست بگذر.'],
    ['echo', 'سفر پژواک', 'سه حرکت برای هر نوبت. بعد از حملهٔ دشمن، کنترل به هم‌تیمی می‌رسد.'],
    ['blade', 'تیغهٔ بی‌نقص', 'پنج ضربه را دفع کن. آسیب زنجیره را می‌شکند.'],
    ['nightmare', 'کابوس', 'پس از هر موج با ضربهٔ سبک جان بگیر یا با سنگین قدرت و خطر را افزایش بده.'],
    ['duel', 'دوئل سرخ', 'سه دور. کلید ویژه بین حالت عادی و حملهٔ پرخطر جابه‌جا می‌شود.'],
    ['titan', 'شکار غول', 'فقط پس از حملهٔ دشمن یا با ضدحمله به نقطهٔ آسیب‌پذیر ضربه بزن.'],
    ['timed', 'آزمون سایه', 'در ۳۰ ثانیه از سه مسیر بگذر. از روی بخار بپر و به در خروج برس.'],
    ['stand', 'آخرین ایستادگی', 'دوازده موج. پس از هر موج بین جان و قدرت انتخاب کن.'],
    ['cafe', 'کافهٔ خاموش', 'شش اتاق تصادفی. مسیر امن یا پرخطر را با سبک یا سنگین انتخاب کن.'],
    ['abyss', 'پرتگاه', 'از گلوله‌های متقاطع با پرش یا جاخالی عبور کن.'],
    ['soul', 'آزمون جان', 'دو بار با مهارت ویژه و ۳۰ انرژی درمان کن. از در سمت راست عبور کن.'],
    ['tower', 'برج خیال', 'از روی سکوها به فانوس بالا برس. هر سه طبقه یک نبرد داری.'],
    ['cup', 'جام دمیان', 'سه دور حذفی تمرینی با جان تازه و الگوی متغیر.'],
].map(([id, title, help], index) => ({ id: 'lantern-' + id, title, help, index }));

export const techniques = ['باریستا · ضربه و موج', 'نگهبان · ریتم', 'دوشس · یورش', 'شبح شیشه‌ای · جابه‌جایی',
    'پیشخدمت آهنی · شکستن گارد', 'پادشاه یخ · منطقه', 'بافنده · تغییر الگو', 'سایه‌های دوقلو · دو ناحیه',
    'اژدهای کسوف · پرواز', 'پژواک آخر · ترکیب'];

export const actions = ['combat-idle','combat-walk','combat-run','start-run','settle','jump','landing','dodge-roll',
    'light-1','light-2','light-3','heavy','jump-attack','guard-idle','parry','hit-reaction','victory','defeat','special','ultimate','charged','counter'];
const warnings = ['ضربه · دفع', 'کوبش · پرش', 'یورش · جاخالی', 'پرتابه · پرش', 'بخار · از محدوده خارج شو', 'دو سایه · پرش'];

export function syncTrial(anim, t) {
    anim.direction = t.facing > 0 ? 'right' : 'left';
    anim.id = actions[t.clip];
    anim.elapsed = t.elapsed;
}

export function trialCue(t) {
    if (t.clear >= 36) return 'سبک برای جان بیشتر · سنگین برای قدرت و خطر بیشتر';
    if (!t.life && t.platforms()) return t.mode === Trial.Tower ? 'به فانوس بالایی برس' : 'به در سمت راست برو';
    if (t.warning || t.active) return warnings[t.pattern];
    if (t.shots) return 'پرتابه در مسیر';
    if (t.mode === Trial.Titan && t.turn && t.rest > 14) return 'اکنون ضربه بزن';
    if (t.counter) return 'فرصت ضدحمله';
    if (t.mode === Trial.Echo) return 'نوبت ' + ((t.hero ^ t.ally) ? 'حنانه' : 'هلیا') + ' · کنش ' + t.ap;
    if (t.mode === Trial.Blade) return 'دفع ' + t.streak + ' از ۵';
    if (t.mode === Trial.Soul) return 'درمان باقی‌مانده ' + t.heals;
    if (t.mode === Trial.Duel) return t.stance ? 'حالت پرخطر' : 'حالت عادی';
    if (t.mode === Trial.Timed) return 'از روی بخار بپر';
    if (t.veil) return 'پنهان';
    if (t.charge) return t.charge >= 24 ? 'رها کن' : 'شارژ';
    return '';
}

function glow(ctx, x, y, radius, color) {
    const g = ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,color);
    g.addColorStop(1,'#00000000');
    ctx.fillStyle = g;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}

const schemes = [['#122b39','#8cf4df','#f2ce89'], ['#321832','#ff979b','#ffe3a2'], ['#17204a','#92d9ff','#d8baff']];

const backdrops = new WeakMap();

export function atmosphere(ctx, width, floor, scale, focus, clock, reduced, zone) {
    const height = Math.ceil(floor + 96*scale);
    const padding = Math.ceil(88*scale);
    const dim = Math.ceil(width + 2*padding);
    let layer = backdrops.get(ctx);
    if (!layer || layer.zone !== zone || layer.floor !== floor || layer.width !== width || Math.abs(layer.scale-scale) > scale*.08) {
        const canvas = layer?.canvas ?? document.createElement('canvas');
        canvas.width = dim;
        canvas.height = height;
        paintBackdrop(canvas.getContext('2d'),dim,floor,scale,zone);
        layer = { zone, width, floor, scale, canvas };
        backdrops.set(ctx,layer);
    }
    const shift = reduced ? 0 : (400-focus)*.1;
    ctx.drawImage(layer.canvas, -padding+shift*scale, 0, dim, height);
    if (!reduced) {
        ctx.fillStyle = schemes[zone][1]+'8e';
        for (let i=0;i<34;i++) {
            const x = (i*79+shift*2)%920-460+Math.sin(clock*.012+i)*9;
            ctx.fillRect(width/2+x*scale,floor-(15+(i*47+clock*.19)%245)*scale,1.4*scale,1.4*scale);
        }
    }
}

function paintBackdrop(ctx, width, floor, scale, zone) {
    const [ink, mist, gold] = schemes[zone];
    const shift = 0;
    ctx.save();
    ctx.translate(width/2, floor);
    ctx.scale(scale,scale);
    const span = width / scale / 2;
    const air = ctx.createLinearGradient(0,-320,0,60);
    air.addColorStop(0,'#040815ed');
    air.addColorStop(.52,ink+'9c');
    air.addColorStop(.84,mist+'26');
    air.addColorStop(1,'#09121ae8');
    ctx.fillStyle = air;
    ctx.fillRect(-span,-floor/scale,width/scale,floor/scale+90);
    for (let i = -3; i <= 3; i++) {
        const x = shift + i*162, y = -208 + (i%2 ? 42 : 0);
        glow(ctx,x,y,106,mist+'24');
        ctx.strokeStyle = '#08101bd9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x,-floor/scale);
        ctx.lineTo(x,y);
        ctx.stroke();
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle = '#0a1721';
        ctx.fillRect(-7,-7,14,14);
        ctx.strokeStyle = gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(-7,-7,14,14);
        ctx.fillStyle = gold;
        ctx.fillRect(-3,-3,6,6);
        ctx.restore();
        glow(ctx,x,y,36,gold+'55');
    }
    const shade = ctx.createLinearGradient(0,0,0,92);
    shade.addColorStop(0,'#05091933');
    shade.addColorStop(1,'#040813');
    ctx.fillStyle = shade;
    ctx.fillRect(-span,0,span*2,600);
    ctx.fillStyle = gold+'aa';
    ctx.fillRect(-span,0,span*2,1.4);
    ctx.fillStyle = '#040914';
    for (let i = -18; i <= 18; i++) {
        const x = i * 32 + shift * 1.8, y = 56 + Math.cos(i*4)*13;
        ctx.beginPath();
        ctx.moveTo(x,90);
        ctx.quadraticCurveTo(x+7,y+6,x-20,y-12);
        ctx.quadraticCurveTo(x+14,y-2,x+13,90);
        ctx.fill();
    }
    ctx.restore();
}

function mark(ctx,x,w,h,t,reduced) {
    const ratio = t.warning / t.windup;
    ctx.fillStyle = t.active ? '#ffa57797' : '#dd6c4f48';
    ctx.fillRect(x,-h,w,h);
    ctx.strokeStyle = '#ffba80';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5,5]);
    ctx.strokeRect(x,-h,w,h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff2ba';
    ctx.fillRect(x,1,w*(1-ratio),3);
    if ((t.hero ^ t.ally) && t.warning) {
        ctx.strokeStyle = '#ffe098';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x+w/2,-h-14,9,-Math.PI/2,Math.PI*(ratio*2-.5));
        ctx.stroke();
    }
    if (!reduced && t.active) glow(ctx,x+w/2,-h*.5,58,'#ffbaa583');
}

export function drawTransition(ctx, t, width, height, reduced) {
    if (reduced || t.result) return;
    const recovery = t.clear && t.clear < 36;
    if (!t.reveal && !recovery) return;
    const opacity = recovery ? Math.sin(t.clear * Math.PI / 36) : Math.min(1,t.reveal / 12);
    ctx.save();
    ctx.globalAlpha = .88 * opacity;
    const y = height * .26;
    const widthBar = width * .24 * opacity;
    ctx.fillStyle = '#0b1623';
    ctx.fillRect(width*.24,y-14,width*.52,28);
    ctx.fillStyle = '#ffe2a9';
    ctx.fillRect(width*.5-widthBar,y+13,2*widthBar,1.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold '+Math.max(12,Math.min(17,width/31))+'px sans-serif';
    ctx.fillText(recovery ? 'عبور با پرش' : trials[t.mode].title + '  ·  ' + (t.round+1),width*.5,y,width*.49);
    ctx.restore();
}

export function renderTrial(renderer, t, anim, reduced) {
    const { surface, art } = renderer;
    const ctx = surface.beginFrame('#040813');
    const { width, height } = surface.logicalDimensions();
    const portrait = width / height < .95;
    const half = t.life ? Math.max(208,Math.abs(t.x-t.enemy)/2+88) : 232;
    const scale = Math.min(width / (portrait && !reduced ? Math.min(800,half*2) : 800), height / (t.mode === Trial.Tower ? 555 : 420));
    const focus = t.life ? (t.x+t.enemy)/2 : t.x;
    const edge = Math.max(0,400-width/scale/2);
    const center = 400 + Math.max(-edge,Math.min(edge,focus-400));
    const floor = height * (portrait ? .65 : .76);
    const bg = Math.max(width*1.14,scale*930,height*1.4);
    ctx.drawImage(art.background,(width-bg)/2+(reduced?0:400-center)*scale*.12,floor-bg*.50,bg,bg*2/3);
    const zone = Math.floor(t.round/3)%3;
    atmosphere(ctx,width,floor,scale,center,t.tick,reduced,zone);
    const accent = schemes[zone][1];
    ctx.save();
    ctx.translate(width/2-center*scale,floor);
    ctx.scale(scale,scale);
    if (t.platforms()) {
        for (let i=0;i<3;i++) {
            const x=t.shelf(i), y=-t.height(i);
            ctx.fillStyle='#0b1624';
            ctx.fillRect(x-58,y,116,12);
            ctx.fillStyle=accent;
            ctx.fillRect(x-58,y,116,2);
            for (const side of [-1,1]) ctx.fillRect(x+side*51-1,y+2,2,6);
        }
        if (t.mode === Trial.Timed) {
            for (const x of [295,516]) {
                ctx.fillStyle='#ff915a80';
                ctx.fillRect(x-30,-25,60,25);
                ctx.fillStyle='#ffe3ab';
                ctx.fillRect(x-30,-25,60,2);
            }
        }
        const x=t.mode === Trial.Tower ? t.shelf(2)+24 : 749;
        const y=t.mode === Trial.Tower ? -t.height(2) : 0;
        glow(ctx,x,y-32,55,t.life?'#8c829058':accent+'a6');
        ctx.strokeStyle=t.life?'#90919a':accent;
        ctx.lineWidth=3;
        ctx.beginPath();
        ctx.moveTo(x-16,y);
        ctx.arc(x,y-41,16,Math.PI,2*Math.PI);
        ctx.lineTo(x+16,y);
        ctx.stroke();
    }
    if (t.active || t.warning) {
        if (t.pattern >= 4) {
            const r=t.pattern===4?58:42;
            mark(ctx,t.aim-r,2*r,42,t,reduced);
            if (t.pattern===5) mark(ctx,800-t.aim-r,2*r,42,t,reduced);
        } else {
            const w=t.pattern===3 ? (t.face===1?800-t.enemy:t.enemy) : t.span();
            mark(ctx,t.enemy+(t.face===1?0:-w),w,t.pattern===1?42:t.pattern===3?31:70,t,reduced);
        }
    }
    if (t.capacity) {
        renderer.drawShadow(ctx,t.enemy,50);
        ctx.save();
        ctx.translate(0,-t.enemyY);
        const attack = ['punch','slam','ratchet','governor','slam','governor'][t.pattern];
        const frame = !t.life?'defeat':t.warning?attack+'-windup':t.active?attack+'-active':t.shock?'stagger':t.rest?'recovery':'travel';
        if (t.shock) glow(ctx,t.enemy,-45,75,'#fff3ccaa');
        renderer.drawBoss(ctx,{ frame, facing:t.face, lean:0, scaleY:1 },t.enemy);
        if (t.mode===Trial.Titan && t.turn && (t.rest>14 || t.counter)) glow(ctx,t.enemy,-55,32,'#fff7caff');
        ctx.restore();
    }
    if (t.shots) for (const [x,y] of [[t.bolt,-18], [t.shots===2?t.second:-100,-83]]) {
        glow(ctx,x,y,24,'#ff9849cc');
        ctx.fillStyle='#ffefbc';
        ctx.beginPath();
        ctx.arc(x,y,8,0,Math.PI*2);
        ctx.fill();
    }
    renderer.drawShadow(ctx,t.x,22);
    if (!(t.hero ^ t.ally)) drawHeliaRabbit(ctx,t.rabbit,0,23,t.facing,t.tick/60,!!t.vx,reduced);
    ctx.save();
    ctx.translate(t.x,-t.y);
    if (t.hover) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0,4,reduced ? 18 : 16+Math.sin(t.hover*.33)*3,3,0,0,Math.PI*2);
        ctx.stroke();
    }
    if (t.veil) ctx.globalAlpha=.35;
    glow(ctx,0,-32,52,t.hurt?'#ff866dc2':accent+'80');
    ctx.shadowColor='#fff1c9';
    ctx.shadowBlur=2;
    ctx.shadowOffsetX=-1;
    ctx.shadowOffsetY=-1;
    const sample=anim.sample();
    if (!drawClassicCombatFrame(ctx,sample,60,reduced)) {
        const [sx,sy,w,h,dx,dy]=sample.rect, k=60/sample.bodyHeight;
        ctx.drawImage(sample.image,sx,sy,w,h,(dx-sample.pivot[0])*k,(dy-sample.pivot[1])*k,w*k,h*k);
    }
    ctx.shadowBlur=0;
    ctx.shadowOffsetX=ctx.shadowOffsetY=0;
    if (t.impact && !reduced) {
        const start = anim.pack.grip?.(sample);
        if (start) {
            const ex = t.contactX-t.x, ey = t.y-t.contactY;
            ctx.save();
            ctx.lineCap='round';
            ctx.lineWidth=1+t.impact*.4;
            ctx.globalAlpha *= t.impact/5;
            ctx.strokeStyle='#ffe7ae';
            ctx.beginPath();
            ctx.moveTo(...start);
            ctx.quadraticCurveTo((start[0]+ex)/2,(start[1]+ey)/2-8,ex,ey);
            ctx.stroke();
            glow(ctx,ex,ey,16,'#ffcd74');
            ctx.restore();
        }
    }
    ctx.scale(t.facing,1);
    const age=t.attackAge-t.wind;
    if (t.guard || (t.attack && age>=-2 && age<6)) {
        ctx.strokeStyle=t.guard?'#a7f5ff':'#fff4c8';
        ctx.lineWidth=t.parry ? 5 : 3;
        ctx.beginPath();
        ctx.ellipse(0,-35,t.guard?31:t.reach,t.guard?34:39,0,-1.19,1.19);
        ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    drawTransition(ctx,t,width,height,reduced);
    surface.present();
}
