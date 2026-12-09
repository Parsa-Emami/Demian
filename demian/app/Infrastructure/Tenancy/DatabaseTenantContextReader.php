<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\AuthenticatedStaff;
use App\Application\Tenancy\ContextFacts;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\TenantContextReader;
use Illuminate\Support\Facades\DB;

final class DatabaseTenantContextReader implements TenantContextReader
{
    public function read(HostName $host,AuthenticatedStaff $actor): ?ContextFacts
    {
        return DB::transaction(function () use ($host,$actor): ?ContextFacts {
            $tenantId=$actor->tenantId->value;
            $mapping=DB::table('dea_verified_hosts')->where('host',$host->value)->where('tenant_id',$tenantId)->lockForUpdate()->first();
            if (!$mapping || $mapping->host!==$host->value || $mapping->tenant_id!==$tenantId || $mapping->revoked_at!==null) return null;
            $tenantRow=DB::table('dea_tenants')->where('id',$tenantId)->lockForUpdate()->first();
            if (!$tenantRow) return null;
            $member=DB::table('dea_staff_memberships')->where('tenant_id',$tenantId)->where('id',$actor->membershipId->value)->where('staff_id',$actor->staffId->value)->lockForUpdate()->first();
            if (!$member) return null;
            $branch=null;
            if ($member->branch_id!==null) {
                $row=DB::table('dea_branches')->where('tenant_id',$tenantId)->where('id',$member->branch_id)->lockForUpdate()->first();
                if (!$row) return null;
                $branch=TenantRows::branch($row);
            }
            return new ContextFacts($host,TenantRows::parseTimestamp($mapping->verified_at),null,TenantRows::tenant($tenantRow),TenantRows::membership($member),$branch);
        });
    }
}
