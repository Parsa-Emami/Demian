<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;

final readonly class ProvisioningPlan
{
    public function __construct(
        public TenantId $tenantId,
        public OrganizationName $name,
        public StaffId $ownerId,
        public MembershipId $ownerMembershipId,
        public BranchId $branchId,
        public OrganizationName $branchName,
        public HostName $host,
    ) {}

    public function fingerprint(): string
    {
        return hash('sha256',json_encode(['v'=>1,'tenant'=>$this->tenantId->value,'name'=>$this->name->value,'owner'=>$this->ownerId->value,'membership'=>$this->ownerMembershipId->value,'branch'=>$this->branchId->value,'branch_name'=>$this->branchName->value,'host'=>$this->host->value],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    }
}
