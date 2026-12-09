<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Infrastructure\Tenancy\NativeSettlement;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class NativeSettlementTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid settlement accepted.');} catch (ContextDenied $e) {self::assertInstanceOf(ContextDenied::class,$e);}
    }
    public function test_verified_run_finalization_and_single_branch_redemption(): void
    {
        $clock=N::enable();
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');[, $foreign]=F::cashier($b,$ob,4,'checkout-2');
        $data=$clock->seed($a,$oa);$id=$data['calendar'];$h=$a->host->value;
        $s=app(NativeSettlement::class);
        $this->deny(fn()=>$s->finalize($h,$oa,$id,$a->branchId->value));
        $this->deny(fn()=>app(DatabaseTenantCompetitions::class)->seal($h,$oa,$id));
        $this->deny(fn()=>$s->finalize($b->host->value,$ob,$id,$b->branchId->value));
        self::assertSame([['rank'=>1,'score'=>$data['score']]],$s->leaderboard($h,$oa,$id));
        $clock->at=$data['end'];
        $seal=$s->finalize($h,$oa,$id,$a->branchId->value);
        self::assertSame(1000,$seal['issued_minor']);self::assertSame(1,$seal['winner_count']);
        self::assertSame($seal,$s->finalize($h,$oa,$id,$a->branchId->value));
        $players=app(DatabasePlayerBoundary::class);
        $token=$players->exchange($h,$players->enroll(Scope::platform(),$a->tenantId,$h,$data['member']));
        $coupons=$players->nativeCoupons($h,$token);
        self::assertCount(1,$coupons);$coupon=$coupons[0]['id'];
        $request=(string)Str::uuid();
        $this->deny(fn()=>$s->redeem($b->host->value,$foreign,$coupon,$request,2000,'IRR'));
        $this->deny(fn()=>$s->redeem($h,$oa,$coupon,$request,2000,'IRR'));
        $this->deny(fn()=>$s->redeem($h,$cashier,$coupon,$request,2000,'EUR'));
        $this->deny(fn()=>$s->redeem($h,$cashier,$coupon,$request,999,'IRR'));
        self::assertSame(1000,$s->reconcile($h,$oa,$id)['outstanding_minor']);
        $receipt=$s->redeem($h,$cashier,$coupon,$request,2000,'IRR');
        self::assertSame(1000,$receipt['discount_minor']);self::assertFalse($receipt['replay']);
        $retry=$s->redeem($h,$cashier,$coupon,$request,2000,'IRR');
        self::assertTrue($retry['replay']);self::assertSame($receipt['id'],$retry['id']);
        $this->deny(fn()=>$s->redeem($h,$cashier,$coupon,$request,3000,'IRR'));
        $this->deny(fn()=>$s->redeem($h,$cashier,$coupon,(string)Str::uuid(),2000,'IRR'));
        self::assertSame('redeemed',$players->nativeCoupons($h,$token)[0]['status']);
        $totals=$s->reconcile($h,$oa,$id);
        self::assertSame(1000,$totals['redeemed_minor']);self::assertSame(0,$totals['outstanding_minor']);
        self::assertSame(1,DB::table('dea_native_receipts')->count());
        DB::table('dea_native_receipts')->where('tenant_id',$a->tenantId->value)->update(['discount_minor'=>999]);
        $this->deny(fn()=>$s->reconcile($h,$oa,$id));
        foreach (['arcade_runs','arcade_coupons','arcade_coupon_redemptions','dea_competition_reservations'] as $table) self::assertSame(0,DB::table($table)->count());
    }
    public function test_corrupt_source_blocks_finalization_without_issuance(): void
    {
        $clock=N::enable();[$p,$owner]=F::tenant(1);$data=$clock->seed($p,$owner);
        $clock->at=$data['end'];
        DB::table('dea_native_runs')->where('tenant_id',$p->tenantId->value)->where('id',$data['run'])->increment('score');
        $this->deny(fn()=>app(NativeSettlement::class)->finalize($p->host->value,$owner,$data['calendar'],$p->branchId->value));
        self::assertSame(0,DB::table('dea_native_seals')->count());
        self::assertSame(0,DB::table('dea_native_coupons')->count());
        self::assertSame('open',DB::table('dea_competitions')->where('id',$data['calendar'])->value('state'));
    }

    public function test_budget_limits_winners_and_preserves_nonwinning_ranks(): void
    {
        $clock=N::enable();[$p,$owner]=F::tenant(1);
        $first=$clock->seed($p,$owner);$second=$clock->seed($p,$owner,1000,$first['calendar']);
        $s=app(NativeSettlement::class);$h=$p->host->value;
        $before=$s->leaderboard($h,$owner,$first['calendar']);
        self::assertCount(2,$before);
        self::assertSame(max($first['score'],$second['score']),$before[0]['score']);
        $clock->at=$first['end'];
        $seal=$s->finalize($h,$owner,$first['calendar'],$p->branchId->value);
        self::assertSame(1,$seal['winner_count']);
        self::assertSame(1000,$seal['issued_minor']);
        self::assertSame($before,$s->leaderboard($h,$owner,$first['calendar']));
        self::assertSame(1,DB::table('dea_native_coupons')->count());
        self::assertSame(2,DB::table('dea_native_runs')->where('state','verified')->count());
    }

    public function test_native_finalization_cannot_bypass_enabled_competition_entitlement(): void
    {
        $clock=N::enable();[$p,$owner]=F::tenant(1);
        $data=$clock->seed($p,$owner);$clock->at=$data['end'];
        config(['demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true]);
        $this->deny(fn()=>app(NativeSettlement::class)->finalize($p->host->value,$owner,$data['calendar'],$p->branchId->value));
        self::assertSame(0,DB::table('dea_native_seals')->count());
        self::assertSame(0,DB::table('dea_native_coupons')->count());
        self::assertSame('open',DB::table('dea_competitions')->where('id',$data['calendar'])->value('state'));
        self::assertSame('subscription_missing',DB::table('dea_entitlement_decisions')->where('feature',\Domain\Tenancy\Subscription\FeatureEntitlement::CompetitionManage->value)->value('reason'));
    }
}
