<?php

namespace App\Application\Analytics;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Arcade\CohortRetention;
use Domain\Shared\Clock;

final readonly class RetentionSnapshot
{
    public function __construct(private Clock $clock, private RetentionReader $reader) {}

    public function execute(int $days = 90, bool $strictEvidence = false, ?DateTimeImmutable $cutoff = null): array
    {
        $today = DateTimeImmutable::createFromInterface($cutoff ?? $this->clock->now())
            ->setTimezone(new DateTimeZone('Asia/Tehran'))->setTime(0, 0);
        $days = max(1, min(90, $days));
        $result = $this->reader->read($today, $days, $strictEvidence);
        $date = $today->format('Y-m-d');

        return ['status' => $result->truncated ? 'incomplete' : ($result->rows ? 'ok' : 'no_data'),
            'timezone' => 'Asia/Tehran', 'as_of' => $date, 'days' => $days,
            'definition' => 'Exact-day verified-play retention of surviving registered accounts; mature days only.',
            'limitations' => ['Practice and unregistered play excluded', 'Deleted accounts excluded', 'Not a causal measure of game quality'],
            'players' => count($result->rows), 'truncated' => $result->truncated,
            'cohorts' => CohortRetention::summarize($result->rows, $date)];
    }
}
