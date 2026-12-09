<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class DatabaseBranchRepository implements BranchRepository
{
    public function find(Tenant $tenant,Scope $scope,BranchId $id): ?Branch
    {
        return DB::transaction(function () use ($tenant,$scope,$id): ?Branch {
            TenantRows::activeParent($tenant,$scope);
            $row=DB::table('dea_branches')->where('tenant_id',$scope->tenantId()->value)->where('id',$id->value)->first();
            return $row?TenantRows::branch($row):null;
        });
    }

    public function insert(Tenant $tenant,Scope $scope,Branch $branch): void
    {
        DB::transaction(function () use ($tenant,$scope,$branch): void {
            $current=TenantRows::activeParent($tenant,$scope);
            $branch->requireOwnership($current,$scope);
            $s=$branch->snapshot();
            if ($s->revision!==1 || $s->state!==BranchState::Pending || $s->createdAt<$current->snapshot()->changedAt) throw new TenantConcurrencyConflict('Expected new pending branch.');
            try {
                DB::table('dea_branches')->insert(['tenant_id'=>$s->tenantId->value,'id'=>$s->id->value,'name'=>$s->name->value,'state'=>$s->state->value,'revision'=>$s->revision,'created_at'=>TenantRows::stamp($s->createdAt),'changed_at'=>TenantRows::stamp($s->changedAt)]);
            } catch (UniqueConstraintViolationException) {
                throw new TenantConcurrencyConflict('Branch identity already exists in tenant.');
            }
        });
    }

    public function replace(Tenant $tenant,Scope $scope,Branch $branch,int $expectedRevision): void
    {
        DB::transaction(function () use ($tenant,$scope,$branch,$expectedRevision): void {
            $current=TenantRows::activeParent($tenant,$scope);
            $branch->requireOwnership($current,$scope);
            $s=$branch->snapshot();
            $query=DB::table('dea_branches')->where('tenant_id',$scope->tenantId()->value)->where('id',$s->id->value);
            $row=(clone $query)->lockForUpdate()->first();
            if (!$row) throw new TenantConcurrencyConflict('Scoped branch not found.');
            $old=TenantRows::branch($row)->snapshot();
            TenantRows::nextRevision($old->revision,$expectedRevision,$s->revision);
            if (!$old->state->allows($s->state) || $old->name->value!==$s->name->value || $old->createdAt!=$s->createdAt || $s->changedAt<$old->changedAt || $s->changedAt<$current->snapshot()->changedAt) throw new TenantConcurrencyConflict('Invalid branch replacement.');
            if ($query->where('revision',$expectedRevision)->update(['state'=>$s->state->value,'revision'=>$s->revision,'changed_at'=>TenantRows::stamp($s->changedAt)])!==1) throw new TenantConcurrencyConflict('Concurrent branch write.');
        });
    }
}
