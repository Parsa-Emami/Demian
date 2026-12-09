<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Http\Tenancy\EntitlementReportController;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantFeatureEntitlementsTest extends TestCase
{
    use RefreshDatabase;
    private const ALL=['reports_read'=>true,'competition_manage'=>true,'staff_invite'=>true];
    private const NONE=['reports_read'=>false,'competition_manage'=>false,'staff_invite'=>false];

    protected function setUp(): void
    {
        parent::setUp();
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true]);
        Route::get('/_dea27-fixture/reports',EntitlementReportController::class);
    }

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized feature operation succeeded.');} catch (ContextDenied) {}
    }
    private function fixture($p,string $code='starter',array $flags=self::ALL): void
    {
        $platform=Scope::platform();
        app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,$flags);
        app(DatabaseCommercialPlans::class)->assign($platform,$p->tenantId,(string)Str::uuid(),$code,1,0,1);
    }

    public function test_fresh_assignment_role_and_integrity_checks(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $s=app(DatabaseFeatureEntitlements::class);$p=Scope::platform();$h=$a->host->value;$url='https://'.$h.'/_dea27-fixture/reports';
        $headers=fn($token)=>['Authorization'=>'Bearer '.$token,'Accept'=>'application/json'];
        $this->get($url,$headers($oa))->assertForbidden();
        $this->fixture($a);
        $this->getJson($url,$headers($oa))->assertForbidden(); // JSON GET helper emits a body; production GET must not.
        $this->get($url,$headers($oa))->assertOk()->assertJsonPath('report_count',0)->assertHeader('X-Frame-Options','DENY')->assertHeaderMissing('Set-Cookie');
        $this->get($url,$headers($ob))->assertForbidden();
        $this->get($url,$headers($cashier))->assertForbidden();
        $this->get($url.'?tenant_id='.$b->tenantId->value,$headers($oa))->assertForbidden();
        $this->get($url.'?feature=competition.manage',$headers($oa))->assertForbidden();
        $this->deny(fn()=>$s->publishPolicy($p,'starter',1,self::NONE));
        try {
            $s->publishPolicy(Scope::tenant($a->tenantId),'starter',1,self::ALL);
            self::fail('Tenant scope published platform policy.');
        } catch (\DomainException $e) {
            self::assertSame('Tenant scope cannot perform platform operation.',$e->getMessage());
        }
        $this->deny(fn()=>$s->protect($h,$oa,Feature::CompetitionManage,fn()=>self::fail('Trial mutation executed.')));
        $plans=app(DatabaseCommercialPlans::class);
        $plans->publish($p,'starter',1,'EUR',2000,'month');
        $s->publishPolicy($p,'starter',2,self::NONE);
        $this->get($url,$headers($oa))->assertOk();
        $plans->assign($p,$a->tenantId,(string)Str::uuid(),'starter',2,1,1);
        $this->get($url,$headers($oa))->assertForbidden();
        DB::table('dea_plan_feature_policies')->where('code','starter')->where('version',2)->update(['reports_read'=>true]);
        $this->get($url,$headers($oa))->assertForbidden();
        self::assertSame('policy_invalid',DB::table('dea_entitlement_decisions')->where('tenant_id',$a->tenantId->value)->orderByDesc('id')->value('reason'));
        self::assertSame(0,DB::table('dea_entitlement_decisions')->where('tenant_id',$b->tenantId->value)->count());
        config(['demian-subscriptions.entitlements_fixture_enabled'=>false]);
        $this->get($url,$headers($oa))->assertForbidden();
    }

    public function test_expiry_grace_suspension_and_cancellation_recheck_without_cache(): void
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct(){ $this->at=new DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): DateTimeImmutable {return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a,$owner]=F::tenant(1);$this->fixture($a);
        $p=Scope::platform();$t=$a->tenantId;$h=$a->host->value;$s=app(DatabaseFeatureEntitlements::class);$sub=app(DatabaseSubscriptions::class);
        $login=fn()=>app(StaffSessionService::class)->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $clock->at=$clock->at->modify('+14 days');$owner=$login();
        $this->deny(fn()=>$s->reportSummary($h,$owner));
        $sub->execute($p,$t,(string)Str::uuid(),'reconcile',1);
        self::assertSame(['report_count'=>0],$s->reportSummary($h,$owner));
        $this->deny(fn()=>$s->protect($h,$owner,Feature::StaffInvite,fn()=>self::fail('Grace mutation executed.')));
        $clock->at=$clock->at->modify('+7 days');$owner=$login();
        $this->deny(fn()=>$s->reportSummary($h,$owner));
        $sub->execute($p,$t,(string)Str::uuid(),'reconcile',2);
        $this->deny(fn()=>$s->reportSummary($h,$owner));
        $sub->execute($p,$t,(string)Str::uuid(),'activate',3,$clock->at->modify('+30 days'));
        self::assertSame('ok',$s->protect($h,$owner,Feature::StaffInvite,fn()=> 'ok'));
        $sub->execute($p,$t,(string)Str::uuid(),'cancel',4);
        $this->deny(fn()=>$s->reportSummary($h,$owner));
        self::assertSame(0,DB::table('arcade_coupons')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
    }

    public function test_competition_fixture_requires_fresh_plan_permission(): void
    {
        [$a,$owner]=F::tenant(1);$this->fixture($a);
        $p=Scope::platform();$t=$a->tenantId;$h=$a->host->value;
        $s=app(DatabaseFeatureEntitlements::class);$sub=app(DatabaseSubscriptions::class);$plans=app(DatabaseCommercialPlans::class);
        $this->deny(fn()=>\Tests\Support\Dea23Fixture::calendar($a,$owner));
        $sub->execute($p,$t,(string)Str::uuid(),'activate',1,app(Clock::class)->now()->modify('+30 days'));
        $calendar=\Tests\Support\Dea23Fixture::calendar($a,$owner);
        $competitions=app(\App\Infrastructure\Tenancy\DatabaseTenantCompetitions::class);
        self::assertSame([],$competitions->leaderboard($h,$owner,$calendar));
        $plans->publish($p,'starter',1,'EUR',2000,'month');
        $s->publishPolicy($p,'starter',2,self::NONE);
        $plans->assign($p,$t,(string)Str::uuid(),'starter',2,1,2);
        $this->deny(fn()=>$competitions->leaderboard($h,$owner,$calendar));
        self::assertSame(1,DB::table('dea_competitions')->where('tenant_id',$t->value)->count());
    }

    public function test_tenant_flag_changes_are_fresh_scoped_and_unknown_flags_deny(): void
    {
        [$a,$ownerA]=F::tenant(1);[$b,$ownerB]=F::tenant(2);
        $this->fixture($a,'starter',self::ALL);
        $this->fixture($b,'restricted',self::NONE);
        $service=app(DatabaseFeatureEntitlements::class);
        $plans=app(DatabaseCommercialPlans::class);
        $platform=Scope::platform();
        $ha=$a->host->value;$hb=$b->host->value;
        self::assertSame(['report_count'=>0],$service->reportSummary($ha,$ownerA));
        $this->deny(fn()=>$service->reportSummary($hb,$ownerB));
        $this->deny(fn()=>$service->reportSummary($ha,$ownerB));
        self::assertNull(Feature::tryFrom('unknown_feature'));
        $plans->publish($platform,'starter',1,'EUR',2000,'month');
        $this->deny(fn()=>$service->publishPolicy($platform,'starter',2,self::ALL+['unknown_flag'=>true]));
        self::assertFalse(DB::table('dea_plan_feature_policies')->where('code','starter')->where('version',2)->exists());
        $service->publishPolicy($platform,'starter',2,self::NONE);
        $plans->assign($platform,$a->tenantId,(string)Str::uuid(),'starter',2,1,1);
        $this->deny(fn()=>$service->reportSummary($ha,$ownerA));
        $this->deny(fn()=>$service->reportSummary($hb,$ownerB));
        // A feature rollback publishes a fresh revision; historical versions
        // cannot be assigned as if they were the latest commercial plan.
        $this->deny(fn()=>$plans->assign($platform,$a->tenantId,(string)Str::uuid(),'starter',1,2,1));
        $plans->publish($platform,'starter',2,'EUR',1000,'month');
        $service->publishPolicy($platform,'starter',3,self::ALL);
        $plans->assign($platform,$a->tenantId,(string)Str::uuid(),'starter',3,2,1);
        self::assertSame(['report_count'=>0],$service->reportSummary($ha,$ownerA));
        $this->deny(fn()=>$service->reportSummary($hb,$ownerB));
        config(['demian-subscriptions.entitlements_fixture_enabled'=>false]);
        $this->deny(fn()=>$service->protect($ha,$ownerA,Feature::ReportsRead,fn()=>self::fail('Disabled feature executed')));
        self::assertSame(0,DB::table('arcade_coupons')->count());
    }
}
