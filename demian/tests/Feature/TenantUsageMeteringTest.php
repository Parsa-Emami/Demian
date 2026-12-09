<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantUsageMeteringTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true]);
    }
    private function fixture($p,string $code): void
    {
        $platform=Scope::platform();
        app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>true,'staff_invite'=>true]);
        app(DatabaseCommercialPlans::class)->assign($platform,$p->tenantId,(string)Str::uuid(),$code,1,0,1);
    }
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid usage accepted.');} catch (DomainException) {}
    }
    public function test_idempotency_isolation_quota_and_reconciliation(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $m=app(DatabaseUsageMetering::class);$h=$a->host->value;$id=(string)Str::uuid();$f=Feature::ReportsRead;
        $this->deny(fn()=>$m->record($h,$oa,$f,$id,1000));
        $this->enable();$this->fixture($a,'starter');$this->fixture($b,'other');
        $first=$m->record($h,$oa,$f,$id,1000);
        self::assertSame($first,$m->record($h,$oa,$f,$id,1000));
        $this->deny(fn()=>$m->record($h,$oa,$f,$id,999));
        $this->deny(fn()=>$m->record($h,$ob,$f,$id,1000));
        $this->deny(fn()=>$m->record($h,$oa,Feature::StaffInvite,(string)Str::uuid(),1));
        $this->deny(fn()=>$m->record($h,$oa,$f,(string)Str::uuid(),0));
        $this->deny(fn()=>$m->record($h,$oa,$f,(string)Str::uuid(),1001));
        self::assertSame($b->tenantId->value,$m->record($b->host->value,$ob,$f,$id,1)['tenant_id']);
        for($i=0;$i<9;$i++) $m->record($h,$oa,$f,(string)Str::uuid(),1000);
        $this->deny(fn()=>$m->record($h,$oa,$f,(string)Str::uuid(),1));
        $scope=Scope::tenant($a->tenantId);
        $totals=$m->reconcile($scope,$a->tenantId,1,1,$f);
        self::assertSame(10000,$totals['units']);self::assertSame(10,$totals['event_count']);
        $this->deny(fn()=>$m->reconcile(Scope::tenant($b->tenantId),$a->tenantId,1,1,$f));
        self::assertSame(1,$m->reconcile(Scope::tenant($b->tenantId),$b->tenantId,1,1,$f)['units']);
        DB::table('dea_usage_buckets')->where('tenant_id',$a->tenantId->value)->update(['units'=>9999]);
        $this->deny(fn()=>$m->reconcile($scope,$a->tenantId,1,1,$f));
        $this->deny(fn()=>$m->record($h,$oa,$f,$id,1000));
        self::assertSame(11,DB::table('dea_usage_events')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
    }
    public function test_boundary_assignment_change_and_suspension(): void
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct(){ $this->at=new DateTimeImmutable('2028-01-31T12:00:00Z'); }
            public function now(): DateTimeImmutable{return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a,$owner]=F::tenant(1);$this->enable();$this->fixture($a,'starter');
        $m=app(DatabaseUsageMetering::class);$p=Scope::platform();$t=$a->tenantId;$h=$a->host->value;$f=Feature::ReportsRead;
        $sub=app(DatabaseSubscriptions::class);$sub->execute($p,$t,(string)Str::uuid(),'activate',1,$clock->at->modify('+90 days'));
        $id=(string)Str::uuid();$old=$m->record($h,$owner,$f,$id,1);
        $clock->at=new DateTimeImmutable('2028-02-29T12:00:00Z');
        $owner=app(StaffSessionService::class)->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        self::assertSame($old,$m->record($h,$owner,$f,$id,1));
        self::assertSame(2,$m->record($h,$owner,$f,(string)Str::uuid(),2)['period_index']);
        $plans=app(DatabaseCommercialPlans::class);
        $plans->publish($p,'starter',1,'EUR',2000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($p,'starter',2,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        $plans->assign($p,$t,(string)Str::uuid(),'starter',2,1,2);
        $next=$m->record($h,$owner,$f,(string)Str::uuid(),3);
        self::assertSame(2,$next['assignment_revision']);self::assertSame(1,$next['period_index']);
        self::assertSame($old,$m->record($h,$owner,$f,$id,1));
        $sub->execute($p,$t,(string)Str::uuid(),'suspend',2);
        $this->deny(fn()=>$m->record($h,$owner,$f,$id,1));
        self::assertSame(3,DB::table('dea_usage_events')->count());
        $scope=Scope::tenant($t);
        self::assertSame(1,$m->reconcile($scope,$t,1,1,$f)['units']);
        self::assertSame(2,$m->reconcile($scope,$t,1,2,$f)['units']);
        self::assertSame(3,$m->reconcile($scope,$t,2,1,$f)['units']);
    }

    public function test_fixed_report_metering_charges_one_unit_only_once(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$this->fixture($a,'starter');
        $m=app(DatabaseUsageMetering::class);$id=(string)Str::uuid();
        $first=$m->meteredReport($a->host->value,$owner,$id);
        self::assertSame(['report_count'=>0],$first['report']);
        self::assertSame(1,$first['usage']['units']);
        self::assertSame($first,$m->meteredReport($a->host->value,$owner,$id));
        self::assertSame(1,DB::table('dea_usage_events')->count());
        self::assertSame(1,$m->reconcile(Scope::tenant($a->tenantId),$a->tenantId,1,1,Feature::ReportsRead)['units']);
    }
}
