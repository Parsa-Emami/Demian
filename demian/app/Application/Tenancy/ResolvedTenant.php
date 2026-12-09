<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;

final readonly class ResolvedTenant
{
    public function __construct(
        public HostName $host,
        public TenantId $tenantId,
        public StaffId $staffId,
        public MembershipId $membershipId,
        public StaffRole $role,
        public ?BranchId $branchId,
        public int $tenantRevision,
        public int $membershipRevision,
        public ?int $branchRevision,
    ) {}

    public function scope(): Scope
    {
        return Scope::tenant($this->tenantId);
    }
}
