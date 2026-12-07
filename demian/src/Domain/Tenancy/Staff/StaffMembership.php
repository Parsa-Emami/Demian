<?php

declare(strict_types=1);

namespace Domain\Tenancy\Staff;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use DomainException;

final readonly class StaffMembership
{
    private function __construct(private MembershipSnapshot $snapshot) {}

    public static function invite(Tenant $tenant,Scope $scope,MembershipId $id,StaffId $staffId,StaffRole $role,?Branch $branch,DateTimeImmutable $at): self
    {
        $tenant->requireActiveTenant($scope);
        if ($role->isBranchScoped()!==($branch!==null)) throw new DomainException('Role requires exact organizational or branch scope.');
        if ($branch!==null) $branch->requireActive($tenant,$scope);
        if ($at<$tenant->snapshot()->changedAt || ($branch!==null && $at<$branch->snapshot()->changedAt)) throw new DomainException('Membership predates active scope.');
        $at=$at->setTimezone(new DateTimeZone('UTC'));
        return new self(new MembershipSnapshot($tenant->snapshot()->id,$id,$staffId,$role,$branch?->snapshot()->id,MembershipState::Invited,1,$at,$at));
    }

    public static function restore(MembershipSnapshot $snapshot): self
    {
        return new self($snapshot);
    }

    public function snapshot(): MembershipSnapshot
    {
        return $this->snapshot;
    }

    private function requireRelationship(Tenant $tenant,Scope $scope,?Branch $branch,bool $requireActiveBranch): void
    {
        $tenant->requireActiveTenant($scope);
        $s=$this->snapshot;
        $scope->requireTenant($s->tenantId);
        if (($s->branchId!==null)!==($branch!==null)) throw new DomainException('Membership branch scope mismatch.');
        if ($branch!==null) {
            $branch->requireOwnership($tenant,$scope);
            if (!$s->branchId->equals($branch->snapshot()->id)) throw new DomainException('Membership branch mismatch.');
            if ($requireActiveBranch) $branch->requireActive($tenant,$scope);
        }
    }

    public function transition(Tenant $tenant,Scope $scope,?Branch $branch,MembershipState $next,DateTimeImmutable $at): self
    {
        $this->requireRelationship($tenant,$scope,$branch,$next===MembershipState::Active);
        $s=$this->snapshot;
        if (!$s->state->allows($next) || $at<$s->changedAt || $at<$tenant->snapshot()->changedAt || ($branch!==null && $at<$branch->snapshot()->changedAt) || $s->revision===PHP_INT_MAX) throw new DomainException('Invalid membership state transition.');
        $at=$at->setTimezone(new DateTimeZone('UTC'));
        return new self(new MembershipSnapshot($s->tenantId,$s->id,$s->staffId,$s->role,$s->branchId,$next,$s->revision+1,$s->createdAt,$at));
    }

    public function requireUsable(Tenant $tenant,Scope $scope,StaffId $staffId,?Branch $branch): void
    {
        $this->requireRelationship($tenant,$scope,$branch,true);
        if (!$this->snapshot->staffId->equals($staffId) || $this->snapshot->state!==MembershipState::Active) throw new DomainException('Staff membership is not usable.');
    }
}
