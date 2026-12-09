<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Localization;

use DomainException;

final class IranMoneyBoundary
{
    private const MAX=1000000000000;

    public static function integer(string $input): int
    {
        $ascii=strtr($input,['۰'=>'0','۱'=>'1','۲'=>'2','۳'=>'3','۴'=>'4','۵'=>'5','۶'=>'6','۷'=>'7','۸'=>'8','۹'=>'9','٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9']);
        if (!preg_match('/\A(?:0|[1-9][0-9]{0,12})\z/D',$ascii) || (int)$ascii>self::MAX) throw new DomainException('Invalid explicit integer money amount.');
        return (int)$ascii;
    }

    public static function toStoredMinor(string $input,string $unit,int $pinnedScale): int
    {
        if (!in_array($unit,['rial','toman'],true) || !in_array($pinnedScale,[0,2],true)) throw new DomainException('Explicit historical denomination required.');
        $value=self::integer($input);
        $factor=($unit==='toman'?10:1)*($pinnedScale===2?100:1);
        if ($value>intdiv(self::MAX,$factor)) throw new DomainException('Money amount exceeds bound.');
        return $value*$factor;
    }

    public static function fromStoredMinor(int $minor,string $unit,int $pinnedScale): string
    {
        if ($minor<0 || $minor>self::MAX || !in_array($unit,['rial','toman'],true) || !in_array($pinnedScale,[0,2],true)) throw new DomainException('Explicit historical denomination required.');
        $factor=($unit==='toman'?10:1)*($pinnedScale===2?100:1);
        if ($minor%$factor!==0) throw new DomainException('Inexact conversion; use original stored minor units.');
        return (string)intdiv($minor,$factor);
    }
}
