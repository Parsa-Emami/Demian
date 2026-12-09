<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final readonly class DatabaseTenantProvisioning
{
    public function __construct(
        private TenantRepository $tenants,
        private BranchRepository $branches,
        private StaffMembershipRepository $memberships,
        private Clock $clock,
    ) {}

    private function conflict(): never
    {
        throw new TenantConcurrencyConflict('Provisioning precondition or revision conflict.');
    }

    private function requireOwner(ProvisioningPlan $plan): void
    {
        $row=DB::table('dea_identities')->where('id',$plan->ownerId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
        if (!$row || !is_string($row->password_hash) || password_get_info($row->password_hash)['algoName']!=='bcrypt') $this->conflict();
    }

    private function current(ProvisioningPlan $plan): Tenant
    {
        $row=DB::table('dea_tenants')->where('id',$plan->tenantId->value)->lockForUpdate()->first();
        if (!$row) $this->conflict();
        return TenantRows::tenant($row);
    }

    private function intent(ProvisioningPlan $plan): ?object
    {
        $row=DB::table('dea_provisioning')->where('tenant_id',$plan->tenantId->value)->lockForUpdate()->first();
        if ($row && (!hash_equals($row->plan_digest,$plan->fingerprint()) || $row->owner_id!==$plan->ownerId->value || $row->owner_membership_id!==$plan->ownerMembershipId->value || $row->branch_id!==$plan->branchId->value || $row->branch_name!==$plan->branchName->value || $row->host!==$plan->host->value || $row->locale!=='fa' || $row->timezone!=='Asia/Tehran' || (int)$row->configuration_version!==1 || $row->financial_enabled)) $this->conflict();
        return $row;
    }

    private function audit(Tenant $tenant,string $action,?string $digest=null): void
    {
        $s=$tenant->snapshot();
        DB::table('dea_provisioning_audit')->insert(['tenant_id'=>$s->id->value,'revision'=>$s->revision,'action'=>$action,'evidence_digest'=>$digest,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    public function prepare(Scope $platform,ProvisioningPlan $plan): Tenant
    {
        $platform->requirePlatform();
        LegacyHostBoundary::permitProvisioning($plan->host);
        try {
            return DB::transaction(function () use ($platform,$plan): Tenant {
                $this->requireOwner($plan);
                if ($this->intent($plan)) return $this->current($plan);
                if (DB::table('dea_verified_hosts')->where('host',$plan->host->value)->lockForUpdate()->first()) $this->conflict();
                $tenant=Tenant::register($platform,$plan->tenantId,$plan->name,$this->clock->now());
                $this->tenants->insert($platform,$tenant);
                DB::table('dea_provisioning')->insert(['tenant_id'=>$plan->tenantId->value,'plan_digest'=>$plan->fingerprint(),'owner_id'=>$plan->ownerId->value,'owner_membership_id'=>$plan->ownerMembershipId->value,'branch_id'=>$plan->branchId->value,'branch_name'=>$plan->branchName->value,'host'=>$plan->host->value,'locale'=>'fa','timezone'=>'Asia/Tehran','configuration_version'=>1,'financial_enabled'=>false,'approval_digest'=>null,'approval_checked_at'=>null]);
                $this->audit($tenant,'prepared');
                return $tenant;
            });
        } catch (UniqueConstraintViolationException) { $this->conflict(); }
    }

    public function activate(Scope $platform,ProvisioningPlan $plan,ProvisioningApproval $approval): Tenant
    {
        $platform->requirePlatform();
        LegacyHostBoundary::permitProvisioning($plan->host);
        if (!$approval->tenantId->equals($plan->tenantId) || $approval->host->value!==$plan->host->value || !hash_equals($plan->fingerprint(),$approval->planDigest)) $this->conflict();
        try {
            return DB::transaction(function () use ($platform,$plan,$approval): Tenant {
                $this->requireOwner($plan);
                $intent=$this->intent($plan);
                if (!$intent) $this->conflict();
                $tenant=$this->current($plan);$s=$tenant->snapshot();
                if ($s->state===TenantState::Active && $s->revision===2 && $intent->approval_digest===$approval->evidenceDigest && $intent->approval_checked_at===TenantRows::stamp($approval->checkedAt)) return $tenant;
                $at=$this->clock->now();
                if ($s->state!==TenantState::Pending || $s->revision!==1 || $intent->approval_digest!==null || $approval->checkedAt>$at || $approval->checkedAt<$at->modify('-24 hours') || $approval->checkedAt<$s->createdAt) $this->conflict();
                $active=$tenant->transition($platform,TenantState::Active,$at);
                $this->tenants->replace($platform,$active,1);
                $scope=Scope::tenant($plan->tenantId);
                $branch=Branch::register($active,$scope,$plan->branchId,$plan->branchName,$at);
                $this->branches->insert($active,$scope,$branch);
                $this->branches->replace($active,$scope,$branch->transition($active,$scope,BranchState::Active,$at),1);
                $owner=StaffMembership::invite($active,$scope,$plan->ownerMembershipId,$plan->ownerId,StaffRole::OrganizationOwner,null,$at);
                $this->memberships->insert($active,$scope,$owner);
                $this->memberships->replace($active,$scope,$owner->transition($active,$scope,null,MembershipState::Active,$at),1);
                DB::table('dea_verified_hosts')->insert(['host'=>$plan->host->value,'tenant_id'=>$plan->tenantId->value,'verified_at'=>TenantRows::stamp($at),'revoked_at'=>null]);
                if (DB::table('dea_provisioning')->where('tenant_id',$plan->tenantId->value)->whereNull('approval_digest')->update(['approval_digest'=>$approval->evidenceDigest,'approval_checked_at'=>TenantRows::stamp($approval->checkedAt)])!==1) $this->conflict();
                $this->audit($active,'activated',$approval->evidenceDigest);
                return $active;
            });
        } catch (UniqueConstraintViolationException) { $this->conflict(); }
    }

    public function changeState(Scope $platform,ProvisioningPlan $plan,TenantState $next,int $expectedRevision): Tenant
    {
        $platform->requirePlatform();
        if (!in_array($next,[TenantState::Active,TenantState::Suspended],true) || $expectedRevision<2 || $expectedRevision===PHP_INT_MAX) $this->conflict();
        return DB::transaction(function () use ($platform,$plan,$next,$expectedRevision): Tenant {
            $intent=$this->intent($plan);
            if (!$intent || $intent->approval_digest===null) $this->conflict();
            $tenant=$this->current($plan);$s=$tenant->snapshot();
            $action=$next===TenantState::Active?'resumed':'suspended';
            if ($s->state===$next && $s->revision===$expectedRevision+1 && DB::table('dea_provisioning_audit')->where('tenant_id',$plan->tenantId->value)->where('revision',$s->revision)->where('action',$action)->exists()) return $tenant;
            if ($s->revision!==$expectedRevision || !in_array($s->state,[TenantState::Active,TenantState::Suspended],true) || !$s->state->allows($next)) $this->conflict();
            if ($next===TenantState::Active) {
                if (DB::table('dea_legacy_migrations')->where('tenant_id',$plan->tenantId->value)->lockForUpdate()->first()) $this->conflict();
                $mapping=DB::table('dea_verified_hosts')->where('host',$plan->host->value)->where('tenant_id',$plan->tenantId->value)->lockForUpdate()->first();
                if (!$mapping || $mapping->revoked_at!==null || TenantRows::parseTimestamp($mapping->verified_at)>$this->clock->now()) $this->conflict();
                $owners=DB::table('dea_staff_memberships')->where('tenant_id',$plan->tenantId->value)->where('role','organization_owner')->where('state','active')->whereNull('branch_id')->lockForUpdate()->get();
                $valid=false;
                foreach ($owners as $owner) {
                    $identity=DB::table('dea_identities')->where('id',$owner->staff_id)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
                    if ($identity && is_string($identity->password_hash) && password_get_info($identity->password_hash)['algoName']==='bcrypt') { $valid=true;break; }
                }
                if (!$valid) $this->conflict();
            }
            $changed=$tenant->transition($platform,$next,$this->clock->now());
            $this->tenants->replace($platform,$changed,$expectedRevision);
            $this->audit($changed,$action);
            return $changed;
        });
    }
}
