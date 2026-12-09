<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\LegacyMigrationApproval;
use App\Infrastructure\Tenancy\DatabaseLegacyMigration;
use App\Infrastructure\Tenancy\LegacySourceInventory;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class TenantProvisioningTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-provisioning-2026';

    private function at(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }
    private function id(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

    private function plan(int $n=1,?string $host=null): ProvisioningPlan
    {
        return new ProvisioningPlan(new TenantId($this->id(1,$n)),new OrganizationName('Cafe '.$n),new StaffId($this->id(3,$n)),new MembershipId($this->id(4,$n)),new BranchId($this->id(2,$n)),new OrganizationName('Branch '.$n),new HostName($host??'cafe'.$n.'.example.test'));
    }

    private function setupOwner(ProvisioningPlan $p,int $n=1): void
    {
        $clock=$this->createStub(Clock::class);$clock->method('now')->willReturn($this->at());$this->app->instance(Clock::class,$clock);
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$p->ownerId,'fixture.owner'.$n,self::PASSWORD);
    }

    private function approval(ProvisioningPlan $p,?DateTimeImmutable $at=null,string $digest=''): ProvisioningApproval
    {
        return new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),$digest?:str_repeat('a',64),$at??$this->at());
    }

    private function rejects(callable $fn,string $type=TenantConcurrencyConflict::class): void
    {
        try { $fn(); } catch (DomainException|TenantConcurrencyConflict $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Unsafe provisioning operation accepted.');
    }

    public function test_prepare_is_pending_and_idempotent_without_host_or_owner_grant(): void
    {
        $p=$this->plan();$this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$platform=Scope::platform();
        self::assertSame(TenantState::Pending,$r->prepare($platform,$p)->snapshot()->state);
        self::assertSame(1,$r->prepare($platform,$p)->snapshot()->revision);
        self::assertSame(1,DB::table('dea_provisioning')->count());
        self::assertSame(1,DB::table('dea_provisioning_audit')->count());
        foreach (['dea_branches','dea_staff_memberships','dea_verified_hosts','dea_staff_sessions','dea_report_jobs'] as $table) self::assertSame(0,DB::table($table)->count());
        $settings=DB::table('dea_provisioning')->first();
        self::assertSame('fa',$settings->locale);self::assertSame('Asia/Tehran',$settings->timezone);self::assertFalse((bool)$settings->financial_enabled);
        $this->rejects(fn()=>$r->prepare(Scope::tenant($p->tenantId),$p),DomainException::class);
        $this->rejects(fn()=>$r->prepare($platform,$this->plan(1,'changed.example.test')));
    }

    public function test_activation_creates_owner_branch_host_and_audit_atomically_and_retries(): void
    {
        $p=$this->plan();$this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();$a=$this->approval($p);
        $r->prepare($s,$p);
        self::assertSame(TenantState::Active,$r->activate($s,$p,$a)->snapshot()->state);
        self::assertSame(2,$r->activate($s,$p,$a)->snapshot()->revision);
        foreach (['dea_tenants','dea_provisioning','dea_branches','dea_staff_memberships','dea_verified_hosts'] as $table) self::assertSame(1,DB::table($table)->count());
        self::assertSame('organization_owner',DB::table('dea_staff_memberships')->value('role'));
        self::assertSame('active',DB::table('dea_staff_memberships')->value('state'));
        self::assertSame('active',DB::table('dea_branches')->value('state'));
        self::assertSame(['prepared','activated'],DB::table('dea_provisioning_audit')->orderBy('revision')->pluck('action')->all());
        self::assertSame(0,DB::table('dea_report_jobs')->count());
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p,null,str_repeat('b',64))));
        $grant=app(StaffSessionService::class)->signIn($p->host->value,'fixture.owner1',self::PASSWORD,$p->ownerMembershipId);
        self::assertTrue(app(StaffSessionService::class)->authenticate($p->host->value,$grant->token())->tenantId->equals($p->tenantId));
    }

    public function test_wrong_approval_and_missing_or_disabled_owner_fail_closed(): void
    {
        $p=$this->plan();$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();
        $this->rejects(fn()=>$r->prepare($s,$p));
        $this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$r->prepare($s,$p);
        $this->rejects(fn()=>$r->activate($s,$p,new ProvisioningApproval($p->tenantId,new HostName('wrong.example.test'),$p->fingerprint(),str_repeat('a',64),$this->at())));
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p,$this->at()->modify('+1 second'))));
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p,$this->at()->modify('-25 hours'))));
        app(DatabaseIdentityProvisioner::class)->disableStaff($s,$p->ownerId);
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p)));
        self::assertSame('pending',DB::table('dea_tenants')->value('state'));
        self::assertSame(0,DB::table('dea_verified_hosts')->count());
    }

    public function test_host_reservation_and_late_conflict_rollback_preserve_existing_data(): void
    {
        $p=$this->plan();$other=$this->plan(2);$this->setupOwner($p);$this->setupOwner($other,2);$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();
        $r->prepare($s,$p);
        $this->rejects(fn()=>$r->prepare($s,$this->plan(2,$p->host->value)));
        self::assertSame(1,DB::table('dea_tenants')->count());
        $r->prepare($s,$other);$r->activate($s,$other,$this->approval($other));
        DB::table('dea_verified_hosts')->insert(['host'=>$p->host->value,'tenant_id'=>$other->tenantId->value,'verified_at'=>'2026-12-07T12:00:00.000000Z','revoked_at'=>null]);
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p)));
        self::assertSame('pending',DB::table('dea_tenants')->where('id',$p->tenantId->value)->value('state'));
        self::assertSame(0,DB::table('dea_branches')->where('tenant_id',$p->tenantId->value)->count());
        self::assertSame(0,DB::table('dea_staff_memberships')->where('tenant_id',$p->tenantId->value)->count());
        self::assertNull(DB::table('dea_provisioning')->where('tenant_id',$p->tenantId->value)->value('approval_digest'));
        self::assertSame(1,DB::table('dea_provisioning_audit')->where('tenant_id',$p->tenantId->value)->count());
        self::assertSame($other->tenantId->value,DB::table('dea_verified_hosts')->where('host',$p->host->value)->value('tenant_id'));
        DB::table('dea_verified_hosts')->where('host',$p->host->value)->delete();
        self::assertSame(TenantState::Active,$r->activate($s,$p,$this->approval($p))->snapshot()->state);
    }

    public function test_suspend_resume_idempotency_invalidates_old_session_and_denies_stale_commands(): void
    {
        $p=$this->plan();$this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();$r->prepare($s,$p);$r->activate($s,$p,$this->approval($p));
        $sessions=app(StaffSessionService::class);$grant=$sessions->signIn($p->host->value,'fixture.owner1',self::PASSWORD,$p->ownerMembershipId);
        self::assertSame(3,$r->changeState($s,$p,TenantState::Suspended,2)->snapshot()->revision);
        self::assertSame(3,$r->changeState($s,$p,TenantState::Suspended,2)->snapshot()->revision);
        $this->rejects(fn()=>$sessions->authenticate($p->host->value,$grant->token()),ContextDenied::class);
        self::assertSame(4,$r->changeState($s,$p,TenantState::Active,3)->snapshot()->revision);
        self::assertSame(4,$r->changeState($s,$p,TenantState::Active,3)->snapshot()->revision);
        $this->rejects(fn()=>$sessions->authenticate($p->host->value,$grant->token()),ContextDenied::class);
        $this->rejects(fn()=>$r->changeState($s,$p,TenantState::Suspended,2));
        $this->rejects(fn()=>$r->activate($s,$p,$this->approval($p)));
        self::assertSame(['prepared','activated','suspended','resumed'],DB::table('dea_provisioning_audit')->orderBy('revision')->pluck('action')->all());
    }

    public function test_resume_requires_live_host_and_owner(): void
    {
        $p=$this->plan();$this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();$r->prepare($s,$p);$r->activate($s,$p,$this->approval($p));
        $r->changeState($s,$p,TenantState::Suspended,2);
        DB::table('dea_verified_hosts')->where('host',$p->host->value)->update(['revoked_at'=>'2026-12-07T12:00:00.000000Z']);
        $this->rejects(fn()=>$r->changeState($s,$p,TenantState::Active,3));
        DB::table('dea_verified_hosts')->where('host',$p->host->value)->update(['revoked_at'=>null]);
        DB::table('dea_identities')->where('id',$p->ownerId->value)->update(['enabled'=>false]);
        $this->rejects(fn()=>$r->changeState($s,$p,TenantState::Active,3));
        self::assertSame('suspended',DB::table('dea_tenants')->value('state'));
        self::assertSame(3,DB::table('dea_provisioning_audit')->count());
    }

    public function test_legacy_migration_blocks_resume_even_after_reconciliation(): void
    {
        $p=$this->plan();$this->setupOwner($p);$r=app(DatabaseTenantProvisioning::class);$s=Scope::platform();$r->prepare($s,$p);$r->activate($s,$p,$this->approval($p));
        $r->changeState($s,$p,TenantState::Suspended,2);
        $migration=app(DatabaseLegacyMigration::class);$key=str_repeat('fixture-key-',4);
        $snapshot=$migration->dryRun($s,$key);
        $approval=new LegacyMigrationApproval($p->tenantId,3,$snapshot['digest'],str_repeat('a',64),str_repeat('b',64),$this->at());
        $migration->prepare($s,$approval,$key);
        $this->rejects(fn()=>$r->changeState($s,$p,TenantState::Active,3));
        foreach (LegacySourceInventory::TABLES as $table) {
            while (!$migration->batch($s,$approval,$table,250,$key)) {}
        }
        $migration->reconcile($s,$approval,$key);
        $this->rejects(fn()=>$r->changeState($s,$p,TenantState::Active,3));
        self::assertSame('suspended',DB::table('dea_tenants')->where('id',$p->tenantId->value)->value('state'));
        self::assertSame('reconciled',DB::table('dea_legacy_migrations')->value('state'));
        self::assertSame(3,DB::table('dea_provisioning_audit')->count());
    }
}
