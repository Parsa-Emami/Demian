<?php

declare(strict_types=1);

namespace App\Application\Tenancy\Platform;

use DateTimeImmutable;

final readonly class SupportChallenge
{
    public function __construct(public string $id,public string $message,public DateTimeImmutable $expiresAt) {}
}
