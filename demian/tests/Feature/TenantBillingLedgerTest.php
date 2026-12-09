<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantBillingLedgerTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true]);
    }
    private function fixture($p,string $code,string $currency): void
    {
        $platform=Scope::platform();
        app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,$currency,1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        app(DatabaseBillingLedger::class)->publishRate($platform,$code,1,Feature::ReportsRead,3,2);
        app(DatabaseCommercialPlans::class)->assign($platform,$p->tenantId,(string)Str::uuid(),$code,1,0,1);
    }
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid ledger operation succeeded.');} catch (DomainException) {}
    }

    public function test_posting_reversal_replay_and_separate_currencies(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;$sa=Scope::tenant($ta);$sb=Scope::tenant($tb);$feature=Feature::ReportsRead;
        $ledger=app(DatabaseBillingLedger::class);$usage=app(DatabaseUsageMetering::class);
        $event=(string)Str::uuid();$request=(string)Str::uuid();
        $this->deny(fn()=>$ledger->postUsage($p,$ta,$request,$event));
        $this->enable();$this->fixture($a,'starter','EUR');$this->fixture($b,'other','JPY');
        $this->deny(fn()=>$ledger->postUsage($p,$ta,$request,$event));
        $this->deny(fn()=>$ledger->publishRate($p,'starter',1,$feature,4,1));
        $usage->record($a->host->value,$oa,$feature,$event,3);
        $usage->record($b->host->value,$ob,$feature,$event,2);
        $pending=$ledger->reconcile($sa,$ta,1,1,$feature);
        self::assertSame(1,$pending['unposted_events']);
        $this->deny(fn()=>$ledger->postUsage($sa,$ta,$request,$event));
        $one=$ledger->postUsage($p,$ta,$request,$event);
        self::assertSame(5,$one['amount_minor']);self::assertSame('EUR',$one['currency']);
        self::assertSame($one,$ledger->postUsage($p,$ta,$request,$event));
        self::assertSame($one,$ledger->read($sa,$ta,$request));
        $this->deny(fn()=>$ledger->postUsage($p,$ta,(string)Str::uuid(),$event));
        $this->deny(fn()=>$ledger->read($sb,$ta,$request));
        $two=$ledger->postUsage($p,$tb,$request,$event);
        self::assertSame('JPY',$two['currency']);self::assertSame(3,$two['amount_minor']);
        $reverse=(string)Str::uuid();$r=$ledger->reverse($p,$ta,$reverse,$request);
        self::assertSame(5,$r['amount_minor']);self::assertSame('credit',$r['lines'][0]['side']);
        self::assertSame($r,$ledger->reverse($p,$ta,$reverse,$request));
        $this->deny(fn()=>$ledger->reverse($p,$ta,(string)Str::uuid(),$request));
        $this->deny(fn()=>$ledger->reverse($p,$ta,(string)Str::uuid(),$reverse));
        $this->deny(fn()=>$ledger->reverse($p,$ta,$request,$request));
        self::assertSame($one,$ledger->read($sa,$ta,$request));
        $totals=$ledger->reconcile($sa,$ta,1,1,$feature);
        self::assertSame(5,$totals['gross_minor']);self::assertSame(5,$totals['reversed_minor']);self::assertSame(0,$totals['net_minor']);
        self::assertSame(3,$ledger->reconcile($sb,$tb,1,1,$feature)['net_minor']);
        self::assertSame(3,DB::table('dea_ledger_journals')->count());
        self::assertSame(6,DB::table('dea_ledger_lines')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
    }

    public function test_historical_rates_and_corruption_fail_closed(): void
    {
        [$a,$oa]=F::tenant(1);$this->enable();$this->fixture($a,'starter','EUR');
        $p=Scope::platform();$t=$a->tenantId;$s=Scope::tenant($t);$f=Feature::ReportsRead;
        $ledger=app(DatabaseBillingLedger::class);$usage=app(DatabaseUsageMetering::class);$plans=app(DatabaseCommercialPlans::class);
        $event=(string)Str::uuid();$usage->record($a->host->value,$oa,$f,$event,3);
        $plans->publish($p,'starter',1,'EUR',2000,'month');
        $ledger->publishRate($p,'starter',2,$f,9,1);
        $request=(string)Str::uuid();$j=$ledger->postUsage($p,$t,$request,$event);
        self::assertSame(5,$j['amount_minor']);
        DB::table('dea_ledger_lines')->where('tenant_id',$t->value)->where('journal_id',$request)->where('line_no',2)->update(['amount_minor'=>4]);
        $this->deny(fn()=>$ledger->read($s,$t,$request));
        $this->deny(fn()=>$ledger->reverse($p,$t,(string)Str::uuid(),$request));
        $this->deny(fn()=>$ledger->reconcile($s,$t,1,1,$f));
        self::assertSame(1,DB::table('dea_ledger_journals')->count());
        self::assertSame(2,DB::table('dea_ledger_lines')->count());
    }

    public function test_source_drift_blocks_replay_and_reversal_without_destroying_history(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$this->fixture($a,'starter','EUR');
        $p=Scope::platform();$t=$a->tenantId;$scope=Scope::tenant($t);$feature=Feature::ReportsRead;
        $ledger=app(DatabaseBillingLedger::class);$event=(string)Str::uuid();$id=(string)Str::uuid();
        app(DatabaseUsageMetering::class)->record($a->host->value,$owner,$feature,$event,3);
        $original=$ledger->postUsage($p,$t,$id,$event);
        DB::table('dea_usage_buckets')->where('tenant_id',$t->value)->update(['units'=>4]);
        $this->deny(fn()=>$ledger->postUsage($p,$t,$id,$event));
        $this->deny(fn()=>$ledger->reverse($p,$t,(string)Str::uuid(),$id));
        $this->deny(fn()=>$ledger->reconcile($scope,$t,1,1,$feature));
        self::assertSame($original,$ledger->read($scope,$t,$id));
        self::assertSame(1,DB::table('dea_ledger_journals')->where('tenant_id',$t->value)->count());
        self::assertSame(2,DB::table('dea_ledger_lines')->where('tenant_id',$t->value)->count());
    }
}
