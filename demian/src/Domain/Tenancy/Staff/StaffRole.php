<?php

declare(strict_types=1);

namespace Domain\Tenancy\Staff;

enum StaffRole: string
{
    case OrganizationOwner = 'organization_owner';
    case OrganizationAdmin = 'organization_admin';
    case BranchManager = 'branch_manager';
    case Cashier = 'cashier';

    public function isBranchScoped(): bool
    {
        return in_array($this,[self::BranchManager,self::Cashier],true);
    }
}
