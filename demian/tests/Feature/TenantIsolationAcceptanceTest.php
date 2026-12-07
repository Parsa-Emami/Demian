<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Infrastructure\Tenancy\AuthorizedTenantReports;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use App\Infrastructure\Tenancy\TenantReportFiles;
use App\Infrastructure\Tenancy\TenantReportRunner;
use App\Infrastructure\Tenancy\TenantWorkGuard;
use App\Http\Tenancy\StaffBearerContext;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

final class TenantIsolationAcceptanceTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-dea16-2026';
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root=realpath(sys_get_temp_dir()).'/dea16-'.bin2hex(random_bytes(12));
        $this->app->instance(TenantReportFiles::class,new TenantReportFiles(app(TenantWorkGuard::class),$this->root));
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-12-07T12:00:00Z'));
        $this->app->instance(Clock::class,$clock);
        Bus::fake();
    }

    protected function tearDown(): void
    {
        if (isset($this->root) && is_dir($this->root)) File::deleteDirectory($this->root);
        parent::tearDown();
    }

    private function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

    private function provision(int $n): ProvisioningPlan
    {
        $p=new ProvisioningPlan(new TenantId($this->uuid(1,$n)),new OrganizationName('Cafe '.$n),new StaffId($this->uuid(3,$n)),new MembershipId($this->uuid(4,1)),new BranchId($this->uuid(2,1)),new OrganizationName('Branch'),new HostName('cafe'.$n.'.example.test'));
        $scope=Scope::platform();$service=app(DatabaseTenantProvisioning::class);
        app(DatabaseIdentityProvisioner::class)->createStaff($scope,$p->ownerId,'fixture.owner'.$n,self::PASSWORD);
        $service->prepare($scope,$p);
        $service->activate($scope,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
        return $p;
    }

    private function rejects(callable $operation): void
    {
        try { $operation(); } catch (ContextDenied) { self::assertTrue(true);return; }
        self::fail('Cross-tenant or stale operation accepted.');
    }

    public function test_two_tenants_provision_authenticate_authorize_export_and_suspend_end_to_end(): void
    {
        $a=$this->provision(1);$b=$this->provision(2);
        $sessions=app(StaffSessionService::class);$admin=app(TenantAdministration::class);$exports=app(AuthorizedTenantReports::class);
        $ta=$sessions->signIn($a->host->value,'fixture.owner1',self::PASSWORD,$a->ownerMembershipId)->token();
        $tb=$sessions->signIn($b->host->value,'fixture.owner2',self::PASSWORD,$b->ownerMembershipId)->token();
        $report=new ReportId($this->uuid(5,1));
        $this->rejects(fn()=>$admin->readTenant($a->host->value,$ta,$b->tenantId));
        $this->rejects(fn()=>$admin->readBranch($b->host->value,$ta,$b->branchId));
        $this->rejects(fn()=>$exports->schedule($a->host->value,$ta,$b->tenantId,$report));
        self::assertSame(0,DB::table('dea_report_jobs')->count());
        $exports->schedule($a->host->value,$ta,$a->tenantId,$report);
        $exports->schedule($b->host->value,$tb,$b->tenantId,$report);
        app(TenantReportRunner::class)->run($a->tenantId,$report);
        app(TenantReportRunner::class)->run($b->tenantId,$report);
        foreach ([[$a,$ta],[$b,$tb]] as [$plan,$token]) {
            self::assertSame($plan->tenantId->value,json_decode($exports->read($plan->host->value,$token,$plan->tenantId,$report),true)['tenant_id']);
            self::assertTrue($admin->readBranch($plan->host->value,$token,$plan->branchId)->tenantId->equals($plan->tenantId));
        }
        $this->rejects(fn()=>$exports->read($a->host->value,$ta,$b->tenantId,$report));
        $this->rejects(fn()=>$exports->read($b->host->value,$ta,$b->tenantId,$report));
        $q=Request::create('https://'.$a->host->value.'/?tenant_id='.$b->tenantId->value);
        $q->headers->set('Authorization','Bearer '.$ta);
        $this->rejects(fn()=>app(StaffBearerContext::class)->authenticate($q));
        $p=app(DatabaseTenantProvisioning::class);
        $p->changeState(Scope::platform(),$a,TenantState::Suspended,2);
        $p->changeState(Scope::platform(),$a,TenantState::Active,3);
        $this->rejects(fn()=>$exports->read($a->host->value,$ta,$a->tenantId,$report));
        $fresh=$sessions->signIn($a->host->value,'fixture.owner1',self::PASSWORD,$a->ownerMembershipId)->token();
        $this->rejects(fn()=>$exports->read($a->host->value,$fresh,$a->tenantId,$report));
        self::assertSame($b->tenantId->value,json_decode($exports->read($b->host->value,$tb,$b->tenantId,$report),true)['tenant_id']);
        self::assertSame(2,DB::table('dea_report_jobs')->count());
        self::assertSame(0,DB::table('dea_provisioning')->where('financial_enabled',true)->count());
    }

    public function test_branch_staff_cannot_schedule_or_read_organization_report(): void
    {
        $a=$this->provision(1);$sessions=app(StaffSessionService::class);$admin=app(TenantAdministration::class);
        $owner=$sessions->signIn($a->host->value,'fixture.owner1',self::PASSWORD,$a->ownerMembershipId)->token();
        $staff=new StaffId($this->uuid(3,2));$member=new MembershipId($this->uuid(4,2));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$staff,'fixture.cashier',self::PASSWORD);
        $admin->invite($a->host->value,$owner,$member,$staff,StaffRole::Cashier,$a->branchId);
        $admin->changeMembership($a->host->value,$owner,$member,MembershipState::Active,1);
        $cashier=$sessions->signIn($a->host->value,'fixture.cashier',self::PASSWORD,$member)->token();
        $report=new ReportId($this->uuid(5,1));$exports=app(AuthorizedTenantReports::class);
        $this->rejects(fn()=>$exports->schedule($a->host->value,$cashier,$a->tenantId,$report));
        $exports->schedule($a->host->value,$owner,$a->tenantId,$report);
        app(TenantReportRunner::class)->run($a->tenantId,$report);
        $this->rejects(fn()=>$exports->read($a->host->value,$cashier,$a->tenantId,$report));
        self::assertSame(1,DB::table('dea_report_jobs')->count());
    }
}
