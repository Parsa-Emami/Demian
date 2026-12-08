<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePaymentWebhooks;
use App\Infrastructure\Tenancy\DatabaseFinancialAcceptance;
use App\Infrastructure\Tenancy\DatabaseSubscriptionLifecycle;
use Domain\Shared\Clock;
use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use App\Infrastructure\Tenancy\DatabasePaymentIntents;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use App\Infrastructure\Tenancy\Payments\DeterministicPaymentProvider;
use App\Infrastructure\Tenancy\Payments\LocalSandboxTransport;
use App\Infrastructure\Tenancy\Payments\SandboxPaymentProvider;
use App\Infrastructure\Tenancy\Payments\SandboxTransport;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantFinancialAcceptanceTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['demian-subscriptions.financial_acceptance_fixture_enabled'=>true,'demian-subscriptions.lifecycle_fixture_enabled'=>true,'dea-payments.fixture_enabled'=>true,'dea-payments.webhook_fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
    }
    private function paymentUuid(): string {return (string)Str::uuid();}
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid payment operation succeeded.');} catch (\DomainException) {}
    }
    private function invoice($p,string $owner,string $code,string $currency): array
    {
        $platform=Scope::platform();$tenant=$p->tenantId;
        app(DatabaseSubscriptions::class)->execute($platform,$tenant,$this->paymentUuid(),'start_trial',0);
        app(DatabaseCommercialPlans::class)->publish($platform,$code,0,$currency,1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
        app(DatabaseBillingLedger::class)->publishRate($platform,$code,1,Feature::ReportsRead,3,2);
        app(DatabaseCommercialPlans::class)->assign($platform,$tenant,$this->paymentUuid(),$code,1,0,1);
        $invoices=app(DatabaseInvoices::class);
        $invoices->publishProfile($platform,$tenant,0,'Fixture issuer','Fixture customer','GB','FIXTURE-TAX',$currency,2000);
        $event=$this->paymentUuid();$journal=$this->paymentUuid();
        app(DatabaseUsageMetering::class)->record($p->host->value,$owner,Feature::ReportsRead,$event,3);
        app(DatabaseBillingLedger::class)->postUsage($platform,$tenant,$journal,$event);
        return $invoices->finalize($platform,$tenant,$this->paymentUuid(),1,[$journal]);
    }

    private function event($tenant,array $doc,string $id,int $sequence,string $eventId): array
    {
        $row=DB::table('dea_payment_intents')->where('tenant_id',$tenant->value)->where('id',$id)->first();
        return ['event_id'=>$eventId,'provider_key'=>$row->provider_key,'amount_minor'=>$doc['total_minor'],'currency'=>$doc['currency'],'sequence'=>$sequence,'status'=>'accepted',
            'reference'=>'sbx_'.hash('sha256','sandbox:v1:'.$row->provider_key.':'.$doc['total_minor'].':'.$doc['currency'])];
    }
    private function raw(array $event): string {return json_encode($event,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);}
    private function send($tenant,string $raw,array $keys,string $kid='current',?string $time=null,?string $sig=null): array
    {
        $time??=(string)app(Clock::class)->now()->getTimestamp();
        $sig??=hash_hmac('sha256','sandbox-v1.'.$kid.'.'.$time.'.'.$raw,$keys[$kid]);
        return app(DatabasePaymentWebhooks::class)->ingest(Scope::platform(),$tenant,$raw,$time,$kid,$sig,$keys);
    }

    public function test_financial_acceptance_exact_currency_totals_credit_and_nonsettlement(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;$sa=Scope::tenant($ta);$sb=Scope::tenant($tb);
        $one=$this->invoice($a,$oa,'financial-eur','EUR');$two=$this->invoice($b,$ob,'financial-jpy','JPY');
        $id=$this->paymentUuid();$payments=app(DatabasePaymentIntents::class);$provider=new SandboxPaymentProvider(new LocalSandboxTransport());
        $first=$payments->submit($p,$ta,$id,$one['id'],$provider);
        self::assertSame($first,$payments->submit($p,$ta,$id,$one['id'],$provider));
        $this->deny(fn()=>$payments->submit($p,$ta,$this->paymentUuid(),$one['id'],$provider));
        $keys=['current'=>random_bytes(32)];$e=$this->event($ta,$one,$id,1,'evt_'.str_repeat('a',32));$raw=$this->raw($e);
        $this->deny(fn()=>$this->send($ta,$raw,$keys,'current',null,str_repeat('0',64)));
        $this->deny(fn()=>$this->send($tb,$raw,$keys));
        self::assertFalse($this->send($ta,$raw,$keys)['duplicate']);self::assertTrue($this->send($ta,$raw,$keys)['duplicate']);
        app(DatabaseSubscriptionLifecycle::class)->execute($p,$ta,$this->paymentUuid(),'activate',0,1,1);
        $audit=app(DatabaseFinancialAcceptance::class);
        config(['demian-subscriptions.financial_acceptance_fixture_enabled'=>false]);$this->deny(fn()=>$audit->inspect($sa,$ta));
        config(['demian-subscriptions.financial_acceptance_fixture_enabled'=>true]);
        $this->deny(fn()=>$audit->inspect($sb,$ta));
        $before=$audit->inspect($sa,$ta);$foreign=$audit->inspect($sb,$tb);
        self::assertSame(['EUR'],array_keys($before['currency_totals']));self::assertSame(['JPY'],array_keys($foreign['currency_totals']));
        $v=$before['currency_totals']['EUR'];self::assertSame(5,$v['gross_minor']);self::assertSame(5,$v['debit_minor']);self::assertSame(5,$v['credit_minor']);
        self::assertSame(6,$v['invoiced_total_minor']);self::assertSame(6,$v['intent_accepted_minor']);self::assertSame(1,$before['outbox_pending']);
        self::assertSame(1,$before['lifecycle_revision']);self::assertNull($before['settled_minor']);self::assertFalse($before['phase_accepted']);
        self::assertSame($before,$audit->inspect($sa,$ta));
        $credit=$this->paymentUuid();$invoices=app(DatabaseInvoices::class);
        $note=$invoices->credit($p,$ta,$credit,$one['id']);self::assertSame($note,$invoices->credit($p,$ta,$credit,$one['id']));
        $this->deny(fn()=>$invoices->credit($p,$ta,$this->paymentUuid(),$one['id']));
        $after=$audit->inspect($sa,$ta);$v=$after['currency_totals']['EUR'];
        self::assertSame(5,$v['reversed_minor']);self::assertSame(0,$v['net_minor']);self::assertSame(6,$v['credited_total_minor']);
        self::assertSame(10,$v['debit_minor']);self::assertSame(10,$v['credit_minor']);
        self::assertContains('accepted_intent_requires_refund_reconciliation',$after['open_items']);
        self::assertFalse($after['production_authorized']);self::assertFalse($after['external_provider_verified']);
        self::assertSame($foreign,$audit->inspect($sb,$tb));self::assertSame(1,DB::table('dea_payment_intents')->count());
    }

    public function test_platform_revenue_separates_posting_and_document_periods_and_denies_tenant_tokens(): void
    {
        $clock=\Tests\Support\NativeSettlementFixture::enable();$this->enable();
        $accounts=[];$p=Scope::platform();
        for($i=1;$i<=3;$i++){
            [$tenant,$owner]=F::tenant($i);$doc=$this->invoice($tenant,$owner,'revenue-eur-'.$i,'EUR');
            app(DatabaseSubscriptionLifecycle::class)->execute($p,$tenant->tenantId,$this->paymentUuid(),'activate',0,1,1);
            $accounts[]=[$tenant,$doc,$owner];
        }
        $clock->at=new \DateTimeImmutable('2026-12-08T12:00:00Z');
        foreach($accounts as [$tenant,$doc])app(DatabaseInvoices::class)->credit($p,$tenant->tenantId,$this->paymentUuid(),$doc['id']);
        $clock->at=new \DateTimeImmutable('2026-12-15T12:00:00Z');
        $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);self::assertNotFalse($key);
        $password='Fixture-only-platform-revenue-passphrase-2026';
        app(\App\Infrastructure\Tenancy\Platform\OperatorBootstrap::class)->create($p,new \App\Application\Tenancy\Platform\OperatorId(F::id(6,9)),'fixture.revenue',$password,openssl_pkey_get_details($key)['key']);
        $platform=app(\App\Infrastructure\Tenancy\Platform\DatabasePlatformControl::class);$session=$platform->signIn('fixture.revenue',$password)->token();
        $this->deny(fn()=>$platform->revenueAnalytics($session,7));
        config(['dea-saas-revenue.fixture_enabled'=>true,'dea-saas-revenue.platform_host'=>'platform.example.test']);
        $owner=app(\App\Application\Tenancy\StaffSessionService::class)->signIn($accounts[0][0]->host->value,'fixture.dea21.owner1',F::PASSWORD,$accounts[0][0]->ownerMembershipId)->token();
        $this->deny(fn()=>$platform->revenueAnalytics($owner,7));
        $report=$platform->revenueAnalytics($session,7);$r=$report['metrics']['currencies'][0];
        self::assertSame('observed_partial',$report['status']);self::assertSame('EUR',$r['currency']);
        self::assertSame(3,$report['metrics']['account_states']['active']);self::assertSame(3000,$r['contracted_monthly_equivalent_minor']);self::assertSame(36000,$r['contracted_annualized_plan_minor']);
        self::assertSame(15,$r['previous']['net_posted_usage_minor']);self::assertSame(-15,$r['current']['net_posted_usage_minor']);
        self::assertSame(18,$r['previous']['net_document_total_minor']);self::assertSame(-18,$r['current']['net_document_total_minor']);
        self::assertNull($report['unavailable']['mrr_minor']);self::assertNull($report['unavailable']['subscription_churn_percent']);self::assertFalse($report['coverage']['payment_settlement_verified']);
        $url='https://platform.example.test/_dea50/revenue/7/';$headers=['Authorization'=>'Bearer '.$session];
        $this->get($url.'json',$headers)->assertOk()->assertHeaderMissing('Set-Cookie')->assertJsonPath('metrics.currencies.0.current.net_posted_usage_minor',-15)->assertDontSee($accounts[0][0]->tenantId->value)->assertDontSee('Fixture customer');
        $this->get($url.'csv',$headers)->assertOk()->assertSee('metrics.currencies.0.current.net_posted_usage_minor,-15,integer',false);
        $this->get($url.'html',$headers)->assertOk()->assertSee('SaaS Revenue Evidence');
        $this->get($url.'json?tenant_id='.$accounts[0][0]->tenantId->value,$headers)->assertForbidden();
        $this->get($url.'json',['Authorization'=>'Bearer '.$owner])->assertForbidden();
        $this->get('https://'.$accounts[0][0]->host->value.'/_dea50/revenue/7/json',$headers)->assertForbidden();
        self::assertSame(4,DB::table('dea_platform_audit')->where('action','analytics.saas-revenue.read')->count());
        DB::table('dea_ledger_lines')->where('tenant_id',$accounts[0][0]->tenantId->value)->where('line_no',1)->update(['amount_minor'=>4]);
        $this->get($url.'json',$headers)->assertForbidden();
        $platform->signOut($session);$this->deny(fn()=>$platform->revenueAnalytics($session,7));
    }

    public function test_financial_acceptance_rejects_drift_and_missing_outbox(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$t=$a->tenantId;$p=Scope::platform();$scope=Scope::tenant($t);
        $doc=$this->invoice($a,$owner,'financial-drift','EUR');$id=$this->paymentUuid();
        app(DatabasePaymentIntents::class)->submit($p,$t,$id,$doc['id'],new SandboxPaymentProvider(new LocalSandboxTransport()));
        $keys=['current'=>random_bytes(32)];$event=$this->event($t,$doc,$id,1,'evt_'.str_repeat('b',32));
        $this->send($t,$this->raw($event),$keys);$audit=app(DatabaseFinancialAcceptance::class);
        self::assertTrue($audit->inspect($scope,$t)['integrity_passed']);
        DB::table('dea_ledger_lines')->where('tenant_id',$t->value)->where('line_no',1)->update(['amount_minor'=>4]);
        $this->deny(fn()=>$audit->inspect($scope,$t));
        DB::table('dea_ledger_lines')->where('tenant_id',$t->value)->where('line_no',1)->update(['amount_minor'=>5]);
        DB::table('dea_invoice_sequences')->where('tenant_id',$t->value)->update(['last_number'=>2]);
        $this->deny(fn()=>$audit->inspect($scope,$t));
        DB::table('dea_invoice_sequences')->where('tenant_id',$t->value)->update(['last_number'=>1]);
        DB::table('dea_payment_webhook_outbox')->where('tenant_id',$t->value)->delete();
        $this->deny(fn()=>$audit->inspect($scope,$t));
        self::assertSame(1,DB::table('dea_payment_intents')->count());self::assertSame(1,DB::table('dea_invoices')->count());
    }
}
