<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use Domain\Tenancy\Staff\StaffRole;

enum FeatureEntitlement: string
{
    case ReportsRead='reports.read';
    case CompetitionManage='competition.manage';
    case StaffInvite='staff.invite';

    public function permits(SubscriptionState $state,StaffRole $role,bool $branchScoped): bool
    {
        if ($branchScoped || !in_array($role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true)) return false;
        return match($state) {
            SubscriptionState::Active=>true,
            SubscriptionState::Trial,SubscriptionState::Grace=>$this===self::ReportsRead,
            SubscriptionState::Suspended,SubscriptionState::Cancelled=>false,
        };
    }
}
