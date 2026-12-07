<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class DatabaseStaffMembershipRepository implements StaffMembershipRepository
{
    public function find(Tenant $tenant,Scope $scope,MembershipId $id): ?StaffMembership
    {
        return DB::transaction(function () use ($tenant,$scope,$id): ?StaffMembership {
            $current=TenantRows::activeParent($tenant,$scope);
            $row=DB::table('dea_staff_memberships')->where('tenant_id',$scope->tenantId()->value)->where('id',$id->value)->first();
            if (!$row) return null;
            $member=TenantRows::membership($row);
            TenantRows::relatedBranch($current,$scope,$member->snapshot()->branchId,false);
            return $member;
        });
    }

    public function insert(Tenant $tenant,Scope $scope,StaffMembership $membership): void
    {
        DB::transaction(function () use ($tenant,$scope,$membership): void {
            $current=TenantRows::activeParent($tenant,$scope);
            $s=$membership->snapshot();
            $scope->requireTenant($s->tenantId);
            $branch=TenantRows::relatedBranch($current,$scope,$s->branchId,true);
            if ($s->revision!==1 || $s->state!==MembershipState::Invited || $s->createdAt<$current->snapshot()->changedAt || ($branch!==null && $s->createdAt<$branch->snapshot()->changedAt)) throw new TenantConcurrencyConflict('Expected new invited membership.');
            try {
                DB::table('dea_staff_memberships')->insert(['tenant_id'=>$s->tenantId->value,'id'=>$s->id->value,'staff_id'=>$s->staffId->value,'role'=>$s->role->value,'branch_id'=>$s->branchId?->value,'state'=>$s->state->value,'revision'=>$s->revision,'created_at'=>TenantRows::stamp($s->createdAt),'changed_at'=>TenantRows::stamp($s->changedAt)]);
            } catch (UniqueConstraintViolationException) {
                throw new TenantConcurrencyConflict('Membership identity or role scope already exists.');
            }
        });
    }

    public function replace(Tenant $tenant,Scope $scope,StaffMembership $membership,int $expectedRevision): void
    {
        DB::transaction(function () use ($tenant,$scope,$membership,$expectedRevision): void {
            $current=TenantRows::activeParent($tenant,$scope);
            $s=$membership->snapshot();
            $scope->requireTenant($s->tenantId);
            $branch=TenantRows::relatedBranch($current,$scope,$s->branchId,$s->state===MembershipState::Active);
            $query=DB::table('dea_staff_memberships')->where('tenant_id',$scope->tenantId()->value)->where('id',$s->id->value);
            $row=(clone $query)->lockForUpdate()->first();
            if (!$row) throw new TenantConcurrencyConflict('Scoped membership not found.');
            $old=TenantRows::membership($row)->snapshot();
            TenantRows::nextRevision($old->revision,$expectedRevision,$s->revision);
            if (!$old->state->allows($s->state) || !$old->staffId->equals($s->staffId) || $old->role!==$s->role || $old->branchId?->value!==$s->branchId?->value || $old->createdAt!=$s->createdAt || $s->changedAt<$old->changedAt || $s->changedAt<$current->snapshot()->changedAt || ($branch!==null && $s->changedAt<$branch->snapshot()->changedAt)) throw new TenantConcurrencyConflict('Invalid membership replacement.');
            if ($query->where('revision',$expectedRevision)->update(['state'=>$s->state->value,'revision'=>$s->revision,'changed_at'=>TenantRows::stamp($s->changedAt)])!==1) throw new TenantConcurrencyConflict('Concurrent membership write.');
        });
    }
}
