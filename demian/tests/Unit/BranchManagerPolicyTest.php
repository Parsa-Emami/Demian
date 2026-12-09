<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Application\Tenancy\BranchManagerPermission;
use App\Application\Tenancy\BranchManagerPolicy;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ResolvedTenant;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use PHPUnit\Framework\TestCase;

final class BranchManagerPolicyTest extends TestCase
{
    public function test_explicit_role_tenant_branch_revision_permission_matrix(): void
    {
        $p=new BranchManagerPolicy();
        $a=new TenantId('12345678-1234-4abc-8def-123456789ab1');
        $b=new TenantId('12345678-1234-4abc-8def-123456789ab2');
        $x=new BranchId('22345678-1234-4abc-8def-123456789ab1');
        $y=new BranchId('22345678-1234-4abc-8def-123456789ab2');
        $staff=new StaffId('32345678-1234-4abc-8def-123456789ab1');
        $member=new MembershipId('42345678-1234-4abc-8def-123456789ab1');
        $allowed=['manager.dashboard.read','manager.report.read','manager.cashier.list','manager.cashier.read','manager.cashier.invite','manager.cashier.transition','manager.audit.read'];
        foreach (StaffRole::cases() as $role) foreach ([null,$x,$y] as $scope) foreach ([null,0,2] as $revision) foreach ([$a,$b] as $tenant) foreach ([$x,$y] as $target) foreach (BranchManagerPermission::cases() as $permission) {
            $actor=new ResolvedTenant(new HostName('cafe.example.test'),$a,$staff,$member,$role,$scope,2,2,$revision);
            $actual=true;
            try { $p->requirePermission($actor,$tenant,$target,$permission); } catch (ContextDenied) { $actual=false; }
            self::assertSame($role===StaffRole::BranchManager && $scope!==null && $scope===$target && $revision===2 && $tenant===$a && in_array($permission->value,$allowed,true),$actual,$role->value.' '.$permission->value);
        }
    }
}
