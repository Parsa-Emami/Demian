<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

enum BranchManagerPermission: string
{
    case DashboardRead = 'manager.dashboard.read';
    case ReportRead = 'manager.report.read';
    case CashierList = 'manager.cashier.list';
    case CashierRead = 'manager.cashier.read';
    case CashierInvite = 'manager.cashier.invite';
    case CashierTransition = 'manager.cashier.transition';
    case AuditRead = 'manager.audit.read';
    case BranchTransition = 'branch.transition';
    case OrganizationManage = 'organization.manage';
    case BillingManage = 'billing.manage';
    case PlatformManage = 'platform.manage';
}
