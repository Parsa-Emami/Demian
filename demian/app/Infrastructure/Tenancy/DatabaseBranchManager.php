<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\BranchManagerPermission;
use App\Application\Tenancy\BranchManagerPolicy;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseBranchManager
{
    public function __construct(
        private StaffSessionService $sessions,
        private BranchManagerPolicy $policy,
        private TenantAdministration $administration,
        private StaffMembershipRepository $memberships,
        private Clock $clock,
    ) {}

    private function authorized(string $host,#[SensitiveParameter] string $token,BranchManagerPermission $permission,callable $operation): mixed
    {
        return DB::transaction(function () use ($host,$token,$permission,$operation): mixed {
            $actor=$this->sessions->authenticate($host,$token);
            $id=$actor->tenantId->value;$branch=$actor->branchId??throw new ContextDenied();
            $this->policy->requirePermission($actor,$actor->tenantId,$branch,$permission);
            $row=DB::table('dea_tenants')->where('id',$id)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $tenant=TenantRows::tenant($row);
            $tenant->requireActiveTenant($actor->scope());
            $branchRow=DB::table('dea_branches')->where('tenant_id',$id)->where('id',$branch->value)->lockForUpdate()->first();
            if (!$branchRow) throw new ContextDenied();
            $snapshot=TenantRows::branch($branchRow)->snapshot();
            if ($tenant->snapshot()->revision!==$actor->tenantRevision || $snapshot->state!==BranchState::Active || $snapshot->revision!==$actor->branchRevision) throw new ContextDenied();
            return $operation($actor,$tenant,$snapshot);
        });
    }

    private function audit(ResolvedTenant $actor,BranchManagerPermission $permission,string $resource,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$permission->value,'resource_id'=>$resource,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function cashierQuery(ResolvedTenant $actor): Builder
    {
        return DB::table('dea_staff_memberships')->where('tenant_id',$actor->tenantId->value)->where('branch_id',$actor->branchId->value)->where('role',StaffRole::Cashier->value)->where('staff_id','<>',$actor->staffId->value);
    }

    private function counts(ResolvedTenant $actor): array
    {
        $counts=array_fill_keys(['invited','active','suspended','revoked'],0);
        foreach ($this->cashierQuery($actor)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all() as $state=>$count) {
            if (!array_key_exists($state,$counts)) throw new ContextDenied();
            $counts[$state]=(int)$count;
        }
        return $counts;
    }

    private function reportData(ResolvedTenant $actor,BranchSnapshot $branch): array
    {
        $counts=$this->counts($actor);
        return ['kind'=>'branch-manageable-cashier-membership-counts','tenant_id'=>$actor->tenantId->value,'tenant_revision'=>$actor->tenantRevision,
            'branch_id'=>$branch->id->value,'branch_revision'=>$branch->revision,'cashiers'=>$counts,'total'=>array_sum($counts)];
    }

    public function dashboard(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,BranchManagerPermission::DashboardRead,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch): array {
            $id=$actor->tenantId->value;
            $settings=DB::table('dea_owner_settings')->where('tenant_id',$id)->first()??DB::table('dea_provisioning')->where('tenant_id',$id)->first();
            if (!$settings) throw new ContextDenied();
            $this->audit($actor,BranchManagerPermission::DashboardRead,$branch->id->value,$branch->revision);
            return ['branch'=>['id'=>$branch->id->value,'name'=>$branch->name->value,'state'=>$branch->state->value,'revision'=>$branch->revision],
                'role'=>$actor->role->value,'locale'=>$settings->locale,'analytics'=>$this->reportData($actor,$branch)];
        });
    }

    public function report(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,BranchManagerPermission::ReportRead,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch): array {
            $result=$this->reportData($actor,$branch);
            $this->audit($actor,BranchManagerPermission::ReportRead,$branch->id->value,$branch->revision);
            return $result;
        });
    }

    private function summary(MembershipSnapshot $s): array
    {
        return ['id'=>$s->id->value,'branch_id'=>$s->branchId?->value,'role'=>$s->role->value,'state'=>$s->state->value,'revision'=>$s->revision];
    }

    public function listCashiers(string $host,#[SensitiveParameter] string $token,?MembershipId $after=null,int $limit=50): array
    {
        if ($limit<1 || $limit>100) throw new ContextDenied();
        return $this->authorized($host,$token,BranchManagerPermission::CashierList,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch) use ($after,$limit): array {
            $query=$this->cashierQuery($actor);
            if ($after!==null) $query->where('id','>',$after->value);
            $rows=$query->orderBy('id')->limit($limit)->get(['id','branch_id','role','state','revision'])->map(fn($row)=>['id'=>$row->id,'branch_id'=>$row->branch_id,'role'=>$row->role,'state'=>$row->state,'revision'=>(int)$row->revision])->all();
            $this->audit($actor,BranchManagerPermission::CashierList,$branch->id->value,$branch->revision);
            return $rows;
        });
    }

    public function readCashier(string $host,#[SensitiveParameter] string $token,MembershipId $id): array
    {
        return $this->authorized($host,$token,BranchManagerPermission::CashierRead,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch) use ($id): array {
            $target=$this->memberships->find($tenant,$actor->scope(),$id);
            if (!$target) throw new ContextDenied();
            $s=$target->snapshot();$this->policy->requireCashier($actor,$s,BranchManagerPermission::CashierRead);
            $this->audit($actor,BranchManagerPermission::CashierRead,$s->id->value,$s->revision);
            return $this->summary($s);
        });
    }

    public function inviteCashier(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staff): array
    {
        return $this->authorized($host,$token,BranchManagerPermission::CashierInvite,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch) use ($host,$token,$id,$staff): array {
            if ($actor->staffId->equals($staff)) throw new ContextDenied();
            $s=$this->administration->invite($host,$token,$id,$staff,StaffRole::Cashier,$branch->id);
            $this->audit($actor,BranchManagerPermission::CashierInvite,$s->id->value,$s->revision);
            return $this->summary($s);
        });
    }

    public function changeCashier(string $host,#[SensitiveParameter] string $token,MembershipId $id,MembershipState $next,int $expectedRevision): array
    {
        return $this->authorized($host,$token,BranchManagerPermission::CashierTransition,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch) use ($host,$token,$id,$next,$expectedRevision): array {
            $target=$this->memberships->find($tenant,$actor->scope(),$id);
            if (!$target) throw new ContextDenied();
            $this->policy->requireCashier($actor,$target->snapshot(),BranchManagerPermission::CashierTransition);
            $s=$this->administration->changeMembership($host,$token,$id,$next,$expectedRevision);
            $this->audit($actor,BranchManagerPermission::CashierTransition,$s->id->value,$s->revision);
            return $this->summary($s);
        });
    }

    public function listAudit(string $host,#[SensitiveParameter] string $token,int $after=0,int $limit=50): array
    {
        if ($after<0 || $limit<1 || $limit>100) throw new ContextDenied();
        return $this->authorized($host,$token,BranchManagerPermission::AuditRead,function (ResolvedTenant $actor,Tenant $tenant,BranchSnapshot $branch) use ($after,$limit): array {
            $rows=DB::table('dea_authorization_audit')->where('tenant_id',$actor->tenantId->value)->where('actor_membership_id',$actor->membershipId->value)->where('actor_staff_id',$actor->staffId->value)->where('actor_role',StaffRole::BranchManager->value)
                ->whereIn('permission',[BranchManagerPermission::DashboardRead->value,BranchManagerPermission::ReportRead->value,BranchManagerPermission::CashierList->value,BranchManagerPermission::CashierRead->value,BranchManagerPermission::CashierInvite->value,BranchManagerPermission::CashierTransition->value,BranchManagerPermission::AuditRead->value])
                ->where('id','>',$after)->orderBy('id')->limit($limit)->get(['id','permission','resource_id','resource_revision','occurred_at'])->map(fn($row)=>(array)$row)->all();
            $this->audit($actor,BranchManagerPermission::AuditRead,$branch->id->value,$branch->revision);
            return $rows;
        });
    }
}
