<?php

declare(strict_types=1);

namespace Domain\Tenancy\Events\V1;

use Domain\Shared\DomainEvent;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\TenantId;

final readonly class BranchRegistered implements DomainEvent
{
    public function __construct(public TenantId $tenantId,public BranchId $branchId) {}

    public static function contractId(): string
    {
        return 'tenancy.branch.registered.v1';
    }

    public function payload(): array
    {
        return ['tenant_id'=>$this->tenantId->value,'branch_id'=>$this->branchId->value,'state'=>'pending','revision'=>1];
    }
}
