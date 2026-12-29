import BaseScreen from './BaseScreen.js';
import { attachDeliveryActions, inactiveCaseLabel } from '../../leaderboard/CouponDeliveryActions.js';

const digits = new Intl.NumberFormat('fa-IR');
const expiry = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium' });
const timeExpiry = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' });
const couponCode = /^DMC-[A-F0-9]{32}$/;
const amount = value => Number.isSafeInteger(value) && value > 0;

function price(minor, currency) {
    if (!Number.isSafeInteger(minor) || minor < 0 || !/^[A-Z]{3}$/.test(currency)) return 'نامشخص';
    if (currency === 'IRR') return digits.format(minor) + ' ریال';
    const format = new Intl.NumberFormat('fa-IR', { style: 'currency', currency, currencyDisplay: 'code' });
    return format.format(minor / 10 ** format.resolvedOptions().maximumFractionDigits);
}

function terms(coupon) {
    const parts = [];
    if (coupon.source === 'weekly') {
        if (amount(coupon.prize_rank)) parts.push('رتبهٔ جایزه ' + digits.format(coupon.prize_rank));
        if (/^weekly:tehran:\d{4}-\d{2}-\d{2}$/.test(coupon.period_key)) {
            const start = Date.parse(coupon.period_key.slice(-10) + 'T12:00:00Z');
            if (Number.isFinite(start)) parts.push('هفتهٔ ' + expiry.format(start));
        }
    }
    if (coupon.source === 'quiet_hours') parts.push('فقط شعبه ' + (coupon.quiet_branch ?? 'نامشخص'));
    if (amount(coupon.min_order_minor)) parts.push('حداقل خرید ' + price(coupon.min_order_minor, coupon.currency));
    if (amount(coupon.max_discount_minor)) parts.push('سقف تخفیف ' + price(coupon.max_discount_minor, coupon.currency));
    const end = Date.parse(coupon.expires_at);
    if (Number.isFinite(end)) parts.push('اعتبار تا ' + timeExpiry.format(end) + ' به وقت تهران');
    return parts.join(' · ');
}

export default class CouponWalletScreen extends BaseScreen {
    constructor({ service, ...options }) {
        super({ ...options, layer: 'modal' });
        this.service = service;
        this.list = this.element.querySelector('[data-wallet-list]');
        this.status = this.element.querySelector('[data-wallet-status]');
        this.refreshButton = this.element.querySelector('[data-wallet-refresh]');
        this.restoreHint = this.element.querySelector('[data-wallet-restore-hint]');
        this.generation = 0;
        this.owner = null;
        this.onVisibility = () => {
            if (document.hidden && this.owner) {
                this.clear();
                this.status.textContent = 'برای نمایش دوباره، کدها را به‌روزرسانی کن.';
            }
        };
        this.onRefresh = () => void this.load();
        this.onCopy = async event => {
            const button = event.target.closest('[data-wallet-copy]');
            const input = button?.parentElement?.querySelector('[data-wallet-code]');
            const generation = this.generation;
            if (!input || !this.current(generation) || !couponCode.test(input.value)) return;
            try {
                await navigator.clipboard.writeText(input.value);
                if (this.current(generation)) this.status.textContent = 'کد کپی شد.';
            } catch {
                if (this.current(generation)) {
                    input.focus();
                    input.select();
                }
            }
        };
        this.refreshButton?.addEventListener('click', this.onRefresh);
        this.list?.addEventListener('click', this.onCopy);
        document.addEventListener('visibilitychange', this.onVisibility);
    }

    current(generation) {
        if (generation !== this.generation || !this.owner) return false;
        const identity = this.service.identity;
        if (this.service.connected && identity?.token === this.owner.token && identity.player_id === this.owner.player_id) return true;
        this.unauthorized();
        return false;
    }

    unauthorized() {
        this.clear();
        this.status.textContent = 'نشست تغییر کرده است. حساب خود را بررسی کن.';
        if (this.restoreHint) this.restoreHint.hidden = !this.service.needsAccountRestore;
    }

    clear() {
        this.generation++;
        this.owner = null;
        for (const input of this.list.querySelectorAll('[data-wallet-code]')) input.value = '';
        this.list.replaceChildren();
        this.status.textContent = '';
        if (this.refreshButton) this.refreshButton.disabled = false;
        if (this.restoreHint) this.restoreHint.hidden = true;
    }

    async beforeOpen() { await this.load(); }

    async beforeClose() { this.clear(); }

    async load() {
        this.clear();
        const generation = this.generation;
        if (!this.service.connected || !this.service.identity?.token || !this.service.identity?.player_id) {
            this.status.textContent = this.service.connected ? 'حساب خود را باز کنید تا تخفیف‌ها را ببینید.'
                : 'در حالت تمرین امتیازها روی همین دستگاه می‌مانند و کد جایزه صادر نمی‌شود.';
            if (this.restoreHint) this.restoreHint.hidden = !this.service.needsAccountRestore;
            return;
        }

        const { player_id, token } = this.service.identity;
        this.owner = { player_id, token };
        if (this.refreshButton) this.refreshButton.disabled = true;
        try {
            const coupons = await this.service.myCoupons();
            if (!this.current(generation)) return;
            const active = coupons.filter(coupon => ['issued', 'reserved'].includes(coupon.status)
                && typeof coupon.code === 'string' && couponCode.test(coupon.code));
            const history = coupons.map(inactiveCaseLabel).filter(Boolean);
            this.status.textContent = active.length ? 'کد را فقط به صندوق‌دار نشان بده.'
                : history.length ? 'پیگیری درخواست‌های قبلی' : 'هنوز کد تخفیفی نداری.';
            for (const coupon of active) this.list.append(this.createCard(coupon, generation));
            for (const label of history) {
                const item = document.createElement('li');
                item.className = 'wallet-card';
                item.dataset.walletHistory = '';
                item.textContent = label;
                this.list.append(item);
            }
            if (typeof this.service.quietHours === 'function') {
                const offers = await this.service.quietHours().catch(() => null);
                if (!this.current(generation)) return;
                if (offers?.available && Array.isArray(offers.data)) {
                    for (const offer of offers.data) this.list.append(this.createOffer(offer, offers.eligible === true, generation));
                    if (offers.data.length && !active.length && !history.length) this.status.textContent = 'پیشنهادهای ساعات خلوت';
                }
            }
        } catch (error) {
            if (generation !== this.generation) return;
            if (error.status === 401) return this.unauthorized();
            this.clear();
            this.status.textContent = 'کدها بارگیری نشدند. دوباره تلاش کنید.';
        } finally {
            if (generation === this.generation && this.refreshButton) this.refreshButton.disabled = false;
        }
    }

    createOffer(offer, eligible, generation) {
        const card = document.createElement('li');
        card.className = 'wallet-card';
        const title = document.createElement('strong');
        title.textContent = 'ساعات خلوت · ' + digits.format(offer.percent) + '٪';
        const text = document.createElement('p');
        const end = Date.parse(offer.ends_at);
        text.textContent = 'شعبه ' + offer.branch + ' · حداقل خرید ' + price(offer.minimum_minor, offer.currency)
            + ' · سقف ' + price(offer.cap_minor, offer.currency)
            + (Number.isFinite(end) ? ' · تا ' + timeExpiry.format(end) + ' به وقت تهران' : '');
        const claim = document.createElement('button');
        claim.type = 'button';
        claim.className = 'shell-button shell-button--ghost';
        claim.disabled = !eligible;
        claim.textContent = eligible ? 'دریافت کد تخفیف' : 'نیازمند شماره تأییدشده ۴۸ ساعته و سهمیه روزانه';
        claim.addEventListener('click', async () => {
            if (!eligible || claim.disabled || !this.current(generation)) return;
            claim.disabled = true;
            try {
                await this.service.claimQuietHours(offer.id);
                if (this.current(generation)) await this.load();
            } catch (error) {
                if (this.current(generation)) {
                    if (error.status === 401) return this.unauthorized();
                    this.status.textContent = 'دریافت پیشنهاد ممکن نبود؛ اعتبار و سهمیه را دوباره بررسی کنید.';
                    claim.disabled = false;
                }
            }
        });
        card.append(title, text, claim);
        return card;
    }

    createCard(coupon, generation) {
        const card = document.createElement('li');
        card.className = 'wallet-card';
        card.dataset.walletState = coupon.status;
        const title = document.createElement('strong');
        title.textContent = (coupon.source === 'quiet_hours' ? 'تخفیف ساعات خلوت' : coupon.source === 'gift' ? 'هدیهٔ کافه' : 'جایزهٔ هفتگی')
            + ' · ' + digits.format(coupon.discount_percent) + '٪ تخفیف';
        const header = document.createElement('div');
        header.className = 'wallet-card__header';
        const state = document.createElement('span');
        state.className = 'wallet-card__state';
        state.textContent = coupon.status === 'reserved' ? 'رزرو شده در صندوق' : 'صادر شده';
        header.append(title, state);
        const details = document.createElement('p');
        details.className = 'wallet-card__meta';
        details.textContent = terms(coupon);
        const code = document.createElement('textarea');
        code.rows = 2;
        code.readOnly = true;
        code.autocomplete = 'off';
        code.spellcheck = false;
        code.dir = 'ltr';
        code.dataset.walletCode = '';
        code.setAttribute('aria-label', 'کد تخفیف شما');
        code.value = coupon.code;
        code.addEventListener('focus', () => { if (this.current(generation)) code.select(); });
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'shell-button shell-button--ghost';
        copy.dataset.walletCopy = '';
        copy.textContent = 'کپی';
        const row = document.createElement('div');
        row.className = 'wallet-card__code';
        row.append(code, copy);
        card.append(header, details, row);
        attachDeliveryActions(card, coupon, this.service, () => this.current(generation), () => this.unauthorized());
        return card;
    }

    dispose() {
        this.clear();
        document.removeEventListener('visibilitychange', this.onVisibility);
        this.refreshButton?.removeEventListener('click', this.onRefresh);
        this.list?.removeEventListener('click', this.onCopy);
        super.dispose();
    }
}
