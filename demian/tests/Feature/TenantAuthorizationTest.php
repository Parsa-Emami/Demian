<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Application\Tenancy\TenantPermissionPolicy;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use DateTimeImmutable;
use Domain\Shared\Clock;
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
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class TenantAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-passphrase-2026';

    private function at(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }
    private function id(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }
    private function memberId(int $n): MembershipId { return new MembershipId($this->id(4,$n)); }
    private function staffId(int $n): StaffId { return new StaffId($this->id(3,$n)); }
    private function branchId(int $n): BranchId { return new BranchId($this->id(2,$n)); }
    private function scope(Tenant $t): Scope { return Scope::tenant($t->snapshot()->id); }
    private function host(int $n): string { return 'cafe'.$n.'.example.test'; }

    private function tenant(int $n): Tenant
    {
        $clock=$this->createStub(Clock::class);$clock->method('now')->willReturn($this->at());$this->app->instance(Clock::class,$clock);
        $r=app(TenantRepository::class);$p=Scope::platform();
        $t=Tenant::register($p,new TenantId($this->id(1,$n)),new OrganizationName('Cafe '.$n),$this->at());
        $r->insert($p,$t);$t=$t->transition($p,TenantState::Active,$this->at());$r->replace($p,$t,1);
        DB::table('dea_verified_hosts')->insert(['host'=>$this->host($n),'tenant_id'=>$t->snapshot()->id->value,'verified_at'=>'2026-12-07T11:00:00.000000Z','revoked_at'=>null]);
        return $t;
    }

    private function branch(Tenant $t,int $n): Branch
    {
        $r=app(BranchRepository::class);$scope=$this->scope($t);
        $b=Branch::register($t,$scope,$this->branchId($n),new OrganizationName('Branch '.$n),$this->at());
        $r->insert($t,$scope,$b);$b=$b->transition($t,$scope,BranchState::Active,$this->at());$r->replace($t,$scope,$b,1);return $b;
    }

    private function identity(int $n): void
    {
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$this->staffId($n),'staff.fixture'.$n,self::PASSWORD);
    }

    private function member(Tenant $t,int $n,StaffRole $role,?Branch $branch=null,bool $createIdentity=true): StaffMembership
    {
        if ($createIdentity) $this->identity($n);
        $r=app(StaffMembershipRepository::class);$scope=$this->scope($t);
        $m=StaffMembership::invite($t,$scope,$this->memberId($n),$this->staffId($n),$role,$branch,$this->at());
        $r->insert($t,$scope,$m);$m=$m->transition($t,$scope,$branch,MembershipState::Active,$this->at());$r->replace($t,$scope,$m,1);return $m;
    }

    private function token(int $tenant,int $staff): string
    {
        return app(StaffSessionService::class)->signIn($this->host($tenant),'staff.fixture'.$staff,self::PASSWORD,$this->memberId($staff))->token();
    }

    private function denies(callable $action,string $type=ContextDenied::class): void
    {
        try { $action(); } catch (DomainException|TenantConcurrencyConflict $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Forbidden operation succeeded.');
    }

    public function test_owner_and_admin_permissions_are_explicit_and_platform_is_denied(): void
    {
        $t=$this->tenant(1);$b=$this->branch($t,1);$this->member($t,1,StaffRole::OrganizationOwner);$this->member($t,2,StaffRole::OrganizationAdmin);
        $owner=$this->token(1,1);$admin=$this->token(1,2);$r=app(TenantAdministration::class);
        self::assertSame($t->snapshot()->id->value,$r->readTenant($this->host(1),$owner,$t->snapshot()->id)->id->value);
        self::assertSame($b->snapshot()->id->value,$r->readBranch($this->host(1),$admin,$b->snapshot()->id)->id->value);
        $this->denies(fn()=>$r->changeMembership($this->host(1),$admin,$this->memberId(1),MembershipState::Suspended,2));
        $actor=app(StaffSessionService::class)->authenticate($this->host(1),$owner);
        $this->denies(fn()=>app(TenantPermissionPolicy::class)->platform($actor));
        foreach (Permission::cases() as $permission) if ($permission!==Permission::TenantRead) $this->denies(fn()=>app(TenantPermissionPolicy::class)->tenant($actor,$t->snapshot()->id,$permission));
        self::assertSame(2,DB::table('dea_authorization_audit')->count());
    }

    public function test_branch_manager_and_cashier_cannot_cross_branches_or_escalate(): void
    {
        $t=$this->tenant(1);$a=$this->branch($t,1);$b=$this->branch($t,2);
        $this->member($t,1,StaffRole::BranchManager,$a);$this->member($t,2,StaffRole::Cashier,$a);$this->member($t,3,StaffRole::Cashier,$b);$this->identity(4);
        $manager=$this->token(1,1);$cashier=$this->token(1,2);$r=app(TenantAdministration::class);$h=$this->host(1);
        self::assertSame(StaffRole::Cashier,$r->readMembership($h,$manager,$this->memberId(2))->role);
        self::assertSame(StaffRole::Cashier,$r->readMembership($h,$cashier,$this->memberId(2))->role);
        $this->denies(fn()=>$r->readMembership($h,$cashier,$this->memberId(1)));
        $this->denies(fn()=>$r->readMembership($h,$manager,$this->memberId(3)));
        $this->denies(fn()=>$r->readBranch($h,$manager,$this->branchId(2)));
        $this->denies(fn()=>$r->readTenant($h,$cashier,$t->snapshot()->id));
        $this->denies(fn()=>$r->changeBranch($h,$manager,$this->branchId(1),BranchState::Suspended,2));
        $this->denies(fn()=>$r->invite($h,$manager,$this->memberId(4),$this->staffId(4),StaffRole::OrganizationOwner,null));
        $this->denies(fn()=>$r->invite($h,$manager,$this->memberId(4),$this->staffId(4),StaffRole::Cashier,$this->branchId(2)));
        $this->denies(fn()=>$r->invite($h,$cashier,$this->memberId(4),$this->staffId(4),StaffRole::Cashier,$this->branchId(1)));
        self::assertSame(MembershipState::Invited,$r->invite($h,$manager,$this->memberId(4),$this->staffId(4),StaffRole::Cashier,$this->branchId(1))->state);
        self::assertSame(MembershipState::Active,$r->changeMembership($h,$manager,$this->memberId(4),MembershipState::Active,1)->state);
    }

    public function test_idor_missing_and_foreign_resources_do_not_resolve_outside_session_scope(): void
    {
        $a=$this->tenant(1);$b=$this->tenant(2);
        $this->branch($a,1);$this->branch($b,1);$this->branch($b,2);
        $this->member($a,1,StaffRole::OrganizationOwner);$this->member($b,1,StaffRole::OrganizationOwner,null,false);
        $this->member($b,2,StaffRole::OrganizationAdmin);
        $token=$this->token(1,1);$r=app(TenantAdministration::class);$h=$this->host(1);
        self::assertTrue($r->readBranch($h,$token,$this->branchId(1))->tenantId->equals($a->snapshot()->id));
        $this->denies(fn()=>$r->readBranch($h,$token,$this->branchId(2)));
        $this->denies(fn()=>$r->readMembership($h,$token,$this->memberId(2)));
        $this->denies(fn()=>$r->readTenant($h,$token,$b->snapshot()->id));
        $this->denies(fn()=>$r->readBranch($this->host(2),$token,$this->branchId(1)));
        self::assertSame(1,DB::table('dea_authorization_audit')->count());
    }

    public function test_last_owner_guard_in_repository_and_identity_disable(): void
    {
        $t=$this->tenant(1);$one=$this->member($t,1,StaffRole::OrganizationOwner);
        $scope=$this->scope($t);$r=app(StaffMembershipRepository::class);$p=app(DatabaseIdentityProvisioner::class);
        $removed=$one->transition($t,$scope,null,MembershipState::Suspended,$this->at());
        $this->denies(fn()=>$r->replace($t,$scope,$removed,2),TenantConcurrencyConflict::class);
        $this->denies(fn()=>$p->disableStaff(Scope::platform(),$this->staffId(1)),TenantConcurrencyConflict::class);
        $this->member($t,2,StaffRole::OrganizationOwner);
        $this->denies(fn()=>$p->disableStaff(Scope::platform(),$this->staffId(1)),TenantConcurrencyConflict::class);
        $token=$this->token(1,2);
        $admin=app(TenantAdministration::class);
        self::assertSame(MembershipState::Suspended,$admin->changeMembership($this->host(1),$token,$this->memberId(1),MembershipState::Suspended,2)->state);
        $p->disableStaff(Scope::platform(),$this->staffId(1));
        $last=$r->find($t,$scope,$this->memberId(2));
        $this->denies(fn()=>$r->replace($t,$scope,$last->transition($t,$scope,null,MembershipState::Revoked,$this->at()),2),TenantConcurrencyConflict::class);
    }

    public function test_owner_self_escalation_and_stale_token_or_revision_fail_without_audit(): void
    {
        $t=$this->tenant(1);$this->member($t,1,StaffRole::OrganizationOwner);$m=$this->member($t,2,StaffRole::OrganizationAdmin);
        $owner=$this->token(1,1);$admin=$this->token(1,2);$r=app(TenantAdministration::class);$h=$this->host(1);
        $this->denies(fn()=>$r->invite($h,$admin,$this->memberId(3),$this->staffId(2),StaffRole::OrganizationOwner,null));
        $this->denies(fn()=>$r->changeMembership($h,$owner,$this->memberId(1),MembershipState::Suspended,2));
        $this->denies(fn()=>$r->changeMembership($h,$owner,$this->memberId(2),MembershipState::Suspended,1));
        self::assertSame(0,DB::table('dea_authorization_audit')->count());
        $s=$r->changeMembership($h,$owner,$this->memberId(2),MembershipState::Suspended,2);
        self::assertSame(3,$s->revision);
        $this->denies(fn()=>$r->readTenant($h,$admin,$t->snapshot()->id));
        $audit=DB::table('dea_authorization_audit')->first();
        self::assertSame('membership.transition',$audit->permission);
        self::assertSame($this->staffId(1)->value,$audit->actor_staff_id);
        self::assertSame($this->memberId(2)->value,$audit->resource_id);
        self::assertSame(3,(int)$audit->resource_revision);
        self::assertStringNotContainsString($owner,json_encode($audit));
    }

    public function test_branch_transition_uses_revision_and_invalidates_branch_session(): void
    {
        $t=$this->tenant(1);$b=$this->branch($t,1);$this->member($t,1,StaffRole::OrganizationAdmin);$this->member($t,2,StaffRole::Cashier,$b);
        $admin=$this->token(1,1);$cashier=$this->token(1,2);$r=app(TenantAdministration::class);$h=$this->host(1);
        $this->denies(fn()=>$r->changeBranch($h,$admin,$this->branchId(1),BranchState::Suspended,1));
        self::assertSame(BranchState::Suspended,$r->changeBranch($h,$admin,$this->branchId(1),BranchState::Suspended,2)->state);
        $this->denies(fn()=>$r->readBranch($h,$cashier,$this->branchId(1)));
        self::assertSame(1,DB::table('dea_authorization_audit')->count());
    }
}
