<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DateTimeImmutable;
use SensitiveParameter;

final readonly class StaffSessionGrant
{
    public function __construct(#[SensitiveParameter] private string $secret,public DateTimeImmutable $expiresAt) {}

    public function token(): string
    {
        return $this->secret;
    }

    public function __debugInfo(): array
    {
        return ['token'=>'[redacted]','expiresAt'=>$this->expiresAt];
    }
}
