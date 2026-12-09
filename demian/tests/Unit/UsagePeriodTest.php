<?php
declare(strict_types=1);
namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Subscription\CommercialPlanTerms;
use Domain\Tenancy\Subscription\UsagePeriod;
use DomainException;
use PHPUnit\Framework\TestCase;

final class UsagePeriodTest extends TestCase
{
    public function test_half_open_calendar_windows(): void
    {
        $t=new CommercialPlanTerms('starter',1,'EUR',1000,'month');
        $a=new DateTimeImmutable('2028-01-31T12:00:00Z');
        $end=new DateTimeImmutable('2028-02-29T12:00:00Z');
        self::assertSame(1,UsagePeriod::at($t,$a,$a)->index);
        self::assertSame(1,UsagePeriod::at($t,$a,$end->modify('-1 microsecond'))->index);
        $second=UsagePeriod::at($t,$a,$end);
        self::assertSame(2,$second->index);
        self::assertEquals($end,$second->startsAt);
        self::assertSame('2028-03-31T12:00:00+00:00',$second->endsAt->format(DATE_ATOM));
        self::assertSame(120,UsagePeriod::at($t,$a,$t->boundary($a,120)->modify('-1 microsecond'))->index);
        foreach ([$a->modify('-1 microsecond'),$t->boundary($a,120)] as $at) {
            try {UsagePeriod::at($t,$a,$at);self::fail('Invalid window accepted.');} catch (DomainException) {}
        }
    }
}
