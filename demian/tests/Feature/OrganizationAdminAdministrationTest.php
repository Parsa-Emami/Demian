<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\OwnerTransferId;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Http\Tenancy\AdminDashboardController;
use App\Http\Tenancy\OwnerDashboardController;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseOrganizationAdmin;
use App\Infrastructure\Tenancy\DatabaseOrganizationOwner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

final class OrganizationAdminAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-dea19-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-12-07T12:00:00Z'));
        $this->app->instance(Clock::class,$clock);
        Route::get('/_dea19-fixture/admin',AdminDashboardController::class);
        Route::get('/_dea19-fixture/owner',OwnerDashboardController::class);
    }

    private function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

    private function provision(int $n): array
    {
        $p=new ProvisioningPlan(new TenantId($this->uuid(1,$n)),new OrganizationName('Cafe '.$n),new StaffId($this->uuid(3,$n)),new MembershipId($this->uuid(4,1)),new BranchId($this->uuid(2,1)),new OrganizationName('Branch'),new HostName('cafe'.$n.'.example.test'));
        $s=Scope::platform();$r=app(DatabaseTenantProvisioning::class);
        app(DatabaseIdentityProvisioner::class)->createStaff($s,$p->ownerId,'fixture.owner'.$n,self::PASSWORD);
        $r->prepare($s,$p);$r->activate($s,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
        return [$p,app(StaffSessionService::class)->signIn($p->host->value,'fixture.owner'.$n,self::PASSWORD,$p->ownerMembershipId)->token()];
    }

    private function identity(int $n): StaffId
    {
        $id=new StaffId($this->uuid(3,$n));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$id,'fixture.staff'.$n,self::PASSWORD);
        return $id;
    }

    private function staff(ProvisioningPlan $p,string $owner,int $n,StaffRole $role): array
    {
        $id=$this->identity($n);$m=new MembershipId($this->uuid(4,$n));
        $admin=app(TenantAdministration::class);$h=$p->host->value;
        $admin->invite($h,$owner,$m,$id,$role,$role->isBranchScoped()?$p->branchId:null);
        $admin->changeMembership($h,$owner,$m,MembershipState::Active,1);
        return [$m,app(StaffSessionService::class)->signIn($h,'fixture.staff'.$n,self::PASSWORD,$m)->token()];
    }

    private function denies(callable $fn): void
    {
        try { $fn(); } catch (ContextDenied) { self::assertTrue(true);return; }
        self::fail('Unauthorized administrative operation accepted.');
    }

    public function test_http_role_isolation_and_minimal_dashboard(): void
    {
        [$a,$ownerA]=$this->provision(1);[$b,$ownerB]=$this->provision(2);
        [, $adminA]=$this->staff($a,$ownerA,3,StaffRole::OrganizationAdmin);
        [, $adminB]=$this->staff($b,$ownerB,4,StaffRole::OrganizationAdmin);
        [, $cashier]=$this->staff($a,$ownerA,5,StaffRole::Cashier);
        $url=fn($p,$role='admin')=>'https://'.$p->host->value.'/_dea19-fixture/'.$role;
        $response=$this->getJson($url($a),['Authorization'=>'Bearer '.$adminA])->assertOk()->assertJsonPath('tenant.id',$a->tenantId->value)->assertJsonPath('analytics.subordinates.active',1)->assertHeader('X-Frame-Options','DENY');
        self::assertArrayNotHasKey('financial',$response->json());self::assertArrayNotHasKey('subscription',$response->json());self::assertArrayNotHasKey('settings',$response->json());
        $this->getJson($url($b),['Authorization'=>'Bearer '.$adminB])->assertOk()->assertJsonPath('analytics.subordinates.active',0);
        $this->get($url($a),['Authorization'=>'Bearer '.$adminA])->assertOk()->assertSee('داشبورد مدیر سازمان')->assertDontSee($adminA)->assertDontSee('Cafe 2');
        foreach ([$ownerA,$adminB,$cashier] as $token) $this->getJson($url($a),['Authorization'=>'Bearer '.$token])->assertForbidden();
        $this->getJson($url($a,'owner'),['Authorization'=>'Bearer '.$adminA])->assertForbidden();
        $this->getJson($url($a).'?tenant_id='.$b->tenantId->value,['Authorization'=>'Bearer '.$adminA])->assertForbidden();
        $this->getJson($url($a),['Authorization'=>'Bearer '.$adminA,'X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->getJson($url($a))->assertForbidden();
    }

    public function test_branch_scope_pagination_and_revision(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);
        [, $ta]=$this->staff($a,$oa,3,StaffRole::OrganizationAdmin);[, $tb]=$this->staff($b,$ob,4,StaffRole::OrganizationAdmin);
        $r=app(DatabaseOrganizationAdmin::class);$h=$a->host->value;$id=new BranchId($this->uuid(2,2));
        self::assertSame(BranchState::Pending,$r->registerBranch($h,$ta,$id,new OrganizationName('Second'))->state);
        self::assertSame(BranchState::Active,$r->changeBranch($h,$ta,$id,BranchState::Active,1)->state);
        $this->denies(fn()=>$r->changeBranch($h,$ta,$id,BranchState::Suspended,1));
        $this->denies(fn()=>$r->changeBranch($b->host->value,$tb,$id,BranchState::Suspended,2));
        $this->denies(fn()=>$r->listBranches($h,$ta,null,101));
        self::assertCount(1,$r->listBranches($h,$ta,null,1));
        self::assertSame($id->value,$r->listBranches($h,$ta,$a->branchId,1)[0]['id']);
        self::assertCount(1,$r->listBranches($b->host->value,$tb));
        self::assertSame(2,$r->dashboard($h,$ta)['analytics']['branches']['active']);
    }

    public function test_admin_can_manage_subordinates_but_not_owners_admins_or_self(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);
        [$admin,$ta]=$this->staff($a,$oa,3,StaffRole::OrganizationAdmin);[, $tb]=$this->staff($b,$ob,4,StaffRole::OrganizationAdmin);
        [$peer,]=$this->staff($a,$oa,5,StaffRole::OrganizationAdmin);
        $r=app(DatabaseOrganizationAdmin::class);$h=$a->host->value;
        $id=$this->identity(6);$member=new MembershipId($this->uuid(4,6));
        foreach ([StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin] as $role) $this->denies(fn()=>$r->inviteStaff($h,$ta,$member,$id,$role,$a->branchId));
        foreach ([$admin,$peer,$a->ownerMembershipId] as $target) $this->denies(fn()=>$r->changeStaff($h,$ta,$target,MembershipState::Suspended,2));
        self::assertSame(MembershipState::Invited,$r->inviteStaff($h,$ta,$member,$id,StaffRole::Cashier,$a->branchId)->state);
        self::assertSame(MembershipState::Active,$r->changeStaff($h,$ta,$member,MembershipState::Active,1)->state);
        $this->denies(fn()=>$r->changeStaff($b->host->value,$tb,$member,MembershipState::Suspended,2));
        self::assertSame($member->value,$r->listStaff($h,$ta)[0]['id']);
        self::assertArrayNotHasKey('staff_id',$r->listStaff($h,$ta)[0]);
        self::assertSame([],$r->listStaff($b->host->value,$tb));
        self::assertSame('active',DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('id',$a->ownerMembershipId->value)->value('state'));
    }

    public function test_owner_exclusive_operations_and_revoked_admin_sessions_fail_closed(): void
    {
        [$a,$oa]=$this->provision(1);[$admin,$ta]=$this->staff($a,$oa,3,StaffRole::OrganizationAdmin);
        $r=app(DatabaseOrganizationAdmin::class);$owner=app(DatabaseOrganizationOwner::class);$h=$a->host->value;
        $this->denies(fn()=>$owner->dashboard($h,$ta));
        $this->denies(fn()=>$owner->updateSettings($h,$ta,'en','Europe/London',1));
        $this->denies(fn()=>$owner->requestTransfer($h,$ta,self::PASSWORD,new OwnerTransferId($this->uuid(5,1)),$a->ownerMembershipId));
        $this->denies(fn()=>$owner->listAudit($h,$ta));
        $this->denies(fn()=>$r->dashboard($h,$oa));
        $r->dashboard($h,$ta);
        $audit=$r->listAudit($h,$ta);
        self::assertCount(1,$audit);self::assertSame('admin.dashboard.read',$audit[0]['permission']);
        self::assertCount(0,DB::table('dea_owner_settings')->get());
        app(TenantAdministration::class)->changeMembership($h,$oa,$admin,MembershipState::Suspended,2);
        $this->denies(fn()=>$r->dashboard($h,$ta));
        $this->denies(fn()=>$r->listAudit($h,$ta));
        $this->denies(fn()=>$r->registerBranch($h,$ta,new BranchId($this->uuid(2,2)),new OrganizationName('Blocked')));
        self::assertSame(1,DB::table('dea_branches')->count());
    }
}
