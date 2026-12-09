<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\Staff\MembershipId;
use SensitiveParameter;

interface StaffSessionService
{
    public function signIn(string $host,string $login,#[SensitiveParameter] string $password,MembershipId $membershipId): StaffSessionGrant;

    public function authenticate(string $host,#[SensitiveParameter] string $token): ResolvedTenant;

    public function rotate(string $host,#[SensitiveParameter] string $token): StaffSessionGrant;

    public function revoke(string $host,#[SensitiveParameter] string $token): void;
}
