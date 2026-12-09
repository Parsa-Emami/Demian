<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Infrastructure\Tenancy\BrandMedia\SafeBrandImage;
use Domain\Tenancy\Branding\BrandTypography;

final class PublicBrandMedia
{
    public static function encoded(): string
    {
        try {
            $path=config_path('static-brand-media.json');
            if (!is_file($path) || filesize($path)>2048) return '';
            $v=json_decode(file_get_contents($path),true,8,JSON_THROW_ON_ERROR);
            if ($v===null || !is_array($v)) return '';
            $keys=array_keys($v);sort($keys);
            if ($keys!==['font','logo'] || !is_string($v['font'])) return '';
            $font=(new BrandTypography($v['font']))->font;$logo=null;
            if ($v['logo']!==null) {
                if (!is_array($v['logo'])) return '';
                $keys=array_keys($v['logo']);sort($keys);
                if ($keys!==['rights_digest','sha256'] || !is_string($v['logo']['sha256']) || !is_string($v['logo']['rights_digest']) ||
                    !preg_match('/\A[0-9a-f]{64}\z/D',$v['logo']['rights_digest']) || $v['logo']['rights_digest']===str_repeat('0',64)) return '';
                $file=config_path('public-brand-logo.png');
                if (!is_file($file) || filesize($file)>SafeBrandImage::MAX_BYTES) return '';
                $bytes=file_get_contents($file);SafeBrandImage::validatePng($bytes);
                if (!hash_equals(hash('sha256',$bytes),$v['logo']['sha256'])) return '';
                $logo=['mime'=>'image/png','sha256'=>$v['logo']['sha256'],'base64'=>base64_encode($bytes)];
            }
            return json_encode(['font'=>$font,'logo'=>$logo],JSON_THROW_ON_ERROR);
        } catch (\DomainException|\JsonException|\TypeError) {return '';}
    }
}
