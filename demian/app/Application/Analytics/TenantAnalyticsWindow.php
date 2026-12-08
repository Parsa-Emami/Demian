<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Tenancy\Localization\TenantLocale;
use DomainException;

final readonly class TenantAnalyticsWindow
{
    public DateTimeImmutable $from;
    public DateTimeImmutable $until;

    public function __construct(public int $days,public TenantLocale $profile,DateTimeImmutable $now)
    {
        if (!in_array($days,[7,30,90],true)) throw new DomainException('Invalid report window.');
        $local=$now->setTimezone(new DateTimeZone($profile->timezone));
        $utc=new DateTimeZone('UTC');
        $this->from=$local->modify('-'.$days.' days')->setTime(0,0,0)->setTimezone($utc);
        $this->until=$local->setTime(0,0,0)->setTimezone($utc);
    }
}
