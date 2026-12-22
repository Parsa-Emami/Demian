import { HELIA_TURNAROUND, starlightAsset } from '../characters/HeliaStarlight.js';
import { drawHeliaRabbit } from '../characters/HeliaRabbit.js';
import { builtinCharacterPreviewUrl } from '../characters/CharacterVisualContract.js';
import { HeliaSurface, designs, loadWorldFaces } from './HeliaSurface.js';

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

export async function showHelia(dialog, settings, slug = 'helia', name = 'هلیا') {
    const helia = slug === 'helia';
    const profile = helia ? null : designs[slug];
    const title = dialog.querySelector('#helia-orbit-title');
    title.firstChild.textContent = name + ' ';
    title.querySelector('small').textContent = slug.toUpperCase();
    const get = key => dialog.querySelector('[data-orbit-' + key + ']');
    const canvas = get('canvas'), ctx = canvas.getContext('2d');
    const spin = get('spin'), use = get('use'), status = get('status'), angle = get('angle');
    const controller = new AbortController();
    const { signal } = controller;
    const listen = (element, type, fn) => element.addEventListener(type, fn, { signal });
    const reduced = Boolean(settings?.resolvedReducedMotion());
    let surface, request, drag, sheet, auto = false, yaw = 0, pitch = .03, phase = 0, last;
    const focus = get('focus');
    let portrait = false, dirty = true;
    const focusMode = enabled => {
        portrait = enabled;
        focus.setAttribute('aria-pressed',String(enabled));
        focus.textContent = enabled ? 'تمام‌قد' : 'نمای چهره';
        dirty = true;
    };
    focusMode(false);
    focus.disabled = true;
    listen(focus,'click',()=>focusMode(!portrait));
    const stopSpin = () => {
        auto = false;
        spin.setAttribute('aria-pressed', 'false');
        spin.textContent = 'چرخش';
        dirty = true;
    };
    stopSpin();
    canvas.setAttribute('aria-label','مدل ' + name + '، برای چرخاندن بکش یا از کلیدهای جهت استفاده کن');
    status.textContent = 'در حال آماده‌سازی مدل ' + name + '…';
    const label = helia ? 'شناوری در بازی' : 'جهان آزاد سه‌بعدی';
    const active = helia ? 'شناوری فعال است' : 'سه‌بعدی فعال است';
    use.textContent = label;
    let preview;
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
        settings?.update(helia ? { heliaTravel: 'float', worldCharacters: 'on' } : { worldCharacters: 'on' });
        status.textContent = 'فعال شد. در تنظیمات می‌توانی به حالت کلاسیک برگردی.';
        use.textContent = active;
        use.disabled = true;
    });
    try {
        if (helia) sheet = await starlightAsset(HELIA_TURNAROUND, signal);
        else {
            preview = new Image();
            preview.src = builtinCharacterPreviewUrl(slug);
            await preview.decode();
            if (!signal.aborted) sheet = await loadWorldFaces().catch(()=>null);
        }
    } catch {
        if (!signal.aborted) status.textContent = 'تصویر شخصیت در دسترس نیست. پس از اتصال دوباره تلاش کن.';
        return;
    }
    if (signal.aborted || !dialog.open) return;
    const fallback = () => {
        surface?.dispose();
        surface = null;
        focusMode(false);
        focus.disabled = true;
        use.disabled = true;
        spin.disabled = !helia;
        status.textContent = helia ? 'نمای هشت‌جهتهٔ شیت فعال است. این دستگاه رندر سه‌بعدی را اجرا نکرد.' : 'نمای اصلی شخصیت در دسترس است. مدل سه‌بعدی بارگذاری نشد.';
        dirty = true;
    };
    try {
        const model = document.createElement('canvas');
        model.width = 732;
        model.height = 880;
        if (!sheet || !helia && !profile) throw Error('Missing world model');
        surface = new HeliaSurface(model, sheet, { profile });
        focus.disabled = false;
        status.textContent = 'برای چرخاندن ' + name + ' روی تصویر بکش.';
    } catch {
        fallback();
    }
    const scene = backdrop();
    const fade = ctx.createLinearGradient(0,766,0,960);
    fade.addColorStop(0,'#000');
    fade.addColorStop(1,'#0000');
    spin.disabled = !surface && !helia;
    const enabled = settings?.snapshot().worldCharacters === 'on' && (!helia || settings.snapshot().heliaTravel === 'float');
    use.disabled = !surface || enabled;
    use.textContent = enabled ? active : label;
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
        if (surface && !surface.render(rotation,pitch,phase,helia ? .16 : 0,0,helia?1:0,reduced ? 0 : 1,helia?null:{grounded:true})) fallback();
        ctx.clearRect(0,0,840,960);
        ctx.drawImage(scene,0,0);
        const y = !helia ? 42 : reduced ? 0 : -10 * Math.sin(phase);
        if (surface && portrait) {
            const scale = 2.24;
            const face = (26 + (profile?.chin ?? 133) * .68) * 880/448;
            ctx.drawImage(surface.canvas,420-366*scale,391-face*scale,732*scale,880*scale);
            ctx.save();
            ctx.globalCompositeOperation = 'destination-in';
            ctx.fillStyle = fade;
            ctx.fillRect(0,0,840,960);
            ctx.restore();
        } else if (surface) ctx.drawImage(surface.canvas,54,y);
        else if (!helia) ctx.drawImage(preview,0,39,840,840);
        else {
            const slot = [0,1,2,4,3,4,2,1][sector];
            ctx.save();
            ctx.translate(420,54);
            const flip = [1,2,5].includes(sector);
            ctx.scale(flip ? -1 : 1,1);
            ctx.drawImage(sheet,slot*192,0,192,400,-188,0,376,784);
            ctx.restore();
        }
        if (helia && !portrait) drawHeliaRabbit(ctx,218,878,149,1,phase,false,reduced);
        angle.value = !surface && !helia ? '' : String(Math.round((surface ? rotation * 360 / circle : sector * 45)) % 360).padStart(3,'0') + '°';
    };
    request = requestAnimationFrame(render);
}
