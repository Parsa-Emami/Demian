<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseSubscriptionLifecycle;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantSubscriptionLifecycleTest extends TestCase
{
    use RefreshDatabase;
    private function uid(): string {return (string)Str::uuid();}
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid lifecycle operation succeeded.');} catch (\DomainException) {}
    }
    private function fixture(): array
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct() {$this->at=new DateTimeImmutable('2026-01-31T12:00:00Z');}
            public function now(): DateTimeImmutable {return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.lifecycle_fixture_enabled'=>true]);
        $p=Scope::platform();$plans=app(DatabaseCommercialPlans::class);
        $plans->publish($p,'starter',0,'EUR',1000,'month');$plans->publish($p,'premium',0,'EUR',2000,'month');$plans->publish($p,'annual',0,'EUR',10000,'year');
        foreach ([$a,$b] as $tenant){
            app(DatabaseSubscriptions::class)->execute($p,$tenant->tenantId,$this->uid(),'start_trial',0);
            $plans->assign($p,$tenant->tenantId,$this->uid(),'starter',1,0,1);
        }
        return [$clock,$a->tenantId,$b->tenantId,app(DatabaseSubscriptionLifecycle::class)];
    }
    public function test_calendar_renewal_plan_change_retry_and_scheduled_cancellation(): void
    {
        [$clock,$a,$b,$s]=$this->fixture();$p=Scope::platform();$sa=Scope::tenant($a);
        $request=$this->uid();
        config(['demian-subscriptions.lifecycle_fixture_enabled'=>false]);$this->deny(fn()=>$s->execute($p,$a,$request,'activate',0,1,1));
        config(['demian-subscriptions.lifecycle_fixture_enabled'=>true]);
        $this->deny(fn()=>$s->execute($sa,$a,$request,'activate',0,1,1));
        $first=$s->execute($p,$a,$request,'activate',0,1,1);
        self::assertSame('2026-02-28T12:00:00.000000Z',$first['period_end']);
        self::assertSame($first,$s->execute($p,$a,$request,'activate',0,1,1));
        $this->deny(fn()=>$s->execute($p,$a,$request,'cancel',0,1,1));
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'renew',1,2,1,'premium',1));
        $clock->at=new DateTimeImmutable($first['period_end']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'renew',1,2,1,'annual',1));
        $renew=$s->execute($p,$a,$this->uid(),'renew',1,2,1,'premium',1);
        self::assertSame('2026-03-31T12:00:00.000000Z',$renew['period_end']);self::assertSame('premium',$renew['plan_code']);
        self::assertSame(2,$renew['assignment_revision']);self::assertSame(0,$renew['proration_minor']);self::assertFalse($renew['settled']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'cancel',1,2,1));
        $scheduled=$s->execute($p,$a,$this->uid(),'schedule_cancel',2,3,2);self::assertTrue($scheduled['cancel_at_boundary']);
        self::assertSame('active',$s->read($sa,$a)['effective_state']);
        $this->deny(fn()=>$s->read(Scope::tenant($b),$a));
        $clock->at=new DateTimeImmutable($renew['period_end']);
        self::assertSame('suspended',$s->read($sa,$a)['effective_state']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'renew',3,3,2));
        $cancel=$s->execute($p,$a,$this->uid(),'reconcile',3,3,2);self::assertSame('cancelled',$cancel['state']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'renew',4,4,2));
        self::assertSame(4,DB::table('dea_subscription_lifecycle_commands')->count());
        self::assertSame(0,DB::table('dea_payment_intents')->count());self::assertSame(0,DB::table('dea_ledger_journals')->count());
    }

    public function test_dunning_backoff_grace_and_recovery_are_bounded(): void
    {
        [$clock,$a,$b,$s]=$this->fixture();$p=Scope::platform();
        $first=$s->execute($p,$a,$this->uid(),'activate',0,1,1);
        $clock->at=new DateTimeImmutable($first['period_end']);$id=$this->uid();
        $failure=$s->execute($p,$a,$id,'payment_failed',1,2,1);
        self::assertSame('grace',$failure['state']);self::assertSame(1,$failure['failures']);self::assertSame('2026-03-07T12:00:00.000000Z',$failure['grace_end']);
        self::assertSame($failure,$s->execute($p,$a,$id,'payment_failed',1,2,1));
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'payment_failed',2,3,1));
        $clock->at=new DateTimeImmutable($failure['retry_at']);
        $second=$s->execute($p,$a,$this->uid(),'payment_failed',2,3,1);self::assertSame(2,$second['failures']);
        $clock->at=new DateTimeImmutable($second['retry_at']);
        $third=$s->execute($p,$a,$this->uid(),'payment_failed',3,3,1);self::assertSame(3,$third['failures']);self::assertNull($third['retry_at']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'payment_failed',4,3,1));
        $renew=$s->execute($p,$a,$this->uid(),'renew',4,3,1);
        self::assertSame('active',$renew['state']);self::assertSame(0,$renew['failures']);self::assertNull($renew['retry_at']);
        self::assertSame('2026-03-31T12:00:00.000000Z',$renew['period_end']);
        $clock->at=new DateTimeImmutable($renew['period_end']);$failed=$s->execute($p,$a,$this->uid(),'payment_failed',5,4,1);
        $clock->at=new DateTimeImmutable($failed['grace_end']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'renew',6,5,1));
        $expired=$s->execute($p,$a,$this->uid(),'reconcile',6,5,1);
        self::assertSame('suspended',$expired['state']);self::assertNull($expired['retry_at']);
        self::assertSame(0,DB::table('dea_payment_webhook_outbox')->count());
    }

    public function test_receipt_tamper_and_out_of_band_revision_fail_closed(): void
    {
        [$clock,$a,$b,$s]=$this->fixture();$p=Scope::platform();$id=$this->uid();
        $s->execute($p,$a,$id,'activate',0,1,1);
        app(DatabaseSubscriptions::class)->execute($p,$a,$this->uid(),'suspend',2);
        $this->deny(fn()=>$s->read(Scope::tenant($a),$a));
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'cancel',1,3,1));
        DB::table('dea_subscription_lifecycle_commands')->where('tenant_id',$a->value)->update(['result_digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$s->execute($p,$a,$id,'activate',0,1,1));
        self::assertSame(1,DB::table('dea_subscription_lifecycle_commands')->count());
    }

    public function test_last_day_failure_has_no_retry_and_does_not_extend_original_grace(): void
    {
        [$clock,$a,$b,$s]=$this->fixture();$p=Scope::platform();
        $first=$s->execute($p,$a,$this->uid(),'activate',0,1,1);
        $clock->at=(new DateTimeImmutable($first['period_end']))->modify('+6 days +12 hours');
        $failed=$s->execute($p,$a,$this->uid(),'payment_failed',1,2,1);
        self::assertSame('grace',$failed['state']);self::assertNull($failed['retry_at']);
        $this->deny(fn()=>$s->execute($p,$a,$this->uid(),'payment_failed',2,3,1));
        $clock->at=new DateTimeImmutable($failed['grace_end']);
        $expired=$s->execute($p,$a,$this->uid(),'reconcile',2,3,1);
        self::assertSame('suspended',$expired['state']);self::assertSame(1,$expired['failures']);
        self::assertSame('2026-03-07T12:00:00.000000Z',$expired['grace_end']);
    }
}
