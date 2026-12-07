<?php

declare(strict_types=1);

namespace Domain\Tenancy;

enum ScopeKind: string
{
    case Platform = 'platform';
    case Tenant = 'tenant';
}
