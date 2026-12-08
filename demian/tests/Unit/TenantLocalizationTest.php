<?php
declare(strict_types=1);
namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Localization\CompetitionWindow;
use Domain\Tenancy\Localization\TenantLocale;
use DomainException;
use PHPUnit\Framework\TestCase;

final class TenantLocalizationTest extends TestCase
{
    public function test_dst_gap_rejected_and_fold_requires_explicit_valid_offset(): void
    {
        $p=new TenantLocale('en','Europe/London',2);
        foreach (['2026-03-29T01:30:00+00:00','2026-03-29T01:30:00+01:00','2026-10-25T01:30:00','2026-10-25T01:30:00+02:00','2026-02-30T01:30:00+00:00'] as $bad) {
            try { CompetitionWindow::fromLocal($p,$bad,'2026-10-25T03:00:00+00:00');self::fail('Invalid wall time accepted'); } catch (DomainException) {}
        }
        $first=CompetitionWindow::fromLocal($p,'2026-10-25T01:30:00+01:00','2026-10-25T02:30:00+00:00');
        $second=CompetitionWindow::fromLocal($p,'2026-10-25T01:30:00+00:00','2026-10-25T02:30:00+00:00');
        self::assertSame(3600,$second->starts->getTimestamp()-$first->starts->getTimestamp());
        self::assertTrue($first->contains($first->starts));
        self::assertFalse($first->contains($first->ends));
        self::assertSame($first->starts->getTimestamp(),CompetitionWindow::restore($first->terms)->starts->getTimestamp());
    }

    public function test_locale_validation_and_offset_in_tehran(): void
    {
        $p=new TenantLocale('fa','Asia/Tehran',3);
        self::assertSame('rtl',$p->publicView()['direction']);
        $w=CompetitionWindow::fromLocal($p,'2026-12-08T10:00:00+03:30','2026-12-08T11:00:00+03:30');
        self::assertSame('2026-12-08T06:30:00+00:00',$w->starts->format(DATE_ATOM));
        self::assertFalse($w->contains(new DateTimeImmutable('2026-12-08T06:29:59Z')));
        foreach ([['xx','UTC',1],['en','+01:00',1],['en','UTC',0]] as $v) {
            try { new TenantLocale(...$v);self::fail('Invalid locale accepted'); } catch (DomainException) {}
        }
    }
}
