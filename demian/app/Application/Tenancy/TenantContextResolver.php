<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use DomainException;
use InvalidArgumentException;

final readonly class TenantContextResolver
{
    public function __construct(private TenantContextReader $reader,private Clock $clock) {}

    public function establish(string $rawHost,?AuthenticatedStaff $actor): ResolvedTenant
    {
        try { $host=new HostName($rawHost); }
        catch (InvalidArgumentException) { throw new ContextDenied(); }
        if ($actor===null || $actor->expiresAt<=$this->clock->now()) throw new ContextDenied();
        $facts=$this->reader->read($host,$actor);
        if ($facts===null) throw new ContextDenied();
        $at=$this->clock->now();
        $tenant=$facts->tenant->snapshot();
        $membership=$facts->membership->snapshot();
        if ($facts->host->value!==$host->value || $facts->verifiedAt>$at || $facts->revokedAt!==null
            || $actor->expiresAt<=$at || !$tenant->id->equals($actor->tenantId)
            || !$membership->tenantId->equals($actor->tenantId) || !$membership->id->equals($actor->membershipId)
            || $membership->revision!==$actor->membershipRevision) throw new ContextDenied();
        try {
            $facts->membership->requireUsable($facts->tenant,Scope::tenant($actor->tenantId),$actor->staffId,$facts->branch);
        } catch (DomainException) { throw new ContextDenied(); }
        return new ResolvedTenant($host,$tenant->id,$membership->staffId,$membership->id,$membership->role,$membership->branchId,$tenant->revision,$membership->revision,$facts->branch?->snapshot()->revision);
    }
}
