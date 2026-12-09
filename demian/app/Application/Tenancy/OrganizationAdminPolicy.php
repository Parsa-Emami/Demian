<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;

final class OrganizationAdminPolicy
{
    public function requirePermission(ResolvedTenant $actor,TenantId $target,AdminPermission $permission): void
    {
        if (!$actor->tenantId->equals($target) || $actor->role!==StaffRole::OrganizationAdmin || $actor->branchId!==null || !in_array($permission,[
            AdminPermission::DashboardRead,AdminPermission::BranchList,AdminPermission::BranchRegister,
            AdminPermission::BranchTransition,AdminPermission::StaffList,AdminPermission::StaffInvite,
            AdminPermission::StaffTransition,AdminPermission::AuditRead,
        ],true)) throw new ContextDenied();
    }

    public function requireSubordinate(StaffRole $role): void
    {
        if (!in_array($role,[StaffRole::BranchManager,StaffRole::Cashier],true)) throw new ContextDenied();
    }
}
