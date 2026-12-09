<?php
declare(strict_types=1);
namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Subscription\CommercialPlanTerms;
use DomainException;
use PHPUnit\Framework\TestCase;

final class CommercialPlanTermsTest extends TestCase
{
    public function test_minor_units_and_invalid_terms(): void
    {
        self::assertSame(0,(new CommercialPlanTerms('starter',1,'JPY',500,'month'))->minorDigits());
        self::assertSame(2,(new CommercialPlanTerms('starter',1,'EUR',999,'month'))->minorDigits());
        foreach ([['starter',1,'ZZZ',1,'month'],['starter',1,'eur',1,'month'],['starter',1,'USD',-1,'month'],['starter',1,'USD',1000000000001,'month'],['starter',0,'USD',1,'month'],['starter',1,'USD',1,'week'],['STARTER',1,'USD',1,'month']] as $args) {
            try {new CommercialPlanTerms(...$args);self::fail('Invalid plan accepted.');} catch (DomainException) {}
        }
    }
    public function test_calendar_boundaries_do_not_drift(): void
    {
        $monthly=new CommercialPlanTerms('starter',1,'EUR',999,'month');
        $annual=new CommercialPlanTerms('annual',1,'EUR',9999,'year');
        $anchor=new DateTimeImmutable('2028-01-31T12:00:00Z');
        self::assertSame('2028-02-29T12:00:00+00:00',$monthly->boundary($anchor)->format(DATE_ATOM));
        self::assertSame('2028-03-31T12:00:00+00:00',$monthly->boundary($anchor,2)->format(DATE_ATOM));
        self::assertSame('2029-02-28T12:00:00+00:00',$annual->boundary(new DateTimeImmutable('2028-02-29T12:00:00Z'))->format(DATE_ATOM));
        self::assertSame('2032-02-29T12:00:00+00:00',$annual->boundary(new DateTimeImmutable('2028-02-29T12:00:00Z'),4)->format(DATE_ATOM));
        self::assertSame('2028-02-29T08:30:00+00:00',$monthly->boundary(new DateTimeImmutable('2028-01-31T12:00:00+03:30'))->format(DATE_ATOM));
    }
}
