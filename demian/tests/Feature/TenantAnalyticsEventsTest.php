<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseAnalyticsEvents;
use App\Infrastructure\Tenancy\NativeSettlement;
use Domain\Tenancy\Analytics\EventType;
use Domain\Tenancy\Analytics\EventV1;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantAnalyticsEventsTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid event accepted.');} catch (\DomainException) {}
    }

    public function test_server_transitions_capture_once_and_never_expose_raw_player_data(): void
    {
        $clock=N::enable();config(['dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>bin2hex(random_bytes(32))]);
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $d=$clock->seed($a,$oa);$clock->at=$d['end'];$s=app(NativeSettlement::class);
        $s->finalize($a->host->value,$oa,$d['calendar'],$a->branchId->value);
        $s->finalize($a->host->value,$oa,$d['calendar'],$a->branchId->value);
        $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->value('id');
        $request=(string)Str::uuid();
        $s->redeem($a->host->value,$cashier,$coupon,$request,2000,'IRR');
        $s->redeem($a->host->value,$cashier,$coupon,$request,2000,'IRR');
        $other=$clock->seed($b,$ob);
        $q=DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value);
        self::assertSame(7,(clone $q)->count());
        foreach (['player.profiled','ranked.run.started','ranked.run.verified','competition.created','competition.sealed','coupon.issued','coupon.redeemed'] as $type) self::assertSame(1,(clone $q)->where('type',$type)->count(),$type);
        self::assertSame(4,DB::table('dea_analytics_events')->where('tenant_id',$b->tenantId->value)->count());
        $subjects=(clone $q)->whereNotNull('subject_ref')->distinct()->pluck('subject_ref')->all();
        self::assertCount(1,$subjects);self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/',$subjects[0]);
        self::assertNotSame($subjects[0],DB::table('dea_analytics_events')->where('tenant_id',$b->tenantId->value)->whereNotNull('subject_ref')->value('subject_ref'));
        $serialized=json_encode((clone $q)->get(),JSON_THROW_ON_ERROR);
        foreach ([$d['member'],$d['run'],$d['calendar'],$coupon,$request,'Native player',$oa,$cashier] as $raw) self::assertStringNotContainsString($raw,$serialized);
        self::assertSame(1,(clone $q)->where('type','coupon.redeemed')->where('branch_id',$a->branchId->value)->count());
        self::assertSame(0,(clone $q)->where('type','ranked.run.verified')->whereNotNull('branch_id')->count());
    }

    public function test_dedupe_conflict_scope_key_rotation_and_retention(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $events=app(DatabaseAnalyticsEvents::class);$tenant=$a->tenantId;$scope=Scope::tenant($tenant);
        $revision=(int)DB::table('dea_tenants')->where('id',$tenant->value)->value('revision');
        $source=(string)Str::uuid();$event=new EventV1(EventType::CompetitionCreated,$clock->at,['game'=>'dino-run']);
        $write=fn()=>DB::transaction(fn()=>$events->record($scope,$tenant,$revision,$event,$source));
        $write();self::assertSame(0,DB::table('dea_analytics_events')->count());
        $key=bin2hex(random_bytes(32));config(['dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>$key]);
        $write();$write();self::assertSame(1,DB::table('dea_analytics_events')->count());
        $this->deny(fn()=>DB::transaction(fn()=>$events->record($scope,$tenant,$revision,new EventV1(EventType::CompetitionCreated,$clock->at,['game'=>'open-world']),$source)));
        $this->deny(fn()=>DB::transaction(fn()=>$events->record(Scope::tenant($b->tenantId),$tenant,$revision,$event,$source)));
        $this->deny(fn()=>DB::transaction(fn()=>$events->record($scope,$tenant,$revision,$event,(string)Str::uuid(),F::id(6,99))));
        $this->deny(fn()=>DB::transaction(fn()=>$events->record($scope,$tenant,$revision+1,$event,(string)Str::uuid())));
        config(['dea-analytics-events.fixture_key'=>bin2hex(random_bytes(32))]);$this->deny($write);
        config(['dea-analytics-events.fixture_key'=>$key]);
        try {DB::transaction(function()use($events,$scope,$tenant,$revision,$event){$events->record($scope,$tenant,$revision,$event,(string)Str::uuid());throw new \RuntimeException('rollback');});}catch(\RuntimeException $e){self::assertSame('rollback',$e->getMessage());}
        self::assertSame(1,DB::table('dea_analytics_events')->count());
        $br=(int)DB::table('dea_tenants')->where('id',$b->tenantId->value)->value('revision');
        DB::transaction(fn()=>$events->record(Scope::tenant($b->tenantId),$b->tenantId,$br,$event,$source));
        self::assertSame(2,DB::table('dea_analytics_events')->distinct()->count('event_id'));
        $clock->at=$clock->at->modify('+89 days');
        self::assertSame(0,$events->purge($scope,$tenant)['deleted']);
        $clock->at=$clock->at->modify('+1 day');
        $this->deny(fn()=>$events->purge(Scope::tenant($b->tenantId),$tenant));
        self::assertSame(1,$events->purge($scope,$tenant,1)['deleted']);
        self::assertSame(1,DB::table('dea_analytics_events')->where('tenant_id',$b->tenantId->value)->count());
        $this->deny($write);
        self::assertSame(0,$events->purge($scope,$tenant)['deleted']);
        self::assertSame(2,DB::table('dea_tenants')->count());
    }
}
