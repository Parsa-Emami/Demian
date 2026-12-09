<?php
declare(strict_types=1);
namespace Domain\Tenancy\Localization;

use DateTimeZone;
use DomainException;

final readonly class TenantLocale
{
    public function __construct(public string $locale,public string $timezone,public int $revision)
    {
        if (!in_array($locale,['fa','en'],true) || $revision<1 || strlen($timezone)>64 ||
            !in_array($timezone,DateTimeZone::listIdentifiers(DateTimeZone::ALL),true)) throw new DomainException('Invalid localization.');
    }
    public function publicView(): array
    {
        return ['locale'=>$this->locale,'timezone'=>$this->timezone,'revision'=>$this->revision,'direction'=>$this->locale==='fa'?'rtl':'ltr'];
    }
}
