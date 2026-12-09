<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePaymentWebhooks;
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

final class TenantPaymentWebhooksTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['dea-payments.fixture_enabled'=>true,'dea-payments.webhook_fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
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
    public function test_signed_event_deduplication_rotation_order_and_tenant_isolation(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;
        $one=$this->invoice($a,$oa,'webhook-eur','EUR');$two=$this->invoice($b,$ob,'webhook-jpy','JPY');
        $id=$this->paymentUuid();$other=$this->paymentUuid();$provider=new SandboxPaymentProvider(new LocalSandboxTransport());$s=app(DatabasePaymentIntents::class);
        $before=$s->submit($p,$ta,$id,$one['id'],$provider);$s->submit($p,$tb,$other,$two['id'],$provider);
        $keys=['current'=>random_bytes(32),'previous'=>random_bytes(32)];
        $e=$this->event($ta,$one,$id,2,'evt_'.str_repeat('a',32));$raw=$this->raw($e);
        config(['dea-payments.webhook_fixture_enabled'=>false]);$this->deny(fn()=>$this->send($ta,$raw,$keys));
        config(['dea-payments.webhook_fixture_enabled'=>true]);
        $first=$this->send($ta,$raw,$keys,'previous');self::assertSame('queued',$first['disposition']);self::assertFalse($first['settled']);self::assertFalse($first['duplicate']);
        $retry=$this->send($ta,$raw,$keys);self::assertTrue($retry['duplicate']);
        $this->deny(fn()=>$this->send($tb,$raw,$keys));
        $collision=$this->event($tb,$two,$other,1,$e['event_id']);$this->deny(fn()=>$this->send($tb,$this->raw($collision),$keys));
        $old=$this->event($ta,$one,$id,1,'evt_'.str_repeat('b',32));self::assertSame('stale',$this->send($ta,$this->raw($old),$keys)['disposition']);
        $e['sequence']=3;$this->deny(fn()=>$this->send($ta,$this->raw($e),$keys));
        $e['event_id']='evt_'.str_repeat('c',32);self::assertSame('queued',$this->send($ta,$this->raw($e),$keys)['disposition']);
        self::assertSame(3,DB::table('dea_payment_webhook_events')->count());self::assertSame(2,DB::table('dea_payment_webhook_outbox')->count());
        self::assertSame($before,$s->read(Scope::tenant($ta),$ta,$id));self::assertSame(2,DB::table('dea_ledger_journals')->count());
        self::assertStringNotContainsString($e['reference'],json_encode(DB::table('dea_payment_webhook_events')->get(),JSON_THROW_ON_ERROR));
    }
    public function test_forgery_time_window_raw_bytes_schema_and_mismatch_fail_closed(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$t=$a->tenantId;$doc=$this->invoice($a,$owner,'webhook-negative','EUR');
        $id=$this->paymentUuid();app(DatabasePaymentIntents::class)->submit(Scope::platform(),$t,$id,$doc['id'],new SandboxPaymentProvider(new LocalSandboxTransport()));
        $keys=['current'=>random_bytes(32)];$e=$this->event($t,$doc,$id,1,'evt_'.str_repeat('d',32));$raw=$this->raw($e);
        $now=app(Clock::class)->now()->getTimestamp();$sig=hash_hmac('sha256','sandbox-v1.current.'.$now.'.'.$raw,$keys['current']);
        $this->deny(fn()=>$this->send($t,$raw,$keys,'current',(string)$now,str_repeat('0',64)));
        $this->deny(fn()=>$this->send($t,$raw.' ',$keys,'current',(string)$now,$sig));
        $this->deny(fn()=>$this->send($t,$raw,$keys,'current',(string)($now-301)));
        $this->deny(fn()=>$this->send($t,$raw,$keys,'current',(string)($now+301)));
        $this->deny(fn()=>$this->send($t,$raw,$keys,'retired',(string)$now,$sig));
        $this->deny(fn()=>$this->send($t,substr($raw,0,-1).',"sequence":1}',$keys));
        $this->deny(fn()=>$this->send($t,str_repeat('x',4097),$keys));
        foreach (['currency'=>'USD','amount_minor'=>7,'status'=>'rejected','reference'=>'sbx_'.str_repeat('0',64)] as $field=>$value){
            $changed=$e;$changed[$field]=$value;$this->deny(fn()=>$this->send($t,$this->raw($changed),$keys));
        }
        self::assertSame(0,DB::table('dea_payment_webhook_events')->count());self::assertSame(0,DB::table('dea_payment_webhook_outbox')->count());
        self::assertSame(1,DB::table('dea_ledger_journals')->count());
    }
}
