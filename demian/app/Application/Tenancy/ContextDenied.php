<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DomainException;

final class ContextDenied extends DomainException
{
    public function __construct()
    {
        parent::__construct('Tenant context unavailable.');
    }
}
