<?php

declare(strict_types=1);

namespace Domain\Tenancy\Branch;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\Events\V1\BranchRegistered;
use Domain\Tenancy\Events\V1\BranchStateChanged;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use DomainException;

final readonly class Branch
{
    private function __construct(private BranchSnapshot $snapshot,private array $events) {}

    public static function register(Tenant $tenant,Scope $scope,BranchId $id,OrganizationName $name,DateTimeImmutable $at): self
    {
        $tenant->requireActiveTenant($scope);
        $parent=$tenant->snapshot();
        if ($at<$parent->changedAt) throw new DomainException('Branch creation predates active tenant.');
        $at=$at->setTimezone(new DateTimeZone('UTC'));
        return new self(new BranchSnapshot($parent->id,$id,$name,BranchState::Pending,1,$at,$at),[new BranchRegistered($parent->id,$id)]);
    }

    public static function restore(BranchSnapshot $snapshot): self
    {
        return new self($snapshot,[]);
    }

    public function snapshot(): BranchSnapshot
    {
        return $this->snapshot;
    }

    public function events(): array
    {
        return $this->events;
    }

    public function requireOwnership(Tenant $tenant,Scope $scope): void
    {
        $tenant->requireActiveTenant($scope);
        $scope->requireTenant($this->snapshot->tenantId);
    }

    public function requireActive(Tenant $tenant,Scope $scope): void
    {
        $this->requireOwnership($tenant,$scope);
        if ($this->snapshot->state!==BranchState::Active) throw new DomainException('Branch is not active.');
    }

    public function transition(Tenant $tenant,Scope $scope,BranchState $next,DateTimeImmutable $at): self
    {
        $this->requireOwnership($tenant,$scope);
        $s=$this->snapshot;
        if (!$s->state->allows($next) || $at<$s->changedAt || $at<$tenant->snapshot()->changedAt || $s->revision===PHP_INT_MAX) throw new DomainException('Invalid branch lifecycle transition.');
        $at=$at->setTimezone(new DateTimeZone('UTC'));
        $revision=$s->revision+1;
        return new self(new BranchSnapshot($s->tenantId,$s->id,$s->name,$next,$revision,$s->createdAt,$at),[...$this->events,new BranchStateChanged($s->tenantId,$s->id,$s->state,$next,$revision)]);
    }
}
