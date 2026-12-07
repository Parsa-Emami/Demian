<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantSnapshot;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantAdministration implements TenantAdministration
{
    public function __construct(
        private StaffSessionService $sessions,
        private TenantPermissionPolicy $policy,
        private BranchRepository $branches,
        private StaffMembershipRepository $memberships,
        private Clock $clock,
    ) {}

    private function authorized(string $host,#[SensitiveParameter] string $token,callable $operation): mixed
    {
        return DB::transaction(function () use ($host,$token,$operation): mixed {
            $actor=$this->sessions->authenticate($host,$token);
            $row=DB::table('dea_tenants')->where('id',$actor->tenantId->value)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $tenant=TenantRows::tenant($row);
            $tenant->requireActiveTenant($actor->scope());
            if ($tenant->snapshot()->revision!==$actor->tenantRevision) throw new ContextDenied();
            return $operation($actor,$tenant);
        });
    }

    private function audit(ResolvedTenant $actor,Permission $permission,string $resource,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$permission->value,'resource_id'=>$resource,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function scopedBranch(ResolvedTenant $actor,Tenant $tenant,BranchId $id): Branch
    {
        return $this->branches->find($tenant,$actor->scope(),$id)??throw new ContextDenied();
    }

    private function scopedMember(ResolvedTenant $actor,Tenant $tenant,MembershipId $id): StaffMembership
    {
        return $this->memberships->find($tenant,$actor->scope(),$id)??throw new ContextDenied();
    }

    public function readTenant(string $host,#[SensitiveParameter] string $token,TenantId $id): TenantSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id): TenantSnapshot {
            $this->policy->tenant($actor,$id,Permission::TenantRead);
            $s=$tenant->snapshot();$this->audit($actor,Permission::TenantRead,$s->id->value,$s->revision);return $s;
        });
    }

    public function readBranch(string $host,#[SensitiveParameter] string $token,BranchId $id): BranchSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id): BranchSnapshot {
            $s=$this->scopedBranch($actor,$tenant,$id)->snapshot();
            $this->policy->branch($actor,$s,Permission::BranchRead);
            $this->audit($actor,Permission::BranchRead,$s->id->value,$s->revision);return $s;
        });
    }

    public function changeBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,BranchState $next,int $expectedRevision): BranchSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$next,$expectedRevision): BranchSnapshot {
            $branch=$this->scopedBranch($actor,$tenant,$id);
            $this->policy->branch($actor,$branch->snapshot(),Permission::BranchTransition);
            if ($branch->snapshot()->revision!==$expectedRevision) throw new ContextDenied();
            $nextBranch=$branch->transition($tenant,$actor->scope(),$next,$this->clock->now());
            $this->branches->replace($tenant,$actor->scope(),$nextBranch,$expectedRevision);
            $s=$nextBranch->snapshot();$this->audit($actor,Permission::BranchTransition,$s->id->value,$s->revision);return $s;
        });
    }

    public function readMembership(string $host,#[SensitiveParameter] string $token,MembershipId $id): MembershipSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id): MembershipSnapshot {
            $s=$this->scopedMember($actor,$tenant,$id)->snapshot();
            $this->policy->membership($actor,$s,Permission::MembershipRead);
            $this->audit($actor,Permission::MembershipRead,$s->id->value,$s->revision);return $s;
        });
    }

    public function invite(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staffId,StaffRole $role,?BranchId $branch): MembershipSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$staffId,$role,$branch): MembershipSnapshot {
            if ($role->isBranchScoped()!==($branch!==null)) throw new ContextDenied();
            $target=$branch===null?null:$this->scopedBranch($actor,$tenant,$branch);
            $m=StaffMembership::invite($tenant,$actor->scope(),$id,$staffId,$role,$target,$this->clock->now());
            $this->policy->membership($actor,$m->snapshot(),Permission::MembershipInvite);
            $identity=DB::table('dea_identities')->where('id',$staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
            if (!$identity) throw new ContextDenied();
            $this->memberships->insert($tenant,$actor->scope(),$m);
            $s=$m->snapshot();$this->audit($actor,Permission::MembershipInvite,$s->id->value,$s->revision);return $s;
        });
    }

    public function changeMembership(string $host,#[SensitiveParameter] string $token,MembershipId $id,MembershipState $next,int $expectedRevision): MembershipSnapshot
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$next,$expectedRevision): MembershipSnapshot {
            $member=$this->scopedMember($actor,$tenant,$id);$old=$member->snapshot();
            $this->policy->membership($actor,$old,Permission::MembershipTransition);
            if ($old->revision!==$expectedRevision) throw new ContextDenied();
            if ($next===MembershipState::Active && !DB::table('dea_identities')->where('id',$old->staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first()) throw new ContextDenied();
            $branch=$old->branchId===null?null:$this->scopedBranch($actor,$tenant,$old->branchId);
            $replacement=$member->transition($tenant,$actor->scope(),$branch,$next,$this->clock->now());
            $this->memberships->replace($tenant,$actor->scope(),$replacement,$expectedRevision);
            $s=$replacement->snapshot();$this->audit($actor,Permission::MembershipTransition,$s->id->value,$s->revision);return $s;
        });
    }

    /** Revoke existing grants for one manageable active membership, without disabling sign-in. */
    public function revokeMembershipSessions(string $host,#[SensitiveParameter] string $token,MembershipId $id,int $expectedRevision): int
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$expectedRevision): int {
            $s=$this->scopedMember($actor,$tenant,$id)->snapshot();
            $this->policy->membership($actor,$s,Permission::MembershipTransition);
            if ($s->role===StaffRole::OrganizationOwner || $s->state!==MembershipState::Active || $s->revision!==$expectedRevision) throw new ContextDenied();
            $count=DB::table('dea_staff_sessions')->where('tenant_id',$s->tenantId->value)->where('membership_id',$s->id->value)->where('staff_id',$s->staffId->value)->whereNull('revoked_at')->update(['revoked_at'=>TenantRows::stamp($this->clock->now())]);
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'staff.sessions.revoke','resource_id'=>$id->value,'resource_revision'=>$s->revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
            return $count;
        });
    }
}
