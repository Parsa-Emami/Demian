<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class StaffLifecycleSessionRevocationTest extends TestCase
{
    use RefreshDatabase;

    public function test_membership_transition_revokes_only_its_sessions_and_preserves_other_memberships(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$member,$first]=F::cashier($a,$oa,3,'checkout-1');
        $admin=app(TenantAdministration::class);
        $sessions=app(StaffSessionService::class);
        $staff=new StaffId(F::id(3,3));
        $other=new MembershipId(F::id(4,4));
        $admin->invite($b->host->value,$ob,$other,$staff,StaffRole::Cashier,$b->branchId);
        $admin->changeMembership($b->host->value,$ob,$other,MembershipState::Active,1);
        $foreign=$sessions->signIn($b->host->value,'fixture.cashier3',F::PASSWORD,$other)->token();
        $localAdmin=new MembershipId(F::id(4,5));
        $admin->invite($a->host->value,$oa,$localAdmin,$staff,StaffRole::OrganizationAdmin,null);
        $admin->changeMembership($a->host->value,$oa,$localAdmin,MembershipState::Active,1);
        $peerRole=$sessions->signIn($a->host->value,'fixture.cashier3',F::PASSWORD,$localAdmin)->token();
        $second=$sessions->signIn($a->host->value,'fixture.cashier3',F::PASSWORD,$member)->token();
        $admin->changeMembership($a->host->value,$oa,$member,MembershipState::Suspended,2);
        self::assertSame(2,DB::table('dea_staff_sessions')->where('tenant_id',$a->tenantId->value)->where('membership_id',$member->value)->whereNotNull('revoked_at')->count());
        foreach ([$first,$second] as $token) {
            try {
                $sessions->authenticate($a->host->value,$token);
                self::fail('Suspended membership session remained usable.');
            } catch (ContextDenied) {}
        }
        $sessions->authenticate($b->host->value,$foreign);
        $sessions->authenticate($a->host->value,$peerRole);
        $sessions->authenticate($a->host->value,$oa);
        $admin->changeMembership($a->host->value,$oa,$member,MembershipState::Active,3);
        $fresh=$sessions->signIn($a->host->value,'fixture.cashier3',F::PASSWORD,$member)->token();
        $sessions->authenticate($a->host->value,$fresh);
        self::assertSame(2,DB::table('dea_staff_sessions')->where('tenant_id',$a->tenantId->value)->where('membership_id',$member->value)->whereNotNull('revoked_at')->count());
        $admin->changeMembership($a->host->value,$oa,$member,MembershipState::Revoked,4);
        self::assertSame(3,DB::table('dea_staff_sessions')->where('tenant_id',$a->tenantId->value)->where('membership_id',$member->value)->whereNotNull('revoked_at')->count());
        $sessions->authenticate($b->host->value,$foreign);
        $sessions->authenticate($a->host->value,$peerRole);
    }

    public function test_administrative_revocation_is_scoped_audited_and_rejects_stale_revision(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$member,$first]=F::cashier($a,$oa,3,'checkout-1');
        [$other,$foreign]=F::cashier($b,$ob,4,'checkout-2');
        $admin=app(\App\Infrastructure\Tenancy\DatabaseTenantAdministration::class);
        $sessions=app(StaffSessionService::class);
        foreach ([[$a->host->value,$oa,$member,1],[$b->host->value,$ob,$member,2],[$a->host->value,$first,$a->ownerMembershipId,1]] as [$host,$token,$target,$revision]) {
            try {
                $admin->revokeMembershipSessions($host,$token,$target,$revision);
                self::fail('Unauthorized revocation succeeded.');
            } catch (ContextDenied) {}
        }
        self::assertSame(1,$admin->revokeMembershipSessions($a->host->value,$oa,$member,2));
        self::assertSame(0,$admin->revokeMembershipSessions($a->host->value,$oa,$member,2));
        try {
            $sessions->authenticate($a->host->value,$first);
            self::fail('Revoked grant remained usable.');
        } catch (ContextDenied) {}
        $sessions->authenticate($b->host->value,$foreign);
        $sessions->authenticate($a->host->value,$oa);
        $fresh=$sessions->signIn($a->host->value,'fixture.cashier3',F::PASSWORD,$member)->token();
        $sessions->authenticate($a->host->value,$fresh);
        self::assertSame(2,DB::table('dea_authorization_audit')->where('tenant_id',$a->tenantId->value)->where('permission','staff.sessions.revoke')->where('resource_id',$member->value)->count());
    }
}
