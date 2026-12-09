<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use DateTimeImmutable;
use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class ProvisioningApproval
{
    public function __construct(
        public TenantId $tenantId,
        public HostName $host,
        public string $planDigest,
        public string $evidenceDigest,
        public DateTimeImmutable $checkedAt,
    ) {
        foreach ([$planDigest,$evidenceDigest] as $digest) {
            if (!preg_match('/\A[0-9a-f]{64}\z/D',$digest)) throw new InvalidArgumentException('Invalid approval digest.');
        }
    }
}
