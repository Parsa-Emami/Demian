import { arsal, displayedLook } from '../characters/FeaturedLook.js';
import MotionComparisonScreen from './screens/MotionComparisonScreen.js';
import { GAME_CATALOG, findGameCatalogEntry } from '../catalog/GameCatalog';
import ScreenManager from './ScreenManager';
import ChapterMotion from './ChapterMotion.js';
import BootScreen from './screens/BootScreen';
import CafeMenuScreen from './screens/CafeMenuScreen';
import GameSelectionScreen from './screens/GameSelectionScreen';
import { prewarmCriticalGameSprite } from '../performance/GameAssetWarmup.js';
import { optionalAssetPolicy } from '../characters/runtime/MobileNetworkPolicy.js';
import LoadingScreen from './screens/LoadingScreen';
import PauseScreen from './screens/PauseScreen';
import SettingsScreen from './screens/SettingsScreen';
import ResultsScreen from './screens/ResultsScreen';
import LeaderboardScreen from './screens/LeaderboardScreen.js';
import CouponWalletScreen from './screens/CouponWalletScreen.js';
import { gameLoadRecovery } from '../ui/GameFailureUX.js';
import { bindCastImage } from '../../ui/HeliaSelectionPortrait.js';
import { builtinCharacterPreviewUrl } from '../characters/CharacterVisualContract.js';
import { BUILTIN_CHARACTER_LABELS } from '../characters/manifests/CharacterManifestRegistry.js';

const PORTRAIT_GAMES = new Set(['cafe-critters', 'coffee-crash', 'cafe-drift']);

const SCREEN_IDS = Object.freeze({
    BOOT: 'boot',
    CAFE: 'cafe-menu',
    SELECTION: 'game-selection',
    LOADING: 'loading',
    PAUSE: 'pause',
    SETTINGS: 'settings',
    RESULTS: 'results',
    LEADERBOARD: 'leaderboard',
    COUPONS: 'coupon-wallet',
    MOTION: 'motion-comparison',
});

function isTypingTarget(target) {
    return target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;
}

/**
 * DOM shell orchestration. It owns navigation and view concerns only; gameplay
 * lifecycle remains inside GameApplication.
 */
export default class GameShell {
    constructor({ root, app, eventBus, animation, settings, catalog = GAME_CATALOG }) {
        this.root = root;
        this.app = app;
        this.eventBus = eventBus;
        this.animation = animation;
        this.settings = settings;
        this.catalog = catalog;
        this.shellRoot = root.querySelector('[data-game-shell]');
        this.announcer = this.shellRoot?.querySelector('[data-shell-announcer]') ?? null;
        this.networkNotice = this.shellRoot?.querySelector('[data-shell-network-status]') ?? null;
        this.playerPortrait = root.querySelector('[data-player-character-portrait]');
        this.manager = new ScreenManager({ eventBus });
        this.unsubscribers = [];
        this.booted = false;

        this.onClick = this.onClick.bind(this);
        this.menuWarmupSlug = null;
        this.onMenuWarmupIntent = event => {
            if (event.type === 'pointerover' && event.pointerType === 'touch') return;
            const button = event.target?.closest?.('[data-shell-action="continue"],[data-shell-action="play"]');
            if (!button || !this.cafeScreen?.element?.contains(button)) return;
            const selecting = button.dataset.shellAction === 'play';
            if (selecting && (event.type !== 'pointerdown' || event.button !== 0 || event.isPrimary === false)) return;
            const slug = this.app.characterVisuals?.activeSlug;
            if (!slug || optionalAssetPolicy().reason !== 'normal') return;
            if (!selecting) void this.app.registry.load('open-world').catch(() => undefined);
            if (slug === this.menuWarmupSlug) return;
            this.menuWarmupSlug = slug;
            void prewarmCriticalGameSprite('open-world', this.app.characterVisuals)
                .then(success => { if (!success && this.menuWarmupSlug === slug) this.menuWarmupSlug = null; });
        };
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onSettingsSubmit = this.onSettingsSubmit.bind(this);
        this.onGamepadUi = this.onGamepadUi.bind(this);
        this.onNetworkChange = this.onNetworkChange.bind(this);
    }

    boot() {
        if (this.booted || !this.shellRoot) return;
        this.booted = true;

        this.chapterMotion = new ChapterMotion(this.root, this.shellRoot);
        const screen = (id) => this.shellRoot.querySelector(`[data-screen="${id}"]`);
        this.bootScreen = new BootScreen({ id: SCREEN_IDS.BOOT, element: screen(SCREEN_IDS.BOOT), animation: this.animation });
        this.cafeScreen = new CafeMenuScreen({ id: SCREEN_IDS.CAFE, element: screen(SCREEN_IDS.CAFE), animation: this.animation });
        this.selectionScreen = new GameSelectionScreen({ id: SCREEN_IDS.SELECTION, element: screen(SCREEN_IDS.SELECTION), animation: this.animation, catalog: this.catalog,
            registry: this.app.registry, visuals: this.app.characterVisuals, storage: this.settings.storage, eventBus: this.eventBus,
            playingGame: () => this.app.sessionState === 'playing' ? this.app.activeGameId : null });
        this.loadingScreen = new LoadingScreen({ id: SCREEN_IDS.LOADING, element: screen(SCREEN_IDS.LOADING), animation: this.animation });
        this.pauseScreen = new PauseScreen({ id: SCREEN_IDS.PAUSE, element: screen(SCREEN_IDS.PAUSE), animation: this.animation });
        this.settingsScreen = new SettingsScreen({ id: SCREEN_IDS.SETTINGS, element: screen(SCREEN_IDS.SETTINGS), animation: this.animation, settings: this.settings, input: this.app.input, leaderboards: this.app.leaderboards });
        this.resultsScreen = new ResultsScreen({ id: SCREEN_IDS.RESULTS, element: screen(SCREEN_IDS.RESULTS), animation: this.animation });
        this.leaderboardScreen = new LeaderboardScreen({ id: SCREEN_IDS.LEADERBOARD, element: screen(SCREEN_IDS.LEADERBOARD), animation: this.animation, service: this.app.leaderboards });
        this.couponWalletScreen = new CouponWalletScreen({ id: SCREEN_IDS.COUPONS, element: screen(SCREEN_IDS.COUPONS), animation: this.animation, service: this.app.leaderboards });

        this.motionScreen = new MotionComparisonScreen({ id: SCREEN_IDS.MOTION, element: screen(SCREEN_IDS.MOTION), animation: this.animation, visuals: this.app.characterVisuals, settings: this.settings });

        [
            this.motionScreen,
            this.bootScreen,
            this.cafeScreen,
            this.selectionScreen,
            this.loadingScreen,
            this.pauseScreen,
            this.settingsScreen,
            this.resultsScreen,
            this.leaderboardScreen,
            this.couponWalletScreen,
        ].forEach((entry) => {
            entry.chapterMotion = this.chapterMotion;
            this.manager.register(entry);
        });

        this.root.addEventListener('click', this.onClick);
        // User intent only: overlap active sprite fetch with entry to Open World.
        for (const type of ['pointerover', 'pointerdown', 'focusin']) {
            this.root.addEventListener(type, this.onMenuWarmupIntent);
        }
        this.settingsScreen.form?.addEventListener('submit', this.onSettingsSubmit);
        window.addEventListener('keydown', this.onKeyDown);
        document.addEventListener('input:gamepad-ui', this.onGamepadUi);
        window.addEventListener('online', this.onNetworkChange);
        window.addEventListener('offline', this.onNetworkChange);
        this.onNetworkChange();

        this.unsubscribers.push(
            this.eventBus.on('settings:applied', this.chapterMotion.checkPreference),
            this.eventBus.on('game:first-playable-frame', ({ gameId }) => this.chapterMotion.reveal(gameId)),
            this.eventBus.on('screen:changed', ({ id }) => {
                const screen = this.manager.screens.get(id);
                if (this.announcer && screen?.element) {
                    this.announcer.textContent = screen.element.getAttribute('aria-label') ?? '';
                }
            }),
            this.eventBus.on('game:loading-step', ({ progress, step }) => {
                this.loadingScreen?.setProgress(progress, step);
            }),
            this.eventBus.on('game:load-failed', ({ error }) => {
                this.toast(gameLoadRecovery(error, { online: globalThis.navigator?.onLine !== false }), 'error');
            }),
            this.eventBus.on('game:session-started', ({ gameId }) => this.syncPlayerPortrait(gameId)),
            this.eventBus.on('character:selected', () => this.syncPlayerPortrait(this.app.activeGameId)),
            this.eventBus.on('game:completed', (result) => {
                this.selectionScreen.stamps?.showResult(this.resultsScreen.element, result.gameId);
                return this.showResults(result);
            })
        );
    }

    syncPlayerPortrait(gameId) {
        const portrait = this.playerPortrait;
        if (!portrait) return;
        const slug = displayedLook(this.app.characterVisuals.activeSlug);
        const name = slug === arsal.slug ? arsal.name : BUILTIN_CHARACTER_LABELS[slug];
        portrait.hidden = !PORTRAIT_GAMES.has(gameId) || !name;
        if (portrait.hidden) return;
        portrait.dataset.character = slug;
        portrait.alt = name.split('/').at(-1).trim();
        bindCastImage(portrait, slug, 'portrait', slug === arsal.slug ? null : builtinCharacterPreviewUrl(slug));
    }

    onNetworkChange() {
        const offline = globalThis.navigator?.onLine === false;
        if (!this.networkNotice) return;
        this.networkNotice.hidden = !offline;
        this.networkNotice.textContent = offline
            ? 'دستگاه آفلاین است. رکورد تمرینی با رتبهٔ معتبر تفاوت دارد؛ تأیید آنلاین پس از اتصال ممکن است.'
            : '';
    }

    showBoot(payload = {}) {
        this.root.dataset.shellScreen = SCREEN_IDS.BOOT;
        return this.manager.show(SCREEN_IDS.BOOT, payload);
    }

    setBootProgress(progress, message) {
        this.bootScreen?.setProgress(progress, message);
    }

    showCafeMenu() {
        this.root.dataset.shellScreen = SCREEN_IDS.CAFE;
        return this.manager.show(SCREEN_IDS.CAFE);
    }

    showGameSelection() {
        this.root.dataset.shellScreen = SCREEN_IDS.SELECTION;
        return this.manager.show(SCREEN_IDS.SELECTION);
    }

    showLoading(gameId, { progress = 8, step } = {}) {
        const game = findGameCatalogEntry(gameId);
        this.root.dataset.shellScreen = SCREEN_IDS.LOADING;
        return this.manager.show(SCREEN_IDS.LOADING, {
            title: game?.title ?? gameId,
            gameId,
            progress,
            step,
        });
    }

    showPause(definition) {
        return this.manager.show(SCREEN_IDS.PAUSE, {
            gameId: this.app.activeGameId,
            title: definition?.title,
            hasGuide: typeof this.app.activeGame?.showGuide === 'function',
        });
    }

    showSettings(opener = null) {
        return this.manager.show(SCREEN_IDS.SETTINGS,
            opener?.isConnected ? { focusReturnTarget: opener } : {});
    }

    showResults(result = {}) {
        this.root.dataset.shellScreen = SCREEN_IDS.RESULTS;
        return this.manager.show(SCREEN_IDS.RESULTS, result);
    }

    hideAll(reason = 'playing') {
        this.root.dataset.shellScreen = 'none';
        return this.manager.hideAll(reason);
    }

    async onClick(event) {
        const button = event.target.closest('[data-shell-action], [data-game-launch]');
        if (!button || button.getAttribute('aria-disabled') === 'true') {
            if (button?.dataset.gameLaunch) {
                const game = findGameCatalogEntry(button.dataset.gameLaunch);
                this.toast(`${game?.title ?? 'این بازی'} در فاز ${game?.phase ?? 'بعدی'} فعال می‌شود.`, 'info');
            }
            return;
        }

        const gameId = button.dataset.gameLaunch;
        if (gameId) {
            await this.app.launchGame(gameId).catch(() => undefined);
            return;
        }

        switch (button.dataset.shellAction) {
            case 'leaderboard':
                this.leaderboardScreen.preferredGame = this.app.activeGameId;
                if (this.app.sessionState === 'playing') this.app.pauseGame();
                await this.manager.show(SCREEN_IDS.LEADERBOARD);
                break;
            case 'rewards':
                if (this.app.sessionState === 'playing') this.app.pauseGame();
                await this.manager.show(SCREEN_IDS.COUPONS);
                break;
            case 'wallet-to-leaderboard':
                await this.manager.closeTopModal('restore');
                await this.manager.show(SCREEN_IDS.LEADERBOARD);
                break;
            case 'retry-ranking': {
                button.disabled = true;
                const payload = this.resultsScreen.payload;
                const result = await (this.app.nativeRunner ?? this.app.leaderboards).retry()
                    .catch(() => ({ status: 'pending', retryable: true }));
                if (this.resultsScreen.payload === payload) this.resultsScreen.renderRanking(result);
                button.disabled = false;
                break;
            }
            case 'play':
                await this.showGameSelection();
                break;
            case 'continue':
                await this.app.launchGame(this.app.activeGameId ?? 'open-world').catch(() => undefined);
                break;
            case 'menu':
                await this.app.showMenu();
                break;
            case 'back-selection':
                await this.showGameSelection();
                break;
            case 'back-cafe':
                await this.showCafeMenu();
                break;
            case 'settings':
                await this.showSettings(button);
                break;
            case 'close-modal':
                await this.manager.closeTopModal();
                break;
            case 'game-guide':
                this.app.activeGame?.showGuide?.();
                break;
            case 'resume':
                this.app.resumeGame();
                break;
            case 'pause':
                this.app.pauseGame();
                break;
            case 'restart':
                await this.app.restartGame().catch(() => undefined);
                break;
            case 'return-to-world':
                if (this.app.activeGame?.fromWorld === true && this.app.activeDefinition?.metadata.practiceOnly === true) {
                    await this.app.launchGame('open-world', { source: 'combat-return' }).catch(() => undefined);
                }
                break;
            case 'exit-game':
                await this.app.exitGame();
                break;
            case 'reset-settings':
                this.settings.reset();
                this.app.input.bindings.reset();
                this.app.input.onBlur();
                await this.settingsScreen.beforeOpen();
                this.toast('تنظیمات به حالت پیش‌فرض برگشت.', 'success');
                break;
            default:
                break;
        }
    }

    async onSettingsSubmit(event) {
        event.preventDefault();
        this.settings.update(this.settingsScreen.readForm());
        await this.manager.close(SCREEN_IDS.SETTINGS, 'saved');
        this.toast('تنظیمات ذخیره شد.', 'success');
    }

    onKeyDown(event) {
        if (event.repeat || event.key !== 'Escape') return;

        const topModal = this.manager.modalStack.at(-1);
        if (topModal === SCREEN_IDS.LEADERBOARD || topModal === SCREEN_IDS.COUPONS
            || topModal === SCREEN_IDS.MOTION) {
            event.preventDefault(); this.manager.closeTopModal('escape'); return;
        }
        if (topModal === SCREEN_IDS.SETTINGS) {
            // An in-progress key remap must consume Escape itself; otherwise
            // Escape closes settings even when the focused control is a select.
            if (this.settingsScreen?.controls?.pending) return;
            event.preventDefault();
            this.manager.closeTopModal('escape');
            return;
        }

        // Outside dialogs, Escape while typing must not alter gameplay state.
        if (isTypingTarget(event.target)) return;
        if (this.app.sessionState === 'playing') {
            event.preventDefault();
            this.app.pauseGame();
            return;
        }

        if (this.app.sessionState === 'paused') {
            event.preventDefault();
            this.app.resumeGame();
            return;
        }

        if (this.manager.primaryId === SCREEN_IDS.SELECTION) {
            event.preventDefault();
            this.showCafeMenu();
        }
    }

    onGamepadUi(event) {
        const { action } = event.detail;
        const dialog = this.root.querySelector('dialog[data-game-dialog][open]');
        if (dialog && (action === 'pause' || action === 'cancel')) {
            event.preventDefault();
            dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
            return;
        }
        const topModal = this.manager.modalStack.at(-1);
        if (action === 'pause') {
            event.preventDefault();
            if (topModal === SCREEN_IDS.SETTINGS) this.manager.closeTopModal('gamepad');
            else if (this.app.sessionState === 'playing') this.app.pauseGame();
            else if (this.app.sessionState === 'paused') this.app.resumeGame();
            return;
        }
        const screen = this.manager.screens.get(topModal ?? this.manager.primaryId);
        const activeScreen = screen?.active && !screen.element.hidden ? screen.element : null;
        const gameControls = this.app.sessionState === 'playing' ? this.root.querySelector('[data-gamepad-scope]') : null;
        const scope = dialog ?? activeScreen ?? gameControls;
        if (!scope) return;
        event.preventDefault();
        if (this.settingsScreen.controls.pending) {
            if (action === 'cancel') { this.settingsScreen.controls.cancel(); this.settingsScreen.controls.say('تغییر کلید لغو شد.'); }
            return;
        }
        if (action === 'cancel') {
            if (topModal === SCREEN_IDS.PAUSE) this.app.resumeGame();
            else if (topModal) this.manager.closeTopModal('gamepad');
            else if (this.manager.primaryId === SCREEN_IDS.SELECTION) this.showCafeMenu();
            return;
        }
        const targets = [...scope.querySelectorAll('button, summary, input, select, a[href]')]
            .filter(element => !element.disabled && element.getAttribute('aria-disabled') !== 'true' && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
        const current = targets.indexOf(document.activeElement);
        if (action === 'confirm') {
            const target = targets[current < 0 ? 0 : current];
            if (target?.tagName === 'SELECT') {
                target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
                target.dispatchEvent(new Event('change', { bubbles: true }));
            } else target?.click();
        } else if (action === 'next' || action === 'previous') {
            const direction = action === 'next' ? 1 : -1;
            targets[(Math.max(0, current) + direction + targets.length) % targets.length]?.focus();
        }
    }

    toast(message, tone = 'info') {
        const host = this.shellRoot.querySelector('[data-shell-toast-host]');
        if (!host || !message) return;

        const toast = document.createElement('div');
        toast.className = `shell-toast shell-toast--${tone}`;
        toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');
        toast.textContent = message;
        host.appendChild(toast);
        this.animation.reveal(toast, { duration: 220 });

        window.setTimeout(async () => {
            await this.animation.finished(this.animation.animate(toast, {
                opacity: [1, 0],
                y: [0, -8],
                duration: 180,
            }));
            toast.remove();
        }, 2800);
    }

    async dispose() {
        this.root?.removeEventListener('click', this.onClick);
        for (const type of ['pointerover', 'pointerdown', 'focusin']) {
            this.root?.removeEventListener(type, this.onMenuWarmupIntent);
        }
        this.settingsScreen?.form?.removeEventListener('submit', this.onSettingsSubmit);
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('online', this.onNetworkChange);
        window.removeEventListener('offline', this.onNetworkChange);
        document.removeEventListener('input:gamepad-ui', this.onGamepadUi);
        this.unsubscribers.forEach((unsubscribe) => unsubscribe?.());
        this.unsubscribers = [];
        this.chapterMotion?.dispose();
        await this.manager.dispose();
    }
}
