<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\OwnerTransferId;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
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

final class OrganizationOwnerAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-dea18-2026';

    protected function setUp(): void
    {
        parent::setUp();
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct() { $this->at=new DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): DateTimeImmutable { return $this->at; }
        };
        $this->app->instance(Clock::class,$clock);
        Route::get('/_dea18-fixture/dashboard',OwnerDashboardController::class);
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

    private function staff(ProvisioningPlan $p,string $owner,int $n,StaffRole $role): array
    {
        $id=new StaffId($this->uuid(3,$n));$m=new MembershipId($this->uuid(4,$n));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$id,'fixture.staff'.$n,self::PASSWORD);
        $admin=app(TenantAdministration::class);
        $admin->invite($p->host->value,$owner,$m,$id,$role,$role->isBranchScoped()?$p->branchId:null);
        $admin->changeMembership($p->host->value,$owner,$m,MembershipState::Active,1);
        return [$m,app(StaffSessionService::class)->signIn($p->host->value,'fixture.staff'.$n,self::PASSWORD,$m)->token()];
    }

    private function denies(callable $fn): void
    {
        try { $fn(); } catch (ContextDenied) { self::assertTrue(true);return; }
        self::fail('Unauthorized owner operation accepted.');
    }

    public function test_dashboard_http_separates_two_tenants_and_rejects_selectors_and_nonowners(): void
    {
        [$a,$ta]=$this->provision(1);[$b,$tb]=$this->provision(2);[, $admin]=$this->staff($a,$ta,3,StaffRole::OrganizationAdmin);[, $cashier]=$this->staff($a,$ta,4,StaffRole::Cashier);
        $url=fn($p)=>'https://'.$p->host->value.'/_dea18-fixture/dashboard';
        $this->getJson($url($a),['Authorization'=>'Bearer '.$ta])->assertOk()->assertJsonPath('tenant.id',$a->tenantId->value)->assertJsonPath('analytics.memberships.active',3)->assertJsonPath('subscription.status','not_available')->assertHeader('X-Frame-Options','DENY')->assertHeaderMissing('Set-Cookie');
        $this->getJson($url($b),['Authorization'=>'Bearer '.$tb])->assertOk()->assertJsonPath('tenant.id',$b->tenantId->value)->assertJsonPath('analytics.memberships.active',1);
        $this->get($url($a),['Authorization'=>'Bearer '.$ta])->assertOk()->assertSee('Cafe 1')->assertSee('مدیریت سازمان')->assertDontSee($ta)->assertDontSee('Cafe 2');
        foreach ([$admin,$cashier,$tb] as $token) $this->getJson($url($a),['Authorization'=>'Bearer '.$token])->assertForbidden();
        $this->getJson($url($a).'?tenant_id='.$b->tenantId->value,['Authorization'=>'Bearer '.$ta])->assertForbidden();
        $this->getJson($url($a),['Authorization'=>'Bearer '.$ta,'X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->getJson($url($a))->assertForbidden();
    }

    public function test_owner_settings_revision_and_branch_lifecycle_remain_local(): void
    {
        [$a,$ta]=$this->provision(1);[$b,$tb]=$this->provision(2);$r=app(DatabaseOrganizationOwner::class);$h=$a->host->value;
        self::assertSame(['locale'=>'en','timezone'=>'Europe/London','revision'=>2],$r->updateSettings($h,$ta,'en','Europe/London',1));
        $this->denies(fn()=>$r->updateSettings($h,$ta,'fa','Asia/Tehran',1));
        $this->denies(fn()=>$r->updateSettings($h,$ta,'en','bad-zone',2));
        $branch=new BranchId($this->uuid(2,2));
        self::assertSame(BranchState::Pending,$r->registerBranch($h,$ta,$branch,new OrganizationName('Second'))->state);
        self::assertSame(BranchState::Active,$r->changeBranch($h,$ta,$branch,BranchState::Active,1)->state);
        self::assertSame(2,$r->dashboard($h,$ta)['analytics']['branches']['active']);
        self::assertSame(1,$r->dashboard($b->host->value,$tb)['analytics']['branches']['active']);
        self::assertSame('fa',$r->dashboard($b->host->value,$tb)['settings']['locale']);
        self::assertSame('fa',DB::table('dea_provisioning')->where('tenant_id',$a->tenantId->value)->value('locale'));
        self::assertSame(0,DB::table('dea_provisioning')->where('financial_enabled',true)->count());
    }

    public function test_staff_management_and_audit_are_owner_scoped(): void
    {
        [$a,$ta]=$this->provision(1);[$b,$tb]=$this->provision(2);$r=app(DatabaseOrganizationOwner::class);$h=$a->host->value;
        $id=new StaffId($this->uuid(3,3));$m=new MembershipId($this->uuid(4,3));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$id,'fixture.staff3',self::PASSWORD);
        $this->denies(fn()=>$r->inviteStaff($h,$ta,$m,$id,StaffRole::OrganizationOwner,null));
        self::assertSame(MembershipState::Invited,$r->inviteStaff($h,$ta,$m,$id,StaffRole::Cashier,$a->branchId)->state);
        self::assertSame(MembershipState::Active,$r->changeStaff($h,$ta,$m,MembershipState::Active,1)->state);
        $this->denies(fn()=>$r->changeStaff($h,$ta,$a->ownerMembershipId,MembershipState::Suspended,2));
        $this->denies(fn()=>$r->changeStaff($b->host->value,$tb,$m,MembershipState::Suspended,2));
        $audit=$r->listAudit($h,$ta,0,1);self::assertCount(1,$audit);
        self::assertSame('membership.invite',$audit[0]['permission']);
        self::assertSame([],array_filter($r->listAudit($b->host->value,$tb),fn($row)=>$row['resource_id']===$m->value));
        $this->denies(fn()=>$r->listAudit($h,$ta,0,101));
    }

    public function test_transfer_requires_distinct_current_recipient_and_password_and_revokes_old_owner(): void
    {
        [$a,$ta]=$this->provision(1);[$b,$tb]=$this->provision(2);[$m,$recipient]=$this->staff($a,$ta,3,StaffRole::OrganizationOwner);
        $r=app(DatabaseOrganizationOwner::class);$h=$a->host->value;$transfer=new OwnerTransferId($this->uuid(5,1));
        $this->denies(fn()=>$r->requestTransfer($h,$ta,'incorrect-password',$transfer,$m));
        $this->denies(fn()=>$r->requestTransfer($h,$ta,self::PASSWORD,$transfer,$a->ownerMembershipId));
        $r->requestTransfer($h,$ta,self::PASSWORD,$transfer,$m);
        $this->denies(fn()=>$r->acceptTransfer($h,$ta,self::PASSWORD,$transfer));
        $this->denies(fn()=>$r->acceptTransfer($b->host->value,$tb,self::PASSWORD,$transfer));
        $this->denies(fn()=>$r->acceptTransfer($h,$recipient,'incorrect-password',$transfer));
        $r->acceptTransfer($h,$recipient,self::PASSWORD,$transfer);
        $this->denies(fn()=>$r->acceptTransfer($h,$recipient,self::PASSWORD,$transfer));
        $this->denies(fn()=>$r->dashboard($h,$ta));
        self::assertSame(1,$r->dashboard($h,$recipient)['analytics']['memberships']['active']);
        self::assertSame('accepted',DB::table('dea_owner_transfers')->value('state'));
        self::assertSame(1,DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('role','organization_owner')->where('state','active')->count());
    }

    public function test_expired_cancelled_and_stale_transfer_never_remove_owner(): void
    {
        [$a,$ta]=$this->provision(1);[$m,$recipient]=$this->staff($a,$ta,3,StaffRole::OrganizationOwner);
        $r=app(DatabaseOrganizationOwner::class);$h=$a->host->value;$clock=app(Clock::class);
        $one=new OwnerTransferId($this->uuid(5,1));$two=new OwnerTransferId($this->uuid(5,2));$three=new OwnerTransferId($this->uuid(5,3));
        $r->requestTransfer($h,$ta,self::PASSWORD,$one,$m);$r->cancelTransfer($h,$ta,$one);
        $this->denies(fn()=>$r->acceptTransfer($h,$recipient,self::PASSWORD,$one));
        $r->requestTransfer($h,$ta,self::PASSWORD,$two,$m);$clock->at=$clock->at->modify('+15 minutes');
        $this->denies(fn()=>$r->acceptTransfer($h,$recipient,self::PASSWORD,$two));
        $r->requestTransfer($h,$ta,self::PASSWORD,$three,$m);
        $admin=app(TenantAdministration::class);$admin->changeMembership($h,$ta,$m,MembershipState::Suspended,2);$admin->changeMembership($h,$ta,$m,MembershipState::Active,3);
        $fresh=app(StaffSessionService::class)->signIn($h,'fixture.staff3',self::PASSWORD,$m)->token();
        $this->denies(fn()=>$r->acceptTransfer($h,$fresh,self::PASSWORD,$three));
        self::assertSame(2,DB::table('dea_staff_memberships')->where('tenant_id',$a->tenantId->value)->where('role','organization_owner')->where('state','active')->count());
    }
}
