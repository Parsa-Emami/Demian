<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseAnalyticsEvents;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseTenantRetention;
use Domain\Tenancy\Analytics\EventType;
use Domain\Tenancy\Analytics\EventV1;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantRetentionTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized retention accepted.');}catch(ContextDenied $e){self::assertInstanceOf(ContextDenied::class,$e);}
    }

    public function test_observed_report_is_scoped_suppressed_and_integrity_checked(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        config(['dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>bin2hex(random_bytes(32))]);
        $h=$a->host->value;$events=app(DatabaseAnalyticsEvents::class);$player=app(DatabasePlayerBoundary::class);
        $revision=(int)DB::table('dea_tenants')->where('id',$a->tenantId->value)->value('revision');
        $members=[];
        for($i=0;$i<10;$i++){
            $registered=$player->registerPlayer($h,$oa,F::PASSWORD);$member=$registered['membership_id'];$members[]=$member;
            $token=$player->exchange($h,$registered['enrollment']);
            $player->nativeProfile($h,$token,'Native player','native-fixture-v1',true);
            DB::transaction(fn()=>$events->record(Scope::tenant($a->tenantId),$a->tenantId,$revision,new EventV1(EventType::RankedRunVerified,$clock->at,['game'=>'dino-run']),(string)Str::uuid(),$member));
        }
        $clock->at=$clock->at->modify('+1 day');
        foreach(array_slice($members,0,5) as $member) DB::transaction(fn()=>$events->record(Scope::tenant($a->tenantId),$a->tenantId,$revision,new EventV1(EventType::PracticeRunVerified,$clock->at,['game'=>'dino-run']),(string)Str::uuid(),$member));
        $clock->at=$clock->at->modify('+1 day');
        $sessions=app(StaffSessionService::class);
        $oa=$sessions->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $ob=$sessions->signIn($b->host->value,'fixture.dea21.owner2',F::PASSWORD,$b->ownerMembershipId)->token();
        $cashier=$sessions->signIn($h,'fixture.cashier3',F::PASSWORD,new \Domain\Tenancy\Staff\MembershipId(F::id(4,3)))->token();
        $service=app(DatabaseTenantRetention::class);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        config(['dea-retention.fixture_enabled'=>true,'dea-analytics.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true]);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        $platform=Scope::platform();$plans=app(DatabaseCommercialPlans::class);
        $plans->publish($platform,'retention',0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,'retention',1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        foreach([$a,$b] as $p){
            app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
            $plans->assign($platform,$p->tenantId,(string)Str::uuid(),'retention',1,0,1);
        }
        $r=$service->snapshot($h,$oa,7);
        self::assertSame('observed_partial',$r['status']);self::assertFalse($r['coverage']['continuous_capture_verified']);
        self::assertSame(10,$r['metrics']['active_players']);self::assertSame(5,$r['metrics']['dau']);self::assertSame(50.0,$r['metrics']['retention']['d1']['percent']);
        self::assertNull($r['metrics']['retention']['d7']['percent']);
        $other=$service->snapshot($b->host->value,$ob,7);self::assertSame('unobserved',$other['status']);self::assertNull($other['metrics']);
        foreach([$ob,$cashier] as $bad)$this->deny(fn()=>$service->snapshot($h,$bad,7));
        $url='https://'.$h.'/_dea45/retention/7/';$headers=['Authorization'=>'Bearer '.$oa];
        $res=$this->get($url.'json',$headers)->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('metrics.active_players',10);
        $subject=DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value)->whereNotNull('subject_ref')->value('subject_ref');
        $res->assertDontSee($subject)->assertDontSee($members[0])->assertDontSee($a->tenantId->value);
        $this->get($url.'csv',$headers)->assertOk()->assertSee('metrics.active_players,10,integer',false)->assertDontSee($subject);
        $this->get($url.'html',$headers)->assertOk()->assertSee('Retention');
        $this->get($url.'json?tenant_id='.$b->tenantId->value,$headers)->assertForbidden();
        $this->get($url.'json',$headers+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $cohorts=app(\App\Infrastructure\Tenancy\DatabaseTenantCohorts::class);
        $this->deny(fn()=>$cohorts->snapshot($h,$oa,7,'day','first-play','all'));
        config(['dea-cohorts.fixture_enabled'=>true]);
        $matrix=$cohorts->snapshot($h,$oa,7,'day','first-play','all');
        self::assertSame('observed_partial',$matrix['status']);self::assertCount(7,$matrix['matrix']);
        $bucket=collect($matrix['matrix'])->firstWhere('period_start','2026-12-07');
        self::assertSame(10,$bucket['members']);self::assertSame(['status'=>'observed','eligible'=>10,'returned'=>5,'percent'=>50.0],$bucket['retention']['d1']);
        self::assertSame('immature',$bucket['retention']['d7']['status']);
        self::assertSame($matrix['matrix'],$cohorts->snapshot($h,$oa,7,'day','profile','all')['matrix']);
        self::assertSame($matrix['matrix'],$cohorts->snapshot($h,$oa,7,'day','first-play','dino-run')['matrix']);
        self::assertNull($cohorts->snapshot($b->host->value,$ob,7,'day','first-play','all')['matrix']);
        foreach([$ob,$cashier] as $bad)$this->deny(fn()=>$cohorts->snapshot($h,$bad,7,'day','first-play','all'));
        $this->deny(fn()=>$cohorts->snapshot($h,$oa,7,'day','profile','dino-run'));
        $cohortUrl='https://'.$h.'/_dea46/cohorts/7/day/first-play/all/';
        $this->get($cohortUrl.'json',$headers)->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('matrix.5.members',10)->assertDontSee($subject)->assertDontSee($members[0])->assertDontSee($a->tenantId->value);
        $this->get($cohortUrl.'csv',$headers)->assertOk()->assertSee('matrix.5.members,10,integer',false)->assertDontSee($subject);
        $this->get($cohortUrl.'html',$headers)->assertOk()->assertSee('Cohort Analytics')->assertSee('<meter',false);
        $this->get($cohortUrl.'json?tenant_id='.$b->tenantId->value,$headers)->assertForbidden();
        $this->get($cohortUrl.'json',$headers+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->get('https://'.$h.'/_dea46/cohorts/7/day/profile/dino-run/json',$headers)->assertForbidden();
        DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value)->where('type','ranked.run.verified')->update(['payload_digest'=>str_repeat('0',64)]);
        $this->get($url.'json',$headers)->assertForbidden();
        $this->get($cohortUrl.'json',$headers)->assertForbidden();
        self::assertSame('unobserved',$service->snapshot($b->host->value,$ob,7)['status']);
    }
}
