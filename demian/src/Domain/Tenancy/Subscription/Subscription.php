<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Scope;
use DomainException;

final readonly class Subscription
{
    private function __construct(
        public TenantId $tenantId,
        public SubscriptionState $state,
        public int $revision,
        public DateTimeImmutable $createdAt,
        public DateTimeImmutable $changedAt,
        public DateTimeImmutable $trialEndsAt,
        public ?DateTimeImmutable $periodEndsAt,
        public ?DateTimeImmutable $graceEndsAt,
    ) {}

    private static function utc(DateTimeImmutable $at): DateTimeImmutable
    {
        return $at->setTimezone(new DateTimeZone('UTC'));
    }

    public static function trial(Scope $scope,TenantId $tenant,DateTimeImmutable $at,int $trialDays=14): self
    {
        $scope->requireTenant($tenant);
        if ($trialDays<1 || $trialDays>90) throw new DomainException('Invalid trial duration.');
        $at=self::utc($at);
        return new self($tenant,SubscriptionState::Trial,1,$at,$at,$at->modify('+'.$trialDays.' days'),null,null);
    }

    public static function restore(TenantId $tenant,SubscriptionState $state,int $revision,DateTimeImmutable $created,DateTimeImmutable $changed,DateTimeImmutable $trialEnd,?DateTimeImmutable $periodEnd,?DateTimeImmutable $graceEnd): self
    {
        $created=self::utc($created);$changed=self::utc($changed);$trialEnd=self::utc($trialEnd);
        $periodEnd=$periodEnd===null?null:self::utc($periodEnd);
        $graceEnd=$graceEnd===null?null:self::utc($graceEnd);
        if ($revision<1 || $changed<$created || $trialEnd<$created->modify('+1 day') || $trialEnd>$created->modify('+90 days')) throw new DomainException('Invalid subscription snapshot.');
        if ($state===SubscriptionState::Trial && ($revision!==1 || $changed!=$created || $periodEnd!==null || $graceEnd!==null)) throw new DomainException('Invalid trial snapshot.');
        if ($state!==SubscriptionState::Trial && $revision<2) throw new DomainException('Invalid subscription revision.');
        if ($periodEnd!==null && $periodEnd<=$created) throw new DomainException('Invalid period.');
        if ($graceEnd!==null && $graceEnd<=($periodEnd??$trialEnd)) throw new DomainException('Invalid grace period.');
        if ($state===SubscriptionState::Active && ($periodEnd===null || $periodEnd<=$changed || $graceEnd!==null)) throw new DomainException('Invalid active snapshot.');
        if ($state===SubscriptionState::Grace && ($graceEnd===null || $graceEnd<=$changed || $changed<($periodEnd??$trialEnd))) throw new DomainException('Invalid grace snapshot.');
        return new self($tenant,$state,$revision,$created,$changed,$trialEnd,$periodEnd,$graceEnd);
    }

    public function effectiveState(DateTimeImmutable $at): SubscriptionState
    {
        if ($at<$this->changedAt) throw new DomainException('Clock regression.');
        if ($this->state===SubscriptionState::Trial && $at>=$this->trialEndsAt) return SubscriptionState::Suspended;
        if ($this->state===SubscriptionState::Active && $at>=$this->periodEndsAt) return SubscriptionState::Suspended;
        if ($this->state===SubscriptionState::Grace && $at>=$this->graceEndsAt) return SubscriptionState::Suspended;
        return $this->state;
    }

    private function next(Scope $scope,DateTimeImmutable $at,SubscriptionState $state,?DateTimeImmutable $period,?DateTimeImmutable $grace): self
    {
        $scope->requireTenant($this->tenantId);
        if ($at<$this->changedAt || $this->revision===PHP_INT_MAX || $this->state===SubscriptionState::Cancelled) throw new DomainException('Invalid subscription transition.');
        return self::restore($this->tenantId,$state,$this->revision+1,$this->createdAt,$at,$this->trialEndsAt,$period,$grace);
    }

    /** Explicit platform-authorized lifecycle command, never payment or entitlement proof. */
    public function activate(Scope $scope,DateTimeImmutable $at,DateTimeImmutable $periodEnd): self
    {
        $at=self::utc($at);$periodEnd=self::utc($periodEnd);
        if ($periodEnd<=$at || $periodEnd>$at->modify('+366 days') || ($this->state===SubscriptionState::Active && $periodEnd<=$this->periodEndsAt)) throw new DomainException('Invalid subscription period.');
        return $this->next($scope,$at,SubscriptionState::Active,$periodEnd,null);
    }

    /** Grace is anchored at expiry, not at scheduler execution time. */
    public function enterGrace(Scope $scope,DateTimeImmutable $at,int $days=7): self
    {
        if (!in_array($this->state,[SubscriptionState::Trial,SubscriptionState::Active],true) || $days<1 || $days>30) throw new DomainException('Invalid grace transition.');
        $expiry=$this->periodEndsAt??$this->trialEndsAt;
        $end=$expiry->modify('+'.$days.' days');
        if ($at<$expiry || $at>=$end) throw new DomainException('Grace window unavailable.');
        return $this->next($scope,$at,SubscriptionState::Grace,$this->periodEndsAt,$end);
    }

    public function suspend(Scope $scope,DateTimeImmutable $at): self
    {
        if ($this->state===SubscriptionState::Suspended) throw new DomainException('Already suspended.');
        return $this->next($scope,$at,SubscriptionState::Suspended,$this->periodEndsAt,$this->graceEndsAt);
    }

    public function cancel(Scope $scope,DateTimeImmutable $at): self
    {
        return $this->next($scope,$at,SubscriptionState::Cancelled,$this->periodEndsAt,$this->graceEndsAt);
    }

    public function reconcile(Scope $scope,DateTimeImmutable $at,int $graceDays=7): self
    {
        $scope->requireTenant($this->tenantId);
        if ($graceDays<1 || $graceDays>30) throw new DomainException('Invalid grace duration.');
        if ($this->effectiveState($at)===$this->state) return $this;
        if (in_array($this->state,[SubscriptionState::Trial,SubscriptionState::Active],true)) {
            $expiry=$this->periodEndsAt??$this->trialEndsAt;
            if ($at<$expiry->modify('+'.$graceDays.' days')) return $this->enterGrace($scope,$at,$graceDays);
        }
        return $this->suspend($scope,$at);
    }
}
