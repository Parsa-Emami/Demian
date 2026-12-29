const digits = new Intl.NumberFormat('fa-IR');
const count = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => count(n) && n > 0;
const unavailable = 'رتبهٔ شخصی در دسترس نیست. جدول عمومی را می‌توانی ببینی.';

export function matchWeeklyBoard(board, week) {
    if (board?.mode !== 'online' || !/^weekly:tehran:\d{4}-\d{2}-\d{2}$/.test(board.period_key)) return false;
    if (week) return board.period_key === 'weekly:tehran:' + week && board.is_current === false
        && ['finalized', 'archive_pending'].includes(board.status);
    return board.is_current === true && board.status === 'live_preview'
        && Date.parse(board.server_time) < Date.parse(board.next_reset_at);
}

export async function weeklyView(service, week) {
    const own = await service.myWeeklyRanking(week);
    if (Array.isArray(own?.data)) {
        const { my_best, my_rank, ...shared } = own;
        const board = { ...shared, mode: 'online' };
        if (matchWeeklyBoard(board, week)) return { board, own };
    }
    return { board: await service.weeklyRanking(week), own };
}

export function entryDeadline(board, schedule, now, boardAt, scheduleAt = boardAt) {
    if (!board?.is_current || board.status !== 'live_preview' || schedule?.status !== 'active'
        || schedule.period_key !== board.period_key) return null;
    const end = Date.parse(board.next_reset_at);
    const cutoff = Date.parse(schedule.new_starts_close_at);
    const current = Math.max(
        Date.parse(board.server_time) + Math.max(0, now - boardAt),
        Date.parse(schedule.server_time) + Math.max(0, now - scheduleAt),
    );
    if (!Number.isFinite(current) || !Number.isFinite(cutoff) || cutoff > end || end !== Date.parse(schedule.ends_at)) return null;
    return Math.max(0, Math.ceil((cutoff - current) / 1000));
}

export function boardSummary(board) {
    const { qualified_participants: qualified, participants } = board;
    if (!count(qualified) || !positive(participants) || qualified > participants) return '';
    return digits.format(qualified) + ' نفر از ' + digits.format(participants) + ' بازیکن به حدنصاب مشارکت رسیده‌اند.';
}

export function qualificationText(row, board) {
    const minimum = board.rules?.minimum_cohort;
    const label = row.qualified === true ? 'حدنصاب تکمیل شده' : 'زیر حدنصاب';
    if (!count(row.cohort_size) || !positive(minimum)) return label;
    return label + ' · ' + digits.format(row.cohort_size) + ' بازیکن، حداقل ' + digits.format(minimum);
}

export function personalStanding(board, own) {
    if (board.status === 'archive_pending') return 'رتبهٔ این هفته پس از تسویه نمایش داده می‌شود.';
    if (!own || own.period_key !== board.period_key || own.status !== board.status
        || (board.status === 'finalized' && (!board.snapshot_hash || own.snapshot_hash !== board.snapshot_hash))) return unavailable;
    if (own.my_best === null && own.my_rank === null) return 'در این هفته رکورد رقابتی ثبت نکرده‌ای.';
    const { my_best: best, my_rank: rank, participants } = own;
    const minimum = board.rules?.minimum_cohort;
    const maximum = board.rules?.maximum_points;
    if (!positive(rank) || !positive(participants) || rank > participants
        || !count(best?.competition_points) || (positive(maximum) && best.competition_points > maximum)) return unavailable;
    const parts = [
        'رتبهٔ شما ' + digits.format(rank) + ' از ' + digits.format(participants),
        digits.format(best.competition_points) + (positive(maximum) ? ' از ' + digits.format(maximum) : '') + ' امتیاز',
        best.source_game_id, qualificationText(best, board),
    ];
    if (board.status === 'live_preview') {
        if (best.qualified === false && count(best.cohort_size) && positive(minimum) && best.cohort_size < minimum) {
            parts.push('تا حدنصاب این بازی ' + digits.format(minimum - best.cohort_size) + ' نفر باقی مانده');
        }
        parts.push('رتبه موقت است');
    }
    return parts.filter(Boolean).join(' · ');
}
