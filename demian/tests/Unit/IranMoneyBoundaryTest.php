<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Tenancy\Localization\IranMoneyBoundary;
use PHPUnit\Framework\TestCase;

final class IranMoneyBoundaryTest extends TestCase
{
    public function test_explicit_pinned_rial_toman_conversion_without_rounding(): void
    {
        foreach(['250000','۲۵۰۰۰۰','٢٥٠٠٠٠'] as $v){
            self::assertSame(250000,IranMoneyBoundary::toStoredMinor($v,'rial',0));
            self::assertSame(2500000,IranMoneyBoundary::toStoredMinor($v,'toman',0));
            self::assertSame(25000000,IranMoneyBoundary::toStoredMinor($v,'rial',2));
            self::assertSame(250000000,IranMoneyBoundary::toStoredMinor($v,'toman',2));
        }
        self::assertSame('250000',IranMoneyBoundary::fromStoredMinor(250000000,'toman',2));
        self::assertSame(1000000000000,IranMoneyBoundary::toStoredMinor('1000000000','toman',2));
        self::assertSame(0,IranMoneyBoundary::toStoredMinor('۰','rial',0));
    }

    public function test_rejects_ambiguity_overflow_and_inexact_conversion(): void
    {
        foreach(['2,000','۲٬۰۰۰','2.5','۲٫۵',' 1','+1','-1','01','1e3','۱‎۲','1000000000001'] as $v){
            try {IranMoneyBoundary::integer($v);self::fail('Ambiguous input accepted.');}
            catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
        foreach([fn()=>IranMoneyBoundary::toStoredMinor('1000000001','toman',2),fn()=>IranMoneyBoundary::toStoredMinor('1','IRR',0),fn()=>IranMoneyBoundary::toStoredMinor('1','rial',1),fn()=>IranMoneyBoundary::fromStoredMinor(1,'toman',0),fn()=>IranMoneyBoundary::fromStoredMinor(-1,'rial',0)] as $op){
            try {$op();self::fail('Invalid conversion accepted.');}
            catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
    }
}
