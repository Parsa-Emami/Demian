import PracticeVisits, { roundActive } from './PracticeVisits.js';
import DeviceQaSession from './DeviceQaSession.js';
import RuntimeSoakProfiler from './RuntimeSoakProfiler.js';
import TouchQaTracker from './TouchQaTracker.js';
import { evaluateDeviceQaTargets } from './DeviceQaTargets.js';
import { assignUiLayer, UI_LAYER } from '../ui/UiLayer.js';

const RUN_MS = evaluateDeviceQaTargets().checks.fifteenMinutes.targetMs;

function clock(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function fieldRoundActive(id, game) {
    if (!game || game.lessonStep || game.startingRanked || game.ui?.dialog?.open) return false;
    if (id === 'open-world') return game.firstFrameRendered === true && !game.mapOpen
        && game.context?.root?.dataset.sidebarState !== 'expanded';
    if (id === 'coffee-crash') return game.model?.status === 'playing';
    return roundActive(id, game);
}

export default class DeviceQaController {
    constructor(app) {
        this.app = app;
        this.session = new DeviceQaSession();
        this.visits = new PracticeVisits();
        this.onFault = () => {
            if (this.session.running) this.visits.fault = true;
        };
        this.soak = new RuntimeSoakProfiler();
        this.touchQa = new TouchQaTracker();
        this.onInput = event => {
            if (!this.session.running || !event.isTrusted || event.pointerType !== 'touch' || !this.isPlaying()
                || !this.captureGameplay()
                || this.panel.contains(event.target)) return;
            const receivedAt = performance.now();
            const timestamp = event.timeStamp > 1e12 ? event.timeStamp - performance.timeOrigin : event.timeStamp;
            // Only one low-cost sampled pointermove per 75 ms per active finger.
            // Cancel never contributes an input-to-render latency sample.
            if (this.touchQa.observe(event.type, event.pointerId, receivedAt)) {
                this.session.input(timestamp, receivedAt);
            }
        };
        this.onVisibility = event => {
            if (event.type === 'pagehide') this.pageHidden = true;
            if (event.type === 'pageshow') this.pageHidden = false;
            const hidden = document.hidden || this.pageHidden;
            if (hidden) this.launchSequence = null;
            this.session.boundary(hidden ? 'background' : 'foreground');
            this.soak.boundary();
            this.touchQa.boundary();
        };
        this.onResize = () => {
            this.session.boundary(`viewport:${innerWidth}x${innerHeight}`);
            this.soak.boundary();
            this.touchQa.boundary();
        };
    }

    isPlaying() {
        return !this.pageHidden && !document.hidden && this.app.sessionState === 'playing';
    }

    captureGameplay() {
        return !this.session.metadata?.activeRounds || fieldRoundActive(this.app.activeGameId, this.app.activeGame);
    }

    mount() {
        this.panel = assignUiLayer(document.createElement('details'), UI_LAYER.SYSTEM_OVERLAY);
        this.panel.className = 'device-qa';
        this.panel.dataset.deviceQa = '';
        this.panel.dir = 'rtl';
        this.panel.innerHTML = `<summary aria-label="آزمون عملکرد بازی">QA</summary><div class="device-qa__body">
            <div class="device-qa__readings">
                <strong data-qa-verdict></strong>
                <progress data-qa-meter max="${RUN_MS}" value="0" aria-label="زمان بازی فعال از ۱۵ دقیقه"></progress>
                <div data-qa-progress></div>
                <div data-qa-metrics dir="ltr"></div>
            </div>
            <output data-qa-status aria-live="polite">آمادهٔ ثبت در مرورگر</output>
            <label class="device-qa__auto"><input type="checkbox" data-qa-auto-stop>توقف خودکار پس از ۱۵ دقیقه بازی فعال</label>
            <label class="device-qa__auto"><input type="checkbox" data-qa-field>آزمون میدانی · فقط زمان دورهای فعال</label>
            <div class="device-qa__actions">
                <button type="button" data-qa-start>شروع ثبت</button>
                <button type="button" data-qa-stop>توقف ثبت</button>
                <button type="button" data-qa-download>دانلود JSON</button>
            </div>
            <label>مدل دستگاه / نسخه سیستم‌عامل<input data-qa-device maxlength="100"></label>
            <label>مرحله آزمایش<input data-qa-scenario maxlength="100" placeholder="چرخش، تعویض کاراکتر…"></label>
            <button type="button" data-qa-mark>ثبت مرحله</button>
            <div class="device-qa__battery">
                <label>باتری شروع (درصد دستی)<input data-qa-battery-before type="number" min="0" max="100" step="1" placeholder="اختیاری"></label>
                <label>باتری پایان (درصد دستی)<input data-qa-battery-after type="number" min="0" max="100" step="1" placeholder="اختیاری"></label>
            </div>
            <label>گرمای دستگاه پس از ۱۵ دقیقه (مشاهدهٔ دستی)<select data-qa-thermal>
                <option value="not-measured">اندازه‌گیری نشده</option>
                <option value="cool">خنک</option>
                <option value="warm">گرم</option>
                <option value="hot">خیلی گرم</option>
            </select></label>
            <small>آمار مربوط به ارسال فریم در مرورگر است. عملکرد نمایشگر، دما و مصرف باتری نیاز به اندازه‌گیری جداگانه دارند.</small>
        </div>`;
        document.body.append(this.panel);
        this.status = this.panel.querySelector('[data-qa-status]');
        this.autoStop = this.panel.querySelector('[data-qa-auto-stop]');
        this.field = this.panel.querySelector('[data-qa-field]');
        this.panel.ontoggle = () => {
            if (this.panel.open) this.updateProgress();
        };
        this.updateProgress();
        this.panel.querySelector('[data-qa-start]').onclick = event => {
            this.stopAtTarget = event.isTrusted && this.autoStop.checked;
            this.autoStop.checked = this.stopAtTarget;
            this.launchSequence = null;
            const release = document.querySelector('[data-public-game-version]')?.textContent?.trim() || this.app.root.dataset.runtimeVersion;
            this.session.start({ deviceLabel: this.panel.querySelector('[data-qa-device]').value,
                release, sourceCommit: document.querySelector('meta[name="demian-source-commit"]')?.content ?? null,
                ...(this.field.checked ? { activeRounds: true } : {}),
                userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
                runtimeVersion: this.app.root.dataset.runtimeVersion, startedAt: new Date().toISOString(),
                settings: this.app.settings.snapshot() });
            this.visits.start(release);
            this.soak.start();
            this.touchQa.reset();
            this.sampleMemory();
            this.updateProgress();
            this.timer = window.setInterval(() => {
                if (document.hidden || this.pageHidden) return;
                this.sampleMemory();
                if (this.panel.open) this.updateProgress();
            }, 5000);
            this.status.textContent = 'در حال ثبت. پنل را ببند و بازی کن.';
        };
        this.panel.querySelector('[data-qa-mark]').onclick = () => this.session.boundary(this.panel.querySelector('[data-qa-scenario]').value || 'manual');
        this.panel.querySelector('[data-qa-stop]').onclick = () => this.stopRecording();
        this.panel.querySelector('[data-qa-download]').onclick = () => this.download();
        this.unsubscribe = this.app.eventBus.on('session:changed', change => {
            if (change.to === 'loading') {
                this.launchSequence = this.session.running && !document.hidden ? this.app.firstPlayableFrame.pending?.sequence : null;
            }
            if (change.to === 'loading' || change.to === 'results' || change.to === 'menu') this.visits.current = null;
            this.session.boundary(`session:${change.to}:${this.app.activeGameId}`);
            this.soak.boundary();
            this.touchQa.boundary();
        });
        this.unsubscribeFault = this.app.eventBus.on('runtime:error', this.onFault);
        this.unsubscribeSettings = this.app.settings.subscribe(() => {
            this.session.boundary('settings');
            this.soak.boundary();
            this.touchQa.boundary();
        });
        this.unsubscribeLaunch = this.app.eventBus.on('game:first-playable-frame', frame => {
            if (frame.sequence === this.launchSequence && this.isPlaying()) {
                this.session.launch(frame, this.app.characterVisuals?.activeSlug);
            }
            this.launchSequence = null;
        });
        for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
            document.addEventListener(type, this.onInput, { capture: true, passive: true });
        document.addEventListener('visibilitychange', this.onVisibility);
        window.addEventListener('pagehide', this.onVisibility);
        window.addEventListener('pageshow', this.onVisibility);
        window.addEventListener('error', this.onFault);
        window.addEventListener('unhandledrejection', this.onFault);
        window.addEventListener('resize', this.onResize, { passive: true });
    }

    stopRecording(automatic = false) {
        if (!this.session.running) return;
        window.clearInterval(this.timer);
        this.stopAtTarget = false;
        this.autoStop.checked = false;
        this.sampleMemory();
        const report = this.session.stop();
        this.soak.stop();
        this.updateProgress(report);
        this.status.textContent = automatic ? 'ثبت خودکار متوقف شد. فایل آمادهٔ دانلود است.'
            : 'ثبت متوقف شد. فایل آمادهٔ دانلود است.';
    }

    updateProgress(report = this.session.report()) {
        const { running, activeMs = 0, launches } = this.session;
        this.autoStop.disabled = running;
        this.field.disabled = running;
        this.panel.querySelector('[data-qa-start]').disabled = running;
        this.panel.querySelector('[data-qa-stop]').disabled = !running;
        this.panel.querySelector('[data-qa-mark]').disabled = !running;
        this.panel.querySelector('[data-qa-download]').disabled = !launches;
        const latest = launches?.at(-1);
        const left = Math.ceil(Math.max(0, RUN_MS - activeMs) / 1000);
        this.panel.querySelector('[data-qa-meter]').value = Math.min(activeMs, RUN_MS);
        this.panel.querySelector('[data-qa-progress]').textContent =
            `زمان فعال ${clock(Math.floor(activeMs / 1000))} · باقی‌مانده ${clock(left)}`
            + (latest ? ` · آخرین ورود ${(latest.durationMs / 1000).toFixed(2)} ثانیه` : '');
        const result = evaluateDeviceQaTargets(report).checks.sustained60;
        const verdict = this.panel.querySelector('[data-qa-verdict]');
        verdict.dataset.state = result.status;
        const high = report?.frameRates.find(row => row.targetFps === 60 && row.frameIntervalMs.count);
        const rate = high ?? report?.frameRates.find(row => row.frameIntervalMs.count);
        const readings = this.panel.querySelector('[data-qa-metrics]');
        readings.hidden = !rate;
        readings.textContent = rate ? `${rate.averageRenderedFps.toFixed(2)} FPS · P95 ${rate.frameIntervalMs.p95} ms · P99 ${rate.frameIntervalMs.p99} ms` : '';
        if (result.status === 'within-target') verdict.textContent = 'معیار ۶۰ فریم در ثانیه تأمین شد';
        else if (result.status === 'outside-target') verdict.textContent =
            `معیار ۶۰ فریم در ${result.failedMinutes.length} بازه تأمین نشد`;
        else if (!report) verdict.textContent = 'آزمون ۱۵ دقیقه‌ای پایداری ۶۰ فریم';
        else if (rate && !high) verdict.textContent = 'هدف ۳۰ فریم است. آزمون ۶۰ فریم کامل نیست.';
        else verdict.textContent = 'دادهٔ کافی برای ارزیابی ۶۰ فریم ثبت نشده است';
    }

    sampleMemory() {
        this.session.sampleMemory(performance.memory?.usedJSHeapSize);
        if (this.isPlaying()) this.soak.sampleMemory({
            game: this.app.activeGameId,
            jsHeapBytes: performance.memory?.usedJSHeapSize,
            spriteCacheBytes: this.app.characterVisuals?.memorySnapshot()?.cacheBytesEstimated,
            chunkLoaded: this.app.activeGame?.chunkManager?.stats()?.loaded,
        });
    }

    rendered(timestamp) {
        if (this.isPlaying()) {
            const fps = Number(this.app.root.dataset.renderFps);
            if (this.session.running) this.visits.observe(this.app.activeGameId, this.app.activeGame);
            if (this.captureGameplay()) {
                this.session.frame(timestamp, fps,
                    `${this.app.activeGameId}:${this.app.root.dataset.renderQuality}`, this.app.characterVisuals?.activeSlug);
            } else if (this.session.running && this.session.segment) {
                this.session.boundary('round-inactive');
                this.touchQa.boundary();
            }
            this.soak.frame(timestamp, this.app.activeGameId, fps);
        }
    }

    frameWork(milliseconds) {
        if (this.isPlaying()) {
            if (this.captureGameplay()) this.session.sampleFrameWork(milliseconds);
            this.soak.work(milliseconds, this.app.activeGameId, Number(this.app.root.dataset.renderFps));
            if (this.stopAtTarget && this.session.activeMs >= RUN_MS) this.stopRecording(true);
        }
    }

    download() {
        const report = this.session.report();
        if (!report) return;
        report.spriteCache = this.app.characterVisuals?.memorySnapshot() ?? null;
        report.touchSequence = this.touchQa.snapshot();
        report.performanceTargets = evaluateDeviceQaTargets(report);
        const battery = field => {
            const node=this.panel?.querySelector(field);
            if (!node?.value?.trim()) return null;
            const v=Number(node.value);
            return Number.isInteger(v) && v>=0 && v<=100 ? v : null;
        };
        report.manualObservations = {
            batteryStartPercent:battery('[data-qa-battery-before]'),
            batteryEndPercent:battery('[data-qa-battery-after]'),
            thermalSubjective:this.panel?.querySelector('[data-qa-thermal]')?.value ?? 'not-measured',
            measuredByHuman:false,
            note:'Manual, unverified observations; not an OS energy or temperature sensor.',
        };
        report.practiceVisits = this.visits.report();
        report.limitations.push('Opt-in QA only. UTC return days are local to this version. Missing observations are unknown. Faults exclude process kills.');
        report.runtimeSoak = this.soak.report();
        report.openWorld = this.app.activeGame?.chunkManager?.stats() ?? null;
        const scene = this.app.activeGame?.renderer;
        report.staticCanvasCache = this.app.activeGame?.pixelRenderer?.sceneCache?.stats() ?? scene?.scene?.room?.stats?.() ?? null;
        report.circuitPlates = scene?.plates?.stats?.() ?? null;
        report.limitations.push('Sprite cache decoded pixel bytes are estimates for retained references, not native/GPU memory.');
        const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `demian-device-qa-${Date.now()}.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    dispose() {
        this.session.stop();
        this.soak.stop();
        this.unsubscribe?.();
        this.unsubscribeLaunch?.();
        this.unsubscribeSettings?.();
        this.unsubscribeFault?.();
        window.clearInterval(this.timer);
        for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
            document.removeEventListener(type, this.onInput, true);
        this.touchQa.boundary();
        document.removeEventListener('visibilitychange', this.onVisibility);
        window.removeEventListener('pagehide', this.onVisibility);
        window.removeEventListener('pageshow', this.onVisibility);
        window.removeEventListener('error', this.onFault);
        window.removeEventListener('unhandledrejection', this.onFault);
        this.visits.current = null;
        window.removeEventListener('resize', this.onResize);
        this.panel?.remove();
    }
}
