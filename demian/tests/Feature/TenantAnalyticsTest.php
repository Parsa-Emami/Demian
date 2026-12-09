<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseTenantAnalytics;
use App\Infrastructure\Tenancy\NativeSettlement;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantAnalyticsTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized analytics accepted.');} catch (ContextDenied) {}
    }

    public function test_native_records_are_scoped_and_exports_share_one_contract(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $data=$clock->seed($a,$oa);$clock->at=$data['end'];$settle=app(NativeSettlement::class);
        $settle->finalize($a->host->value,$oa,$data['calendar'],$a->branchId->value);
        $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->value('id');
        $settle->redeem($a->host->value,$cashier,$coupon,(string)Str::uuid(),2500,'IRR');
        $other=$clock->seed($b,$ob);$clock->at=$other['end'];
        $settle->finalize($b->host->value,$ob,$other['calendar'],$b->branchId->value);
        $clock->at=$clock->at->modify('+1 day');
        $sessions=app(StaffSessionService::class);
        $oa=$sessions->signIn($a->host->value,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $ob=$sessions->signIn($b->host->value,'fixture.dea21.owner2',F::PASSWORD,$b->ownerMembershipId)->token();
        $cashier=$sessions->signIn($a->host->value,'fixture.cashier3',F::PASSWORD,new \Domain\Tenancy\Staff\MembershipId(F::id(4,3)))->token();
        $service=app(DatabaseTenantAnalytics::class);$host=$a->host->value;
        $this->deny(fn()=>$service->snapshot($host,$oa,7));
        config(['dea-analytics.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true]);
        $this->deny(fn()=>$service->snapshot($host,$oa,7));
        $platform=Scope::platform();$plans=app(DatabaseCommercialPlans::class);
        $plans->publish($platform,'analytics',0,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,'analytics',1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        foreach ([$a,$b] as $p) {
            app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
            $plans->assign($platform,$p->tenantId,(string)Str::uuid(),'analytics',1,0,1);
        }
        $one=$service->snapshot($host,$oa,7);$two=$service->snapshot($b->host->value,$ob,7);
        self::assertSame(1,$one['engagement']['verified_runs']);self::assertSame(1,$two['engagement']['verified_runs']);
        self::assertSame(1,$one['engagement']['active_players']);
        self::assertSame(['native_sealed'=>1,'winner_records'=>1],$one['competitions']);
        self::assertSame([['currency'=>'IRR','issued'=>1,'issued_minor'=>1000]],$one['coupons']);
        self::assertSame([['currency'=>'IRR','receipts'=>1,'gross_minor'=>2500,'discount_minor'=>1000,'net_minor'=>1500]],$one['receipts']);
        self::assertSame([],$two['receipts']);
        self::assertNull($one['coverage']['total_cafe_revenue']);
        $branch=$service->snapshot($host,$oa,7,$a->branchId->value);
        self::assertNull($branch['engagement']);self::assertSame($one['receipts'],$branch['receipts']);
        foreach ([$ob,$cashier] as $bad) $this->deny(fn()=>$service->snapshot($host,$bad,7));
        $this->deny(fn()=>$service->snapshot($host,$oa,7,(string)Str::uuid()));
        $url='https://'.$host.'/_dea43/analytics/7/';$headers=['Authorization'=>'Bearer '.$oa];
        $json=$this->get($url.'json',$headers)->assertOk()->assertHeader('Cache-Control','max-age=0, no-store, private')->assertHeaderMissing('Set-Cookie')->assertJsonPath('engagement.verified_runs',1);
        $json->assertDontSee($data['member'])->assertDontSee($a->tenantId->value)->assertDontSee($coupon);
        $this->get($url.'csv',$headers)->assertOk()->assertHeader('Content-Type','text/csv; charset=UTF-8')->assertSee('receipts.0.net_minor,1500,integer',false)->assertDontSee($coupon);
        $this->get($url.'html',$headers)->assertOk()->assertSee('Analytics');
        $this->get($url.'json?tenant_id='.$b->tenantId->value,$headers)->assertForbidden();
        $this->get($url.'json',$headers+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->get($url.'json',$headers+['Cookie'=>'legacy=fixture'])->assertForbidden();
        self::assertSame(1,DB::table('dea_native_receipts')->count());
        self::assertSame(0,DB::table('arcade_coupon_redemptions')->count());
    }
}
