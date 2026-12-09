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

    public function __serialize(): array
    {
        throw new \LogicException('Session grant cannot be serialized.');
    }

    public function __unserialize(array $data): void
    {
        throw new \LogicException('Session grant cannot be restored.');
    }

    public function __debugInfo(): array
    {
        return ['token'=>'[redacted]','expiresAt'=>$this->expiresAt];
    }
}
