<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

interface TenantContextReader
{
    public function read(HostName $host,AuthenticatedStaff $actor): ?ContextFacts;
}
