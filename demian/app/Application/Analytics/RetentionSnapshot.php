<?php

namespace App\Application\Analytics;

use App\Application\Analytics\V1\RetentionQuery;
use App\Application\Analytics\V1\RetentionSnapshotDto;
use App\Application\Contracts\Result;
use DateTimeImmutable;
use DateTimeZone;
use Domain\Arcade\CohortRetention;
use Domain\Shared\Clock;

final readonly class RetentionSnapshot
{
    public function __construct(private Clock $clock, private RetentionReader $reader) {}

    public function execute(int $days = 90, bool $strictEvidence = false, ?DateTimeImmutable $cutoff = null): array
    {
        return $this->handle(new RetentionQuery($days, $strictEvidence, $cutoff))->value();
    }

    public function handle(RetentionQuery $query): Result
    {
        $today = DateTimeImmutable::createFromInterface($query->cutoff ?? $this->clock->now())
            ->setTimezone(new DateTimeZone('Asia/Tehran'))->setTime(0, 0);
        $days = max(1, min(90, $query->days));
        $result = $this->reader->read($today, $days, $query->strictEvidence);
        $date = $today->format('Y-m-d');

        $dto = new RetentionSnapshotDto(
            $result->truncated ? 'incomplete' : ($result->rows ? 'ok' : 'no_data'),
            $date, $days, count($result->rows), $result->truncated,
            CohortRetention::summarize($result->rows, $date),
        );
        return Result::success($dto->toArray());
    }
}
