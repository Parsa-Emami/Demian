import { gameInsignia } from '../GameInsignia.js';
import BaseScreen from './BaseScreen.js';
import StampPanel from '../StampPanel.js';
import { coverPreview } from '../../catalog/GameCatalog.js';
import { gameExperience } from '../../design/GameExperience.js';
import { preloadFbxCafeArt } from '../../rendering2d/FbxCafeAssets.js';
import { optionalAssetPolicy } from '../../characters/runtime/MobileNetworkPolicy.js';
import { prewarmCriticalGameSprite } from '../../performance/GameAssetWarmup.js';

export const shouldWarmOpenWorldPreview = policy =>
    policy?.deferBackground === false && policy.reason === 'normal';

function escape(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function renderGameGuide(game) {
    const guide = gameExperience(game.id);
    if (!guide) return '';
    const steps = guide.tutorialFa.map(step => `<li>${escape(step)}</li>`).join('');
    return `
        <div class="game-card__guide" data-game-design-guide="${escape(game.id)}">
            <details class="game-card__guide-details" name="demian-library-guide">
                <summary aria-haspopup="dialog" aria-label="راهنمای ${escape(game.title)}" title="راهنمای بازی">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.4 2.4 0 1 1 4.7 1c-.7 1-2.4 1.3-2.4 3m0 3h.01"/></svg>
                </summary>
                <dialog class="chapter-guide" data-game-dialog="guide" aria-label="راهنمای ${escape(game.subtitle)}">
                    <header>
                        <strong>${escape(game.subtitle)}</strong>
                        <button type="button" data-guide-close>بستن</button>
                    </header>
                    <div class="game-card__guide-body" tabindex="0">
                        <p class="game-card__goal"><strong>هدف:</strong> ${escape(guide.goalFa)}</p>
                        <ol class="game-card__learning-steps" aria-label="سه گام شروع بازی">${steps}</ol>
                        <p><strong>لمس:</strong> ${escape(guide.controls.touchFa)}</p>
                        <p><strong>کیبورد:</strong> ${escape(guide.controls.keyboardFa)}</p>
                        <button type="button" aria-expanded="false" data-guide-more>سطح‌ها و حالت‌های بازی</button>
                        <div data-guide-modes hidden>
                            <p><strong>شروع:</strong> ${escape(guide.difficultyFa.intro)}</p>
                            <p><strong>تمرین:</strong> ${escape(guide.difficultyFa.practice)}</p>
                            <p><strong>مهارت:</strong> ${escape(guide.difficultyFa.mastery)}</p>
                            <p class="game-card__mode-note"><strong>تمرینی:</strong> ${escape(guide.modes.practiceFa)}</p>
                            <p class="game-card__mode-note"><strong>رقابتی:</strong> ${escape(guide.modes.rankedFa)}</p>
                        </div>
                    </div>
                </dialog>
            </details>
        </div>
    `;
}

function renderGameCard(game, featured) {
    const preview = coverPreview(game);
    const label = game.available ? `اجرای ${game.title}، ${game.subtitle}` : `${game.title} هنوز فعال نیست`;
    return `
        <article class="demian-game${featured ? ' demian-game--featured' : ''}" data-game-card="${escape(game.id)}" data-chapter="${escape(game.id)}" role="listitem">
            <button type="button" class="demian-game__launch" data-game-launch="${escape(game.id)}"
                aria-label="${escape(label)}" ${game.available ? '' : 'aria-disabled="true"'}>
                <span class="demian-game__art game-card__scene-preview" aria-hidden="true">
                    <img src="${escape(preview ?? game.cover ?? 'assets/environments/cafe-runner-v1/interior.webp')}" alt=""
                        ${preview ? `data-cover="${escape(game.cover)}"` : ''}
                        width="${featured ? '960' : '400'}" height="${featured ? '600' : '250'}"
                        loading="${featured ? 'eager' : 'lazy'}" decoding="async" fetchpriority="low">
                    <span class="demian-game__play">
                        ${game.available
                            ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 6v12l9-6z"/></svg>'
                            : 'به‌زودی'}
                    </span>
                </span>
                <span class="demian-game__caption">
                    <svg class="chapter-mark" aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${gameInsignia(game.id)}"/></svg>
                    <strong>${escape(game.subtitle)}</strong>
                    <span lang="en" dir="ltr">${escape(game.title)}</span>
                </span>
            </button>
            ${renderGameGuide(game)}
        </article>
    `;
}

export default class GameSelectionScreen extends BaseScreen {
    constructor({ catalog, registry = null, visuals = null, eventBus, storage, playingGame, ...options }) {
        super(options);
        this.catalog = catalog;
        this.registry = registry;
        this.visuals = visuals;
        this.prefetched = new Set();
        this.prefetchTimer = null;
        this.coverTimer = null;
        this.onPrefetchIntent = event => this.prefetchIntent(event);
        this.onPressIntent = event => {
            if (event.isPrimary === false || event.button !== 0) return;
            const button = event.target?.closest?.('[data-game-launch]');
            const gameId = button?.dataset.gameLaunch;
            if (!gameId || !this.catalog.some(game => game.available && game.id === gameId)) return;
            this.clearPrefetchTimer();
            this.prefetchGame(gameId);
        };
        this.onPrefetchExit = () => this.clearPrefetchTimer();
        this.onGuideClick = event => {
            const parent = event.target.closest('.game-card__guide-details');
            if (!parent) return;
            if (event.target.closest('summary')) {
                event.preventDefault();
                this.clearPrefetchTimer();
                parent.open = true;
                this.guide = parent.querySelector('dialog');
                this.guide.showModal();
                this.guide.querySelector('[data-guide-close]').focus({ preventScroll: true });
                this.guide.querySelector('.game-card__guide-body').scrollTop = 0;
            } else if (event.target.closest('[data-guide-close]')) {
                this.closeGuide();
            } else if (event.target.closest('[data-guide-more]')) {
                const modes = parent.querySelector('[data-guide-modes]');
                modes.hidden = !modes.hidden;
                parent.querySelector('[data-guide-more]').setAttribute('aria-expanded', String(!modes.hidden));
                if (!modes.hidden) modes.scrollIntoView({ block: 'nearest' });
            }
        };
        this.onGuideCancel = event => {
            if (event.target !== this.guide) return;
            event.preventDefault();
            this.closeGuide();
        };
        this.onGuideKey = event => {
            if (this.guide && event.key === 'Escape') event.stopPropagation();
        };
        this.grid = this.element.querySelector('[data-game-grid]');
        if (eventBus && this.element.querySelector('[data-stamp-open]')) {
            this.stamps = new StampPanel(this.element, catalog, storage, eventBus, playingGame);
        }
        this.rendered = false;
        this.warmupHandle = null;
        this.warmupType = null;
    }

    render() {
        if (this.rendered || !this.grid) return;
        const playableCount = this.catalog.filter(game => game.available).length;
        const count = this.element.querySelector('[data-game-library-count]');
        if (count) count.textContent = `${playableCount.toLocaleString('fa-IR')} بازی`;
        const featured = this.catalog.find(game => game.id === 'dino-run' && game.available);
        const games = featured ? [featured, ...this.catalog.filter(game => game !== featured)] : this.catalog;
        this.grid.innerHTML = games.map(game => renderGameCard(game, game === featured)).join('');
        this.rendered = true;
        // Fetch only an explicitly hovered or keyboard-focused module; do not
        // fan out into all six downloads on mobile, Save-Data or 3G.
        this.grid.addEventListener('click', this.onGuideClick);
        this.grid.addEventListener('cancel', this.onGuideCancel, true);
        this.grid.addEventListener('keydown', this.onGuideKey);
        this.grid.addEventListener('pointermove', this.onPrefetchIntent);
        this.grid.addEventListener('pointerdown', this.onPressIntent);
        this.grid.addEventListener('focusin', this.onPrefetchIntent);
        this.grid.addEventListener('pointerout', this.onPrefetchExit);
    }

    closeGuide() {
        if (!this.guide) return;
        const guide = this.guide;
        this.guide = null;
        guide.close();
        guide.closest('details').open = false;
        guide.querySelector('[data-guide-modes]').hidden = true;
        guide.querySelector('[data-guide-more]').setAttribute('aria-expanded', 'false');
        guide.closest('details').querySelector('summary').focus({ preventScroll: true });
    }

    clearPrefetchTimer() {
        if (this.prefetchTimer !== null) globalThis.clearTimeout(this.prefetchTimer);
        this.prefetchTimer = null;
    }

    prefetchIntent(event) {
        if (event.type === 'pointermove' && (event.pointerType === 'touch' || event.buttons
            || !(event.movementX || event.movementY))) return;
        if (event.type === 'focusin' && !event.target.matches?.(':focus-visible')) return;
        if (!this.registry || optionalAssetPolicy().reason !== 'normal') return;
        const card = event.target?.closest?.('[data-game-card]');
        const gameId = card?.dataset.gameCard;
        if (!gameId || !this.catalog.some(game => game.available && game.id === gameId)
            || this.prefetched.has(gameId) || this.prefetched.size >= 2) return;
        this.clearPrefetchTimer();
        this.prefetchTimer = globalThis.setTimeout(() => {
            this.prefetchTimer = null;
            this.prefetchGame(gameId);
        }, 160);
    }

    prefetchGame(gameId) {
        if (!this.registry || optionalAssetPolicy().reason !== 'normal'
            || this.prefetched.has(gameId) || this.prefetched.size >= 2) return;
        this.prefetched.add(gameId);
        void prewarmCriticalGameSprite(gameId, this.visuals);
        void this.registry.load(gameId).catch(() => this.prefetched.delete(gameId));
    }

    async beforeOpen() {
        this.render();
        this.stamps?.open();
        if (this.warmupHandle !== null || !shouldWarmOpenWorldPreview(optionalAssetPolicy())) return;
        // Begin idle warmup without blocking the visible game-selection menu.
        const warm = () => {
            this.warmupHandle = null;
            if (this.element.hidden) return;
            // Once selection is visible, prewarm only the active character used
            // by Open World/Dino Run. No bulk atlas or NPC downloads.
            void prewarmCriticalGameSprite('open-world', this.visuals);
            void preloadFbxCafeArt();
        };
        if (typeof globalThis.requestIdleCallback === 'function') {
            this.warmupType = 'idle';
            this.warmupHandle = globalThis.requestIdleCallback(warm, { timeout: 1000 });
        } else {
            this.warmupType = 'timer';
            this.warmupHandle = globalThis.setTimeout(warm, 250);
        }
    }

    async afterOpen() {
        if (this.coverTimer !== null || !this.grid?.querySelector('img[data-cover]')) return;
        this.coverTimer = globalThis.setTimeout(() => {
            this.coverTimer = null;
            if (!this.active || this.element.hidden) return;
            for (const image of this.grid.querySelectorAll('img[data-cover]')) {
                const cover = image.dataset.cover;
                delete image.dataset.cover;
                if (!image.decode) {
                    const preview = image.src;
                    image.addEventListener('error', () => { image.src = preview; }, { once: true });
                    image.src = cover;
                    continue;
                }
                const full = image.cloneNode(false);
                full.loading = 'eager';
                full.src = cover;
                full.decode().then(() => {
                    if (image.isConnected) image.replaceWith(full);
                }, () => { image.dataset.cover = cover; });
            }
        }, 320);
    }

    cancelWarmup() {
        if (this.coverTimer !== null) globalThis.clearTimeout(this.coverTimer);
        this.coverTimer = null;
        if (this.warmupHandle === null) return;
        if (this.warmupType === 'idle') globalThis.cancelIdleCallback?.(this.warmupHandle);
        else globalThis.clearTimeout(this.warmupHandle);
        this.warmupHandle = null;
    }

    async beforeClose() {
        this.closeGuide();
        this.stamps?.close();
        this.clearPrefetchTimer();
        this.cancelWarmup();
    }

    dispose() {
        this.closeGuide();
        this.grid?.removeEventListener('click', this.onGuideClick);
        this.grid?.removeEventListener('cancel', this.onGuideCancel, true);
        this.grid?.removeEventListener('keydown', this.onGuideKey);
        this.stamps?.dispose();
        this.clearPrefetchTimer();
        this.grid?.removeEventListener('pointermove', this.onPrefetchIntent);
        this.grid?.removeEventListener('pointerdown', this.onPressIntent);
        this.grid?.removeEventListener('focusin', this.onPrefetchIntent);
        this.grid?.removeEventListener('pointerout', this.onPrefetchExit);
        this.cancelWarmup();
        super.dispose();
    }
}
