export async function enter(page, mobile, url) {
    await page.goto(url);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    await press('.menu-character-button');
    await press('[data-select-character="builtin-helia"]');
    await page.waitForFunction(() => window.demianGameApplication.characterVisuals.activeSlug === 'helia');
    if (!mobile) await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
    await press('[data-shell-action="continue"]');
    await page.waitForFunction(() => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        if (app.sessionState !== 'playing' || app.activeGameId !== 'open-world' || !game.firstFrameRendered) return false;
        const actor = game.characterManager.activeEntity;
        return actor.character.slug === 'helia' && actor.texture.image.naturalWidth && !game.pixelRenderer.garden.pending.size;
    });
    return page.evaluate(async () => {
        const app = window.demianGameApplication;
        app.runtime.pause({ notifyGame: false });
        const manager = app.activeGame.characterManager;
        const variant = manager.visualService.runtimeVariant({ player: true, slug: 'helia' });
        const actor = await manager.ensureEntity(manager.activeRecord, 0, { variant });
        actor.animator.play('idle', { restart: true });
        actor.presentationTime = 2;
        return { revision: actor.atlas.meta.artRevision, idle: actor.animator.currentFrameName(), variant: actor.runtimeSpriteVariant,
            reduced: app.settings.resolvedReducedMotion() };
    });
}
