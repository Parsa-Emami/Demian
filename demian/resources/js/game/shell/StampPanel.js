import CafeStamps, { stampGoals } from './CafeStamps.js';

const fa = number => number.toLocaleString('fa-IR');
const seal = id => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${stampGoals[id].path}"/></svg>`;

export default class StampPanel {
    constructor(screen, catalog, storage, bus, playingGame) {
        this.book = new CafeStamps(catalog, storage);
        this.screen = screen;
        this.openButton = screen.querySelector('[data-stamp-open]');
        this.panel = screen.querySelector('#cafe-stamp-panel');
        this.toggle = this.panel.querySelector('[data-stamp-switch]');
        this.route = this.panel.querySelector('[data-stamp-route]');
        this.detach = this.book.listen(bus, playingGame);
        this.onClick = event => {
            if (this.openButton.contains(event.target)) {
                this.expand(this.panel.hidden);
                this.screen.querySelector('.demian-library').scrollTop = 0;
            } else if (this.toggle.contains(event.target)) {
                this.book.toggle();
                this.refresh();
            } else {
                const button = event.target.closest('[data-stamp-play]');
                if (button && this.route.contains(button)) this.cards.get(button.dataset.stampPlay)?.launch.click();
            }
        };
        screen.addEventListener('click', this.onClick);
    }

    open() {
        if (!this.book.ids.length) return;
        if (!this.cards) {
            this.cards = new Map();
            for (const id of this.book.ids) {
                const card = this.screen.querySelector(`[data-game-card="${id}"]`);
                const launch = card.querySelector('[data-game-launch]');
                const name = launch.querySelector('.demian-game__caption strong').textContent;
                const badge = document.createElement('span');
                badge.className = 'stamp-mark';
                badge.innerHTML = seal(id);
                launch.querySelector('.demian-game__art').append(badge);
                const description = document.createElement('p');
                description.className = 'stamp-task';
                card.querySelector('.game-card__guide-body')?.prepend(description);
                this.cards.set(id, { launch, name, badge, description });
            }
        }
        this.openButton.hidden = false;
        this.refresh();
    }

    expand(open) {
        this.openButton.setAttribute('aria-expanded', String(open));
        this.panel.hidden = !open;
    }

    refresh() {
        clearTimeout(this.rollover);
        const now = new Date();
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        this.rollover = setTimeout(() => this.refresh(), midnight - now + 100);
        const { enabled, temporary } = this.book;
        const { entries, earned, today, complete, owned, next } = this.book.read(now);
        const progress = `${fa(complete)} از ${fa(today.length)}`;
        this.openButton.querySelector('span').textContent = enabled ? `مهر ${progress}` : 'مهرهای روز';
        this.openButton.setAttribute('aria-label', enabled ? `مهر ${progress}، دفتر مهرهای کافه` : 'مهرهای روز، دفتر مهرهای کافه');
        this.toggle.setAttribute('aria-pressed', String(enabled));
        this.toggle.textContent = enabled ? 'توقف ثبت مهر' : 'شروع ثبت مهر';
        this.panel.querySelector('[data-stamp-title]').textContent = enabled
            ? `${next ? 'دفتر کافه' : 'مسیر امروز کامل شد'} · ${fa(owned)} از ${fa(this.cards.size)} مهر`
            : 'دفتر مهرهای کافه';
        this.panel.querySelector('[data-stamp-note]').textContent = enabled
            ? 'سه پیشنهاد امروز را امتحان کن یا در راهنمای هر بازی هدفش را ببین. ' +
                (temporary ? 'ذخیره در دسترس نیست. مهرها موقت‌اند.' : 'هر روز از هر بازی یک مهر می‌گیری. مهرها روی همین دستگاه می‌مانند.')
            : 'برای گرفتن مهر، ثبت را روشن کن. هر روز سه پیشنهاد تازه داری. مهرها فقط روی همین دستگاه ذخیره می‌شوند.';
        this.route.replaceChildren(...today.map(id => {
            const button = document.createElement('button');
            const name = this.cards.get(id).name;
            const done = earned.includes(id);
            button.type = 'button';
            button.dataset.stampPlay = id;
            button.dataset.state = done ? 'done' : id === next ? 'next' : 'pending';
            button.disabled = !enabled;
            const status = done ? 'مهر خورد' : id === next ? 'پیشنهاد بعدی' : 'بازی';
            button.innerHTML = `<i>${seal(id)}</i><span><strong></strong><small>${stampGoals[id].text}</small></span>`;
            button.querySelector('strong').textContent = done ? `${name} ✓` : name;
            button.setAttribute('aria-label', `${name}، ${stampGoals[id].text} ${status}`);
            return button;
        }));
        for (const [id, { description, badge }] of this.cards) {
            const count = entries[id]?.count ?? 0;
            const done = earned.includes(id);
            badge.hidden = !enabled || !count;
            badge.dataset.ink = done ? 'gold' : 'teal';
            description.hidden = !enabled;
            description.textContent = `${done ? 'مهر امروز ثبت شد' : stampGoals[id].text} · ${fa(count)} مهر در دفتر`;
        }
    }

    showResult(element, gameId) {
        const note = element.querySelector('[data-results-stamp]');
        if (!note) return;
        const { earned, next } = this.book.read();
        note.hidden = !this.book.enabled || !earned.includes(gameId);
        if (note.hidden) return;
        const name = this.cards?.get(next)?.name;
        note.textContent = name ? `مهر امروز ثبت شد. پیشنهاد بعدی، ${name}.` : 'مهر امروز ثبت شد.';
    }

    close() {
        clearTimeout(this.rollover);
        this.expand(false);
    }

    dispose() {
        this.close();
        this.detach();
        this.screen.removeEventListener('click', this.onClick);
    }
}
