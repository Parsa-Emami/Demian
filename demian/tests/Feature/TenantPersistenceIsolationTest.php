<?php

declare(strict_types=1);

namespace Tests\Feature;

use DateTimeImmutable;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class TenantPersistenceIsolationTest extends TestCase
{
    use RefreshDatabase;

    private function at(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00.123456+03:30'); }
    private function tenant(int $n): Tenant
    {
        $repo=app(TenantRepository::class);$scope=Scope::platform();
        $p=Tenant::register($scope,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Cafe '.$n),$this->at());
        $repo->insert($scope,$p);$a=$p->transition($scope,TenantState::Active,$this->at());$repo->replace($scope,$a,1);
        return $repo->find($scope,$a->snapshot()->id);
    }
    private function scope(Tenant $t): Scope { return Scope::tenant($t->snapshot()->id); }
    private function branch(Tenant $t,int $n=1): Branch
    {
        $repo=app(BranchRepository::class);$scope=$this->scope($t);
        $p=Branch::register($t,$scope,new BranchId('22345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Branch '.$n),$this->at());
        $repo->insert($t,$scope,$p);$a=$p->transition($t,$scope,BranchState::Active,$this->at());$repo->replace($t,$scope,$a,1);
        return $repo->find($t,$scope,$a->snapshot()->id);
    }
    private function member(Tenant $t,?Branch $branch,int $n=1): StaffMembership
    {
        return StaffMembership::invite($t,$this->scope($t),new MembershipId('42345678-1234-4abc-8def-123456789ab'.$n),new StaffId('32345678-1234-4abc-8def-123456789ab1'),$branch?StaffRole::Cashier:StaffRole::OrganizationAdmin,$branch,$this->at());
    }
    private function rejects(callable $action,string $type): void
    {
        try { $action(); } catch (DomainException|TenantConcurrencyConflict|QueryException $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Expected scoped persistence rejection.');
    }

    public function test_roundtrip_preserves_exact_time_and_no_replayed_events(): void
    {
        $t=$this->tenant(1);$b=$this->branch($t);
        self::assertSame('2026-12-07T08:30:00.123456Z',$t->snapshot()->createdAt->format('Y-m-d\TH:i:s.u\Z'));
        self::assertSame([], $t->events());self::assertSame([], $b->events());
        self::assertSame(2,$b->snapshot()->revision);
        $m=$this->member($t,$b);$r=app(StaffMembershipRepository::class);$s=$this->scope($t);
        $r->insert($t,$s,$m);$active=$m->transition($t,$s,$b,MembershipState::Active,$this->at());$r->replace($t,$s,$active,1);
        $loaded=$r->find($t,$s,$m->snapshot()->id);
        self::assertEquals($active->snapshot(),$loaded->snapshot());
        $loaded->requireUsable($t,$s,$m->snapshot()->staffId,$b);
    }

    public function test_overlapping_ids_are_isolated_for_reads_and_writes(): void
    {
        $a=$this->tenant(1);$b=$this->tenant(2);$ba=$this->branch($a);$bb=$this->branch($b);
        $repo=app(BranchRepository::class);$members=app(StaffMembershipRepository::class);
        self::assertTrue($ba->snapshot()->id->equals($bb->snapshot()->id));
        self::assertEquals($ba->snapshot(),$repo->find($a,$this->scope($a),$ba->snapshot()->id)->snapshot());
        self::assertEquals($bb->snapshot(),$repo->find($b,$this->scope($b),$bb->snapshot()->id)->snapshot());
        $this->rejects(fn()=>$repo->find($a,$this->scope($b),$ba->snapshot()->id),DomainException::class);
        $this->rejects(fn()=>$repo->find($a,Scope::platform(),$ba->snapshot()->id),DomainException::class);
        $this->rejects(fn()=>$repo->replace($b,$this->scope($b),$ba->transition($a,$this->scope($a),BranchState::Suspended,$this->at()),2),DomainException::class);
        $ma=$this->member($a,$ba);$mb=$this->member($b,$bb);$members->insert($a,$this->scope($a),$ma);
        self::assertNull($members->find($b,$this->scope($b),$ma->snapshot()->id));
        $members->insert($b,$this->scope($b),$mb);
        self::assertEquals($mb->snapshot(),$members->find($b,$this->scope($b),$mb->snapshot()->id)->snapshot());
        $this->rejects(fn()=>$members->replace($b,$this->scope($b),$ma->transition($a,$this->scope($a),$ba,MembershipState::Active,$this->at()),1),DomainException::class);
        self::assertSame(MembershipState::Invited,$members->find($b,$this->scope($b),$mb->snapshot()->id)->snapshot()->state);
    }

    public function test_duplicate_and_stale_compare_and_swap_rejected(): void
    {
        $t=$this->tenant(1);$s=$this->scope($t);$b=$this->branch($t);$br=app(BranchRepository::class);
        $next=$b->transition($t,$s,BranchState::Suspended,$this->at());$br->replace($t,$s,$next,2);
        $this->rejects(fn()=>$br->replace($t,$s,$next,2),TenantConcurrencyConflict::class);
        $p=Branch::register($t,$s,$b->snapshot()->id,new OrganizationName('Duplicate'),$this->at());
        $this->rejects(fn()=>$br->insert($t,$s,$p),TenantConcurrencyConflict::class);
        $mr=app(StaffMembershipRepository::class);
        $m=$this->member($t,null);$mr->insert($t,$s,$m);
        $this->rejects(fn()=>$mr->insert($t,$s,$this->member($t,null,2)),TenantConcurrencyConflict::class);
        $a=$m->transition($t,$s,null,MembershipState::Active,$this->at());$mr->replace($t,$s,$a,1);
        $this->rejects(fn()=>$mr->replace($t,$s,$a,1),TenantConcurrencyConflict::class);
        self::assertSame(2,$mr->find($t,$s,$m->snapshot()->id)->snapshot()->revision);
    }

    public function test_current_parent_and_branch_state_are_rechecked(): void
    {
        $t=$this->tenant(1);$scope=$this->scope($t);$b=$this->branch($t);
        $br=app(BranchRepository::class);$mr=app(StaffMembershipRepository::class);$tr=app(TenantRepository::class);
        $m=$this->member($t,$b);$mr->insert($t,$scope,$m);
        $br->replace($t,$scope,$b->transition($t,$scope,BranchState::Suspended,$this->at()),2);
        $this->rejects(fn()=>$mr->replace($t,$scope,$m->transition($t,$scope,$b,MembershipState::Active,$this->at()),1),DomainException::class);
        $this->rejects(fn()=>$mr->insert($t,$scope,$this->member($t,$b,2)),DomainException::class);
        $tr->replace(Scope::platform(),$t->transition(Scope::platform(),TenantState::Suspended,$this->at()),2);
        $this->rejects(fn()=>$br->find($t,$scope,$b->snapshot()->id),DomainException::class);
        $this->rejects(fn()=>$mr->find($t,$scope,$m->snapshot()->id),DomainException::class);
    }

    public function test_database_composite_foreign_key_and_restrict_delete(): void
    {
        $a=$this->tenant(1);$b=$this->tenant(2);$ba=$this->branch($a);
        $stamp='2026-12-07T08:30:00.123456Z';
        $row=['tenant_id'=>$b->snapshot()->id->value,'id'=>'42345678-1234-4abc-8def-123456789ab9','staff_id'=>'32345678-1234-4abc-8def-123456789ab1','role'=>'cashier','branch_id'=>$ba->snapshot()->id->value,'state'=>'invited','revision'=>1,'created_at'=>$stamp,'changed_at'=>$stamp];
        $this->rejects(fn()=>DB::transaction(fn()=>DB::table('dea_staff_memberships')->insert($row)),QueryException::class);
        self::assertSame(0,DB::table('dea_staff_memberships')->count());
        $this->rejects(fn()=>DB::transaction(fn()=>DB::table('dea_tenants')->where('id',$a->snapshot()->id->value)->delete()),QueryException::class);
        self::assertSame(2,DB::table('dea_tenants')->count());
    }

    public function test_branch_role_uniqueness_and_distinct_tenants(): void
    {
        $a=$this->tenant(1);$b=$this->tenant(2);$ba=$this->branch($a);$bb=$this->branch($b);$r=app(StaffMembershipRepository::class);
        $r->insert($a,$this->scope($a),$this->member($a,$ba));
        $this->rejects(fn()=>$r->insert($a,$this->scope($a),$this->member($a,$ba,2)),TenantConcurrencyConflict::class);
        $r->insert($b,$this->scope($b),$this->member($b,$bb));
        self::assertSame(2,DB::table('dea_staff_memberships')->count());
    }
}
