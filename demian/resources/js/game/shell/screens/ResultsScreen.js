import { formatGameRecord, recordHeading } from '../../leaderboard/GameRecord.js';
import { gameOutcomeHint } from '../../design/GameExperience.js';
import { rankingResultUX } from '../../ui/GameFailureUX.js';
import BaseScreen from './BaseScreen';

const resultValue = (value, digits) => typeof value === 'number'
    ? Number.isFinite(value) ? digits.format(value) : '—'
    : typeof value === 'string' && value.trim() && !/^NaN$/i.test(value.trim()) ? value : '—';

const resultDigits = new Intl.NumberFormat('fa-IR');

export default class ResultsScreen extends BaseScreen {
    constructor(options) {
        super(options);
        this.title = this.element.querySelector('[data-results-title]');
        this.subtitle = this.element.querySelector('[data-results-subtitle]');
        this.score = this.element.querySelector('[data-results-score]');
        this.scoreLabel = this.element.querySelector('[data-results-score-label]');
        this.stats = this.element.querySelector('[data-results-stats]');
        this.restartButton = this.element.querySelector('[data-results-restart]');
        this.details = this.element.querySelector('[data-results-details]');
        this.outcome = this.element.querySelector('[data-results-outcome]');
        this.returnToWorld = this.element.querySelector('[data-results-return-to-world]');
        this.payload = null;
        this.ranking = this.element.querySelector('[data-results-ranking]');
        this.retryRanking = this.element.querySelector('[data-results-ranking-retry]');
        this.learningTip = this.element.querySelector('[data-results-learning-tip]');
        this.recordNote = this.element.querySelector('[data-results-record-note]');
        this.rewardNote = this.element.querySelector('[data-results-reward-note]');
        this.rankedLinks = this.element.querySelectorAll?.('[data-shell-action="leaderboard"], [data-shell-action="rewards"]') ?? [];
    }

    async beforeOpen(payload) {
        this.payload = payload ?? {};
        payload = this.payload;
        const current = this.payload;
        this.renderRanking({ status: payload.ranking ? 'checking' : 'unknown' });
        const practice = payload.practiceOnly === true;
        if (this.rewardNote) this.rewardNote.hidden = practice;
        for (const link of this.rankedLinks) link.hidden = practice;
        if (payload.ranking) Promise.resolve(payload.ranking).then(result => {
            if (this.payload === current) this.renderRanking(result);
        }).catch(() => { if (this.payload === current) this.renderRanking({ status: 'pending', retryable: true }); });
        if (this.title) this.title.textContent = payload.title ?? 'نتیجه‌ی بازی';
        if (this.subtitle) this.subtitle.textContent = payload.subtitle ?? '';
        // Inert, game-specific retry coaching. No unverified score is promoted.
        const success = payload.failed !== true && payload.success !== false && payload.won !== false;
        if (this.outcome) this.outcome.textContent = success ? 'ROUND CLEAR' : 'GAME OVER';
        if (this.details) this.details.open = false;
        const tip = payload.practiceGoal ?? gameOutcomeHint(payload.gameId, { success });
        if (this.restartButton) this.restartButton.textContent = success ? 'شروع دور بعد' : 'دوباره بازی کن';
        this.element.scrollTop = 0;
        const panel = this.element.querySelector('.results-panel');
        if (panel) panel.scrollTop = 0;
        if (this.learningTip) {
            this.learningTip.hidden = !tip;
            this.learningTip.textContent = tip || '';
        }
        const record = payload.resultMetric ?? payload.deviceRecord;
        const heading = payload.resultMetricLabel ?? (record ? recordHeading(payload.gameId, 'device') : 'امتیاز');
        if (this.scoreLabel) this.scoreLabel.textContent = heading;
        if (this.score) this.score.textContent = record
            ? formatGameRecord(payload.gameId, record) : resultValue(payload.score, resultDigits);
        this.score?.parentElement?.toggleAttribute('data-long', this.score.textContent.length > 9);
        this.renderStats(payload.stats ?? {});
        if (this.returnToWorld) this.returnToWorld.hidden = payload.returnToWorld !== true;
        if (this.details) this.details.hidden = practice && !tip && !Object.keys(payload.stats ?? {}).length;
    }

    renderStats(stats) {
        if (!this.stats) return;
        this.stats.replaceChildren();

        Object.entries(stats).forEach(([label, value]) => {
            const row = document.createElement('div');
            const labelElement = document.createElement('span');
            const valueElement = document.createElement('strong');
            labelElement.textContent = String(label);
            valueElement.textContent = resultValue(value, resultDigits);
            row.append(labelElement, valueElement);
            this.stats.appendChild(row);
        });
    }

    renderRanking(result = {}) {
        const info = rankingResultUX(result.status);
        const local = ['practice', 'beginner-practice'].includes(result.status);
        if (this.ranking) {
            if (result.status === 'checking') this.ranking.textContent = 'در حال بررسی رکورد…';
            else if (result.status === 'unknown') this.ranking.textContent = '';
            else this.ranking.textContent = local ? 'تمرینی · فقط روی این دستگاه' : info.heading;
        }
        if (this.recordNote) {
            this.recordNote.hidden = this.payload?.practiceOnly === true || result.status === 'checking' || this.ranking?.textContent === info.heading;
            this.recordNote.textContent = info.heading;
        }
        if (this.rewardNote) this.rewardNote.textContent = info.detail;
        if (this.retryRanking) this.retryRanking.hidden = result.retryable !== true;
    }
}
