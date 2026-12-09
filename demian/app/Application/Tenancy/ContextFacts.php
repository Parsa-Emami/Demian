<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DateTimeImmutable;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Tenant;

final readonly class ContextFacts
{
    public function __construct(
        public HostName $host,
        public DateTimeImmutable $verifiedAt,
        public ?DateTimeImmutable $revokedAt,
        public Tenant $tenant,
        public StaffMembership $membership,
        public ?Branch $branch,
    ) {}
}
