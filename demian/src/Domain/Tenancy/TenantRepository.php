<?php

declare(strict_types=1);

namespace Domain\Tenancy;

interface TenantRepository
{
    public function find(Scope $scope, TenantId $id): ?Tenant;

    public function insert(Scope $scope, Tenant $tenant): void;

    public function replace(Scope $scope, Tenant $tenant, int $expectedRevision): void;
}
