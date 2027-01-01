import { chooseLook, lobbyCards, lobbyEnabled } from './LobbyLooks.js';
import { arsal, displayedLook } from '../game/characters/FeaturedLook.js';
import { mountCharacterSheet } from './CharacterSheet.js';
import { bindCastImage, classicArt, selectionPortrait } from './HeliaSelectionPortrait.js';
import { UI_LAYER, assignUiLayer } from '../game/ui/UiLayer.js';
import CharacterPreviewRenderer from './CharacterPreviewRenderer.js';
import {
    BUILTIN_CHARACTER_SLUGS, DARYA_ART_REVISION, DARYA_SELECTION_PORTRAIT,
    builtinCharacterPreviewUrl, isDaryaArtPreview, resolveCharacterAssetUrl,
} from '../game/characters/CharacterVisualContract.js';
import { characterManifestEntry } from '../game/characters/manifests/CharacterManifestRegistry.js';

function updateLabels(labels, text) {
    for (const label of labels) {
        if (label.textContent !== text) label.textContent = text;
    }
}

export default class CharacterManagerUI {
    constructor({ root, manager = null, managerProvider = null, settings, visuals, eventBus }) {
        this.root = root;
        this.managerRef = manager;
        this.managerProvider = managerProvider;
        this.eventBus = eventBus;
        this.previewRenderer = new CharacterPreviewRenderer();
        this.onSidebarChanged = () => this.syncPreviewVisibility();
        this.previewObserver = null;
        this.previewRows = new WeakMap();

        this.listElement = root.querySelector('[data-character-list]');
        this.form = root.querySelector('[data-character-form]');
        this.dropZone = root.querySelector('[data-drop-zone]');
        this.preview = root.querySelector('[data-sheet-preview]');
        this.submitButton = root.querySelector('[data-character-submit]');
        this.formError = root.querySelector('[data-form-error]');

        this.stateLabels = [...document.querySelectorAll('[data-state-label]')];
        this.speedLabels = [...document.querySelectorAll('[data-speed-label]')];
        this.positionLabels = [...document.querySelectorAll('[data-position-label]')];
        this.cameraLabels = [...document.querySelectorAll('[data-camera-label]')];
        this.qualityLabels = [...document.querySelectorAll('[data-quality-label]')];
        this.npcLabels = [...document.querySelectorAll('[data-npc-label]')];
        this.selectedAnnouncement = root.querySelector('[data-character-selection-live]');
        this.rosterCount = root.querySelector('[data-roster-count]');
        this.lobbyLooks = lobbyEnabled();
        if (this.lobbyLooks) this.showSheetFor = mountCharacterSheet(root);
        this.selectionHero = root.querySelector('[data-selection-hero]');
        this.orbit = root.querySelector('[data-helia-orbit]');
        this.orbitButton = root.querySelector('[data-helia-view]');
        this.orbitSerial = 0;
        this.orbitClose = () => this.orbit.close();
        this.orbit?.querySelector('[data-orbit-close]').addEventListener('click', this.orbitClose);
        this.pauseOrbit = root.querySelector('[data-pause-orbit]');
        this.openOrbit = async event => {
            if (!this.orbit || this.orbit.open) return;
            const serial = ++this.orbitSerial;
            this.orbitSlug = this.displayedSlug;
            if (event?.currentTarget === this.pauseOrbit && this.pauseOrbit) {
                const home = this.orbit.parentNode;
                this.pauseOrbit.closest('[data-screen="pause"]').append(this.orbit);
                this.orbit.addEventListener('close', () => home.append(this.orbit), { once: true });
            }
            const title = this.orbit.querySelector('h2');
            title.firstChild.textContent = this.selectionName.textContent + ' ';
            title.querySelector('small').textContent = this.selectionLatin.textContent;
            this.orbit.querySelector('[data-orbit-status]').textContent = 'در حال آماده‌سازی ' + this.selectionName.textContent + '…';
            this.orbit.querySelector('[data-orbit-angle]').value = '';
            const canvas = this.orbit.querySelector('[data-orbit-canvas]');
            canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
            for (const key of ['direction', 'pose', 'grounded', 'revision']) delete canvas.dataset[key];
            for (const button of this.orbit.querySelectorAll('button:not([data-orbit-close])')) button.disabled = true;
            this.orbit.showModal();
            try {
                const { showClassicCharacter } = await import('./ClassicCharacterViewer.js');
                if (serial === this.orbitSerial && this.orbit.open) {
                    const rig = this.orbitSlug === arsal.slug ? 'helia' : this.orbitSlug;
                    await showClassicCharacter(this.orbit, visuals, settings, rig, this.selectionName.textContent);
                }
            } catch {
                if (serial === this.orbitSerial) this.orbit.close();
            }
        };
        this.orbitButton?.addEventListener('click', this.openOrbit);
        this.pauseOrbit?.addEventListener('click', this.openOrbit);
        this.selectionArt = root.querySelector('[data-selection-art]');
        this.selectionName = root.querySelector('[data-selection-name]');
        this.selectionLatin = root.querySelector('[data-selection-latin]');
        this.activeNameElements = [
            ...document.querySelectorAll('[data-active-character-name]'),
        ];
        this.focusLabelElements = [
            ...document.querySelectorAll('[data-focus-character-label]'),
        ];
    }

    getManager() {
        return this.managerProvider?.() ?? this.managerRef;
    }

    boot() {
        this.root.addEventListener('sidebar:changed', this.onSidebarChanged);
        this.bindForm();
        this.bindDropZone();

        this.eventBus.on('characters:changed', (characters) => {
            this.renderList(characters);
        });

        this.eventBus.on('studio:frame', (frame) => {
            this.renderHud(frame);
        });

        this.eventBus.on('camera:mode', (mode) => {
            this.cameraLabels.forEach((label) => {
                label.textContent = mode;
            });
        });

        this.eventBus.on('studio:quality', ({ label }) => {
            this.qualityLabels.forEach((element) => {
                element.textContent = label;
            });
        });

        this.eventBus.on('world:roster', ({ npcCount }) => {
            this.npcLabels.forEach((element) => {
                element.textContent = String(npcCount);
            });
        });

        this.eventBus.on('character:warning', ({ message }) => {
            this.showToast(message, false);
        });

        this.eventBus.on('character:selected', ({ record }) => {
            this.renderActiveCharacter(record);
        });

        this.eventBus.on('application:menu-shown', () => {
            const manager = this.getManager();
            if (manager) {
                this.renderList(manager.characters);
                this.renderActiveCharacter(manager.activeRecord);
            }
        });

        this.eventBus.on('game:launched', () => {
            const manager = this.getManager();
            if (manager) {
                this.renderList(manager.characters);
                this.renderActiveCharacter(manager.activeRecord);
            }
        });

        const manager = this.getManager();
        if (manager) {
            this.renderList(manager.characters);
            this.renderActiveCharacter(manager.activeRecord);
        }
    }


    syncPreviewVisibility() {
        this.previewObserver?.disconnect();
        if (!this.listElement || this.root.dataset.sidebarState === 'collapsed') return;
        for (const previewCanvas of this.listElement.querySelectorAll('[data-character-preview]')) {
            const record = this.previewRows.get(previewCanvas);
            if (!record) continue;
            if (this.previewObserver) {
                this.previewObserver.observe(previewCanvas);
            } else {
                this.previewRows.delete(previewCanvas);
                void this.previewRenderer.render(previewCanvas, record);
            }
        }
    }

    renderList(characters) {
        if (!this.listElement) return;

        // A ranked game launch must never trigger 12 unnecessary preview
        // downloads in parallel. Only observed cards enter the image queue.
        this.previewObserver?.disconnect();
        this.previewRows = new WeakMap();
        this.previewObserver = typeof IntersectionObserver === 'function'
            ? new IntersectionObserver((entries, observer) => {
                if (observer !== this.previewObserver || this.root.dataset.sidebarState === 'collapsed') return;
                for (const entry of entries) {
                    if (!entry.isIntersecting || !entry.target.isConnected) continue;
                    observer.unobserve(entry.target);
                    const record = this.previewRows.get(entry.target);
                    this.previewRows.delete(entry.target);
                    if (record) void this.previewRenderer.render(entry.target, record);
                }
            }, { root: this.listElement, rootMargin: '0px 120px', threshold: 0 })
            : null;

        if (this.lobbyLooks) characters = lobbyCards(characters);
        if (this.rosterCount) this.rosterCount.textContent = characters.length.toLocaleString('fa-IR');
        const focused = this.listElement.contains(document.activeElement)
            ? document.activeElement?.closest('[data-character-card]')?.dataset.characterCard : null;
        this.listElement.innerHTML = '';

        characters.forEach((character) => {
            const metaLine = '';
            const badgeLine = '';
            const card = document.createElement('article');
            card.className = [
                'character-card',
                character.is_active ? 'is-active' : '',
            ].join(' ');
            card.dataset.characterCard = String(character.id);
            card.setAttribute('role', 'group');
            card.setAttribute('aria-label', `${character.name}${character.is_active ? '، کاراکتر فعال' : ''}`);
            card.dir = 'rtl';

            card.innerHTML = `
                <div class="character-card__preview">
                    <canvas
                        class="character-card__preview-canvas"
                        width="128"
                        height="128"
                        data-character-preview
                        aria-label="${this.escape(character.name)}"
                    ></canvas>
                </div>

                <div class="min-w-0 flex-1">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <h3 class="truncate text-sm font-black text-white">
                                ${this.escape(character.name)}
                            </h3>
                            <p class="mt-1 truncate font-mono text-[11px] text-zinc-500">
                                ${this.escape(character.slug)}
                            </p>
                            ${metaLine}
                        </div>

                        ${
                            character.is_active
                                ? '<span class="arcade-badge">انتخاب‌شده</span>'
                                : ''
                        }
                    </div>

                    ${badgeLine}

                    <div class="mt-3 flex flex-wrap gap-2">
                        <button
                            type="button"
                            class="arcade-button arcade-button--small"
                            data-select-character="${character.id}"
                        >
                            انتخاب
                        </button>

                        ${
                            character.is_active
                                ? ''
                                : `
                                    <button
                                        type="button"
                                        class="arcade-button arcade-button--small arcade-button--cyan"
                                        data-activate-character="${character.id}"
                                    >
                                        فعال‌سازی
                                    </button>
                                `
                        }

                        ${
                            character.is_builtin
                                ? ''
                                : `
                                    <button
                                        type="button"
                                        class="arcade-button arcade-button--small arcade-button--danger"
                                        data-delete-character="${character.id}"
                                    >
                                        حذف
                                    </button>
                                `
                        }
                    </div>
                </div>
            `;

            const featured = this.lobbyLooks && character.slug === arsal.slug;
            if (featured || BUILTIN_CHARACTER_SLUGS.includes(character.slug)) {
                const name = String(character.name).split('/').at(-1).trim();
                card.classList.add('character-card--portrait');
                card.innerHTML = `<button type="button" data-select-character="${this.escape(String(character.id))}"
                    aria-label="انتخاب ${this.escape(name)}" aria-pressed="${Boolean(character.is_active)}">
                    <span class="character-card__preview"><canvas class="character-card__preview-canvas"
                        width="144" height="144" data-character-preview aria-hidden="true"></canvas></span>
                    <span class="character-card__name">${this.escape(name)}</span>
                </button>`;
            }

            this.listElement.appendChild(card);
            if (focused === card.dataset.characterCard) card.querySelector('button')?.focus({ preventScroll: true });
            const previewCanvas = card.querySelector('[data-character-preview]');
            if (previewCanvas) {
                const selectionPortrait = featured ? classicArt(arsal.slug).portrait
                    : character.slug === 'darya' && isDaryaArtPreview()
                    ? `${DARYA_SELECTION_PORTRAIT}?art_rev=${DARYA_ART_REVISION}`
                    : characterManifestEntry(character.slug)?.selectionPortrait;
                const previewUrl = selectionPortrait
                    ? resolveCharacterAssetUrl(selectionPortrait)
                    : builtinCharacterPreviewUrl(character.slug);
                const record = featured || BUILTIN_CHARACTER_SLUGS.includes(character.slug)
                    ? { ...character, preview_url: previewUrl, portrait: true, portraitFramed: Boolean(selectionPortrait) }
                    : character;
                this.previewRows.set(previewCanvas, record);
            }
        });

        this.syncPreviewVisibility();
        this.listElement
            .querySelectorAll('[data-select-character]')
            .forEach((button) => {
                button.addEventListener('click', async () => {
                    await this.guard(async () => {
                        const manager = this.getManager();
                        const id = button.dataset.selectCharacter;
                        const record = manager?.characters.find(row => String(row.id) === id);
                        if (this.lobbyLooks && (record?.is_builtin || id === arsal.id)) {
                            const slug = id === arsal.id ? arsal.slug : record.slug;
                            await chooseLook(slug, rig => {
                                const target = manager.characters.find(row => row.slug === rig);
                                return target && manager === this.getManager() ? manager.select(target.id) : false;
                            });
                            this.renderList(manager.characters);
                            this.renderActiveCharacter(manager.activeRecord);
                        } else {
                            await manager?.select(id);
                        }
                        this.root.dispatchEvent(new CustomEvent('character-ui:activated', { bubbles: true }));
                    });

                });
            });

        this.listElement
            .querySelectorAll('[data-activate-character]')
            .forEach((button) => {
                button.addEventListener('click', async () => {
                    await this.guard(() =>
                        this.getManager()?.activate(button.dataset.activateCharacter)
                    );
                    this.root.dispatchEvent(new CustomEvent('character-ui:activated', {
                        bubbles: true,
                        detail: { characterId: button.dataset.activateCharacter },
                    }));
                });
            });

        this.listElement
            .querySelectorAll('[data-delete-character]')
            .forEach((button) => {
                button.addEventListener('click', async () => {
                    const accepted = window.confirm(
                        'این کاراکتر و فایل‌هایش حذف شوند؟'
                    );

                    if (!accepted) {
                        return;
                    }

                    await this.guard(() =>
                        this.getManager()?.remove(button.dataset.deleteCharacter)
                    );
                });
            });
    }

    renderCharacterMetaLine(character) {
        const roleTitle = character?.settings?.role_title;
        const tagline = character?.settings?.tagline;
        const chunks = [roleTitle, tagline]
            .filter(Boolean)
            .map((value) => this.escape(String(value)));

        if (!chunks.length) {
            return '';
        }

        return `
            <p class="mt-1 leading-4 text-[11px] text-amber-300/90">
                ${chunks.join(' · ')}
            </p>
        `;
    }

    renderCharacterStatBadges(character) {
        const badges = [];
        const speed = character?.settings?.speed_rating;
        const power = character?.settings?.power_rating;

        if (speed) {
            badges.push(`<span class="arcade-badge arcade-badge--subtle">SPD ${this.escape(String(speed))}</span>`);
        }

        if (power) {
            badges.push(`<span class="arcade-badge arcade-badge--subtle arcade-badge--gold">PWR ${this.escape(String(power))}</span>`);
        }

        if (!badges.length) {
            return '';
        }

        return `
            <div class="mt-3 flex flex-wrap gap-2">
                ${badges.join('')}
            </div>
        `;
    }


    bindForm() {
        this.form?.addEventListener('submit', async (event) => {
            event.preventDefault();
            this.clearFormError();

            const formData = new FormData(this.form);
            const name = String(formData.get('name') ?? '').trim();
            const slugField = this.form.querySelector('[name="slug"]');

            if (slugField && !String(slugField.value).trim()) {
                slugField.value = this.slugify(name);
                formData.set('slug', slugField.value);
            }

            this.setSubmitting(true);

            try {
                const manager = this.getManager();
                if (!manager) {
                    throw new Error('مدیریت کاراکتر در این بازی در دسترس نیست.');
                }
                const character = await manager.create(formData);
                this.form.reset();
                this.preview?.removeAttribute('src');
                this.showToast(`${character.name} ساخته شد.`);
            } catch (error) {
                this.showFormError(error);
            } finally {
                this.setSubmitting(false);
            }
        });
    }

    bindDropZone() {
        const input = this.form?.querySelector('[name="sprite_sheet"]');

        if (!this.dropZone || !input) {
            return;
        }

        ['dragenter', 'dragover'].forEach((eventName) => {
            this.dropZone.addEventListener(eventName, (event) => {
                event.preventDefault();
                this.dropZone.classList.add('is-dragging');
            });
        });

        ['dragleave', 'drop'].forEach((eventName) => {
            this.dropZone.addEventListener(eventName, (event) => {
                event.preventDefault();
                this.dropZone.classList.remove('is-dragging');
            });
        });

        this.dropZone.addEventListener('drop', (event) => {
            const file = event.dataTransfer?.files?.[0];

            if (!file) {
                return;
            }

            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.files = transfer.files;
            this.previewFile(file);
        });

        input.addEventListener('change', () => {
            const file = input.files?.[0];

            if (file) {
                this.previewFile(file);
            }
        });
    }

    previewFile(file) {
        if (!this.preview) {
            return;
        }

        const url = URL.createObjectURL(file);
        this.preview.src = url;
        this.preview.onload = () => URL.revokeObjectURL(url);
    }

    renderHud(frame = {}) {
        const position = frame.position ?? {};
        const state = String(frame.state ?? 'idle');
        const speed = Number(frame.speed);
        const x = Number.isFinite(Number(position.x)) ? Number(position.x) : 0;
        const z = Number.isFinite(Number(position.z)) ? Number(position.z) : 0;
        const cameraMode = String(frame.cameraMode ?? 'OVERVIEW');

        updateLabels(this.stateLabels, state.toUpperCase());
        updateLabels(this.speedLabels, Number.isFinite(speed) ? speed.toFixed(2) : '0.00');
        updateLabels(this.positionLabels, `${x.toFixed(1)} / ${z.toFixed(1)}`);
        updateLabels(this.cameraLabels, cameraMode);
    }

    renderActiveCharacter(record) {
        if (!record) {
            return;
        }

        if (this.lobbyLooks && displayedLook(record.slug) === arsal.slug) record = arsal;
        for (const card of this.listElement?.querySelectorAll('.character-card--portrait') ?? []) {
            const selected = card.dataset.characterCard === String(record.id);
            card.classList.toggle('is-active', selected);
            card.querySelector('button').setAttribute('aria-pressed', String(selected));
        }
        const fullName = String(record.name ?? record.slug ?? 'Character');
        const parts = fullName
            .split('/')
            .map((part) => part.trim())
            .filter(Boolean);
        const latinName = parts[0] ?? fullName;
        const localizedName = parts[1] ?? latinName;

        const lobby = this.root.querySelector('[data-screen="cafe-menu"]');
        const avatar = lobby?.querySelector('[data-lobby-active-avatar]');
        const lobbyName = lobby?.querySelector('[data-lobby-active-name]');
        const slug = String(record.slug ?? '').trim().toLowerCase();
        const featured = this.lobbyLooks && slug === arsal.slug;
        const builtin = featured || BUILTIN_CHARACTER_SLUGS.includes(slug);
        this.showSheetFor?.(slug);
        this.displayedSlug = slug;
        const figure = lobby?.querySelector('[data-lobby-figure]');
        if (figure) {
            figure.hidden = !builtin;
            if (builtin) {
                bindCastImage(figure, slug, 'figure', featured ? null : builtinCharacterPreviewUrl(slug));
            }
        }
        const entry = builtin ? characterManifestEntry(slug) : null;
        const portrait = featured ? classicArt(slug).portrait : slug === 'mojtaba' && entry?.selectionPortrait
            ? resolveCharacterAssetUrl(entry.selectionPortrait) : null;
        if (this.selectionHero) {
            this.selectionHero.hidden = !builtin;
            if (this.orbitButton) this.orbitButton.hidden = !builtin;
            if (this.pauseOrbit) this.pauseOrbit.hidden = !builtin;
            if (this.orbit?.open && (!builtin || slug !== this.orbitSlug)) this.orbit.close();
            if (builtin) {
                this.selectionHero.dataset.selectedSlug = slug;
                this.selectionName.textContent = localizedName;
                this.selectionLatin.textContent = latinName === localizedName ? '' : latinName;
                const hero = entry?.selectionHero;
                const url = portrait ?? (hero ? resolveCharacterAssetUrl(hero) : builtinCharacterPreviewUrl(slug));
                if (this.selectionArt.src !== url) this.selectionArt.src = url;
            }
        }
        if (lobbyName) {
            lobbyName.textContent = builtin ? localizedName : 'شخصیتت را انتخاب کن';
        }
        if (avatar && builtin) {
            const url = portrait ?? builtinCharacterPreviewUrl(slug);
            if (avatar.src !== url) avatar.src = url;
            avatar.dataset.lobbyActiveSlug = slug;
        } else if (avatar) {
            const url = builtinCharacterPreviewUrl('helia');
            if (avatar.src !== url) avatar.src = url;
            delete avatar.dataset.lobbyActiveSlug;
        }
        if (builtin && classicArt(slug)) {
            selectionPortrait(slug).then(face => {
                if (!face || this.displayedSlug !== slug) return;
                if (this.selectionArt) this.selectionArt.src = face;
                if (avatar) avatar.src = face;
            });
        }
        this.activeNameElements.forEach((element) => {
            element.textContent = fullName;
        });

        this.focusLabelElements.forEach((element) => {
            element.textContent = `تمرکز ${localizedName}`;
        });
        if (this.selectedAnnouncement && this.selectedAnnouncement.textContent !== `کاراکتر فعال: ${localizedName}`) {
            this.selectedAnnouncement.textContent = `کاراکتر فعال: ${localizedName}`;
        }
    }

    async guard(callback) {
        try {
            await callback();
        } catch (error) {
            this.showToast(error.message ?? 'عملیات ناموفق بود.', true);
            console.error(error);
        }
    }

    setSubmitting(submitting) {
        if (!this.submitButton) {
            return;
        }

        this.submitButton.disabled = submitting;
        this.submitButton.textContent = submitting
            ? 'در حال ساخت...'
            : 'افزودن کاراکتر';
    }

    showFormError(error) {
        if (!this.formError) {
            return;
        }

        const messages = Object.values(error.errors ?? {})
            .flat()
            .filter(Boolean);

        this.formError.textContent =
            messages[0] ?? error.message ?? 'فرم معتبر نیست.';
        this.formError.hidden = false;
    }

    clearFormError() {
        if (this.formError) {
            this.formError.hidden = true;
            this.formError.textContent = '';
        }
    }

    showToast(message, danger = false) {
        const toast = document.createElement('div');
        toast.className = danger ? 'arcade-toast is-danger' : 'arcade-toast';
        toast.textContent = message;
        toast.dataset.uiNotice = 'passive';
        toast.setAttribute('role', danger ? 'alert' : 'status');
        assignUiLayer(toast, UI_LAYER.TOAST);
        document.body.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('is-visible'));

        window.setTimeout(() => {
            toast.classList.remove('is-visible');
            window.setTimeout(() => toast.remove(), 250);
        }, 2500);
    }

    slugify(value) {
        return value
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || `character-${Date.now()}`;
    }

    dispose() {
        this.orbitSerial++;
        this.orbit?.querySelector('[data-orbit-close]').removeEventListener('click', this.orbitClose);
        this.orbitButton?.removeEventListener('click', this.openOrbit);
        this.pauseOrbit?.removeEventListener('click', this.openOrbit);
        if (this.orbit?.open) this.orbit.close();
        this.root.removeEventListener('sidebar:changed', this.onSidebarChanged);
        this.previewObserver?.disconnect();
        this.previewObserver = null;
        this.previewRows = new WeakMap();
    }

    escape(value) {
        const element = document.createElement('div');
        element.textContent = String(value ?? '');
        return element.innerHTML;
    }
}
