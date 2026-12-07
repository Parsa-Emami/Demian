<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Application\Tenancy\AdminPermission;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\OrganizationAdminPolicy;
use App\Application\Tenancy\ResolvedTenant;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use PHPUnit\Framework\TestCase;

final class OrganizationAdminPolicyTest extends TestCase
{
    public function test_role_permission_tenant_and_branch_scope_matrix(): void
    {
        $p=new OrganizationAdminPolicy();
        $a=new TenantId('12345678-1234-4abc-8def-123456789ab1');
        $b=new TenantId('12345678-1234-4abc-8def-123456789ab2');
        $branch=new BranchId('22345678-1234-4abc-8def-123456789ab1');
        $staff=new StaffId('32345678-1234-4abc-8def-123456789ab1');
        $member=new MembershipId('42345678-1234-4abc-8def-123456789ab1');
        $allowed=['admin.dashboard.read','admin.branch.list','admin.branch.register','admin.branch.transition','admin.staff.list','admin.staff.invite','admin.staff.transition','admin.audit.read'];
        foreach (StaffRole::cases() as $role) foreach ([null,$branch] as $scope) foreach ([$a,$b] as $target) foreach (AdminPermission::cases() as $permission) {
            $actor=new ResolvedTenant(new HostName('cafe.example.test'),$a,$staff,$member,$role,$scope,2,2,$scope===null?null:2);
            $actual=true;
            try { $p->requirePermission($actor,$target,$permission); } catch (ContextDenied) { $actual=false; }
            self::assertSame($role===StaffRole::OrganizationAdmin && $scope===null && $target===$a && in_array($permission->value,$allowed,true),$actual,$role->value.' '.$permission->value);
        }
        foreach (StaffRole::cases() as $role) {
            $actual=true;
            try { $p->requireSubordinate($role); } catch (ContextDenied) { $actual=false; }
            self::assertSame(in_array($role,[StaffRole::BranchManager,StaffRole::Cashier],true),$actual);
        }
    }
}
