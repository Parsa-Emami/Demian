<?php
declare(strict_types=1);
namespace Tests\Unit;

use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Subscription\FeatureEntitlement as F;
use Domain\Tenancy\Subscription\SubscriptionState as S;
use PHPUnit\Framework\TestCase;

final class FeatureEntitlementTest extends TestCase
{
    public function test_complete_role_state_feature_matrix(): void
    {
        foreach (F::cases() as $feature) foreach (S::cases() as $state) foreach (StaffRole::cases() as $role) foreach ([false,true] as $branch) {
            $org=in_array($role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) && !$branch;
            $expected=$org && ($state===S::Active || ($feature===F::ReportsRead && in_array($state,[S::Trial,S::Grace],true)));
            self::assertSame($expected,$feature->permits($state,$role,$branch));
        }
    }
}
