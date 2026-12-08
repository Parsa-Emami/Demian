<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\Payments\PaymentRequest;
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

final class TenantPaymentIntentsTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['dea-payments.fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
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
    public function test_default_off_scope_currency_and_immutable_invoice_retry(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;$sa=Scope::tenant($ta);$sb=Scope::tenant($tb);
        $one=$this->invoice($a,$oa,'payment-eur','EUR');$two=$this->invoice($b,$ob,'payment-jpy','JPY');
        $service=app(DatabasePaymentIntents::class);$fake=new DeterministicPaymentProvider();$sandbox=new SandboxPaymentProvider(new LocalSandboxTransport());
        $id=$this->paymentUuid();
        config(['dea-payments.fixture_enabled'=>false]);$this->deny(fn()=>$service->submit($p,$ta,$id,$one['id'],$fake));
        config(['dea-payments.fixture_enabled'=>true]);
        $this->deny(fn()=>$service->submit($sa,$ta,$id,$one['id'],$fake));
        $this->deny(fn()=>$service->submit($p,$ta,$id,$two['id'],$fake));
        $first=$service->submit($p,$ta,$id,$one['id'],$fake);
        self::assertSame('accepted',$first['state']);self::assertSame('EUR',$first['currency']);self::assertSame(6,$first['amount_minor']);
        self::assertFalse($first['settled']);self::assertFalse($first['production_authorized']);self::assertSame(1,$first['attempts']);
        self::assertSame($first,$service->submit($p,$ta,$id,$one['id'],$fake));
        self::assertSame($first,$service->read($sa,$ta,$id));
        $this->deny(fn()=>$service->submit($p,$ta,$id,$one['id'],$sandbox));
        $this->deny(fn()=>$service->submit($p,$ta,$this->paymentUuid(),$one['id'],$fake));
        $this->deny(fn()=>$service->read($sb,$ta,$id));self::assertNull($service->read($sb,$tb,$id));
        $second=$service->submit($p,$tb,$id,$two['id'],$sandbox);
        self::assertSame('JPY',$second['currency']);self::assertNotSame($first['reference_digest'],$second['reference_digest']);
        self::assertSame($one,app(DatabaseInvoices::class)->read($sa,$ta,$one['id']));
        self::assertSame(2,DB::table('dea_payment_intents')->count());self::assertSame(2,DB::table('dea_ledger_journals')->count());
        self::assertSame(0,DB::table('dea_native_receipts')->count());
        DB::table('dea_payment_intents')->where('tenant_id',$ta->value)->where('id',$id)->update(['amount_minor'=>7]);
        $this->deny(fn()=>$service->read($sa,$ta,$id));
    }

    public function test_timeout_after_simulated_acceptance_reuses_key_without_leaking_errors(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$doc=$this->invoice($a,$owner,'payment-retry','EUR');
        $transport=new class implements SandboxTransport {
            public array $requests=[];public ?array $receipt=null;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {
                $this->requests[]=[$request->key,$request->amountMinor,$request->currency,$timeoutMilliseconds];
                $this->receipt??=(new LocalSandboxTransport())->send($request,$timeoutMilliseconds);
                if (count($this->requests)===1) throw new \RuntimeException('fixture-private-provider-token');
                return $this->receipt;
            }
        };
        $s=app(DatabasePaymentIntents::class);$p=Scope::platform();$t=$a->tenantId;$id=$this->paymentUuid();$provider=new SandboxPaymentProvider($transport);
        $first=$s->submit($p,$t,$id,$doc['id'],$provider);
        self::assertSame('unknown',$first['state']);self::assertTrue($first['retry_available']);self::assertNull($first['reference_digest']);
        self::assertSame($first,$s->read(Scope::tenant($t),$t,$id));
        $second=$s->submit($p,$t,$id,$doc['id'],$provider);
        self::assertSame('accepted',$second['state']);self::assertSame(2,$second['attempts']);
        self::assertSame($transport->requests[0],$transport->requests[1]);self::assertSame(2000,$transport->requests[0][3]);
        self::assertSame($second,$s->submit($p,$t,$id,$doc['id'],$provider));self::assertCount(2,$transport->requests);
        self::assertStringNotContainsString('fixture-private-provider-token',json_encode(DB::table('dea_payment_intents')->get(),JSON_THROW_ON_ERROR));
        self::assertStringNotContainsString($transport->receipt['reference'],json_encode($second,JSON_THROW_ON_ERROR));
    }

    public function test_provider_mismatch_is_quarantined_and_timeouts_are_bounded(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $one=$this->invoice($a,$oa,'payment-mismatch','EUR');$two=$this->invoice($b,$ob,'payment-exhausted','JPY');
        $bad=new class implements SandboxTransport {
            public int $calls=0;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {
                $this->calls++;$response=(new LocalSandboxTransport())->send($request,$timeoutMilliseconds);$response['currency']='USD';return $response;
            }
        };
        $down=new class implements SandboxTransport {
            public int $calls=0;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {$this->calls++;throw new \RuntimeException('fixture-private-error');}
        };
        $p=Scope::platform();$s=app(DatabasePaymentIntents::class);$id=$this->paymentUuid();$other=$this->paymentUuid();
        $provider=new SandboxPaymentProvider($bad);$timeout=new SandboxPaymentProvider($down);
        $r=$s->submit($p,$a->tenantId,$id,$one['id'],$provider);
        self::assertSame('quarantined',$r['state']);self::assertFalse($r['retry_available']);self::assertNull($r['reference_digest']);
        self::assertSame($r,$s->submit($p,$a->tenantId,$id,$one['id'],$provider));self::assertSame(1,$bad->calls);
        for($i=1;$i<=4;$i++) $last=$s->submit($p,$b->tenantId,$other,$two['id'],$timeout);
        self::assertSame('unknown',$last['state']);self::assertSame(3,$last['attempts']);self::assertFalse($last['retry_available']);self::assertSame(3,$down->calls);
        $this->deny(fn()=>$s->submit($p,$b->tenantId,$this->paymentUuid(),$two['id'],$timeout));
        self::assertSame(2,DB::table('dea_invoices')->count());self::assertSame(2,DB::table('dea_ledger_journals')->count());
    }

    public function test_stale_provider_result_cannot_overwrite_newer_attempt(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$doc=$this->invoice($a,$owner,'payment-fenced','EUR');
        $s=app(DatabasePaymentIntents::class);$p=Scope::platform();$t=$a->tenantId;$id=$this->paymentUuid();
        $transport=new class implements SandboxTransport {
            public int $calls=0;
            public ?\Closure $interleave=null;
            public ?array $later=null;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {
                $this->calls++;$response=(new LocalSandboxTransport())->send($request,$timeoutMilliseconds);
                if ($this->calls===1) {
                    $this->later=($this->interleave)();
                    $response['status']='rejected'; // obsolete response
                }
                return $response;
            }
        };
        $provider=new SandboxPaymentProvider($transport);
        $transport->interleave=fn()=>$s->submit($p,$t,$id,$doc['id'],$provider);
        $result=$s->submit($p,$t,$id,$doc['id'],$provider);
        self::assertSame(2,$transport->calls);self::assertSame(2,$result['attempts']);
        self::assertSame('accepted',$result['state']);self::assertSame($transport->later,$result);
        self::assertSame($result,$s->read(Scope::tenant($t),$t,$id));
        self::assertSame(1,DB::table('dea_payment_intents')->count());
    }

    public function test_invoice_correction_during_transport_quarantines_and_rejection_is_terminal(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $one=$this->invoice($a,$oa,'payment-corrected','EUR');$two=$this->invoice($b,$ob,'payment-rejected','JPY');
        $s=app(DatabasePaymentIntents::class);$p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;
        $transport=new class implements SandboxTransport {
            public int $calls=0;
            public ?\Closure $beforeReturn=null;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {
                $this->calls++;$response=(new LocalSandboxTransport())->send($request,$timeoutMilliseconds);
                if ($this->beforeReturn) ($this->beforeReturn)();
                return $response;
            }
        };
        $transport->beforeReturn=fn()=>app(DatabaseInvoices::class)->credit($p,$ta,$this->paymentUuid(),$one['id']);
        $provider=new SandboxPaymentProvider($transport);$id=$this->paymentUuid();
        $result=$s->submit($p,$ta,$id,$one['id'],$provider);
        self::assertSame('quarantined',$result['state']);self::assertFalse($result['settled']);self::assertNull($result['reference_digest']);
        self::assertSame($result,$s->submit($p,$ta,$id,$one['id'],$provider));self::assertSame(1,$transport->calls);
        self::assertSame('credited',app(DatabaseInvoices::class)->reconcile(Scope::tenant($ta),$ta,$one['id'])['status']);
        $rejected=new class implements SandboxTransport {
            public int $calls=0;
            public function send(PaymentRequest $request,int $timeoutMilliseconds): array {
                $this->calls++;$r=(new LocalSandboxTransport())->send($request,$timeoutMilliseconds);$r['status']='rejected';return $r;
            }
        };
        $other=new SandboxPaymentProvider($rejected);$otherId=$this->paymentUuid();
        $r=$s->submit($p,$tb,$otherId,$two['id'],$other);
        self::assertSame('rejected',$r['state']);self::assertFalse($r['retry_available']);self::assertFalse($r['settled']);
        self::assertSame($r,$s->submit($p,$tb,$otherId,$two['id'],$other));self::assertSame(1,$rejected->calls);
        self::assertSame(2,DB::table('dea_payment_intents')->count());
        self::assertSame(3,DB::table('dea_invoices')->count());
    }
}
