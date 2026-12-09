<?php
declare(strict_types=1);
namespace Domain\Tenancy\Branding;

use DomainException;

/** Closed, presentation-only schema. No URLs, CSS, HTML or tenant-provided assets. */
final readonly class BrandTokens
{
    public const DEFAULT=['name'=>'Demian','logo'=>'demian-wordmark','surface'=>'#17251e','text'=>'#fff0d7','accent'=>'#efb878','onAccent'=>'#2b1b12'];
    public const LOGOS=['demian-wordmark','demian-icon','none'];
    public array $values;
    public function __construct(array $input)
    {
        if (count($input)!==count(self::DEFAULT) || array_diff_key($input,self::DEFAULT)) throw new DomainException('Invalid brand.');
        foreach ($input as $v) if (!is_string($v)) throw new DomainException('Invalid brand.');
        $v=array_replace(self::DEFAULT,$input);
        if (!preg_match('/\A[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,63}\z/uD',$v['name']) || trim($v['name'])!==$v['name'] || !in_array($v['logo'],self::LOGOS,true)) throw new DomainException('Invalid brand.');
        foreach (['surface','text','accent','onAccent'] as $key) if (!preg_match('/\A#[0-9a-f]{6}\z/D',$v[$key])) throw new DomainException('Invalid color.');
        if (self::contrast($v['surface'],$v['text'])<4.5 || self::contrast($v['accent'],$v['onAccent'])<4.5 || self::contrast($v['surface'],$v['accent'])<3) throw new DomainException('Insufficient contrast.');
        $this->values=$v;
    }
    private static function luminance(string $hex): float
    {
        $rgb=[];
        foreach ([1,3,5] as $offset) {
            $v=hexdec(substr($hex,$offset,2))/255;
            $rgb[]=$v<=0.04045?$v/12.92:(($v+0.055)/1.055)**2.4;
        }
        return 0.2126*$rgb[0]+0.7152*$rgb[1]+0.0722*$rgb[2];
    }
    public static function contrast(string $a,string $b): float
    {
        $x=self::luminance($a);$y=self::luminance($b);
        return (max($x,$y)+0.05)/(min($x,$y)+0.05);
    }
}
