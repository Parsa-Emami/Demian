<?php

declare(strict_types=1);

namespace Domain\Tenancy\Events\V1;

use Domain\Shared\DomainEvent;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class BranchStateChanged implements DomainEvent
{
    public function __construct(public TenantId $tenantId,public BranchId $branchId,public BranchState $from,public BranchState $to,public int $revision)
    {
        if (!$from->allows($to) || $revision<2) throw new InvalidArgumentException('Invalid branch state event.');
    }

    public static function contractId(): string
    {
        return 'tenancy.branch.state-changed.v1';
    }

    public function payload(): array
    {
        return ['tenant_id'=>$this->tenantId->value,'branch_id'=>$this->branchId->value,'from'=>$this->from->value,'to'=>$this->to->value,'revision'=>$this->revision];
    }
}
