<?php

declare(strict_types=1);

namespace Domain\Tenancy\Staff;

use DateTimeImmutable;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class MembershipSnapshot
{
    public function __construct(
        public TenantId $tenantId,
        public MembershipId $id,
        public StaffId $staffId,
        public StaffRole $role,
        public ?BranchId $branchId,
        public MembershipState $state,
        public int $revision,
        public DateTimeImmutable $createdAt,
        public DateTimeImmutable $changedAt,
    ) {
        if ($role->isBranchScoped()!==($branchId!==null) || $revision<1 || $changedAt<$createdAt
            || ($state===MembershipState::Invited && ($revision!==1 || $changedAt!=$createdAt))
            || ($state===MembershipState::Active && ($revision<2 || $revision%2!==0))
            || ($state===MembershipState::Suspended && ($revision<3 || $revision%2!==1))
            || ($state===MembershipState::Revoked && $revision<2)) {
            throw new InvalidArgumentException('Invalid staff membership snapshot.');
        }
    }
}
