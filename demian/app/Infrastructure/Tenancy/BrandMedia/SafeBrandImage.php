<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\BrandMedia;

use DomainException;

/** Decode and re-encode bounded raster input; original bytes never persist. */
final class SafeBrandImage
{
    public const MAX_INPUT=524288;
    public const MAX_BYTES=262144;
    public const MAX_SIDE=512;
    public static function normalize(string $bytes,string $declaredMime): array
    {
        if (!extension_loaded('gd') || !extension_loaded('fileinfo') || strlen($bytes)<8 || strlen($bytes)>self::MAX_INPUT ||
            !in_array($declaredMime,['image/png','image/jpeg'],true)) throw new DomainException('Media unavailable.');
        $actual=(new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        $size=@getimagesizefromstring($bytes);
        if ($actual!==$declaredMime || !$size || $size['mime']!==$actual || $size[0]<1 || $size[1]<1 ||
            $size[0]>self::MAX_SIDE || $size[1]>self::MAX_SIDE) throw new DomainException('Invalid media.');
        // PNG input must end at IEND; animated PNG and unknown critical chunks are denied.
        if ($actual==='image/png') self::validatePng($bytes,false);
        elseif (!str_ends_with($bytes,"\xff\xd9")) throw new DomainException('Invalid media.');
        $image=@imagecreatefromstring($bytes);
        if ($image===false) throw new DomainException('Invalid media.');
        try {
            $clean=imagecreatetruecolor($size[0],$size[1]);
            if ($clean===false) throw new DomainException('Invalid media.');
            try {
                imagealphablending($clean,false);imagesavealpha($clean,true);
                if (!imagecopy($clean,$image,0,0,0,0,$size[0],$size[1])) throw new DomainException('Invalid media.');
                ob_start();
                try { $ok=imagepng($clean,null,9);$canonical=ob_get_contents(); }
                finally {ob_end_clean();}
                if (!$ok || !is_string($canonical) || strlen($canonical)>self::MAX_BYTES) throw new DomainException('Media too large.');
                self::validatePng($canonical,true);
                return ['bytes'=>$canonical,'sha256'=>hash('sha256',$canonical),'width'=>$size[0],'height'=>$size[1],'size'=>strlen($canonical)];
            } finally {imagedestroy($clean);}
        } finally {imagedestroy($image);}
    }
    /** Structural validation; no trailing bytes, bad CRC, APNG or unsafe critical chunks. */
    public static function validatePng(string $bytes,bool $canonical=true): void
    {
        if (strlen($bytes)>($canonical?self::MAX_BYTES:self::MAX_INPUT) || !str_starts_with($bytes,"\x89PNG\r\n\x1a\n")) throw new DomainException('Invalid PNG.');
        $offset=8;$header=false;$data=false;$end=false;$chunks=0;
        while ($offset<strlen($bytes)) {
            if (++$chunks>1024 || strlen($bytes)-$offset<12) throw new DomainException('Invalid PNG.');
            $n=unpack('N',substr($bytes,$offset,4))[1];$type=substr($bytes,$offset+4,4);
            if ($n>strlen($bytes)-$offset-12 || !preg_match('/\A[A-Za-z]{4}\z/D',$type)) throw new DomainException('Invalid PNG.');
            $body=substr($bytes,$offset+8,$n);
            if (!hash_equals(hash('crc32b',$type.$body,true),substr($bytes,$offset+8+$n,4))) throw new DomainException('Invalid PNG.');
            if (!$header) {
                if ($type!=='IHDR' || $n!==13) throw new DomainException('Invalid PNG.');
                $dim=unpack('Nwidth/Nheight',substr($body,0,8));
                if ($dim['width']<1 || $dim['height']<1 || $dim['width']>self::MAX_SIDE || $dim['height']>self::MAX_SIDE) throw new DomainException('Invalid PNG.');
                $header=true;
            } elseif ($type==='IHDR' || in_array($type,['acTL','fcTL','fdAT'],true) ||
                (ctype_upper($type[0]) && !in_array($type,['PLTE','IDAT','IEND'],true)) ||
                ($canonical && !in_array($type,['IDAT','IEND','pHYs'],true))) throw new DomainException('Invalid PNG.');
            if ($type==='IDAT') $data=true;
            $offset+=12+$n;
            if ($type==='IEND') {
                if ($n!==0 || !$data || $offset!==strlen($bytes)) throw new DomainException('Invalid PNG.');
                $end=true;break;
            }
        }
        if (!$header || !$end) throw new DomainException('Invalid PNG.');
    }
}
