import { COFFEE_SCORE_ATTACK } from '../../content/WeeklyContent.js';
import { RECORD_GAMES, recordHeading, formatGameRecord } from '../../leaderboard/GameRecord.js';
import BaseScreen from './BaseScreen.js';
import SkillLeaguePanel from '../../leaderboard/SkillLeaguePanel.js';
import { remainingWeeklySeconds, formatWeeklyCountdown } from '../../leaderboard/WeeklyCountdown.js';
import { weeklyView, matchWeeklyBoard, entryDeadline, qualificationText, personalStanding, boardSummary } from '../../leaderboard/WeeklyStandings.js';

export default class LeaderboardScreen extends BaseScreen {
    constructor({ service, ...options }) {
        super({ ...options, layer: 'modal' });
        this.service = service;
        this.generation = 0;
        this.period = this.element.querySelector('[data-ranking-period]');
        this.practiceOption = document.createElement('option');
        this.practiceOption.value = 'practice';
        this.practiceOption.textContent = 'تمرین Dino Run (بدون جایزه)';
        this.period.append(this.practiceOption);
        this.game = this.element.querySelector('[data-ranking-game]');
        this.week = this.element.querySelector('[data-ranking-week]');
        this.weekWrap = this.element.querySelector('[data-ranking-week-wrap]');
        this.scoreHeading = this.element.querySelector('[data-ranking-score-heading]');
        this.gameHeading = this.element.querySelector('[data-ranking-game-heading]');
        this.weeksLoaded = false;
        this.body = this.element.querySelector('[data-ranking-rows]');
        this.status = this.element.querySelector('[data-ranking-status]');
        this.skillLeagues = new SkillLeaguePanel(this.service, this.status, this.week);
        this.progressPanels = [];
        this.countdown = this.element.querySelector('[data-ranking-countdown]');
        this.info = this.element.querySelector('[data-ranking-info]');
        this.defaultInfo = this.info.textContent;
        this.personalBest = this.element.querySelector('[data-ranking-personal-best]');
        this.form = this.element.querySelector('[data-ranking-name-form]');
        this.recovery = this.element.querySelector('[data-ranking-recovery]');
        this.recoveryForm = this.element.querySelector('[data-ranking-recover-form]');
        this.loginForm = this.element.querySelector('[data-ranking-login-form]');
        this.passwordForm = this.element.querySelector('[data-ranking-password-form]');
        this.issueRecovery = this.element.querySelector('[data-ranking-issue-recovery]');
        this.recoveryLink = this.element.querySelector('[data-ranking-recovery-link]');
        this.recoveryStatus = this.element.querySelector('[data-ranking-recovery-status]');
        this.deleteAccount = this.element.querySelector('[data-ranking-delete-account]');
        this.exportAccount = this.element.querySelector('[data-ranking-export-account]');
        this.issueBackup = this.element.querySelector('[data-ranking-issue-backup]');
        this.backupCode = this.element.querySelector('[data-ranking-backup-code]');
        this.timer = null;
        this.snapshot = null;
        this.receivedAtMs = 0;
        this.nextRefreshAt = 0;
        this.loading = false;
        this.lastForcedRolloverKey = null;
        this.onPeriod = () => { this.configureMode(); void this.load(); };
        this.onGame = () => void this.switchGame();
        this.onWeek = () => this.load();
        this.onSubmit = async event => {
            event.preventDefault();
            const button = this.form.querySelector('button');
            button.disabled = true;
            try {
                await this.service.rename(this.form.elements.display_name.value);
                this.status.textContent = 'نام نمایشی ذخیره شد.';
            } catch (error) {
                this.status.textContent = error.message;
            } finally {
                button.disabled = false;
            }
        };
        this.onIssueRecovery = async () => {
            this.issueRecovery.disabled = true;
            this.recoveryLink.value = '';
            try {
                const link = await this.service.issueRecoveryLink();
                this.recoveryLink.value = link;
                this.recoveryLink.focus();
                this.recoveryLink.select();
                const expires = Date.parse(this.service.recoveryExpiresAt ?? '');
                this.recoveryStatus.textContent = 'لینک یک‌بارمصرف است و ' +
                    (Number.isFinite(expires)
                        ? 'تا ' + new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium',
                            timeStyle: 'short' }).format(expires) + ' اعتبار دارد. '
                        : 'تاریخ انقضای آن را سرور تعیین می‌کند. ') +
                    'آن را امن نگهداری کن؛ ساخت لینک تازه، قبلی را باطل می‌کند.';
            } catch (error) {
                this.recoveryStatus.textContent = error.message;
            } finally {
                this.issueRecovery.disabled = false;
            }
        };
        this.onRecover = async event => {
            event.preventDefault();
            const button = this.recoveryForm.querySelector('button[type="submit"]');
            button.disabled = true;
            try {
                const code = this.recoveryForm.elements.recovery_code.value;
                const newPassword = this.recoveryForm.elements.new_password?.value ?? '';
                const confirmation = this.recoveryForm.elements.new_password_confirmation?.value ?? '';
                if (newPassword && newPassword !== confirmation) {
                    throw new Error('رمز جدید و تکرار آن یکسان نیستند.');
                }
                const recovered = await this.service.recoverAccount(code,
                    newPassword || null);
                this.recoveryForm.reset();
                this.form.elements.display_name.value = recovered.display_name;
                this.resetPlayerPanels();
                await this.load();
                this.backupCode.value = '';
                this.recoveryStatus.textContent = 'حساب بازیابی شد؛ نشست قبلی، لینک کوتاه‌مدت و کد پشتیبان مصرف شدند. ' +
                    'اگر رمز تازه تعیین کردی، کد پشتیبان جدید بساز.';
            } catch (error) {
                this.recoveryStatus.textContent = error.message;
            } finally {
                button.disabled = false;
            }
        };
        this.onLogin = async event => {
            event.preventDefault();
            const button = this.loginForm.querySelector('button[type="submit"]');
            button.disabled = true;
            try {
                const fields = this.loginForm.elements;
                const result = await this.service.loginWithPassword(
                    fields.contact_type.value, fields.contact_value.value, fields.password.value);
                this.form.elements.display_name.value = result.display_name;
                this.resetPlayerPanels();
                this.loginForm.reset();
                this.recoveryStatus.textContent = 'ورود بدون پیامک انجام شد؛ نشست قبلی این حساب منقضی شد.';
                await this.load();
            } catch (error) {
                this.recoveryStatus.textContent = error.status === 401
                    ? 'اطلاعات ورود معتبر نیست.' : error.status === 429
                        ? 'تلاش‌های ورود بیش از حد مجاز است؛ بعداً امتحان کن.'
                        : error.message;
            } finally {
                this.loginForm.elements.password.value = '';
                button.disabled = false;
            }
        };
        this.onSetPassword = async event => {
            event.preventDefault();
            const button = this.passwordForm.querySelector('button[type="submit"]');
            button.disabled = true;
            try {
                const fields = this.passwordForm.elements;
                if (fields.password.value !== fields.password_confirmation.value) {
                    throw new Error('رمز عبور و تکرار آن باید یکسان باشند.');
                }
                await this.service.setAccountPassword(fields.password.value,
                    fields.password_confirmation.value, fields.current_password.value);
                this.passwordForm.reset();
                this.recoveryStatus.textContent = 'رمز عبور ذخیره شد. از این پس ورود بدون پیامک امکان‌پذیر است.';
            } catch (error) {
                this.recoveryStatus.textContent = error.status === 403
                    ? 'رمز عبور فعلی معتبر نیست.' : error.message;
            } finally {
                this.passwordForm.reset();
                button.disabled = false;
            }
        };
        this.onDeleteAccount = async () => {
            if (!globalThis.confirm?.('حساب، تمام رکوردهای جهانی و داده‌های این دستگاه برای همیشه حذف می‌شوند. ادامه می‌دهی؟')) return;
            this.deleteAccount.disabled = true;
            try {
                await this.service.eraseAccount();
                this.recoveryLink.value = '';
                this.backupCode.value = '';
                this.recoveryForm.reset();
                this.recoveryStatus.textContent = 'حساب و داده‌های آن پس از تأیید سرور حذف شدند.';
                this.form.elements.display_name.value = this.service.displayName;
                this.resetPlayerPanels();
                await this.load();
            } catch (error) {
                this.recoveryStatus.textContent = error.message;
            } finally {
                this.deleteAccount.disabled = false;
            }
        };
        this.onIssueBackup = async () => {
            this.issueBackup.disabled = true;
            this.backupCode.value = '';
            try {
                this.backupCode.value = await this.service.issueBackupCode();
                this.backupCode.focus();
                this.backupCode.select();
                const expires = Date.parse(this.service.backupExpiresAt ?? '');
                this.recoveryStatus.textContent = 'کد پشتیبان یک‌بارمصرف را خارج از دستگاه امن نگهدار. انقضا: ' +
                    (Number.isFinite(expires)
                        ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium',
                            timeStyle: 'short' }).format(expires) : 'طبق زمان سرور') +
                    '. ساخت کد تازه، کد قبلی را باطل می‌کند.';
            } catch (error) {
                this.recoveryStatus.textContent = error.message;
            } finally {
                this.issueBackup.disabled = false;
            }
        };
        this.onExportAccount = async () => {
            if (!this.exportAccount) return;
            this.exportAccount.disabled = true;
            try {
                // Only a private, explicit user gesture creates this local file.
                // Never send account JSON to analytics or browser storage.
                const snapshot = await this.service.accountData();
                const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                try {
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'demian-account-summary.json';
                    document.body.append(link);
                    link.click();
                    link.remove();
                    this.recoveryStatus.textContent = 'خلاصه اطلاعات حساب دانلود شد؛ فایل شامل کلید ورود یا کد تخفیف نیست.';
                } finally {
                    setTimeout(() => URL.revokeObjectURL(url), 2500);
                }
            } catch (error) {
                this.recoveryStatus.textContent = error.message;
            } finally {
                this.exportAccount.disabled = false;
            }
        };
        this.exportAccount?.addEventListener('click', this.onExportAccount);
        this.issueBackup?.addEventListener('click', this.onIssueBackup);
        this.deleteAccount?.addEventListener('click', this.onDeleteAccount);
        this.issueRecovery.addEventListener('click', this.onIssueRecovery);
        this.recoveryForm.addEventListener('submit', this.onRecover);
        this.loginForm?.addEventListener('submit', this.onLogin);
        this.passwordForm?.addEventListener('submit', this.onSetPassword);
        this.period.addEventListener('change', this.onPeriod);
        this.game?.addEventListener('change', this.onGame);
        this.week?.addEventListener('change', this.onWeek);
        this.form.addEventListener('submit', this.onSubmit);
    }

    async openProgressPanels() {
        if (this.service.connected && this.progressPanels.length === 0) {
            const generation = this.generation;
            try {
                const { mountPlayerProgressPanels } = await import('../../leaderboard/PlayerProgressPanels.js');
                if (generation !== this.generation) return;
                if (this.progressPanels.length === 0) {
                    this.progressPanels = mountPlayerProgressPanels(this.service, this.skillLeagues.root);
                }
            } catch {
                return;
            }
        }
        for (const panel of this.progressPanels) panel.open();
    }

    resetPlayerPanels() {
        this.skillLeagues.reset();
        for (const panel of this.progressPanels) panel.reset();
    }

    async beforeOpen() {
        this.skillLeagues.open();
        await this.openProgressPanels();
        this.form.elements.display_name.value = this.service.displayName;
        this.issueRecovery.disabled = !this.service.connected;
        this.issueBackup.disabled = !this.service.connected;
        this.backupCode.value = '';
        this.deleteAccount.disabled = !this.service.connected;
        if (this.exportAccount) this.exportAccount.disabled = !this.service.connected || !this.service.identity?.token;
        for (const control of this.recoveryForm.elements) control.disabled = !this.service.connected;
        for (const control of this.loginForm?.elements ?? []) control.disabled = !this.service.connected;
        for (const control of this.passwordForm?.elements ?? []) control.disabled = !this.service.connected || !this.service.identity?.token;
        this.recoveryForm.elements.recovery_code.value = this.service.recoveryOffer ?? '';
        this.recoveryLink.value = '';
        this.recoveryStatus.textContent = this.service.recoveryOffer
            ? 'کد بازیابی لینک شناسایی شد؛ برای تعویض حساب روی «بازیابی حساب» بزنید.'
            : this.service.needsAccountRestore
                ? 'حساب قبلی در این نشست باز نیست. برای حفظ رکوردهای آن باید با کد بازیابی وارد شوی.'
                : 'توکن ورود فقط در نشست مرورگر نگهداری می‌شود. قبل از بستن مرورگر، لینک بازیابی را دریافت و امن ذخیره کن.';
        this.onlineGames = new Set(this.service.connected ? ['dino-run'] : []);
        this.deviceOnly = false;
        this.period.value = this.service.connected ? 'weekly' : 'device';
        if (this.game) {
            for (const option of this.game.options) option.disabled = option.value === 'all-games' && !this.service.connected;
            this.game.value = RECORD_GAMES.includes(this.preferredGame) ? this.preferredGame
                : this.service.connected ? 'all-games' : 'dino-run';
            this.preferredGame = null;
            if (this.service.connected) {
                try {
                    const catalog = await this.service.games();
                    for (const game of catalog.games ?? []) if (game.ranked === true) this.onlineGames.add(game.game_id);
                } catch {}
            }
        }
        this.snapshot = null;
        this.lastForcedRolloverKey = null;
        this.nextRefreshAt = this.monotonicNow() + 60000;
        this.weeksLoaded = false;
        this.week.value = '';
        this.configureMode();
        if (this.service.pending) await this.service.retry();
        if (this.service.connected) await this.loadWeeks();
        await this.load();
        if (this.timer == null) this.timer = setInterval(() => this.tick(), 1000);
    }

    configureMode() {
        const game = this.game?.value ?? 'dino-run';
        const shared = this.service.connected && game === 'all-games';
        const deviceOnly = !shared && !this.onlineGames?.has(game);
        for (const option of this.period.options) option.disabled = option.value === 'practice'
            ? game !== 'dino-run' : deviceOnly && option.value !== 'device';
        if (this.practiceOption) this.practiceOption.hidden = game !== 'dino-run';
        if (deviceOnly && (this.period.value !== 'practice' || game !== 'dino-run')) this.period.value = 'device';
        else if (!deviceOnly && (this.deviceOnly || (this.period.value === 'practice' && game !== 'dino-run'))) this.period.value = 'weekly';
        this.deviceOnly = deviceOnly;
        const supportsHistory = shared || (!deviceOnly && game === 'cafe-drift' && this.period.value === 'weekly');
        this.weekWrap.hidden = !supportsHistory;
        this.week.disabled = !supportsHistory;
        this.period.disabled = shared;
        if (shared) this.period.value = 'weekly';
        this.gameHeading.hidden = !shared;
        this.scoreHeading.textContent = recordHeading(game, this.period.value);
        this.lastForcedRolloverKey = null;
    }

    async loadWeeks() {
        if (this.weeksLoaded || !this.service.connected || !this.week) return;
        // The archived week list comes from the server; no arbitrary client
        // timestamps can select future periods or forge a game season.
        const first = document.createElement('option');
        first.value = '';
        first.textContent = 'این هفته (زنده)';
        this.week.replaceChildren(first);
        try {
            const weeks = await this.service.weeklyWeeks();
            if (this.week.firstChild !== first) return;
            for (const week of weeks) {
                if (week.status === 'current' || !/^\d{4}-\d{2}-\d{2}$/.test(week.week)) continue;
                const option = document.createElement('option');
                option.value = week.week;
                option.textContent = 'هفته ' + week.week
                    + (week.status === 'finalized' ? ' · نهایی' : ' · در انتظار تسویه');
                this.week.append(option);
            }
            this.weeksLoaded = true;
        } catch {
            if (this.week.firstChild === first) this.weeksLoaded = false;
        }
    }

    async switchGame() {
        this.week.value = '';
        this.configureMode();
        if (!this.week.disabled) await this.loadWeeks();
        await this.load();
    }

    monotonicNow() { return globalThis.performance?.now?.() ?? Date.now(); }

    tick() {
        const remaining = this.renderCountdown();
        if (this.element.hidden || globalThis.document?.visibilityState === 'hidden') return;
        const now = this.monotonicNow();
        // Poll every minute; at the weekly rollover refresh as soon as the
        // clock reaches zero instead of displaying the expired week's ranks.
        const expiredKey = this.snapshot?.period_key;
        if (remaining === 0 && this.period.value === 'weekly'
            && (this.week.disabled || this.week.value === '') && expiredKey
            && this.lastForcedRolloverKey !== expiredKey) {
            // At most one extra request per expired season, even if a stale API
            // response keeps reporting the previous boundary for a few seconds.
            this.lastForcedRolloverKey = expiredKey;
            this.nextRefreshAt = now;
            this.weeksLoaded = false;
            if (!this.week.disabled) void this.loadWeeks();
        }
        if (!this.loading && now >= this.nextRefreshAt) void this.load();
    }

    renderCountdown() {
        const isWeekly = this.period.value === 'weekly' && this.service.connected
            && (this.week.disabled || this.week.value === '');
        this.countdown.hidden = !isWeekly;
        if (!isWeekly) return null;
        const now = this.monotonicNow();
        const remaining = remainingWeeklySeconds(this.snapshot, this.receivedAtMs, now);
        const cutoff = entryDeadline(this.snapshot, this.schedule, now, this.receivedAtMs, this.scheduleAtMs);
        this.countdown.textContent = remaining == null
            ? 'زمان پایان هفته در انتظار سرور'
            : remaining === 0 ? 'دوره به پایان رسید. در انتظار جدول هفتهٔ جدید…'
            : 'تا پایان رقابت این هفته ' + formatWeeklyCountdown(remaining)
                + (cutoff == null ? '' : cutoff === 0 ? ' · مهلت شروع دور تازه تمام شد'
                    : ' · فرصت شروع دور تازه ' + formatWeeklyCountdown(cutoff));
        return remaining;
    }

    async load() {
        const generation = ++this.generation;
        this.loading = true;
        this.nextRefreshAt = this.monotonicNow() + 60000;
        this.status.textContent = 'در حال دریافت امتیازهای تأییدشده…';
        this.personalBest.textContent = '';
        this.body.replaceChildren();
        this.schedule = null;
        this.info.textContent = '';
        this.snapshot = null;
        this.renderCountdown();
        try {
            const activeGame = this.game?.value ?? 'dino-run';
            const shared = activeGame === 'all-games' && this.service.connected;
            const { token, player_id } = this.service.identity ?? {};
            const chosenWeek = !this.week.disabled ? this.week.value : '';
            const view = shared ? await weeklyView(this.service, chosenWeek) : null;
            const ownScore = shared
                ? view.own
                : !['device', 'practice'].includes(this.period.value) && ['dino-run', 'cafe-drift'].includes(activeGame)
                    ? this.service.personalBest(this.period.value, activeGame, chosenWeek) : Promise.resolve(null);
            const result = shared
                ? view.board
                : await this.service.list(this.period.value, activeGame, chosenWeek);
            if (generation !== this.generation) return;
            if (shared && !matchWeeklyBoard(result, chosenWeek)) {
                this.status.textContent = 'جدول دریافتی با هفتهٔ انتخابی تطابق ندارد. در انتظار به‌روزرسانی…';
                return;
            }
            this.scoreHeading.textContent = recordHeading(activeGame, this.period.value, result.rules_version);
            this.snapshot = result.mode === 'online' && (!chosenWeek || result.is_current) ? result : null;
            this.receivedAtMs = this.monotonicNow();
            if (shared) {
                this.info.textContent = [boardSummary(result), this.defaultInfo].filter(Boolean).join(' ');
                if (!chosenWeek) {
                    void this.service.weeklySchedule().then(schedule => {
                        if (generation !== this.generation) return;
                        this.schedule = schedule;
                        this.scheduleAtMs = this.monotonicNow();
                        this.renderCountdown();
                    }).catch(() => {});
                }
                this.status.textContent = result.status === 'finalized'
                    ? 'جدول نهایی و آرشیوشده · امتیازهای تأییدشده و نسخه ثابت قوانین'
                    : result.status === 'live_preview'
                        ? 'رتبه‌بندی زنده بر پایهٔ نتایج تأییدشده · موقت؛ مبنای جایزه نیست'
                        : 'نتایج این دوره هنوز تسویه یا نهایی نشده‌اند.';
                if (result.status !== 'archive_pending' && !result.data?.length) {
                    this.status.textContent += ' هنوز امتیازی ثبت نشده است.';
                }
            } else {
                this.status.textContent = result.mode === 'practice'
                    ? 'رکوردهای تمرینی Dino Run روی این دستگاه؛ بدون رتبه جهانی یا جایزه.'
                    : result.mode === 'device'
                    ? 'رکوردهای همین مرورگر؛ ثبت جهانی نشده‌اند.'
                    : result.status === 'finalized'
                        ? 'نتیجهٔ نهایی این هفته · ثبت‌شده در آرشیو دمیان'
                        : result.status === 'archive_pending'
                            ? 'نتیجهٔ این هفته هنوز نهایی نشده است.'
                            : 'رکوردهای تأییدشده سرور · شروع هفته شنبه ساعت ۰۰:۰۰ تهران';
                if (activeGame === 'cafe-drift' && result.competition) {
                    const { accepting_starts, prizes } = result.competition;
                    this.status.textContent += accepting_starts ? ' · رقابت باز است' : ' · ثبت دور جدید بسته است';
                    if (prizes === 'campaign_active') this.status.textContent += ' · کمپین جایزه فعال است';
                    if (prizes === 'campaign_pending') this.status.textContent += ' · کمپین جایزه منتظر فعال‌سازی است';
                    if (prizes === 'unavailable') this.status.textContent += ' · این دوره بدون جایزه است';
                }
                if (result.mode === 'online' && activeGame === 'coffee-crash'
                    && result.rules_version === COFFEE_SCORE_ATTACK.version) {
                    this.status.textContent += ` · بهترین امتیاز در ${new Intl.NumberFormat('fa-IR').format(COFFEE_SCORE_ATTACK.moves)} حرکت`;
                }
                if (!result.data?.length) this.status.textContent += ' هنوز رکوردی ثبت نشده است.';
            }
            for (const row of result.data ?? []) {
                const tr = document.createElement('tr');
                if (this.service.identity?.player_id === row.player_id) tr.dataset.myRow = 'true';
                const cells = [Number.isSafeInteger(row.rank) ? row.rank : '—', row.display_name,
                    formatGameRecord(activeGame, row, result.rules_version, result.mode)];
                for (const value of cells) {
                    const td = document.createElement('td');
                    td.textContent = typeof value === 'number' && Number.isFinite(value)
                        ? new Intl.NumberFormat('fa-IR').format(value)
                        : String(value ?? '—');
                    tr.append(td);
                }
                if (shared) {
                    const td = document.createElement('td');
                    td.textContent = String(row.source_game_id ?? '—');
                    const note = document.createElement('small');
                    note.className = 'ranking-panel__mode';
                    note.dataset.qualified = String(row.qualified === true);
                    note.textContent = qualificationText(row, result);
                    td.append(note);
                    tr.append(td);
                }
                this.body.append(tr);
            }
            this.renderCountdown();
            const own = await ownScore;
            if (generation !== this.generation) return;
            if (this.service.identity?.token !== token || this.service.identity?.player_id !== player_id) {
                this.personalBest.textContent = 'نشست تغییر کرده است. برای دیدن رتبهٔ شخصی، جدول را دوباره باز کن.';
                return;
            }
            if (shared) {
                if (!this.service.identity?.token) {
                    this.personalBest.textContent = 'برای نمایش رتبه دقیق خود، حساب آنلاین را بازیابی کنید.';
                } else {
                    this.personalBest.textContent = personalStanding(result, own);
                }
            } else {
                this.personalBest.textContent = result.mode === 'online' && !['dino-run', 'cafe-drift'].includes(activeGame)
                    ? 'این جدول فقط نتایج تأییدشده توسط سرور را نمایش می‌دهد.'
                    : result.mode === 'online'
                        ? own?.best
                            ? 'رتبهٔ شما: ' + new Intl.NumberFormat('fa-IR').format(own.my_rank)
                                + ' از ' + new Intl.NumberFormat('fa-IR').format(own.participants ?? 0)
                                + ' · رکورد: ' + new Intl.NumberFormat('fa-IR').format(own.best.score)
                                + (activeGame === 'cafe-drift' && Number.isSafeInteger(own.points_to_overtake)
                                    ? ' · تا عبور از رتبهٔ بعدی: ' + new Intl.NumberFormat('fa-IR').format(own.points_to_overtake) + ' امتیاز'
                                    : '')
                            : 'هنوز رکورد تأییدشده‌ای برای این دوره نداری.'
                        : '';
            }
        } catch {
            if (generation === this.generation) {
                this.status.textContent = 'سرور در دسترس نیست. اتصال را بررسی کن یا «این دستگاه» را انتخاب کن.';
                this.renderCountdown();
            }
        } finally {
            if (generation === this.generation) this.loading = false;
        }
    }

    async beforeClose() {
        this.resetPlayerPanels();
        this.generation++;
        this.loading = false;
        this.snapshot = null;
        this.personalBest.textContent = '';
        this.schedule = null;
        this.recoveryLink.value = '';
        this.backupCode.value = '';
        this.loginForm?.reset();
        this.passwordForm?.reset();
        if (this.timer != null) clearInterval(this.timer);
        this.timer = null;
    }

    dispose() {
        this.skillLeagues.dispose();
        for (const panel of this.progressPanels) panel.dispose();
        this.generation++;
        if (this.timer != null) clearInterval(this.timer);
        this.timer = null;
        this.issueBackup?.removeEventListener('click', this.onIssueBackup);
        this.deleteAccount?.removeEventListener('click', this.onDeleteAccount);
        this.issueRecovery.removeEventListener('click', this.onIssueRecovery);
        this.recoveryForm.removeEventListener('submit', this.onRecover);
        this.loginForm?.removeEventListener('submit', this.onLogin);
        this.passwordForm?.removeEventListener('submit', this.onSetPassword);
        this.period.removeEventListener('change', this.onPeriod);
        this.game?.removeEventListener('change', this.onGame);
        this.form.removeEventListener('submit', this.onSubmit);
        this.week?.removeEventListener('change', this.onWeek);
        super.dispose();
    }
}
