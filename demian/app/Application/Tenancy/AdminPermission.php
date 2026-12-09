<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

enum AdminPermission: string
{
    case DashboardRead = 'admin.dashboard.read';
    case BranchList = 'admin.branch.list';
    case BranchRegister = 'admin.branch.register';
    case BranchTransition = 'admin.branch.transition';
    case StaffList = 'admin.staff.list';
    case StaffInvite = 'admin.staff.invite';
    case StaffTransition = 'admin.staff.transition';
    case AuditRead = 'admin.audit.read';
    case OwnerSettings = 'owner.settings.update';
    case OwnershipTransfer = 'owner.transfer.accept';
    case BillingManage = 'billing.manage';
    case PlatformManage = 'platform.manage';
}
