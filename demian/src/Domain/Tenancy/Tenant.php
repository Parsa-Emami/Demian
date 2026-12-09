<?php

declare(strict_types=1);

namespace Domain\Tenancy;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\Events\V1\TenantRegistered;
use Domain\Tenancy\Events\V1\TenantStateChanged;
use DomainException;

final readonly class Tenant
{
    private function __construct(private TenantSnapshot $snapshot, private array $events) {}

    public static function register(Scope $scope, TenantId $id, OrganizationName $name, DateTimeImmutable $at): self
    {
        $scope->requirePlatform();
        $at = $at->setTimezone(new DateTimeZone('UTC'));
        return new self(new TenantSnapshot($id, $name, TenantState::Pending, 1, $at, $at), [new TenantRegistered($id)]);
    }

    public static function restore(TenantSnapshot $snapshot): self
    {
        return new self($snapshot, []);
    }

    public function snapshot(): TenantSnapshot
    {
        return $this->snapshot;
    }

    public function events(): array
    {
        return $this->events;
    }

    public function transition(Scope $scope, TenantState $next, DateTimeImmutable $at): self
    {
        $scope->requirePlatform();
        $current = $this->snapshot;
        if (!$current->state->allows($next) || $at < $current->changedAt || $current->revision === PHP_INT_MAX) {
            throw new DomainException('Invalid tenant lifecycle transition.');
        }
        $at = $at->setTimezone(new DateTimeZone('UTC'));
        $revision = $current->revision + 1;
        $snapshot = new TenantSnapshot($current->id, $current->name, $next, $revision, $current->createdAt, $at);
        return new self($snapshot, [...$this->events, new TenantStateChanged($current->id, $current->state, $next, $revision)]);
    }

    public function requireActiveTenant(Scope $scope): void
    {
        $scope->requireTenant($this->snapshot->id);
        if ($this->snapshot->state !== TenantState::Active) {
            throw new DomainException('Tenant is not active.');
        }
    }
}
