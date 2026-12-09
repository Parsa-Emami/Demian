<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy\Platform;

use App\Application\Tenancy\Platform\OperatorId;
use App\Application\Tenancy\Platform\PlatformDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use App\Infrastructure\Tenancy\TenantRows;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\UniqueConstraintViolationException;
use SensitiveParameter;

final readonly class OperatorBootstrap
{
    public function __construct(private Clock $clock) {}

    public static function validLogin(string $login): bool
    {
        return preg_match('/\A[a-z0-9][a-z0-9._-]{2,63}\z/D',$login)===1;
    }

    public static function validPassword(#[SensitiveParameter] string $password): bool
    {
        return strlen($password)>=16 && strlen($password)<=72 && !str_contains($password,"\0");
    }

    public function create(Scope $platform,OperatorId $id,string $login,#[SensitiveParameter] string $password,string $publicKey): void
    {
        $platform->requirePlatform();
        if (!self::validLogin($login) || !self::validPassword($password) || strlen($publicKey)>4096) throw new PlatformDenied();
        $key=openssl_pkey_get_public($publicKey);
        $details=$key===false?false:openssl_pkey_get_details($key);
        if (!$details || $details['type']!==OPENSSL_KEYTYPE_EC || ($details['ec']['curve_name']??null)!=='prime256v1') throw new PlatformDenied();
        try {
            DB::transaction(function () use ($id,$login,$password,$details): void {
                DB::table('dea_platform_operators')->insert(['id'=>$id->value,'login'=>$login,'password_hash'=>password_hash($password,PASSWORD_BCRYPT,['cost'=>12]),'public_key'=>$details['key'],'enabled'=>true,'revision'=>1]);
                DB::table('dea_platform_audit')->insert(['operator_id'=>$id->value,'tenant_id'=>null,'action'=>'operator.bootstrap','reason_digest'=>null,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
            });
        } catch (UniqueConstraintViolationException) { throw new PlatformDenied(); }
    }

    public function disable(Scope $platform,OperatorId $id): void
    {
        $platform->requirePlatform();
        DB::transaction(function () use ($id): void {
            $op=DB::table('dea_platform_operators')->where('id',$id->value)->lockForUpdate()->first();
            if (!$op || !$op->enabled || (int)$op->revision>=PHP_INT_MAX) throw new PlatformDenied();
            if (DB::table('dea_platform_operators')->where('id',$id->value)->where('revision',$op->revision)->update(['enabled'=>false,'revision'=>(int)$op->revision+1])!==1) throw new PlatformDenied();
            DB::table('dea_platform_audit')->insert(['operator_id'=>$id->value,'tenant_id'=>null,'action'=>'operator.disabled','reason_digest'=>null,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
        });
    }
}
