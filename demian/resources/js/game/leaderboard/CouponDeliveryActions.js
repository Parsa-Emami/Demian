const numbers = new Intl.NumberFormat('fa-IR');
const categories = [
    ['invalid_code', 'کد پذیرفته نشد'],
    ['redemption', 'مشکل هنگام استفاده در صندوق'],
    ['terms', 'ابهام در شرایط تخفیف'],
    ['not_received', 'کد را دریافت نکردم'],
    ['other', 'موضوع دیگر'],
];
const caseLabels = new Map([
    ['open', 'در حال بررسی'],
    ['resolved', 'رسیدگی شد'],
    ['rejected', 'درخواست رد شد'],
]);
const inactiveStates = new Map([
    ['expired', 'کد منقضی شده'],
    ['redeemed', 'کد استفاده شده'],
    ['revoked', 'کد باطل شده'],
]);
const validId = id => Number.isSafeInteger(id) && id > 0;
const caseLabel = (id, status) => 'پیگیری ' + numbers.format(id) + ' · ' + (caseLabels.get(status) ?? 'وضعیت نامشخص');

export function inactiveCaseLabel({ support_enabled, status, case_id, case_status }) {
    const state = inactiveStates.get(status);
    if (!state || support_enabled !== true || !validId(case_id)) return '';
    return caseLabel(case_id, case_status) + ' · ' + state;
}

const button = (label, action) => {
    const node = document.createElement('button');
    node.className = 'shell-button shell-button--ghost';
    node.type = 'button';
    node.textContent = label;
    node.dataset.walletAction = action;
    return node;
};

export function attachDeliveryActions(card, { support_enabled, coupon_id, acknowledged_at, case_id, case_status },
    service, current, onUnauthorized) {
    if (support_enabled !== true || !validId(coupon_id)) return;
    const root = document.createElement('div');
    root.className = 'wallet-card__service';
    const feedback = document.createElement('p');
    feedback.className = 'wallet-card__meta';
    feedback.setAttribute('role', 'status');
    feedback.textContent = acknowledged_at ? 'دریافت کد را تأیید کردی.' : 'تأیید دریافت، کد را مصرف نمی‌کند.';
    if (!acknowledged_at) {
        const receipt = button('تأیید دریافت کد', 'acknowledge');
        receipt.addEventListener('click', async () => {
            if (!current() || receipt.disabled) return;
            receipt.disabled = true;
            try {
                const result = await service.acknowledgeCoupon(coupon_id);
                if (!current()) return;
                if (result?.coupon_id !== coupon_id || !Number.isFinite(Date.parse(result.acknowledged_at))) throw Error('Invalid receipt');
                receipt.textContent = 'دریافت کد تأیید شد';
                feedback.textContent = 'این رسید فقط دریافت کد را ثبت می‌کند.';
            } catch (error) {
                if (!current()) return;
                if (error.status === 401) return onUnauthorized();
                feedback.textContent = 'رسید تأیید نشد. دوباره تلاش کن.';
                receipt.disabled = false;
            }
        });
        root.append(receipt);
    }
    root.append(feedback);
    card.append(root);
    const ticket = document.createElement('p');
    ticket.className = 'wallet-card__meta';
    ticket.setAttribute('role', 'status');
    if (validId(case_id)) ticket.textContent = caseLabel(case_id, case_status);
    root.append(ticket);
    if (case_status === 'open' || !globalThis.crypto?.randomUUID) return;

    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'مشکل در استفاده از تخفیف';
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'موضوع درخواست رسیدگی');
    for (const [value, label] of categories) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        select.append(option);
    }
    const report = button('ثبت درخواست رسیدگی', 'report');
    let pending = null;
    report.addEventListener('click', async () => {
        if (!current() || report.disabled) return;
        report.disabled = true;
        select.disabled = true;
        try {
            if (pending?.category !== select.value) pending = { category: select.value, key: crypto.randomUUID() };
            const response = await service.reportCoupon(coupon_id, pending.category, '', pending.key);
            if (!current()) return;
            if (!validId(response?.case_id) || !caseLabels.has(response.status)) throw Error('Invalid status');
            ticket.textContent = caseLabel(response.case_id, response.status);
            details.remove();
        } catch (error) {
            if (!current()) return;
            if (error.status === 401) return onUnauthorized();
            if (error.status === 409) {
                ticket.textContent = 'درخواست دیگری در جریان است. کدها را به‌روزرسانی کن.';
                details.remove();
                return;
            }
            ticket.textContent = error.status === 429
                ? 'به سقف درخواست‌ها رسیده‌ای. بعداً تلاش کن.'
                : 'پاسخ قطعی دریافت نشد. دوباره تلاش کن.';
            select.disabled = false;
            report.disabled = false;
        }
    });
    details.append(summary, select, report);
    root.append(details);
}
