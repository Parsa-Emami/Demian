<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use SensitiveParameter;

final class DatabaseIdentityProvisioner
{
    public static function validLogin(string $login): bool
    {
        return preg_match('/\A[a-z0-9][a-z0-9._-]{2,63}\z/D',$login)===1;
    }

    public static function validPassword(#[SensitiveParameter] string $password): bool
    {
        return strlen($password)>=12 && strlen($password)<=72 && !str_contains($password,"\0");
    }

    public function createStaff(Scope $scope,StaffId $id,string $login,#[SensitiveParameter] string $password): void
    {
        $scope->requirePlatform();
        if (!self::validLogin($login) || !self::validPassword($password)) throw new InvalidArgumentException('Invalid staff credential.');
        $hash=password_hash($password,PASSWORD_BCRYPT,['cost'=>12]);
        try {
            DB::table('dea_identities')->insert(['id'=>$id->value,'kind'=>'staff','login'=>$login,'password_hash'=>$hash,'enabled'=>true]);
        } catch (UniqueConstraintViolationException) { throw new TenantConcurrencyConflict('Identity already exists.'); }
    }

    public function createPlayer(Scope $scope,StaffId $id): void
    {
        $scope->requirePlatform();
        try {
            DB::table('dea_identities')->insert(['id'=>$id->value,'kind'=>'player','login'=>null,'password_hash'=>null,'enabled'=>true]);
        } catch (UniqueConstraintViolationException) { throw new TenantConcurrencyConflict('Identity already exists.'); }
    }

    public function linkPlayer(Scope $platform,Tenant $tenant,TenantId $membershipId,StaffId $identityId): void
    {
        $platform->requirePlatform();
        DB::transaction(function () use ($tenant,$membershipId,$identityId): void {
            $identity=DB::table('dea_identities')->where('id',$identityId->value)->where('kind','player')->where('enabled',true)->lockForUpdate()->first();
            if (!$identity) throw new TenantConcurrencyConflict('Player identity unavailable.');
            $current=TenantRows::activeParent($tenant,Scope::tenant($tenant->snapshot()->id));
            try {
                DB::table('dea_player_memberships')->insert(['tenant_id'=>$current->snapshot()->id->value,'id'=>$membershipId->value,'identity_id'=>$identityId->value,'state'=>'active']);
            } catch (UniqueConstraintViolationException) { throw new TenantConcurrencyConflict('Player membership already exists.'); }
        });
    }

    public function findPlayer(Tenant $tenant,Scope $scope,TenantId $membershipId): ?string
    {
        return DB::transaction(function () use ($tenant,$scope,$membershipId): ?string {
            TenantRows::activeParent($tenant,$scope);
            $row=DB::table('dea_player_memberships')->where('tenant_id',$scope->tenantId()->value)->where('id',$membershipId->value)->where('state','active')->first();
            if (!$row) return null;
            $identity=DB::table('dea_identities')->where('id',$row->identity_id)->where('kind','player')->where('enabled',true)->first();
            return $identity? $identity->id:null;
        });
    }
}
