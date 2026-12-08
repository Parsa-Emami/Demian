<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Pos;

use SensitiveParameter;

interface PosAdapter
{
    public function verify(string $binding,#[SensitiveParameter] string $raw,string $timestamp,string $keyId,#[SensitiveParameter] string $signature,#[SensitiveParameter] array $keys): PosEventV1;
}
