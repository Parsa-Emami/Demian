<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use Domain\Tenancy\Branding\BrandTokens;

/** Single public build profile, never selects a tenant or reads a private record. */
final class PublicBrandProfile
{
    public static function encoded(): string
    {
        try {
            $path=config_path('static-brand-profile.json');
            if (!is_file($path) || filesize($path)>2048) return '';
            $value=json_decode(file_get_contents($path),true,8,JSON_THROW_ON_ERROR);
            if ($value===null) return '';
            return json_encode((new BrandTokens($value))->values,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        } catch (\DomainException|\JsonException|\TypeError) {return '';}
    }
}
