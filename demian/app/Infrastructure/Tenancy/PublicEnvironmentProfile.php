<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use Domain\Tenancy\Branding\EnvironmentProfile;
final class PublicEnvironmentProfile
{
    public static function encoded(): string
    {
        try {
            $path=config_path('static-environment-profile.json');
            if (!is_file($path) || filesize($path)>512) return '';
            $value=json_decode(file_get_contents($path),true,8,JSON_THROW_ON_ERROR);
            if ($value===null) return '';
            return json_encode((new EnvironmentProfile($value))->values,JSON_THROW_ON_ERROR);
        } catch (\DomainException|\JsonException|\TypeError) {return '';}
    }
}
