<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseInvoices;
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

final class TenantInvoicesTest extends TestCase
{
    use RefreshDatabase;

    private function enable(): void
    {
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
    }
    private function fixture($p,string $code,string $currency): void
    {
        $platform=Scope::platform();
        app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,$currency,1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        app(DatabaseBillingLedger::class)->publishRate($platform,$code,1,Feature::ReportsRead,3,2);
        app(DatabaseCommercialPlans::class)->assign($platform,$p->tenantId,(string)Str::uuid(),$code,1,0,1);
        app(DatabaseInvoices::class)->publishProfile($platform,$p->tenantId,0,'Fixture issuer','Fixture customer','GB','FIXTURE-TAX',$currency,2000);
    }
    private function charge($p,string $owner,int $units): string
    {
        $event=(string)Str::uuid();$id=(string)Str::uuid();
        app(DatabaseUsageMetering::class)->record($p->host->value,$owner,Feature::ReportsRead,$event,$units);
        app(DatabaseBillingLedger::class)->postUsage(Scope::platform(),$p->tenantId,$id,$event);
        return $id;
    }
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid invoice operation succeeded.');} catch (DomainException) {}
    }

    public function test_finalized_history_full_credit_and_tenant_currency_isolation(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;$sa=Scope::tenant($ta);$sb=Scope::tenant($tb);
        $s=app(DatabaseInvoices::class);$id=(string)Str::uuid();
        $this->deny(fn()=>$s->publishProfile($p,$ta,0,'Issuer','Customer','GB','REF','EUR',2000));
        $this->enable();$this->fixture($a,'starter','EUR');$this->fixture($b,'other','JPY');
        $j1=$this->charge($a,$oa,3);$j2=$this->charge($a,$oa,2);$foreign=$this->charge($b,$ob,2);
        $this->deny(fn()=>$s->finalize($sa,$ta,$id,1,[$j1]));
        $this->deny(fn()=>$s->finalize($p,$ta,$id,1,[$j1,$foreign]));
        $this->deny(fn()=>$s->finalize($p,$ta,$id,1,[$j1,$j1]));
        $this->deny(fn()=>$s->finalize($p,$ta,$id,2,[$j1]));
        self::assertSame(0,DB::table('dea_invoices')->count());
        $one=$s->finalize($p,$ta,$id,1,[$j1,$j2]);
        self::assertSame(1,$one['number']);self::assertSame(8,$one['net_minor']);self::assertSame(2,$one['tax_minor']);self::assertSame(10,$one['total_minor']);
        self::assertSame($one,$s->finalize($p,$ta,$id,1,[$j2,$j1]));
        $this->deny(fn()=>$s->finalize($p,$ta,(string)Str::uuid(),1,[$j1]));
        $this->deny(fn()=>$s->finalize($p,$ta,$id,1,[$j2]));
        $this->deny(fn()=>$s->read($sb,$ta,$id));
        $other=$s->finalize($p,$tb,$id,1,[$foreign]);
        self::assertSame(1,$other['number']);self::assertSame('JPY',$other['currency']);
        $s->publishProfile($p,$ta,1,'New issuer','New customer','GB','NEW-REF','EUR',0);
        self::assertSame($one,$s->read($sa,$ta,$id));
        $creditId=(string)Str::uuid();$credit=$s->credit($p,$ta,$creditId,$id);
        self::assertSame(2,$credit['number']);self::assertSame('credit_note',$credit['kind']);
        self::assertSame(10,$credit['total_minor']);self::assertSame($one['profile'],$credit['profile']);
        self::assertSame($credit,$s->credit($p,$ta,$creditId,$id));
        $this->deny(fn()=>$s->credit($p,$ta,(string)Str::uuid(),$id));
        $this->deny(fn()=>$s->credit($p,$ta,(string)Str::uuid(),$creditId));
        self::assertSame($one,$s->read($sa,$ta,$id));
        self::assertSame(['currency'=>'EUR','invoice_minor'=>10,'credited_minor'=>10,'net_minor'=>0,'uncredited_reversals'=>0,'status'=>'credited'],$s->reconcile($sa,$ta,$id));
        self::assertSame(3,DB::table('dea_invoices')->count());
        self::assertSame(5,DB::table('dea_invoice_lines')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
    }

    public function test_existing_reversal_adoption_and_tampering_fail_closed(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$this->fixture($a,'starter','EUR');
        $p=Scope::platform();$t=$a->tenantId;$scope=Scope::tenant($t);$s=app(DatabaseInvoices::class);$ledger=app(DatabaseBillingLedger::class);
        $j=$this->charge($a,$owner,3);$id=(string)Str::uuid();
        $s->finalize($p,$t,$id,1,[$j]);
        $rev=(string)Str::uuid();$ledger->reverse($p,$t,$rev,$j);
        self::assertSame('correction_required',$s->reconcile($scope,$t,$id)['status']);
        $note=$s->credit($p,$t,(string)Str::uuid(),$id);
        self::assertSame($rev,$note['lines'][0]['journal_id']);
        self::assertSame(2,DB::table('dea_ledger_journals')->count());
        DB::table('dea_invoice_lines')->where('tenant_id',$t->value)->where('invoice_id',$id)->update(['tax_minor'=>0]);
        $this->deny(fn()=>$s->read($scope,$t,$id));
        $this->deny(fn()=>$s->read($scope,$t,$note['id']));
        $this->deny(fn()=>$s->reconcile($scope,$t,$id));
        self::assertSame(2,DB::table('dea_invoices')->count());
    }

    public function test_credit_adoption_rejects_source_drift_and_invalid_reversal(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$this->fixture($a,'starter','EUR');
        $p=Scope::platform();$t=$a->tenantId;$scope=Scope::tenant($t);
        $s=app(DatabaseInvoices::class);$ledger=app(DatabaseBillingLedger::class);
        $j=$this->charge($a,$owner,3);$id=(string)Str::uuid();
        $original=$s->finalize($p,$t,$id,1,[$j]);
        $rev=(string)Str::uuid();$ledger->reverse($p,$t,$rev,$j);
        DB::table('dea_usage_buckets')->where('tenant_id',$t->value)->update(['units'=>4]);
        $this->deny(fn()=>$s->credit($p,$t,(string)Str::uuid(),$id));
        self::assertSame($original,$s->read($scope,$t,$id));
        DB::table('dea_usage_buckets')->where('tenant_id',$t->value)->update(['units'=>3]);
        DB::table('dea_ledger_lines')->where('tenant_id',$t->value)->where('journal_id',$rev)->where('line_no',2)->update(['amount_minor'=>4]);
        $this->deny(fn()=>$s->reconcile($scope,$t,$id));
        $this->deny(fn()=>$s->credit($p,$t,(string)Str::uuid(),$id));
        self::assertSame(1,DB::table('dea_invoices')->where('tenant_id',$t->value)->count());
        self::assertSame(1,(int)DB::table('dea_invoice_sequences')->where('tenant_id',$t->value)->value('last_number'));
    }
}
