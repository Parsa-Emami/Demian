<?php

namespace App\Application\Analytics\V1;

use App\Application\Contracts\Query;
use DateTimeImmutable;

final readonly class RetentionQuery implements Query
{
    public function __construct(public int $days = 90, public bool $strictEvidence = false, public ?DateTimeImmutable $cutoff = null) {}

    public static function contractId(): string
    {
        return 'analytics.retention.query.v1';
    }
}
