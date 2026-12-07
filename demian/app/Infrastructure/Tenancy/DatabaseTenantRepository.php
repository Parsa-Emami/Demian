<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class DatabaseTenantRepository implements TenantRepository
{
    public function find(Scope $scope,TenantId $id): ?Tenant
    {
        $scope->requirePlatform();
        $row=DB::table('dea_tenants')->where('id',$id->value)->first();
        return $row?TenantRows::tenant($row):null;
    }

    public function insert(Scope $scope,Tenant $tenant): void
    {
        $scope->requirePlatform();
        $s=$tenant->snapshot();
        if ($s->revision!==1 || $s->state!==TenantState::Pending) throw new TenantConcurrencyConflict('Expected new pending tenant.');
        try {
            DB::table('dea_tenants')->insert(['id'=>$s->id->value,'name'=>$s->name->value,'state'=>$s->state->value,'revision'=>$s->revision,'created_at'=>TenantRows::stamp($s->createdAt),'changed_at'=>TenantRows::stamp($s->changedAt)]);
        } catch (UniqueConstraintViolationException) {
            throw new TenantConcurrencyConflict('Tenant identity already exists.');
        }
    }

    public function replace(Scope $scope,Tenant $tenant,int $expectedRevision): void
    {
        $scope->requirePlatform();
        $s=$tenant->snapshot();
        DB::transaction(function () use ($s,$expectedRevision): void {
            $query=DB::table('dea_tenants')->where('id',$s->id->value);
            $row=(clone $query)->lockForUpdate()->first();
            if (!$row) throw new TenantConcurrencyConflict('Tenant not found.');
            $old=TenantRows::tenant($row)->snapshot();
            TenantRows::nextRevision($old->revision,$expectedRevision,$s->revision);
            if (!$old->state->allows($s->state) || $old->name->value!==$s->name->value || $old->createdAt!=$s->createdAt || $s->changedAt<$old->changedAt) throw new TenantConcurrencyConflict('Invalid tenant replacement.');
            if ($query->where('revision',$expectedRevision)->update(['state'=>$s->state->value,'revision'=>$s->revision,'changed_at'=>TenantRows::stamp($s->changedAt)])!==1) throw new TenantConcurrencyConflict('Concurrent tenant write.');
        });
    }
}
