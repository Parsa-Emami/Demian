<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use App\Infrastructure\Tenancy\NativeSettlement;
use App\Infrastructure\Tenancy\OperationalCertification;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class OperationalCertificationTest extends TestCase
{
    use RefreshDatabase;
    private function rejectCertification(callable $fn): void
    {
        try {$fn();self::fail('Invalid certification succeeded.');} catch (\DomainException) {}
    }
    private function enableCertification(): void
    {
        config(['dea-operational-certification.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
    }
    private function financialFixture($p,string $owner,string $code,string $currency): array
    {
        $platform=Scope::platform();$tenant=$p->tenantId;
        app(DatabaseSubscriptions::class)->execute($platform,$tenant,(string)Str::uuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,$currency,1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        app(DatabaseBillingLedger::class)->publishRate($platform,$code,1,Feature::ReportsRead,3,2);
        app(DatabaseCommercialPlans::class)->assign($platform,$tenant,(string)Str::uuid(),$code,1,0,1);
        $invoices=app(DatabaseInvoices::class);
        $invoices->publishProfile($platform,$tenant,0,'Fixture issuer','Fixture customer','GB','FIXTURE-TAX',$currency,2000);
        $event=(string)Str::uuid();$journal=(string)Str::uuid();$doc=(string)Str::uuid();
        app(DatabaseUsageMetering::class)->record($p->host->value,$owner,Feature::ReportsRead,$event,3);
        app(DatabaseBillingLedger::class)->postUsage($platform,$tenant,$journal,$event);
        $invoices->finalize($platform,$tenant,$doc,1,[$journal]);
        return [$journal,$doc];
    }
    public function test_combined_certification_preserves_currency_and_tenant_boundaries_and_detects_drift(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        // Seal and redeem before enabling subscription gating; this is a fixture
        // for inspection of previously issued rewards, not an entitlement bypass.
        $data=$clock->seed($a,$oa);$clock->at=$data['end'];
        $settlement=app(NativeSettlement::class);
        $settlement->finalize($a->host->value,$oa,$data['calendar'],$a->branchId->value);
        $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->value('id');
        $settlement->redeem($a->host->value,$cashier,$coupon,(string)Str::uuid(),2000,'IRR');
        $cert=app(OperationalCertification::class);
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$oa));
        $this->enableCertification();
        [$j,$doc]=$this->financialFixture($a,$oa,'cert-eur','EUR');
        $this->financialFixture($b,$ob,'cert-jpy','JPY');
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$ob));
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$cashier));
        $report=$cert->inspect($a->host->value,$oa);
        self::assertSame(['EUR'],array_keys($report['usage_by_currency']));
        self::assertSame('5',$report['usage_by_currency']['EUR']['gross_minor']);
        self::assertSame('6',$report['invoices_by_currency']['EUR']['issued_total_minor']);
        self::assertSame('1000',$report['rewards_by_currency']['IRR']['redeemed_minor']);
        self::assertSame(['JPY'],array_keys($cert->inspect($b->host->value,$ob)['usage_by_currency']));
        self::assertFalse($report['production_authorized']);
        self::assertTrue($report['financial_items_closed']);
        self::assertSame(1,$report['coverage']['usage_events']);
        self::assertSame(2,$report['coverage']['ledger_lines']);
        self::assertSame(1,$report['coverage']['invoice_lines']);
        self::assertSame(1,$report['coverage']['sealed_calendars']);
        self::assertSame(1,$report['coverage']['receipts']);
        self::assertSame($report['coverage']['winners'],$report['coverage']['coupons']);
        self::assertSame($report,$cert->inspect($a->host->value,$oa));
        $platform=Scope::platform();$tenant=$a->tenantId;
        app(DatabaseBillingLedger::class)->reverse($platform,$tenant,(string)Str::uuid(),$j);
        $pending=$cert->inspect($a->host->value,$oa);
        self::assertSame(1,$pending['open_items']['uncredited_reversals']);
        self::assertFalse($pending['financial_items_closed']);
        app(DatabaseInvoices::class)->credit($platform,$tenant,(string)Str::uuid(),$doc);
        $report=$cert->inspect($a->host->value,$oa);
        self::assertSame('0',$report['usage_by_currency']['EUR']['net_minor']);
        self::assertSame('6',$report['invoices_by_currency']['EUR']['credited_total_minor']);
        self::assertSame(['unposted_usage_events'=>0,'unlinked_journals'=>0,'uncredited_reversals'=>0],$report['open_items']);
        self::assertTrue($report['financial_items_closed']);
        self::assertSame(4,$report['coverage']['ledger_lines']);
        self::assertSame(2,$report['coverage']['invoice_lines']);
        // A sealed calendar must be covered by exactly one validated settlement.
        // Temporarily change its state; the certification must not silently accept it.
        DB::table('dea_native_calendars')->where('tenant_id',$tenant->value)->where('id',$data['calendar'])->update(['state'=>'open']);
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$oa));
        DB::table('dea_native_calendars')->where('tenant_id',$tenant->value)->where('id',$data['calendar'])->update(['state'=>'sealed']);
        self::assertTrue($cert->inspect($a->host->value,$oa)['financial_items_closed']);
        DB::table('dea_invoice_sequences')->where('tenant_id',$tenant->value)->update(['last_number'=>9]);
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$oa));
        DB::table('dea_invoice_sequences')->where('tenant_id',$tenant->value)->update(['last_number'=>2]);
        DB::table('dea_ledger_lines')->where('tenant_id',$tenant->value)->where('journal_id',$j)->where('line_no',2)->update(['amount_minor'=>4]);
        $this->rejectCertification(fn()=>$cert->inspect($a->host->value,$oa));
        self::assertSame(3,DB::table('dea_invoices')->count());
        self::assertSame(1,DB::table('dea_native_receipts')->count());
    }
}
