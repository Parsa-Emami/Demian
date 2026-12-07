<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DateTimeImmutable;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class LegacyMigrationApproval
{
    public function __construct(
        public TenantId $tenantId,
        public int $tenantRevision,
        public string $snapshotDigest,
        public string $ownershipEvidence,
        public string $restoreEvidence,
        public DateTimeImmutable $checkedAt,
    ) {
        if ($tenantRevision<1) throw new InvalidArgumentException('Invalid migration revision.');
        foreach ([$snapshotDigest,$ownershipEvidence,$restoreEvidence] as $digest) {
            if (!preg_match('/\A[0-9a-f]{64}\z/D',$digest)) throw new InvalidArgumentException('Invalid migration evidence digest.');
        }
    }
}
