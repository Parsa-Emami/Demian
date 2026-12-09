<?php

declare(strict_types=1);

namespace App\Application\Tenancy\Platform;

use DomainException;

final class PlatformDenied extends DomainException
{
    public function __construct()
    {
        parent::__construct('Platform access unavailable.');
    }
}
