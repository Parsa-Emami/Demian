<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DateTimeImmutable;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class AuthenticatedStaff
{
    public function __construct(
        public TenantId $tenantId,
        public StaffId $staffId,
        public MembershipId $membershipId,
        public int $membershipRevision,
        public DateTimeImmutable $expiresAt,
    ) {
        if ($membershipRevision<1) throw new InvalidArgumentException('Invalid authenticated membership revision.');
    }
}
