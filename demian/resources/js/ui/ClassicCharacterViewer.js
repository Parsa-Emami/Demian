import { displayedLook } from '../game/characters/FeaturedLook.js';
import { drawHeliaAirPose } from '../game/rendering2d/HeliaAirPose.js';
import { sampleHeliaFlight } from '../game/rendering2d/HeliaFlight.js';
import ViewerMotion from './ViewerMotion.js';
import { drawActorShowcase, nearestHeliaPose } from '../game/rendering2d/HeliaNocturne.js';
import { drawHeliaRabbit } from '../game/characters/HeliaRabbit.js';
import { wantsStage } from '../game/rendering2d/StageFinish.js';
import { bindStageContext } from '../game/rendering2d/StageSurface.js';
import { rallyOn } from '../game/rendering2d/RallySettings.js';

const views = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
const wrap = index => ((Math.round(index) % views.length) + views.length) % views.length;

function dial(light) {
    const canvas = document.createElement('canvas');
    canvas.width = 840;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    ctx.translate(420,420);
    if (light) {
        ctx.save();
        ctx.rotate(-.43);
        const disc = ctx.createLinearGradient(-340, 0, 340, 0);
        disc.addColorStop(0, '#ffb55e00');
        disc.addColorStop(.23, '#ffdc9d48');
        disc.addColorStop(.5, '#fff3de24');
        disc.addColorStop(.89, light);
        disc.addColorStop(1, '#fff3de00');
        ctx.fillStyle = disc;
        ctx.beginPath();
        ctx.arc(0, 0, 288, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = disc;
        ctx.lineWidth = 3;
        for (const radius of [278, 352, 358]) {
            ctx.beginPath();
            ctx.arc(0, 0, radius, -.98, 3.91);
            ctx.stroke();
        }
        ctx.restore();
    }
    ctx.strokeStyle = '#ffdda164';
    for (const radius of [291,312,319]) {
        ctx.beginPath();
        ctx.arc(0,0,radius,0,Math.PI * 2);
        ctx.stroke();
    }
    for (let i = 0; i < 64; i++) {
        ctx.rotate(Math.PI / 32);
        ctx.fillStyle = i % 8 ? '#ffdb9385' : '#ffe5ae';
        ctx.fillRect(-1,-311,2,i % 8 ? 6 : 20);
        if (i % 8 === 0) {
            ctx.save();
            ctx.translate(0,-328);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-5,-5,10,10);
            ctx.restore();
        }
    }
    if (light) {
        ctx.lineWidth = 3;
        const gold = ctx.createLinearGradient(-306,0,306,0);
        gold.addColorStop(0, '#fff3bc00');
        gold.addColorStop(.3,'#ffdea686');
        gold.addColorStop(.64,light);
        gold.addColorStop(1,'#ffde9300');
        ctx.strokeStyle = gold;
        for (const r of [207, 276, 302]) {
            ctx.beginPath();
            ctx.ellipse(0, 435, r, r * .19, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    ctx.translate(0,435);
    ctx.scale(1,.17);
    const shadow = ctx.createRadialGradient(0,0,0,0,0,248);
    shadow.addColorStop(0,'#1a1025ce');
    shadow.addColorStop(1,'#130d2100');
    ctx.fillStyle = shadow;
    ctx.fillRect(-248,-248,496,496);
    return canvas;
}

function markView(ctx, sector) {
    ctx.save();
    ctx.translate(420,420);
    ctx.rotate(-sector * Math.PI / 4);
    ctx.strokeStyle = '#ffdfa2';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0,0,313,Math.PI / 2 - .16,Math.PI / 2 + .16);
    ctx.stroke();
    ctx.translate(0,328);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fff5cb';
    ctx.fillRect(-8,-8,16,16);
    ctx.restore();
}

export async function showClassicCharacter(dialog, visuals, settings, slug, name) {
    const get = key => dialog.querySelector('[data-orbit-' + key + ']');
    const canvas = get('canvas'), ctx = canvas.getContext('2d');
    const focus = get('focus'), spin = get('spin'), reset = get('reset');
    const status = get('status'), angle = get('angle');
    const jump = get('jump');
    const actions = [...dialog.querySelectorAll('[data-orbit-motion]')];
    const title = dialog.querySelector('h2');
    title.firstChild.textContent = name + ' ';
    title.querySelector('small').textContent = displayedLook(slug).toUpperCase();
    canvas.setAttribute('aria-label', name + '، برای چرخاندن بکش یا از کلیدهای جهت استفاده کن');
    status.textContent = 'در حال آماده‌سازی ' + name + '…';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    angle.value = '';
    for (const button of [focus, spin, reset, jump, ...actions]) button.disabled = true;
    const controller = new AbortController();
    const { signal } = controller;
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal });
    let request;
    listen(dialog, 'close', () => {
        controller.abort();
        cancelAnimationFrame(request);
    });
    let pack;
    try {
        pack = await visuals.loadPack(slug);
        if (pack.slug !== slug) throw Error('Character mismatch');
    } catch {
        if (!signal.aborted) status.textContent = 'تصویر شخصیت در دسترس نیست. پس از اتصال دوباره تلاش کن.';
        return;
    }
    if (!dialog.open || signal.aborted) return;
    const { atlas, image } = pack;
    const motion = new ViewerMotion(pack);
    const { actor } = motion;
    const { animator } = actor;
    const config = settings.snapshot();
    const cinema = wantsStage(config, { quality: config.quality, maxPixelRatio: devicePixelRatio },
        navigator.connection, rallyOn('grade')) && !matchMedia('(prefers-contrast: more)').matches;
    canvas.parentElement.dataset.stageFinish = cinema ? 'cinema' : 'classic';
    bindStageContext(ctx, canvas.parentElement);
    const scene = dial(cinema && (slug === 'hannaneh' ? '#e5c4ff55' : '#acf6fb55'));
    const vignette = ctx.createLinearGradient(0, 715, 0, 954);
    vignette.addColorStop(0, 'black');
    vignette.addColorStop(1, 'transparent');
    const pivot = atlas.pivot ?? { x: .5, y: .94 };
    const ratio = atlas.render?.referenceBodyHeightRatio || .78;
    let portrait = false, auto = false, sector = 0, phase = 0, turnTime = 0;
    let drag, last, drawnFrame, drawnArt;
    function direction(value) {
        sector = wrap(value);
        motion.turn(views[sector], sector);
        drawnFrame = null;
    }
    function rotate(enabled) {
        auto = enabled;
        turnTime = 0;
        spin.textContent = enabled ? 'توقف' : 'چرخش';
        spin.setAttribute('aria-pressed', String(enabled));
    }
    function zoom(enabled) {
        portrait = enabled;
        focus.textContent = enabled ? 'تمام‌قد' : 'نمای چهره';
        focus.setAttribute('aria-pressed', String(enabled));
        drawnFrame = null;
    }
    function play(name) {
        motion.gait = name;
        for (const button of actions) {
            button.setAttribute('aria-pressed', String(button.dataset.orbitMotion === name));
        }
        drawnFrame = null;
    }
    direction(0);
    play('idle');
    rotate(false);
    zoom(false);
    spin.disabled = focus.disabled = reset.disabled = false;
    for (const button of actions) {
        const name = button.dataset.orbitMotion;
        button.disabled = !animator.has(name);
        listen(button, 'click', () => play(name));
    }
    jump.disabled = !motion.canJump;
    listen(jump, 'click', () => {
        if (portrait) zoom(false);
        motion.jump();
        drawnFrame = null;
    });
    listen(focus, 'click', () => zoom(!portrait));
    listen(spin, 'click', () => rotate(!auto));
    listen(reset, 'click', () => {
        rotate(false);
        direction(0);
    });
    listen(dialog, 'keydown', event => {
        event.stopPropagation();
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        rotate(false);
        direction(sector + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    listen(canvas, 'pointerdown', event => {
        if (drag || !event.isPrimary) return;
        rotate(false);
        canvas.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, sector };
    });
    listen(canvas, 'pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        direction(drag.sector + (event.clientX - drag.x) * views.length / canvas.clientWidth);
    });
    listen(canvas, 'lostpointercapture', () => { drag = null; });
    status.textContent = 'برای تغییر جهت روی تصویر بکش یا از کلیدهای جهت استفاده کن.';
    const render = now => {
        if (!dialog.open || signal.aborted) return;
        request = requestAnimationFrame(render);
        const dt = last == null ? 0 : Math.min(.08, (now - last) / 1000);
        last = now;
        const moving = motion.gait !== 'idle' || motion.speed > 0;
        const reduced = settings.resolvedReducedMotion();
        if (auto && (turnTime += dt) >= .65) {
            turnTime -= .65;
            direction(sector + 1);
        }
        if (moving || !reduced || motion.velocity || motion.height || motion.landing || actor.state !== 'idle' || animator.animationName !== 'idle') motion.update(dt);
        phase = actor.presentationTime;
        const flight = sampleHeliaFlight(actor, 1, reduced);
        const exposure = animator.sample();
        const sample = nearestHeliaPose(actor, exposure);
        const frame = atlas.frames[sample.frameName];
        if (!motion.height && !motion.landing && !(flight && (moving || flight.amount)) && frame === drawnFrame && drawnArt === atlas.contours?.turnaround) return;
        drawnFrame = frame;
        drawnArt = atlas.contours?.turnaround;
        const height = portrait ? 1580 : 684;
        const size = height / ratio;
        const ground = portrait ? 92 + height : 855;
        ctx.clearRect(0,0,840,960);
        if (portrait) ctx.drawImage(scene, 0, 0, 840, 790, 0, 0, 840, 790);
        else {
            ctx.drawImage(scene, 0, 0);
            if (cinema) markView(ctx, views.indexOf(animator.direction));
        }
        ctx.imageSmoothingEnabled = Boolean(atlas.render?.smoothSampling);
        ctx.imageSmoothingQuality = 'high';
        const x = 420 - size * pivot.x, y = ground - size * pivot.y - (portrait ? 0 : motion.height * (reduced ? 12 : 88));
        if (!drawHeliaAirPose(ctx, atlas, exposure, flight, x, y, size, size, reduced)) {
            drawActorShowcase(ctx, actor, image, frame, x, y, size, reduced);
        }
        if (portrait) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-in';
            ctx.fillStyle = vignette;
            ctx.fillRect(0, 0, 840, 960);
            ctx.restore();
        } else if (slug === 'helia' && drawHeliaRabbit(ctx, 157, 864, 126, 1, phase, moving, reduced) === false) {
            drawnFrame = null;
        }
        angle.value = String(sector * 45).padStart(3, '0') + '°';
        canvas.dataset.direction = animator.direction;
        canvas.dataset.pose = sample.frameName;
        canvas.dataset.grounded = String(!motion.height);
        canvas.dataset.revision = atlas.meta?.classicRevision ?? atlas.meta?.artRevision ?? '';
    };
    request = requestAnimationFrame(render);
}
