<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\Audit\AuditChainV1;
use App\Application\Tenancy\Platform\OperatorId;
use App\Application\Tenancy\TenantAdministration;
use App\Infrastructure\Tenancy\DatabaseAuditIntegrity;
use App\Infrastructure\Tenancy\Platform\DatabasePlatformControl;
use App\Infrastructure\Tenancy\Platform\OperatorBootstrap;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class AuditIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid audit evidence accepted.');}
        catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
    }

    private function enable(): N
    {
        $clock=N::enable();
        config(['dea-audit-integrity.fixture_enabled'=>true,'dea-audit-integrity.fixture_key'=>str_repeat('a',64)]);
        return $clock;
    }

    public function test_actual_authorization_audit_checkpoints_are_scoped_redacted_and_rollback_detectable(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $service=app(DatabaseAuditIntegrity::class);$sa=Scope::tenant($a->tenantId);$sb=Scope::tenant($b->tenantId);
        $this->deny(fn()=>$service->capture($sa));
        config(['dea-audit-integrity.fixture_enabled'=>true,'dea-audit-integrity.fixture_key'=>str_repeat('a',64)]);
        $this->deny(fn()=>$service->inspect(Scope::tenant(new TenantId(F::id(1,9)))));
        $admin=app(TenantAdministration::class);
        $admin->readTenant($a->host->value,$oa,$a->tenantId);
        $admin->readTenant($b->host->value,$ob,$b->tenantId);
        self::assertSame('uncheckpointed',$service->inspect($sa)['status']);
        $first=$service->capture($sa);$cp=$first['checkpoint'];
        self::assertFalse($first['duplicate']);self::assertSame(1,$cp['row_count']);
        self::assertTrue($service->capture($sa)['duplicate']);
        self::assertSame($cp,$service->capture($sa)['checkpoint']);
        $bcp=$service->capture($sb)['checkpoint'];self::assertNotSame($cp['scope_ref'],$bcp['scope_ref']);
        $this->deny(fn()=>$service->inspect($sb,$cp));$this->deny(fn()=>$service->inspect(Scope::platform(),$cp));
        self::assertTrue($service->inspect($sa,$cp)['external_anchor_verified']);
        $serialized=json_encode($service->inspect($sa,$cp),JSON_THROW_ON_ERROR);
        foreach([$oa,$a->tenantId->value,$a->ownerMembershipId->value,$a->ownerId->value,str_repeat('a',64)] as $secret)self::assertStringNotContainsString($secret,$serialized);
        $clock->at=$clock->at->modify('+1 second');$admin->readBranch($a->host->value,$oa,$a->branchId);
        $tail=$service->inspect($sa,$cp);self::assertSame('unsealed_tail',$tail['status']);self::assertSame(1,$tail['unsealed_rows']);
        $second=$service->capture($sa,$cp)['checkpoint'];self::assertSame(2,$second['sequence']);self::assertSame(2,$second['row_count']);self::assertSame($cp['seal'],$second['previous_seal']);
        $query=DB::table('dea_authorization_audit')->where('tenant_id',$a->tenantId->value);
        $firstRow=(clone $query)->orderBy('id')->first();
        (clone $query)->where('id',$firstRow->id)->update(['permission'=>'tenant.altered']);
        $this->deny(fn()=>$service->inspect($sa,$second));$this->deny(fn()=>$service->capture($sa));
        self::assertSame('checkpoint_prefix_intact',$service->inspect($sb,$bcp)['status']);
        (clone $query)->where('id',$firstRow->id)->update(['permission'=>$firstRow->permission]);
        self::assertTrue($service->inspect($sa,$second)['external_anchor_verified']);
        config(['dea-audit-integrity.fixture_key'=>str_repeat('b',64)]);
        $this->deny(fn()=>$service->inspect($sa));
        config(['dea-audit-integrity.fixture_key'=>str_repeat('a',64)]);
        DB::table('dea_tenant_audit_checkpoints')->where('tenant_id',$a->tenantId->value)->where('sequence',2)->delete();
        self::assertSame('unsealed_tail',$service->inspect($sa)['status']);
        $this->deny(fn()=>$service->inspect($sa,$second));$this->deny(fn()=>$service->capture($sa,$second));
        DB::table('dea_tenant_audit_checkpoints')->where('tenant_id',$a->tenantId->value)->delete();
        $this->deny(fn()=>$service->inspect($sa,$cp));
        self::assertSame('uncheckpointed',$service->inspect($sa)['status']);
        self::assertSame(2,(clone $query)->count());
    }

    public function test_platform_audit_separate_stream_and_tamper_detection(): void
    {
        $this->enable();$platform=Scope::platform();$service=app(DatabaseAuditIntegrity::class);
        $empty=$service->capture($platform)['checkpoint'];self::assertSame(0,$empty['row_count']);
        $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);self::assertNotFalse($key);
        $password='Fixture-only-platform-audit-passphrase-2026';$id=new OperatorId(F::id(6,1));
        app(OperatorBootstrap::class)->create($platform,$id,'fixture.audit',$password,openssl_pkey_get_details($key)['key']);
        $control=app(DatabasePlatformControl::class);$session=$control->signIn('fixture.audit',$password)->token();
        $cp=$service->capture($platform,$empty)['checkpoint'];self::assertSame(2,$cp['row_count']);self::assertSame(2,$cp['sequence']);
        $result=$service->inspect($platform,$cp);self::assertSame('checkpoint_prefix_intact',$result['status']);
        self::assertTrue($result['external_anchor_verified']);self::assertStringNotContainsString($id->value,json_encode($result,JSON_THROW_ON_ERROR));
        self::assertStringNotContainsString($session,json_encode($result,JSON_THROW_ON_ERROR));
        $control->signOut($session);self::assertSame(1,$service->inspect($platform,$cp)['unsealed_rows']);
        DB::table('dea_platform_audit_checkpoints')->where('sequence',2)->update(['seal'=>str_repeat('f',64)]);
        $this->deny(fn()=>$service->inspect($platform,$cp));
        self::assertSame(0,DB::table('dea_tenant_audit_checkpoints')->count());
    }

    public function test_source_limit_fails_closed_without_partial_checkpoint(): void
    {
        $this->enable();[$a,$owner]=F::tenant(1);$scope=Scope::tenant($a->tenantId);
        app(TenantAdministration::class)->readTenant($a->host->value,$owner,$a->tenantId);
        $row=(array)DB::table('dea_authorization_audit')->where('tenant_id',$a->tenantId->value)->first();unset($row['id']);
        for($i=0;$i<AuditChainV1::MAX_ROWS;$i++) DB::table('dea_authorization_audit')->insert($row);
        $service=app(DatabaseAuditIntegrity::class);
        $this->deny(fn()=>$service->inspect($scope));$this->deny(fn()=>$service->capture($scope));
        self::assertSame(0,DB::table('dea_tenant_audit_checkpoints')->count());
        self::assertSame(AuditChainV1::MAX_ROWS+1,DB::table('dea_authorization_audit')->where('tenant_id',$a->tenantId->value)->count());
    }
}
