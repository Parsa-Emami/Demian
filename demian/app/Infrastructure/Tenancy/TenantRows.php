<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantSnapshot;
use Domain\Tenancy\TenantState;
use Illuminate\Support\Facades\DB;

final class TenantRows
{
    public static function stamp(DateTimeImmutable $at): string
    {
        return $at->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.u\Z');
    }

    public static function parseTimestamp(string $value): DateTimeImmutable
    {
        $date=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s.u\Z',$value,new DateTimeZone('UTC'));
        if (!$date || self::stamp($date)!==$value) throw new TenantConcurrencyConflict('Invalid stored timestamp.');
        return $date;
    }

    public static function tenant(object $row): Tenant
    {
        return Tenant::restore(new TenantSnapshot(new TenantId($row->id),new OrganizationName($row->name),TenantState::from($row->state),(int)$row->revision,self::parseTimestamp($row->created_at),self::parseTimestamp($row->changed_at)));
    }

    public static function branch(object $row): Branch
    {
        return Branch::restore(new BranchSnapshot(new TenantId($row->tenant_id),new BranchId($row->id),new OrganizationName($row->name),BranchState::from($row->state),(int)$row->revision,self::parseTimestamp($row->created_at),self::parseTimestamp($row->changed_at)));
    }

    public static function membership(object $row): StaffMembership
    {
        return StaffMembership::restore(new MembershipSnapshot(new TenantId($row->tenant_id),new MembershipId($row->id),new StaffId($row->staff_id),StaffRole::from($row->role),$row->branch_id===null?null:new BranchId($row->branch_id),MembershipState::from($row->state),(int)$row->revision,self::parseTimestamp($row->created_at),self::parseTimestamp($row->changed_at)));
    }

    public static function activeParent(Tenant $supplied,Scope $scope): Tenant
    {
        $supplied->requireActiveTenant($scope);
        $row=DB::table('dea_tenants')->where('id',$scope->tenantId()->value)->lockForUpdate()->first();
        if (!$row) throw new TenantConcurrencyConflict('Tenant does not exist.');
        $current=self::tenant($row);
        $current->requireActiveTenant($scope);
        if ($current->snapshot()->revision!==$supplied->snapshot()->revision) throw new TenantConcurrencyConflict('Stale tenant snapshot.');
        return $current;
    }

    public static function relatedBranch(Tenant $tenant,Scope $scope,?BranchId $id,bool $active): ?Branch
    {
        if ($id===null) return null;
        $row=DB::table('dea_branches')->where('tenant_id',$scope->tenantId()->value)->where('id',$id->value)->lockForUpdate()->first();
        if (!$row) throw new TenantConcurrencyConflict('Scoped branch does not exist.');
        $branch=self::branch($row);
        if ($active) $branch->requireActive($tenant,$scope);
        else $branch->requireOwnership($tenant,$scope);
        return $branch;
    }

    public static function nextRevision(int $old,int $expected,int $next): void
    {
        if ($expected<1 || $expected===PHP_INT_MAX || $old!==$expected || $next!==$expected+1) throw new TenantConcurrencyConflict('Stale or invalid revision.');
    }
}
