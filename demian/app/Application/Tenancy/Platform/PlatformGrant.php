<?php

declare(strict_types=1);

namespace App\Application\Tenancy\Platform;

use DateTimeImmutable;
use LogicException;
use SensitiveParameter;

final readonly class PlatformGrant
{
    public function __construct(#[SensitiveParameter] private string $secret,public DateTimeImmutable $expiresAt) {}

    public function token(): string { return $this->secret; }

    public function __serialize(): array { throw new LogicException('Platform grant cannot be serialized.'); }

    public function __unserialize(array $data): void { throw new LogicException('Platform grant cannot be restored.'); }

    public function __debugInfo(): array { return ['token'=>'[redacted]','expiresAt'=>$this->expiresAt]; }
}
