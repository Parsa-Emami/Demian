<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private function denied(callable $fn): void
    {
        try {$fn();self::fail('Unauthorized subscription operation succeeded.');}
        catch (DomainException) {}
    }

    public function test_retries_and_transitions_are_scoped_and_do_not_touch_rewards(): void
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct(){ $this->at=new DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): DateTimeImmutable {return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$coupon,$code]=F::coupon($a,1);
        $before=DB::table('arcade_coupons')->where('id',$coupon)->first();
        $events=DB::table('arcade_coupon_events')->count();
        $s=app(DatabaseSubscriptions::class);$p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;$sa=Scope::tenant($ta);
        $request=(string)Str::uuid();
        $this->denied(fn()=>$s->execute($p,$ta,$request,'start_trial',0));
        config(['demian-subscriptions.fixture_enabled'=>true]);
        self::assertNull($s->read($sa,$ta));
        $this->denied(fn()=>$s->execute($sa,$ta,$request,'start_trial',0));
        $this->denied(fn()=>$s->read(Scope::tenant($tb),$ta));
        $trial=$s->execute($p,$ta,$request,'start_trial',0);
        self::assertSame($trial,$s->execute($p,$ta,$request,'start_trial',0));
        self::assertSame('trial',$trial['state']);
        $this->denied(fn()=>$s->execute($p,$ta,$request,'cancel',1));
        $this->denied(fn()=>$s->execute($p,$ta,(string)Str::uuid(),'start_trial',1));
        self::assertSame($tb->value,$s->execute($p,$tb,$request,'start_trial',0)['tenant_id']);
        $clock->at=$clock->at->modify('+14 days');
        self::assertSame('suspended',$s->read($sa,$ta)['effective_state']);
        $grace=$s->execute($p,$ta,(string)Str::uuid(),'reconcile',1);
        self::assertSame('grace',$grace['state']);
        $clock->at=$clock->at->modify('+7 days');
        $suspended=$s->execute($p,$ta,(string)Str::uuid(),'reconcile',2);
        self::assertSame('suspended',$suspended['state']);
        $activate=(string)Str::uuid();$until=$clock->at->modify('+30 days');
        $active=$s->execute($p,$ta,$activate,'activate',3,$until);
        self::assertSame('active',$active['state']);
        $this->denied(fn()=>$s->execute($p,$ta,$activate,'activate',3,$until->modify('+1 day')));
        $this->denied(fn()=>$s->execute($p,$ta,(string)Str::uuid(),'cancel',3));
        $cancel=$s->execute($p,$ta,(string)Str::uuid(),'cancel',4);
        self::assertSame('cancelled',$cancel['state']);
        self::assertSame($active,$s->execute($p,$ta,$activate,'activate',3,$until));
        self::assertSame($trial,$s->execute($p,$ta,$request,'start_trial',0));
        self::assertSame($cancel,$s->execute($p,$ta,(string)Str::uuid(),'reconcile',5));
        self::assertSame(6,DB::table('dea_subscription_commands')->where('tenant_id',$ta->value)->count());
        self::assertSame(1,DB::table('dea_subscription_commands')->where('tenant_id',$tb->value)->count());
        self::assertEquals($before,DB::table('arcade_coupons')->where('id',$coupon)->first());
        self::assertSame($events,DB::table('arcade_coupon_events')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
        self::assertSame(0,DB::table('dea_provisioning')->where('financial_enabled',true)->count());
    }

    public function test_receipt_corruption_fails_closed(): void
    {
        [$a,$oa]=F::tenant(1);config(['demian-subscriptions.fixture_enabled'=>true]);
        $s=app(DatabaseSubscriptions::class);$p=Scope::platform();$id=(string)Str::uuid();
        $s->execute($p,$a->tenantId,$id,'start_trial',0);
        DB::table('dea_subscription_commands')->where('tenant_id',$a->tenantId->value)->where('request_id',$id)->update(['result_digest'=>str_repeat('0',64)]);
        $this->denied(fn()=>$s->execute($p,$a->tenantId,$id,'start_trial',0));
        self::assertSame(1,DB::table('dea_subscription_commands')->count());
        self::assertSame(1,(int)DB::table('dea_subscriptions')->value('revision'));
    }

    public function test_valid_shape_but_divergent_projection_is_rejected(): void
    {
        [$a,$owner]=F::tenant(1);config(['demian-subscriptions.fixture_enabled'=>true]);
        $s=app(DatabaseSubscriptions::class);$p=Scope::platform();$t=$a->tenantId;$scope=Scope::tenant($t);
        $id=(string)Str::uuid();$trial=$s->execute($p,$t,$id,'start_trial',0);
        $until=\App\Infrastructure\Tenancy\TenantRows::stamp(app(Clock::class)->now()->modify('+30 days'));
        DB::table('dea_subscriptions')->where('tenant_id',$t->value)->update(['state'=>'active','revision'=>2,'period_ends_at'=>$until]);
        $this->denied(fn()=>$s->read($scope,$t));
        $this->denied(fn()=>$s->execute($p,$t,$id,'start_trial',0));
        $this->denied(fn()=>$s->execute($p,$t,(string)Str::uuid(),'cancel',2));
        self::assertSame(1,DB::table('dea_subscription_commands')->where('tenant_id',$t->value)->count());
    }
}
