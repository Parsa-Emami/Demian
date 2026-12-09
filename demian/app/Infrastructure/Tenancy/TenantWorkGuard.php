<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use Illuminate\Support\Facades\DB;

final class TenantWorkGuard
{
    public function lock(TenantId $id): ?Tenant
    {
        $row=DB::table('dea_tenants')->where('id',$id->value)->lockForUpdate()->first();
        return $row?TenantRows::tenant($row):null;
    }

    public function matches(?Tenant $tenant,int $revision): bool
    {
        return $tenant!==null && $revision>0 && $tenant->snapshot()->state===TenantState::Active && $tenant->snapshot()->revision===$revision;
    }

    public function requireCurrent(Scope $scope,TenantId $id,int $revision): Tenant
    {
        $scope->requireTenant($id);
        $tenant=$this->lock($id);
        if (!$this->matches($tenant,$revision)) throw new ContextDenied();
        return $tenant;
    }
}
