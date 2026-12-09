<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseTenantCampaignPerformance;
use App\Infrastructure\Tenancy\NativeSettlement;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantCampaignPerformanceTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized campaign report accepted.');}
        catch(ContextDenied $e){self::assertInstanceOf(ContextDenied::class,$e);}
    }

    public function test_late_receipt_is_not_counted_at_prior_cutoff_and_exports_are_scoped(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$cashierId,$cashier]=F::cashier($a,$oa,3,'checkout-1');
        $h=$a->host->value;$settlement=app(NativeSettlement::class);$sessions=app(StaffSessionService::class);
        $d=$clock->seed($a,$oa);$clock->at=$d['end'];
        $settlement->finalize($h,$oa,$d['calendar'],$a->branchId->value);
        $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->first();
        $clock->at=new \DateTimeImmutable('2026-12-08T12:00:00Z');
        $cashier=$sessions->signIn($h,'fixture.cashier3',F::PASSWORD,$cashierId)->token();
        $req=(string)Str::uuid();$settlement->redeem($h,$cashier,$coupon->id,$req,2500,'IRR');
        self::assertTrue($settlement->redeem($h,$cashier,$coupon->id,$req,2500,'IRR')['replay']);
        $clock->at=new \DateTimeImmutable('2026-12-15T12:00:00Z');
        $oa=$sessions->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $ob=$sessions->signIn($b->host->value,'fixture.dea21.owner2',F::PASSWORD,$b->ownerMembershipId)->token();
        $cashier=$sessions->signIn($h,'fixture.cashier3',F::PASSWORD,$cashierId)->token();
        $service=app(DatabaseTenantCampaignPerformance::class);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        config(['dea-campaigns.fixture_enabled'=>true,'dea-analytics.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true]);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        $platform=Scope::platform();$plans=app(DatabaseCommercialPlans::class);
        $plans->publish($platform,'campaigns',0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,'campaigns',1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        foreach([$a,$b] as $p){
            app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
            $plans->assign($platform,$p->tenantId,(string)Str::uuid(),'campaigns',1,0,1);
        }
        $r=$service->snapshot($h,$oa,7);$v=$r['currencies'][0];
        self::assertSame('observed_partial',$r['status']);self::assertSame('IRR',$v['currency']);
        self::assertSame(1,$v['previous']['campaigns']);self::assertSame(0,$v['previous']['redeemed']);self::assertSame(1,$v['previous']['outstanding']);
        self::assertSame(0,$v['previous']['mature_campaigns']);self::assertSame(0,$v['current']['campaigns']);
        $m=$service->snapshot($h,$oa,30)['currencies'][0];
        self::assertSame(1,$m['current']['mature_campaigns']);self::assertSame(1,$m['mature_current']['redeemed']);self::assertSame(0,$m['current']['outstanding']);
        self::assertNull($m['current']['net_receipt_minor']);self::assertNull($m['comparison']['roi_percent']);
        self::assertNull($r['unavailable']['customer_acquisition_count']);self::assertFalse($r['coverage']['causal_attribution']);
        self::assertSame([],$service->snapshot($b->host->value,$ob,7)['currencies']);
        foreach([$ob,$cashier] as $bad)$this->deny(fn()=>$service->snapshot($h,$bad,7));
        $url='https://'.$h.'/_dea48/campaigns/7/';$headers=['Authorization'=>'Bearer '.$oa];
        $this->get($url.'json',$headers)->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('currencies.0.previous.outstanding',1)->assertDontSee($d['member'])->assertDontSee($coupon->id)->assertDontSee($a->tenantId->value);
        $this->get($url.'csv',$headers)->assertOk()->assertSee('currencies.0.previous.outstanding,1,integer',false)->assertDontSee($d['member']);
        $this->get($url.'html',$headers)->assertOk()->assertSee('Campaign Performance');
        $this->get($url.'json?tenant_id='.$b->tenantId->value,$headers)->assertForbidden();
        $this->get($url.'json',$headers+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->get($url.'json',$headers+['Cookie'=>'legacy=fixture'])->assertForbidden();
        DB::table('dea_native_receipts')->where('tenant_id',$a->tenantId->value)->where('coupon_id',$coupon->id)->update(['subtotal_minor'=>2501]);
        $this->get($url.'json',$headers)->assertForbidden();
        self::assertSame([],$service->snapshot($b->host->value,$ob,7)['currencies']);
        self::assertSame(1,DB::table('dea_native_receipts')->count());
        self::assertSame(0,DB::table('arcade_coupon_redemptions')->count());
    }
}
