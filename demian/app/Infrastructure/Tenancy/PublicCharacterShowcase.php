<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use Domain\Tenancy\Branding\CharacterCatalog;
final class PublicCharacterShowcase
{
    public static function encoded(): string
    {
        try {
            $path=config_path('static-character-showcase.json');
            if (!is_file($path) || filesize($path)>1024) return '';
            $v=json_decode(file_get_contents($path),true,8,JSON_THROW_ON_ERROR);
            if ($v===null || !is_array($v) || count($v)!==2 || ($v['schema']??null)!==1 || !is_array($v['slugs']??null)) return '';
            $catalog=new CharacterCatalog($v['slugs'],array_keys((new CharacterPackInspector())->installed()));
            return json_encode(['schema'=>1,'slugs'=>$catalog->slugs],JSON_THROW_ON_ERROR);
        } catch (\DomainException|\JsonException|\TypeError) {return '';}
    }
}
