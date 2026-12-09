<?php

declare(strict_types=1);

namespace Domain\Tenancy;

use DateTimeImmutable;
use InvalidArgumentException;

final readonly class TenantSnapshot
{
    public function __construct(
        public TenantId $id,
        public OrganizationName $name,
        public TenantState $state,
        public int $revision,
        public DateTimeImmutable $createdAt,
        public DateTimeImmutable $changedAt,
    ) {
        if ($revision < 1 || $changedAt < $createdAt
            || ($state === TenantState::Pending && ($revision !== 1 || $changedAt != $createdAt))
            || ($state === TenantState::Active && ($revision < 2 || $revision % 2 !== 0))
            || ($state === TenantState::Suspended && ($revision < 3 || $revision % 2 !== 1))
            || ($state === TenantState::Archived && ($revision < 2 || $revision % 2 !== 0))) {
            throw new InvalidArgumentException('Invalid tenant snapshot.');
        }
    }
}
