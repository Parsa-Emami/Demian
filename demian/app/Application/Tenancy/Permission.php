<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

enum Permission: string
{
    case TenantRead = 'tenant.read';
    case BranchRead = 'branch.read';
    case BranchTransition = 'branch.transition';
    case MembershipRead = 'membership.read';
    case MembershipInvite = 'membership.invite';
    case MembershipTransition = 'membership.transition';
    case PlatformManage = 'platform.manage';
}
