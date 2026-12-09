<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\Platform\OperatorId;
use App\Application\Tenancy\Platform\PlatformDenied;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use App\Infrastructure\Tenancy\Platform\DatabasePlatformControl;
use App\Infrastructure\Tenancy\Platform\OperatorBootstrap;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class PlatformControlIsolationTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-platform-passphrase-2026';
    private const REASON='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

    protected function setUp(): void
    {
        parent::setUp();
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct() { $this->at=new DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): DateTimeImmutable { return $this->at; }
        };
        $this->app->instance(Clock::class,$clock);
    }

    private function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }
    private function tenant(int $n): ProvisioningPlan
    {
        $p=new ProvisioningPlan(new TenantId($this->uuid(1,$n)),new OrganizationName('Cafe '.$n),new StaffId($this->uuid(3,$n)),new MembershipId($this->uuid(4,1)),new BranchId($this->uuid(2,1)),new OrganizationName('Branch'),new HostName('cafe'.$n.'.example.test'));
        $scope=Scope::platform();$service=app(DatabaseTenantProvisioning::class);
        app(DatabaseIdentityProvisioner::class)->createStaff($scope,$p->ownerId,'fixture.owner'.$n,self::PASSWORD);
        $service->prepare($scope,$p);
        $service->activate($scope,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),self::REASON,app(Clock::class)->now()));
        return $p;
    }

    private function operator(int $n=1): array
    {
        $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);
        self::assertNotFalse($key);
        $public=openssl_pkey_get_details($key)['key'];
        $id=new OperatorId($this->uuid(6,$n));
        app(OperatorBootstrap::class)->create(Scope::platform(),$id,'fixture.operator'.$n,self::PASSWORD,$public);
        return [$id,$key];
    }

    private function sign(string $message,\OpenSSLAsymmetricKey $key): string
    {
        self::assertTrue(openssl_sign($message,$signature,$key,OPENSSL_ALGO_SHA256));
        return $signature;
    }

    private function rejects(callable $operation,string $type=PlatformDenied::class): void
    {
        try { $operation(); } catch (DomainException $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Forbidden platform operation accepted.');
    }

    public function test_platform_analytics_has_separate_gate_credentials_and_small_cohort_suppression(): void
    {
        $a=$this->tenant(1);$this->operator();$r=app(DatabasePlatformControl::class);
        $platform=$r->signIn('fixture.operator1',self::PASSWORD);
        $tenant=app(StaffSessionService::class)->signIn($a->host->value,'fixture.owner1',self::PASSWORD,$a->ownerMembershipId);
        $this->rejects(fn()=>$r->analyticsRollup($platform->token()));
        config(['dea-analytics.platform_fixture_enabled'=>true]);
        $this->rejects(fn()=>$r->analyticsRollup($tenant->token()));
        self::assertSame(['schema'=>1,'suppressed'=>true,'active_organizations'=>null,'active_branches'=>null,'production_authorized'=>false],$r->analyticsRollup($platform->token()));
        $this->tenant(2);$this->tenant(3);
        self::assertSame(['schema'=>1,'suppressed'=>false,'active_organizations'=>3,'active_branches'=>3,'production_authorized'=>false],$r->analyticsRollup($platform->token()));
        self::assertSame(2,DB::table('dea_platform_audit')->where('action','analytics.rollup.read')->count());
        $r->signOut($platform->token());$this->rejects(fn()=>$r->analyticsRollup($platform->token()));
    }

    public function test_platform_and_tenant_credentials_and_bearers_are_separate(): void
    {
        $p=$this->tenant(1);$this->operator();$r=app(DatabasePlatformControl::class);$staff=app(StaffSessionService::class);
        $this->rejects(fn()=>$r->signIn('fixture.owner1',self::PASSWORD));
        $this->rejects(fn()=>$staff->signIn($p->host->value,'fixture.operator1',self::PASSWORD,$p->ownerMembershipId),ContextDenied::class);
        $tenant=$staff->signIn($p->host->value,'fixture.owner1',self::PASSWORD,$p->ownerMembershipId);
        $this->rejects(fn()=>$r->challenge($tenant->token(),$p->tenantId,self::REASON));
        $platform=$r->signIn('fixture.operator1',self::PASSWORD);
        $this->rejects(fn()=>$staff->authenticate($p->host->value,$platform->token()),ContextDenied::class);
        $this->rejects(fn()=>$r->readTenantMetadata($platform->token(),$platform->token(),$p->tenantId));
        self::assertSame(hash('sha256','dea-platform-v1|session|'.$platform->token()),DB::table('dea_platform_sessions')->value('token_digest'));
        self::assertSame('[redacted]',$platform->__debugInfo()['token']);
    }

    public function test_step_up_is_one_time_bound_to_target_session_and_signed_message(): void
    {
        $a=$this->tenant(1);$b=$this->tenant(2);[, $key]=$this->operator();[, $wrong]=$this->operator(2);
        $r=app(DatabasePlatformControl::class);$s=$r->signIn('fixture.operator1',self::PASSWORD)->token();$other=$r->signIn('fixture.operator2',self::PASSWORD)->token();
        $c=$r->challenge($s,$a->tenantId,self::REASON);
        $this->rejects(fn()=>$r->openSupport($s,$c->id,$this->sign($c->message,$wrong)));
        $this->rejects(fn()=>$r->openSupport($s,$c->id,$this->sign(str_replace($a->tenantId->value,$b->tenantId->value,$c->message),$key)));
        $sig=$this->sign($c->message,$key);
        $this->rejects(fn()=>$r->openSupport($other,$c->id,$sig));
        $g=$r->openSupport($s,$c->id,$sig);
        $this->rejects(fn()=>$r->openSupport($s,$c->id,$sig));
        self::assertSame(['tenant_id'=>$a->tenantId->value,'state'=>'active','revision'=>2],$r->readTenantMetadata($s,$g->token(),$a->tenantId));
        $this->rejects(fn()=>$r->readTenantMetadata($s,$g->token(),$b->tenantId));
        $this->rejects(fn()=>$r->readTenantMetadata($other,$g->token(),$a->tenantId));
        $audit=DB::table('dea_platform_audit')->where('action','support.read')->first();
        self::assertSame($a->tenantId->value,$audit->tenant_id);self::assertSame(self::REASON,$audit->reason_digest);
        self::assertStringNotContainsString($g->token(),json_encode($audit));
        $r->closeSupport($s,$g->token(),$a->tenantId);
        $this->rejects(fn()=>$r->readTenantMetadata($s,$g->token(),$a->tenantId));
    }

    public function test_challenge_support_and_parent_session_expiry_are_enforced(): void
    {
        $a=$this->tenant(1);[, $key]=$this->operator();$r=app(DatabasePlatformControl::class);$clock=app(Clock::class);
        $s=$r->signIn('fixture.operator1',self::PASSWORD);
        $c=$r->challenge($s->token(),$a->tenantId,self::REASON);
        $clock->at=$c->expiresAt;
        $this->rejects(fn()=>$r->openSupport($s->token(),$c->id,$this->sign($c->message,$key)));
        $c=$r->challenge($s->token(),$a->tenantId,self::REASON);$g=$r->openSupport($s->token(),$c->id,$this->sign($c->message,$key));
        $clock->at=$g->expiresAt;
        $this->rejects(fn()=>$r->readTenantMetadata($s->token(),$g->token(),$a->tenantId));
        $clock->at=$s->expiresAt->modify('-1 minute');
        $c=$r->challenge($s->token(),$a->tenantId,self::REASON);$g=$r->openSupport($s->token(),$c->id,$this->sign($c->message,$key));
        self::assertEquals($s->expiresAt,$g->expiresAt);
        $clock->at=$s->expiresAt;
        $this->rejects(fn()=>$r->readTenantMetadata($s->token(),$g->token(),$a->tenantId));
    }

    public function test_target_revision_logout_and_operator_disable_revoke_support(): void
    {
        $a=$this->tenant(1);[$id,$key]=$this->operator();$r=app(DatabasePlatformControl::class);
        $s=$r->signIn('fixture.operator1',self::PASSWORD)->token();
        $c=$r->challenge($s,$a->tenantId,self::REASON);
        $g=$r->openSupport($s,$c->id,$this->sign($c->message,$key));
        $pending=$r->challenge($s,$a->tenantId,self::REASON);
        app(DatabaseTenantProvisioning::class)->changeState(Scope::platform(),$a,TenantState::Suspended,2);
        $this->rejects(fn()=>$r->openSupport($s,$pending->id,$this->sign($pending->message,$key)));
        $this->rejects(fn()=>$r->readTenantMetadata($s,$g->token(),$a->tenantId));
        $c=$r->challenge($s,$a->tenantId,self::REASON);$g=$r->openSupport($s,$c->id,$this->sign($c->message,$key));
        self::assertSame('suspended',$r->readTenantMetadata($s,$g->token(),$a->tenantId)['state']);
        $r->signOut($s);
        $this->rejects(fn()=>$r->readTenantMetadata($s,$g->token(),$a->tenantId));
        $s=$r->signIn('fixture.operator1',self::PASSWORD)->token();
        $c=$r->challenge($s,$a->tenantId,self::REASON);$g=$r->openSupport($s,$c->id,$this->sign($c->message,$key));
        app(OperatorBootstrap::class)->disable(Scope::platform(),$id);
        $this->rejects(fn()=>$r->readTenantMetadata($s,$g->token(),$a->tenantId));
        $this->rejects(fn()=>$r->signIn('fixture.operator1',self::PASSWORD));
    }

    public function test_bootstrap_is_internal_and_rejects_invalid_key_and_grant_serialization(): void
    {
        $p=$this->tenant(1);$r=app(OperatorBootstrap::class);$key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);$public=openssl_pkey_get_details($key)['key'];
        $id=new OperatorId($this->uuid(6,1));
        $this->rejects(fn()=>$r->create(Scope::tenant($p->tenantId),$id,'fixture.operator1',self::PASSWORD,$public),DomainException::class);
        $this->rejects(fn()=>$r->create(Scope::platform(),$id,'fixture.operator1',self::PASSWORD,'bad-key'));
        $this->operator();
        $grant=app(DatabasePlatformControl::class)->signIn('fixture.operator1',self::PASSWORD);
        $this->expectException(\LogicException::class);
        serialize($grant);
    }
}
