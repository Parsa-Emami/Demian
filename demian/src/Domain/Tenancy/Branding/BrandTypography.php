<?php
declare(strict_types=1);
namespace Domain\Tenancy\Branding;

use DomainException;

final readonly class BrandTypography
{
    public const FONTS=['default','vazirmatn','system-sans','system-serif'];
    public function __construct(public string $font)
    {
        if (!in_array($font,self::FONTS,true)) throw new DomainException('Invalid typography.');
    }
}
