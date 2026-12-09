<?php
declare(strict_types=1);
namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Subscription\Subscription;
use Domain\Tenancy\Subscription\SubscriptionState as State;
use DomainException;
use PHPUnit\Framework\TestCase;

final class SubscriptionDomainTest extends TestCase
{
    private function denied(callable $fn): void
    {
        try {$fn();self::fail('Invalid subscription transition succeeded.');} catch (DomainException) {}
    }

    public function test_trial_and_grace_boundaries_and_late_scheduler(): void
    {
        $tenant=new TenantId('12345678-1234-4abc-8def-123456789ab1');$scope=Scope::tenant($tenant);
        $start=new DateTimeImmutable('2026-12-07T12:00:00+03:30');
        $s=Subscription::trial($scope,$tenant,$start);
        self::assertSame('2026-12-07T08:30:00+00:00',$s->createdAt->format(DATE_ATOM));
        $end=$s->trialEndsAt;
        self::assertSame(State::Trial,$s->effectiveState($end->modify('-1 microsecond')));
        self::assertSame(State::Suspended,$s->effectiveState($end));
        self::assertSame($s,$s->reconcile($scope,$end->modify('-1 microsecond')));
        $g=$s->reconcile($scope,$end);
        self::assertSame(State::Grace,$g->state);self::assertEquals($end->modify('+7 days'),$g->graceEndsAt);
        $late=$s->reconcile($scope,$end->modify('+6 days'));
        self::assertEquals($g->graceEndsAt,$late->graceEndsAt);
        self::assertSame(State::Grace,$g->effectiveState($g->graceEndsAt->modify('-1 microsecond')));
        self::assertSame(State::Suspended,$g->effectiveState($g->graceEndsAt));
        self::assertSame(State::Suspended,$g->reconcile($scope,$g->graceEndsAt)->state);
        self::assertSame(State::Suspended,$s->reconcile($scope,$end->modify('+7 days'))->state);
        $this->denied(fn()=>$s->enterGrace($scope,$end->modify('-1 microsecond')));
        $this->denied(fn()=>$s->enterGrace($scope,$end->modify('+7 days')));
        $this->denied(fn()=>$s->effectiveState($start->modify('-1 microsecond')));
    }

    public function test_activation_renewal_suspension_and_terminal_cancellation(): void
    {
        $tenant=new TenantId('12345678-1234-4abc-8def-123456789ab1');$scope=Scope::tenant($tenant);
        $foreign=Scope::tenant(new TenantId('12345678-1234-4abc-8def-123456789ab2'));
        $at=new DateTimeImmutable('2026-12-07T12:00:00Z');$s=Subscription::trial($scope,$tenant,$at);
        $this->denied(fn()=>Subscription::trial($foreign,$tenant,$at));
        $this->denied(fn()=>Subscription::trial($scope,$tenant,$at,0));
        $this->denied(fn()=>$s->activate($scope,$at,$at));
        $this->denied(fn()=>$s->activate($scope,$at,$at->modify('+367 days')));
        $this->denied(fn()=>$s->activate($foreign,$at,$at->modify('+30 days')));
        $a=$s->activate($scope,$at,$at->modify('+30 days'));
        self::assertSame(State::Active,$a->state);self::assertSame(2,$a->revision);
        $this->denied(fn()=>$a->activate($scope,$at,$a->periodEndsAt));
        $renew=$a->activate($scope,$at->modify('+1 day'),$at->modify('+60 days'));
        self::assertSame(3,$renew->revision);
        $g=$renew->reconcile($scope,$renew->periodEndsAt);
        self::assertSame(State::Grace,$g->state);
        $paused=$g->suspend($scope,$g->changedAt);
        $this->denied(fn()=>$paused->suspend($scope,$paused->changedAt));
        $active=$paused->activate($scope,$paused->changedAt,$paused->changedAt->modify('+30 days'));
        self::assertSame(State::Active,$active->state);
        $c=$active->cancel($scope,$active->changedAt);
        self::assertSame(State::Cancelled,$c->state);
        self::assertSame($c,$c->reconcile($scope,$c->changedAt));
        $this->denied(fn()=>$c->activate($scope,$c->changedAt,$c->changedAt->modify('+30 days')));
        $this->denied(fn()=>$c->suspend($scope,$c->changedAt));
        $this->denied(fn()=>$c->cancel($scope,$c->changedAt));
    }
}
