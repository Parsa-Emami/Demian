<?php

declare(strict_types=1);

namespace Domain\Tenancy\Branch;

use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;

interface BranchRepository
{
    public function find(Tenant $tenant,Scope $scope,BranchId $id): ?Branch;

    public function insert(Tenant $tenant,Scope $scope,Branch $branch): void;

    public function replace(Tenant $tenant,Scope $scope,Branch $branch,int $expectedRevision): void;
}
