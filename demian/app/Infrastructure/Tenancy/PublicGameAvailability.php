<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use Domain\Tenancy\Branding\GameAvailability;
final class PublicGameAvailability
{
    public static function encoded(): string
    {
        try {
            $path=config_path('static-game-availability.json');
            if (!is_file($path) || filesize($path)>1024) return '';
            $v=json_decode(file_get_contents($path),true,8,JSON_THROW_ON_ERROR);
            if ($v===null || !is_array($v) || count($v)!==2 || ($v['schema']??null)!==1 || !is_array($v['games']??null)) return '';
            $games=(new GameAvailability($v['games']))->games;
            if (!in_array('open-world',$games,true)) return '';
            return json_encode(['schema'=>1,'games'=>$games],JSON_THROW_ON_ERROR);
        } catch (\DomainException|\JsonException|\TypeError) {return '';}
    }
}
