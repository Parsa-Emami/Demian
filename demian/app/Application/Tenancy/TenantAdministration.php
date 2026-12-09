<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantSnapshot;
use SensitiveParameter;

interface TenantAdministration
{
    public function readTenant(string $host,#[SensitiveParameter] string $token,TenantId $id): TenantSnapshot;

    public function readBranch(string $host,#[SensitiveParameter] string $token,BranchId $id): BranchSnapshot;

    public function changeBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,BranchState $next,int $expectedRevision): BranchSnapshot;

    public function readMembership(string $host,#[SensitiveParameter] string $token,MembershipId $id): MembershipSnapshot;

    public function invite(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staffId,StaffRole $role,?BranchId $branch): MembershipSnapshot;

    public function changeMembership(string $host,#[SensitiveParameter] string $token,MembershipId $id,MembershipState $next,int $expectedRevision): MembershipSnapshot;
}
