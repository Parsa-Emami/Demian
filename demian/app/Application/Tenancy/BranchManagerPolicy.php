<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;

final class BranchManagerPolicy
{
    public function requirePermission(ResolvedTenant $actor,TenantId $tenant,BranchId $branch,BranchManagerPermission $permission): void
    {
        if ($actor->role!==StaffRole::BranchManager || $actor->branchId===null || $actor->branchRevision===null || $actor->branchRevision<1
            || !$actor->tenantId->equals($tenant) || !$actor->branchId->equals($branch)
            || !in_array($permission,[BranchManagerPermission::DashboardRead,BranchManagerPermission::ReportRead,
                BranchManagerPermission::CashierList,BranchManagerPermission::CashierRead,BranchManagerPermission::CashierInvite,
                BranchManagerPermission::CashierTransition,BranchManagerPermission::AuditRead],true)) throw new ContextDenied();
    }

    public function requireCashier(ResolvedTenant $actor,MembershipSnapshot $target,BranchManagerPermission $permission): void
    {
        if ($target->role!==StaffRole::Cashier || $target->branchId===null || $target->staffId->equals($actor->staffId)
            || !in_array($permission,[BranchManagerPermission::CashierRead,BranchManagerPermission::CashierTransition],true)) throw new ContextDenied();
        $this->requirePermission($actor,$target->tenantId,$target->branchId,$permission);
    }
}
