<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\TenantAnalyticsWindow;
use DateTimeImmutable;
use Domain\Tenancy\Localization\TenantLocale;
use PHPUnit\Framework\TestCase;

final class TenantAnalyticsWindowTest extends TestCase
{
    public function test_complete_local_days_across_dst_are_not_fixed_hours(): void
    {
        $p=new TenantLocale('en','Europe/London',1);
        $spring=new TenantAnalyticsWindow(7,$p->timezone,new DateTimeImmutable('2026-04-02T12:00:00Z'));
        self::assertSame('2026-03-26T00:00:00+00:00',$spring->from->format(DATE_ATOM));
        self::assertSame('2026-04-01T23:00:00+00:00',$spring->until->format(DATE_ATOM));
        self::assertSame(167*3600,$spring->until->getTimestamp()-$spring->from->getTimestamp());
        $fall=new TenantAnalyticsWindow(7,$p->timezone,new DateTimeImmutable('2026-10-28T12:00:00Z'));
        self::assertSame(169*3600,$fall->until->getTimestamp()-$fall->from->getTimestamp());
    }
}
