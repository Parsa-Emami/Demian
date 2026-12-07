<?php

declare(strict_types=1);

namespace Domain\Tenancy\Staff;

use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;

interface StaffMembershipRepository
{
    public function find(Tenant $tenant,Scope $scope,MembershipId $id): ?StaffMembership;

    public function insert(Tenant $tenant,Scope $scope,StaffMembership $membership): void;

    public function replace(Tenant $tenant,Scope $scope,StaffMembership $membership,int $expectedRevision): void;
}
