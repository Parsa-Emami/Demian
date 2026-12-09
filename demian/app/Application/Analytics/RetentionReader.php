<?php

namespace App\Application\Analytics;

use DateTimeImmutable;

interface RetentionReader
{
    public function read(DateTimeImmutable $cutoff, int $days, bool $strictEvidence): RetentionRows;
}
