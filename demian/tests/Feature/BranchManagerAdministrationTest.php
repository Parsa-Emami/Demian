<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Http\Tenancy\AdminDashboardController;
use App\Http\Tenancy\BranchManagerDashboardController;
use App\Infrastructure\Tenancy\DatabaseBranchManager;
use App\Http\Tenancy\OwnerDashboardController;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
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

final class BranchManagerAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-dea20-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-12-07T12:00:00Z'));
        $this->app->instance(Clock::class,$clock);
        Route::get('/_dea20-fixture/manager',BranchManagerDashboardController::class);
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

    private function staff(ProvisioningPlan $p,string $owner,int $n,StaffRole $role,?BranchId $branch=null): array
    {
        $id=$this->identity($n);$m=new MembershipId($this->uuid(4,$n));
        $admin=app(TenantAdministration::class);$h=$p->host->value;
        $admin->invite($h,$owner,$m,$id,$role,$role->isBranchScoped()?($branch??$p->branchId):null);
        $admin->changeMembership($h,$owner,$m,MembershipState::Active,1);
        return [$m,app(StaffSessionService::class)->signIn($h,'fixture.staff'.$n,self::PASSWORD,$m)->token()];
    }

    private function denies(callable $fn): void
    {
        try { $fn(); } catch (ContextDenied) { self::assertTrue(true);return; }
        self::fail('Unauthorized administrative operation accepted.');
    }

    private function sibling(ProvisioningPlan $p,string $owner): BranchId
    {
        $id=new BranchId($this->uuid(2,2));$r=app(DatabaseOrganizationOwner::class);
        $r->registerBranch($p->host->value,$owner,$id,new OrganizationName('Sibling branch'));
        $r->changeBranch($p->host->value,$owner,$id,BranchState::Active,1);
        return $id;
    }

    public function test_dashboard_and_http_separate_same_tenant_siblings_and_foreign_tenants(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);
        $sibling=$this->sibling($a,$oa);
        [, $ma]=$this->staff($a,$oa,3,StaffRole::BranchManager);
        [, $ms]=$this->staff($a,$oa,4,StaffRole::BranchManager,$sibling);
        [, $mb]=$this->staff($b,$ob,5,StaffRole::BranchManager);
        [, $cashier]=$this->staff($a,$oa,6,StaffRole::Cashier);
        [, $admin]=$this->staff($a,$oa,7,StaffRole::OrganizationAdmin);
        $url=fn($p)=>'https://'.$p->host->value.'/_dea20-fixture/manager';
        $this->getJson($url($a),['Authorization'=>'Bearer '.$ma])->assertOk()->assertJsonPath('branch.id',$a->branchId->value)->assertJsonPath('analytics.cashiers.active',1)->assertHeader('X-Frame-Options','DENY')->assertHeaderMissing('Set-Cookie');
        $this->getJson($url($a),['Authorization'=>'Bearer '.$ms])->assertOk()->assertJsonPath('branch.id',$sibling->value)->assertJsonPath('analytics.total',0);
        $this->getJson($url($b),['Authorization'=>'Bearer '.$mb])->assertOk()->assertJsonPath('analytics.tenant_id',$b->tenantId->value)->assertJsonPath('analytics.total',0);
        $this->get($url($a),['Authorization'=>'Bearer '.$ma])->assertOk()->assertSee('داشبورد مدیر شعبه')->assertDontSee('Sibling branch')->assertDontSee($ma);
        foreach ([$oa,$admin,$cashier,$mb] as $token) $this->getJson($url($a),['Authorization'=>'Bearer '.$token])->assertForbidden();
        $this->getJson($url($a).'?branch_id='.$sibling->value,['Authorization'=>'Bearer '.$ma])->assertForbidden();
        $this->getJson($url($a),['Authorization'=>'Bearer '.$ma,'X-Branch-ID'=>$sibling->value])->assertForbidden();
        $this->getJson($url($a))->assertForbidden();
        $this->getJson('https://'.$a->host->value.'/_dea19-fixture/admin',['Authorization'=>'Bearer '.$ma])->assertForbidden();
        $this->getJson('https://'.$a->host->value.'/_dea19-fixture/owner',['Authorization'=>'Bearer '.$ma])->assertForbidden();
    }

    public function test_cashier_lifecycle_and_keyset_lists_deny_cross_branch_and_peer_access(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);$sibling=$this->sibling($a,$oa);
        [$manager,$ta]=$this->staff($a,$oa,3,StaffRole::BranchManager);
        [$foreign,]=$this->staff($a,$oa,4,StaffRole::Cashier,$sibling);
        [$other,]=$this->staff($b,$ob,5,StaffRole::Cashier);
        $id=$this->identity(6);$id2=$this->identity(7);
        $one=new MembershipId($this->uuid(4,6));$two=new MembershipId($this->uuid(4,7));
        $r=app(DatabaseBranchManager::class);$h=$a->host->value;
        foreach ([$manager,$foreign,$other,$a->ownerMembershipId] as $target) {
            $this->denies(fn()=>$r->readCashier($h,$ta,$target));
            $this->denies(fn()=>$r->changeCashier($h,$ta,$target,MembershipState::Suspended,2));
        }
        $this->denies(fn()=>$r->inviteCashier($h,$ta,$one,new StaffId($this->uuid(3,3))));
        self::assertSame('invited',$r->inviteCashier($h,$ta,$one,$id)['state']);
        self::assertSame('active',$r->changeCashier($h,$ta,$one,MembershipState::Active,1)['state']);
        $r->inviteCashier($h,$ta,$two,$id2);
        $this->denies(fn()=>$r->changeCashier($h,$ta,$one,MembershipState::Suspended,1));
        self::assertSame($one->value,$r->listCashiers($h,$ta,null,1)[0]['id']);
        self::assertSame($two->value,$r->listCashiers($h,$ta,$one,1)[0]['id']);
        self::assertCount(2,$r->listCashiers($h,$ta));
        self::assertArrayNotHasKey('staff_id',$r->readCashier($h,$ta,$one));
        $this->denies(fn()=>$r->listCashiers($h,$ta,null,101));
        self::assertSame('active',DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('id',$foreign->value)->value('state'));
    }

    public function test_report_reconciles_exact_local_membership_states_and_audit_is_private(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);$sibling=$this->sibling($a,$oa);
        [, $ta]=$this->staff($a,$oa,3,StaffRole::BranchManager);
        [, $ts]=$this->staff($a,$oa,4,StaffRole::BranchManager,$sibling);
        [, $tb]=$this->staff($b,$ob,5,StaffRole::BranchManager);
        [$one,]=$this->staff($a,$oa,6,StaffRole::Cashier);
        $id=$this->identity(7);$two=new MembershipId($this->uuid(4,7));
        $r=app(DatabaseBranchManager::class);$h=$a->host->value;
        $r->inviteCashier($h,$ta,$two,$id);
        $r->changeCashier($h,$ta,$one,MembershipState::Suspended,2);
        $r->dashboard($h,$ts);$r->dashboard($b->host->value,$tb);
        $report=$r->report($h,$ta);
        self::assertSame(['invited'=>1,'active'=>0,'suspended'=>1,'revoked'=>0],$report['cashiers']);
        self::assertSame(2,$report['total']);
        self::assertSame($report,$r->dashboard($h,$ta)['analytics']);
        $db=DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('branch_id',$a->branchId->value)->where('role','cashier')->count();
        self::assertSame($db,$report['total']);
        self::assertSame(0,$r->report($h,$ts)['total']);
        self::assertSame(0,$r->report($b->host->value,$tb)['total']);
        $audit=$r->listAudit($h,$ta);
        self::assertSame(['manager.cashier.invite','manager.cashier.transition','manager.report.read','manager.dashboard.read'],array_column($audit,'permission'));
        self::assertCount(2,$r->listAudit($h,$ts));
        self::assertCount(2,$r->listAudit($b->host->value,$tb));
        $this->denies(fn()=>$r->listAudit($h,$ta,0,101));
    }

    public function test_branch_lifecycle_and_membership_revision_invalidate_sessions(): void
    {
        [$a,$oa]=$this->provision(1);$sibling=$this->sibling($a,$oa);
        [$manager,$ta]=$this->staff($a,$oa,3,StaffRole::BranchManager);
        [, $ts]=$this->staff($a,$oa,4,StaffRole::BranchManager,$sibling);
        $r=app(DatabaseBranchManager::class);$admin=app(TenantAdministration::class);$h=$a->host->value;
        $this->denies(fn()=>$admin->changeBranch($h,$ta,$a->branchId,BranchState::Suspended,2));
        $admin->changeBranch($h,$oa,$a->branchId,BranchState::Suspended,2);
        $this->denies(fn()=>$r->dashboard($h,$ta));
        self::assertSame($sibling->value,$r->dashboard($h,$ts)['branch']['id']);
        $admin->changeBranch($h,$oa,$a->branchId,BranchState::Active,3);
        $this->denies(fn()=>$r->report($h,$ta));
        $fresh=app(StaffSessionService::class)->signIn($h,'fixture.staff3',self::PASSWORD,$manager)->token();
        self::assertSame(4,$r->dashboard($h,$fresh)['branch']['revision']);
        $admin->changeMembership($h,$oa,$manager,MembershipState::Suspended,2);
        $this->denies(fn()=>$r->listCashiers($h,$fresh));
        $this->denies(fn()=>$r->inviteCashier($h,$fresh,new MembershipId($this->uuid(4,8)),$this->identity(8)));
        self::assertSame($sibling->value,$r->dashboard($h,$ts)['branch']['id']);
    }

    public function test_multirole_identity_and_overlapping_foreign_membership_ids_are_isolated(): void
    {
        [$a,$oa]=$this->provision(1);[$b,$ob]=$this->provision(2);
        [, $ta]=$this->staff($a,$oa,3,StaffRole::BranchManager);
        [, $tb]=$this->staff($b,$ob,4,StaffRole::BranchManager);
        $r=app(DatabaseBranchManager::class);$admin=app(TenantAdministration::class);
        $h=$a->host->value;$otherHost=$b->host->value;
        $self=new MembershipId($this->uuid(4,5));
        $admin->invite($h,$oa,$self,new StaffId($this->uuid(3,3)),StaffRole::Cashier,$a->branchId);
        $admin->changeMembership($h,$oa,$self,MembershipState::Active,1);
        $this->denies(fn()=>$r->readCashier($h,$ta,$self));
        $this->denies(fn()=>$r->changeCashier($h,$ta,$self,MembershipState::Suspended,2));
        self::assertSame([],$r->listCashiers($h,$ta));
        self::assertSame(0,$r->report($h,$ta)['total']);
        $sameId=new MembershipId($this->uuid(4,6));
        $r->inviteCashier($h,$ta,$sameId,$this->identity(6));
        $r->inviteCashier($otherHost,$tb,$sameId,$this->identity(7));
        $r->changeCashier($h,$ta,$sameId,MembershipState::Active,1);
        self::assertSame('active',$r->readCashier($h,$ta,$sameId)['state']);
        self::assertSame('invited',$r->readCashier($otherHost,$tb,$sameId)['state']);
        $this->denies(fn()=>$r->readCashier($otherHost,$ta,$sameId));
        self::assertSame('active',DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('id',$self->value)->value('state'));
    }
}
