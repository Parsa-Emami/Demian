import { HELIA_TURNAROUND, starlightAsset } from '../characters/HeliaStarlight.js';
import { drawHeliaRabbit } from '../characters/HeliaRabbit.js';
import { HeliaSurface } from './HeliaSurface.js';

const circle = Math.PI * 2;
const wrap = angle => (angle % circle + circle) % circle;
const pi = Math.PI;

function backdrop() {
    const canvas = document.createElement('canvas');
    canvas.width = 840;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    ctx.translate(420, 422);
    for (const radius of [276,287,323,328]) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, circle);
        ctx.strokeStyle = '#fedb9966';
        ctx.lineWidth = radius === 323 ? 2 : 1;
        ctx.stroke();
    }
    for (let i = 0; i < 80; i++) {
        ctx.rotate(circle / 80);
        ctx.fillStyle = '#ffe4a688';
        ctx.fillRect(-1,-320,2,i%5===0 ? 20 : 6);
        if (i%10) continue;
        ctx.beginPath();
        ctx.moveTo(-7,-326);
        ctx.lineTo(0,-349);
        ctx.lineTo(7,-326);
        ctx.lineTo(0,-306);
        ctx.fill();
    }
    ctx.resetTransform();
    ctx.translate(420,877);
    ctx.scale(1,.21);
    const shadow = ctx.createRadialGradient(0, 0, 5, 0, 0, 210);
    shadow.addColorStop(0, '#170f1cbb');
    shadow.addColorStop(1, '#170f1c00');
    ctx.fillStyle = shadow;
    ctx.fillRect(-210,-210,420,420);
    for (const r of [195,204]) {
        ctx.beginPath();
        ctx.arc(0,0,r,0,circle);
        ctx.strokeStyle = '#eaca8859';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    return canvas;
}

export async function showHelia(dialog, settings) {
    const get = key => dialog.querySelector('[data-orbit-' + key + ']');
    const canvas = get('canvas'), ctx = canvas.getContext('2d');
    const spin = get('spin'), use = get('use'), status = get('status'), angle = get('angle');
    const controller = new AbortController();
    const { signal } = controller;
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal });
    const reduced = Boolean(settings?.resolvedReducedMotion());
    let surface, request, drag, sheet, auto = false, yaw = 0, pitch = .03, phase = 0, last;
    let dirty = true;
    const stopSpin = () => {
        auto = false;
        spin.setAttribute('aria-pressed', 'false');
        spin.textContent = 'چرخش';
        dirty = true;
    };
    stopSpin();
    status.textContent = 'در حال آماده‌سازی مدل هلیا…';
    use.disabled = spin.disabled = true;
    ctx.clearRect(0,0,840,960);
    angle.textContent = '';
    listen(dialog, 'close', () => {
        controller.abort();
        cancelAnimationFrame(request);
        surface?.dispose();
    });
    listen(dialog, 'keydown', event => {
        event.stopPropagation();
        const key = event.key;
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
            event.preventDefault();
            stopSpin();
            yaw += (key === 'ArrowLeft' ? -1 : 1) * pi / (surface ? 12 : 4);
        }
    });
    listen(canvas, 'pointerdown', event => {
        if (drag) return;
        stopSpin();
        canvas.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, pitch, yaw };
    });
    listen(canvas, 'pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        yaw = drag.yaw + (event.clientX - drag.x) * circle / canvas.clientWidth;
        pitch = Math.max(-.25, Math.min(.38, drag.pitch + (event.clientY - drag.y) / canvas.clientHeight));
        dirty = true;
    });
    listen(canvas, 'lostpointercapture', () => { drag = null; });
    listen(spin, 'click', () => {
        if (auto) return stopSpin();
        auto = true;
        spin.setAttribute('aria-pressed','true');
        spin.textContent = 'توقف';
    });
    listen(get('reset'), 'click', () => {
        stopSpin();
        yaw = 0;
        pitch = .03;
    });
    listen(use, 'click', () => {
        if (!surface) return;
        settings?.update({ heliaTravel: 'float' });
        status.textContent = 'شناوری فعال شد. از تنظیمات حرکت هلیا می‌توانی به حالت کلاسیک برگردی.';
        use.textContent = 'شناوری فعال است';
        use.disabled = true;
    });
    try {
        sheet = await starlightAsset(HELIA_TURNAROUND, signal);
    } catch {
        if (!signal.aborted) status.textContent = 'تصویر هلیا در دسترس نیست. پس از اتصال دوباره تلاش کن.';
        return;
    }
    if (signal.aborted || !dialog.open) return;
    const fallback = () => {
        surface?.dispose();
        surface = null;
        use.disabled = true;
        status.textContent = 'نمای هشت‌جهتهٔ شیت فعال است. این دستگاه رندر سه‌بعدی را اجرا نکرد.';
        dirty = true;
    };
    try {
        const model = document.createElement('canvas');
        model.width = 650;
        model.height = 880;
        surface = new HeliaSurface(model, sheet);
        status.textContent = 'برای چرخاندن هلیا روی تصویر بکش.';
    } catch {
        fallback();
    }
    const scene = backdrop();
    spin.disabled = false;
    const enabled = settings?.snapshot().heliaTravel === 'float';
    use.disabled = !surface || enabled;
    use.textContent = enabled ? 'شناوری فعال است' : 'شناوری در بازی';
    const render = now => {
        if (signal.aborted || !dialog.open) return;
        request = requestAnimationFrame(render);
        const dt = last == null ? 0 : (now - last) * .001;
        if (!dirty && (dt < .032 || reduced && !auto)) return;
        last = now;
        dirty = false;
        const step = Math.min(.075,dt);
        if (auto) yaw += step * .72;
        if (!reduced) phase += step * 2.12;
        const rotation = wrap(yaw);
        const sector = Math.round(rotation * 8 / circle) % 8;
        if (surface && !surface.render(rotation,pitch,phase,.16,0,1,reduced ? 0 : 1)) fallback();
        ctx.clearRect(0,0,840,960);
        ctx.drawImage(scene,0,0);
        const y = reduced ? 0 : -10 * Math.sin(phase);
        if (surface) ctx.drawImage(surface.canvas,95,0+y);
        else {
            const slot = [0,1,2,4,3,4,2,1][sector];
            ctx.save();
            ctx.translate(420,54);
            const flip = [1,2,5].includes(sector);
            ctx.scale(flip ? -1 : 1,1);
            ctx.drawImage(sheet,slot*192,0,192,400,-188,0,376,784);
            ctx.restore();
        }
        drawHeliaRabbit(ctx,218,878,149,1,phase,false,reduced);
        angle.value = String(Math.round((surface ? rotation * 360 / circle : sector * 45)) % 360).padStart(3,'0') + '°';
    };
    request = requestAnimationFrame(render);
}
