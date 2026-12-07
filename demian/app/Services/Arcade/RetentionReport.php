<?php

namespace App\Services\Arcade;

use App\Application\Analytics\RetentionSnapshot;
use Carbon\CarbonImmutable;

final class RetentionReport
{
    public function __construct(private readonly RetentionSnapshot $useCase) {}

    public function snapshot(int $days = 90, bool $strictEvidence = false, ?CarbonImmutable $cutoff = null): array
    {
        return $this->useCase->execute($days, $strictEvidence, $cutoff);
    }
}
