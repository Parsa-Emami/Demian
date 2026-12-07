<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class LegacyHostBoundaryTest extends TestCase
{
    use RefreshDatabase;

    private function plan(int $n,string $host): ProvisioningPlan
    {
        $id=fn(int $kind)=>$kind.'2345678-1234-4abc-8def-123456789ab'.$n;
        $p=new ProvisioningPlan(new TenantId($id(1)),new OrganizationName('Fixture cafe'),new StaffId($id(3)),new MembershipId($id(4)),new BranchId($id(2)),new OrganizationName('Branch'),new HostName($host));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$p->ownerId,'fixture.boundary'.$n,'Fixture-only-boundary-2026');
        return $p;
    }

    private function enable(array $hosts=['legacy.example.test']): void
    {
        config(['dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>$hosts]);
    }

    public function test_existing_legacy_routes_reject_unknown_or_tenant_hosts_before_authentication(): void
    {
        $p=$this->plan(1,'tenant.example.test');
        $service=app(DatabaseTenantProvisioning::class);
        $service->prepare(Scope::platform(),$p);
        $service->activate(Scope::platform(),$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
        $this->enable();
        $this->get('https://legacy.example.test/api/v1/arcade/health')->assertOk();
        foreach (['tenant.example.test','unknown.example.test','legacy.example.test.evil.test'] as $host) {
            $base='https://'.$host;
            foreach (['/api/v1/arcade/health','/api/v1/arcade/competition/leaderboard','/api/v1/arcade/player/coupons','/t/'.str_repeat('a',32),'/cashier/login','/api/v1/events'] as $path) {
                $this->get($base.$path)->assertNotFound()->assertExactJson(['message'=>'Not found.'])->assertHeader('X-Content-Type-Options','nosniff')->assertHeaderMissing('Set-Cookie');
            }
            foreach (['/api/v1/arcade/players','/api/v1/arcade/players/login','/api/v1/arcade/runs','/cashier/redeem','/t/'.str_repeat('a',32)] as $path) {
                $this->postJson($base.$path,[])->assertNotFound()->assertExactJson(['message'=>'Not found.']);
            }
        }
        $this->get('https://legacy.example.test/api/v1/arcade/health?tenant_id='.$p->tenantId->value)->assertNotFound();
        $this->get('https://legacy.example.test/api/v1/arcade/health',['X-Forwarded-Host'=>'tenant.example.test'])->assertNotFound();
        $this->get('https://legacy.example.test/api/v1/arcade/health',['X-Tenant-Id'=>$p->tenantId->value])->assertNotFound();
        $this->enable(['legacy.example.test','tenant.example.test']);
        $this->get('https://tenant.example.test/api/v1/arcade/health')->assertNotFound();
        DB::table('dea_verified_hosts')->where('host',$p->host->value)->update(['revoked_at'=>\App\Infrastructure\Tenancy\TenantRows::stamp(app(Clock::class)->now())]);
        $this->get('https://tenant.example.test/api/v1/arcade/health')->assertNotFound();
        self::assertSame(0,DB::table('arcade_players')->count());
        self::assertSame(0,DB::table('arcade_runs')->count());
    }

    public function test_reserved_legacy_host_cannot_be_provisioned_or_activated(): void
    {
        $p=$this->plan(1,'legacy.example.test');
        $service=app(DatabaseTenantProvisioning::class);$scope=Scope::platform();
        $this->enable();
        try {$service->prepare($scope,$p);self::fail('Reserved host was provisioned.');} catch (ContextDenied) {}
        self::assertSame(0,DB::table('dea_provisioning')->count());
        config(['dea-legacy-boundary.enabled'=>false]);
        $service->prepare($scope,$p);
        $this->enable();
        $this->get('https://legacy.example.test/api/v1/arcade/health')->assertNotFound();
        try {$service->activate($scope,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));self::fail('Reserved host was activated.');} catch (ContextDenied) {}
        self::assertSame(0,DB::table('dea_verified_hosts')->count());
    }

    public function test_invalid_boundary_configuration_denies_instead_of_falling_back(): void
    {
        foreach ([[],['*.example.test'],['legacy.example.test','LEGACY.EXAMPLE.TEST'],[' legacy.example.test'],['legacy.example.test:443']] as $hosts) {
            $this->enable($hosts);
            $this->get('https://legacy.example.test/api/v1/arcade/health')->assertNotFound();
        }
        config(['dea-legacy-boundary.enabled'=>'invalid']);
        $this->get('https://legacy.example.test/api/v1/arcade/health')->assertNotFound();
        config(['dea-legacy-boundary.enabled'=>false]);
        $this->get('https://legacy.example.test/api/v1/arcade/health')->assertOk();
    }
}
