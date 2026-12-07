<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\TenantPermissionPolicy;
use DateTimeImmutable;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use PHPUnit\Framework\TestCase;

final class TenantPermissionMatrixTest extends TestCase
{
    private function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }
    private function tenant(int $n): TenantId { return new TenantId($this->uuid(1,$n)); }
    private function branch(int $n): BranchId { return new BranchId($this->uuid(2,$n)); }
    private function staff(int $n): StaffId { return new StaffId($this->uuid(3,$n)); }
    private function member(int $n): MembershipId { return new MembershipId($this->uuid(4,$n)); }

    private function checkDecision(bool $expected,callable $operation,string $label): void
    {
        $allowed=true;
        try { $operation(); } catch (ContextDenied) { $allowed=false; }
        self::assertSame($expected,$allowed,$label);
    }

    public function test_every_role_permission_and_target_scope_is_explicit(): void
    {
        $p=new TenantPermissionPolicy();
        $now=new DateTimeImmutable('2026-12-07T12:00:00Z');
        foreach (StaffRole::cases() as $role) {
            $actor=new ResolvedTenant(new HostName('cafe.example.test'),$this->tenant(1),$this->staff(1),$this->member(1),$role,$role->isBranchScoped()?$this->branch(1):null,2,2,$role->isBranchScoped()?2:null);
            $org=in_array($role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true);
            foreach (Permission::cases() as $permission) {
                foreach ([1,2] as $tenant) {
                    $label=$role->value.' '.$permission->value.' tenant '.$tenant;
                    $this->checkDecision($tenant===1 && $org && $permission===Permission::TenantRead,fn()=>$p->tenant($actor,$this->tenant($tenant),$permission),$label);
                    foreach ([1,2] as $branch) {
                        $b=new BranchSnapshot($this->tenant($tenant),$this->branch($branch),new OrganizationName('Branch'),BranchState::Active,2,$now,$now);
                        $branchAllowed=$tenant===1 && (($org && in_array($permission,[Permission::BranchRead,Permission::BranchTransition],true)) || (!$org && $branch===1 && $permission===Permission::BranchRead));
                        $this->checkDecision($branchAllowed,fn()=>$p->branch($actor,$b,$permission),$label.' branch '.$branch);
                    }
                    foreach (StaffRole::cases() as $targetRole) foreach ($targetRole->isBranchScoped()?[1,2]:[null] as $targetBranch) foreach ([1,2] as $staff) foreach ([1,2] as $membership) {
                        $m=new MembershipSnapshot($this->tenant($tenant),$this->member($membership),$this->staff($staff),$targetRole,$targetBranch===null?null:$this->branch($targetBranch),MembershipState::Active,2,$now,$now);
                        $subordinate=$role===StaffRole::BranchManager && $targetRole===StaffRole::Cashier && $targetBranch===1;
                        $read=$permission===Permission::MembershipRead && ($org || $subordinate || ($staff===1 && $membership===1));
                        $write=in_array($permission,[Permission::MembershipInvite,Permission::MembershipTransition],true) && $staff!==1 && ($role===StaffRole::OrganizationOwner || ($role===StaffRole::OrganizationAdmin && in_array($targetRole,[StaffRole::BranchManager,StaffRole::Cashier],true)) || $subordinate);
                        $this->checkDecision($tenant===1 && ($read || $write),fn()=>$p->membership($actor,$m,$permission),$label.' '.$targetRole->value.' branch '.($targetBranch??'org').' staff '.$staff.' membership '.$membership);
                    }
                }
            }
            $this->checkDecision(false,fn()=>$p->platform($actor),$role->value.' platform');
        }
    }
}
