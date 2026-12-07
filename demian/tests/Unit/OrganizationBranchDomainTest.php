<?php

declare(strict_types=1);

namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use DomainException;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

final class OrganizationBranchDomainTest extends TestCase
{
    private function time(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }
    private function tenant(int $n=1): Tenant
    {
        $t=Tenant::register(Scope::platform(),new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Cafe '.$n),$this->time());
        return $t->transition(Scope::platform(),TenantState::Active,$this->time());
    }
    private function scope(Tenant $tenant): Scope { return Scope::tenant($tenant->snapshot()->id); }
    private function branch(Tenant $tenant,int $n=1,bool $active=true): Branch
    {
        $b=Branch::register($tenant,$this->scope($tenant),new BranchId('22345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('شعبه '.$n),$this->time());
        return $active?$b->transition($tenant,$this->scope($tenant),BranchState::Active,$this->time()):$b;
    }
    private function staff(int $n=1): StaffId { return new StaffId('32345678-1234-4abc-8def-123456789ab'.$n); }
    private function membership(Tenant $tenant,StaffRole $role,?Branch $branch): StaffMembership
    {
        return StaffMembership::invite($tenant,$this->scope($tenant),new MembershipId('42345678-1234-4abc-8def-123456789ab1'),$this->staff(),$role,$branch,$this->time());
    }
    private function rejects(callable $action,string $type=DomainException::class): void
    {
        try { $action(); }
        catch (DomainException|InvalidArgumentException $e) { self::assertInstanceOf($type,$e); return; }
        self::fail('Invalid scoped operation accepted.');
    }

    public function test_distinct_ids_reject_sentinels_and_noncanonical_values(): void
    {
        foreach ([BranchId::class,StaffId::class,MembershipId::class] as $type) {
            foreach (['','default','platform','00000000-0000-0000-0000-000000000000','12345678-1234-4ABC-8def-123456789ab1'] as $bad) $this->rejects(fn()=>new $type($bad),InvalidArgumentException::class);
        }
        self::assertTrue($this->staff()->equals($this->staff()));
        self::assertFalse($this->staff()->equals($this->staff(2)));
    }

    public function test_branch_state_matrix_and_immutable_events(): void
    {
        $allowed=['pending'=>['active','archived'],'active'=>['suspended'],'suspended'=>['active','archived'],'archived'=>[]];
        foreach (BranchState::cases() as $from) foreach (BranchState::cases() as $to) self::assertSame(in_array($to->value,$allowed[$from->value],true),$from->allows($to));
        $t=$this->tenant();$scope=$this->scope($t);$p=$this->branch($t,1,false);
        $a=$p->transition($t,$scope,BranchState::Active,$this->time());
        self::assertSame(BranchState::Pending,$p->snapshot()->state);
        self::assertSame(2,$a->snapshot()->revision);
        self::assertSame('tenancy.branch.registered.v1',$p->events()[0]::contractId());
        self::assertSame(['tenant_id'=>$t->snapshot()->id->value,'branch_id'=>$a->snapshot()->id->value,'from'=>'pending','to'=>'active','revision'=>2],$a->events()[1]->payload());
        self::assertSame([],Branch::restore($a->snapshot())->events());
        $this->rejects(fn()=>$a->transition($t,$scope,BranchState::Archived,$this->time()));
        $this->rejects(fn()=>$a->transition($t,$scope,BranchState::Suspended,$this->time()->modify('-1 second')));
        $s=$a->transition($t,$scope,BranchState::Suspended,$this->time());
        $closed=$s->transition($t,$scope,BranchState::Archived,$this->time());
        $this->rejects(fn()=>$closed->transition($t,$scope,BranchState::Active,$this->time()));
    }

    public function test_cross_tenant_relationships_and_platform_fallback_are_denied(): void
    {
        $a=$this->tenant();$b=$this->tenant(2);$branch=$this->branch($a);
        $branch->requireActive($a,$this->scope($a));
        $this->rejects(fn()=>$branch->requireActive($b,$this->scope($b)));
        $this->rejects(fn()=>$branch->requireActive($a,$this->scope($b)));
        $this->rejects(fn()=>$branch->requireActive($a,Scope::platform()));
        $this->rejects(fn()=>$branch->transition($b,$this->scope($b),BranchState::Suspended,$this->time()));
        $s=$a->transition(Scope::platform(),TenantState::Suspended,$this->time());
        $this->rejects(fn()=>$branch->requireActive($s,$this->scope($s)));
        $this->rejects(fn()=>$this->branch($s));
    }

    public function test_role_shape_requires_exact_branch_or_organization_scope(): void
    {
        $a=$this->tenant();$b=$this->tenant(2);$branch=$this->branch($a);
        foreach (StaffRole::cases() as $role) {
            $m=$this->membership($a,$role,$role->isBranchScoped()?$branch:null);
            self::assertSame($role->isBranchScoped(),$m->snapshot()->branchId!==null);
            $this->rejects(fn()=>$this->membership($a,$role,$role->isBranchScoped()?null:$branch));
        }
        $this->rejects(fn()=>$this->membership($b,StaffRole::Cashier,$branch));
        $this->rejects(fn()=>$this->membership($a,StaffRole::Cashier,$this->branch($a,2,false)));
    }

    public function test_membership_state_and_staff_identity_are_explicit(): void
    {
        $t=$this->tenant();$scope=$this->scope($t);$branch=$this->branch($t);
        $m=$this->membership($t,StaffRole::Cashier,$branch);
        $this->rejects(fn()=>$m->requireUsable($t,$scope,$this->staff(),$branch));
        $active=$m->transition($t,$scope,$branch,MembershipState::Active,$this->time());
        $active->requireUsable($t,$scope,$this->staff(),$branch);
        self::assertSame(MembershipState::Invited,$m->snapshot()->state);
        self::assertSame(2,$active->snapshot()->revision);
        $this->rejects(fn()=>$active->requireUsable($t,$scope,$this->staff(2),$branch));
        $this->rejects(fn()=>$active->requireUsable($t,$scope,$this->staff(),null));
        $this->rejects(fn()=>$active->requireUsable($t,$scope,$this->staff(),$this->branch($t,2)));
        $paused=$branch->transition($t,$scope,BranchState::Suspended,$this->time());
        $this->rejects(fn()=>$active->requireUsable($t,$scope,$this->staff(),$paused));
        $revoked=$active->transition($t,$scope,$paused,MembershipState::Revoked,$this->time());
        $this->rejects(fn()=>$revoked->transition($t,$scope,$branch,MembershipState::Active,$this->time()));
        $this->rejects(fn()=>$active->transition($t,$scope,$branch,MembershipState::Active,$this->time()));
        self::assertSame($revoked->snapshot(),StaffMembership::restore($revoked->snapshot())->snapshot());
    }

    public function test_organization_membership_is_not_implicit_branch_access(): void
    {
        $t=$this->tenant();$scope=$this->scope($t);$other=$this->tenant(2);
        $m=$this->membership($t,StaffRole::OrganizationAdmin,null)->transition($t,$scope,null,MembershipState::Active,$this->time());
        $m->requireUsable($t,$scope,$this->staff(),null);
        $this->rejects(fn()=>$m->requireUsable($t,$scope,$this->staff(),$this->branch($t)));
        $this->rejects(fn()=>$m->requireUsable($other,$this->scope($other),$this->staff(),null));
        $this->rejects(fn()=>$m->requireUsable($t,Scope::platform(),$this->staff(),null));
    }

    public function test_invalid_restoration_and_membership_state_matrix(): void
    {
        $t=$this->tenant();$b=$this->branch($t);$now=$this->time();
        $this->rejects(fn()=>new BranchSnapshot($t->snapshot()->id,$b->snapshot()->id,new OrganizationName('Cafe'),BranchState::Active,1,$now,$now),InvalidArgumentException::class);
        $this->rejects(fn()=>new MembershipSnapshot($t->snapshot()->id,new MembershipId('42345678-1234-4abc-8def-123456789ab1'),$this->staff(),StaffRole::Cashier,null,MembershipState::Invited,1,$now,$now),InvalidArgumentException::class);
        $allowed=['invited'=>['active','revoked'],'active'=>['suspended','revoked'],'suspended'=>['active','revoked'],'revoked'=>[]];
        foreach (MembershipState::cases() as $from) foreach (MembershipState::cases() as $to) self::assertSame(in_array($to->value,$allowed[$from->value],true),$from->allows($to));
    }

    public function test_overlapping_branch_ids_do_not_cross_tenant_boundaries(): void
    {
        $a=$this->tenant();$b=$this->tenant(2);
        $branchA=$this->branch($a);$branchB=$this->branch($b);
        self::assertTrue($branchA->snapshot()->id->equals($branchB->snapshot()->id));
        self::assertFalse($branchA->snapshot()->tenantId->equals($branchB->snapshot()->tenantId));
        $member=$this->membership($a,StaffRole::Cashier,$branchA)->transition($a,$this->scope($a),$branchA,MembershipState::Active,$this->time());
        $member->requireUsable($a,$this->scope($a),$this->staff(),$branchA);
        $this->rejects(fn()=>$member->requireUsable($a,$this->scope($a),$this->staff(),$branchB));
        $this->rejects(fn()=>$member->requireUsable($b,$this->scope($b),$this->staff(),$branchB));
        $this->rejects(fn()=>$member->transition($a,$this->scope($a),$branchB,MembershipState::Revoked,$this->time()));
    }
}
