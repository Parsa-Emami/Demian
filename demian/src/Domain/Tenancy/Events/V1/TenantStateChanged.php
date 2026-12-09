<?php

declare(strict_types=1);

namespace Domain\Tenancy\Events\V1;

use Domain\Shared\DomainEvent;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use InvalidArgumentException;

final readonly class TenantStateChanged implements DomainEvent
{
    public function __construct(public TenantId $tenantId, public TenantState $from, public TenantState $to, public int $revision)
    {
        if (!$from->allows($to) || $revision < 2) {
            throw new InvalidArgumentException('Invalid tenant lifecycle event.');
        }
    }

    public static function contractId(): string
    {
        return 'tenancy.tenant.state-changed.v1';
    }

    public function payload(): array
    {
        return ['tenant_id' => $this->tenantId->value, 'from' => $this->from->value, 'to' => $this->to->value, 'revision' => $this->revision];
    }
}
