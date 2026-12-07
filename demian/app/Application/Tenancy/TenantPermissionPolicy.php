<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;

final class TenantPermissionPolicy
{
    public function tenant(ResolvedTenant $actor,TenantId $target,Permission $permission): void
    {
        if (!$actor->tenantId->equals($target) || $permission!==Permission::TenantRead || !$this->organizationRole($actor)) throw new ContextDenied();
    }

    private function organizationRole(ResolvedTenant $actor): bool
    {
        return $actor->branchId===null && in_array($actor->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true);
    }

    public function branch(ResolvedTenant $actor,BranchSnapshot $target,Permission $permission): void
    {
        if (!$actor->tenantId->equals($target->tenantId)) throw new ContextDenied();
        if ($this->organizationRole($actor) && in_array($permission,[Permission::BranchRead,Permission::BranchTransition],true)) return;
        if ($permission===Permission::BranchRead && $actor->role->isBranchScoped() && $actor->branchId?->equals($target->id)) return;
        throw new ContextDenied();
    }

    public function membership(ResolvedTenant $actor,MembershipSnapshot $target,Permission $permission): void
    {
        if (!$actor->tenantId->equals($target->tenantId)) throw new ContextDenied();
        if ($permission===Permission::MembershipRead) {
            if ($actor->membershipId->equals($target->id) && $actor->staffId->equals($target->staffId)) return;
            if ($this->organizationRole($actor)) return;
            if ($actor->role===StaffRole::BranchManager && $actor->branchId!==null && $target->branchId!==null && $actor->branchId->equals($target->branchId) && $target->role===StaffRole::Cashier) return;
            throw new ContextDenied();
        }
        if (!in_array($permission,[Permission::MembershipInvite,Permission::MembershipTransition],true) || $actor->staffId->equals($target->staffId)) throw new ContextDenied();
        if ($this->organizationRole($actor)) {
            if ($actor->role===StaffRole::OrganizationOwner || in_array($target->role,[StaffRole::BranchManager,StaffRole::Cashier],true)) return;
        }
        if ($actor->role===StaffRole::BranchManager && $target->role===StaffRole::Cashier && $actor->branchId!==null && $target->branchId!==null && $actor->branchId->equals($target->branchId)) return;
        throw new ContextDenied();
    }

    public function platform(ResolvedTenant $actor): never
    {
        throw new ContextDenied();
    }
}
