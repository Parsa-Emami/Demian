<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseTenantCustomerValue;
use App\Infrastructure\Tenancy\NativeSettlement;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantCustomerValueTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized customer value report accepted.');}
        catch(ContextDenied $e){self::assertInstanceOf(ContextDenied::class,$e);}
    }

    public function test_native_financial_evidence_is_validated_and_scoped_before_export(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $h=$a->host->value;$s=app(NativeSettlement::class);
        $first=$clock->seed($a,$oa,5000);
        for($i=1;$i<5;$i++)$clock->seed($a,$oa,5000,$first['calendar']);
        $clock->at=$first['end'];
        self::assertSame(5,$s->finalize($h,$oa,$first['calendar'],$a->branchId->value)['winner_count']);
        $coupons=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->get();
        foreach($coupons as $coupon){
            $request=(string)Str::uuid();
            $s->redeem($h,$cashier,$coupon->id,$request,2500,'IRR');
            self::assertTrue($s->redeem($h,$cashier,$coupon->id,$request,2500,'IRR')['replay']);
        }
        $clock->at=$clock->at->modify('+1 day');
        $sessions=app(StaffSessionService::class);
        $oa=$sessions->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $ob=$sessions->signIn($b->host->value,'fixture.dea21.owner2',F::PASSWORD,$b->ownerMembershipId)->token();
        $cashier=$sessions->signIn($h,'fixture.cashier3',F::PASSWORD,new \Domain\Tenancy\Staff\MembershipId(F::id(4,3)))->token();
        $service=app(DatabaseTenantCustomerValue::class);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        config(['dea-customer-value.fixture_enabled'=>true,'dea-analytics.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true]);
        $this->deny(fn()=>$service->snapshot($h,$oa,7));
        $platform=Scope::platform();$plans=app(DatabaseCommercialPlans::class);
        $plans->publish($platform,'customer-value',0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,'customer-value',1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        foreach([$a,$b] as $p){
            app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
            $plans->assign($platform,$p->tenantId,(string)Str::uuid(),'customer-value',1,0,1);
        }
        $r=$service->snapshot($h,$oa,7);$v=$r['currencies'][0];
        self::assertSame('observed_partial',$r['status']);self::assertSame(5,$v['redeeming_members']);self::assertSame(5,$v['receipt_count']);
        self::assertSame(12500,$v['gross_receipt_minor']);self::assertSame(5000,$v['coupon_discount_minor']);self::assertSame(7500,$v['net_receipt_minor']);
        self::assertSame(1500,$v['average_net_order_minor']);self::assertSame(1500,$v['observed_net_value_per_redeemer_minor']);
        self::assertNull($v['repeat_rate_percent']);self::assertNull($r['unavailable']['customer_lifetime_value_minor']);
        self::assertFalse($r['coverage']['external_payment_verified']);
        self::assertSame([],$service->snapshot($b->host->value,$ob,7)['currencies']);
        foreach([$ob,$cashier] as $bad)$this->deny(fn()=>$service->snapshot($h,$bad,7));
        $url='https://'.$h.'/_dea47/customer-value/7/';$headers=['Authorization'=>'Bearer '.$oa];
        $response=$this->get($url.'json',$headers)->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('currencies.0.net_receipt_minor',7500);
        $response->assertDontSee($a->tenantId->value)->assertDontSee($first['member'])->assertDontSee($coupons[0]->id);
        $this->get($url.'csv',$headers)->assertOk()->assertSee('currencies.0.net_receipt_minor,7500,integer',false)->assertDontSee($first['member']);
        $this->get($url.'html',$headers)->assertOk()->assertSee('Customer Value');
        $this->get($url.'json?tenant_id='.$b->tenantId->value,$headers)->assertForbidden();
        $this->get($url.'json',$headers+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->get($url.'json',$headers+['Cookie'=>'legacy=fixture'])->assertForbidden();
        DB::table('dea_native_receipts')->where('tenant_id',$a->tenantId->value)->where('coupon_id',$coupons[0]->id)->update(['subtotal_minor'=>2501]);
        $this->get($url.'json',$headers)->assertForbidden();
        self::assertSame([],$service->snapshot($b->host->value,$ob,7)['currencies']);
        self::assertSame(5,DB::table('dea_native_receipts')->count());
        self::assertSame(0,DB::table('arcade_coupon_redemptions')->count());
    }
}
