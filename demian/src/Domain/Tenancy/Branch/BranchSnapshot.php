<?php

declare(strict_types=1);

namespace Domain\Tenancy\Branch;

use DateTimeImmutable;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class BranchSnapshot
{
    public function __construct(
        public TenantId $tenantId,
        public BranchId $id,
        public OrganizationName $name,
        public BranchState $state,
        public int $revision,
        public DateTimeImmutable $createdAt,
        public DateTimeImmutable $changedAt,
    ) {
        if ($revision<1 || $changedAt<$createdAt
            || ($state===BranchState::Pending && ($revision!==1 || $changedAt!=$createdAt))
            || ($state===BranchState::Active && ($revision<2 || $revision%2!==0))
            || ($state===BranchState::Suspended && ($revision<3 || $revision%2!==1))
            || ($state===BranchState::Archived && ($revision<2 || $revision%2!==0))) {
            throw new InvalidArgumentException('Invalid branch snapshot.');
        }
    }
}
