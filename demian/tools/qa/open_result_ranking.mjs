import assert from 'node:assert/strict';

export async function openResultRanking(page) {
    const details = page.locator('[data-screen="results"] [data-results-details]');
    const action = details.locator('[data-shell-action="leaderboard"]');
    await details.waitFor({ state: 'visible' });
    assert.equal(await details.evaluate(element => element.open), false);
    assert.equal(await action.isVisible(), false);
    await details.locator('summary').click();
    await action.click();
    await page.locator('[data-screen="leaderboard"]').waitFor({ state: 'visible' });
}
