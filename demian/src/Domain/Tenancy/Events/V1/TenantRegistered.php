<?php

declare(strict_types=1);

namespace Domain\Tenancy\Events\V1;

use Domain\Shared\DomainEvent;
use Domain\Tenancy\TenantId;

final readonly class TenantRegistered implements DomainEvent
{
    public function __construct(public TenantId $tenantId) {}

    public static function contractId(): string
    {
        return 'tenancy.tenant.registered.v1';
    }

    public function payload(): array
    {
        return ['tenant_id' => $this->tenantId->value, 'state' => 'pending', 'revision' => 1];
    }
}
