<?php

namespace App\Application\Analytics;

final readonly class RetentionRows
{
    public function __construct(public array $rows, public bool $truncated) {}
}
