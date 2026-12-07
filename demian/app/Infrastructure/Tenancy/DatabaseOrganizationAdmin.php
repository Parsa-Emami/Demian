<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\AdminPermission;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\OrganizationAdminPolicy;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseOrganizationAdmin
{
    public function __construct(
        private StaffSessionService $sessions,
        private OrganizationAdminPolicy $policy,
        private TenantAdministration $administration,
        private BranchRepository $branches,
        private StaffMembershipRepository $memberships,
        private Clock $clock,
    ) {}

    private function authorized(string $host,#[SensitiveParameter] string $token,AdminPermission $permission,callable $operation): mixed
    {
        return DB::transaction(function () use ($host,$token,$permission,$operation): mixed {
            $actor=$this->sessions->authenticate($host,$token);
            $this->policy->requirePermission($actor,$actor->tenantId,$permission);
            $row=DB::table('dea_tenants')->where('id',$actor->tenantId->value)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $tenant=TenantRows::tenant($row);
            $tenant->requireActiveTenant($actor->scope());
            if ($tenant->snapshot()->revision!==$actor->tenantRevision) throw new ContextDenied();
            return $operation($actor,$tenant);
        });
    }

    private function audit(ResolvedTenant $actor,AdminPermission $permission,string $resource,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$permission->value,'resource_id'=>$resource,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function counts(array $values,array $states): array
    {
        return array_map(fn($n)=>(int)$n,array_replace(array_fill_keys($states,0),array_intersect_key($values,array_fill_keys($states,0))));
    }

    public function dashboard(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,AdminPermission::DashboardRead,function (ResolvedTenant $actor,Tenant $tenant): array {
            $id=$actor->tenantId->value;
            $branches=DB::table('dea_branches')->where('tenant_id',$id)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $staff=DB::table('dea_staff_memberships')->where('tenant_id',$id)->whereIn('role',['branch_manager','cashier'])->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $reports=DB::table('dea_report_jobs')->where('tenant_id',$id)->where('tenant_revision',$actor->tenantRevision)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $settings=DB::table('dea_owner_settings')->where('tenant_id',$id)->first()??DB::table('dea_provisioning')->where('tenant_id',$id)->first();
            if (!$settings) throw new ContextDenied();
            $s=$tenant->snapshot();
            $this->audit($actor,AdminPermission::DashboardRead,$id,$s->revision);
            return ['tenant'=>['id'=>$id,'name'=>$s->name->value,'state'=>$s->state->value,'revision'=>$s->revision],
                'role'=>$actor->role->value,'locale'=>$settings->locale,
                'analytics'=>['kind'=>'delegated-foundation-counts','branches'=>$this->counts($branches,['pending','active','suspended','archived']),'subordinates'=>$this->counts($staff,['invited','active','suspended','revoked']),'reports'=>$this->counts($reports,['pending','completed','rejected'])]];
        });
    }

    public function listBranches(string $host,#[SensitiveParameter] string $token,?BranchId $after=null,int $limit=50): array
    {
        if ($limit<1 || $limit>100) throw new ContextDenied();
        return $this->authorized($host,$token,AdminPermission::BranchList,function (ResolvedTenant $actor,Tenant $tenant) use ($after,$limit): array {
            $query=DB::table('dea_branches')->where('tenant_id',$actor->tenantId->value);
            if ($after!==null) $query->where('id','>',$after->value);
            $rows=$query->orderBy('id')->limit($limit)->get(['id','name','state','revision'])->map(fn($row)=>(array)$row)->all();
            $this->audit($actor,AdminPermission::BranchList,$actor->tenantId->value,$actor->tenantRevision);
            return $rows;
        });
    }

    public function listStaff(string $host,#[SensitiveParameter] string $token,?MembershipId $after=null,int $limit=50): array
    {
        if ($limit<1 || $limit>100) throw new ContextDenied();
        return $this->authorized($host,$token,AdminPermission::StaffList,function (ResolvedTenant $actor,Tenant $tenant) use ($after,$limit): array {
            $query=DB::table('dea_staff_memberships')->where('tenant_id',$actor->tenantId->value)->whereIn('role',['branch_manager','cashier']);
            if ($after!==null) $query->where('id','>',$after->value);
            $rows=$query->orderBy('id')->limit($limit)->get(['id','branch_id','role','state','revision'])->map(fn($row)=>(array)$row)->all();
            $this->audit($actor,AdminPermission::StaffList,$actor->tenantId->value,$actor->tenantRevision);
            return $rows;
        });
    }

    public function registerBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,OrganizationName $name): BranchSnapshot
    {
        return $this->authorized($host,$token,AdminPermission::BranchRegister,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$name): BranchSnapshot {
            $branch=Branch::register($tenant,$actor->scope(),$id,$name,$this->clock->now());
            $this->branches->insert($tenant,$actor->scope(),$branch);
            $this->audit($actor,AdminPermission::BranchRegister,$id->value,1);
            return $branch->snapshot();
        });
    }

    public function changeBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,BranchState $next,int $expectedRevision): BranchSnapshot
    {
        return $this->authorized($host,$token,AdminPermission::BranchTransition,fn()=> $this->administration->changeBranch($host,$token,$id,$next,$expectedRevision));
    }

    public function inviteStaff(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staff,StaffRole $role,BranchId $branch): MembershipSnapshot
    {
        $this->policy->requireSubordinate($role);
        return $this->authorized($host,$token,AdminPermission::StaffInvite,fn()=> $this->administration->invite($host,$token,$id,$staff,$role,$branch));
    }

    public function changeStaff(string $host,#[SensitiveParameter] string $token,MembershipId $id,MembershipState $next,int $expectedRevision): MembershipSnapshot
    {
        return $this->authorized($host,$token,AdminPermission::StaffTransition,function (ResolvedTenant $actor,Tenant $tenant) use ($host,$token,$id,$next,$expectedRevision): MembershipSnapshot {
            $target=$this->memberships->find($tenant,$actor->scope(),$id);
            if (!$target) throw new ContextDenied();
            $this->policy->requireSubordinate($target->snapshot()->role);
            return $this->administration->changeMembership($host,$token,$id,$next,$expectedRevision);
        });
    }

    public function listAudit(string $host,#[SensitiveParameter] string $token,int $after=0,int $limit=50): array
    {
        if ($after<0 || $limit<1 || $limit>100) throw new ContextDenied();
        return $this->authorized($host,$token,AdminPermission::AuditRead,function (ResolvedTenant $actor,Tenant $tenant) use ($after,$limit): array {
            $rows=DB::table('dea_authorization_audit')->where('tenant_id',$actor->tenantId->value)->where('actor_membership_id',$actor->membershipId->value)->where('actor_staff_id',$actor->staffId->value)->where('actor_role',StaffRole::OrganizationAdmin->value)->where('id','>',$after)->orderBy('id')->limit($limit)->get(['id','permission','resource_id','resource_revision','occurred_at'])->map(fn($row)=>(array)$row)->all();
            $this->audit($actor,AdminPermission::AuditRead,$actor->tenantId->value,$actor->tenantRevision);
            return $rows;
        });
    }
}
