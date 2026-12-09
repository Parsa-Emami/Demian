<?php

declare(strict_types=1);

namespace Domain\Tenancy;

use DomainException;

final readonly class Scope
{
    private function __construct(public ScopeKind $kind, private ?TenantId $tenant) {}

    public static function platform(): self
    {
        return new self(ScopeKind::Platform, null);
    }

    public static function tenant(TenantId $id): self
    {
        return new self(ScopeKind::Tenant, $id);
    }

    public function tenantId(): TenantId
    {
        return $this->tenant ?? throw new DomainException('Platform scope cannot perform tenant-scoped operation.');
    }

    public function requireTenant(TenantId $expected): void
    {
        if (!$this->tenantId()->equals($expected)) {
            throw new DomainException('Tenant scope mismatch.');
        }
    }

    public function requirePlatform(): void
    {
        if ($this->kind !== ScopeKind::Platform) {
            throw new DomainException('Tenant scope cannot perform platform operation.');
        }
    }
}
