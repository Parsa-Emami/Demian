import { leadName } from '../../characters/PracticeNames.js';
import { cafePennant } from '../../rendering2d/CafePennant.js';
import { railEnds } from '../../rendering2d/SurfaceRail.js';
import { drawCourtPlate } from './CourtPlate.js';
import { movingGleam, paintObservatory } from './ObservatoryFloor.js';
import { silkMoth } from '../../rendering2d/SilkMoth.js';
import { roseWindow } from '../../rendering2d/CafeRosette.js';
import { celestialFloor, gateInlay, hangingLamp, shelfInlay, steamVent } from './FoundryTrim.js';
import { contactShade, finishRally, lightShaft, paintMaterial, rallyOn, rallyRevision, rallySky, sparks, sunGlow } from '../../rendering2d/RallyLight.js';
import { beam, halo, lightTier } from '../../rendering2d/CityLight.js';
import { courtColors, courtLighting, paintBolt, paintSeal, trialLighting } from './CourtLighting.js';
import { paintCourt } from './CourtArt.js';
import { Trial } from './LanternTrial.js';
import { drawHeliaRabbit } from '../../characters/HeliaRabbit.js';
import { drawClassicCombatFrame } from '../../combat/CombatReferenceAnimation.js';

export const trials = [
    ['arena', 'تالار فانوس', 'یکی از ده باس را انتخاب کن. برای جهش دوباره، بالای سر حریف ضربهٔ سبک بزن.'],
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

export const tactics = [
    'از ضربهٔ نزدیک فاصله بگیر و از موج قهوه بپر.',
    'به مکث نگهبان کوکی دقت کن. با گارد به‌موقع ضدحمله بزن.',
    'برای یورش دوم دوشس جاخالی نگه دار.',
    'شبح روشن را با نشان لوزی پیدا کن. تصویر کم‌رنگ فریب است.',
    'با ضربهٔ سنگین یا فرود از بالا سپر را بشکن.',
    'پس از فرود یخ، تا ناپدید شدن تیغه‌ها از محدوده دور بمان.',
    'در هر فاز بافنده، ترتیب موج و بخار تغییر می‌کند.',
    'هر دو سایه آسیب می‌بینند. بعد از ضربهٔ اول به نشان دوم دقت کن.',
    'هنگام اوج پرواز بپر. بعد از فرود اژدها حمله کن.',
    'پنج فاز را بخوان. آمادهٔ یورش، یخ، ضربهٔ دوم و پرواز باش.',
];

export function enemyName(t) {
    return t.capacity ? techniques[t.technique].split(' · ')[0] : trials[t.mode].title;
}

export const actions = ['combat-idle','combat-walk','combat-run','start-run','settle','jump','landing','dodge-roll',
    'light-1','light-2','light-3','heavy','jump-attack','guard-idle','parry','hit-reaction','victory','defeat','special','ultimate','charged','counter'];
const warnings = ['ضربه · دفع', 'کوبش · پرش', 'یورش · جاخالی', 'پرتابه · پرش', 'بخار · از محدوده خارج شو', 'دو سایه · پرش',
    'فرود سنگین · موقع فرود بپر', 'سه ستون · بین ستون‌ها بایست', 'موج قیچی · با نزدیک شدن موج‌ها بپر'];

export function syncTrial(anim, t) {
    anim.direction = t.facing > 0 ? 'right' : 'left';
    anim.id = actions[t.clip];
    anim.elapsed = t.elapsed;
}

export function trialCue(t) {
    if (t.clear >= 36) return 'سبک برای جان بیشتر · سنگین برای قدرت و خطر بیشتر';
    if (!t.life && t.platforms()) return t.mode === Trial.Tower ? 'به فانوس بالایی برس' : 'به در سمت راست برو';
    if (t.followUp) return 'ضربهٔ دوم · پرش';
    if (t.frost) return 'یخ روی زمین · دور شو';
    if (t.warning || t.active || (t.shots && t.pattern === 8)) {
        if (t.pattern === 4 && t.signature === 5) return 'یخ · از محدوده بیرون برو';
        if (t.pattern === 5 && t.twin()) return 'دو ضربهٔ پیاپی · بپر';
        return warnings[t.pattern];
    }
    if (t.shield) return 'سپر · ضربهٔ سنگین';
    if (t.breach) return 'سپر شکسته';
    if (t.rebound) return !t.dashWait && t.stamina>=19 ? 'جهش · جاخالی آماده' : 'جهش';
    if (t.phaseGlow) return 'فاز ' + t.phase + ' از ' + t.phases;
    if (t.shots) return 'پرتابه در مسیر';
    if (t.mode === Trial.Titan && t.turn && t.rest > 14) return 'اکنون ضربه بزن';
    if (t.counter) return 'فرصت ضدحمله';
    if (t.mode === Trial.Echo) return 'نوبت ' + ((t.hero ^ t.ally) ? 'حنانه' : leadName) + ' · کنش ' + t.ap;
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

export function atmosphere(ctx, width, floor, scale, focus, clock, reduced, zone, quality, court = null, viewportHeight = 0, stage = null) {
    const lite = lightTier(quality);
    const floorHeight = Math.ceil(floor + 96*scale);
    const padding = Math.ceil(88*scale);
    const dim = Math.ceil(width + 2*padding);
    const room = court && !lite && viewportHeight > floor && dim * viewportHeight <= 2600000 ? viewportHeight : 0;
    const height = room || floorHeight;
    let layer = backdrops.get(ctx);
    if (!layer || layer.room !== room || layer.court !== court || layer.lite !== lite || layer.revision !== rallyRevision() || layer.zone !== zone || layer.floor !== floor || layer.width !== width || Math.abs(layer.scale-scale) > scale*.08) {
        const canvas = layer?.canvas ?? document.createElement('canvas');
        canvas.width = dim;
        canvas.height = height;
        const ink = canvas.getContext('2d');
        paintBackdrop(ink,dim,floor,scale,zone,lite,court);
        const dial = room && paintObservatory(ink, width, height, floor, padding, court, schemes[zone][2]);
        layer = { dial, room, court, zone, width, floor, scale, canvas, lite, revision: rallyRevision() };
        backdrops.set(ctx,layer);
    }
    const shift = reduced ? 0 : (400-focus)*.1;
    drawCourtPlate(ctx, stage, layer, -padding+shift*scale, dim, height);
    if (room) movingGleam(ctx, layer.dial, width / 2 + shift * scale, clock, reduced);
    else {
        ctx.fillStyle='#040813';
        ctx.fillRect(0, height-1, width, floor);
    }
    if (!lite && !reduced && rallyOn('particles') && rallyOn('motion')) {
        for (let i = 0; i < 2; i++) {
            const phase = clock * (i ? .016 : .019) + i * Math.PI;
            const x = shift + (i ? 55 : 38) * Math.cos(phase);
            const y = -208 + 22 * Math.sin(phase) + 6 * Math.cos(phase * 3);
            const spread = .66 + .33 * Math.cos(phase * 18);
            silkMoth(ctx, width / 2 + x * scale, floor + y * scale, (i ? 11 : 16) * scale,
                -.81 * Math.sin(phase), spread, schemes[zone][1 + i]);
        }
    }
    if (!reduced) {
        ctx.fillStyle = schemes[zone][1]+'8e';
        const count = lite ? 8 : 34;
        for (let i=0;i<count;i++) {
            const x = (i*79+shift*2)%920-460+Math.sin(clock*.012+i)*9;
            ctx.fillRect(width/2+x*scale,floor-(15+(i*47+clock*.19)%245)*scale,1.4*scale,1.4*scale);
        }
    }
}

function paintBackdrop(ctx, width, floor, scale, zone, lite, court) {
    const [baseInk, tint, gold] = schemes[zone];
    const ink = court?.ink ?? baseInk;
    const mist = court?.accent ?? tint;
    const shift = 0;
    ctx.save();
    ctx.translate(width/2, floor);
    ctx.scale(scale,scale);
    const span = width / scale / 2;
    const air = ctx.createLinearGradient(0,-Math.max(320,floor/scale),0,60);
    air.addColorStop(0,'#040815b0');
    air.addColorStop(.52,ink+'5f');
    air.addColorStop(.84,'#06112884');
    air.addColorStop(1,'#09121ae8');
    ctx.fillStyle = air;
    ctx.fillRect(-span,-floor/scale,width/scale,floor/scale+90);
    rallySky(ctx,-span,-floor/scale,span*2,floor/scale,.17,true);
    if (!lite && rallyOn('sky')) {
        ctx.save();
        ctx.globalAlpha *= .31;
        roseWindow(ctx, 0, -208, 103, zone);
        ctx.globalAlpha *= .68;
        for (const side of [-1, 1]) roseWindow(ctx, side * 324, -208, 73, zone);
        ctx.restore();
    }
    if (!lite) {
        ctx.save();
        ctx.globalAlpha *= .68;
        for (const side of [-1, 1]) cafePennant(ctx, side * 243, -261, 113, 'tower');
        ctx.restore();
    }
    for (let i = -3; i <= 3; i++) {
        const x = shift + i*162, y = -208 + (i%2 ? 42 : 0);
        const cool = i%2 === 0;
        lightShaft(ctx,x,y,168,-y*1.14,-i*24,.69,cool,!lite && court ? 'lantern' : null);
        contactShade(ctx,x-i*22,16,30,36,.48,i*.9);
        sunGlow(ctx,x,y,46,57,.83,cool);
        halo(ctx,x,y*.51,92,111,.085,1);
        beam(ctx,x,y,-y*.99,111,i>0 ? -.21 : .21,.19);
        halo(ctx,x*.96,-2,61,6,.22);
        glow(ctx,x,y,106,mist+'24');
        ctx.strokeStyle = '#08101bd9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x,-floor/scale);
        ctx.lineTo(x,y);
        ctx.stroke();
        ctx.save();
        ctx.translate(x,y);
        if (court && !i && globalThis.Path2D) paintSeal(ctx, court, gold);
        else if (!lite && globalThis.Path2D) hangingLamp(ctx, gold, cool ? mist : gold, zone);
        else {
            ctx.rotate(Math.PI/4);
            ctx.fillStyle = '#0a1721';
            ctx.fillRect(-7,-7,14,14);
            ctx.strokeStyle = gold;
            ctx.lineWidth = 1;
            ctx.strokeRect(-7,-7,14,14);
            ctx.fillStyle = gold;
            ctx.fillRect(-3,-3,6,6);
        }
        ctx.restore();
        if (i || !court) glow(ctx,x,y,36,gold+'55');
    }
    const shade = ctx.createLinearGradient(0,0,0,92);
    shade.addColorStop(0,'#05091933');
    shade.addColorStop(1,'#040813');
    ctx.fillStyle = shade;
    ctx.fillRect(-span,0,span*2,600);
    paintMaterial(ctx,-span,0,span*2,64,{kind:'metal',scale:1.32,alpha:.72});
    if (rallyOn('reflection') && !lite && ctx.canvas) {
        const slice = Math.min(floor,218*scale);
        ctx.save();
        ctx.scale(1,-.28);
        ctx.globalAlpha *= .36;
        ctx.drawImage(ctx.canvas,0,floor-slice,width,slice,-span,-slice/scale,span*2,slice/scale);
        ctx.restore();
        const fade = ctx.createLinearGradient(0,0,0,64);
        fade.addColorStop(0,'#04081300');
        fade.addColorStop(.8,'#040813df');
        fade.addColorStop(1,'#040813');
        ctx.fillStyle = fade;
        ctx.fillRect(-span,0,span*2,64);
    }
    if (!lite && globalThis.Path2D) celestialFloor(ctx, span, gold, mist);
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
    const wash=ctx.createLinearGradient(0,-h,0,0);
    wash.addColorStop(0,t.active?'#ffa57749':'#dd6c4f12');
    wash.addColorStop(1,t.active?'#ffa577ac':'#dd6c4f60');
    ctx.fillStyle=wash;
    ctx.fillRect(x,-h,w,h);
    ctx.strokeStyle = '#ffba80';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const side of [-1,1]) {
        const a=side>0?x:x+w;
        ctx.moveTo(a+side*9,-h);
        ctx.lineTo(a,-h);
        ctx.lineTo(a,0);
    }
    ctx.stroke();
    if (t.pattern===6 || t.pattern===7 || t.pattern===8) {
        ctx.strokeStyle = '#fff2ba';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (const side of [-1,1]) {
            const center=x+w*.5;
            if (t.pattern===8) {
                for (let i=0;i<3;i++) {
                    const a=center+side*(42+16*i);
                    ctx.moveTo(a+side*7,-23);
                    ctx.lineTo(a,-16);
                    ctx.lineTo(a+side*7,-9);
                }
            } else {
                const a = center+side*(t.pattern===6 ? 61 : 16);
                const b = t.pattern===6 ? -56 : -h+23;
                ctx.moveTo(a-7,b-7);
                ctx.lineTo(a,b);
                ctx.lineTo(a+7,b-7);
                if (t.pattern===7) {
                    ctx.moveTo(a,-h+6);
                    ctx.lineTo(a,t.active ? -2 : b);
                }
            }
        }
        ctx.stroke();
    } else if (t.pattern===2 || t.pattern===3) {
        for (let i=1;i<=3;i++) {
            const center=x+w*.5+(i-2)*14;
            ctx.beginPath();
            ctx.moveTo(center-t.face*5,-h*.5-6);
            ctx.lineTo(center+t.face,-h*.5);
            ctx.lineTo(center-t.face*5,-h*.5+6);
            ctx.stroke();
        }
    }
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
    const title = t.duel() ? enemyName(t) : trials[t.mode].title;
    ctx.fillText(recovery ? 'عبور با پرش' : title + '  ·  ' + (t.round+1),width*.5,y,width*.49);
    ctx.restore();
}

function courtEnemy(renderer, ctx, t, index, reduced, accent) {
    const art=renderer.art;
    if (art.courtIndex!==index) {
        art.court=paintCourt(index,art.court);
        art.courtIndex=index;
    }
    const frame = t.courtFrame();
    const sprite = (x, direction, pose, opacity) => {
        ctx.save();
        if (opacity === 1) renderer.drawShadow(ctx,x,42);
        ctx.globalAlpha=opacity;
        const row=Number(direction<0);
        ctx.drawImage(renderer.art.court,pose*216,row*162,216,162,x-72,-102-t.enemyY,144,108);
        ctx.restore();
    };
    if (t.life && t.twin()) sprite(800-t.enemy,-t.face,t.followUp ? 6 : frame,1);
    if (t.life && t.technique===3 && (t.warning || t.active)) sprite(800-t.enemy,-t.face,frame,.36);
    if (t.shock && !reduced) glow(ctx,t.enemy,-45-t.enemyY,72,'#fff3ccad');
    sprite(t.enemy,t.face,frame,1);
    if (!t.life) return;
    ctx.save();
    ctx.translate(t.enemy,-t.enemyY);
    ctx.strokeStyle=accent;
    ctx.lineWidth=1.8;
    if (t.technique===3 || t.phaseGlow || t.twin()) {
        ctx.beginPath();
        ctx.moveTo(0,-107);
        ctx.lineTo(4,-101);
        ctx.lineTo(0,-95);
        ctx.lineTo(-4,-101);
        ctx.closePath();
        ctx.stroke();
    }
    if (t.shield) {
        ctx.strokeStyle='#fff1bc';
        for(let i=0;i<t.shield;i++){
            ctx.beginPath();
            ctx.arc(0,-41,40+i*5,t.face<0?2.26:-.88,t.face<0?4.02:.88);
            ctx.stroke();
        }
    }
    if (t.phaseGlow && !reduced) {
        ctx.globalAlpha = t.phaseGlow/24;
        ctx.beginPath();
        ctx.arc(0,-40,83-t.phaseGlow*2,0,Math.PI*2);
        ctx.stroke();
    }
    for (let i=0;i<t.phases;i++) {
        ctx.fillStyle=i<t.phase ? accent : '#101625';
        ctx.fillRect(i*8-(t.phases-1)*4-2,-113,5,3);
    }
    ctx.restore();
}

function shot(ctx, court, x, y, facing, reduced) {
    glow(ctx,x,y,24,'#ff9849cc');
    if (court) return paintBolt(ctx, court, x, y, facing, reduced);
    ctx.fillStyle='#ffefbc';
    ctx.beginPath();
    ctx.arc(x,y,8,0,Math.PI*2);
    ctx.fill();
}

function counterLight(ctx,t,reduced,accent) {
    if (t.hero ^ t.ally) return;
    const left=t.facing<0;
    if (!reduced && (t.dash || t.rebound)) {
        ctx.save();
        ctx.scale(t.facing,1);
        ctx.lineCap='round';
        for(let i=0;i<4;i++) {
            ctx.globalAlpha=.84-i*.16;
            ctx.lineWidth=2.4-i*.45;
            ctx.strokeStyle=i%2?accent:'#ffebbc';
            ctx.beginPath();
            if (t.rebound) {
                ctx.moveTo(i*5-9,-7);
                ctx.quadraticCurveTo((i-2)*10,18,(i-2)*10,12+(10-t.rebound)*(4+i));
            } else {
                ctx.moveTo(0,-22-i*6);
                ctx.quadraticCurveTo(-30,-28-i*5,-24-t.dash*3+i*7,-16-i*8);
            }
            ctx.stroke();
        }
        ctx.restore();
    }
    if (t.veil || t.counter || t.parry) {
        const radius=t.parry?34:30;
        ctx.strokeStyle=t.parry?'#fff3b4':accent;
        ctx.lineWidth=t.parry?3:1.6;
        ctx.beginPath();
        ctx.arc(0,-32,radius,left?1.7:-1.44,left?4.58:1.44);
        ctx.stroke();
    }
}

export function renderTrial(renderer, t, anim, reduced) {
    const { surface, art } = renderer;
    const ctx = surface.beginFrame('#040813', { direct:true });
    const { width, height } = surface.logicalDimensions();
    const portrait = width / height < .95;
    const half = t.twin() ? 400 : t.life || t.duel() ? Math.max(208,Math.abs(t.x-t.enemy)/2+88) : 232;
    const span = reduced ? 800 : portrait ? Math.min(800,half*2) : t.duel() ? Math.min(800,Math.max(654,half*2)) : 800;
    const scale = Math.min(width/span,height/(t.mode === Trial.Tower ? 555 : t.duel() && !reduced ? 368 : 420));
    const focus = t.life || t.duel() ? (t.x+t.enemy)/2 : t.x;
    const edge = Math.max(0,400-width/scale/2);
    const center = 400 + Math.max(-edge,Math.min(edge,focus-400));
    const floor = height * (portrait ? .65 : .76);
    const index = t.technique===1 ? -1 : t.technique-(t.technique>1?1:0);
    const bg = Math.max(width*1.08,scale*856,floor*1.84);
    const fieldX=(width-bg)/2+(reduced?0:400-center)*scale*.12;
    if (index<0) ctx.drawImage(art.background,fieldX,floor-bg*(.787*2/3),bg,bg*2/3);
    else ctx.drawImage(art.rooms,(index%3)*512+4,Math.floor(index/3)*341+4,504,333,fieldX,floor-bg*.548,bg,bg*333/504);
    const zone = t.duel() ? [0,0,1,0,2,2,1,2,1,0][t.technique] : Math.floor(t.round/3)%3;
    const court = courtLighting(surface, t.technique);
    atmosphere(ctx,width,floor,scale,center,t.tick,reduced,zone,surface.quality?.quality,court,height);
    const accent = courtColors[t.technique];
    ctx.save();
    ctx.translate(width/2-center*scale,floor);
    ctx.scale(scale,scale);
    if (t.platforms()) {
        const detailed = court && globalThis.Path2D;
        for (let i=0;i<3;i++) {
            const x=t.shelf(i), y=-t.height(i);
            ctx.fillStyle='#0b1624';
            ctx.fillRect(x-58,y,116,12);
            if (detailed) shelfInlay(ctx, x, y, court);
            ctx.fillStyle=accent;
            ctx.fillRect(x-58,y,116,2);
            if (rallyOn('normals') && !lightTier(surface.quality?.quality)) {
                const supported = t.grounded && t.y === -y && Math.abs(t.x - x) <= 58;
                railEnds(ctx, x - 58, y, 116, supported, accent);
            } else {
                for (const side of [-1,1]) ctx.fillRect(x+side*51-1,y+2,2,6);
            }
        }
        if (t.mode === Trial.Timed) {
            for (const x of [295,516]) {
                ctx.fillStyle='#ff915a80';
                ctx.fillRect(x-30,-25,60,25);
                if (detailed) steamVent(ctx, x);
                ctx.fillStyle='#ffe3ab';
                ctx.fillRect(x-30,-25,60,2);
            }
        }
        const x=t.mode === Trial.Tower ? t.shelf(2)+24 : 749;
        const y=t.mode === Trial.Tower ? -t.height(2) : 0;
        glow(ctx,x,y-32,55,t.life?'#8c829058':accent+'a6');
        if (detailed) gateInlay(ctx, x, y, court, t.life > 0);
        ctx.strokeStyle=t.life?'#90919a':accent;
        ctx.lineWidth=3;
        ctx.beginPath();
        ctx.moveTo(x-16,y);
        ctx.arc(x,y-41,16,Math.PI,2*Math.PI);
        ctx.lineTo(x+16,y);
        ctx.stroke();
    }
    if (court && !reduced) trialLighting(ctx, court, t);
    if (t.frost) {
        ctx.fillStyle='#8de7ffb5';
        ctx.fillRect(t.frostX-58,-4,116,4);
        for (let i=0;i<9;i++) {
            const x=t.frostX-52+i*13;
            ctx.beginPath();
            ctx.moveTo(x-6,0);
            ctx.lineTo(x,-20+i%2*6);
            ctx.lineTo(x+5,0);
            ctx.fill();
        }
    }
    if (t.followUp) {
        ctx.strokeStyle='#fff0a4';
        ctx.lineWidth=2;
        ctx.strokeRect(t.echoX-42,-42,84,42);
        ctx.fillStyle='#ffefac';
        ctx.fillRect(t.echoX-42,1,84*(1-t.followUp/24),3);
    }
    if (t.active || t.warning) {
        if (t.pattern >= 6) {
            const start = t.aim-t.span()/2;
            if (t.pattern === 7) {
                for (let i=-1;i<=1;i++) mark(ctx,start+i*120,t.span(),200,t,reduced);
            } else if (t.pattern !== 8 || t.warning) {
                mark(ctx,start,t.span(),t.pattern===8?31:42,t,reduced);
            }
        } else if (t.pattern >= 4) {
            const r=t.pattern===4?58:42;
            mark(ctx,t.aim-r,2*r,42,t,reduced);
            if (t.pattern===5 && !t.twin()) mark(ctx,800-t.aim-r,2*r,42,t,reduced);
            if (t.pattern===5 && t.twin() && !t.followUp) {
                ctx.strokeStyle='#ffe999';
                ctx.strokeRect(800-t.aim-r,-42,2*r,42);
            }
        } else {
            const w=t.pattern===3 ? (t.face===1?800-t.enemy:t.enemy) : t.span();
            const x=t.pattern===2?t.rushStart:t.enemy;
            const back=t.pattern===3?0:12;
            mark(ctx,x-(t.face===1?back:w),w+back,t.pattern===1?42:t.pattern===3?31:70,t,reduced);
            if (t.pattern===3 && (t.mode===Trial.Abyss || t.phase>=3)) {
                ctx.fillStyle='#ffc28e';
                ctx.fillRect(t.face===1?777:9,-98,14,78);
            }
        }
    }
    if (t.capacity && index>=0) courtEnemy(renderer,ctx,t,index,reduced,accent);
    if (t.capacity && index<0) {
        renderer.drawShadow(ctx,t.enemy,50);
        ctx.save();
        ctx.translate(0,-t.enemyY);
        const attack = ['punch','slam','ratchet','governor','slam','governor','slam','governor','governor'][t.pattern];
        const frame = !t.life?'defeat':t.warning?attack+'-windup':t.active?attack+'-active':t.shock?'stagger':t.rest?'recovery':'travel';
        if (t.shock) glow(ctx,t.enemy,-45,75,'#fff3ccaa');
        renderer.drawBoss(ctx,{ frame, facing:t.face, lean:0, scaleY:1 },t.enemy);
        ctx.restore();
    }
    if (t.mode===Trial.Titan && t.turn && (t.rest>14 || t.counter)) glow(ctx,t.enemy,-55,32,'#fff7caff');
    if (t.shots) {
        shot(ctx, court, t.bolt, -18, t.boltDir, reduced);
        if (t.shots === 2) shot(ctx, court, t.second, t.pattern===8?-18:-83, -t.boltDir, reduced);
    }
    if (!reduced && !t.y && Math.abs(t.vx)>1) sparks(ctx,t.x,0,28,t.tick/60,.7,true);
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
    counterLight(ctx,t,reduced,accent);
    if (t.veil) ctx.globalAlpha=.48;
    glow(ctx,0,-32,52,t.hurt?'#ff866dc2':accent+'80');
    ctx.shadowColor='#fff1c9';
    ctx.shadowBlur=reduced ? 0 : 2;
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
    if (t.plunge && age>=-3 && age<=5) {
        ctx.beginPath();
        ctx.moveTo(-26,-9);
        ctx.quadraticCurveTo(-12,17,0,34);
        ctx.quadraticCurveTo(17,17,26,-9);
        ctx.quadraticCurveTo(0,19,-26,-9);
        ctx.fillStyle=age<0?accent:'#fff6d5';
        ctx.fill();
        if (!reduced) glow(ctx,0,14,28,accent+'99');
    } else if (t.guard || (t.attack && age>=-2 && age<6)) {
        ctx.strokeStyle=t.guard?'#a7f5ff':'#fff4c8';
        ctx.lineWidth=t.parry ? 5 : 3;
        ctx.beginPath();
        ctx.ellipse(0,-35,t.guard?31:t.reach,t.guard?34:39,0,-1.19,1.19);
        ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    finishRally(ctx,width,height,t.tick/60,true,reduced,surface.quality?.quality);
    drawTransition(ctx,t,width,height,reduced);
    surface.present();
}
